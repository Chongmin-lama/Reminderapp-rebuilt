/**
 * Expo push transport.
 *
 * Isolated behind a single function so the notification engine has no knowledge
 * of the provider. Swapping Expo for FCM/APNs directly, or stubbing this in a
 * test, requires no change to notification.service.js.
 *
 * Only `title` and `safePreview` are ever sent: the full notification body is
 * fetched in-app after the person unlocks their phone.
 */

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";

function isExpoPushToken(token) {
  return typeof token === "string" && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

async function sendExpoPush({ notification, tokens }) {
  const validTokens = (tokens || []).filter(isExpoPushToken);

  if (!validTokens.length) {
    const error = new Error("No registered push token for this recipient.");
    error.code = "no_push_token";
    throw error;
  }

  const messages = validTokens.map((token) => ({
    to: token,
    title: notification.title,
    body: notification.safePreview,
    sound: "default",
    data: {
      notificationId: String(notification._id),
      kind: notification.kind,
      relatedEntity: notification.relatedEntity,
    },
  }));

  const response = await fetch(EXPO_PUSH_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    const error = new Error(`Expo push responded ${response.status}`);
    error.code = `expo_http_${response.status}`;
    throw error;
  }

  const payload = await response.json();
  const tickets = payload?.data || [];
  const firstError = tickets.find((ticket) => ticket.status === "error");

  if (firstError) {
    const error = new Error(firstError.message || "Expo push rejected the message.");
    error.code = firstError.details?.error || "expo_rejected";
    throw error;
  }

  return { messageId: tickets[0]?.id };
}

module.exports = { sendExpoPush, isExpoPushToken };
