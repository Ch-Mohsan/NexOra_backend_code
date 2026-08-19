const ResendProvider = require("./email/resendProvider");

const createCommunicationProvider = (providerName = process.env.EMAIL_PROVIDER || "resend") => {
  switch (String(providerName).toLowerCase()) {
    case "resend":
    default:
      return new ResendProvider();
  }
};

module.exports = { createCommunicationProvider };
