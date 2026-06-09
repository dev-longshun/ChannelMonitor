import { useState } from 'react';
import type { Channel, AppSettings } from '../App';
import { api } from '../api/client';
import ChannelFormModal from '../components/ChannelFormModal';

interface Props {
  channels: Channel[];
  profileId: string | null;
  settings: AppSettings;
  onChanged: () => void;
}

export default function DashboardView({ channels, profileId, settings, onChanged }: Props) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [refreshingIds, setRefreshingIds] = useState<Set<string>>(new Set());
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; channel: Channel } | null>(null);
  const [apiKeyPrompt, setApiKeyPrompt] = useState<{ channel: Channel; model: string } | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const formatBalance = (quota: number, rate: number) => {
    const usd = quota / 500000;
    return { usd: usd.toFixed(2), cny: (usd * rate).toFixed(2) };
  };

  const formatTime = (iso: string | null) => {
    if (!iso) return '--';
    const d = new Date(iso + 'Z');
    return d.toLocaleTimeString('zh-CN', { hour12: false });
  };

  const handleRefresh = async (id: string) => {
    setRefreshingIds(prev => new Set(prev).add(id));
    try { await api.channels.refresh(id); } finally {
      setRefreshingIds(prev => { const s = new Set(prev); s.delete(id); return s; });
      onChanged();
    }
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try { await api.channels.refreshAll(profileId || undefined); } finally {
      setRefreshingAll(false);
      onChanged();
    }
  };

  const handleDelete = async (id: string) => {
    await api.channels.delete(id);
    onChanged();
  };

  const handleDetect = (channel: Channel, model: string) => {
    if (channel.apiKey) {
      doDetect(channel.id, channel.apiKey, model);
    } else {
      setApiKeyPrompt({ channel, model });
      setApiKeyInput('');
    }
  };

  const doDetect = async (channelId: string, apiKey: string, model: string) => {
    try {
      await api.channels.detect(channelId, apiKey, model);
      onChanged();
    } catch { /* handled by backend */ }
  };

  const handleHealthCheck = async (channelId: string) => {
    try {
      await api.channels.healthCheck(channelId);
      onChanged();
    } catch { /* handled by backend */ }
  };

  if (!profileId) {
    return <div className="flex items-center justify-center h-full text-text-muted">请先选择一个身份</div>;
  }

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border-decorative shrink-0">
        <ToolbarBtn onClick={handleRefreshAll} disabled={refreshingAll} label={refreshingAll ? '刷新中...' : '刷新余额'} />
        <ToolbarBtn onClick={() => channels.forEach(c => handleDetect(c, 'claude-sonnet-4-6'))} label="全部检测" />
        <ToolbarBtn onClick={() => channels.forEach(c => handleHealthCheck(c.id))} label="健康检测" />
        <div className="flex-1" />
        <button onClick={() => setShowAddForm(true)} className="px-3 py-1.5 text-xs rounded-md bg-seal text-white hover:opacity-90">添加渠道</button>
      </div>

      {/* Table */}
      {channels.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-text-muted">
          <svg className="w-12 h-12 mb-3 text-text-faint" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}><path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" /></svg>
          <p className="text-sm">暂无渠道</p>
          <p className="text-xs text-text-subtle mt-1">点击「添加渠道」开始</p>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-bg-panel border-b border-border-decorative">
              <tr className="text-text-subtle">
                <th className="text-left px-3 py-2 font-medium">渠道名称</th>
                <th className="text-center px-2 py-2 font-medium w-12">上线</th>
                <th className="text-right px-3 py-2 font-medium">余额($)</th>
                <th className="text-right px-3 py-2 font-medium">余额(¥)</th>
                <th className="text-right px-3 py-2 font-medium">买入价</th>
                <th className="text-center px-2 py-2 font-medium">上次刷新</th>
                <th className="text-center px-2 py-2 font-medium">Sonnet</th>
                <th className="text-center px-2 py-2 font-medium">Opus</th>
                <th className="text-center px-2 py-2 font-medium">Sonnet 健康</th>
                <th className="text-center px-2 py-2 font-medium">Opus 健康</th>
              </tr>
            </thead>
            <tbody>
              {channels.map(ch => {
                const bal = formatBalance(ch.quota, ch.priceCNYPerUSD);
                const usd = parseFloat(bal.usd);
                const isRefreshing = refreshingIds.has(ch.id);
                return (
                  <tr
                    key={ch.id}
                    onContextMenu={e => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, channel: ch }); }}
                    onDoubleClick={() => setEditingChannel(ch)}
                    className="border-b border-border-decorative hover:bg-bg-inset transition-colors cursor-default"
                  >
                    <td className="px-3 py-2 text-text-heading font-medium">
                      <div className="flex items-center gap-1.5">
                        {isRefreshing && <Spinner />}
                        <span className="truncate max-w-[120px]">{ch.name}</span>
                        {ch.error && <span className="text-red-500" title={ch.error}>!</span>}
                      </div>
                    </td>
                    <td className="text-center px-2 py-2">
                      <span className={`inline-block w-2 h-2 rounded-full ${ch.error ? 'bg-red-400' : 'bg-green-400'}`} />
                    </td>
                    <td className={`text-right px-3 py-2 tabular-nums ${usd < 10 ? 'text-red-600 dark:text-red-400' : 'text-text-body'}`}>${bal.usd}</td>
                    <td className="text-right px-3 py-2 tabular-nums text-text-body">¥{bal.cny}</td>
                    <td className="text-right px-3 py-2 tabular-nums text-text-muted">{ch.priceCNYPerUSD}</td>
                    <td className="text-center px-2 py-2 text-text-muted">{formatTime(ch.lastChecked)}</td>
                    <td className="text-center px-2 py-2">
                      <ScoreBtn score={ch.sonnetScore} onClick={() => handleDetect(ch, 'claude-sonnet-4-6')} />
                    </td>
                    <td className="text-center px-2 py-2">
                      <ScoreBtn score={ch.opusScore} onClick={() => handleDetect(ch, 'claude-opus-4-6')} />
                    </td>
                    <td className="text-center px-2 py-2 text-text-muted">--</td>
                    <td className="text-center px-2 py-2 text-text-muted">--</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div className="fixed bg-bg-panel border border-border-strong rounded-lg shadow-lg py-1 z-50 min-w-[100px]" style={{ left: contextMenu.x, top: contextMenu.y }}>
            <button onClick={() => { handleRefresh(contextMenu.channel.id); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 text-xs text-text-body hover:bg-bg-inset">刷新</button>
            <button onClick={() => { setEditingChannel(contextMenu.channel); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 text-xs text-text-body hover:bg-bg-inset">编辑</button>
            <button onClick={() => { handleDelete(contextMenu.channel.id); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-bg-inset">删除</button>
          </div>
        </>
      )}

      {/* API Key Prompt */}
      {apiKeyPrompt && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setApiKeyPrompt(null)}>
          <div className="bg-bg-panel border border-border-strong rounded-xl p-5 w-80 shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-heading mb-3">输入 API Key</h3>
            <input type="password" value={apiKeyInput} onChange={e => setApiKeyInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && apiKeyInput) { doDetect(apiKeyPrompt.channel.id, apiKeyInput, apiKeyPrompt.model); setApiKeyPrompt(null); } }} placeholder="sk-..." autoFocus className="w-full px-3 py-1.5 text-sm rounded-md border border-border-strong bg-paper text-ink placeholder:text-text-subtle focus:outline-none focus:ring-1 focus:ring-focus-ring" />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setApiKeyPrompt(null)} className="px-3 py-1 text-sm rounded-md text-text-muted hover:bg-bg-inset">取消</button>
              <button onClick={() => { doDetect(apiKeyPrompt.channel.id, apiKeyInput, apiKeyPrompt.model); setApiKeyPrompt(null); }} disabled={!apiKeyInput} className="px-3 py-1 text-sm rounded-md bg-seal text-white hover:opacity-90 disabled:opacity-50">开始检测</button>
            </div>
          </div>
        </div>
      )}

      {/* Channel Form Modal */}
      {(showAddForm || editingChannel) && (
        <ChannelFormModal
          profileId={profileId}
          channel={editingChannel}
          onClose={() => { setShowAddForm(false); setEditingChannel(null); }}
          onSaved={() => { setShowAddForm(false); setEditingChannel(null); onChanged(); }}
        />
      )}
    </div>
  );
}

function ToolbarBtn({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button onClick={onClick} disabled={disabled} className="px-3 py-1.5 text-xs rounded-md border border-border-strong text-text-body hover:bg-bg-inset transition-colors disabled:opacity-50">
      {label}
    </button>
  );
}

function ScoreBtn({ score, onClick }: { score: number; onClick: () => void }) {
  if (score === 0) return <button onClick={onClick} className="text-text-subtle hover:text-ink">--</button>;
  const color = score >= 70 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400';
  return <button onClick={onClick} className={`font-medium ${color} hover:underline`}>{score}</button>;
}

function Spinner() {
  return <svg className="w-3 h-3 animate-spin text-seal" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>;
}
