const { z } = require("zod");

const searchText = (field, max) =>
  z
    .string({ required_error: `${field} is required` })
    .trim()
    .min(1, `${field} cannot be empty`)
    .max(max, `${field} must be at most ${max} characters`)
    .regex(/^[\p{L}\p{N}\s.,&'-]+$/u, `${field} contains invalid characters`);

const leadSearchSchema = z.object({
  category: searchText("Category", 200),
  city: searchText("City", 100),
  country: searchText("Country", 100),
});

module.exports = {
  leadSearchSchema,
};
