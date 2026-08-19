const { z } = require("zod");

const nullableString = z
  .string()
  .trim()
  .max(200)
  .optional();

const filterQuerySchema = z.object({
  keyword: nullableString,
  businessName: nullableString,
  category: nullableString,
  city: nullableString,
  country: nullableString,
  source: nullableString,
  hasWebsite: z.enum(["true", "false"]).optional(),
  hasPhone: z.enum(["true", "false"]).optional(),
  hasEmail: z.enum(["true", "false"]).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxRating: z.coerce.number().min(0).max(5).optional(),
  minReviews: z.coerce.number().min(0).optional(),
  maxReviews: z.coerce.number().min(0).optional(),
  minLeadScore: z.coerce.number().min(0).max(100).optional(),
  maxLeadScore: z.coerce.number().min(0).max(100).optional(),
  createdFrom: z.string().datetime().optional(),
  createdTo: z.string().datetime().optional(),
  sort: z
    .enum([
      "newest",
      "oldest",
      "highestRating",
      "highestLeadScore",
      "businessNameAsc",
      "businessNameDesc",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

module.exports = { filterQuerySchema };