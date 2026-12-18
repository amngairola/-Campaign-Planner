import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles, Send } from 'lucide-react';
import { useToast } from '../../../app/providers/ToastProvider';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import { useDraftStorage } from '../../../hooks/useDraftStorage';
import { extractApiError } from '../../../lib/apiClient';
import { buildDraftKey } from '../../../lib/draftStorage';
import {
  formatCurrency,
  RECOMMENDATION_CHANNEL_META,
} from '../../campaigns/utils/campaignFormatters';
import PlanApprovalSection from '../../workflow/components/PlanApprovalSection';
import {
  approveCampaignWorkflow,
  fetchWorkflowStatus,
  rejectCampaignWorkflow,
  runCampaignWorkflow,
} from '../../workflow/services/workflowApi';
import { updateCampaignRecommendation } from '../services/recommendationApi';
import RecommendationCard from './RecommendationCard';

const WORKFLOW_STATUS_META = {
  COMPLETED: {
    label: 'Workflow Completed',
    variant: 'success',
  },
  PENDING_APPROVAL: {
    label: 'Awaiting Approval',
    variant: 'warning',
  },
  REJECTED: {
    label: 'Rejected',
    variant: 'destructive',
  },
  VALIDATION_FAILED: {
    label: 'Validation Required',
    variant: 'warning',
  },
  RUNNING: {
    label: 'Running Workflow',
    variant: 'default',
  },
};

export default function RecommendationsSection({
  campaign,
  onCampaignStatusChange,
  onWorkflowSnapshotChange,
}) {
  const toast = useToast();
  const [recommendations, setRecommendations] = useState([]);
  const [workflowState, setWorkflowState] = useState({
    workflowStatus: null,
    approvalDecision: null,
    threadId: null,
    pendingPlan: null,
    approvedAt: null,
    rejectedAt: null,
    rejectionReason: null,
    auditLogs: [],
  });
  const [loading, setLoading] = useState(true);
  const [runningWorkflow, setRunningWorkflow] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [savingAllDrafts, setSavingAllDrafts] = useState(false);
  const [validationErrors, setValidationErrors] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  // Stores unsaved per-recommendation edits keyed by recommendation ID
  const [draftEdits, setDraftEdits] = useState({});
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);

  const draftKey = useMemo(
    () => buildDraftKey('campaign', campaign.id, 'recommendations'),
    [campaign.id]
  );

  const { readDraft, saveDraft, discardDraft } = useDraftStorage(draftKey, {
    serverUpdatedAt: campaign.updatedAt,
  });

  const persistDraftMap = useCallback(
    (nextMap) => {
      if (!nextMap || Object.keys(nextMap).length === 0) {
        discardDraft();
        setRestoredDraftBanner(false);
      } else {
        saveDraft(nextMap);
      }
    },
    [saveDraft, discardDraft]
  );

  const syncStatusFromServer = useCallback(async () => {
    const res = await fetchWorkflowStatus(campaign.id);
    const data = res.data;
    setRecommendations(data.recommendations || []);
    setValidationErrors(data.validationErrors || []);
    setWorkflowState({
      workflowStatus: data.workflowStatus === 'IDLE' ? null : data.workflowStatus,
      approvalDecision: data.approvalDecision,
      threadId: data.threadId,
      pendingPlan: data.pendingPlan,
      approvedAt: data.approvedAt,
      rejectedAt: data.rejectedAt,
      rejectionReason: data.rejectionReason,
      auditLogs: data.auditLogs || [],
    });
    if (data.campaignStatus && onCampaignStatusChange) {
      onCampaignStatusChange(data.campaignStatus);
    }
    return data;
  }, [campaign.id, onCampaignStatusChange]);

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      setLoading(true);
      setError('');
      try {
        const res = await fetchWorkflowStatus(campaign.id);
        if (!active) return;
        const data = res.data;
        const serverRecs = data.recommendations || [];
        setRecommendations(serverRecs);
        setValidationErrors(data.validationErrors || []);
        setWorkflowState({
          workflowStatus: data.workflowStatus === 'IDLE' ? null : data.workflowStatus,
          approvalDecision: data.approvalDecision,
          threadId: data.threadId,
          pendingPlan: data.pendingPlan,
          approvedAt: data.approvedAt,
          rejectedAt: data.rejectedAt,
          rejectionReason: data.rejectionReason,
          auditLogs: data.auditLogs || [],
        });

        // Restore any unsaved edits matching current recommendation IDs if not locked
        const lockedByApproval =
          data.workflowStatus === 'PENDING_APPROVAL' ||
          data.approvalDecision === 'APPROVED' ||
          data.campaignStatus === 'APPROVED' ||
          data.campaignStatus === 'LAUNCHED';

        if (!lockedByApproval && serverRecs.length > 0) {
          const restored = readDraft();
          if (restored.status === 'restored' && restored.data) {
            const validIds = new Set(serverRecs.map((item) => item.id));
            const filteredDrafts = {};
            for (const [recId, edit] of Object.entries(restored.data)) {
              if (validIds.has(recId) && edit && typeof edit === 'object') {
                filteredDrafts[recId] = edit;
              }
            }
            if (Object.keys(filteredDrafts).length > 0) {
              setDraftEdits(filteredDrafts);
              setRestoredDraftBanner(true);
            }
          }
        } else if (lockedByApproval) {
          discardDraft();
          setDraftEdits({});
          setRestoredDraftBanner(false);
        }
      } catch (err) {
        if (active) {
          const { message } = extractApiError(err, 'Unable to load recommendations.');
          setError(message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadInitial();
    return () => {
      active = false;
    };
  }, [campaign.id, readDraft, discardDraft]);

  const executeWorkflow = async ({ skipGeneration = false, requireApproval = false } = {}) => {
    setRunningWorkflow(true);
    setWorkflowState((prev) => ({ ...prev, workflowStatus: 'RUNNING' }));
    setError('');
    setInfoMessage('');
    setValidationErrors([]);

    try {
      const res = await runCampaignWorkflow(campaign.id, {
        skipGeneration,
        requireApproval,
      });
      const workflow = res.data;

      setRecommendations(workflow.recommendations || []);
      setValidationErrors(workflow.validationErrors || []);
      if (!skipGeneration) {
        setDraftEdits({});
        discardDraft();
        setRestoredDraftBanner(false);
      }
      await syncStatusFromServer();

      if (workflow.workflowStatus === 'PENDING_APPROVAL') {
        const msg = 'Plan validated and paused for your approval below.';
        setInfoMessage(msg);
        toast.info(msg);
      } else if (skipGeneration) {
        const msg =
          workflow.workflowStatus === 'COMPLETED'
            ? 'Plan validated successfully through the LangGraph workflow.'
            : 'Workflow validation completed with items to review.';
        setInfoMessage(msg);
      } else {
        const providerLabel =
          workflow.provider === 'llm' ? 'LangChain Gemini LLM' : 'Template generator';
        const fallbackNote = workflow.fallbackUsed ? ' (fallback used)' : '';
        const msg = `Workflow generated ${workflow.recommendations?.length || 0} recommendations using ${providerLabel}${fallbackNote}.`;
        setInfoMessage(msg);
        toast.success(msg);
      }
    } catch (err) {
      setWorkflowState((prev) => ({ ...prev, workflowStatus: 'FAILED' }));
      const { message } = extractApiError(err, 'Failed to run campaign planning workflow.');
      setError(message);
      toast.error(message);
    } finally {
      setRunningWorkflow(false);
    }
  };

  const handleApprove = async () => {
    setDecisionBusy(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await approveCampaignWorkflow(campaign.id);
      setDraftEdits({});
      discardDraft();
      setRestoredDraftBanner(false);
      await syncStatusFromServer();
      const msg = res.message || 'Campaign plan approved.';
      setInfoMessage(msg);
      toast.success(msg);
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to approve campaign plan.');
      setError(message);
      toast.error(message);
    } finally {
      setDecisionBusy(false);
    }
  };

  const handleReject = async (reason) => {
    setDecisionBusy(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await rejectCampaignWorkflow(campaign.id, reason);
      await syncStatusFromServer();
      const msg = res.message || 'Campaign plan rejected.';
      setInfoMessage(msg);
      toast.warning(msg);
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to reject campaign plan.');
      setError(message);
      toast.error(message);
    } finally {
      setDecisionBusy(false);
    }
  };

  const updateSingleDraftField = (recommendationId, patch) => {
    setDraftEdits((prev) => {
      const existing = prev[recommendationId] || {};
      const nextEntry = { ...existing, ...patch };
      const rec = recommendations.find((r) => r.id === recommendationId);

      // Remove keys that match authoritative server state
      if (rec) {
        if (nextEntry.budget !== undefined && Number(nextEntry.budget) === rec.budget) {
          delete nextEntry.budget;
        }
        if (nextEntry.selected !== undefined && nextEntry.selected === rec.selected) {
          delete nextEntry.selected;
        }
      }

      const nextMap = { ...prev };
      if (Object.keys(nextEntry).length === 0) {
        delete nextMap[recommendationId];
      } else {
        nextMap[recommendationId] = nextEntry;
      }

      persistDraftMap(nextMap);
      return nextMap;
    });
  };

  const handleDraftBudgetChange = (recommendationId, rawValue) => {
    updateSingleDraftField(recommendationId, { budget: rawValue });
  };

  const handleDiscardCardDraft = (recommendationId) => {
    setDraftEdits((prev) => {
      const nextMap = { ...prev };
      delete nextMap[recommendationId];
      persistDraftMap(nextMap);
      return nextMap;
    });
  };

  const handleDiscardAllDrafts = () => {
    setDraftEdits({});
    discardDraft();
    setRestoredDraftBanner(false);
    toast.info('Unsaved recommendation edits discarded.');
  };

  const handleToggleSelect = async (recommendationId, selected) => {
    // Persist selection optimistically in local draft while syncing with server
    updateSingleDraftField(recommendationId, { selected });
    setBusyId(recommendationId);
    setError('');
    try {
      const res = await updateCampaignRecommendation(campaign.id, recommendationId, { selected });
      setRecommendations((prev) =>
        prev.map((item) => (item.id === recommendationId ? res.data : item))
      );
      setDraftEdits((prev) => {
        const current = { ...(prev[recommendationId] || {}) };
        delete current.selected;
        const nextMap = { ...prev };
        if (Object.keys(current).length === 0) {
          delete nextMap[recommendationId];
        } else {
          nextMap[recommendationId] = current;
        }
        persistDraftMap(nextMap);
        return nextMap;
      });
      if (validationErrors.length > 0) {
        setValidationErrors([]);
      }
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to update selection.');
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBudget = async (recommendationId, budget) => {
    setBusyId(recommendationId);
    setError('');
    try {
      const res = await updateCampaignRecommendation(campaign.id, recommendationId, { budget });
      setRecommendations((prev) =>
        prev.map((item) => (item.id === recommendationId ? res.data : item))
      );
      setDraftEdits((prev) => {
        const current = { ...(prev[recommendationId] || {}) };
        delete current.budget;
        const nextMap = { ...prev };
        if (Object.keys(current).length === 0) {
          delete nextMap[recommendationId];
        } else {
          nextMap[recommendationId] = current;
        }
        persistDraftMap(nextMap);
        return nextMap;
      });
      if (validationErrors.length > 0) {
        setValidationErrors([]);
      }
      toast.success('Channel budget updated.');
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to update budget.');
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveAllDrafts = async () => {
    const entries = Object.entries(draftEdits);
    if (entries.length === 0) return;

    setSavingAllDrafts(true);
    setError('');
    let savedCount = 0;

    try {
      for (const [recId, edit] of entries) {
        const rec = recommendations.find((r) => r.id === recId);
        if (!rec) continue;

        const payload = {};
        if (typeof edit.selected === 'boolean' && edit.selected !== rec.selected) {
          payload.selected = edit.selected;
        }
        if (edit.budget !== undefined) {
          const numeric = Math.round(Number(edit.budget));
          if (Number.isFinite(numeric) && numeric >= 0 && numeric !== rec.budget) {
            payload.budget = numeric;
          }
        }

        if (Object.keys(payload).length === 0) continue;
        const res = await updateCampaignRecommendation(campaign.id, recId, payload);
        setRecommendations((prev) => prev.map((item) => (item.id === recId ? res.data : item)));
        savedCount += 1;
      }

      setDraftEdits({});
      discardDraft();
      setRestoredDraftBanner(false);
      if (savedCount > 0) {
        toast.success(`Saved ${savedCount} unsaved recommendation ${savedCount === 1 ? 'change' : 'changes'}.`);
      }
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to save all recommendation drafts.');
      setError(message);
      toast.error(message);
    } finally {
      setSavingAllDrafts(false);
    }
  };

  // Compute live preview totals including unsaved local draft edits
  const {
    effectiveSelectedCount,
    totalSelectedBudget,
    totalEstimatedRegistrations,
    hasUnsavedEdits,
    exceedsBudgetCap,
  } = useMemo(() => {
    let selectedCount = 0;
    let budgetSum = 0;
    let regSum = 0;

    for (const rec of recommendations) {
      const draft = draftEdits[rec.id] || {};
      const isSelected = typeof draft.selected === 'boolean' ? draft.selected : rec.selected;
      const meta = RECOMMENDATION_CHANNEL_META[rec.channel] || { zeroBudget: false };
      const numericDraft = Number(draft.budget);
      const effectiveBudget =
        !meta.zeroBudget &&
        draft.budget !== undefined &&
        draft.budget !== '' &&
        Number.isFinite(numericDraft) &&
        numericDraft >= 0
          ? Math.round(numericDraft)
          : rec.budget;
      const estRegs =
        meta.zeroBudget || effectiveBudget <= 0 || rec.costPerRegistration <= 0
          ? 0
          : Math.floor(effectiveBudget / rec.costPerRegistration);

      if (isSelected) {
        selectedCount += 1;
        budgetSum += Number(effectiveBudget) || 0;
        regSum += Number(estRegs) || 0;
      }
    }

    return {
      effectiveSelectedCount: selectedCount,
      totalSelectedBudget: budgetSum,
      totalEstimatedRegistrations: regSum,
      hasUnsavedEdits: Object.keys(draftEdits).length > 0,
      exceedsBudgetCap: budgetSum > (Number(campaign.paidBudget) || 0),
    };
  }, [recommendations, draftEdits, campaign.paidBudget]);

  const isPendingApproval = workflowState.workflowStatus === 'PENDING_APPROVAL';
  const isApproved =
    campaign.status === 'APPROVED' ||
    campaign.status === 'LAUNCHED' ||
    workflowState.approvalDecision === 'APPROVED';
  const cardsLocked = isPendingApproval || isApproved;

  const statusBadge = workflowState.workflowStatus
    ? WORKFLOW_STATUS_META[workflowState.workflowStatus]
    : null;

  useEffect(() => {
    if (!loading && onWorkflowSnapshotChange) {
      onWorkflowSnapshotChange({
        recommendations,
        runningWorkflow,
        hasUnsavedRecommendationEdits: hasUnsavedEdits,
        exceedsBudgetCap,
        workflowStatus: workflowState.workflowStatus,
        approvalDecision: workflowState.approvalDecision,
        rejectionReason: workflowState.rejectionReason,
        validationErrors,
      });
    }
  }, [
    loading,
    recommendations,
    runningWorkflow,
    hasUnsavedEdits,
    exceedsBudgetCap,
    workflowState.workflowStatus,
    workflowState.approvalDecision,
    workflowState.rejectionReason,
    validationErrors,
    onWorkflowSnapshotChange,
  ]);

  return (
    <div className="space-y-6">
      <Card id="section-recommendations" className="scroll-mt-24">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Channel Recommendations &amp; Planning</CardTitle>
              {statusBadge && <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>}
            </div>
            <CardDescription className="mt-1">
              Generate channel recommendations, tailor budgets within your{' '}
              <span className="font-semibold text-slate-900">
                {formatCurrency(campaign.paidBudget)}
              </span>{' '}
              paid cap, and submit your plan for approval.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {recommendations.length > 0 && !cardsLocked && (
              <Button
                variant="outline"
                onClick={() => executeWorkflow({ skipGeneration: true, requireApproval: true })}
                disabled={runningWorkflow || loading || hasUnsavedEdits || exceedsBudgetCap}
                title={
                  hasUnsavedEdits
                    ? 'Save or discard unsaved channel edits before submitting for approval.'
                    : undefined
                }
                className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Submit Plan for Approval
              </Button>
            )}

            {!cardsLocked && (
              <Button
                onClick={() => executeWorkflow({ skipGeneration: false, requireApproval: false })}
                disabled={runningWorkflow || loading}
              >
                {runningWorkflow ? (
                  <Spinner size="sm" label="Running workflow..." />
                ) : recommendations.length > 0 ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Regenerate Channels
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Run Planning Workflow
                  </>
                )}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
          <div
            className={`rounded-xl border p-4 ${
              exceedsBudgetCap
                ? 'border-rose-300 bg-rose-50/70'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Selected Budget
            </p>
            <p
              className={`mt-1.5 text-xl font-semibold ${
                exceedsBudgetCap ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatCurrency(totalSelectedBudget)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Cap: {formatCurrency(campaign.paidBudget)}
              {exceedsBudgetCap && ' (exceeds cap)'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Registration Goal
            </p>
            <p className="mt-1.5 text-xl font-semibold text-slate-900">
              {campaign.registrationGoal.toLocaleString()}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Campaign target</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Estimated Registrations
            </p>
            <p className="mt-1.5 text-xl font-semibold text-indigo-700">
              {totalEstimatedRegistrations.toLocaleString()}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              From {effectiveSelectedCount} selected{' '}
              {effectiveSelectedCount === 1 ? 'channel' : 'channels'}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {hasUnsavedEdits && !cardsLocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span>
                {restoredDraftBanner
                  ? 'Unsaved recommendation edits were restored from your browser draft.'
                  : 'You have unsaved recommendation budget or selection edits.'}{' '}
                Save before submitting the plan for approval.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveAllDrafts}
                  disabled={savingAllDrafts || exceedsBudgetCap}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingAllDrafts ? 'Saving...' : 'Save All Draft Changes'}
                </button>
                <button
                  type="button"
                  onClick={handleDiscardAllDrafts}
                  disabled={savingAllDrafts}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                >
                  Discard Drafts
                </button>
              </div>
            </div>
          )}

          {exceedsBudgetCap && (
            <Alert
              variant="error"
              message={`Selected channel budgets (${formatCurrency(totalSelectedBudget)}) exceed the campaign paid media budget cap (${formatCurrency(campaign.paidBudget)}). Reduce a channel budget before saving.`}
            />
          )}

          {runningWorkflow && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
              <Spinner
                size="sm"
                label="Running LangGraph workflow: loading memory & campaign, calculating budget, and validating plan..."
              />
            </div>
          )}

          {isPendingApproval && (
            <Alert
              variant="warning"
              message="Channel selections and budgets are locked while this plan awaits your approval decision below."
            />
          )}

          <Alert
            variant={
              workflowState.workflowStatus === 'COMPLETED' || isApproved ? 'success' : 'info'
            }
            message={infoMessage}
          />
          <Alert variant="error" message={error} />

          {validationErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <p className="font-semibold">Workflow Validation Checks</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {validationErrors.map((validationMsg) => (
                  <li key={validationMsg}>{validationMsg}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-12">
            <Spinner label="Loading recommendations..." />
          </div>
        ) : recommendations.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">No recommendations generated yet</p>
            <p className="mt-1 text-sm text-slate-600">
              Click <span className="font-medium">Run Planning Workflow</span> to execute the
              LangGraph workflow and generate 4–6 marketing channel recommendations.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {recommendations.map((rec) => (
              <RecommendationCard
                key={rec.id}
                recommendation={rec}
                draftBudget={draftEdits[rec.id]?.budget}
                draftSelected={draftEdits[rec.id]?.selected}
                onDraftBudgetChange={handleDraftBudgetChange}
                onToggleSelect={handleToggleSelect}
                onSaveBudget={handleSaveBudget}
                onDiscardCardDraft={handleDiscardCardDraft}
                busyId={busyId}
                locked={cardsLocked}
              />
            ))}
          </div>
        )}
        </CardContent>
      </Card>

      <PlanApprovalSection
        workflowState={workflowState}
        onApprove={handleApprove}
        onReject={handleReject}
        onResubmitForApproval={() =>
          executeWorkflow({ skipGeneration: true, requireApproval: true })
        }
        canSubmitNewApproval={!cardsLocked && recommendations.length > 0 && !hasUnsavedEdits}
        busy={decisionBusy || runningWorkflow}
      />
    </div>
  );
}
