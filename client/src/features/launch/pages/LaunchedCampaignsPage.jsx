import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../../components/common/Alert';
import { DashboardSkeleton } from '../../../components/common/PageSkeleton';
import StatusBadge from '../../../components/common/StatusBadge';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { extractApiError } from '../../../lib/apiClient';
import { formatDate, formatEventType } from '../../campaigns/utils/campaignFormatters';
import { fetchLaunchedCampaigns } from '../services/launchApi';

export default function LaunchedCampaignsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                Connected University · Simulated Launch Registry
              </span>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                Launched Campaigns
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                All Connected University campaigns that passed plan approval, asset validation, and
                simulated launch.
              </p>
            </div>

            <Link
              to="/dashboard"
              className="self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 sm:self-center"
            >
              &larr; Back to Dashboard
            </Link>
          </div>
        </section>

        <Alert variant="error" message={error} />

        {campaigns.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">No launched campaigns yet</h2>
            <p className="mt-1 text-sm text-slate-600">
              Approve a campaign plan and all required assets in Asset Studio to execute a
              simulated launch.
            </p>
            <Link
              to="/dashboard"
              className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Go to Campaign Dashboard
            </Link>
          </section>
        ) : (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3.5">Campaign Title</th>
                    <th className="px-6 py-3.5">Event Type</th>
                    <th className="px-6 py-3.5">Program</th>
                    <th className="px-6 py-3.5">Launch Date</th>
                    <th className="px-6 py-3.5">Launch Reference</th>
                    <th className="px-6 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {campaigns.map((campaign) => (
                    <tr key={campaign.id} className="transition hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <Link
                          to={`/campaigns/${campaign.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {campaign.title}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-slate-700">
                        {formatEventType(campaign.eventType)}
                      </td>
                      <td className="px-6 py-4 text-slate-700">{campaign.program}</td>
                      <td className="px-6 py-4 text-slate-700">
                        {formatDate(campaign.launchedAt)}
                      </td>
                      <td className="px-6 py-4 font-mono text-xs font-semibold text-indigo-700">
                        {campaign.launchReference}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={campaign.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}
