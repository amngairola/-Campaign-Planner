import { END } from '@langchain/langgraph';

function hasError(state) {
  return Boolean(state?.error) || state?.workflowStatus === 'FAILED';
}

export function routeAfterLoad(state) {
  return hasError(state) ? END : 'loadMemory';
}

export function routeAfterGenerate(state) {
  return hasError(state) ? END : 'calculateBudget';
}

export function routeAfterBudget(state) {
  return hasError(state) ? END : 'validatePlan';
}

export function routeAfterValidation(state) {
  if (hasError(state)) {
    return END;
  }
  if (Array.isArray(state?.validationErrors) && state.validationErrors.length > 0) {
    return END;
  }
  if (state?.enableHitl) {
    return 'awaitApproval';
  }
  return 'completePlanning';
}

export function routeAfterApproval(state) {
  if (hasError(state)) {
    return END;
  }
  if (state?.approvalDecision === 'REJECTED') {
    return END;
  }
  return 'completePlanning';
}
