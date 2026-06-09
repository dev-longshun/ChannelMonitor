import { useState } from 'react';
import type { Profile } from '../App';
import { api } from '../api/client';

const ICONS = [
  { key: 'person', emoji: '\u{1F464}' },
  { key: 'briefcase', emoji: '\u{1F4BC}' },
  { key: 'building', emoji: '\u{1F3E2}' },
  { key: 'star', emoji: '\u2B50' },
];

interface Props {
  profile: Profile;
  onClose: () => void;
  onSaved: () => void;
}

export default function ProfileEditModal({ profile, onClose, onSaved }: Props) {
  const [name, setName] = useState(profile.name);
  const [icon, setIcon] = useState(profile.icon || 'person');
  const [siteURL, setSiteURL] = useState(profile.siteURL);
  const [siteUsername, setSiteUsername] = useState(profile.siteUsername);
  const [sitePassword, setSitePassword] = useState(profile.sitePassword);

  const handleSave = async () => {
    if (!name.trim()) return;
    await api.profiles.update(profile.id, { name: name.trim(), icon, siteURL, siteUsername, sitePassword });
    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-bg-panel border border-border-strong rounded-xl p-5 w-80 shadow-xl" onClick={e => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-text-heading mb-4">编辑身份</h3>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-text-muted mb-1">名称</label>
            <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink focus:outline-none focus:ring-1 focus:ring-focus-ring" />
          </div>

          <div>
            <label className="block text-xs text-text-muted mb-1">图标</label>
            <div className="flex gap-2">
              {ICONS.map(i => (
                <button key={i.key} onClick={() => setIcon(i.key)} className={`w-8 h-8 rounded-md flex items-center justify-center text-base transition-colors ${icon === i.key ? 'bg-seal/15 ring-1 ring-seal' : 'bg-bg-inset hover:bg-border-decorative'}`}>
                  {i.emoji}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-text-muted mb-1">站点地址</label>
            <input value={siteURL} onChange={e => setSiteURL(e.target.value)} placeholder="https://..." className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink placeholder:text-text-subtle focus:outline-none focus:ring-1 focus:ring-focus-ring" />
          </div>

          <div>
            <label className="block text-xs text-text-muted mb-1">站点用户名</label>
            <input value={siteUsername} onChange={e => setSiteUsername(e.target.value)} className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink focus:outline-none focus:ring-1 focus:ring-focus-ring" />
          </div>

          <div>
            <label className="block text-xs text-text-muted mb-1">站点密码</label>
            <input type="password" value={sitePassword} onChange={e => setSitePassword(e.target.value)} className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink focus:outline-none focus:ring-1 focus:ring-focus-ring" />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-md text-text-muted hover:bg-bg-inset">取消</button>
          <button onClick={handleSave} disabled={!name.trim()} className="px-3 py-1.5 text-sm rounded-md bg-seal text-white hover:opacity-90 disabled:opacity-50">保存</button>
        </div>
      </div>
    </div>
  );
}
