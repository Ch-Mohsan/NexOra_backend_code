require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const path = require("path");

const connectDB = require("./utils/db");
const { errorHandler } = require("./middleware/errorHandler");
const { authLimiter, leadSearchLimiter, aiMessageLimiter } = require("./middleware/rateLimiter");
const hpp = require("hpp");
const sanitizeRequest = require("./middleware/sanitizeRequest");

const app = express();

// ─── Connect Database ─────────────────────────────────────────────────────────
connectDB();

// ─── Security Middleware ──────────────────────────────────────────────────────
app.use(helmet());
app.use(sanitizeRequest);
app.use(hpp());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use("/api/auth", authLimiter);
app.use("/api/leads/search", leadSearchLimiter);
app.use("/api/messages/generate", aiMessageLimiter);

// ─── General Middleware ───────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ─── Static Files (uploaded images) ──────────────────────────────────────────
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/auth",      require("./routes/auth_route"));
// app.use("/api/users",     require("./routes/userRoutes"));
app.use("/api/leads",     require("./routes/filterRoutes"));
app.use("/api/leads",     require("./routes/leadRoutes"));
app.use("/api/campaigns", require("./routes/campaignRoutes"));
app.use("/api/messages",  require("./routes/messageRoutes"));
app.use("/api/followups", require("./routes/followUpRoutes"));
// app.use("/api/logs",      require("./routes/activityLogRoutes"));
// app.use("/api/settings",  require("./routes/userSettingRoutes"));
// app.use("/api/usage",     require("./routes/apiUsageRoutes"));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "OK", message: "Nexora API is running" });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// start follow-up scheduler if enabled
try {
  const followUpScheduler = require('./services/followUpScheduler');
  const enabled = process.env.FOLLOWUP_SCHEDULER_ENABLED !== 'false';
  if (enabled) {
    followUpScheduler.start();
    console.log('FollowUp scheduler started');
  }
} catch (err) {
  console.warn('Failed to start FollowUp scheduler:', err.message);
}
