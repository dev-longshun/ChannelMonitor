import { Router } from 'express';
import { getDB } from '../db/index.js';

const router = Router();

// GET /api/channels
router.get('/', (_req, res) => {
  const db = getDB();
  const channels = db.prepare('SELECT * FROM channels ORDER BY created_at DESC').all();
  res.json(channels);
});

// GET /api/channels/:id
router.get('/:id', (req, res) => {
  const db = getDB();
  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(req.params.id);
  if (!channel) return res.status(404).json({ error: 'Not found' });
  res.json(channel);
});

// POST /api/channels
router.post('/', (req, res) => {
  const db = getDB();
  const { id, profileId, name, url, username, password, userId, apiKey, priceCNYPerUSD } = req.body;
  const stmt = db.prepare(`
    INSERT INTO channels (id, profile_id, name, url, username, password, user_id, api_key, price_cny_per_usd)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(id, profileId, name, url, username || '', password || '', userId || 0, apiKey || '', priceCNYPerUSD || 7.2);
  res.status(201).json({ id });
});

// PUT /api/channels/:id
router.put('/:id', (req, res) => {
  const db = getDB();
  const { name, url, username, password, userId, apiKey, priceCNYPerUSD } = req.body;
  const stmt = db.prepare(`
    UPDATE channels SET name = ?, url = ?, username = ?, password = ?, user_id = ?,
    api_key = ?, price_cny_per_usd = ?, updated_at = datetime('now') WHERE id = ?
  `);
  stmt.run(name, url, username || '', password || '', userId || 0, apiKey || '', priceCNYPerUSD || 7.2, req.params.id);
  res.json({ ok: true });
});

// DELETE /api/channels/:id
router.delete('/:id', (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM channels WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

export default router;
