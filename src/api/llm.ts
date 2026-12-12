import type { LlmConfig } from '../types';
import type { ChatMessage } from '../engine/prompt';

function endpoint(baseUrl: string): string {
  let u = baseUrl.trim().replace(/\/+$/, '');
  if (u.endsWith('/chat/completions')) return u;
  return `${u}/chat/completions`;
}

function headers(cfg: LlmConfig): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey.trim()) h.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  return h;
}

async function readError(res: Response): Promise<string> {
  let body = '';
  try {
    body = await res.text();
  } catch {
    /* ignore */
  }
  const brief = body.slice(0, 400);
  return `HTTP ${res.status} ${res.statusText}${brief ? ` — ${brief}` : ''}`;
}

/** 流式补全，逐块回调。返回完整文本。 */
export async function streamChat(
  cfg: LlmConfig,
  messages: ChatMessage[],
  onDelta: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch(endpoint(cfg.baseUrl), {
    method: 'POST',
    headers: headers(cfg),
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature: cfg.temperature,
      stream: true,
    }),
    signal,
  });

  if (!res.ok) throw new Error(await readError(res));
  if (!res.body) throw new Error('响应没有 body，无法流式读取');

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        const delta: string =
          json?.choices?.[0]?.delta?.content ?? json?.choices?.[0]?.message?.content ?? '';
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        /* 忽略不完整的 JSON 片段 */
      }
    }
  }

  return full;
}

/** 非流式补全，拿完整字符串（💡 候选用） */
export async function chatOnce(
  cfg: LlmConfig,
  messages: ChatMessage[],
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch(endpoint(cfg.baseUrl), {
    method: 'POST',
    headers: headers(cfg),
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature: cfg.temperature,
      stream: false,
    }),
    signal,
  });

  if (!res.ok) throw new Error(await readError(res));

  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('响应格式异常：找不到 choices[0].message.content');
  return content;
}

/** 配置是否可用 */
export function llmReady(cfg: LlmConfig): boolean {
  return Boolean(cfg.baseUrl.trim() && cfg.model.trim());
}
