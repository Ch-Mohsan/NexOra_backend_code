const sanitize = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();

class GeminiProvider {
  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY;
    this.model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  }

  getName() {
    return "gemini";
  }

  getModelName() {
    return this.model;
  }

  async generate(prompt) {
    if (!this.apiKey) {
      const error = new Error("GEMINI_API_KEY or OPENAI_API_KEY is not configured");
      error.statusCode = 500;
      throw error;
    }

    const safePrompt = sanitize(prompt);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: safePrompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 512 },
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error?.message || "Gemini provider failure");
      error.statusCode = response.status;
      throw error;
    }

    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
    return { text: text.trim(), raw: data, modelName: this.model };
  }
}

module.exports = GeminiProvider;