/**
 * Email transport placeholder.
 *
 * Email was the least-requested channel in the survey (12.1%), so it is
 * deliberately the last channel implemented. The interface is fixed now so the
 * notification engine and the Admin failure-monitoring screen do not change
 * when a real SMTP provider is configured.
 *
 * Throwing "transport_not_configured" is intentional: it records an honest
 * failure on the notification row rather than silently reporting a delivery
 * that never happened.
 */

async function sendEmail() {
  const error = new Error("Email transport is not configured in this environment.");
  error.code = "transport_not_configured";
  throw error;
}

module.exports = { sendEmail };
