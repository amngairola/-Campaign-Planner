import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../../../app/providers/ToastProvider';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import CampaignForm from '../components/CampaignForm';
import { createCampaign } from '../services/campaignApi';

export default function CreateCampaignPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const handleCreate = async (payload) => {
    const created = await createCampaign(payload);
    toast.success('Campaign brief created.');
    navigate(`/campaigns/${created.id}`, { replace: true });
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link
              to="/dashboard"
              className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
            >
              &larr; Back to Campaigns
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Create Campaign Brief
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Define the event details, audience, registration target, and paid media budget for
              Connected University.
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <CampaignForm
            onSubmit={handleCreate}
            onCancel={() => navigate('/dashboard')}
            submitLabel="Create Campaign Brief"
            submittingLabel="Creating campaign..."
          />
        </section>
      </div>
    </DashboardLayout>
  );
}
