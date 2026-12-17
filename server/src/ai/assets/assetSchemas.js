import { z } from 'zod';
import { ChannelEnum } from '../schemas.js';

export const ASSET_TYPES = Object.freeze({
  AD_COPY: 'AD_COPY',
  LANDING_PAGE: 'LANDING_PAGE',
  REGISTRATION_FORM: 'REGISTRATION_FORM',
});

export const VALID_ASSET_TYPES = Object.freeze(Object.values(ASSET_TYPES));

export const ASSET_STATUSES = Object.freeze({
  DRAFT: 'DRAFT',
  APPROVED: 'APPROVED',
});

export const GOOGLE_SEARCH_LIMITS = Object.freeze({
  HEADLINE_MAX: 30,
  DESCRIPTION_MAX: 90,
});

const PROHIBITED_PROMISE_PATTERNS = [
  {
    pattern: /\bguarant(?:ee|eed|ees|eeing)?\s+(?:you\s+)?(?:admission|acceptance|entry|enrollment|a\s+spot|your\s+spot|job|jobs|career|placement|salary|income|success|outcome|outcomes|results?|scholarship|scholarships)\b/i,
    message: 'Content must not promise guaranteed admission, guaranteed outcomes, or guaranteed results.',
  },
  {
    pattern: /\b100%\s*(?:admission|acceptance|placement|job\s+placement|employment|success|guaranteed)\b/i,
    message: 'Content must not claim 100% admission, placement, or guaranteed outcomes.',
  },
  {
    pattern: /\b(?:automatic|instant|assured)\s+(?:admission|acceptance|job\s+placement)\b/i,
    message: 'Content must not promise automatic or assured admission or job placement.',
  },
  {
    pattern: /\bdouble\s+your\s+salary\b/i,
    message: 'Content must not make unsupported salary or career outcome promises.',
  },
];

export const AdCopyContentSchema = z.object({
  channel: ChannelEnum,
  headline: z.string().trim().min(1, 'Headline is required.').max(150, 'Headline cannot exceed 150 characters.'),
  primaryText: z.string().trim().min(1, 'Primary text is required.').max(1000, 'Primary text cannot exceed 1000 characters.'),
  description: z.string().trim().min(1, 'Description is required.').max(400, 'Description cannot exceed 400 characters.'),
  cta: z.string().trim().min(1, 'CTA is required.').max(80, 'CTA cannot exceed 80 characters.'),
  targetAudience: z.string().trim().min(1, 'Target audience is required.').max(300, 'Target audience cannot exceed 300 characters.'),
});

export const LandingPageContentSchema = z.object({
  pageTitle: z.string().trim().min(1, 'Page title is required.').max(160),
  heroHeadline: z.string().trim().min(1, 'Hero headline is required.').max(200),
  description: z.string().trim().min(1, 'Description is required.').max(2000),
  eventDateTime: z.string().trim().min(1, 'Event date and time are required.').max(160),
  programDetails: z.string().trim().min(1, 'Program details are required.').max(1500),
  benefits: z
    .array(z.string().trim().min(1, 'Benefit items cannot be empty.').max(240))
    .min(1, 'At least one benefit is required.')
    .max(8),
  cta: z.string().trim().min(1, 'CTA is required.').max(80),
  registrationSection: z.object({
    heading: z.string().trim().min(1, 'Registration section heading is required.').max(160),
    subheading: z.string().trim().min(1, 'Registration section subheading is required.').max(500),
    buttonLabel: z.string().trim().min(1, 'Registration button label is required.').max(80),
  }),
});

export const RegistrationFormFieldSchema = z.object({
  name: z.string().trim().min(1, 'Field name is required.').max(60),
  label: z.string().trim().min(1, 'Field label is required.').max(120),
  type: z.enum(['text', 'email', 'tel', 'select', 'checkbox']),
  required: z.boolean(),
  placeholder: z.string().max(150).optional().default(''),
  options: z.array(z.string().trim().min(1)).optional(),
});

export const RegistrationFormContentSchema = z.object({
  formTitle: z.string().trim().min(1, 'Form title is required.').max(160),
  submitLabel: z.string().trim().min(1, 'Submit label is required.').max(80),
  fields: z.array(RegistrationFormFieldSchema).min(3, 'Registration form must define fields.'),
  emailConsentText: z.string().trim().min(1, 'Email consent text is required.').max(500),
  emailConsentRequired: z.boolean(),
});

export const LlmAssetBundleSchema = z.object({
  adCopies: z.array(AdCopyContentSchema).min(1),
  landingPage: LandingPageContentSchema,
  registrationForm: RegistrationFormContentSchema,
});

function collectAllStrings(value, acc = []) {
  if (typeof value === 'string') {
    acc.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) {
      collectAllStrings(item, acc);
    }
  } else if (value && typeof value === 'object') {
    for (const val of Object.values(value)) {
      collectAllStrings(val, acc);
    }
  }
  return acc;
}

/**
 * Checks all string values in structured asset content for prohibited claims.
 */
export function findProhibitedPromiseErrors(content) {
  const strings = collectAllStrings(content);
  const errors = new Set();

  for (const text of strings) {
    for (const rule of PROHIBITED_PROMISE_PATTERNS) {
      if (rule.pattern.test(text)) {
        errors.add(rule.message);
      }
    }
  }

  return Array.from(errors);
}

/**
 * Runs all mandatory backend approval validations for an asset.
 * Returns an array of human-readable error strings (empty when valid for approval).
 */
export function validateAssetForApproval(assetType, channel, content) {
  const errors = [];

  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return ['Asset content is required.'];
  }

  // 1. Required fields validation via Zod schema
  let schema;
  if (assetType === ASSET_TYPES.AD_COPY) {
    schema = AdCopyContentSchema;
  } else if (assetType === ASSET_TYPES.LANDING_PAGE) {
    schema = LandingPageContentSchema;
  } else if (assetType === ASSET_TYPES.REGISTRATION_FORM) {
    schema = RegistrationFormContentSchema;
  } else {
    return [`Unsupported asset type: ${assetType}`];
  }

  const parsed = schema.safeParse(content);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(issue.message);
    }
  }

  // 2. Google Search character limit checks
  const effectiveChannel = channel || content.channel;
  if (assetType === ASSET_TYPES.AD_COPY && effectiveChannel === 'GOOGLE_SEARCH') {
    const headline = typeof content.headline === 'string' ? content.headline.trim() : '';
    const description = typeof content.description === 'string' ? content.description.trim() : '';

    if (headline.length > GOOGLE_SEARCH_LIMITS.HEADLINE_MAX) {
      errors.push(
        `Google Search headline must be ${GOOGLE_SEARCH_LIMITS.HEADLINE_MAX} characters or fewer (currently ${headline.length}).`
      );
    }
    if (description.length > GOOGLE_SEARCH_LIMITS.DESCRIPTION_MAX) {
      errors.push(
        `Google Search description must be ${GOOGLE_SEARCH_LIMITS.DESCRIPTION_MAX} characters or fewer (currently ${description.length}).`
      );
    }
  }

  // 3. Prohibited admission / outcome promise checks
  errors.push(...findProhibitedPromiseErrors(content));

  // 4. Registration form mandatory fields & email-consent enforcement
  if (assetType === ASSET_TYPES.REGISTRATION_FORM) {
    const fields = Array.isArray(content.fields) ? content.fields : [];
    const hasNameField = fields.some(
      (f) =>
        f &&
        (f.name === 'fullName' || f.name === 'full_name' || /name/i.test(f.label || '')) &&
        f.required === true
    );
    const hasEmailField = fields.some(
      (f) => f && (f.type === 'email' || f.name === 'email') && f.required === true
    );
    const hasMandatoryConsentField = fields.some(
      (f) =>
        f &&
        f.type === 'checkbox' &&
        (f.name === 'emailConsent' ||
          f.name === 'email_consent' ||
          /consent/i.test(f.label || '')) &&
        f.required === true
    );

    if (!hasNameField) {
      errors.push('Registration form must include a required full name field.');
    }
    if (!hasEmailField) {
      errors.push('Registration form must include a required email field.');
    }
    if (!hasMandatoryConsentField || content.emailConsentRequired !== true) {
      errors.push('Registration form must contain a mandatory email-consent checkbox.');
    }
  }

  return Array.from(new Set(errors));
}
