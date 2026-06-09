import { Router } from 'express';
import { getDB, mapChannel } from '../db/index.js';
import { refreshChannel, refreshAllChannels } from '../services/channel-refresh.js';
import { detect } from '../services/model-detector.js';
import { check } from '../services/health-checker.js';

const router = Router();

// GET /api/channels
router.get('/', (_req, res) => {
  const db = getDB();
  const rows = db.prepare('SELECT * FROM channels ORDER BY created_at DESC').all();
  res.json(rows.map(mapChannel));
});

// GET /api/channels/:id
router.get('/:id', (req, res) => {
  const db = getDB();
  const row = db.prepare('SELECT * FROM channels WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(mapChannel(row));
});

// POST /api/channels
router.post('/', (req, res) => {
  const db = getDB();
  const { id, profileId, name, url, username, password, userId, apiKey, priceCNYPerUSD } = req.body;
  db.prepare(`
    INSERT INTO channels (id, profile_id, name, url, username, password, user_id, api_key, price_cny_per_usd)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, profileId, name, url, username || '', password || '', userId || 0, apiKey || '', priceCNYPerUSD || 7.2);
  res.status(201).json({ id });
});

// PUT /api/channels/:id
router.put('/:id', (req, res) => {
  const db = getDB();
  const { name, url, username, password, userId, apiKey, priceCNYPerUSD } = req.body;
  db.prepare(`
    UPDATE channels SET name = ?, url = ?, username = ?, password = ?, user_id = ?,
    api_key = ?, price_cny_per_usd = ?, updated_at = datetime('now') WHERE id = ?
  `).run(name, url, username || '', password || '', userId || 0, apiKey || '', priceCNYPerUSD || 7.2, req.params.id);
  res.json({ ok: true });
});

// DELETE /api/channels/:id
router.delete('/:id', (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM channels WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// POST /api/channels/:id/refresh
router.post('/:id/refresh', async (req, res) => {
  try {
    const channel = await refreshChannel(req.params.id);
    res.json(channel);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// POST /api/channels/refresh-all
router.post('/refresh-all', async (req, res) => {
  try {
    const results = await refreshAllChannels(req.body.profileId);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// POST /api/channels/:id/detect
router.post('/:id/detect', async (req, res) => {
  try {
    const db = getDB();
    const row = db.prepare('SELECT * FROM channels WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const channel = mapChannel(row);
    const apiKey = req.body.apiKey || channel.apiKey;
    const model = req.body.model || 'claude-sonnet-4-6';
    if (!apiKey) return res.status(400).json({ error: 'API Key required' });

    const result = await detect(channel.url, apiKey, model);

    const scoreCol = model.includes('opus') ? 'opus_score' : 'sonnet_score';
    db.prepare(`UPDATE channels SET ${scoreCol} = ?, api_key = ?, updated_at = datetime('now') WHERE id = ?`).run(result.score, apiKey, req.params.id);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// POST /api/channels/:id/health-check
router.post('/:id/health-check', async (req, res) => {
  try {
    const db = getDB();
    const row = db.prepare('SELECT * FROM channels WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const channel = mapChannel(row);
    if (!channel.apiKey) return res.status(400).json({ error: 'API Key required' });

    const model = req.body.model || 'claude-sonnet-4-6';
    const result = await check(channel.url, channel.apiKey, model);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

export default router;
