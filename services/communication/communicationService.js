const { createCommunicationProvider } = require("./providerFactory");

class CommunicationService {
  constructor() {
    this.provider = createCommunicationProvider();
  }

  async send({ channel, to, subject, body, metadata = {} }) {
    if (!channel || channel !== "email") {
      const err = new Error("Unsupported channel");
      err.statusCode = 400;
      throw err;
    }

    const result = await this.provider.send({ to, subject, body, metadata });
    // normalize result to always include providerMessageId key
    const providerMessageId = result.providerMessageId || result.id || result.messageId || (result.raw && (result.raw.id || result.raw.messageId)) || null;
    return { provider: this.provider.getName(), providerMessageId, raw: result.raw || result };
  }
}

module.exports = new CommunicationService();
