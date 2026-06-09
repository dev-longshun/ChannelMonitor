import express from 'express';
import cors from 'cors';
import path from 'node:path';
import profilesRouter from './routes/profiles.js';
import channelsRouter from './routes/channels.js';
import settingsRouter from './routes/settings.js';
import siteChannelsRouter from './routes/site-channels.js';
import emailRouter from './routes/email.js';
import { closeDB } from './db/index.js';
import { startScheduler } from './scheduler/index.js';

const app = express();
const PORT = parseInt(process.env.PORT || '3900', 10);

app.use(cors());
app.use(express.json());

// API routes
app.use('/api/profiles', profilesRouter);
app.use('/api/channels', channelsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/site-channels', siteChannelsRouter);
app.use('/api/email', emailRouter);

// Serve frontend static files in production
const webDist = path.join(__dirname, '../../web/dist');
app.use(express.static(webDist));
app.get('*', (_req, res) => {
  res.sendFile(path.join(webDist, 'index.html'));
});

const server = app.listen(PORT, () => {
  console.log(`[ChannelMonitor] Server running on http://localhost:${PORT}`);
  startScheduler();
  console.log('[ChannelMonitor] Scheduler started');
});

// Graceful shutdown
function shutdown() {
  console.log('\n[ChannelMonitor] Shutting down...');
  server.close();
  closeDB();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
