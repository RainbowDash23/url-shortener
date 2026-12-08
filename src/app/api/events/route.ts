import { subscribeOwnerLinkEvents, type LinkEvent } from '@/lib/events';
import { resolveOwnerIdFromCookieHeader } from '@/lib/owner-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEARTBEAT_INTERVAL_MS = 20_000;

export async function GET(request: Request): Promise<Response> {
  const ownerId = resolveOwnerIdFromCookieHeader(request.headers.get('cookie'));
  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          teardown();
        }
      };

      const onEvent = (event: LinkEvent) => {
        safeEnqueue(`data: ${JSON.stringify(event)}\n\n`);
      };

      const unsubscribe = ownerId ? subscribeOwnerLinkEvents(ownerId, onEvent) : () => {};
      const heartbeat = setInterval(() => {
        safeEnqueue(': ping\n\n');
      }, HEARTBEAT_INTERVAL_MS);

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed by consumer
        }
      };

      cleanup = teardown;
      request.signal.addEventListener('abort', teardown, { once: true });

      safeEnqueue(': connected\n\n');
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'private, no-cache, no-transform',
      Connection: 'keep-alive',
      Vary: 'Cookie',
      'X-Accel-Buffering': 'no',
    },
  });
}
