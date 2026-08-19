const mongoose = require("mongoose");

const userSettingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    timezone: {
      type: String,
      default: "UTC",
    },

    preferredMessageType: {
      type: String,
      enum: ["email", "whatsapp", "linkedin"],
      default: "email",
    },

    defaultAiModel: {
      type: String,
      default: "gpt-4o",
    },

    notificationEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("UserSetting", userSettingSchema);
