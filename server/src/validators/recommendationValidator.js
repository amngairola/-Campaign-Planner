import { AppError } from '../utils/errors.js';

/**
 * Validates incoming selection or budget updates for a recommendation.
 */
export function validateRecommendationUpdateInput(payload = {}) {
  const updates = {};

  if (Object.hasOwn(payload, 'selected')) {
    if (typeof payload.selected !== 'boolean') {
      throw new AppError('Selected must be a boolean.', 400);
    }
    updates.selected = payload.selected;
  }

  if (Object.hasOwn(payload, 'budget')) {
    const nextBudget = Number(payload.budget);
    if (!Number.isFinite(nextBudget) || nextBudget < 0) {
      throw new AppError('Budget must be a non-negative number.', 400);
    }
    updates.budget = Math.round(nextBudget);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('Provide budget or selected to update.', 400);
  }

  return updates;
}
