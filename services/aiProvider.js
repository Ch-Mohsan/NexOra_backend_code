const { createProvider } = require("./providerFactory");

const generateText = async (prompt, providerName) => {
  const provider = createProvider(providerName);
  return provider.generate(prompt);
};

module.exports = { generateText, createProvider };