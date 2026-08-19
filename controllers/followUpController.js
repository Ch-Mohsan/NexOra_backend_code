const FollowUp = require('../models/followUpModel');
const mongoose = require('mongoose');
const followUpService = require('../services/followUpService');

async function listFollowUps(req, res, next) {
  try {
    const query = { user: req.user._id, isDeleted: false };
    if (req.query.campaignId && mongoose.Types.ObjectId.isValid(req.query.campaignId)) query.campaign = req.query.campaignId;
    if (req.query.leadId && mongoose.Types.ObjectId.isValid(req.query.leadId)) query.lead = req.query.leadId;

    const items = await FollowUp.find(query).sort({ scheduledAt: 1 }).lean();
    return res.status(200).json({ success: true, count: items.length, data: items });
  } catch (err) { next(err); }
}

async function getFollowUp(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const f = await FollowUp.findOne({ _id: id, user: req.user._id, isDeleted: false }).lean();
    if (!f) return res.status(404).json({ success: false, message: 'FollowUp not found' });
    return res.status(200).json({ success: true, data: f });
  } catch (err) { next(err); }
}

async function cancelFollowUp(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const f = await FollowUp.findOne({ _id: id, user: req.user._id, isDeleted: false });
    if (!f) return res.status(404).json({ success: false, message: 'FollowUp not found' });
    if (f.status === 'sent') return res.status(409).json({ success: false, message: 'Already sent' });
    f.status = 'cancelled';
    await f.save();
    return res.status(200).json({ success: true, message: 'FollowUp cancelled' });
  } catch (err) { next(err); }
}

async function cancelFollowUpsForCampaignController(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid campaign id' });
    // ensure ownership of campaign is checked elsewhere or rely on campaign's user
    const result = await followUpService.cancelFollowUpsForCampaign(id, req.user._id);
    return res.status(200).json({ success: true, message: 'Pending follow-ups cancelled', data: result });
  } catch (err) { next(err); }
}

module.exports = { listFollowUps, getFollowUp, cancelFollowUp, cancelFollowUpsForCampaignController };
