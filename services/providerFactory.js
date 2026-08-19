const GeminiProvider = require("./providers/geminiProvider");
const OpenAIProvider = require("./providers/openaiProvider");

const createProvider = (providerName = process.env.AI_PROVIDER || "gemini") => {
  switch (String(providerName).toLowerCase()) {
    case "openai":
      return new OpenAIProvider();
    case "gemini":
    default:
      return new GeminiProvider();
  }
};

module.exports = { createProvider };