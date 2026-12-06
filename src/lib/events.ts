import { EventEmitter } from 'node:events';
import type { LinkRecord } from '@/lib/links-repository';

export type LinkEvent =
  | { type: 'link:created'; payload: { link: LinkRecord } }
  | { type: 'link:clicked'; payload: { link: LinkRecord } }
  | { type: 'link:deleted'; payload: { id: number } };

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

export function emitLinkEvent(event: LinkEvent): void {
  getEmitter().emit(EVENT_CHANNEL, event);
}

export function subscribeLinkEvents(listener: (event: LinkEvent) => void): () => void {
  const emitter = getEmitter();
  emitter.on(EVENT_CHANNEL, listener);
  return () => {
    emitter.off(EVENT_CHANNEL, listener);
  };
}
