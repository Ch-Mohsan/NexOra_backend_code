/**
 * @file services/googlePlacesService.js
 * @description Geoapify-powered lead search provider for Nexora.
 *
 * The controller still uses the provider pattern, so this service keeps the
 * same public interface while switching the underlying data source to Geoapify.
 */

const GEOAPIFY_PLACES_URL = "https://api.geoapify.com/v2/places";
const GEOAPIFY_GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";
const MAX_PAGES = 3;
const PAGE_SIZE = 20;
const REQUEST_TIMEOUT_MS = 10000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchJSON = async (url) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    const bodyText = await response.text();
    let payload = {};

    if (bodyText) {
      try {
        payload = JSON.parse(bodyText);
      } catch {
        throw new Error("Failed to parse Geoapify response");
      }
    }

    if (!response.ok) {
      const message =
        payload.message || payload.error || payload.error_message || `Geoapify API HTTP ${response.status}`;
      const error = new Error(message);
      error.statusCode = response.status;
      throw error;
    }

    return payload;
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("Geoapify request timed out");
      timeoutError.statusCode = 504;
      throw timeoutError;
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

const buildUrl = (baseUrl, params) => {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  }

  return `${baseUrl}?${query.toString()}`;
};

const normalizeCategory = (value) => value.trim().toLowerCase();

const mapCategories = (category) => {
  const normalized = normalizeCategory(category);

  const matches = [
    {
      test: /(restaurant|cafe|bar|pub|food|catering|bakery|bistro|coffee)/i,
      categories: ["catering.restaurant", "catering.cafe", "catering.fast_food", "catering.bar", "catering.pub"],
    },
    {
      test: /(hotel|motel|hostel|resort|accommodation)/i,
      categories: ["accommodation.hotel", "accommodation.motel", "accommodation.hostel", "accommodation.guest_house"],
    },
    {
      test: /(school|college|university|education|training|academy)/i,
      categories: ["education.school", "education.college", "education.university", "education.language_school"],
    },
    {
      test: /(clinic|hospital|dentist|pharmacy|health|medical|doctor)/i,
      categories: ["healthcare.clinic_or_praxis.general", "healthcare.hospital", "healthcare.dentist", "healthcare.pharmacy"],
    },
    {
      test: /(agency|consulting|company|office|design|digital|marketing|software|it|web|development)/i,
      categories: ["office.company", "office.consulting", "office.it", "office.advertising_agency", "office.architect"],
    },
    {
      test: /(beauty|salon|barber|spa|hair|nail|makeup)/i,
      categories: ["service.beauty", "service.beauty.hairdresser", "service.beauty.massage", "service.beauty.tanning_salon"],
    },
    {
      test: /(auto|car|vehicle|garage|mechanic|repair|motor)/i,
      categories: ["service.vehicle.repair.car", "service.vehicle.car_wash", "service.vehicle.fuel", "service.vehicle.repair.motorcycle"],
    },
    {
      test: /(travel|tour|ticket)/i,
      categories: ["service.travel_agency"],
    },
    {
      test: /(accountant|finance|bank|insurance|loan|tax|legal|lawyer)/i,
      categories: ["office.accountant", "office.financial", "office.insurance", "office.tax_advisor", "office.lawyer"],
    },
    {
      test: /(shop|store|retail|market|mall|commerce)/i,
      categories: ["commercial", "commercial.trade", "commercial.shopping_mall", "commercial.marketplace"],
    },
    {
      test: /(gym|fitness|sport|fitness center|sports)/i,
      categories: ["sport.fitness.gym", "sport.fitness.fitness_centre", "sport.sports_centre"],
    },
    {
      test: /(pet|vet|veterinary)/i,
      categories: ["pet.shop", "pet.veterinary"],
    },
    {
      test: /(factory|production|manufacturing|brewery|distillery|winery)/i,
      categories: ["production.factory", "production.brewery", "production.distillery", "production.winery"],
    },
  ];

  for (const item of matches) {
    if (item.test.test(normalized)) {
      return item.categories;
    }
  }

  return ["office.company", "office.consulting", "service", "commercial.trade"];
};

class GooglePlacesService {
  constructor() {
    this.apiKey = process.env.GEOAPIFY_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    this.providerName = "api";
  }

  _ensureApiKey() {
    if (!this.apiKey) {
      const error = new Error("GEOAPIFY_API_KEY is not set in environment variables");
      error.statusCode = 500;
      throw error;
    }
  }

  async _geocodeCity(city, country) {
    const query = [city, country].filter(Boolean).join(", ");
    const url = buildUrl(GEOAPIFY_GEOCODE_URL, {
      text: query,
      type: "city",
      format: "json",
      limit: "1",
      apiKey: this.apiKey,
    });

    const data = await fetchJSON(url);
    return data.results && data.results.length > 0 ? data.results[0] : null;
  }

  async search(category, city, country) {
    this._ensureApiKey();

    const geoCategories = mapCategories(category);
    let cityLocation = null;

    try {
      cityLocation = await this._geocodeCity(city, country);
    } catch (error) {
      console.warn(`Geoapify geocoding failed for ${city}, ${country}: ${error.message}`);
    }

    const baseParams = {
      categories: geoCategories.join(","),
      limit: String(PAGE_SIZE),
      apiKey: this.apiKey,
    };

    const searchAttempts = [];

    if (cityLocation) {
      const withCityBoundary = { ...baseParams };

      if (cityLocation.place_id) {
        withCityBoundary.filter = `place:${cityLocation.place_id}`;
      }

      if (typeof cityLocation.lon === "number" && typeof cityLocation.lat === "number") {
        withCityBoundary.bias = `proximity:${cityLocation.lon},${cityLocation.lat}`;
      }

      searchAttempts.push(withCityBoundary);

      const withBiasOnly = { ...baseParams };
      if (typeof cityLocation.lon === "number" && typeof cityLocation.lat === "number") {
        withBiasOnly.bias = `proximity:${cityLocation.lon},${cityLocation.lat}`;
      }
      searchAttempts.push(withBiasOnly);
    }

    searchAttempts.push(baseParams);

    for (const attemptParams of searchAttempts) {
      const results = [];

      for (let offset = 0; offset < MAX_PAGES * PAGE_SIZE; offset += PAGE_SIZE) {
        const url = buildUrl(GEOAPIFY_PLACES_URL, {
          ...attemptParams,
          offset: String(offset),
        });

        const data = await fetchJSON(url);
        const features = Array.isArray(data.features) ? data.features : [];

        if (features.length === 0) {
          break;
        }

        results.push(...features);

        if (features.length < PAGE_SIZE) {
          break;
        }

        await sleep(200);
      }

      if (results.length > 0) {
        return results.map((feature) => this._normalise(feature, category, city, country));
      }
    }

    return [];
  }

  async enrichLeads(leads) {
    return leads.map((lead) => ({
      ...lead,
      website: lead.website || null,
      phone: lead.phone || null,
    }));
  }

  _extractWebsite(properties) {
    return (
      properties.website ||
      properties.contact?.website ||
      properties.contact?.url ||
      properties.url ||
      null
    );
  }

  _extractPhone(properties) {
    return (
      properties.phone ||
      properties.contact?.phone ||
      properties.contact?.phone_number ||
      properties.contact?.phoneNumber ||
      null
    );
  }

  _normalise(feature, category, city, country) {
    const properties = feature.properties || {};

    return {
      businessName: properties.name || "Unknown Business",
      category,
      website: this._extractWebsite(properties),
      email: null,
      phone: this._extractPhone(properties),
      address: properties.formatted || properties.address_line1 || null,
      city: properties.city || city || null,
      country: properties.country || country || null,
      googlePlaceId: properties.place_id || null,
      rating: null,
      reviewCount: 0,
      source: this.providerName,
    };
  }
}

module.exports = GooglePlacesService;
