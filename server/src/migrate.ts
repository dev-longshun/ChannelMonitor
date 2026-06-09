/**
 * One-time migration script: Swift JSON data → SQLite
 * Usage: npx tsx src/migrate.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { getDB } from './db/index.js';

const SWIFT_DATA_DIR = path.join(
  process.env.HOME || '',
  'Library/Containers/com.channelmonitor.app/Data/Library/Application Support/ChannelMonitor'
);

function readJSON(filename: string): unknown {
  const filepath = path.join(SWIFT_DATA_DIR, filename);
  if (!fs.existsSync(filepath)) { console.log(`  Skipped: ${filename} not found`); return null; }
  return JSON.parse(fs.readFileSync(filepath, 'utf-8'));
}

function main() {
  console.log(`[Migrate] Reading from: ${SWIFT_DATA_DIR}\n`);
  const db = getDB();

  // 1. Profiles
  const profiles = readJSON('profiles.json') as { id: string; name: string; icon?: string; siteURL?: string; siteUsername?: string; sitePassword?: string }[] | null;
  if (profiles) {
    const stmt = db.prepare(`INSERT OR REPLACE INTO profiles (id, name, icon, site_url, site_username, site_password) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const p of profiles) {
      const icon = (p.icon || 'person').replace('.fill', '');
      stmt.run(p.id, p.name, icon, p.siteURL || '', p.siteUsername || '', p.sitePassword || '');
    }
    console.log(`[Migrate] Profiles: ${profiles.length} imported`);
  }

  // 2. Channels
  const channels = readJSON('channels.json') as { id: string; profileId: string; name: string; url: string; username: string; password: string; userId?: number; apiKey?: string; priceCNYPerUSD?: number; sonnetScore?: number; opusScore?: number }[] | null;
  if (channels) {
    const stmt = db.prepare(`INSERT OR REPLACE INTO channels (id, profile_id, name, url, username, password, user_id, api_key, price_cny_per_usd, sonnet_score, opus_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const c of channels) {
      stmt.run(c.id, c.profileId, c.name, c.url, c.username, c.password, c.userId || 0, c.apiKey || '', c.priceCNYPerUSD || 7.2, c.sonnetScore || 0, c.opusScore || 0);
    }
    console.log(`[Migrate] Channels: ${channels.length} imported`);
  }

  // 3. Site Channels
  const siteChannels = readJSON('site_channels.json') as { id: number; profileId: string; name: string; baseURL?: string; status?: number; models?: string; group?: string; usedQuota?: number; todayUsedQuota?: number; rolling24hQuota?: number; linkedChannelId?: string }[] | null;
  if (siteChannels) {
    const stmt = db.prepare(`INSERT OR REPLACE INTO site_channels (id, profile_id, name, base_url, status, models, "group", used_quota, today_used_quota, rolling_24h_quota, linked_channel_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const sc of siteChannels) {
      stmt.run(sc.id, sc.profileId, sc.name, sc.baseURL || '', sc.status || 1, sc.models || '', sc.group || '', sc.usedQuota || 0, sc.todayUsedQuota || 0, sc.rolling24hQuota || 0, sc.linkedChannelId || null);
    }
    console.log(`[Migrate] Site Channels: ${siteChannels.length} imported`);
  }

  // 4. Settings
  const settings = readJSON('settings.json') as Record<string, unknown> | null;
  if (settings) {
    const stmt = db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`);
    let count = 0;
    for (const [key, value] of Object.entries(settings)) {
      stmt.run(key, JSON.stringify(value));
      count++;
    }
    console.log(`[Migrate] Settings: ${count} keys imported`);
  }

  console.log('\n[Migrate] Done!');
}

main();
