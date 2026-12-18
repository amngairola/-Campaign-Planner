import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useToast } from '../../../app/providers/ToastProvider';
import { useWorkflowProgress } from '../../../app/providers/WorkflowProgressProvider';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { Card, CardContent } from '../../../components/ui/card';
import CampaignForm from '../components/CampaignForm';
import { createCampaign } from '../services/campaignApi';

export default function CreateCampaignPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { updateWorkflowSnapshot, resetWorkflowSnapshot } = useWorkflowProgress();

  useEffect(() => {
    updateWorkflowSnapshot({
      campaign: null,
      isCreatingCampaign: true,
    });
    return () => resetWorkflowSnapshot();
  }, [updateWorkflowSnapshot, resetWorkflowSnapshot]);

  const handleCreate = async (payload) => {
    const created = await createCampaign(payload);
    toast.success('Campaign brief created.');
    navigate(`/campaigns/${created.id}`, { replace: true });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Campaigns
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Create Campaign Brief
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Define the event details, audience, registration target, and paid media budget (INR) for
            Connected University.
          </p>
        </div>

        <Card>
          <CardContent className="p-6 sm:p-8">
            <CampaignForm
              onSubmit={handleCreate}
              onCancel={() => navigate('/dashboard')}
              submitLabel="Create Campaign Brief"
              submittingLabel="Creating campaign..."
            />
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
