const mongoose = require("mongoose");

/**
 * @model Lead
 * @description Represents a business lead retrieved from external providers
 *              (Google Places, Yelp, Apollo, etc.) or entered manually.
 *
 * Indexes are defined at the bottom for fast filtering, sorting, and
 * duplicate prevention (googlePlaceId is unique + sparse).
 */
const leadSchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      trim: true,
    },

    website: {
      type: String,
      default: null,
    },

    email: {
      type: String,
      default: null,
    },

    phone: {
      type: String,
      default: null,
    },

    address: {
      type: String,
      default: null,
    },

    city: {
      type: String,
      trim: true,
      default: null,
    },

    country: {
      type: String,
      trim: true,
      default: null,
    },

    googlePlaceId: {
      type: String,
      sparse: true,
    },

    rating: {
      type: Number,
      min: 0,
      max: 5,
      default: null,
    },

    reviewCount: {
      type: Number,
      default: 0,
    },

    leadScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    source: {
      type: String,
      enum: ["google_places", "geoapify", "yelp", "apollo", "manual", "csv_import", "api"],
      default: "api",
    },

    retrievedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// ─── Indexes ──────────────────────────────────────────────────────────────────
leadSchema.index({ city: 1 });
leadSchema.index({ country: 1 });
leadSchema.index({ category: 1 });
leadSchema.index({ businessName: 1 });
leadSchema.index({ rating: -1 });
leadSchema.index({ reviewCount: -1 });
leadSchema.index({ leadScore: -1 });
leadSchema.index({ retrievedBy: 1 });
leadSchema.index({ createdAt: -1 });
// Compound index for the most common query pattern
leadSchema.index({ retrievedBy: 1, isDeleted: 1, createdAt: -1 });
leadSchema.index(
  { retrievedBy: 1, googlePlaceId: 1 },
  { unique: true, sparse: true }
);

module.exports = mongoose.model("Lead", leadSchema);
