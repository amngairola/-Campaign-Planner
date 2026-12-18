import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Rocket } from 'lucide-react';
import { useToast } from '../../../app/providers/ToastProvider';
import Alert from '../../../components/common/Alert';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import Spinner from '../../../components/common/Spinner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import { extractApiError } from '../../../lib/apiClient';
import { formatDate } from '../../campaigns/utils/campaignFormatters';
import { fetchLaunchReadiness, launchCampaign } from '../services/launchApi';

export default function CampaignLaunchSection({
  campaign,
  refreshToken,
  onCampaignLaunched,
  onLaunchSnapshotChange,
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

  useEffect(() => {
    if (!loading && onLaunchSnapshotChange) {
      onLaunchSnapshotChange({
        readiness,
        launching,
      });
    }
  }, [loading, readiness, launching, onLaunchSnapshotChange]);

  return (
    <Card id="section-launch" className="scroll-mt-24">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Simulated Campaign Launch</CardTitle>
            <Badge
              variant={
                isLaunched ? 'default' : readiness?.ready ? 'success' : 'secondary'
              }
            >
              {isLaunched ? 'LAUNCHED' : readiness?.ready ? 'READY TO LAUNCH' : 'NOT READY'}
            </Badge>
          </div>
          <CardDescription className="mt-1">
            Verify all required assets are approved before executing a simulated Connected
            University campaign launch.
          </CardDescription>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadReadiness}
          disabled={loading || launching}
          className="self-start sm:self-center"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh Readiness
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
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
                    <Button onClick={() => setConfirmOpen(true)} disabled={!readiness.ready || launching}>
                      <Rocket className="h-4 w-4" aria-hidden="true" />
                      Launch Campaign
                    </Button>
                  </div>
                </>
              )}
            </>
          )
        )}
      </CardContent>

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
    </Card>
  );
}
