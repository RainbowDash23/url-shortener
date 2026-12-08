import { EventEmitter } from 'node:events';
import type { LinkRecord } from '@/lib/links-repository';

export type LinkEvent =
  | { type: 'link:created'; payload: { link: LinkRecord } }
  | { type: 'link:clicked'; payload: { link: LinkRecord } }
  | { type: 'link:deleted'; payload: { id: number } };

interface ScopedLinkEvent {
  ownerId: string | null;
  event: LinkEvent;
}

const EVENT_CHANNEL = 'links-change';

const globalForEvents = globalThis as typeof globalThis & {
  __urlShortenerEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForEvents.__urlShortenerEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalForEvents.__urlShortenerEmitter = emitter;
  }
  return globalForEvents.__urlShortenerEmitter;
}

export function emitLinkEvent(ownerId: string | null, event: LinkEvent): void {
  const envelope: ScopedLinkEvent = { ownerId, event };
  getEmitter().emit(EVENT_CHANNEL, envelope);
}

export function subscribeOwnerLinkEvents(
  ownerId: string,
  listener: (event: LinkEvent) => void,
): () => void {
  const emitter = getEmitter();
  const scopedListener = (envelope: ScopedLinkEvent) => {
    if (envelope.ownerId && envelope.ownerId === ownerId) {
      listener(envelope.event);
    }
  };
  emitter.on(EVENT_CHANNEL, scopedListener);
  return () => {
    emitter.off(EVENT_CHANNEL, scopedListener);
  };
}
