const { z } = require("zod");

const messageGenerateSchema = z.object({
  leadId: z.string().trim().min(1, "leadId is required"),
  campaignId: z.string().trim().min(1).optional(),
  type: z.enum(["email", "whatsapp", "linkedin"]),
  tone: z.enum(["professional", "friendly", "formal", "casual", "persuasive"]),
  language: z.enum(["English", "Urdu", "Arabic"]),
  goal: z.string().trim().min(5).max(500),
  maxWords: z.coerce.number().int().min(50).max(500).default(180),
  provider: z.enum(["gemini", "openai"]).optional(),
});

const messageSendSchema = z.object({
  messageId: z
    .string()
    .trim()
    .min(1, "messageId is required")
    .regex(/^[0-9a-fA-F]{24}$/, "messageId must be a valid ObjectId"),
});

module.exports = { messageGenerateSchema, messageSendSchema };