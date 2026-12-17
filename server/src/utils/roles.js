/**
 * Canonical application user roles for Connected University.
 * Defined in one place so models, services, middleware, and seeders stay aligned.
 */
export const ROLES = Object.freeze({
  MARKETING_USER: 'MARKETING_USER',
  ADMISSIONS_ADVISOR: 'ADMISSIONS_ADVISOR',
});

export const VALID_ROLES = Object.freeze(Object.values(ROLES));
