const { verifyToken } = require("../utils/jwt");
const User = require("../models/userModel");

/**
 * @middleware protect
 * @description Verifies JWT from cookie or Authorization header.
 *              Attaches the authenticated user document to `req.user`.
 */
const protect = async (req, res, next) => {
  try {
    let token;

    // 1. Check cookie first, then Authorization header
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    } else if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Not authorized — no token provided",
      });
    }

    // 2. Verify the token
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      const message =
        err.name === "TokenExpiredError"
          ? "Token expired — please log in again"
          : "Invalid token";
      return res.status(401).json({ success: false, message });
    }

    // 3. Find the user and confirm the account is still active
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "User no longer exists" });
    }

    if (!user.isActive || user.isDeleted) {
      return res.status(403).json({
        success: false,
        message: "Account is deactivated or deleted",
      });
    }

    // 4. Attach user to request
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { protect };
