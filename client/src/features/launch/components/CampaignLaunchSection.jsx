import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../../app/providers/ToastProvider';
import Alert from '../../../components/common/Alert';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import Spinner from '../../../components/common/Spinner';
import { extractApiError } from '../../../lib/apiClient';
import { formatDate } from '../../campaigns/utils/campaignFormatters';
import { fetchLaunchReadiness, launchCampaign } from '../services/launchApi';

export default function CampaignLaunchSection({
  campaign,
  refreshToken,
  onCampaignLaunched,
}) {
  const toast = useToast();
  const [readiness, setReadiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadReadiness = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchLaunchReadiness(campaign.id);
      setReadiness(res.data);
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to check launch readiness.');
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [campaign.id]);

  useEffect(() => {
    loadReadiness();
  }, [loadReadiness, refreshToken, campaign.status]);

  const handleLaunch = async () => {
    setLaunching(true);
    setError('');
    setSuccessMessage('');
    try {
      const res = await launchCampaign(campaign.id);
      setReadiness(res.readiness);
      setConfirmOpen(false);
      const msg = `Simulated launch completed! Reference: ${res.data.launchReference}`;
      setSuccessMessage(msg);
      toast.success(msg);
      if (onCampaignLaunched) {
        onCampaignLaunched(res.data);
      }
    } catch (err) {
      setConfirmOpen(false);
      const { message } = extractApiError(err, 'Campaign launch failed.');
      setError(message);
      toast.error(message);
    } finally {
      setLaunching(false);
    }
  };

  const isLaunched =
    campaign.launchStatus === 'LAUNCHED' ||
    campaign.status === 'LAUNCHED' ||
    readiness?.alreadyLaunched;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-lg font-semibold text-slate-900">
              Simulated Campaign Launch
            </h3>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                isLaunched
                  ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                  : readiness?.ready
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-slate-100 text-slate-700 ring-slate-200'
              }`}
            >
              {isLaunched ? 'LAUNCHED' : readiness?.ready ? 'READY TO LAUNCH' : 'NOT READY'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Verify all required assets are approved before executing a simulated Connected
            University campaign launch.
          </p>
        </div>

        <button
          type="button"
          onClick={loadReadiness}
          disabled={loading || launching}
          className="self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 sm:self-center"
        >
          Refresh Readiness
        </button>
      </div>

      <div className="mt-5 space-y-4">
        <Alert variant="success" message={successMessage} />
        <Alert variant="error" message={error} />

        {loading && !readiness ? (
          <div className="py-6">
            <Spinner label="Evaluating launch readiness..." />
          </div>
        ) : (
          readiness && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Required Assets
                  </p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {readiness.requiredCount}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Approved Assets
                  </p>
                  <p className="mt-1 text-xl font-semibold text-emerald-700">
                    {readiness.approvedCount}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Pending / Missing
                  </p>
                  <p className="mt-1 text-xl font-semibold text-amber-700">
                    {readiness.pendingCount + readiness.missingCount + (readiness.outdatedAssets?.length || 0)}
                  </p>
                </div>
              </div>

              {isLaunched ? (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-indigo-950">
                        Simulated Launch Active
                      </p>
                      <p className="mt-1 text-xs text-indigo-900">
                        Launch Reference:{' '}
                        <code className="rounded bg-indigo-100 px-2 py-0.5 font-mono font-semibold">
                          {campaign.launchReference || readiness.launchReference}
                        </code>
                      </p>
                      <p className="mt-1 text-xs text-indigo-800">
                        Launched on{' '}
                        {formatDate(campaign.launchedAt || readiness.launchedAt)}
                      </p>
                    </div>

                    <Link
                      to="/campaigns/launched"
                      className="inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      View Launched Campaigns
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {readiness.blockers?.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <p className="font-semibold">Items Preventing Launch</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                        {readiness.blockers.map((blocker) => (
                          <li key={blocker}>{blocker}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      disabled={!readiness.ready || launching}
                      className="inline-flex items-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Launch Campaign
                    </button>
                  </div>
                </>
              )}
            </>
          )
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Simulated Launch"
        description={`Ready to launch "${campaign.title}"? This marks the campaign LAUNCHED, issues a unique launch reference, and permanently locks all approved assets.`}
        confirmLabel="Confirm Simulated Launch"
        variant="success"
        loading={launching}
        onConfirm={handleLaunch}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
}
