const mongoose = require("mongoose");

const campaignSchema = new mongoose.Schema(
  {
    campaignName: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    leads: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Lead",
      },
    ],

    status: {
      type: String,
      enum: ["draft", "active", "paused", "completed"],
      default: "draft",
    },

    totalLeads: {
      type: Number,
      default: 0,
    },

    totalMessages: {
      type: Number,
      default: 0,
    },

    // Per-status counters for campaign progress
    pendingMessages: {
      type: Number,
      default: 0,
    },

    sendingMessages: {
      type: Number,
      default: 0,
    },

    sentMessages: {
      type: Number,
      default: 0,
    },

    failedMessages: {
      type: Number,
      default: 0,
    },

    cancelledMessages: {
      type: Number,
      default: 0,
    },

    totalReplies: {
      type: Number,
      default: 0,
    },

    conversionRate: {
      type: Number,
      default: 0,
    },

    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Campaign", campaignSchema);
