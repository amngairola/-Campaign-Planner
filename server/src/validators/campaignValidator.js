import { CAMPAIGN_EVENT_TYPES } from '../utils/campaignConstants.js';
import { AppError } from '../utils/errors.js';

const TIME_REGEX = /^(([01]\d|2[0-3]):[0-5]\d|(1[0-2]|0?[1-9]):[0-5]\d\s?(AM|PM))$/i;

function normalizeString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

const CAMPAIGN_FIELD_VALIDATORS = {
  title(rawValue) {
    const value = normalizeString(rawValue);
    if (value.length < 3 || value.length > 150) {
      return { error: 'Campaign title must be between 3 and 150 characters.' };
    }
    return { value };
  },
  eventType(rawValue) {
    const value = normalizeString(rawValue).toUpperCase();
    if (!CAMPAIGN_EVENT_TYPES.includes(value)) {
      return {
        error: `Event type must be one of: ${CAMPAIGN_EVENT_TYPES.join(', ')}.`,
      };
    }
    return { value };
  },
  program(rawValue) {
    const value = normalizeString(rawValue);
    if (value.length < 2 || value.length > 120) {
      return { error: 'Program must be between 2 and 120 characters.' };
    }
    return { value };
  },
  eventDate(rawValue) {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return { error: 'Event date is required.' };
    }
    const parsed = new Date(rawValue);
    if (Number.isNaN(parsed.getTime())) {
      return { error: 'Event date must be a valid date.' };
    }
    return { value: parsed };
  },
  eventTime(rawValue) {
    const value = normalizeString(rawValue);
    if (!TIME_REGEX.test(value)) {
      return { error: 'Event time must be in HH:MM or h:mm AM/PM format.' };
    }
    return { value };
  },
  audience(rawValue) {
    const value = normalizeString(rawValue);
    if (value.length < 2 || value.length > 200) {
      return { error: 'Target audience must be between 2 and 200 characters.' };
    }
    return { value };
  },
  registrationGoal(rawValue) {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return { error: 'Registration goal is required.' };
    }
    const num = Number(rawValue);
    if (!Number.isInteger(num) || num < 1 || num > 1000000) {
      return { error: 'Registration goal must be a whole number between 1 and 1,000,000.' };
    }
    return { value: num };
  },
  paidBudget(rawValue) {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return { error: 'Paid budget is required.' };
    }
    const num = Number(rawValue);
    if (!Number.isFinite(num) || num < 0 || num > 10000000) {
      return { error: 'Paid budget must be a valid number between 0 and 10,000,000.' };
    }
    return { value: num };
  },
};

const CAMPAIGN_FIELDS = Object.keys(CAMPAIGN_FIELD_VALIDATORS);

/**
 * Validates all required fields for creating a campaign brief.
 * Ownership (createdBy), status, and launch fields are excluded.
 */
export function validateCreateCampaignInput(body = {}) {
  const errors = [];
  const sanitized = {};

  for (const field of CAMPAIGN_FIELDS) {
    const result = CAMPAIGN_FIELD_VALIDATORS[field](body[field]);
    if (result.error) {
      errors.push(result.error);
    } else {
      sanitized[field] = result.value;
    }
  }

  if (errors.length > 0) {
    throw new AppError(errors[0], 400, errors);
  }

  return sanitized;
}

/**
 * Validates partial updates for an existing campaign brief.
 * Ownership, status, and launch fields cannot be modified via this input.
 */
export function validateUpdateCampaignInput(body = {}) {
  const errors = [];
  const sanitized = {};

  for (const field of CAMPAIGN_FIELDS) {
    if (Object.hasOwn(body, field)) {
      const result = CAMPAIGN_FIELD_VALIDATORS[field](body[field]);
      if (result.error) {
        errors.push(result.error);
      } else {
        sanitized[field] = result.value;
      }
    }
  }

  if (errors.length > 0) {
    throw new AppError(errors[0], 400, errors);
  }

  if (Object.keys(sanitized).length === 0) {
    throw new AppError('Provide at least one valid campaign field to update.', 400);
  }

  return sanitized;
}
