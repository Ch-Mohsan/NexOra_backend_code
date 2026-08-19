const { Resend } = require("resend");

class ResendProvider {
  constructor() {
    this.apiKey = process.env.RESEND_API_KEY;
    this.from = process.env.EMAIL_FROM;
    this.client = this.apiKey ? new Resend(this.apiKey) : null;
  }

  getName() {
    return "resend";
  }

  async send({ to, subject, body, metadata = {} }) {
    if (!this.apiKey || !this.client) {
      const err = new Error("RESEND_API_KEY is not configured");
      err.statusCode = 500;
      throw err;
    }

    if (!this.from) {
      const err = new Error("EMAIL_FROM is not configured");
      err.statusCode = 500;
      throw err;
    }

    try {
      const resp = await this.client.emails.send({
        from: this.from,
        to,
        subject: subject || "",
        html: body || "",
      });

      // Safe debug: log non-sensitive shape information only
      try {
        const keys = resp && typeof resp === 'object' ? Object.keys(resp) : [];
        const providerId = resp?.id || resp?.messageId || resp?.data?.id || resp?.data?.messageId || null;
        console.info('[resend] response keys:', keys);
        console.info('[resend] response preview:', { providerId });
      } catch (logErr) {
        // non-fatal logging error
        console.info('[resend] response logging failed');
      }

      // If the SDK returned an error payload, treat as a failure
      if (resp && resp.error) {
        const msg = resp.error?.message || 'Resend provider returned an error';
        const status = resp.status || resp.error?.statusCode || 502;
        const e = new Error(msg);
        e.statusCode = status;
        // safe debug log for error shape
        console.info('[Resend API Error]:', JSON.stringify({ status: resp.status, error: resp.error, path: resp.path }, null, 2));
        throw e;
      }

      const providerMessageId = resp?.id || resp?.messageId || resp?.data?.id || resp?.data?.messageId || null;

      return { providerMessageId, raw: resp };
    } catch (error) {
      const err = new Error(error?.message || "Resend provider error");
      err.statusCode = error?.status || 502;
      throw err;
    }
  }
}

module.exports = ResendProvider;
