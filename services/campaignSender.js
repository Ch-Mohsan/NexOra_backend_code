const mongoose = require('mongoose');
const Message = require('../models/messageModel');
const Campaign = require('../models/campaignModel');
const ActivityLog = require('../models').ActivityLog;
const ApiUsage = require('../models').ApiUsage;
const communicationService = require('./communication/communicationService');

const CONCURRENCY = 4;
const BATCH_SIZE = 20;

async function lockMessage(messageId, userId) {
  const now = new Date();
  return Message.findOneAndUpdate(
    { _id: messageId, user: userId, isDeleted: false, status: { $nin: ['sending', 'sent', 'cancelled'] } },
    { $set: { status: 'sending', sendingAt: now } },
    { new: false }
  );
}

async function processCampaign(campaignId, userId) {
  // process in batches
  const report = { campaignId, total: 0, queued: 0, sent: 0, failed: 0, pending: 0 };

  // find pending messages for campaign
  const pending = await Message.find({ campaign: campaignId, status: 'pending' }).limit(1000).lean();
  report.total = pending.length;
  report.queued = pending.length;
  report.pending = pending.length;

  const chunks = [];
  for (let i = 0; i < pending.length; i += BATCH_SIZE) chunks.push(pending.slice(i, i + BATCH_SIZE));

  for (const chunk of chunks) {
    // process chunk with limited concurrency
    const tasks = [];
    for (const m of chunk) {
      tasks.push((async () => {
        // attempt lock
        const locked = await lockMessage(m._id, userId);
        if (!locked) return null; // skip if couldn't lock

        // update campaign counters: increment sendingMessages; if prior was pending, decrement pendingMessages
        try {
          if (locked.campaign) {
            const priorStatus = locked.status;
            if (priorStatus === 'pending') {
              await Campaign.findByIdAndUpdate(campaignId, { $inc: { sendingMessages: 1, pendingMessages: -1 } });
            } else {
              await Campaign.findByIdAndUpdate(campaignId, { $inc: { sendingMessages: 1 } });
            }
          }
        } catch (e) {
          console.warn('Failed to update campaign sending counter:', e.message);
        }

        try {
          const lead = await require('../models/leadModel').findById(locked.lead).lean();
          if (!lead || !lead.email) {
            await Message.findByIdAndUpdate(locked._id, { $set: { status: 'failed' }, $unset: { sendingAt: 1 } });
            await Campaign.findByIdAndUpdate(campaignId, { $inc: { failedMessages: 1, sendingMessages: -1 } });
            return { status: 'failed' };
          }

          const sendResult = await communicationService.send({ channel: 'email', to: lead.email, subject: locked.subject || '', body: locked.messageContent || '', metadata: { user: userId, campaign: campaignId, lead: lead._id, message: locked._id } });

          if (!sendResult || !sendResult.providerMessageId) {
            await Message.findByIdAndUpdate(locked._id, { $set: { status: 'failed' }, $unset: { sendingAt: 1 } });
            await Campaign.findByIdAndUpdate(campaignId, { $inc: { failedMessages: 1, sendingMessages: -1 } });
            return { status: 'failed' };
          }

          await Message.findByIdAndUpdate(locked._id, { $set: { status: 'sent', sentAt: new Date(), provider: sendResult.provider, providerMessageId: sendResult.providerMessageId, channel: 'email' }, $unset: { sendingAt: 1 } });

          // campaign counters: increment sent, decrement sending
          await Campaign.findByIdAndUpdate(campaignId, { $inc: { sentMessages: 1, sendingMessages: -1 } });

          // activity log
          await ActivityLog.create({ user: userId, action: 'sent_email', entityType: 'Message', entityId: locked._id, ipAddress: null, userAgent: null });

          // api usage
          const now = new Date();
          try {
            const allowed = ['openai', 'google', 'resend'];
            const apiProvider = allowed.includes(sendResult.provider) ? sendResult.provider : 'resend';
            await ApiUsage.create({ user: userId, apiProvider, tokensUsed: 0, requestsCount: 1, cost: 0, month: now.getMonth() + 1, year: now.getFullYear() });
          } catch (e) {
            console.warn('Failed to record API usage:', e.message);
          }

          return { status: 'sent' };
        } catch (err) {
          // mark failed
          await Message.findByIdAndUpdate(locked._id, { $set: { status: 'failed' }, $unset: { sendingAt: 1 } });
          await Campaign.findByIdAndUpdate(campaignId, { $inc: { failedMessages: 1, pendingMessages: -1 } });
          return { status: 'failed' };
        }
      })());

      // throttle concurrency
      if (tasks.length >= CONCURRENCY) {
        const results = await Promise.all(tasks.splice(0, tasks.length));
        for (const r of results) {
          if (!r) continue;
          if (r.status === 'sent') report.sent += 1; else if (r.status === 'failed') report.failed += 1;
        }
      }
    }

    // finish remaining
    const remaining = await Promise.all(tasks);
    for (const r of remaining) {
      if (!r) continue;
      if (r.status === 'sent') report.sent += 1; else if (r.status === 'failed') report.failed += 1;
    }
  }

  report.pending = Math.max(0, report.queued - report.sent - report.failed);
  return report;
}

async function countPendingMessages(campaignId) {
  return Message.countDocuments({ campaign: campaignId, status: 'pending' });
}

module.exports = { processCampaign, countPendingMessages };
