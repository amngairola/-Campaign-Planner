import { END } from '@langchain/langgraph';

export function hasWorkflowError(state) {
  return Boolean(state?.error) || state?.workflowStatus === 'FAILED';
}

export function routeAfterValidation(state) {
  if (hasWorkflowError(state)) {
    return END;
  }
  if (Array.isArray(state?.validationErrors) && state.validationErrors.length > 0) {
    return END;
  }
  return state?.enableHitl ? 'awaitApproval' : 'completePlanning';
}

export function routeAfterApproval(state) {
  if (hasWorkflowError(state) || state?.approvalDecision === 'REJECTED') {
    return END;
  }
  return 'completePlanning';
}
