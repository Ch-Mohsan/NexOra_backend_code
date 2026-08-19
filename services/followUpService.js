const mongoose = require('mongoose');
const FollowUp = require('../models/followUpModel');
const Message = require('../models/messageModel');
const Lead = require('../models/leadModel');
const Campaign = require('../models/campaignModel');
const { generateText } = require('./aiProvider');

// Default follow-up sequence (days after previous step)
const DEFAULT_SEQUENCE = [2, 4, 7];

async function createFollowUpsForMessage(messageId, sequence = null) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) throw new Error('Invalid messageId');

  const msg = await Message.findById(messageId).lean();
  if (!msg) throw new Error('Message not found');

  // Only proceed if original message was sent
  if (msg.status !== 'sent') return { created: 0, reason: 'message_not_sent' };

  // Ensure lead exists and has email
  const lead = await Lead.findById(msg.lead).lean();
  if (!lead || !lead.email) return { created: 0, reason: 'lead_missing_email' };

  const campaign = msg.campaign ? await Campaign.findById(msg.campaign).lean() : null;

  const seq = Array.isArray(sequence) && sequence.length > 0 ? sequence : DEFAULT_SEQUENCE;

  // cumulative days
  let cumulativeDays = 0;
  const toCreate = [];
  for (let i = 0; i < seq.length; i++) {
    cumulativeDays += Number(seq[i]);
    const scheduledAt = new Date(msg.sentAt || new Date());
    scheduledAt.setUTCDate(scheduledAt.getUTCDate() + cumulativeDays);

    const followUpNumber = i + 1;

    toCreate.push({
      campaign: msg.campaign || null,
      message: msg._id,
      lead: msg.lead,
      user: msg.user,
      followUpNumber,
      scheduledAt,
      status: 'pending',
    });
  }

  // Insert with idempotency: rely on unique index campaign+message+lead+followUpNumber
  let created = 0;
  for (const doc of toCreate) {
    try {
      await FollowUp.updateOne(
        { campaign: doc.campaign, message: doc.message, lead: doc.lead, followUpNumber: doc.followUpNumber },
        { $setOnInsert: doc },
        { upsert: true }
      );
      created += 1;
    } catch (err) {
      // duplicate key or other error: skip
      if (err.code === 11000) continue;
      throw err;
    }
  }

  return { created };
}

async function getPendingFollowUps(limit = 100) {
  return FollowUp.find({ status: 'pending', scheduledAt: { $lte: new Date() } }).limit(limit).lean();
}

async function cancelFollowUpsForCampaign(campaignId, userId) {
  if (!mongoose.Types.ObjectId.isValid(campaignId)) throw new Error('Invalid campaignId');
  // ownership enforced by controller
  const res = await FollowUp.updateMany({ campaign: campaignId, status: 'pending' }, { $set: { status: 'cancelled' } });
  return res;
}

async function cancelFollowUpsForMessage(messageId, userId) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) throw new Error('Invalid messageId');
  const res = await FollowUp.updateMany({ message: messageId, status: 'pending' }, { $set: { status: 'cancelled' } });
  return res;
}

async function markFollowUpSent(followUpId, provider, providerMessageId) {
  return FollowUp.findByIdAndUpdate(followUpId, { $set: { status: 'sent', sentAt: new Date(), provider, providerMessageId }, $unset: { sendingAt: 1 } }, { new: true });
}

async function markFollowUpFailed(followUpId, errorMessage) {
  return FollowUp.findByIdAndUpdate(followUpId, { $set: { status: 'failed', errorMessage }, $unset: { sendingAt: 1 } }, { new: true });
}

module.exports = {
  createFollowUpsForMessage,
  getPendingFollowUps,
  cancelFollowUpsForCampaign,
  cancelFollowUpsForMessage,
  markFollowUpSent,
  markFollowUpFailed,
};
