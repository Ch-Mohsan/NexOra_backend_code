const { z } = require("zod");

const campaignCreateSchema = z.object({
  campaignName: z.string().trim().min(2, "campaignName is required"),
  description: z.string().trim().max(500).optional(),
  leads: z.array(z.string().trim().min(1)).optional(),
  status: z.enum(["draft", "active", "paused", "completed"]).optional(),
});

const campaignUpdateSchema = z.object({
  campaignName: z.string().trim().min(2).optional(),
  description: z.string().trim().max(500).optional(),
  leads: z.array(z.string().trim().min(1)).optional(),
  status: z.enum(["draft", "active", "paused", "completed"]).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "At least one field is required",
});

const campaignMessagesSchema = z.object({
  leadIds: z.array(z.string().trim().regex(/^[0-9a-fA-F]{24}$/)).min(1),
  // optional AI params
  type: z.enum(["email", "whatsapp", "linkedin"]).optional(),
  tone: z.enum(["professional", "friendly", "formal", "casual", "persuasive"]).optional(),
  language: z.enum(["English", "Urdu", "Arabic"]).optional(),
  goal: z.string().trim().min(1).max(500).optional(),
  maxWords: z.number().int().min(50).max(500).optional(),
});

module.exports = {
  campaignCreateSchema,
  campaignUpdateSchema,
};