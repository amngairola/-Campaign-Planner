import { useState } from 'react';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import {
  formatCurrency,
  formatDate,
  formatRecommendationChannel,
} from '../../campaigns/utils/campaignFormatters';

const DECISION_BADGES = {
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    classes: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  APPROVED: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
};

export default function PlanApprovalSection({
  workflowState,
  onApprove,
  onReject,
  onResubmitForApproval,
  canSubmitNewApproval,
  busy,
}) {
  const [rejectionReason, setRejectionReason] = useState('');
  const [localError, setLocalError] = useState('');

  const {
    workflowStatus,
    approvalDecision,
    threadId,
    pendingPlan,
    approvedAt,
    rejectedAt,
    rejectionReason: savedRejectionReason,
    auditLogs = [],
  } = workflowState;

  const isPendingApproval = workflowStatus === 'PENDING_APPROVAL';
  const isApproved = approvalDecision === 'APPROVED';
  const isRejected = workflowStatus === 'REJECTED' || approvalDecision === 'REJECTED';

  const badgeKey = isPendingApproval
    ? 'PENDING_APPROVAL'
    : isApproved
      ? 'APPROVED'
      : isRejected
        ? 'REJECTED'
        : null;
  const badge = badgeKey ? DECISION_BADGES[badgeKey] : null;

  const handleRejectClick = async () => {
    setLocalError('');
    if (rejectionReason.trim().length > 500) {
      setLocalError('Rejection reason cannot exceed 500 characters.');
      return;
    }
    await onReject(rejectionReason.trim() || 'Plan requires revision.');
    setRejectionReason('');
  };

  if (!badge && auditLogs.length === 0) {
    return null;
  }

  const planChannels = pendingPlan?.selectedRecommendations || [];
  const planBudget = pendingPlan?.totalSelectedBudget ?? 0;
  const planRegistrations = pendingPlan?.totalEstimatedRegistrations ?? 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-lg font-semibold text-slate-900">
              Human-in-the-Loop Plan Approval
            </h3>
            {badge && (
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${badge.classes}`}
              >
                {badge.label}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Review the paused LangGraph plan before authorizing campaign approval.
          </p>
        </div>

        {threadId && (
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-600">
            Thread: {threadId}
          </span>
        )}
      </div>

      <div className="mt-5 space-y-5">
        <Alert variant="error" message={localError} />

        {isApproved && (
          <Alert
            variant="success"
            title="Campaign Plan Approved"
            message={`Approved on ${formatDate(approvedAt)}. Total selected budget: ${formatCurrency(
              planBudget
            )} · Estimated registrations: ${planRegistrations.toLocaleString()}. Next step: generate and approve assets in Asset Studio below.`}
          />
        )}

        {isRejected && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-900">
            <p className="font-semibold">
              Plan Rejected {rejectedAt ? `on ${formatDate(rejectedAt)}` : ''}
            </p>
            <p className="mt-1">
              Reason: <span className="font-medium">{savedRejectionReason}</span>
            </p>
            <p className="mt-2 text-xs text-rose-800">
              Revise your channel selections or budgets above, then submit a new approval workflow.
            </p>
            {canSubmitNewApproval && (
              <button
                type="button"
                onClick={onResubmitForApproval}
                disabled={busy}
                className="mt-3 inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {busy ? 'Starting...' : 'Start New Approval Workflow'}
              </button>
            )}
          </div>
        )}

        {pendingPlan && (isPendingApproval || isApproved) && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Selected Plan Budget
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {formatCurrency(planBudget)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Estimated Registrations
                </p>
                <p className="mt-1 text-xl font-semibold text-indigo-700">
                  {planRegistrations.toLocaleString()}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Selected Channels ({planChannels.length})
              </h4>
              <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {planChannels.map((item, index) => (
                  <li
                    key={item.id || `${item.channel}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {formatRecommendationChannel(item.channel)}
                      </span>
                      <span className="ml-2 font-mono text-xs text-slate-500">
                        ({item.channel})
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-medium text-slate-700">
                      <span>Budget: {formatCurrency(item.budget)}</span>
                      <span>
                        Est. Reg: {(Number(item.estimatedRegistrations) || 0).toLocaleString()}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {isPendingApproval && (
          <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <p className="text-xs font-medium text-amber-900">
              Next action required: approve this channel plan to unlock Asset Studio, or reject with
              revision notes.
            </p>
            <div>
              <label
                htmlFor="rejection-reason"
                className="block text-xs font-semibold uppercase tracking-wider text-amber-900"
              >
                Rejection Reason (if rejecting)
              </label>
              <input
                id="rejection-reason"
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                disabled={busy}
                placeholder="Optional feedback for revising channels or budgets..."
                className="mt-1.5 block w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onApprove}
                disabled={busy}
                className="inline-flex items-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Spinner size="sm" label="Processing..." /> : 'Approve Plan'}
              </button>

              <button
                type="button"
                onClick={handleRejectClick}
                disabled={busy}
                className="inline-flex items-center rounded-xl border border-rose-300 bg-white px-5 py-2.5 text-sm font-semibold text-rose-700 shadow-xs transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Reject Plan
              </button>
            </div>
          </div>
        )}

        {auditLogs.length > 0 && (
          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Audit History
            </h4>
            <ul className="mt-2 space-y-2 text-xs text-slate-600">
              {auditLogs.slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-slate-800">{entry.action}</span>
                    {entry.actor?.name && (
                      <span className="ml-1.5 text-slate-500">by {entry.actor.name}</span>
                    )}
                    {entry.details?.rejectionReason && (
                      <span className="ml-1.5 text-rose-700">
                        — &ldquo;{entry.details.rejectionReason}&rdquo;
                      </span>
                    )}
                  </div>
                  <span className="text-slate-400">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
