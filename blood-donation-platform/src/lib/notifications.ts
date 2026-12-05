import Notification from "@/models/Notification";
import { NOTIFICATION_TYPES } from "@/lib/constants";
import { emitToUser } from "@/lib/realtime";

// Taken from the constants list, so a new type only has to be added in one place.
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Create an in-app notification. Email / Telegram delivery comes later via services/notify.ts. */
export async function notifyInApp(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  requestId?: string;
}) {
  const created = await Notification.create({
    user: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    request: params.requestId ?? null,
    channels: ["in_app"],
  });
  // Tell the user's open browser tabs right away (the bell, the request page and the notifications list refresh)
  emitToUser(params.userId, "notification", params.requestId ? { requestId: params.requestId } : undefined);
  return created;
}
