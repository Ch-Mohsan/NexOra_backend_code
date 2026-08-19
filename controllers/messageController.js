const sanitizeHtml = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();

const { Lead, Campaign, Message, UserSetting } = require("../models");
const { generateText } = require("../services/aiProvider");
const { calculateLeadScore } = require("../utils/leadScoring");
const communicationService = require("../services/communication/communicationService");
const ActivityLog = require("../models").ActivityLog;
const ApiUsage = require("../models").ApiUsage;
const followUpService = require('../services/followUpService');

const buildPrompt = ({ lead, user, type, tone, language, goal, maxWords }) => {
  const lines = [
    `Generate a professional ${type} message.`,
    `Business Name: ${sanitizeHtml(lead.businessName)}`,
    `Category: ${sanitizeHtml(lead.category || "")}`,
    `City: ${sanitizeHtml(lead.city || "")}`,
    `Country: ${sanitizeHtml(lead.country || "")}`,
    `Business Rating: ${lead.rating ?? "N/A"}`,
    `Website: ${sanitizeHtml(lead.website || "N/A")}`,
    `Lead Score: ${calculateLeadScore(lead, lead.category)}`,
    `User Name: ${sanitizeHtml(user.fullName)}`,
    `User Company: ${sanitizeHtml(user.companyName || user.company || "Nexora")}`,
    `Service: ${sanitizeHtml(user.service || user.serviceName || "Website Development")}`,
    `Goal: ${sanitizeHtml(goal)}`,
    `Tone: ${sanitizeHtml(tone)}`,
    `Language: ${sanitizeHtml(language)}`,
    `Maximum Words: ${maxWords}`,
    "Generate only the message.",
  ];

  return lines.join("\n\n");
};

const generateMessage = async (req, res, next) => {
  try {
    const { leadId, campaignId, type, tone, language, goal, maxWords, provider } = req.body;
    const selectedProvider = provider || process.env.AI_PROVIDER || "gemini";

    const [lead, campaign, userSetting] = await Promise.all([
      Lead.findOne({ _id: leadId, retrievedBy: req.user._id, isDeleted: false }),
      campaignId
        ? Campaign.findOne({ _id: campaignId, user: req.user._id, isDeleted: false })
        : Promise.resolve(null),
      UserSetting.findOne({ user: req.user._id }).lean(),
    ]);

    if (!lead) {
      return res.status(404).json({ success: false, message: "Invalid Lead" });
    }

    if (campaignId && !campaign) {
      return res.status(404).json({ success: false, message: "Invalid Campaign" });
    }

    const safeGoal = sanitizeHtml(goal).slice(0, 500);
    const safeTone = sanitizeHtml(tone);
    const safeLanguage = sanitizeHtml(language);

    const prompt = buildPrompt({
      lead,
      user: {
        ...req.user.toObject?.(),
        companyName: userSetting?.companyName,
        company: userSetting?.companyName,
        service: userSetting?.service,
        serviceName: userSetting?.service,
      },
      type,
      tone: safeTone,
      language: safeLanguage,
      goal: safeGoal,
      maxWords,
    });

    const startedAt = Date.now();
    const aiResult = await generateText(prompt, selectedProvider);
    const generationTimeMs = Date.now() - startedAt;

    const savedMessage = campaign
      ? await Message.create({
          campaign: campaign._id,
          lead: lead._id,
          user: req.user._id,
          messageContent: aiResult.text,
          generatedByAI: true,
          promptUsed: prompt,
          aiModel: aiResult.modelName || aiResult.model || null,
          messageType: type,
          status: "draft",
        })
      : null;

    return res.status(201).json({
      success: true,
      message: "Message generated successfully",
      data: {
        id: savedMessage?._id || null,
        leadId: lead._id,
        campaignId: campaign?._id || null,
        provider: selectedProvider,
        prompt,
        generatedText: aiResult.text,
        modelName: aiResult.modelName || aiResult.model || null,
        tokenUsage: aiResult.raw?.usage || null,
        generationTimeMs,
        createdAt: savedMessage?.createdAt || null,
      },
    });
  } catch (error) {
    if (error.name === "AbortError") {
      error.statusCode = 504;
      error.message = "API Timeout";
    }
    next(error);
  }
};

module.exports = { generateMessage };
module.exports.buildPrompt = buildPrompt;

const sendMessage = async (req, res, next) => {
  try {
    const { messageId } = req.body;
    const userId = req.user._id;

    if (!messageId) {
      return res.status(400).json({ success: false, message: "messageId is required" });
    }

    // Atomic transition: set status to 'sending' only if message is owned by user,
    // not deleted, and not already sending/sent/cancelled
    const now = new Date();
    // Acquire atomic lock and return the PRE-UPDATE document so we can inspect prior status
    const lockedMessage = await Message.findOneAndUpdate(
      {
        _id: messageId,
        user: userId,
        isDeleted: false,
        status: { $nin: ["sending", "sent", "cancelled"] },
      },
      { $set: { status: "sending", sendingAt: now } },
      { new: false }
    );

    if (!lockedMessage) {
      return res.status(409).json({ success: false, message: "Message is already sent, sending, cancelled, or unavailable" });
    }

    // Update campaign counters: increment sendingMessages; if prior was pending, decrement pendingMessages
    try {
      if (lockedMessage.campaign) {
        const priorStatus = lockedMessage.status;
        if (priorStatus === 'pending') {
          await Campaign.findByIdAndUpdate(lockedMessage.campaign, { $inc: { sendingMessages: 1, pendingMessages: -1 } });
        } else {
          await Campaign.findByIdAndUpdate(lockedMessage.campaign, { $inc: { sendingMessages: 1 } });
        }
      }
    } catch (e) {
      console.warn('Failed to update campaign sending counter:', e.message);
    }

    // Retrieve lead
    const lead = await Lead.findOne({ _id: lockedMessage.lead, isDeleted: false });
    if (!lead) {
      // revert to failed
      await Message.findOneAndUpdate({ _id: messageId, status: "sending" }, { $set: { status: "failed" }, $unset: { sendingAt: 1 } });
      return res.status(404).json({ success: false, message: "Associated lead not found" });
    }

    if (!lead.email || typeof lead.email !== 'string' || String(lead.email).trim() === '') {
      await Message.findOneAndUpdate({ _id: messageId, status: "sending" }, { $set: { status: "failed" }, $unset: { sendingAt: 1 } });
      return res.status(400).json({ success: false, message: "Lead does not have an email address" });
    }

    // Basic email validation (reasonable): simple regex
    const email = String(lead.email).trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      await Message.findOneAndUpdate({ _id: messageId, status: "sending" }, { $set: { status: "failed" }, $unset: { sendingAt: 1 } });
      return res.status(400).json({ success: false, message: "Lead email is invalid" });
    }

    // Validate content
    const subject = lockedMessage.subject || null;
    const body = lockedMessage.messageContent || null;

    if (!body || String(body).trim() === "") {
      await Message.findOneAndUpdate({ _id: messageId, status: "sending" }, { $set: { status: "failed" }, $unset: { sendingAt: 1 } });
      return res.status(400).json({ success: false, message: "Message content is empty" });
    }

    // Send via communicationService
    const sendResult = await communicationService.send({
      channel: "email",
      to: email,
      subject: subject || "",
      body,
      metadata: { user: userId, campaign: lockedMessage.campaign, lead: lead._id, message: lockedMessage._id },
    });

    // Require providerMessageId
    if (!sendResult || !sendResult.providerMessageId) {
      // mark failed and do not create logs or increment
      await Message.findOneAndUpdate({ _id: messageId, status: "sending" }, { $set: { status: "failed" }, $unset: { sendingAt: 1 } });
      const err = new Error("Provider did not return a providerMessageId");
      err.statusCode = 502;
      throw err;
    }

    // Update message on success
    const updatedMessage = await Message.findByIdAndUpdate(
      messageId,
      {
        $set: {
          status: "sent",
          sentAt: new Date(),
          provider: sendResult.provider,
          providerMessageId: sendResult.providerMessageId,
          channel: "email",
        },
        $unset: { sendingAt: 1 },
      },
      { new: true }
    );

    // Update campaign counters if present
    if (updatedMessage.campaign) {
      // Decrement sendingMessages and increment sentMessages
      await Campaign.findByIdAndUpdate(updatedMessage.campaign, { $inc: { sentMessages: 1, sendingMessages: -1 } });
    }

    // Record activity log
    try {
      await ActivityLog.create({
        user: userId,
        action: "sent_email",
        entityType: "Message",
        entityId: updatedMessage._id,
        ipAddress: req.ip,
        userAgent: req.get("User-Agent") || null,
      });
    } catch (err) {
      // non-fatal
      console.warn("Failed to write activity log:", err.message);
    }

    // Record API usage if model supports 'resend'
    try {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const allowed = ["openai", "google", "resend"];
      const apiProvider = allowed.includes(sendResult.provider) ? sendResult.provider : "resend";
      await ApiUsage.create({
        user: userId,
        apiProvider,
        tokensUsed: 0,
        requestsCount: 1,
        cost: 0,
        month,
        year,
      });
    } catch (err) {
      // non-fatal
      console.warn("Failed to record API usage:", err.message);
    }

    // Create follow-ups for this message (idempotent) if applicable
    try {
      await followUpService.createFollowUpsForMessage(updatedMessage._id);
    } catch (e) {
      console.warn('Failed to create follow-ups for message:', e.message);
    }

    return res.status(200).json({
      success: true,
      message: "Email sent successfully",
      data: {
        messageId: updatedMessage._id,
        providerMessageId: updatedMessage.providerMessageId,
        status: updatedMessage.status,
      },
    });
  } catch (error) {
    // Attempt to mark message as failed (unconditional if it was in 'sending')
    try {
      if (req && req.body && req.body.messageId) {
        const msgId = req.body.messageId;
        await Message.findOneAndUpdate({ _id: msgId, status: "sending" }, { $set: { status: "failed" }, $unset: { sendingAt: 1 } });
        // decrement sendingMessages and increment failedMessages on campaign
        try {
          const prior = await Message.findById(msgId).lean();
          if (prior && prior.campaign) {
            await Campaign.findByIdAndUpdate(prior.campaign, { $inc: { failedMessages: 1, sendingMessages: -1 } });
          }
        } catch (e) {
          console.warn('Failed to update campaign counters on failure:', e.message);
        }
      }
    } catch (e) {
      console.warn("Failed to mark message as failed:", e.message);
    }

    next(error);
  }
};

module.exports.sendMessage = sendMessage;