const express = require("express");
const router = express.Router();

const {
  searchLeads,
  getAllLeads,
  getLeadById,
  deleteLead,
} = require("../controllers/leadController");

const { validate } = require("../middleware/validate");
const { protect } = require("../middleware/authMiddleware");
const { leadSearchSchema } = require("../validators/leadValidator");

// ─── All routes require authentication ────────────────────────────────────────
router.use(protect);

// ─── Lead Endpoints ──────────────────────────────────────────────────────────
router.post("/search", validate(leadSearchSchema), searchLeads);
router.get("/", getAllLeads);
router.get("/:id", getLeadById);
router.delete("/:id", deleteLead);

module.exports = router;
