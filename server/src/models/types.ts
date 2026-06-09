export interface Profile {
  id: string;
  name: string;
  icon: string;
  siteURL: string;
  siteUsername: string;
  sitePassword: string;
  createdAt: string;
  updatedAt: string;
}

export interface Channel {
  id: string;
  profileId: string;
  name: string;
  url: string;
  username: string;
  password: string;
  userId: number;
  apiKey: string;
  priceCNYPerUSD: number;
  sonnetScore: number;
  opusScore: number;
  quota: number;
  lastChecked: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SiteChannel {
  id: number;
  profileId: string;
  name: string;
  baseURL: string;
  status: number; // 1=enabled, 2=disabled
  models: string;
  group: string;
  usedQuota: number;
  todayUsedQuota: number;
  rolling24hQuota: number;
  linkedChannelId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DetectionResult {
  score: number;
  passed: boolean;
  checks: CheckItem[];
  latencyMs: number;
  tps: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface CheckItem {
  name: string;
  passed: boolean;
  score: number;
  maxScore: number;
  detail: string;
}

export type HealthStatus = 'operational' | 'degraded' | 'validation_failed' | 'failed' | 'error';

export interface HealthResult {
  status: HealthStatus;
  firstTokenMs: number;
  totalMs: number;
  pingLatencyMs: number;
  message: string;
}

export interface AppSettings {
  autoRefreshEnabled: boolean;
  autoRefreshIntervalMinutes: number;
  healthCheckEnabled: boolean;
  healthCheckIntervalSeconds: number;
  sellPriceCNYPerUSD: number;
  autoDisableEnabled: boolean;
  autoDisableThresholdCNY: number;
  emailNotifyEnabled: boolean;
  smtpUsername: string;
  smtpAuthCode: string;
  hiddenSiteCols: string[];
}
