import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useToast } from '../../../app/providers/ToastProvider';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import { usePersistentForm } from '../../../hooks/usePersistentForm';
import { extractApiError } from '../../../lib/apiClient';
import { buildDraftKey } from '../../../lib/draftStorage';
import { formatDate } from '../../campaigns/utils/campaignFormatters';
import { createCampaignMemory, fetchCampaignMemories } from '../services/memoryApi';

const MEMORY_TYPE_OPTIONS = [
  { value: 'CAMPAIGN_CONTEXT', label: 'Campaign Context' },
  { value: 'USER_PREFERENCE', label: 'User Preference' },
  { value: 'PAST_DECISION', label: 'Past Decision' },
  { value: 'PERFORMANCE_INSIGHT', label: 'Performance Insight' },
];

const INITIAL_MEMORY_FORM = {
  memoryType: 'CAMPAIGN_CONTEXT',
  content: '',
};

function MemoryListGroup({ title, items, emptyText }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">{title}</h4>
        <span className="text-xs font-medium text-slate-500">{items.length}</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">{emptyText}</p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
            >
              <p>{item.content}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {item.memoryType} · {formatDate(item.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CampaignMemorySection({ campaignId }) {
  const toast = useToast();
  const [grouped, setGrouped] = useState({
    campaignContext: [],
    userPreferences: [],
    pastDecisions: [],
    performanceInsights: [],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const draftKey = useMemo(
    () => buildDraftKey('campaign', campaignId, 'memory'),
    [campaignId]
  );

  const {
    values: memoryForm,
    setFieldValue,
    hasRestoredDraft,
    isDirty,
    clearDraft,
    discardDraft,
  } = usePersistentForm({
    draftKey,
    initialValues: INITIAL_MEMORY_FORM,
  });

  const loadMemories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCampaignMemories(campaignId);
      setGrouped(
        res.grouped || {
          campaignContext: [],
          userPreferences: [],
          pastDecisions: [],
          performanceInsights: [],
        }
      );
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to load memories.');
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    loadMemories();
  }, [loadMemories]);

  const handleSaveMemory = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError('');

    const trimmed = (memoryForm.content || '').trim();
    if (trimmed.length < 3) {
      setError('Memory content must be at least 3 characters long.');
      return;
    }

    setSaving(true);
    try {
      await createCampaignMemory(campaignId, {
        memoryType: memoryForm.memoryType,
        content: trimmed,
        scope: memoryForm.memoryType === 'USER_PREFERENCE' ? 'user' : 'campaign',
      });
      clearDraft();
      setFieldValue('content', '');
      await loadMemories();
      toast.success('Campaign memory saved.');
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to save memory.');
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card id="section-memory" className="scroll-mt-24">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Campaign Memory &amp; Insights</CardTitle>
          <CardDescription className="mt-1">
            Save marketing preferences, campaign notes, and past decisions that inform future
            planning runs.
          </CardDescription>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadMemories}
          disabled={loading}
          className="self-start sm:self-center"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh Memories
        </Button>
      </CardHeader>

      <CardContent>
      <form onSubmit={handleSaveMemory} className="space-y-3">
        {(hasRestoredDraft || (isDirty && memoryForm.content.trim().length > 0)) && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-900">
            <span>
              {hasRestoredDraft
                ? 'Unsaved memory note restored from your draft.'
                : 'Memory draft saved locally.'}
            </span>
            <button
              type="button"
              onClick={discardDraft}
              className="font-semibold text-indigo-700 underline hover:text-indigo-900"
            >
              Clear draft
            </button>
          </div>
        )}

        <Alert variant="error" message={error} />

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label
              htmlFor="memory-type"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Memory Type
            </label>
            <select
              id="memory-type"
              value={memoryForm.memoryType}
              onChange={(e) => setFieldValue('memoryType', e.target.value)}
              disabled={saving}
              className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            >
              {MEMORY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-8">
            <label
              htmlFor="memory-content"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Memory Note
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="memory-content"
                type="text"
                value={memoryForm.content}
                onChange={(e) => setFieldValue('content', e.target.value)}
                disabled={saving}
                placeholder="e.g. LinkedIn retargeting outperformed Meta for graduate programs."
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Add Memory'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {loading ? (
        <div className="py-8">
          <Spinner size="sm" label="Retrieving long-term memories..." />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <MemoryListGroup
            title="Campaign Context"
            items={grouped.campaignContext || []}
            emptyText="No campaign context memories saved yet."
          />
          <MemoryListGroup
            title="User Preferences"
            items={grouped.userPreferences || []}
            emptyText="No user preference memories saved yet."
          />
          <MemoryListGroup
            title="Past Decisions"
            items={grouped.pastDecisions || []}
            emptyText="Plan approvals and rejections are recorded here automatically."
          />
          <MemoryListGroup
            title="Performance Insights"
            items={grouped.performanceInsights || []}
            emptyText="No performance insights logged yet."
          />
        </div>
      )}
      </CardContent>
    </Card>
  );
}
