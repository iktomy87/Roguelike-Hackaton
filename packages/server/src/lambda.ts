import { handleChatRequest, type ChatResponse } from './chat';

interface LambdaHttpEvent {
  body?: string | null;
  isBase64Encoded?: boolean;
  httpMethod?: string;
  requestContext?: {
    http?: {
      method?: string;
    };
  };
}

export async function handler(event: LambdaHttpEvent): Promise<ChatResponse> {
  const method =
    event.requestContext?.http?.method ?? event.httpMethod ?? 'POST';
  return handleChatRequest({
    method,
    body: event.body,
    isBase64Encoded: event.isBase64Encoded,
  });
}
