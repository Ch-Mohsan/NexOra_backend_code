const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { campaignLimiter } = require("../middleware/rateLimiter");
const { validate } = require("../middleware/validate");
const {
  campaignCreateSchema,
  campaignUpdateSchema,
} = require("../validators/campaignValidator");
const {
  createCampaign,
  getAllCampaigns,
  getCampaignById,
  updateCampaign,
  deleteCampaign,
} = require("../controllers/campaignController");

router.use(protect);
router.use(campaignLimiter);

router.post("/", validate(campaignCreateSchema), createCampaign);
router.get("/", getAllCampaigns);
router.get("/:id", getCampaignById);
router.patch("/:id", validate(campaignUpdateSchema), updateCampaign);
router.delete("/:id", deleteCampaign);

// Campaign message creation and send
const { createCampaignMessages, sendCampaign } = require('../controllers/campaignController');
const { campaignMessagesSchema } = require('../validators/campaignValidator');

router.post('/:id/messages', validate(campaignMessagesSchema), createCampaignMessages);
router.post('/:id/send', sendCampaign);

module.exports = router;