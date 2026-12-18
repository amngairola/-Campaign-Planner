import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useWorkflowProgress } from '../../../app/providers/WorkflowProgressProvider';
import Alert from '../../../components/common/Alert';
import { DashboardSkeleton } from '../../../components/common/PageSkeleton';
import StatusBadge from '../../../components/common/StatusBadge';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { Badge } from '../../../components/ui/badge';
import { Card, CardContent } from '../../../components/ui/card';
import { extractApiError } from '../../../lib/apiClient';
import { formatDate, formatEventType } from '../../campaigns/utils/campaignFormatters';
import { fetchLaunchedCampaigns } from '../services/launchApi';

export default function LaunchedCampaignsPage() {
  const { resetWorkflowSnapshot } = useWorkflowProgress();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    resetWorkflowSnapshot();
  }, [resetWorkflowSnapshot]);

  useEffect(() => {
    let active = true;

    async function loadLaunched() {
      setLoading(true);
      setError('');
      try {
        const list = await fetchLaunchedCampaigns();
        if (active) {
          setCampaigns(list || []);
        }
      } catch (err) {
        if (active) {
          const { message } = extractApiError(err, 'Unable to load launched campaigns.');
          setError(message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadLaunched();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <DashboardLayout>
        <DashboardSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <Card>
          <CardContent className="p-6 sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Badge variant="default">Connected University · Simulated Launch Registry</Badge>
                <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
                  Launched Campaigns
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Campaigns that passed plan approval, asset validation, and simulated launch.
                </p>
              </div>

              <Link
                to="/dashboard"
                className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 sm:self-center"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Dashboard
              </Link>
            </div>
          </CardContent>
        </Card>

        <Alert variant="error" message={error} />

        {campaigns.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-10 text-center">
              <h2 className="text-base font-semibold text-slate-900">No launched campaigns yet</h2>
              <p className="mt-1 text-sm text-slate-600">
                Approve a campaign plan and all required assets in Asset Studio to execute a
                simulated launch.
              </p>
              <Link
                to="/dashboard"
                className="mt-4 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Go to Campaign Dashboard
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Campaign Title</th>
                    <th className="px-6 py-3">Event Type</th>
                    <th className="px-6 py-3">Program</th>
                    <th className="px-6 py-3">Launch Date</th>
                    <th className="px-6 py-3">Launch Reference</th>
                    <th className="px-6 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {campaigns.map((campaign) => (
                    <tr key={campaign.id} className="transition hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/campaigns/${campaign.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {campaign.title}
                        </Link>
                      </td>
                      <td className="px-6 py-3.5 text-slate-700">
                        {formatEventType(campaign.eventType)}
                      </td>
                      <td className="px-6 py-3.5 text-slate-700">{campaign.program}</td>
                      <td className="px-6 py-3.5 text-slate-700">
                        {formatDate(campaign.launchedAt)}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs font-semibold text-indigo-700">
                        {campaign.launchReference}
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusBadge status={campaign.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
