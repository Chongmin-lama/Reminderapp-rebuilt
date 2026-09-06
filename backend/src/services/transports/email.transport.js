const nodemailer = require("nodemailer");
const env = require("../../config/env");

let transporter;

function getTransporter() {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPassword || !env.smtpFrom) {
    const error = new Error(
      "Email transport is not configured in this environment.",
    );
    error.code = "transport_not_configured";
    throw error;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: { user: env.smtpUser, pass: env.smtpPassword },
    });
  }
  return transporter;
}

async function sendEmail({ notification, email, to, subject, text } = {}) {
  const recipient = email || to;
  return getTransporter().sendMail({
    from: env.smtpFrom,
    to: recipient,
    subject: subject || notification?.title || "Careminder notification",
    text: text || notification?.safePreview,
  });
}

module.exports = { sendEmail };
