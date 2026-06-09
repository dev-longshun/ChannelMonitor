/**
 * OneAPIClient - HTTP client for One API admin backend
 * Ported from ChannelMonitor/Services/NewAPIClient.swift
 */

function trimTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

function authHeaders(sessionCookie: string, userId: number): Record<string, string> {
  return {
    'Cookie': `session=${sessionCookie}`,
    'New-Api-User': String(userId),
  };
}

export async function login(
  baseURL: string, username: string, password: string
): Promise<{ sessionCookie: string; userId: number }> {
  const url = `${trimTrailingSlash(baseURL)}/api/user/login`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    redirect: 'manual',
  });

  const json = await res.json() as { success: boolean; message: string; data?: { id: number } };
  if (!json.success || !json.data) {
    throw new Error(`登录失败: ${json.message}`);
  }

  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/session=([^;]+)/);
  if (!match) {
    throw new Error('登录失败: 响应中无 session cookie');
  }

  return { sessionCookie: match[1], userId: json.data.id };
}

export async function fetchQuota(
  baseURL: string, sessionCookie: string, userId: number
): Promise<number> {
  const url = `${trimTrailingSlash(baseURL)}/api/user/self`;
  const res = await fetch(url, { headers: authHeaders(sessionCookie, userId) });
  const json = await res.json() as { success: boolean; message: string; data?: { quota: number } };

  if (!json.success || !json.data) {
    throw new Error(`请求失败: ${json.message}`);
  }
  return json.data.quota;
}

export async function fetchChannels(
  baseURL: string, sessionCookie: string, userId: number
): Promise<Record<string, unknown>[]> {
  const url = `${trimTrailingSlash(baseURL)}/api/channel/?p=0&page_size=100`;
  const res = await fetch(url, { headers: authHeaders(sessionCookie, userId) });
  const json = await res.json() as { success: boolean; message: string; data?: { items: Record<string, unknown>[] } };

  if (!json.success || !json.data?.items) {
    throw new Error(`请求失败: ${json.message || '未知错误'}`);
  }
  return json.data.items;
}

export async function fetchChannelStat(
  baseURL: string, sessionCookie: string, userId: number,
  channelId: number, startTimestamp: number, endTimestamp: number
): Promise<number> {
  const url = `${trimTrailingSlash(baseURL)}/api/log/stat?channel=${channelId}&start_timestamp=${startTimestamp}&end_timestamp=${endTimestamp}`;
  try {
    const res = await fetch(url, { headers: authHeaders(sessionCookie, userId) });
    const json = await res.json() as { success: boolean; data?: { quota: number } };
    return json.success && json.data?.quota ? json.data.quota : 0;
  } catch {
    return 0;
  }
}

export async function fetchUserStat(
  baseURL: string, sessionCookie: string, userId: number,
  startTimestamp: number, endTimestamp: number
): Promise<number> {
  const url = `${trimTrailingSlash(baseURL)}/api/log/self/stat?start_timestamp=${startTimestamp}&end_timestamp=${endTimestamp}`;
  try {
    const res = await fetch(url, { headers: authHeaders(sessionCookie, userId) });
    const json = await res.json() as { success: boolean; data?: { quota: number } };
    return json.success && json.data?.quota ? json.data.quota : 0;
  } catch {
    return 0;
  }
}

export async function updateChannelStatus(
  baseURL: string, sessionCookie: string, userId: number,
  channelId: number, status: number
): Promise<void> {
  const url = `${trimTrailingSlash(baseURL)}/api/channel/`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...authHeaders(sessionCookie, userId),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id: channelId, status }),
  });
  const json = await res.json() as { success: boolean; message: string };
  if (!json.success) {
    throw new Error(`请求失败: ${json.message || '未知错误'}`);
  }
}
