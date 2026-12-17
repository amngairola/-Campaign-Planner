import { EVENT_TYPE_LABELS, formatBriefDateTime } from '../utils/briefFormatting.js';
import {
  ASSET_TYPES,
  GOOGLE_SEARCH_LIMITS,
  validateAssetForApproval,
} from './assetSchemas.js';

function fitText(text, maxLength) {
  const clean = (text || '').trim().replace(/\s+/g, ' ');
  if (clean.length <= maxLength) return clean;
  if (maxLength <= 3) return clean.slice(0, maxLength);
  return `${clean.slice(0, maxLength - 3).trimEnd()}...`;
}

export function buildAdCopyTemplate(campaignBrief, channel, audienceOverride) {
  const program = campaignBrief?.program || 'Connected University';
  const title = campaignBrief?.title || `${program} Admissions Event`;
  const eventLabel = EVENT_TYPE_LABELS[campaignBrief?.eventType] || 'Admissions Event';
  const dateTime = formatBriefDateTime(campaignBrief);
  const audience = audienceOverride || campaignBrief?.audience || 'Prospective students';

  if (channel === 'GOOGLE_SEARCH') {
    const rawHeadline = `Connected U ${eventLabel}`;
    const headline = fitText(
      rawHeadline.length <= GOOGLE_SEARCH_LIMITS.HEADLINE_MAX
        ? rawHeadline
        : `CU ${program}`,
      GOOGLE_SEARCH_LIMITS.HEADLINE_MAX
    );
    const description = fitText(
      `Join ${program} ${eventLabel} on ${dateTime}. Reserve your spot today.`,
      GOOGLE_SEARCH_LIMITS.DESCRIPTION_MAX
    );

    return {
      channel: 'GOOGLE_SEARCH',
      headline,
      primaryText: `Explore ${program} at Connected University during our ${eventLabel} on ${dateTime}.`,
      description,
      cta: 'Register Now',
      targetAudience: audience,
    };
  }

  const channelTemplates = {
    META: {
      headline: `Explore ${program} at Connected University`,
      primaryText: `Curious about ${program}? Join our ${eventLabel} on ${dateTime} to meet faculty, review curriculum pathways, and ask admissions questions live.`,
      description: `Reserve your spot for "${title}" and learn about Connected University's ${program}.`,
      cta: 'Sign Up',
    },
    LINKEDIN: {
      headline: `Advance Your Path in ${program}`,
      primaryText: `Connected University invites ${audience} to "${title}" on ${dateTime}. Discover flexible study formats, faculty mentorship, and admissions timelines.`,
      description: `Connect with Connected University admissions advisors at our ${program} ${eventLabel}.`,
      cta: 'Register',
    },
    RETARGETING: {
      headline: `Still Considering ${program}?`,
      primaryText: `Seats are filling for "${title}" on ${dateTime}. Revisit Connected University to get personalized admissions guidance and next steps.`,
      description: `Complete your registration for the ${program} ${eventLabel}.`,
      cta: 'Reserve Seat',
    },
    ORGANIC: {
      headline: `You're Invited: ${title}`,
      primaryText: `Join Connected University faculty and student ambassadors for our ${program} ${eventLabel} on ${dateTime}. Open to ${audience}.`,
      description: `Share and RSVP for Connected University's ${program} ${eventLabel}.`,
      cta: 'Learn More',
    },
    EMAIL: {
      headline: `Invitation: ${title} (${dateTime})`,
      primaryText: `We're hosting a ${program} ${eventLabel} on ${dateTime}. Hear directly from Connected University faculty and prepare your application with confidence.`,
      description: `Save your seat for Connected University's upcoming ${program} session.`,
      cta: 'RSVP Today',
    },
  };

  const template = channelTemplates[channel] || channelTemplates.META;

  return {
    channel,
    headline: template.headline,
    primaryText: template.primaryText,
    description: template.description,
    cta: template.cta,
    targetAudience: audience,
  };
}

export function buildLandingPageTemplate(campaignBrief) {
  const program = campaignBrief?.program || 'Connected University Program';
  const title = campaignBrief?.title || `${program} Admissions Event`;
  const eventLabel = EVENT_TYPE_LABELS[campaignBrief?.eventType] || 'Admissions Event';
  const dateTime = formatBriefDateTime(campaignBrief);
  const audience = campaignBrief?.audience || 'Prospective students';

  return {
    pageTitle: `${title} | Connected University`,
    heroHeadline: `Discover ${program} at Connected University`,
    description: `Join our ${eventLabel} tailored for ${audience}. Meet program faculty, explore curriculum highlights, and get clear answers on admissions requirements and financial aid.`,
    eventDateTime: dateTime,
    programDetails: `Connected University's ${program} combines applied coursework, faculty mentorship, and collaborative learning designed for ${audience}.`,
    benefits: [
      `Live Q&A with Connected University ${program} faculty and admissions advisors`,
      'Clear walkthrough of application milestones, prerequisites, and scholarship options',
      'Flexible cohort pathways built for emerging and advancing scholars',
    ],
    cta: 'Reserve Your Seat',
    registrationSection: {
      heading: `Register for ${title}`,
      subheading: `Complete the form below to confirm your attendance for ${dateTime}.`,
      buttonLabel: 'Complete Registration',
    },
  };
}

export function buildRegistrationFormTemplate(campaignBrief) {
  const program = campaignBrief?.program || 'Connected University Program';
  const title = campaignBrief?.title || `${program} Admissions Event`;

  return {
    formTitle: `${title} — Registration`,
    submitLabel: 'Submit Registration',
    fields: [
      {
        name: 'fullName',
        label: 'Full Name',
        type: 'text',
        required: true,
        placeholder: 'Enter your full name',
      },
      {
        name: 'email',
        label: 'Email Address',
        type: 'email',
        required: true,
        placeholder: 'you@example.edu',
      },
      {
        name: 'phone',
        label: 'Phone Number (Optional)',
        type: 'tel',
        required: false,
        placeholder: '(555) 123-4567',
      },
      {
        name: 'program',
        label: 'Program of Interest',
        type: 'select',
        required: true,
        options: [
          program,
          'Undergraduate Admissions (All Programs)',
          'Graduate Studies (All Programs)',
        ],
      },
      {
        name: 'emailConsent',
        label:
          'I consent to receive event updates and admissions communications via email from Connected University.',
        type: 'checkbox',
        required: true,
      },
    ],
    emailConsentText:
      'I consent to receive event updates and admissions communications via email from Connected University.',
    emailConsentRequired: true,
  };
}

/**
 * Offline template generator producing validated structured assets.
 */
export async function generateCampaignAssets({ campaignBrief, selectedRecommendations }) {
  const adCopies = selectedRecommendations.map((rec) => {
    const content = buildAdCopyTemplate(campaignBrief, rec.channel, rec.audience);
    const errors = validateAssetForApproval(ASSET_TYPES.AD_COPY, rec.channel, content);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }
    return content;
  });

  const landingPage = buildLandingPageTemplate(campaignBrief);
  const lpErrors = validateAssetForApproval(ASSET_TYPES.LANDING_PAGE, null, landingPage);
  if (lpErrors.length > 0) {
    throw new Error(lpErrors[0]);
  }

  const registrationForm = buildRegistrationFormTemplate(campaignBrief);
  const rfErrors = validateAssetForApproval(ASSET_TYPES.REGISTRATION_FORM, null, registrationForm);
  if (rfErrors.length > 0) {
    throw new Error(rfErrors[0]);
  }

  return {
    provider: 'template',
    assets: {
      adCopies,
      landingPage,
      registrationForm,
    },
  };
}

export async function regenerateSingleAsset({
  campaignBrief,
  assetType,
  channel,
  targetAudience,
}) {
  let content;
  if (assetType === ASSET_TYPES.AD_COPY) {
    content = buildAdCopyTemplate(campaignBrief, channel, targetAudience);
  } else if (assetType === ASSET_TYPES.LANDING_PAGE) {
    content = buildLandingPageTemplate(campaignBrief);
  } else if (assetType === ASSET_TYPES.REGISTRATION_FORM) {
    content = buildRegistrationFormTemplate(campaignBrief);
  } else {
    throw new Error(`Unsupported asset type: ${assetType}`);
  }

  const errors = validateAssetForApproval(assetType, channel, content);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  return {
    provider: 'template',
    content,
  };
}
