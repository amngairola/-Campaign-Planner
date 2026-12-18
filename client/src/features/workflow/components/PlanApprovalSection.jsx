import { useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import {
  formatCurrency,
  formatDate,
  formatRecommendationChannel,
} from '../../campaigns/utils/campaignFormatters';

const DECISION_BADGES = {
  PENDING_APPROVAL: {
    label: 'Awaiting Approval',
    variant: 'warning',
  },
  APPROVED: {
    label: 'Approved',
    variant: 'success',
  },
  REJECTED: {
    label: 'Rejected',
    variant: 'destructive',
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
    <Card id="section-plan-approval" className="scroll-mt-24">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Human Approval — Plan Review</CardTitle>
            {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
          </div>
          <CardDescription className="mt-1">
            Review the selected channels and INR budget before unlocking marketing assets.
          </CardDescription>
        </div>

        {threadId && (
          <Badge variant="outline" className="self-start font-mono text-[11px] text-slate-600 sm:self-center">
            Thread: {threadId}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        <Alert variant="error" message={localError} />

        {isApproved && (
          <Alert
            variant="success"
            title="Campaign Plan Approved"
            message={`Approved on ${formatDate(approvedAt)}. Total selected budget: ${formatCurrency(
              planBudget
            )} · Estimated registrations: ${planRegistrations.toLocaleString()}. Proceed to Asset Studio below.`}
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
              Adjust your channel selections or budgets above, then submit a revised plan for review.
            </p>
            {canSubmitNewApproval && (
              <Button
                size="sm"
                onClick={onResubmitForApproval}
                disabled={busy}
                className="mt-3"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'Starting...' : 'Resubmit Revised Plan'}
              </Button>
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
          <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="text-xs font-medium text-amber-900">
              Action required: approve this channel plan to unlock Asset Studio, or reject to revise channels.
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
                className="mt-1.5 block w-full rounded-lg border border-amber-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="success" onClick={onApprove} disabled={busy}>
                {busy ? (
                  <Spinner size="sm" label="Processing..." />
                ) : (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Approve Plan
                  </>
                )}
              </Button>

              <Button
                variant="outline"
                onClick={handleRejectClick}
                disabled={busy}
                className="border-rose-300 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Reject Plan
              </Button>
            </div>
          </div>
        )}

        {auditLogs.length > 0 && (
          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Approval Audit History
            </h4>
            <ul className="mt-2 space-y-2 text-xs text-slate-600">
              {auditLogs.slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                >
                  <span className="font-medium text-slate-800">{entry.action}</span>
                  <span>
                    {entry.decision !== 'NONE' ? `${entry.decision} · ` : ''}
                    {formatDate(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
