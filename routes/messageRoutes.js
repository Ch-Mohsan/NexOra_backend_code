const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { validate } = require("../middleware/validate");
const { messageGenerateSchema } = require("../validators/messageValidator");
const { generateMessage } = require("../controllers/messageController");

router.use(protect);

router.post("/generate", validate(messageGenerateSchema), generateMessage);

const { messageSendSchema } = require("../validators/messageValidator");
const { emailLimiter } = require("../middleware/rateLimiter");
const { sendMessage } = require("../controllers/messageController");

router.post("/send", emailLimiter, validate(messageSendSchema), sendMessage);

module.exports = router;