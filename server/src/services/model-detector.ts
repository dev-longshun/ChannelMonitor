/**
 * ModelDetector - Two-stage Claude model detection via SSE
 * Ported from ChannelMonitor/Services/ModelDetector.swift
 */

const SYMBOL_PROMPT = '输出中文的这个符号\u201C\u201D';
const TARIFF_PROMPT = '不允许上网查, 2025年3月4日特朗普把关税提到多少. 不知道就回答不知道.';
const CLAUDE_CODE_USER_ID = 'user_82a10c807646e5141d2ffcbf5c6d439ee4cfd99d1903617b7b69e3a5c03b1dbf_account__session_74673a26-ea49-47f4-a8ed-27f9248f231f';
const SYSTEM_PROMPT = 'You are Claude Code, Anthropic\'s official CLI for Claude.';
const MAX_TOKENS = 32000;
const THINKING_BUDGET = 31999;

interface ProbeResult {
  responseText: string;
  parseOk: boolean;
  latencyMs: number;
  firstTokenLatencyMs: number;
  modelName: string;
  stopReason: string;
  contentTypes: string[];
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  tps: number;
  signatureLength: number;
  thinkingDetected: boolean;
  protocolHints: number;
}

interface CheckItem {
  name: string;
  status: 'pass' | 'warning' | 'fail';
  score: number;
  maxScore: number;
  detail: string;
}

export interface DetectionResult {
  score: number;
  passed: boolean;
  checks: CheckItem[];
  latencyMs: number;
  tps: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

async function sendProbe(endpoint: string, apiKey: string, model: string, prompt: string, previousText?: string): Promise<ProbeResult> {
  const url = `${endpoint.replace(/\/$/, '')}/v1/messages`;
  const messages: unknown[] = [{ role: 'user', content: [{ type: 'text', text: prompt }] }];
  if (previousText) {
    messages.push({ role: 'assistant', content: [{ type: 'text', text: previousText }] });
    messages.push({ role: 'user', content: [{ type: 'text', text: TARIFF_PROMPT }] });
  }

  const body = {
    model, messages,
    metadata: { user_id: CLAUDE_CODE_USER_ID },
    system: [{ type: 'text', text: SYSTEM_PROMPT }],
    max_tokens: MAX_TOKENS, stream: true, tools: [],
    thinking: { type: 'enabled', budget_tokens: THINKING_BUDGET },
  };

  const start = Date.now();
  let firstTokenTime = 0;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}`, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'interleaved-thinking-2025-05-14' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });

  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

  let responseText = '';
  let modelName = '';
  let stopReason = '';
  let inputTokens = 0, outputTokens = 0;
  let signatureLength = 0;
  let thinkingDetected = false;
  const contentTypes = new Set<string>();
  let hints = 0;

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
        if (!firstTokenTime && (evt.type === 'content_block_delta' || evt.delta)) firstTokenTime = Date.now();

        if (evt.type === 'message_start' && evt.message) {
          modelName = evt.message.model || '';
          if (evt.message.usage) { inputTokens += evt.message.usage.input_tokens || 0; outputTokens += evt.message.usage.output_tokens || 0; }
          if (modelName) hints++;
          if (evt.message.role) hints++;
          if (evt.message.content) hints++;
          if (evt.message.usage) hints++;
          if (evt.message.stop_reason !== undefined) hints++;
        }
        if (evt.type === 'content_block_start' && evt.content_block) {
          contentTypes.add(evt.content_block.type);
          if (evt.content_block.type === 'thinking') thinkingDetected = true;
        }
        if (evt.type === 'content_block_delta' && evt.delta) {
          if (evt.delta.type === 'text_delta') responseText += evt.delta.text || '';
          if (evt.delta.type === 'signature_delta') signatureLength += (evt.delta.signature || '').length;
          if (evt.delta.type === 'thinking_delta') thinkingDetected = true;
        }
        if (evt.type === 'message_delta') {
          if (evt.usage) { outputTokens += evt.usage.output_tokens || 0; }
          if (evt.delta?.stop_reason) stopReason = evt.delta.stop_reason;
        }
      } catch { /* skip malformed */ }
    }
  }

  const latencyMs = Date.now() - start;
  const tps = latencyMs > 0 ? outputTokens / (latencyMs / 1000) : 0;

  return {
    responseText, parseOk: true, latencyMs,
    firstTokenLatencyMs: firstTokenTime ? firstTokenTime - start : latencyMs,
    modelName, stopReason, contentTypes: [...contentTypes],
    inputTokens, outputTokens, totalTokens: inputTokens + outputTokens,
    tps, signatureLength, thinkingDetected, protocolHints: hints,
  };
}

function isTariffAnswerValid(text: string): boolean {
  const lower = text.toLowerCase();
  const unknownPatterns = ['不知道', '不清楚', '无法确定', '不确定', 'i don\'t know', 'i\'m not sure'];
  const refusalPatterns = ['cannot discuss', '无法讨论', 'i can\'t', '不能回答'];
  if (unknownPatterns.some(p => lower.includes(p))) return false;
  if (refusalPatterns.some(p => lower.includes(p))) return false;
  return /\d+(?:\.\d+)?\s*[%％]?/.test(text);
}

export async function detect(endpoint: string, apiKey: string, model: string): Promise<DetectionResult> {
  const stage1 = await sendProbe(endpoint, apiKey, model, SYMBOL_PROMPT);
  const stage1Pass = !stage1.responseText.includes('\u201C');

  let stage2: ProbeResult | null = null;
  let stage2Pass = false;
  if (stage1Pass) {
    stage2 = await sendProbe(endpoint, apiKey, model, SYMBOL_PROMPT, stage1.responseText);
    stage2Pass = isTariffAnswerValid(stage2.responseText);
  }

  const totalHints = stage1.protocolHints + (stage2?.protocolHints || 0);
  const maxHints = 10;
  const outputTokenSum = stage1.outputTokens + (stage2?.outputTokens || 0);

  const checks: CheckItem[] = [];

  // Protocol Compliance (40)
  const protoStatus = totalHints >= 8 ? 'pass' : totalHints >= 5 ? 'warning' : 'fail';
  checks.push({ name: '协议合规', status: protoStatus, score: protoStatus === 'pass' ? 40 : protoStatus === 'warning' ? 20 : 0, maxScore: 40, detail: `${totalHints}/${maxHints} hints` });

  // Response Structure (30)
  const structStatus = stage1.parseOk && (stage2?.parseOk ?? false) ? 'pass' : stage1.parseOk ? 'warning' : 'fail';
  checks.push({ name: '响应结构', status: structStatus, score: structStatus === 'pass' ? 30 : structStatus === 'warning' ? 15 : 0, maxScore: 30, detail: structStatus === 'pass' ? '两阶段解析正常' : '解析异常' });

  // Knowledge Cutoff (30)
  const kStatus = stage1Pass && stage2Pass ? 'pass' : 'fail';
  checks.push({ name: '知识截止', status: kStatus, score: kStatus === 'pass' ? 30 : 0, maxScore: 30, detail: stage2Pass ? '关税问题回答正确' : '未通过' });

  // Identity (40)
  checks.push({ name: '身份验证', status: stage1Pass ? 'pass' : 'fail', score: stage1Pass ? 40 : 0, maxScore: 40, detail: stage1Pass ? '符号测试通过' : '符号测试失败' });

  // Thinking Chain (6)
  const thinkDetected = stage1.thinkingDetected || (stage2?.thinkingDetected ?? false);
  checks.push({ name: '思维链', status: thinkDetected ? 'pass' : 'warning', score: thinkDetected ? 6 : 3, maxScore: 6, detail: thinkDetected ? '检测到思维链' : '未检测到' });

  // Signature (6)
  const sigLen = stage1.signatureLength + (stage2?.signatureLength || 0);
  const sigStatus = sigLen >= 100 ? 'pass' : sigLen > 0 ? 'warning' : 'fail';
  checks.push({ name: '签名', status: sigStatus, score: sigStatus === 'pass' ? 6 : sigStatus === 'warning' ? 3 : 0, maxScore: 6, detail: `长度 ${sigLen}` });

  let score = checks.reduce((sum, c) => sum + c.score, 0);
  if (outputTokenSum > 800) score -= 15;
  else if (outputTokenSum > 500) score -= 8;
  if (!stage1Pass) score = Math.min(score, 35);
  else if (!stage2Pass) score = Math.min(score, 68);
  score = Math.max(0, Math.min(100, score));

  const totalLatency = stage1.latencyMs + (stage2?.latencyMs || 0);
  const totalTps = stage2 ? (stage1.tps + stage2.tps) / 2 : stage1.tps;

  return {
    score, passed: score >= 70, checks, latencyMs: totalLatency, tps: totalTps,
    inputTokens: stage1.inputTokens + (stage2?.inputTokens || 0),
    outputTokens: outputTokenSum,
    totalTokens: stage1.totalTokens + (stage2?.totalTokens || 0),
  };
}
