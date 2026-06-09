import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Profile, Channel, AppSettings, SiteChannel } from '../App';
import { api } from '../api/client';

interface Props {
  profile: Profile | null;
  channels: Channel[];
  settings: AppSettings;
  onChanged: () => void;
}

const ALL_COLS = [
  { key: 'name', label: '渠道名称' },
  { key: 'usedUSD', label: '我方消耗($)' },
  { key: 'upstreamUSD', label: '上游消耗($)' },
  { key: 'profit', label: '总利润(¥)' },
  { key: 'roi', label: '总ROI' },
  { key: 'day_usedUSD', label: '24h我方($)' },
  { key: 'day_upstreamUSD', label: '24h上游($)' },
  { key: 'day_profit', label: '24h利润(¥)' },
  { key: 'day_roi', label: '24hROI' },
  { key: 'link', label: '关联' },
];

export default function SiteChannelsView({ profile, channels, settings, onChanged }: Props) {
  const queryClient = useQueryClient();
  const [isFetching, setIsFetching] = useState(false);
  const [showColMenu, setShowColMenu] = useState(false);
  const hiddenCols = new Set(settings.hiddenSiteCols || []);

  const { data: siteChannels = [] } = useQuery<SiteChannel[]>({
    queryKey: ['siteChannels', profile?.id],
    queryFn: () => profile ? api.siteChannels.list(profile.id) as Promise<SiteChannel[]> : Promise.resolve([]),
    enabled: !!profile?.siteURL,
  });

  const visibleCols = ALL_COLS.filter(c => !hiddenCols.has(c.key));

  const handleFetch = async () => {
    if (!profile) return;
    setIsFetching(true);
    try {
      await api.siteChannels.fetch(profile.id);
      queryClient.invalidateQueries({ queryKey: ['siteChannels'] });
    } finally { setIsFetching(false); }
  };

  const handleLink = async (siteChannelId: number, channelId: string | null) => {
    await api.siteChannels.link(siteChannelId, channelId);
    queryClient.invalidateQueries({ queryKey: ['siteChannels'] });
  };

  const toggleCol = async (key: string) => {
    const next = hiddenCols.has(key) ? [...settings.hiddenSiteCols].filter(k => k !== key) : [...(settings.hiddenSiteCols || []), key];
    await api.settings.update({ hiddenSiteCols: next });
    onChanged();
  };

  if (!profile?.siteURL) {
    return (
      <div className="flex items-center justify-center h-full text-text-muted">
        <div className="text-center">
          <p className="text-sm">未绑定站点</p>
          <p className="text-xs text-text-subtle mt-1">请在身份设置中配置站点地址</p>
        </div>
      </div>
    );
  }

  const q2usd = (q: number) => (q / 500000).toFixed(4);

  const calcProfit = (sc: SiteChannel, linked: Channel | undefined, mode: 'total' | '24h') => {
    const sellPrice = settings.sellPriceCNYPerUSD;
    const usedQ = mode === 'total' ? sc.usedQuota : sc.rolling24hQuota;
    const revenue = (usedQ / 500000) * sellPrice;
    if (!linked) return { profit: revenue, roi: 0, upstreamUSD: 0 };
    const buyPrice = linked.priceCNYPerUSD;
    const cost = (usedQ / 500000) * buyPrice;
    return { profit: revenue - cost, roi: cost > 0 ? ((revenue - cost) / cost) * 100 : 0, upstreamUSD: usedQ / 500000 };
  };

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border-decorative shrink-0">
        <div className="relative">
          <button onClick={() => setShowColMenu(!showColMenu)} className="px-3 py-1.5 text-xs rounded-md border border-border-strong text-text-body hover:bg-bg-inset">列显示</button>
          {showColMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowColMenu(false)} />
              <div className="absolute top-full left-0 mt-1 bg-bg-panel border border-border-strong rounded-lg shadow-lg py-1 z-50 min-w-[140px]">
                {ALL_COLS.map(c => (
                  <label key={c.key} className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-bg-inset cursor-pointer">
                    <input type="checkbox" checked={!hiddenCols.has(c.key)} onChange={() => toggleCol(c.key)} className="rounded" />
                    <span className="text-text-body">{c.label}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="flex-1" />
        {isFetching && <span className="text-xs text-text-muted">正在拉取渠道数据...</span>}
        <button onClick={handleFetch} disabled={isFetching} className="px-3 py-1.5 text-xs rounded-md border border-border-strong text-text-body hover:bg-bg-inset disabled:opacity-50">
          {isFetching ? '拉取中...' : '刷新'}
        </button>
      </div>

      {siteChannels.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-text-muted">
          <div className="text-center">
            <p className="text-sm">暂无渠道数据</p>
            <p className="text-xs text-text-subtle mt-1">点击「刷新」拉取站点渠道</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-bg-panel border-b border-border-decorative">
              <tr className="text-text-subtle">
                {visibleCols.map(c => (
                  <th key={c.key} className={`px-3 py-2 font-medium ${c.key === 'name' || c.key === 'link' ? 'text-left' : 'text-right'}`}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {siteChannels.map(sc => {
                const linked = channels.find(c => c.id === sc.linkedChannelId);
                const total = calcProfit(sc, linked, 'total');
                const day = calcProfit(sc, linked, '24h');
                return (
                  <tr key={sc.id} className="border-b border-border-decorative hover:bg-bg-inset transition-colors">
                    {visibleCols.map(col => (
                      <td key={col.key} className={`px-3 py-2 ${col.key === 'name' || col.key === 'link' ? 'text-left' : 'text-right tabular-nums'}`}>
                        {col.key === 'name' && (
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${sc.status === 1 ? 'bg-green-400' : 'bg-red-400'}`} />
                            <span className="truncate text-text-heading">{sc.name}</span>
                          </div>
                        )}
                        {col.key === 'usedUSD' && <span className="text-text-body">${q2usd(sc.usedQuota)}</span>}
                        {col.key === 'upstreamUSD' && <span className="text-text-muted">{linked ? `$${total.upstreamUSD.toFixed(4)}` : '--'}</span>}
                        {col.key === 'profit' && <ProfitCell value={total.profit} />}
                        {col.key === 'roi' && <span className="text-text-muted">{total.roi ? `${total.roi.toFixed(1)}%` : '--'}</span>}
                        {col.key === 'day_usedUSD' && <span className={sc.rolling24hQuota === 0 ? 'text-text-faint' : 'text-text-body'}>${q2usd(sc.rolling24hQuota)}</span>}
                        {col.key === 'day_upstreamUSD' && <span className="text-text-muted">{linked ? `$${day.upstreamUSD.toFixed(4)}` : '--'}</span>}
                        {col.key === 'day_profit' && <ProfitCell value={day.profit} />}
                        {col.key === 'day_roi' && <span className="text-text-muted">{day.roi ? `${day.roi.toFixed(1)}%` : '--'}</span>}
                        {col.key === 'link' && (
                          <select value={sc.linkedChannelId || ''} onChange={e => handleLink(sc.id, e.target.value || null)}
                            className="px-1.5 py-0.5 text-xs rounded border border-border-strong bg-paper text-ink focus:outline-none">
                            <option value="">未关联</option>
                            {channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ProfitCell({ value }: { value: number }) {
  if (value === 0) return <span className="text-text-muted">--</span>;
  const color = value > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400';
  return <span className={color}>¥{value.toFixed(4)}</span>;
}
