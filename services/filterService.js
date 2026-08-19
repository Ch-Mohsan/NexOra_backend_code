const { Lead } = require("../models");

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildFilterQuery = (userId, query) => {
  const filter = {
    retrievedBy: userId,
    isDeleted: false,
  };

  const searchTerm = query.keyword || query.businessName;
  if (searchTerm) {
    filter.businessName = { $regex: escapeRegex(searchTerm), $options: "i" };
  }

  if (query.category) filter.category = { $regex: escapeRegex(query.category), $options: "i" };
  if (query.city) filter.city = { $regex: `^${escapeRegex(query.city)}$`, $options: "i" };
  if (query.country) filter.country = { $regex: `^${escapeRegex(query.country)}$`, $options: "i" };
  if (query.source) filter.source = query.source;

  if (query.hasWebsite === "true") filter.website = { $nin: [null, ""] };
  if (query.hasWebsite === "false") filter.$or = [...(filter.$or || []), { website: null }, { website: "" }];
  if (query.hasPhone === "true") filter.phone = { $nin: [null, ""] };
  if (query.hasPhone === "false") filter.$or = [...(filter.$or || []), { phone: null }, { phone: "" }];
  if (query.hasEmail === "true") filter.email = { $nin: [null, ""] };
  if (query.hasEmail === "false") filter.$or = [...(filter.$or || []), { email: null }, { email: "" }];

  if (query.minRating !== undefined || query.maxRating !== undefined) {
    filter.rating = {};
    if (query.minRating !== undefined) filter.rating.$gte = query.minRating;
    if (query.maxRating !== undefined) filter.rating.$lte = query.maxRating;
  }

  if (query.minReviews !== undefined || query.maxReviews !== undefined) {
    filter.reviewCount = {};
    if (query.minReviews !== undefined) filter.reviewCount.$gte = query.minReviews;
    if (query.maxReviews !== undefined) filter.reviewCount.$lte = query.maxReviews;
  }

  if (query.minLeadScore !== undefined || query.maxLeadScore !== undefined) {
    filter.leadScore = {};
    if (query.minLeadScore !== undefined) filter.leadScore.$gte = query.minLeadScore;
    if (query.maxLeadScore !== undefined) filter.leadScore.$lte = query.maxLeadScore;
  }

  if (query.createdFrom || query.createdTo) {
    filter.createdAt = {};
    if (query.createdFrom) filter.createdAt.$gte = new Date(query.createdFrom);
    if (query.createdTo) filter.createdAt.$lte = new Date(query.createdTo);
  }

  return filter;
};

const buildSort = (sort = "newest") => {
  switch (sort) {
    case "oldest":
      return { createdAt: 1 };
    case "highestRating":
      return { rating: -1, createdAt: -1 };
    case "highestLeadScore":
      return { leadScore: -1, createdAt: -1 };
    case "businessNameAsc":
      return { businessName: 1 };
    case "businessNameDesc":
      return { businessName: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
};

const searchLeads = async (userId, query) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;
  const filter = buildFilterQuery(userId, query);
  const sort = buildSort(query.sort);

  const [leads, total] = await Promise.all([
    Lead.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Lead.countDocuments(filter),
  ]);

  return {
    leads,
    total,
    page,
    pages: Math.ceil(total / limit),
    limit,
  };
};

module.exports = { searchLeads };