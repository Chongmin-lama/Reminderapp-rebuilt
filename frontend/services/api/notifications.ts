import { requestJson } from "./client";
import type { ListNotificationsResponse } from "@/types/api";

export async function listNotifications(params: { unreadOnly?: boolean; limit?: number } = {}) {
  const query = new URLSearchParams();
  if (params.unreadOnly) query.set("unreadOnly", "true");
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query}` : "";

  return requestJson<ListNotificationsResponse>(`/api/v1/notifications${suffix}`, {
    method: "GET",
  });
}

export async function markNotificationRead(notificationId: string) {
  return requestJson<unknown>(`/api/v1/notifications/${notificationId}/read`, {
    method: "POST",
  });
}

export async function markAllNotificationsRead() {
  return requestJson<{ data: { updated: number } }>("/api/v1/notifications/read-all", {
    method: "POST",
  });
}

export async function getUnreadCount() {
  return requestJson<{ data: { unreadCount: number } }>("/api/v1/notifications/unread-count", {
    method: "GET",
  });
}

export async function clearAllNotifications() {
  return requestJson<{ data: { deleted: number } }>("/api/v1/notifications", {
    method: "DELETE",
  });
}

export async function sendSupportMessage(input: {
  message: string;
  secondaryUserId?: string;
}) {
  return requestJson<{ data: { sent: boolean; duplicate: boolean } }>(
    "/api/v1/notifications/support-message",
    { method: "POST", body: JSON.stringify(input) },
  );
}
