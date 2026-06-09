import { Router } from 'express';
import { getDB, mapProfile } from '../db/index.js';

const router = Router();

// GET /api/profiles
router.get('/', (_req, res) => {
  const db = getDB();
  const rows = db.prepare('SELECT * FROM profiles ORDER BY created_at DESC').all();
  res.json(rows.map(mapProfile));
});

// POST /api/profiles
router.post('/', (req, res) => {
  const db = getDB();
  const { id, name, icon, siteURL, siteUsername, sitePassword } = req.body;
  const stmt = db.prepare(`
    INSERT INTO profiles (id, name, icon, site_url, site_username, site_password)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run(id, name, icon || '', siteURL || '', siteUsername || '', sitePassword || '');
  res.status(201).json({ id });
});

// PUT /api/profiles/:id
router.put('/:id', (req, res) => {
  const db = getDB();
  const { name, icon, siteURL, siteUsername, sitePassword } = req.body;
  const stmt = db.prepare(`
    UPDATE profiles SET name = ?, icon = ?, site_url = ?, site_username = ?, site_password = ?,
    updated_at = datetime('now') WHERE id = ?
  `);
  stmt.run(name, icon || '', siteURL || '', siteUsername || '', sitePassword || '', req.params.id);
  res.json({ ok: true });
});

// DELETE /api/profiles/:id
router.delete('/:id', (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM profiles WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

export default router;
