const FollowUp = require('../models/followUpModel');
const Campaign = require('../models/campaignModel');
const Lead = require('../models/leadModel');
const Message = require('../models/messageModel');
const ActivityLog = require('../models').ActivityLog;
const ApiUsage = require('../models').ApiUsage;
const communicationService = require('./communication/communicationService');

const CONCURRENCY = parseInt(process.env.FOLLOWUP_CONCURRENCY || '4', 10);
const BATCH_SIZE = parseInt(process.env.FOLLOWUP_BATCH_SIZE || '20', 10);
const INTERVAL_MS = parseInt(process.env.FOLLOWUP_SCHEDULER_INTERVAL_MS || '60000', 10);
const MAX_ATTEMPTS = parseInt(process.env.FOLLOWUP_MAX_ATTEMPTS || '3', 10);

let timer = null;
let running = false;

function isRetryableError(err) {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  if (msg.includes('invalid email') || msg.includes('invalid')) return false;
  // treat network/provider errors as retryable
  return true;
}

async function lockDueFollowUp() {
  const now = new Date();
  // find one pending followup due now or retryable
  return FollowUp.findOneAndUpdate(
    {
      status: 'pending',
      scheduledAt: { $lte: now },
      $or: [ { nextRetryAt: null }, { nextRetryAt: { $lte: now } } ],
    },
    { $set: { status: 'sending', sendingAt: now, lastAttemptAt: now }, $inc: { attemptCount: 1 } },
    { new: false }
  );
}

async function processOneFollowUp(followUp) {
  const now = new Date();
  try {
    // sanity checks
    const campaign = followUp.campaign ? await Campaign.findById(followUp.campaign).lean() : null;
    if (campaign && campaign.status === 'completed') {
      await FollowUp.findByIdAndUpdate(followUp._id, { $set: { status: 'cancelled' }, $unset: { sendingAt: 1 } });
      return { status: 'cancelled' };
    }

    const parentMessage = await Message.findById(followUp.message).lean();
    if (!parentMessage || parentMessage.status !== 'sent') {
      await FollowUp.findByIdAndUpdate(followUp._id, { $set: { status: 'cancelled' }, $unset: { sendingAt: 1 } });
      return { status: 'cancelled' };
    }

    const lead = await Lead.findById(followUp.lead).lean();
    if (!lead || !lead.email) {
      await FollowUp.findByIdAndUpdate(followUp._id, { $set: { status: 'failed', errorMessage: 'Lead missing email' }, $unset: { sendingAt: 1 } });
      return { status: 'failed' };
    }

    // If followUp has no messageContent, generate using AI provider baseline
    let body = followUp.messageContent;
    if (!body) {
      const prompt = `Write a brief follow-up email (#${followUp.followUpNumber}) to a previous outreach. Business: ${lead.businessName || ''}. Previous message excerpt: ${String(parentMessage.messageContent).slice(0, 500)}.`;
      const ai = require('./aiProvider');
      const aiRes = await ai.generateText(prompt);
      body = aiRes.text || '';
      await FollowUp.findByIdAndUpdate(followUp._id, { $set: { messageContent: body } });
    }

    const sendResult = await communicationService.send({ channel: 'email', to: lead.email, subject: followUp.subject || '', body, metadata: { user: followUp.user, campaign: followUp.campaign, lead: followUp.lead, followUp: followUp._id } });

    if (!sendResult || !sendResult.providerMessageId) {
      const errMsg = 'Provider did not return providerMessageId';
      // handle retry
      const retryable = isRetryableError(new Error(errMsg));
      if (retryable && followUp.attemptCount < MAX_ATTEMPTS) {
        const nextRetryAt = computeNextRetryAt(followUp.attemptCount);
          await FollowUp.findByIdAndUpdate(followUp._id, { $set: { nextRetryAt, status: 'pending' }, $unset: { sendingAt: 1 } });
        return { status: 'retry' };
      }

      await FollowUp.findByIdAndUpdate(followUp._id, { $set: { status: 'failed', errorMessage: errMsg }, $unset: { sendingAt: 1 } });
      return { status: 'failed' };
    }

    // success: update followup
    await FollowUp.findByIdAndUpdate(followUp._id, { $set: { status: 'sent', sentAt: new Date(), provider: sendResult.provider, providerMessageId: sendResult.providerMessageId }, $unset: { sendingAt: 1 } });

    // activity log
    try {
      await ActivityLog.create({ user: followUp.user, action: 'follow_up_sent', entityType: 'FollowUp', entityId: followUp._id, metadata: { campaign: followUp.campaign, lead: followUp.lead, message: followUp.message, followUpNumber: followUp.followUpNumber, provider: sendResult.provider, providerMessageId: sendResult.providerMessageId } });
    } catch (e) {
      console.warn('Failed to write followup activity log', e.message);
    }

    // api usage
    try {
      const now2 = new Date();
      const allowed = ['openai', 'google', 'resend'];
      const apiProvider = allowed.includes(sendResult.provider) ? sendResult.provider : 'resend';
      await ApiUsage.create({ user: followUp.user, apiProvider, tokensUsed: 0, requestsCount: 1, cost: 0, month: now2.getMonth() + 1, year: now2.getFullYear() });
    } catch (e) {
      console.warn('Failed to record api usage for followup', e.message);
    }

    return { status: 'sent' };
  } catch (err) {
    // on error, determine retryability
    const retryable = isRetryableError(err);
    if (retryable && followUp.attemptCount < MAX_ATTEMPTS) {
      const nextRetryAt = computeNextRetryAt(followUp.attemptCount);
        await FollowUp.findByIdAndUpdate(followUp._id, { $set: { nextRetryAt, status: 'pending', errorMessage: String(err.message).slice(0,1000) }, $unset: { sendingAt: 1 } });
      return { status: 'retry' };
    }

    await FollowUp.findByIdAndUpdate(followUp._id, { $set: { status: 'failed', errorMessage: err.message ? String(err.message).slice(0, 1000) : null }, $unset: { sendingAt: 1 } });
    return { status: 'failed' };
  }
}

function computeNextRetryAt(attemptCount) {
  // attemptCount has been incremented during lock; so attemptCount=1 -> first attempt
  if (attemptCount <= 1) {
    return new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
  }
  if (attemptCount === 2) {
    return new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
  }
  return null; // no further retries
}

async function processBatch() {
  const results = { sent: 0, failed: 0, retry: 0, cancelled: 0 };
  const tasks = [];
  for (let i = 0; i < BATCH_SIZE; i++) {
    tasks.push((async () => {
      const locked = await lockDueFollowUp();
      if (!locked) return null;
      return processOneFollowUp(locked);
    })());

    if (tasks.length >= CONCURRENCY) {
      const res = await Promise.all(tasks.splice(0, tasks.length));
      for (const r of res) {
        if (!r) continue;
        if (r.status === 'sent') results.sent += 1;
        else if (r.status === 'failed') results.failed += 1;
        else if (r.status === 'retry') results.retry += 1;
        else if (r.status === 'cancelled') results.cancelled += 1;
      }
    }
  }

  const remaining = await Promise.all(tasks);
  for (const r of remaining) {
    if (!r) continue;
    if (r.status === 'sent') results.sent += 1;
    else if (r.status === 'failed') results.failed += 1;
    else if (r.status === 'retry') results.retry += 1;
    else if (r.status === 'cancelled') results.cancelled += 1;
  }

  return results;
}

async function tick() {
  try {
    await processBatch();
  } catch (err) {
    console.error('followUpScheduler tick error', err.message);
  }
}

function start() {
  if (running) return;
  running = true;
  timer = setInterval(tick, INTERVAL_MS);
  // run immediately once
  tick().catch((e) => console.error('initial followUpScheduler run failed', e.message));
}

function stop() {
  if (timer) clearInterval(timer);
  running = false;
}

module.exports = { start, stop, processBatch };
