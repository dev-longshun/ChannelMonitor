import Database from 'better-sqlite3';
import path from 'node:path';
import type { Channel, Profile } from '../models/types.js';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'channel-monitor.db');

let db: Database.Database;

export function getDB(): Database.Database {
  if (!db) {
    const fs = require('node:fs');
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '',
      site_url TEXT NOT NULL DEFAULT '',
      site_username TEXT NOT NULL DEFAULT '',
      site_password TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS channels (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      username TEXT NOT NULL DEFAULT '',
      password TEXT NOT NULL DEFAULT '',
      user_id INTEGER NOT NULL DEFAULT 0,
      api_key TEXT NOT NULL DEFAULT '',
      price_cny_per_usd REAL NOT NULL DEFAULT 7.2,
      sonnet_score INTEGER NOT NULL DEFAULT 0,
      opus_score INTEGER NOT NULL DEFAULT 0,
      quota REAL NOT NULL DEFAULT 0,
      last_checked TEXT,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_channels (
      id INTEGER PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL DEFAULT '',
      status INTEGER NOT NULL DEFAULT 1,
      models TEXT NOT NULL DEFAULT '',
      "group" TEXT NOT NULL DEFAULT '',
      used_quota REAL NOT NULL DEFAULT 0,
      today_used_quota REAL NOT NULL DEFAULT 0,
      rolling_24h_quota REAL NOT NULL DEFAULT 0,
      linked_channel_id TEXT REFERENCES channels(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

export function closeDB(): void {
  if (db) {
    db.close();
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapChannel(row: any): Channel {
  return {
    id: row.id,
    profileId: row.profile_id,
    name: row.name,
    url: row.url,
    username: row.username,
    password: row.password,
    userId: row.user_id,
    apiKey: row.api_key,
    priceCNYPerUSD: row.price_cny_per_usd,
    sonnetScore: row.sonnet_score,
    opusScore: row.opus_score,
    quota: row.quota,
    lastChecked: row.last_checked,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProfile(row: any): Profile {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    siteURL: row.site_url,
    siteUsername: row.site_username,
    sitePassword: row.site_password,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
