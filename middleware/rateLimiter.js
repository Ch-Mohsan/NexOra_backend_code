const rateLimit = require("express-rate-limit");

const buildRateLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
    handler: (req, res, _next, options) => {
      res.status(options.statusCode).json(options.message);
    },
  });

const authLimiter = buildRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many authentication requests. Please try again later.",
});

const leadSearchLimiter = buildRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 30,
  message: "Too many lead search requests. Please try again later.",
});

const aiMessageLimiter = buildRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: "Too many AI message generation requests. Please try again later.",
});

const campaignLimiter = buildRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 100,
  message: "Too many campaign API requests. Please try again later.",
});

const emailLimiter = buildRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 50,
  message: "Too many email send requests. Please try again later.",
});

module.exports = {
  authLimiter,
  leadSearchLimiter,
  aiMessageLimiter,
  campaignLimiter,
  emailLimiter,
};