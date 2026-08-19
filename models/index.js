/**
 * @file models/index.js
 * @description Central barrel export for all Nexora Mongoose models.
 *
 * Import models from here instead of individual files:
 *
 * @example
 * const { User, Lead, Campaign } = require("./models");
 *
 * This guarantees that Mongoose registers all schemas before
 * any populate() call tries to resolve a ref by model name.
 */

const User        = require("./userModel");
const Lead        = require("./leadModel");
const Campaign    = require("./campaignModel");
const Message     = require("./messageModel");
const FollowUp    = require("./followUpModel");
const ActivityLog = require("./activityLogModel");
const UserSetting = require("./userSettingModel");
const ApiUsage    = require("./apiUsageModel");

module.exports = {
  User,
  Lead,
  Campaign,
  Message,
  FollowUp,
  ActivityLog,
  UserSetting,
  ApiUsage,
};
