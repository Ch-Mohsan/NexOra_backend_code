const mongoose = require("mongoose");

const apiUsageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    apiProvider: {
      type: String,
      enum: ["openai", "google", "resend"],
      required: true,
    },

    tokensUsed: {
      type: Number,
      default: 0,
    },

    requestsCount: {
      type: Number,
      default: 0,
    },

    cost: {
      type: Number,
      default: 0,
    },

    month: {
      type: Number,
      required: true,
    },

    year: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ApiUsage", apiUsageSchema);
