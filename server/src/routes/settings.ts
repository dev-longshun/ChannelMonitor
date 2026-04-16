import { Router } from 'express';
import { getDB } from '../db/index.js';

const router = Router();

// GET /api/settings
router.get('/', (_req, res) => {
  const db = getDB();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const settings: Record<string, unknown> = {};
  for (const row of rows) {
    try { settings[row.key] = JSON.parse(row.value); } catch { settings[row.key] = row.value; }
  }
  res.json(settings);
});

// PUT /api/settings
router.put('/', (req, res) => {
  const db = getDB();
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const tx = db.transaction((entries: [string, unknown][]) => {
    for (const [key, value] of entries) {
      upsert.run(key, JSON.stringify(value));
    }
  });
  tx(Object.entries(req.body));
  res.json({ ok: true });
});

export default router;
