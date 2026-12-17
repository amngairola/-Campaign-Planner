import { END, START, StateGraph } from '@langchain/langgraph';
import { mongooseCheckpointer } from './checkpointer.js';
import {
  hasWorkflowError,
  routeAfterApproval,
  routeAfterValidation,
} from './edges.js';
import {
  awaitApproval,
  calculateBudget,
  completePlanning,
  generateRecommendations,
  loadCampaign,
  loadMemory,
  validatePlan,
} from './nodes.js';
import { CampaignWorkflowState } from './state.js';

/**
 * Builds and compiles the LangGraph campaign planning workflow:
 * Load Campaign -> Load Memory -> Generate Recommendations -> Calculate Budget
 * -> Validate Plan -> Request Approval (HITL) -> Complete.
 */
export function createCampaignGraph(options = {}) {
  const graph = new StateGraph(CampaignWorkflowState)
    .addNode('loadCampaign', loadCampaign)
    .addNode('loadMemory', loadMemory)
    .addNode('generateRecommendations', generateRecommendations)
    .addNode('calculateBudget', calculateBudget)
    .addNode('validatePlan', validatePlan)
    .addNode('awaitApproval', awaitApproval)
    .addNode('completePlanning', completePlanning)
    .addEdge(START, 'loadCampaign')
    .addConditionalEdges(
      'loadCampaign',
      (state) => (hasWorkflowError(state) ? END : 'loadMemory'),
      ['loadMemory', END]
    )
    .addEdge('loadMemory', 'generateRecommendations')
    .addConditionalEdges(
      'generateRecommendations',
      (state) => (hasWorkflowError(state) ? END : 'calculateBudget'),
      ['calculateBudget', END]
    )
    .addConditionalEdges(
      'calculateBudget',
      (state) => (hasWorkflowError(state) ? END : 'validatePlan'),
      ['validatePlan', END]
    )
    .addConditionalEdges('validatePlan', routeAfterValidation, [
      'awaitApproval',
      'completePlanning',
      END,
    ])
    .addConditionalEdges('awaitApproval', routeAfterApproval, ['completePlanning', END])
    .addEdge('completePlanning', END);

  return options.checkpointer
    ? graph.compile({ checkpointer: options.checkpointer })
    : graph.compile();
}

export const campaignGraph = createCampaignGraph();
export const campaignHitlGraph = createCampaignGraph({ checkpointer: mongooseCheckpointer });
