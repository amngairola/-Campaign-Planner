import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import Alert from '../../../components/common/Alert';
import { DashboardSkeleton } from '../../../components/common/PageSkeleton';
import StatusBadge from '../../../components/common/StatusBadge';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { extractApiError } from '../../../lib/apiClient';
import AccessRestrictedCard from '../../auth/components/AccessRestrictedCard';
import { fetchPlannerDashboard } from '../../auth/services/authApi';
import { fetchCampaigns } from '../services/campaignApi';
import {
  formatCurrency,
  formatDate,
  formatEventType,
} from '../utils/campaignFormatters';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'PLANNING', label: 'Planning' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'LAUNCHED', label: 'Launched' },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError('');
      setAccessDenied(false);

      try {
        if (user?.role !== 'MARKETING_USER') {
          await fetchPlannerDashboard();
          if (active) {
            setAccessDenied(true);
          }
          return;
        }

        const list = await fetchCampaigns();
        if (active) {
          setCampaigns(list);
        }
      } catch (err) {
        if (!active) return;
        const { status, message } = extractApiError(err, 'Unable to load campaign dashboard.');
        if (status === 403) {
          setAccessDenied(true);
          setError(message);
        } else {
          setError(message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [user?.role]);

  const { totalBudget, totalGoal, statusCounts } = useMemo(() => {
    const counts = { ALL: campaigns.length, DRAFT: 0, PLANNING: 0, APPROVED: 0, LAUNCHED: 0 };
    let budgetSum = 0;
    let goalSum = 0;

    for (const item of campaigns) {
      budgetSum += Number(item.paidBudget) || 0;
      goalSum += Number(item.registrationGoal) || 0;
      if (item.status && counts[item.status] !== undefined) {
        counts[item.status] += 1;
      }
    }

    return { totalBudget: budgetSum, totalGoal: goalSum, statusCounts: counts };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return campaigns.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      if (!matchesStatus) return false;
      if (!needle) return true;
      return (
        item.title?.toLowerCase().includes(needle) ||
        item.program?.toLowerCase().includes(needle) ||
        item.audience?.toLowerCase().includes(needle)
      );
    });
  }, [campaigns, statusFilter, searchQuery]);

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
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                Connected University · EDMO 360
              </span>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                Welcome back, {user?.name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Signed in as <span className="font-medium text-slate-900">{user?.email}</span> ·
                Role:{' '}
                <span className="font-mono text-xs font-semibold text-indigo-700">
                  {user?.role}
                </span>
              </p>
            </div>

            {user?.role === 'MARKETING_USER' && (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/campaigns/launched"
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                >
                  Launched Campaigns
                </Link>
                <Link
                  to="/campaigns/new"
                  className="inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  + Create Campaign
                </Link>
              </div>
            )}
          </div>
        </section>

        {accessDenied && (
          <AccessRestrictedCard message={error} endpoint="/api/planner/dashboard" />
        )}

        {!accessDenied && error && <Alert variant="error" message={error} />}

        {!accessDenied && !error && (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Your Campaigns
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">{campaigns.length}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Paid Budget
                </p>
                <p className="mt-2 text-2xl font-semibold text-indigo-700">
                  {formatCurrency(totalBudget)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Combined Registration Goal
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {totalGoal.toLocaleString()}
                </p>
              </div>
            </section>

            {campaigns.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-indigo-200 bg-white p-10 text-center shadow-xs sm:p-14">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <svg
                    className="h-6 w-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900">
                  No campaigns created yet
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                  Create your first Connected University campaign brief to plan event outreach,
                  target audiences, registration goals, and paid media budgets.
                </p>
                <div className="mt-6">
                  <Link
                    to="/campaigns/new"
                    className="inline-flex items-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    Create Campaign
                  </Link>
                </div>
              </section>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {STATUS_FILTERS.map((filter) => {
                      const active = statusFilter === filter.key;
                      return (
                        <button
                          key={filter.key}
                          type="button"
                          onClick={() => setStatusFilter(filter.key)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            active
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {filter.label} ({statusCounts[filter.key] ?? 0})
                        </button>
                      );
                    })}
                  </div>

                  <div className="sm:w-64">
                    <label htmlFor="campaign-search" className="sr-only">
                      Filter campaigns
                    </label>
                    <input
                      id="campaign-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search title or program..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>
                </div>

                {filteredCampaigns.length === 0 ? (
                  <div className="px-6 py-10 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      No campaigns match your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setSearchQuery('');
                      }}
                      className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-6 py-3.5">Campaign Title</th>
                          <th className="px-6 py-3.5">Event Type</th>
                          <th className="px-6 py-3.5">Date</th>
                          <th className="px-6 py-3.5">Budget</th>
                          <th className="px-6 py-3.5">Status</th>
                          <th className="px-6 py-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredCampaigns.map((campaign) => (
                          <tr key={campaign.id} className="transition hover:bg-slate-50/70">
                            <td className="px-6 py-4">
                              <Link
                                to={`/campaigns/${campaign.id}`}
                                className="font-semibold text-slate-900 hover:text-indigo-600"
                              >
                                {campaign.title}
                              </Link>
                              <p className="mt-0.5 text-xs text-slate-500">{campaign.program}</p>
                            </td>
                            <td className="px-6 py-4 text-slate-700">
                              {formatEventType(campaign.eventType)}
                            </td>
                            <td className="px-6 py-4 text-slate-700">
                              {formatDate(campaign.eventDate)}
                            </td>
                            <td className="px-6 py-4 font-medium text-slate-900">
                              {formatCurrency(campaign.paidBudget)}
                            </td>
                            <td className="px-6 py-4">
                              <StatusBadge status={campaign.status} />
                            </td>
                            <td className="px-6 py-4 text-right">
                              <Link
                                to={`/campaigns/${campaign.id}`}
                                className="text-sm font-semibold text-indigo-600 hover:text-indigo-500"
                              >
                                Manage &rarr;
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
