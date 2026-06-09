/**
 * Scheduler - Periodic tasks using node-cron
 * Handles auto-refresh, health check, and auto-disable
 */
import cron from 'node-cron';
import { getDB, mapChannel, mapProfile } from '../db/index.js';
import { refreshAllChannels } from '../services/channel-refresh.js';
import { sendEmail } from '../services/email-service.js';
import * as oneapi from '../services/oneapi-client.js';
import type { AppSettings } from '../models/types.js';

let refreshTask: cron.ScheduledTask | null = null;
let healthTask: cron.ScheduledTask | null = null;

function getSettings(): AppSettings {
  const db = getDB();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const raw: Record<string, unknown> = {};
  for (const r of rows) { try { raw[r.key] = JSON.parse(r.value); } catch { raw[r.key] = r.value; } }
  return {
    autoRefreshEnabled: raw.autoRefreshEnabled as boolean ?? false,
    autoRefreshIntervalMinutes: raw.autoRefreshIntervalMinutes as number ?? 5,
    healthCheckEnabled: raw.healthCheckEnabled as boolean ?? false,
    healthCheckIntervalSeconds: raw.healthCheckIntervalSeconds as number ?? 60,
    sellPriceCNYPerUSD: raw.sellPriceCNYPerUSD as number ?? 0.3,
    autoDisableEnabled: raw.autoDisableEnabled as boolean ?? false,
    autoDisableThresholdCNY: raw.autoDisableThresholdCNY as number ?? 10,
    emailNotifyEnabled: raw.emailNotifyEnabled as boolean ?? false,
    smtpUsername: raw.smtpUsername as string ?? '',
    smtpAuthCode: raw.smtpAuthCode as string ?? '',
    hiddenSiteCols: raw.hiddenSiteCols as string[] ?? [],
  };
}

async function autoRefreshJob() {
  console.log('[Scheduler] Running auto-refresh...');
  try {
    await refreshAllChannels();
    const settings = getSettings();
    if (settings.autoDisableEnabled) await checkAutoDisable(settings);
  } catch (err) {
    console.error('[Scheduler] Auto-refresh error:', err);
  }
}

async function checkAutoDisable(settings: AppSettings) {
  const db = getDB();
  const channels = db.prepare('SELECT * FROM channels').all().map(mapChannel);

  for (const ch of channels) {
    const balanceCNY = (ch.quota / 500000) * ch.priceCNYPerUSD;
    if (balanceCNY >= settings.autoDisableThresholdCNY) continue;

    const linked = db.prepare(
      'SELECT * FROM site_channels WHERE linked_channel_id = ? AND status = 1'
    ).get(ch.id) as { id: number; profile_id: string; name: string } | undefined;
    if (!linked) continue;

    const profileRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(linked.profile_id);
    if (!profileRow) continue;
    const profile = mapProfile(profileRow);

    try {
      const { sessionCookie, userId } = await oneapi.login(profile.siteURL, profile.siteUsername, profile.sitePassword);
      await oneapi.updateChannelStatus(profile.siteURL, sessionCookie, userId, linked.id, 2);
      db.prepare('UPDATE site_channels SET status = 2, updated_at = datetime(\'now\') WHERE id = ?').run(linked.id);
      console.log(`[AutoDisable] Disabled site channel ${linked.name} (balance ¥${balanceCNY.toFixed(2)})`);

      if (settings.emailNotifyEnabled && settings.smtpUsername && settings.smtpAuthCode) {
        const subject = '【ChannelMonitor】渠道已自动禁用';
        const body = `渠道「${ch.name}」余额不足，已自动禁用关联站点渠道「${linked.name}」。\n\n当前余额: ¥${balanceCNY.toFixed(2)}\n阈值: ¥${settings.autoDisableThresholdCNY}\n时间: ${new Date().toLocaleString('zh-CN')}`;
        await sendEmail(settings.smtpUsername, settings.smtpAuthCode, subject, body);
      }
    } catch (err) {
      console.error(`[AutoDisable] Failed for ${ch.name}:`, err);
    }
  }
}

export function startScheduler() {
  syncScheduler();
  // Re-check settings every 30 seconds to pick up changes
  setInterval(syncScheduler, 30000);
}

function syncScheduler() {
  const settings = getSettings();

  // Auto-refresh
  if (settings.autoRefreshEnabled) {
    const cronExpr = `*/${settings.autoRefreshIntervalMinutes} * * * *`;
    if (refreshTask) refreshTask.stop();
    refreshTask = cron.schedule(cronExpr, autoRefreshJob);
  } else if (refreshTask) {
    refreshTask.stop();
    refreshTask = null;
  }

  // Health check (not implemented as cron yet - would need model/apiKey context)
  // For now, health checks are manual via API
}
