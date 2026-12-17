export const CAMPAIGN_EVENT_TYPES = Object.freeze([
  'OPEN_HOUSE',
  'WEBINAR',
  'CAMPUS_TOUR',
  'INFO_SESSION',
  'ADMISSIONS_FAIR',
  'WORKSHOP',
]);

export const CAMPAIGN_STATUSES = Object.freeze({
  DRAFT: 'DRAFT',
  PLANNING: 'PLANNING',
  APPROVED: 'APPROVED',
  LAUNCHED: 'LAUNCHED',
});

export const VALID_CAMPAIGN_STATUSES = Object.freeze(Object.values(CAMPAIGN_STATUSES));
