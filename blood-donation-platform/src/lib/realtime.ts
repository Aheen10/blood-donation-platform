/**
 * Real-time signals through Socket.io (see server.mjs).
 * The signal never carries private data, only "something changed". The browser then loads the data
 * through the normal API, which checks permissions.
 * If Socket.io is not running (for example on Vercel), these calls do nothing and the browser polling takes over.
 */
type IoLike = { to(room: string): { emit(event: string, payload?: unknown): void } };

export type RealtimeEvent = "notification" | "message" | "request:update";

export function emitToUser(userId: string, event: RealtimeEvent, payload?: Record<string, string>): void {
  try {
    const io = (globalThis as { __io?: IoLike }).__io;
    io?.to(`user:${userId}`).emit(event, payload);
  } catch (err) {
    console.error("Realtime emit failed", err);
  }
}
