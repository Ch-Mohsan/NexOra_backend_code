const { searchLeads } = require("../services/filterService");

const getFilteredLeads = async (req, res, next) => {
  try {
    const result = await searchLeads(req.user._id, req.validatedQuery || req.query);

    return res.status(200).json({
      success: true,
      page: result.page,
      pages: result.pages,
      total: result.total,
      count: result.leads.length,
      leads: result.leads,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getFilteredLeads };