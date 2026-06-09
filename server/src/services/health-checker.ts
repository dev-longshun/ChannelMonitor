/**
 * HealthChecker - Model health monitoring
 * Ported from ChannelMonitor/Services/HealthChecker.swift
 */

const DEGRADED_THRESHOLD_MS = 6000;
const TIMEOUT_MS = 45000;
const PING_TIMEOUT_MS = 8000;

export type HealthStatus = 'operational' | 'degraded' | 'validation_failed' | 'failed' | 'error';

export interface HealthResult {
  status: HealthStatus;
  firstTokenMs: number | null;
  totalMs: number | null;
  pingLatencyMs: number | null;
  message: string;
}

function generateChallenge(): { prompt: string; expected: string } {
  const a = Math.floor(Math.random() * 50) + 1;
  const b = Math.floor(Math.random() * 50) + 1;
  const isAdd = Math.random() > 0.5;

  if (isAdd) {
    return {
      prompt: `Calculate and respond with ONLY the number, nothing else.\n\nQ: 3 + 5 = ?\nA: 8\n\nQ: 12 - 7 = ?\nA: 5\n\nQ: ${a} + ${b} = ?\nA:`,
      expected: String(a + b),
    };
  }
  const larger = Math.max(a, b);
  const smaller = Math.min(a, b);
  return {
    prompt: `Calculate and respond with ONLY the number, nothing else.\n\nQ: 3 + 5 = ?\nA: 8\n\nQ: 12 - 7 = ?\nA: 5\n\nQ: ${larger} - ${smaller} = ?\nA:`,
    expected: String(larger - smaller),
  };
}

async function measurePing(baseURL: string): Promise<number | null> {
  try {
    const origin = new URL(baseURL).origin;
    const start = Date.now();
    await fetch(origin, { method: 'HEAD', signal: AbortSignal.timeout(PING_TIMEOUT_MS) });
    return Date.now() - start;
  } catch {
    return null;
  }
}

export async function check(endpoint: string, apiKey: string, model: string): Promise<HealthResult> {
  const { prompt, expected } = generateChallenge();
  const url = `${endpoint.replace(/\/$/, '')}/v1/chat/completions`;

  const pingPromise = measurePing(endpoint);
  const start = Date.now();
  let firstTokenMs: number | null = null;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'User-Agent': 'check-cx/0.1.0',
      },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 100, stream: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

    let responseText = '';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const evt = JSON.parse(data);
          const content = evt.choices?.[0]?.delta?.content;
          if (content) {
            if (!firstTokenMs) firstTokenMs = Date.now() - start;
            responseText += content;
          }
        } catch { /* skip */ }
      }
    }

    const totalMs = Date.now() - start;
    const pingLatencyMs = await pingPromise;

    const numbers: string[] = responseText.match(/-?\d+/g) || [];
    const valid = numbers.includes(expected);

    if (!responseText.trim()) {
      return { status: 'failed', firstTokenMs, totalMs, pingLatencyMs, message: '回复为空' };
    }
    if (!valid) {
      return { status: 'validation_failed', firstTokenMs, totalMs, pingLatencyMs, message: `验证失败: 期望 ${expected}, 实际: ${numbers.join(',')}` };
    }
    if (firstTokenMs && firstTokenMs <= DEGRADED_THRESHOLD_MS) {
      return { status: 'operational', firstTokenMs, totalMs, pingLatencyMs, message: `首字 ${firstTokenMs}ms` };
    }
    return { status: 'degraded', firstTokenMs, totalMs, pingLatencyMs, message: `首字 ${firstTokenMs}ms (慢)` };
  } catch (err) {
    const pingLatencyMs = await pingPromise;
    return { status: 'error', firstTokenMs: null, totalMs: null, pingLatencyMs, message: err instanceof Error ? err.message : String(err) };
  }
}
