import { validateAndNormalizeRecommendations } from '../schemas.js';
import { EVENT_TYPE_LABELS, formatBriefDate } from '../utils/briefFormatting.js';

function buildAdvisoryHint(memoryContext) {
  if (!memoryContext || typeof memoryContext !== 'object') return '';

  const firstHint =
    memoryContext.userPreferences?.[0]?.content ||
    memoryContext.campaignContext?.[0]?.content ||
    memoryContext.pastDecisions?.[0]?.content ||
    memoryContext.performanceInsights?.[0]?.content;

  if (!firstHint) return '';
  const trimmed = firstHint.length > 140 ? `${firstHint.slice(0, 137)}...` : firstHint;
  return ` Advisory memory considered: ${trimmed}`;
}

/**
 * Offline deterministic template-based recommendation generator.
 * Produces 6 customized Connected University channel recommendations without network calls.
 * Optional memoryContext adds advisory rationale without altering budget or validation rules.
 */
export async function generateRecommendations(campaignBrief, options = {}) {
  const paidBudget = Math.max(0, Number(campaignBrief?.paidBudget) || 0);
  const program = campaignBrief?.program || 'Connected University programs';
  const audience = campaignBrief?.audience || 'Prospective applicants';
  const eventLabel = EVENT_TYPE_LABELS[campaignBrief?.eventType] || 'Admissions Event';
  const dateLabel = formatBriefDate(campaignBrief?.eventDate);
  const timeLabel = campaignBrief?.eventTime || 'scheduled time';
  const title = campaignBrief?.title || `${program} ${eventLabel}`;
  const advisoryHint = buildAdvisoryHint(options.memoryContext);

  // Distribute paid budget across 4 paid channels (40% / 25% / 20% / 15%)
  const searchBudget = Math.floor(paidBudget * 0.35);
  const metaBudget = Math.floor(paidBudget * 0.3);
  const linkedinBudget = Math.floor(paidBudget * 0.2);
  const retargetingBudget = Math.max(
    0,
    paidBudget - (searchBudget + metaBudget + linkedinBudget)
  );

  const rawRecommendations = [
    {
      channel: 'GOOGLE_SEARCH',
      audience: `High-intent prospects searching for ${program} (${audience})`,
      reason: `Captures active search demand ahead of the ${dateLabel} (${timeLabel}) ${eventLabel} for "${title}".${advisoryHint}`,
      budget: searchBudget,
      costPerRegistration: 650,
    },
    {
      channel: 'META',
      audience: `${audience} interested in ${program} and campus life`,
      reason: `Builds awareness and drives lead-form signups for "${title}" through visual event creatives.`,
      budget: metaBudget,
      costPerRegistration: 450,
    },
    {
      channel: 'LINKEDIN',
      audience: `Career-focused prospects and degree seekers evaluating ${program}`,
      reason: `Targets qualified academic and professional segments aligned with Connected University's ${program} outcomes.`,
      budget: linkedinBudget,
      costPerRegistration: 850,
    },
    {
      channel: 'RETARGETING',
      audience: `Recent Connected University website and ${program} inquiry visitors`,
      reason: `Re-engages undecided visitors with deadline reminders leading up to ${dateLabel}.`,
      budget: retargetingBudget,
      costPerRegistration: 350,
    },
    {
      channel: 'EMAIL',
      audience: `Existing Connected University CRM inquiry pool for ${program}`,
      reason: `Zero-paid-spend nurture sequence inviting warm prospects directly to "${title}".`,
      budget: 0,
      costPerRegistration: 150,
    },
    {
      channel: 'ORGANIC',
      audience: `Connected University followers, alumni networks, and prospective ${audience}`,
      reason: `Amplifies "${title}" for ${program} across university social channels, faculty spotlights, and event calendars at zero paid cost.`,
      budget: 0,
      costPerRegistration: 150,
    },
  ];

  return {
    provider: 'template',
    recommendations: validateAndNormalizeRecommendations(rawRecommendations, campaignBrief),
  };
}
