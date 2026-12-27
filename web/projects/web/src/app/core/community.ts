import { Message } from '@erkek/shared';

/** A chat as shown: oldest first, and the cursor of the messages before it. */
export interface Chat {
  messages: Message[];
  earlier: string | null;
}

/**
 * Puts the newest page of a chat (newest first, as the API sends it) into what is shown. Messages that are there
 * already are updated, as they may have been read since. If so much was written that the page no longer
 * reaches the shown messages, it replaces them rather than leave a gap.
 */
export function withNewest(chat: Chat | null, page: Message[], nextCursor: string | null): Chat {
  const known = new Set(chat?.messages.map((m) => m.id));
  if (!chat || (nextCursor && !page.some((m) => known.has(m.id)))) {
    return { messages: [...page].reverse(), earlier: nextCursor };
  }
  return { messages: merge(chat.messages, page), earlier: chat.earlier };
}

/** Puts an older page before what is shown. */
export function withEarlier(chat: Chat, page: Message[], nextCursor: string | null): Chat {
  return { messages: merge(chat.messages, page), earlier: nextCursor };
}

function merge(shown: Message[], page: Message[]): Message[] {
  const byId = new Map([...shown, ...page].map((m) => [m.id, m]));
  return [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}
