/**
 * @file utils/leadScoring.js
 * @description Lead scoring engine for Nexora.
 *
 * Scoring formula:
 *   - Has Website = +20
 *   - No Website = +40
 *   - Has Email = +25
 *   - Has Phone = +10
 *   - Rating > 4.5 = +20
 *   - Rating > 4 = +15
 *   - Reviews > 100 = +15
 *   - Reviews > 50 = +10
 *   - Business Category Match = +20
 *   - Maximum Score = 100
 */

const calculateLeadScore = (lead, searchCategory = "") => {
  let score = 0;

  if (lead.website) {
    score += 20;
  } else {
    score += 40;
  }

  if (lead.email) {
    score += 25;
  }

  if (lead.phone) {
    score += 10;
  }

  const rating = Number(lead.rating);
  if (!Number.isNaN(rating)) {
    if (rating > 4.5) {
      score += 20;
    } else if (rating > 4) {
      score += 15;
    }
  }

  const reviews = Number(lead.reviewCount || 0);
  if (reviews > 100) {
    score += 15;
  } else if (reviews > 50) {
    score += 10;
  }

  if (
    searchCategory &&
    lead.category &&
    String(lead.category).toLowerCase().includes(String(searchCategory).toLowerCase())
  ) {
    score += 20;
  }

  return Math.min(100, Math.max(0, score));
};

module.exports = { calculateLeadScore };
