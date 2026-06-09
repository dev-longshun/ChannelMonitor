import { useState } from 'react';
import type { Channel } from '../App';
import { api } from '../api/client';

interface Props {
  profileId: string;
  channel: Channel | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function ChannelFormModal({ profileId, channel, onClose, onSaved }: Props) {
  const isEdit = !!channel;
  const [name, setName] = useState(channel?.name || '');
  const [url, setUrl] = useState(channel?.url || '');
  const [username, setUsername] = useState(channel?.username || '');
  const [password, setPassword] = useState(channel?.password || '');
  const [userId, setUserId] = useState(channel?.userId ? String(channel.userId) : '');
  const [apiKey, setApiKey] = useState(channel?.apiKey || '');
  const [price, setPrice] = useState(channel?.priceCNYPerUSD ? String(channel.priceCNYPerUSD) : '');

  const canSave = name.trim() && url.trim() && username.trim() && password.trim();

  const handleSave = async () => {
    if (!canSave) return;
    const data = {
      name: name.trim(), url: url.trim(), username: username.trim(), password,
      userId: userId ? parseInt(userId) : 0, apiKey, priceCNYPerUSD: price ? parseFloat(price) : 7.2,
    };
    if (isEdit) {
      await api.channels.update(channel!.id, data);
    } else {
      await api.channels.create({ id: crypto.randomUUID(), profileId, ...data });
    }
    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-bg-panel border border-border-strong rounded-xl p-5 w-[420px] shadow-xl" onClick={e => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-text-heading mb-4">{isEdit ? '编辑渠道' : '添加渠道'}</h3>
        <div className="space-y-3">
          <Field label="渠道名称" value={name} onChange={setName} required />
          <Field label="站点地址" value={url} onChange={setUrl} placeholder="https://..." required />
          <Field label="用户名" value={username} onChange={setUsername} required />
          <Field label="密码" value={password} onChange={setPassword} type="password" required />
          <Field label="User ID (可选)" value={userId} onChange={setUserId} placeholder="留空自动获取" />
          <Field label="API Key (可选)" value={apiKey} onChange={setApiKey} placeholder="sk-..." />
          <Field label="买入价 ¥/$ (可选)" value={price} onChange={setPrice} placeholder="7.2" />
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-md text-text-muted hover:bg-bg-inset">取消</button>
          <button onClick={handleSave} disabled={!canSave} className="px-3 py-1.5 text-sm rounded-md bg-seal text-white hover:opacity-90 disabled:opacity-50">{isEdit ? '保存' : '添加'}</button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type, required }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs text-text-muted mb-1">{label}{required && <span className="text-seal ml-0.5">*</span>}</label>
      <input type={type || 'text'} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink placeholder:text-text-subtle focus:outline-none focus:ring-1 focus:ring-focus-ring" />
    </div>
  );
}
