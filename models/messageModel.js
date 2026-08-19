const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      required: true,
    },

    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    messageContent: {
      type: String,
      required: true,
    },

    generatedByAI: {
      type: Boolean,
      default: true,
    },

    promptUsed: {
      type: String,
      select: false,
    },

    // Email / provider fields
    subject: {
      type: String,
      default: null,
    },

    providerMessageId: {
      type: String,
      default: null,
    },

    provider: {
      type: String,
      default: null,
    },

    channel: {
      type: String,
      enum: ["email", "whatsapp"],
      default: null,
    },

    aiModel: {
      type: String,
      default: null,
    },

    messageType: {
      type: String,
      enum: ["email", "whatsapp", "linkedin"],
      required: true,
    },

    status: {
      type: String,
      enum: ["draft", "pending", "sending", "sent", "delivered", "failed", "replied", "cancelled"],
      default: "draft",
    },

    sentAt: {
      type: Date,
      default: null,
    },

    sendingAt: {
      type: Date,
      default: null,
    },

    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Message", messageSchema);
