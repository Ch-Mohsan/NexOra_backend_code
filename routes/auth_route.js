const express = require("express");
const router = express.Router();

const {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
} = require("../controllers/auth_controller");

const { validate } = require("../middleware/validate");
const { protect } = require("../middleware/authMiddleware");
const { registerSchema, loginSchema } = require("../validators/authValidator");
const upload = require("../utils/upload");

// ─── Public Routes ────────────────────────────────────────────────────────────
router.post("/register", validate(registerSchema), register);
router.post("/login", validate(loginSchema), login);

// ─── Protected Routes ────────────────────────────────────────────────────────
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);
router.put(
  "/update-profile",
  protect,
  upload.single("profileImage"),
  updateProfile
);
router.put("/change-password", protect, changePassword);

module.exports = router;
