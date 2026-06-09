import { useState, useRef, useEffect } from 'react';
import type { Profile } from '../App';
import { api } from '../api/client';
import ProfileEditModal from './ProfileEditModal';

interface Props {
  profiles: Profile[];
  selectedProfileId: string | null;
  onSelectProfile: (id: string) => void;
  showSiteChannels: boolean;
  onToggleView: (show: boolean) => void;
  onOpenSettings: () => void;
  dark: boolean;
  onToggleDark: () => void;
  onProfilesChanged: () => void;
}

const PROFILE_ICONS: Record<string, string> = {
  person: '\u{1F464}',
  briefcase: '\u{1F4BC}',
  building: '\u{1F3E2}',
  star: '\u2B50',
};

export default function Sidebar({
  profiles, selectedProfileId, onSelectProfile,
  showSiteChannels, onToggleView, onOpenSettings,
  dark, onToggleDark, onProfilesChanged,
}: Props) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; profileId: string } | null>(null);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [showAddAlert, setShowAddAlert] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = () => setContextMenu(null);
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  const handleAddProfile = async () => {
    if (!newProfileName.trim()) return;
    const id = crypto.randomUUID();
    await api.profiles.create({ id, name: newProfileName.trim(), icon: 'person', siteURL: '', siteUsername: '', sitePassword: '' });
    onProfilesChanged();
    onSelectProfile(id);
    setNewProfileName('');
    setShowAddAlert(false);
  };

  const handleDeleteProfile = async (id: string) => {
    if (profiles.length <= 1) return;
    await api.profiles.delete(id);
    onProfilesChanged();
  };

  return (
    <aside className="w-52 bg-bg-panel border-r border-border-decorative flex flex-col shrink-0">
      {/* Header */}
      <div className="p-4 border-b border-border-decorative flex items-center justify-between">
        <div>
          <h1 className="text-sm font-semibold tracking-tight text-text-heading">ChannelMonitor</h1>
          <p className="text-[10px] text-text-subtle">Cloud Edition</p>
        </div>
        <button onClick={onToggleDark} className="p-1 rounded text-text-muted hover:text-ink hover:bg-bg-inset transition-colors" aria-label="Toggle theme">
          {dark ? (
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
          ) : (
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-4">
        {/* Profiles Section */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-text-subtle uppercase tracking-wider">身份</span>
            <button onClick={() => setShowAddAlert(true)} className="text-text-subtle hover:text-ink transition-colors" title="添加身份">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
            </button>
          </div>
          <div className="space-y-0.5">
            {profiles.map(p => (
              <div
                key={p.id}
                onClick={() => onSelectProfile(p.id)}
                onContextMenu={(e) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, profileId: p.id }); }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm cursor-pointer transition-colors ${
                  p.id === selectedProfileId ? 'bg-bg-inset text-text-heading font-medium' : 'text-text-muted hover:bg-bg-inset hover:text-ink'
                }`}
              >
                <span className="text-xs">{PROFILE_ICONS[p.icon] || PROFILE_ICONS.person}</span>
                <span className="truncate">{p.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Features Section */}
        <div>
          <span className="text-[11px] font-medium text-text-subtle uppercase tracking-wider mb-1.5 block">功能</span>
          <div className="space-y-0.5">
            <button
              onClick={() => onToggleView(false)}
              className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                !showSiteChannels ? 'bg-seal/15 text-seal font-medium' : 'text-text-muted hover:bg-bg-inset hover:text-ink'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              上游监控
            </button>
            <button
              onClick={() => onToggleView(true)}
              className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                showSiteChannels ? 'bg-seal/15 text-seal font-medium' : 'text-text-muted hover:bg-bg-inset hover:text-ink'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
              渠道消耗
            </button>
          </div>
        </div>
      </div>

      {/* Settings Button */}
      <div className="p-3 border-t border-border-decorative">
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm text-text-muted hover:bg-bg-inset hover:text-ink transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
          设置
        </button>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div ref={menuRef} className="fixed bg-bg-panel border border-border-strong rounded-lg shadow-lg py-1 z-50 min-w-[120px]" style={{ left: contextMenu.x, top: contextMenu.y }}>
          <button onClick={() => { setEditingProfile(profiles.find(p => p.id === contextMenu.profileId) || null); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 text-sm text-text-body hover:bg-bg-inset">编辑</button>
          {profiles.length > 1 && (
            <button onClick={() => { handleDeleteProfile(contextMenu.profileId); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-bg-inset">删除</button>
          )}
        </div>
      )}

      {/* Add Profile Alert */}
      {showAddAlert && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowAddAlert(false)}>
          <div className="bg-bg-panel border border-border-strong rounded-xl p-5 w-72 shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-heading mb-3">添加身份</h3>
            <input value={newProfileName} onChange={e => setNewProfileName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddProfile()} placeholder="身份名称" autoFocus className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink placeholder:text-text-subtle focus:outline-none focus:ring-1 focus:ring-focus-ring" />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowAddAlert(false)} className="px-3 py-1 text-sm rounded-md text-text-muted hover:bg-bg-inset">取消</button>
              <button onClick={handleAddProfile} disabled={!newProfileName.trim()} className="px-3 py-1 text-sm rounded-md bg-seal text-white hover:opacity-90 disabled:opacity-50">添加</button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Edit Modal */}
      {editingProfile && (
        <ProfileEditModal profile={editingProfile} onClose={() => setEditingProfile(null)} onSaved={() => { setEditingProfile(null); onProfilesChanged(); }} />
      )}
    </aside>
  );
}
