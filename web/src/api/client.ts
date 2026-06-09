const API_BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export const api = {
  profiles: {
    list: () => request('/profiles'),
    create: (data: unknown) => request('/profiles', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/profiles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request(`/profiles/${id}`, { method: 'DELETE' }),
  },
  channels: {
    list: () => request('/channels'),
    get: (id: string) => request(`/channels/${id}`),
    create: (data: unknown) => request('/channels', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) => request(`/channels/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request(`/channels/${id}`, { method: 'DELETE' }),
    refresh: (id: string) => request(`/channels/${id}/refresh`, { method: 'POST' }),
    refreshAll: (profileId?: string) => request('/channels/refresh-all', { method: 'POST', body: JSON.stringify({ profileId }) }),
    detect: (id: string, apiKey: string, model: string) => request(`/channels/${id}/detect`, { method: 'POST', body: JSON.stringify({ apiKey, model }) }),
    healthCheck: (id: string) => request(`/channels/${id}/health-check`, { method: 'POST' }),
  },
  siteChannels: {
    list: (profileId: string) => request(`/site-channels?profileId=${profileId}`),
    fetch: (profileId: string) => request(`/site-channels/fetch`, { method: 'POST', body: JSON.stringify({ profileId }) }),
    link: (id: number, channelId: string | null) => request(`/site-channels/${id}/link`, { method: 'POST', body: JSON.stringify({ channelId }) }),
    toggle: (id: number, profileId: string) => request(`/site-channels/${id}/toggle`, { method: 'POST', body: JSON.stringify({ profileId }) }),
  },
  settings: {
    get: () => request('/settings'),
    update: (data: unknown) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  },
};
