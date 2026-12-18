import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const WorkflowProgressContext = createContext(null);

const INITIAL_SNAPSHOT = {
  campaign: null,
  isCreatingCampaign: false,
  recommendations: [],
  runningWorkflow: false,
  hasUnsavedRecommendationEdits: false,
  exceedsBudgetCap: false,
  workflowStatus: null,
  approvalDecision: null,
  rejectionReason: null,
  validationErrors: [],
  assets: [],
  generatingAssets: false,
  readiness: null,
  launching: false,
};

export function WorkflowProgressProvider({ children }) {
  const [snapshot, setSnapshotState] = useState(INITIAL_SNAPSHOT);

  const updateWorkflowSnapshot = useCallback((patch) => {
    setSnapshotState((prev) => ({
      ...prev,
      ...(typeof patch === 'function' ? patch(prev) : patch),
    }));
  }, []);

  const resetWorkflowSnapshot = useCallback(() => {
    setSnapshotState(INITIAL_SNAPSHOT);
  }, []);

  const value = useMemo(
    () => ({
      snapshot,
      updateWorkflowSnapshot,
      resetWorkflowSnapshot,
    }),
    [snapshot, updateWorkflowSnapshot, resetWorkflowSnapshot]
  );

  return (
    <WorkflowProgressContext.Provider value={value}>
      {children}
    </WorkflowProgressContext.Provider>
  );
}

export function useWorkflowProgress() {
  const context = useContext(WorkflowProgressContext);
  if (!context) {
    throw new Error('useWorkflowProgress must be used within WorkflowProgressProvider');
  }
  return context;
}
