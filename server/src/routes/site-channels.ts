import { Router } from 'express';
import { getDB, mapProfile } from '../db/index.js';
import * as oneapi from '../services/oneapi-client.js';

const router = Router();

interface SiteChannelRow {
  id: number; profile_id: string; name: string; base_url: string; status: number;
  models: string; group: string; used_quota: number; today_used_quota: number;
  rolling_24h_quota: number; linked_channel_id: string | null;
  created_at: string; updated_at: string;
}

function mapSiteChannel(row: SiteChannelRow) {
  return {
    id: row.id, profileId: row.profile_id, name: row.name, baseURL: row.base_url,
    status: row.status, models: row.models, group: row.group,
    usedQuota: row.used_quota, todayUsedQuota: row.today_used_quota,
    rolling24hQuota: row.rolling_24h_quota, linkedChannelId: row.linked_channel_id,
  };
}

// GET /api/site-channels?profileId=xxx
router.get('/', (req, res) => {
  const db = getDB();
  const profileId = req.query.profileId as string;
  if (!profileId) return res.json([]);
  const rows = db.prepare('SELECT * FROM site_channels WHERE profile_id = ? ORDER BY id').all(profileId) as SiteChannelRow[];
  res.json(rows.map(mapSiteChannel));
});

// POST /api/site-channels/fetch - Fetch from admin API
router.post('/fetch', async (req, res) => {
  try {
    const db = getDB();
    const { profileId } = req.body;
    const profileRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
    if (!profileRow) return res.status(404).json({ error: 'Profile not found' });
    const profile = mapProfile(profileRow);

    if (!profile.siteURL || !profile.siteUsername || !profile.sitePassword) {
      return res.status(400).json({ error: '站点信息未配置' });
    }

    const { sessionCookie, userId } = await oneapi.login(profile.siteURL, profile.siteUsername, profile.sitePassword);
    const items = await oneapi.fetchChannels(profile.siteURL, sessionCookie, userId);

    // Preserve existing linked_channel_id
    const existing = new Map<number, string | null>();
    const existingRows = db.prepare('SELECT id, linked_channel_id FROM site_channels WHERE profile_id = ?').all(profileId) as { id: number; linked_channel_id: string | null }[];
    for (const r of existingRows) existing.set(r.id, r.linked_channel_id);

    const upsert = db.prepare(`
      INSERT OR REPLACE INTO site_channels (id, profile_id, name, base_url, status, models, "group", used_quota, today_used_quota, linked_channel_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    const tx = db.transaction(() => {
      for (const item of items) {
        const id = item.id as number;
        upsert.run(id, profileId, item.name || '', item.base_url || '', item.status || 1,
          item.models || '', item.group || '', item.used_quota || 0, item.today_used_quota || 0,
          existing.get(id) ?? null);
      }
    });
    tx();

    // Fetch rolling 24h stats
    const now = Math.floor(Date.now() / 1000);
    const dayAgo = now - 86400;
    const siteChannelIds = items.map(i => i.id as number);

    await Promise.allSettled(siteChannelIds.map(async (scId) => {
      try {
        const quota = await oneapi.fetchChannelStat(profile.siteURL, sessionCookie, userId, scId, dayAgo, now);
        db.prepare('UPDATE site_channels SET rolling_24h_quota = ?, updated_at = datetime(\'now\') WHERE id = ?').run(quota, scId);
      } catch { /* ignore */ }
    }));

    const rows = db.prepare('SELECT * FROM site_channels WHERE profile_id = ? ORDER BY id').all(profileId) as SiteChannelRow[];
    res.json(rows.map(mapSiteChannel));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// POST /api/site-channels/:id/link
router.post('/:id/link', (req, res) => {
  const db = getDB();
  const { channelId } = req.body;
  db.prepare('UPDATE site_channels SET linked_channel_id = ?, updated_at = datetime(\'now\') WHERE id = ?').run(channelId || null, Number(req.params.id));
  res.json({ ok: true });
});

// POST /api/site-channels/:id/toggle
router.post('/:id/toggle', async (req, res) => {
  try {
    const db = getDB();
    const { profileId } = req.body;
    const profileRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
    if (!profileRow) return res.status(404).json({ error: 'Profile not found' });
    const profile = mapProfile(profileRow);

    const scRow = db.prepare('SELECT * FROM site_channels WHERE id = ?').get(Number(req.params.id)) as SiteChannelRow | undefined;
    if (!scRow) return res.status(404).json({ error: 'Site channel not found' });

    const newStatus = scRow.status === 1 ? 2 : 1;
    const { sessionCookie, userId } = await oneapi.login(profile.siteURL, profile.siteUsername, profile.sitePassword);
    await oneapi.updateChannelStatus(profile.siteURL, sessionCookie, userId, scRow.id, newStatus);

    db.prepare('UPDATE site_channels SET status = ?, updated_at = datetime(\'now\') WHERE id = ?').run(newStatus, scRow.id);
    res.json({ ok: true, status: newStatus });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

export default router;
