const { z } = require('zod');

const objectId = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, 'must be a valid ObjectId');

const followUpCancelSchema = z.object({
  // no body required for canceling by id
});

const followUpListQuery = z.object({
  campaignId: objectId.optional(),
  leadId: objectId.optional(),
});

module.exports = { objectId, followUpCancelSchema, followUpListQuery };
