import { useState } from 'react';
import type { AppSettings } from '../App';
import { api } from '../api/client';

interface Props {
  settings: AppSettings;
  onClose: () => void;
  onChanged: () => void;
}

export default function SettingsView({ settings, onClose, onChanged }: Props) {
  const [s, setS] = useState<AppSettings>({ ...settings });
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState('');

  const update = (patch: Partial<AppSettings>) => {
    setS(prev => ({ ...prev, ...patch }));
  };

  const handleSave = async () => {
    await api.settings.update(s);
    onChanged();
    onClose();
  };

  const handleTestEmail = async () => {
    setIsSendingTest(true);
    setTestResult('');
    try {
      await api.settings.update(s);
      const res = await fetch('/api/email/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ smtpUsername: s.smtpUsername, smtpAuthCode: s.smtpAuthCode }) });
      const data = await res.json();
      setTestResult(data.ok ? '发送成功' : `失败: ${data.error}`);
    } catch (err) {
      setTestResult(`失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSendingTest(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-bg-panel border border-border-strong rounded-xl shadow-xl w-[400px] max-h-[680px] overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="p-5 space-y-5">
          <h3 className="text-base font-semibold text-text-heading">设置</h3>

          {/* 余额自动刷新 */}
          <Section title="余额自动刷新">
            <Toggle label="启用自动刷新" checked={s.autoRefreshEnabled} onChange={v => update({ autoRefreshEnabled: v })} />
            <SelectField label="刷新间隔" value={s.autoRefreshIntervalMinutes} onChange={v => update({ autoRefreshIntervalMinutes: v })} disabled={!s.autoRefreshEnabled}
              options={[1,2,3,5,10,15,30,60].map(v => ({ value: v, label: v === 60 ? '1 小时' : `${v} 分钟` }))} />
          </Section>

          {/* 余额不足自动禁用 */}
          <Section title="余额不足自动禁用">
            <Toggle label="启用自动禁用" checked={s.autoDisableEnabled} onChange={v => update({ autoDisableEnabled: v })} />
            <NumberField label="阈值 (¥)" value={s.autoDisableThresholdCNY} onChange={v => update({ autoDisableThresholdCNY: v })} disabled={!s.autoDisableEnabled} />
            <p className="text-[11px] text-text-subtle leading-relaxed">当渠道余额低于阈值时，自动禁用关联的站点渠道</p>
          </Section>

          {/* 邮件通知 */}
          <Section title="邮件通知">
            <Toggle label="禁用时发送邮件提醒" checked={s.emailNotifyEnabled} onChange={v => update({ emailNotifyEnabled: v })} />
            <TextField label="QQ 邮箱" value={s.smtpUsername} onChange={v => update({ smtpUsername: v })} disabled={!s.emailNotifyEnabled} placeholder="xxx@qq.com" />
            <TextField label="SMTP 授权码" value={s.smtpAuthCode} onChange={v => update({ smtpAuthCode: v })} disabled={!s.emailNotifyEnabled} type="password" />
            <div className="flex items-center gap-2">
              <button onClick={handleTestEmail} disabled={!s.emailNotifyEnabled || !s.smtpUsername || !s.smtpAuthCode || isSendingTest}
                className="px-3 py-1 text-xs rounded-md border border-border-strong text-text-body hover:bg-bg-inset disabled:opacity-50">
                {isSendingTest ? '发送中...' : '发送测试邮件'}
              </button>
              {testResult && <span className={`text-xs ${testResult.startsWith('发送成功') ? 'text-green-600' : 'text-red-600'}`}>{testResult}</span>}
            </div>
            <p className="text-[11px] text-text-subtle leading-relaxed">渠道被自动禁用时发送邮件通知</p>
          </Section>

          {/* 健康检测自动轮询 */}
          <Section title="健康检测自动轮询">
            <Toggle label="启用自动轮询" checked={s.healthCheckEnabled} onChange={v => update({ healthCheckEnabled: v })} />
            <SelectField label="轮询间隔" value={s.healthCheckIntervalSeconds} onChange={v => update({ healthCheckIntervalSeconds: v })} disabled={!s.healthCheckEnabled}
              options={[{ value: 60, label: '60 秒' }, { value: 120, label: '120 秒' }, { value: 300, label: '5 分钟' }, { value: 600, label: '10 分钟' }]} />
          </Section>

          {/* 定价 */}
          <Section title="定价">
            <NumberField label="卖出价 (¥/$)" value={s.sellPriceCNYPerUSD} onChange={v => update({ sellPriceCNYPerUSD: v })} step={0.01} />
          </Section>

          <div className="flex justify-end pt-2">
            <button onClick={handleSave} className="px-4 py-1.5 text-sm rounded-md bg-seal text-white hover:opacity-90">完成</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <h4 className="text-xs font-semibold text-text-heading">{title}</h4>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-xs text-text-body">{label}</span>
      <button onClick={() => onChange(!checked)} className={`relative w-9 h-5 rounded-full transition-colors ${checked ? 'bg-seal' : 'bg-text-faint'}`}>
        <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </button>
    </label>
  );
}

function SelectField({ label, value, onChange, options, disabled }: {
  label: string; value: number; onChange: (v: number) => void; options: { value: number; label: string }[]; disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-text-body">{label}</span>
      <select value={value} onChange={e => onChange(Number(e.target.value))} disabled={disabled}
        className="px-2 py-1 text-xs rounded-md border border-border-strong bg-paper text-ink disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-focus-ring">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function NumberField({ label, value, onChange, disabled, step }: {
  label: string; value: number; onChange: (v: number) => void; disabled?: boolean; step?: number;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-text-body">{label}</span>
      <input type="number" value={value} onChange={e => onChange(Number(e.target.value))} disabled={disabled} step={step}
        className="w-20 px-2 py-1 text-xs text-right rounded-md border border-border-strong bg-paper text-ink disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-focus-ring" />
    </div>
  );
}

function TextField({ label, value, onChange, disabled, placeholder, type }: {
  label: string; value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label className="block text-xs text-text-body mb-1">{label}</label>
      <input type={type || 'text'} value={value} onChange={e => onChange(e.target.value)} disabled={disabled} placeholder={placeholder}
        className="w-full px-2 py-1 text-xs rounded-md border border-border-strong bg-paper text-ink placeholder:text-text-subtle disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-focus-ring" />
    </div>
  );
}
