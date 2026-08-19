/**
 * @middleware errorHandler
 * @description Global error-handling middleware.
 *              Catches all errors forwarded via next(err) and returns a
 *              consistent JSON response.
 *
 *              In development mode the full stack trace is included;
 *              in production only the message is sent.
 */

const errorHandler = (err, req, res, _next) => {
  // Default to 500 if no status was set
  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || "Internal Server Error";

  // ── Mongoose: Bad ObjectId ───────────────────────────────────────────
  if (err.name === "CastError" && err.kind === "ObjectId") {
    statusCode = 400;
    message = "Resource not found — invalid ID format";
  }

  // ── Mongoose: Duplicate key ──────────────────────────────────────────
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue).join(", ");
    statusCode = 409;
    message = `Duplicate value for field(s): ${field}`;
  }

  // ── Mongoose: Validation error ───────────────────────────────────────
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    statusCode = 400;
    message = messages.join("; ");
  }

  // ── JWT errors ───────────────────────────────────────────────────────
  if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid token";
  }
  if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Token expired — please log in again";
  }

  // ── Multer file-size error ───────────────────────────────────────────
  if (err.code === "LIMIT_FILE_SIZE") {
    statusCode = 413;
    message = "File too large — maximum size is 5 MB";
  }

  // ── Log in development ──────────────────────────────────────────────
  if (process.env.NODE_ENV === "development") {
    console.error("──── ERROR ────");
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
};

module.exports = { errorHandler };
