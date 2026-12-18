import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '../../../app/providers/ToastProvider';
import { useWorkflowProgress } from '../../../app/providers/WorkflowProgressProvider';
import Alert from '../../../components/common/Alert';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import { DetailPageSkeleton } from '../../../components/common/PageSkeleton';
import StatusBadge from '../../../components/common/StatusBadge';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Separator } from '../../../components/ui/separator';
import { extractApiError } from '../../../lib/apiClient';
import { clearCampaignDrafts } from '../../../lib/draftStorage';
import AssetStudioSection from '../../assets/components/AssetStudioSection';
import CampaignLaunchSection from '../../launch/components/CampaignLaunchSection';
import CampaignMemorySection from '../../memory/components/CampaignMemorySection';
import RecommendationsSection from '../../recommendations/components/RecommendationsSection';
import CampaignForm from '../components/CampaignForm';
import { deleteCampaign, fetchCampaignById, updateCampaign } from '../services/campaignApi';
import { formatCurrency, formatDate, formatEventType } from '../utils/campaignFormatters';

const NEXT_STEP_HINTS = {
  DRAFT: 'Next step: Generate AI channel recommendations below and choose channels within your budget.',
  PLANNING: 'Next step: Finalize channel selections and complete human plan approval.',
  APPROVED: 'Next step: Generate, review, and approve every required asset in Asset Studio, then launch.',
  LAUNCHED: 'This campaign has completed its simulated launch and all approved assets are locked.',
};

export default function CampaignDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { updateWorkflowSnapshot, resetWorkflowSnapshot } = useWorkflowProgress();

  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [assetRefreshTick, setAssetRefreshTick] = useState(0);

  useEffect(() => {
    resetWorkflowSnapshot();
    return () => resetWorkflowSnapshot();
  }, [id, resetWorkflowSnapshot]);

  useEffect(() => {
    let active = true;

    async function loadCampaign() {
      setLoading(true);
      setError('');
      try {
        const data = await fetchCampaignById(id);
        if (active) {
          setCampaign(data);
        }
      } catch (err) {
        if (active) {
          const { message } = extractApiError(err, 'Unable to load campaign details.');
          setError(message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadCampaign();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    updateWorkflowSnapshot({
      campaign,
      isCreatingCampaign: false,
    });
  }, [campaign, updateWorkflowSnapshot]);

  const handleUpdate = async (payload) => {
    const updated = await updateCampaign(id, payload);
    setCampaign(updated);
    setIsEditing(false);
    toast.success('Campaign brief updated.');
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteCampaign(id);
      clearCampaignDrafts(id);
      resetWorkflowSnapshot();
      toast.success('Campaign deleted.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to delete campaign.');
      setError(message);
      toast.error(message);
      setConfirmDeleteOpen(false);
      setDeleting(false);
    }
  };

  const handleStatusChange = useCallback((nextStatus) => {
    setCampaign((prev) => (prev ? { ...prev, status: nextStatus } : prev));
  }, []);

  const handleWorkflowSnapshotChange = useCallback(
    (snapshotPatch) => {
      updateWorkflowSnapshot(snapshotPatch);
    },
    [updateWorkflowSnapshot]
  );

  const handleAssetSnapshotChange = useCallback(
    (assetPatch) => {
      updateWorkflowSnapshot(assetPatch);
    },
    [updateWorkflowSnapshot]
  );

  const handleLaunchSnapshotChange = useCallback(
    (launchPatch) => {
      updateWorkflowSnapshot(launchPatch);
    },
    [updateWorkflowSnapshot]
  );

  if (loading) {
    return (
      <DashboardLayout>
        <DetailPageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Campaign Dashboard
          </Link>
        </div>

        {error && !campaign && (
          <div className="space-y-4">
            <Alert variant="error" title="Could not load campaign" message={error} />
            <Link
              to="/dashboard"
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Return to Dashboard
            </Link>
          </div>
        )}

        {campaign && (
          <>
            <Alert variant="error" message={error} />

            <Card id="section-campaign-brief" className="scroll-mt-24">
              <CardContent className="p-6 sm:p-7">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={campaign.status} />
                      <span className="text-xs font-medium text-slate-500">
                        {formatEventType(campaign.eventType)}
                      </span>
                    </div>
                    <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
                      {campaign.title}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{campaign.program}</p>
                  </div>

                  {!isEditing &&
                    campaign.status !== 'LAUNCHED' &&
                    campaign.launchStatus !== 'LAUNCHED' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit Brief
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmDeleteOpen(true)}
                          className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    )}
                </div>

                <Separator className="my-5" />

                {!isEditing && NEXT_STEP_HINTS[campaign.status] && (
                  <Alert
                    variant="info"
                    message={NEXT_STEP_HINTS[campaign.status]}
                    className="mb-5"
                  />
                )}

                {isEditing ? (
                  <div>
                    <h2 className="mb-4 text-base font-semibold text-slate-900">
                      Edit Campaign Brief
                    </h2>
                    <CampaignForm
                      campaignId={campaign.id}
                      initialValues={campaign}
                      onSubmit={handleUpdate}
                      onCancel={() => setIsEditing(false)}
                      submitLabel="Save Changes"
                      submittingLabel="Saving changes..."
                    />
                  </div>
                ) : (
                  <dl className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Current Status
                      </dt>
                      <dd className="mt-1.5">
                        <StatusBadge status={campaign.status} />
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Event Type
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-slate-900">
                        {formatEventType(campaign.eventType)}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Academic Program
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-slate-900">
                        {campaign.program}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Event Date &amp; Time
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-slate-900">
                        {formatDate(campaign.eventDate)} at {campaign.eventTime}
                      </dd>
                    </div>

                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Target Audience
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">{campaign.audience}</dd>
                    </div>

                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Registration Goal
                      </dt>
                      <dd className="mt-1 text-lg font-semibold text-slate-900">
                        {campaign.registrationGoal.toLocaleString()} registrants
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Paid Media Budget
                      </dt>
                      <dd className="mt-1 text-lg font-semibold text-indigo-700">
                        {formatCurrency(campaign.paidBudget)}
                      </dd>
                    </div>

                    <div className="border-t border-slate-100 pt-4 text-xs text-slate-500 sm:col-span-2 sm:flex sm:items-center sm:justify-between">
                      <span>Created: {formatDate(campaign.createdAt)}</span>
                      <span>Last updated: {formatDate(campaign.updatedAt)}</span>
                    </div>
                  </dl>
                )}
              </CardContent>
            </Card>

            {!isEditing && (
              <>
                <RecommendationsSection
                  campaign={campaign}
                  onCampaignStatusChange={handleStatusChange}
                  onWorkflowSnapshotChange={handleWorkflowSnapshotChange}
                />
                <AssetStudioSection
                  campaign={campaign}
                  onAssetsChanged={() => setAssetRefreshTick((n) => n + 1)}
                  onAssetSnapshotChange={handleAssetSnapshotChange}
                />
                <CampaignLaunchSection
                  campaign={campaign}
                  refreshToken={assetRefreshTick}
                  onCampaignLaunched={(updatedCampaign) => setCampaign(updatedCampaign)}
                  onLaunchSnapshotChange={handleLaunchSnapshotChange}
                />
                <CampaignMemorySection campaignId={campaign.id} />
              </>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Campaign Brief"
        description={
          campaign
            ? `Are you sure you want to permanently delete "${campaign.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Campaign"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </DashboardLayout>
  );
}
