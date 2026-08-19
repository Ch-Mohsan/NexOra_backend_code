const sanitize = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();

class OpenAIProvider {
  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
    this.model = process.env.OPENAI_MODEL || "openai/gpt-4o";
  }

  getName() {
    return "openai";
  }

  getModelName() {
    return this.model;
  }

  async generate(prompt) {
    if (!this.apiKey) {
      const error = new Error("OPENROUTER_API_KEY is not configured");
      error.statusCode = 500;
      throw error;
    }

    const safePrompt = sanitize(prompt);
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
        "HTTP-Referer": process.env.CLIENT_URL || "http://localhost:5173",
        "X-Title": "Nexora",
      },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: "user", content: safePrompt }],
        temperature: 0.7,
        max_tokens: 700,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error?.message || "OpenRouter provider failure");
      error.statusCode = response.status;
      throw error;
    }

    const text = data.choices?.[0]?.message?.content || "";
    return { text: String(text).trim(), raw: data };
  }
}

module.exports = OpenAIProvider;