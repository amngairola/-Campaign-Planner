import { END, START, StateGraph } from '@langchain/langgraph';
import { mongooseCheckpointer } from './checkpointer.js';
import {
  routeAfterApproval,
  routeAfterBudget,
  routeAfterGenerate,
  routeAfterLoad,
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
 * Builds and compiles the LangGraph campaign planning workflow.
 * Optionally attaches a persistent checkpointer for HITL interrupt/resume.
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
    .addConditionalEdges('loadCampaign', routeAfterLoad, ['loadMemory', END])
    .addEdge('loadMemory', 'generateRecommendations')
    .addConditionalEdges('generateRecommendations', routeAfterGenerate, ['calculateBudget', END])
    .addConditionalEdges('calculateBudget', routeAfterBudget, ['validatePlan', END])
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
