import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Rocket, Search } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useWorkflowProgress } from '../../../app/providers/WorkflowProgressProvider';
import Alert from '../../../components/common/Alert';
import { DashboardSkeleton } from '../../../components/common/PageSkeleton';
import StatusBadge from '../../../components/common/StatusBadge';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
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
  const { resetWorkflowSnapshot } = useWorkflowProgress();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    resetWorkflowSnapshot();
  }, [resetWorkflowSnapshot]);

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
        <Card>
          <CardContent className="p-6 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Badge variant="default">Connected University · EDMO 360</Badge>
                <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
                  Welcome back, {user?.name}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Signed in as <span className="font-medium text-slate-900">{user?.email}</span>
                </p>
              </div>

              {user?.role === 'MARKETING_USER' && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    to="/campaigns/launched"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50"
                  >
                    <Rocket className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    Launched Campaigns
                  </Link>
                  <Link
                    to="/campaigns/new"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-2xs transition hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create Campaign
                  </Link>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {accessDenied && (
          <AccessRestrictedCard message={error} endpoint="/api/planner/dashboard" />
        )}

        {!accessDenied && error && <Alert variant="error" message={error} />}

        {!accessDenied && !error && (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Your Campaigns
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-900">
                    {campaigns.length}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Total Paid Budget
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold text-indigo-700">
                    {formatCurrency(totalBudget)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Combined Registration Goal
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-900">
                    {totalGoal.toLocaleString()}
                  </p>
                </CardContent>
              </Card>
            </section>

            {campaigns.length === 0 ? (
              <Card className="border-dashed border-indigo-200">
                <CardContent className="p-10 text-center sm:p-14">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 text-lg font-semibold text-slate-900">
                    No campaigns created yet
                  </h2>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                    Create your first Connected University campaign brief to plan event outreach,
                    target audiences, registration goals, and paid media budgets.
                  </p>
                  <div className="mt-5">
                    <Link
                      to="/campaigns/new"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-2xs transition hover:bg-indigo-700"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Create Campaign
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {STATUS_FILTERS.map((filter) => {
                      const active = statusFilter === filter.key;
                      return (
                        <Button
                          key={filter.key}
                          variant={active ? 'default' : 'secondary'}
                          size="sm"
                          onClick={() => setStatusFilter(filter.key)}
                          className="h-7 px-2.5 text-xs"
                        >
                          {filter.label} ({statusCounts[filter.key] ?? 0})
                        </Button>
                      );
                    })}
                  </div>

                  <div className="relative sm:w-64">
                    <label htmlFor="campaign-search" className="sr-only">
                      Filter campaigns
                    </label>
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="campaign-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search title or program..."
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>
                </div>

                {filteredCampaigns.length === 0 ? (
                  <div className="px-6 py-10 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      No campaigns match your current filter.
                    </p>
                    <Button
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setSearchQuery('');
                      }}
                      className="mt-1"
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-6 py-3">Campaign Title</th>
                          <th className="px-6 py-3">Event Type</th>
                          <th className="px-6 py-3">Date</th>
                          <th className="px-6 py-3">Budget</th>
                          <th className="px-6 py-3">Status</th>
                          <th className="px-6 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredCampaigns.map((campaign) => (
                          <tr key={campaign.id} className="transition hover:bg-slate-50/70">
                            <td className="px-6 py-3.5">
                              <Link
                                to={`/campaigns/${campaign.id}`}
                                className="font-semibold text-slate-900 hover:text-indigo-600"
                              >
                                {campaign.title}
                              </Link>
                              <p className="mt-0.5 text-xs text-slate-500">{campaign.program}</p>
                            </td>
                            <td className="px-6 py-3.5 text-slate-700">
                              {formatEventType(campaign.eventType)}
                            </td>
                            <td className="px-6 py-3.5 text-slate-700">
                              {formatDate(campaign.eventDate)}
                            </td>
                            <td className="px-6 py-3.5 font-medium text-slate-900">
                              {formatCurrency(campaign.paidBudget)}
                            </td>
                            <td className="px-6 py-3.5">
                              <StatusBadge status={campaign.status} />
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              <Link
                                to={`/campaigns/${campaign.id}`}
                                className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
                              >
                                Open &rarr;
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
