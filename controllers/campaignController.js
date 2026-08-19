const mongoose = require("mongoose");
const { Campaign } = require("../models");

const isValidObjectId = (value) => mongoose.Types.ObjectId.isValid(value);

const getOwnedCampaign = async (id, userId, { lean = false } = {}) => {
  if (!isValidObjectId(id)) {
    return { error: { status: 400, message: "Invalid campaign ID format" } };
  }

  const query = Campaign.findOne({
    _id: id,
    user: userId,
    isDeleted: false,
  });

  const campaign = lean ? await query.lean() : await query;

  if (!campaign) {
    return { error: { status: 404, message: "Campaign not found" } };
  }

  return { campaign };
};

const ensureLeadsArray = (campaign) => {
  if (!campaign) return campaign;
  // If campaign is a plain object (lean) or mongoose doc, normalize `leads`
  if (Array.isArray(campaign)) {
    return campaign.map((c) => ensureLeadsArray(c));
  }

  if (!Array.isArray(campaign.leads)) {
    campaign.leads = [];
  }

  return campaign;
};

const createCampaign = async (req, res, next) => {
  try {
    const { campaignName, description, leads = [], status = "draft" } = req.body;
    const normalizedLeads = Array.isArray(leads) ? [...new Set(leads)] : [];

    let campaign = await Campaign.create({
      campaignName,
      description,
      leads: normalizedLeads,
      status,
      user: req.user._id,
      totalLeads: normalizedLeads.length,
    });

    campaign = campaign.toObject ? campaign.toObject() : campaign;
    campaign = ensureLeadsArray(campaign);

    return res.status(201).json({
      success: true,
      message: "Campaign created successfully",
      campaign,
    });
  } catch (error) {
    next(error);
  }
};

const getAllCampaigns = async (req, res, next) => {
  try {
    let campaigns = await Campaign.find({
      user: req.user._id,
      isDeleted: false,
    })
      .sort({ createdAt: -1 })
      .lean();

    campaigns = campaigns.map((c) => ensureLeadsArray(c));

    return res.status(200).json({
      success: true,
      count: campaigns.length,
      campaigns,
    });
  } catch (error) {
    next(error);
  }
};

const getCampaignById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await getOwnedCampaign(id, req.user._id, { lean: true });
    if (result.error) {
      return res.status(result.error.status).json({ success: false, message: result.error.message });
    }

    const campaign = ensureLeadsArray(result.campaign);

    return res.status(200).json({
      success: true,
      campaign,
    });
  } catch (error) {
    next(error);
  }
};

const updateCampaign = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await getOwnedCampaign(id, req.user._id);
    if (result.error) {
      return res.status(result.error.status).json({ success: false, message: result.error.message });
    }

    let campaign = result.campaign;

    const { campaignName, description, leads, status } = req.body;

    if (campaignName !== undefined) campaign.campaignName = campaignName;
    if (description !== undefined) campaign.description = description;
    if (Array.isArray(leads)) {
      const normalizedLeads = [...new Set(leads)];
      campaign.leads = normalizedLeads;
      campaign.totalLeads = normalizedLeads.length;
    }
    if (status !== undefined) campaign.status = status;

    await campaign.save();

    campaign = campaign.toObject ? campaign.toObject() : campaign;
    campaign = ensureLeadsArray(campaign);

    return res.status(200).json({
      success: true,
      message: "Campaign updated successfully",
      campaign,
    });
  } catch (error) {
    next(error);
  }
};

const deleteCampaign = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await getOwnedCampaign(id, req.user._id);
    if (result.error) {
      return res.status(result.error.status).json({ success: false, message: result.error.message });
    }

    const campaign = result.campaign;

    campaign.isDeleted = true;
    await campaign.save();

    return res.status(200).json({
      success: true,
      message: "Campaign deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCampaign,
  getAllCampaigns,
  getCampaignById,
  updateCampaign,
  deleteCampaign,
  // campaign messages and send handlers
  createCampaignMessages,
  sendCampaign,
};

async function createCampaignMessages(req, res, next) {
  try {
    const { id } = req.params;
    const { leadIds, type = 'email', tone, language, goal, maxWords } = req.body;

    // verify campaign ownership
    const result = await getOwnedCampaign(id, req.user._id);
    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });
    const campaign = result.campaign;

    // validate leads and create messages
    const created = [];
    for (const leadId of leadIds) {
      const lead = await require('../models/leadModel').findOne({ _id: leadId, retrievedBy: req.user._id, isDeleted: false });
      if (!lead) continue; // skip invalid leads
      if (!lead.email || typeof lead.email !== 'string') continue;
      // simple email validation
      const email = String(lead.email).trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;

      // generate message using existing AI provider
      const { generateText } = require('../services/aiProvider');
      const userSetting = await require('../models').UserSetting.findOne({ user: req.user._id }).lean();
      const userObject = req.user.toObject ? req.user.toObject() : req.user;

      const promptBuilder = require('../controllers/messageController').buildPrompt;
      const prompt = promptBuilder({ lead, user: { ...userObject, companyName: userSetting?.companyName, company: userSetting?.companyName, service: userSetting?.service, serviceName: userSetting?.service }, type, tone, language, goal, maxWords });

      const aiResult = await generateText(prompt);

      const Message = require('../models/messageModel');
      const newMsg = await Message.create({
        campaign: campaign._id,
        lead: lead._id,
        user: req.user._id,
        messageContent: aiResult.text,
        subject: null,
        channel: 'email',
        messageType: type,
        status: 'pending',
      });

      created.push(newMsg._id);
    }

    // update campaign counters
    if (created.length > 0) {
      await campaign.updateOne({ $inc: { totalMessages: created.length, pendingMessages: created.length } });
    }

    return res.status(201).json({ success: true, message: 'Messages prepared', data: { created: created.length } });
  } catch (err) {
    next(err);
  }
}

// campaign sending controller
async function sendCampaign(req, res, next) {
  try {
    const { id } = req.params;
    const sync = req.query && req.query.sync === 'true';

    const result = await getOwnedCampaign(id, req.user._id);
    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });

    const campaign = result.campaign;

    const campaignSender = require('../services/campaignSender');

    // Start async processing and return queued counts
    const pendingCount = await campaignSender.countPendingMessages(campaign._id);

    if (sync) {
      const report = await campaignSender.processCampaign(campaign._id, req.user._id);
      return res.status(200).json({ success: true, data: report });
    } else {
      // fire-and-forget
      campaignSender.processCampaign(campaign._id, req.user._id).catch((e) => console.error('campaignSender error', e.message));
      return res.status(200).json({ success: true, data: { campaignId: campaign._id, queued: pendingCount } });
    }
  } catch (err) {
    next(err);
  }
}