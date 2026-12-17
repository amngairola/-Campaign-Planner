import { Annotation } from '@langchain/langgraph';

const field = (initialValue) =>
  Annotation({
    reducer: (_prev, next) => next,
    default: () => initialValue,
  });

/**
 * LangGraph workflow state definition for Connected University EDMO 360 campaign planning.
 */
export const CampaignWorkflowState = Annotation.Root({
  campaignId: field(null),
  campaignBrief: field(null),
  recommendations: field([]),
  selectedRecommendations: field([]),
  totalSelectedBudget: field(0),
  totalEstimatedRegistrations: field(0),
  validationErrors: field([]),
  workflowStatus: field('IDLE'),
  error: field(null),
  errorStatusCode: field(null),
  provider: field(null),
  fallbackUsed: field(false),
  generatedFresh: field(false),
  enableHitl: field(false),
  pendingPlan: field(null),
  approvalDecision: field(null),
  rejectionReason: field(null),
  memoryContext: field({
    campaignContext: [],
    userPreferences: [],
    pastDecisions: [],
    performanceInsights: [],
  }),
});
