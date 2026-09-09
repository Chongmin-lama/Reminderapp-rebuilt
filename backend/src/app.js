const express = require("express");
const helmet = require("helmet");
const mongoose = require("mongoose");
const env = require("./config/env");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const careConnectionRoutes = require("./routes/care-connection.routes");
const taskRoutes = require("./routes/task.routes");
const checkInRoutes = require("./routes/check-in.routes");
const notificationRoutes = require("./routes/notification.routes");
const fileRoutes = require("./routes/file.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const reportRoutes = require("./routes/report.routes");
const deviceRoutes = require("./routes/device.routes");
const adminRoutes = require("./routes/admin.routes");
const supportRoutes = require("./routes/support.routes");
const {
  requestContext,
  notFound,
  errorHandler,
} = require("./middleware/error.middleware");

const app = express();

app.disable("x-powered-by");

// Express is behind a reverse proxy in the AWS target architecture; trusting
// one hop keeps req.ip accurate for rate limiting and audit logging without
// letting a client spoof the whole X-Forwarded-For chain.
app.set("trust proxy", 1);

app.use(requestContext);
app.use(helmet());

// The mobile client is not a browser origin, so CORS stays closed by default
// and is opened only for explicitly configured development origins.
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && env.allowedOrigins.includes(origin)) {
    res.set("access-control-allow-origin", origin);
    res.set("vary", "Origin");
    res.set(
      "access-control-allow-headers",
      "authorization, content-type, x-request-id",
    );
    res.set(
      "access-control-allow-methods",
      "GET, POST, PATCH, DELETE, OPTIONS",
    );
    if (req.method === "OPTIONS") return res.status(204).end();
  }
  return next();
});

// Uploads carry base64 bodies that can exceed the shared JSON limit, so the
// file router (with its own parser) is mounted before the global one.
app.use("/api/v1/files", fileRoutes);

app.use(express.json({ limit: "100kb", strict: true }));

app.get("/health", (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  res.status(databaseConnected ? 200 : 503).json({
    data: {
      status: databaseConnected ? "ok" : "unavailable",
      database: databaseConnected ? "connected" : "disconnected",
    },
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/care-connections", careConnectionRoutes);
app.use("/api/v1/tasks", taskRoutes);
app.use("/api/v1/check-ins", checkInRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/api/v1/devices", deviceRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/support", supportRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
