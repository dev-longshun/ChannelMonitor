import { useState, useEffect, useCallback } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api/client';
import Sidebar from './components/Sidebar';
import DashboardView from './pages/DashboardView';
import SiteChannelsView from './pages/SiteChannelsView';
import SettingsView from './pages/SettingsView';
import './index.css';

export interface Profile {
  id: string;
  name: string;
  icon: string;
  siteURL: string;
  siteUsername: string;
  sitePassword: string;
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
}

export interface SiteChannel {
  id: number;
  profileId: string;
  name: string;
  baseURL: string;
  status: number;
  models: string;
  group: string;
  usedQuota: number;
  todayUsedQuota: number;
  rolling24hQuota: number;
  linkedChannelId: string | null;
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

const DEFAULT_SETTINGS: AppSettings = {
  autoRefreshEnabled: false,
  autoRefreshIntervalMinutes: 5,
  healthCheckEnabled: false,
  healthCheckIntervalSeconds: 60,
  sellPriceCNYPerUSD: 0.3,
  autoDisableEnabled: false,
  autoDisableThresholdCNY: 10,
  emailNotifyEnabled: false,
  smtpUsername: '',
  smtpAuthCode: '',
  hiddenSiteCols: [],
};

function AppInner() {
  const queryClient = useQueryClient();
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [showSiteChannels, setShowSiteChannels] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  const { data: profiles = [] } = useQuery<Profile[]>({
    queryKey: ['profiles'],
    queryFn: () => api.profiles.list() as Promise<Profile[]>,
  });

  const { data: allChannels = [] } = useQuery<Channel[]>({
    queryKey: ['channels'],
    queryFn: () => api.channels.list() as Promise<Channel[]>,
  });

  const { data: settingsRaw } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.settings.get() as Promise<Record<string, unknown>>,
  });

  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...(settingsRaw as Partial<AppSettings>) };

  // Auto-select first profile
  useEffect(() => {
    if (profiles.length > 0 && !selectedProfileId) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId]);

  const currentChannels = allChannels.filter(c => c.profileId === selectedProfileId);
  const currentProfile = profiles.find(p => p.id === selectedProfileId) || null;

  const invalidate = useCallback((...keys: string[]) => {
    keys.forEach(k => queryClient.invalidateQueries({ queryKey: [k] }));
  }, [queryClient]);

  return (
    <div className="flex h-screen bg-paper text-ink">
      <Sidebar
        profiles={profiles}
        selectedProfileId={selectedProfileId}
        onSelectProfile={setSelectedProfileId}
        showSiteChannels={showSiteChannels}
        onToggleView={setShowSiteChannels}
        onOpenSettings={() => setShowSettings(true)}
        dark={dark}
        onToggleDark={() => setDark(!dark)}
        onProfilesChanged={() => invalidate('profiles')}
      />

      <main className="flex-1 overflow-auto">
        {showSiteChannels ? (
          <SiteChannelsView
            profile={currentProfile}
            channels={currentChannels}
            settings={settings}
            onChanged={() => invalidate('channels', 'siteChannels')}
          />
        ) : (
          <DashboardView
            channels={currentChannels}
            profileId={selectedProfileId}
            settings={settings}
            onChanged={() => invalidate('channels')}
          />
        )}
      </main>

      {showSettings && (
        <SettingsView
          settings={settings}
          onClose={() => setShowSettings(false)}
          onChanged={() => invalidate('settings')}
        />
      )}
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppInner />
    </QueryClientProvider>
  );
}
