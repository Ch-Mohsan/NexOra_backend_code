const mongoose = require("mongoose");

const followUpSchema = new mongoose.Schema(
  {
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      required: true,
    },

    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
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

    followUpNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    scheduledAt: {
      type: Date,
      required: true,
    },

    sentAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["pending", "sent", "cancelled", "failed"],
      default: "pending",
    },

    // Retry and sending metadata
    attemptCount: {
      type: Number,
      default: 0,
    },

    sendingAt: {
      type: Date,
      default: null,
    },

    lastAttemptAt: {
      type: Date,
      default: null,
    },

    nextRetryAt: {
      type: Date,
      default: null,
    },

    errorMessage: {
      type: String,
      default: null,
      select: false,
    },

    provider: {
      type: String,
      default: null,
    },

    providerMessageId: {
      type: String,
      default: null,
    },

    // Follow-up content
    subject: {
      type: String,
      default: null,
    },

    messageContent: {
      type: String,
      default: null,
    },

    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Indexes for efficient scheduler queries and idempotency
followUpSchema.index({ status: 1, scheduledAt: 1 });
followUpSchema.index({ campaign: 1, message: 1, lead: 1, followUpNumber: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("FollowUp", followUpSchema);
