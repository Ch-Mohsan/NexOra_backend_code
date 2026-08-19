/**
 * @file controllers/leadController.js
 * @description Lead Search module controller for Nexora.
 *
 * Endpoints
 * ─────────
 *  POST   /api/leads/search   – Search businesses via Geoapify Places
 *  GET    /api/leads           – List saved leads (paginated, filterable)
 *  GET    /api/leads/:id       – Single lead details
 *  DELETE /api/leads/:id       – Soft-delete a lead (owner or admin)
 */

const mongoose = require("mongoose");
const { Lead } = require("../models");
const GooglePlacesService = require("../services/googlePlacesService");
const { calculateLeadScore } = require("../utils/leadScoring");

// Instantiate the provider — can be swapped for Yelp, Apollo, etc.
const placesService = new GooglePlacesService();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ═════════════════════════════════════════════════════════════════════════════
// 1. SEARCH LEADS
// ═════════════════════════════════════════════════════════════════════════════
/**
 * POST /api/leads/search
 *
 * Flow:
 *   Validate input → Call Geoapify Places → Enrich →
 *   Deduplicate against DB → Score → Save new leads → Return all results.
 */
const searchLeads = async (req, res, next) => {
  try {
    const { category, city, country } = req.body;
    const userId = req.user._id;

    // ── Step 1: Call the lead provider ──────────────────────────────────
    let rawLeads;
    try {
      rawLeads = await placesService.search(category, city, country);
    } catch (apiError) {
      return res.status(apiError.statusCode || 502).json({
        success: false,
        message: apiError.message || "Failed to retrieve businesses from Geoapify",
      });
    }

    if (!rawLeads || rawLeads.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No businesses found for the given search criteria",
        count: 0,
        leads: [],
      });
    }

    // ── Step 2: Enrich leads with phone / website via Place Details ─────
    let enrichedLeads;
    try {
      enrichedLeads = await placesService.enrichLeads(rawLeads);
    } catch (enrichError) {
      // Non-fatal: proceed with un-enriched data
      console.warn("Lead enrichment partially failed:", enrichError.message);
      enrichedLeads = rawLeads;
    }

    // ── Step 3: Deduplicate & save ─────────────────────────────────────
    const uniqueLeads = [];
    const seenPlaceIds = new Set();

    for (const lead of enrichedLeads) {
      if (!lead.googlePlaceId || seenPlaceIds.has(lead.googlePlaceId)) {
        continue;
      }

      seenPlaceIds.add(lead.googlePlaceId);
      uniqueLeads.push(lead);
    }

    const placeIds = uniqueLeads.map((lead) => lead.googlePlaceId);
    const existingLeads = placeIds.length
      ? await Lead.find({
          googlePlaceId: { $in: placeIds },
          retrievedBy: userId,
          isDeleted: false,
        }).lean()
      : [];

    const existingPlaceIds = new Set(existingLeads.map((lead) => lead.googlePlaceId));
    const newLeadPayloads = uniqueLeads
      .filter((lead) => !existingPlaceIds.has(lead.googlePlaceId))
      .map((lead) => ({
        ...lead,
        leadScore: calculateLeadScore(lead, category),
        retrievedBy: userId,
      }));

    const savedLeads = newLeadPayloads.length
      ? await Lead.insertMany(newLeadPayloads, { ordered: false })
      : [];

    const allLeads = [...savedLeads, ...existingLeads];

    return res.status(200).json({
      success: true,
      message: `Found ${allLeads.length} businesses (${savedLeads.length} new, ${existingLeads.length} already saved)`,
      count: allLeads.length,
      newCount: savedLeads.length,
      existingCount: existingLeads.length,
      leads: allLeads,
    });
  } catch (error) {
    next(error);
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// 2. GET ALL LEADS (paginated)
// ═════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/leads
 *
 * Query params:
 *   page     – current page (default 1)
 *   limit    – results per page (default 20, max 100)
 *   sort     – field to sort by (default "createdAt")
 *   order    – "asc" | "desc" (default "desc")
 *   category – filter by category (partial match)
 *   city     – filter by city
 *   country  – filter by country
 *   minScore – minimum lead score
 */
const getAllLeads = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // ── Pagination ──────────────────────────────────────────────────────
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    // ── Sorting ─────────────────────────────────────────────────────────
    const allowedSortFields = [
      "createdAt", "updatedAt", "leadScore", "businessName",
      "rating", "reviewCount", "category", "city",
    ];
    const sortField = allowedSortFields.includes(req.query.sort)
      ? req.query.sort
      : "createdAt";
    const sortOrder = req.query.order === "asc" ? 1 : -1;

    // ── Filtering ───────────────────────────────────────────────────────
    const filter = {
      retrievedBy: userId,
      isDeleted: false,
    };

    if (req.query.category) {
      // Case-insensitive partial match
      filter.category = { $regex: escapeRegex(req.query.category), $options: "i" };
    }
    if (req.query.city) {
      filter.city = { $regex: `^${escapeRegex(req.query.city)}$`, $options: "i" };
    }
    if (req.query.country) {
      filter.country = { $regex: `^${escapeRegex(req.query.country)}$`, $options: "i" };
    }
    if (req.query.minScore) {
      const minScore = parseInt(req.query.minScore, 10);
      if (!isNaN(minScore)) {
        filter.leadScore = { $gte: minScore };
      }
    }

    // ── Execute query ───────────────────────────────────────────────────
    const [leads, total] = await Promise.all([
      Lead.find(filter)
        .sort({ [sortField]: sortOrder })
        .skip(skip)
        .limit(limit)
        .lean(),
      Lead.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit),
      count: leads.length,
      leads,
    });
  } catch (error) {
    next(error);
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// 3. GET SINGLE LEAD
// ═════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/leads/:id
 */
const getLeadById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID format",
      });
    }

    const lead = await Lead.findOne({
      _id: id,
      retrievedBy: req.user._id,
      isDeleted: false,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    return res.status(200).json({
      success: true,
      lead,
    });
  } catch (error) {
    next(error);
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// 4. DELETE LEAD (soft delete)
// ═════════════════════════════════════════════════════════════════════════════
/**
 * DELETE /api/leads/:id
 *
 * Only the lead owner or an admin can delete.
 */
const deleteLead = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID format",
      });
    }

    const lead = await Lead.findOne({ _id: id, isDeleted: false });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    // Ownership / admin check
    const isOwner = lead.retrievedBy.toString() === req.user._id.toString();
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Forbidden — you can only delete your own leads",
      });
    }

    // Soft delete
    lead.isDeleted = true;
    await lead.save();

    return res.status(200).json({
      success: true,
      message: "Lead deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchLeads,
  getAllLeads,
  getLeadById,
  deleteLead,
};
