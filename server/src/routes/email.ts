import { Router } from 'express';
import { sendTestEmail } from '../services/email-service.js';

const router = Router();

// POST /api/email/test
router.post('/test', async (req, res) => {
  try {
    const { smtpUsername, smtpAuthCode } = req.body;
    if (!smtpUsername || !smtpAuthCode) return res.status(400).json({ ok: false, error: '请填写邮箱和授权码' });
    await sendTestEmail(smtpUsername, smtpAuthCode);
    res.json({ ok: true });
  } catch (err) {
    res.json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

export default router;
