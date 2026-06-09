import { getDB, mapChannel } from '../db/index.js';
import * as oneapi from './oneapi-client.js';

export async function refreshChannel(channelId: string): Promise<ReturnType<typeof mapChannel>> {
  const db = getDB();
  const row = db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
  if (!row) throw new Error(`渠道不存在: ${channelId}`);

  const channel = mapChannel(row);

  try {
    const { sessionCookie, userId } = await oneapi.login(channel.url, channel.username, channel.password);
    const quota = await oneapi.fetchQuota(channel.url, sessionCookie, userId);

    db.prepare(`
      UPDATE channels SET quota = ?, user_id = ?, last_checked = datetime('now'), error = NULL,
      updated_at = datetime('now') WHERE id = ?
    `).run(quota, userId, channelId);

    const updated = db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
    return mapChannel(updated);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    db.prepare(`
      UPDATE channels SET error = ?, last_checked = datetime('now'),
      updated_at = datetime('now') WHERE id = ?
    `).run(errorMsg, channelId);

    const updated = db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
    return mapChannel(updated);
  }
}

export async function refreshAllChannels(profileId?: string) {
  const db = getDB();
  const query = profileId
    ? db.prepare('SELECT id FROM channels WHERE profile_id = ?')
    : db.prepare('SELECT id FROM channels');
  const rows = (profileId ? query.all(profileId) : query.all()) as { id: string }[];

  const results = await Promise.allSettled(
    rows.map(row => refreshChannel(row.id))
  );

  return results.map((r, i) => ({
    channelId: rows[i].id,
    status: r.status,
    channel: r.status === 'fulfilled' ? r.value : undefined,
    error: r.status === 'rejected' ? String(r.reason) : undefined,
  }));
}
