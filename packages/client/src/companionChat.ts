import type { FriendlyNpcKind } from '@roguelike/engine';

export interface CompanionChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompanionChatContext {
  floor: number;
  hp: number;
  maxHp: number;
  coins: number;
}

export interface CompanionChatRequest {
  kind: FriendlyNpcKind;
  message: string;
  history: CompanionChatMessage[];
  context: CompanionChatContext;
}

const CHAT_ENDPOINT =
  import.meta.env.VITE_COMPANION_CHAT_ENDPOINT?.trim() ||
  '/api/companion-chat';

export async function requestCompanionReply(
  input: CompanionChatRequest,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => undefined)) as unknown;

    if (!response.ok) {
      throw new Error(readError(data) ?? `Error HTTP ${response.status}`);
    }

    if (!isRecord(data) || typeof data.reply !== 'string') {
      throw new Error('La IA devolvió una respuesta inválida');
    }

    const reply = data.reply.trim();
    if (!reply) {
      throw new Error('La IA devolvió una respuesta vacía');
    }
    return reply;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('La IA tardó demasiado en responder');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function readError(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value.error !== 'string') {
    return undefined;
  }
  return value.error.trim() || undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
