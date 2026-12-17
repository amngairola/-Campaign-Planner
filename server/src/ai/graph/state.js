import { Annotation } from '@langchain/langgraph';

const replace = (_prev, next) => next;

/**
 * LangGraph workflow state definition for Connected University EDMO 360 campaign planning.
 */
export const CampaignWorkflowState = Annotation.Root({
  campaignId: Annotation({
    reducer: replace,
    default: () => null,
  }),
  campaignBrief: Annotation({
    reducer: replace,
    default: () => null,
  }),
  recommendations: Annotation({
    reducer: replace,
    default: () => [],
  }),
  selectedRecommendations: Annotation({
    reducer: replace,
    default: () => [],
  }),
  totalSelectedBudget: Annotation({
    reducer: replace,
    default: () => 0,
  }),
  totalEstimatedRegistrations: Annotation({
    reducer: replace,
    default: () => 0,
  }),
  validationErrors: Annotation({
    reducer: replace,
    default: () => [],
  }),
  workflowStatus: Annotation({
    reducer: replace,
    default: () => 'IDLE',
  }),
  error: Annotation({
    reducer: replace,
    default: () => null,
  }),
  errorStatusCode: Annotation({
    reducer: replace,
    default: () => null,
  }),
  provider: Annotation({
    reducer: replace,
    default: () => null,
  }),
  fallbackUsed: Annotation({
    reducer: replace,
    default: () => false,
  }),
  generatedFresh: Annotation({
    reducer: replace,
    default: () => false,
  }),
  enableHitl: Annotation({
    reducer: replace,
    default: () => false,
  }),
  pendingPlan: Annotation({
    reducer: replace,
    default: () => null,
  }),
  approvalDecision: Annotation({
    reducer: replace,
    default: () => null,
  }),
  rejectionReason: Annotation({
    reducer: replace,
    default: () => null,
  }),
  approvedBy: Annotation({
    reducer: replace,
    default: () => null,
  }),
  approvedAt: Annotation({
    reducer: replace,
    default: () => null,
  }),
  memoryContext: Annotation({
    reducer: replace,
    default: () => ({
      campaignContext: [],
      userPreferences: [],
      pastDecisions: [],
      performanceInsights: [],
    }),
  }),
});
