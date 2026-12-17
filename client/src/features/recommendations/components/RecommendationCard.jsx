import {
  formatCurrency,
  formatRecommendationChannel,
  RECOMMENDATION_CHANNEL_META,
} from '../../campaigns/utils/campaignFormatters';

export default function RecommendationCard({
  recommendation,
  draftBudget,
  draftSelected,
  onDraftBudgetChange,
  onToggleSelect,
  onSaveBudget,
  onDiscardCardDraft,
  busyId,
  locked,
}) {
  const meta = RECOMMENDATION_CHANNEL_META[recommendation.channel] || {
    label: recommendation.channel,
    badgeClasses: 'bg-slate-100 text-slate-700 ring-slate-200',
    zeroBudget: false,
  };

  const effectiveSelected =
    typeof draftSelected === 'boolean' ? draftSelected : recommendation.selected;
  const effectiveBudgetInput =
    meta.zeroBudget
      ? '0'
      : draftBudget !== undefined
        ? String(draftBudget)
        : String(recommendation.budget);

  const parsedDraft = Number(effectiveBudgetInput);
  const liveBudget =
    effectiveBudgetInput !== '' && Number.isFinite(parsedDraft) && parsedDraft >= 0
      ? Math.round(parsedDraft)
      : recommendation.budget;

  const liveEstimatedRegistrations =
    meta.zeroBudget || liveBudget <= 0 || recommendation.costPerRegistration <= 0
      ? 0
      : Math.floor(liveBudget / recommendation.costPerRegistration);

  const hasUnsavedBudget = !meta.zeroBudget && liveBudget !== recommendation.budget;
  const hasUnsavedSelection =
    typeof draftSelected === 'boolean' && draftSelected !== recommendation.selected;
  const isBusy = busyId === recommendation.id || locked;

  const handleBudgetSubmit = (event) => {
    event.preventDefault();
    if (!hasUnsavedBudget || isBusy) return;
    onSaveBudget(recommendation.id, liveBudget);
  };

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
        effectiveSelected
          ? 'border-indigo-300 bg-indigo-50/30 ring-1 ring-indigo-200'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badgeClasses}`}
              >
                {recommendation.channel}
              </span>
              {(hasUnsavedBudget || hasUnsavedSelection) && !locked && (
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Unsaved edit
                </span>
              )}
            </div>
            <h4 className="text-base font-semibold text-slate-900">
              {formatRecommendationChannel(recommendation.channel)}
            </h4>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50">
            <input
              type="checkbox"
              checked={effectiveSelected}
              disabled={isBusy}
              onChange={(e) => onToggleSelect(recommendation.id, e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
            />
            <span>{effectiveSelected ? 'Selected' : 'Select'}</span>
          </label>
        </div>

        <div className="mt-4 space-y-3 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Target Audience
            </p>
            <p className="mt-0.5 text-slate-800">{recommendation.audience}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Reason for Recommendation
            </p>
            <p className="mt-0.5 text-slate-600">{recommendation.reason}</p>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <form onSubmit={handleBudgetSubmit} className="space-y-3">
          <div className="flex items-end justify-between gap-2">
            <div className="flex-1">
              <label
                htmlFor={`budget-${recommendation.id}`}
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                Budget (USD)
              </label>
              <input
                id={`budget-${recommendation.id}`}
                type="number"
                min="0"
                step="1"
                disabled={meta.zeroBudget || isBusy}
                value={effectiveBudgetInput}
                onChange={(e) => onDraftBudgetChange(recommendation.id, e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            {hasUnsavedBudget && !locked && (
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {busyId === recommendation.id ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onDiscardCardDraft(recommendation.id)}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {meta.zeroBudget && (
            <p className="text-xs text-slate-500">
              Organic and email channels maintain a $0 paid media budget.
            </p>
          )}
        </form>

        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
          <div>
            <dt className="text-slate-500">Cost / Registration</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              {formatCurrency(recommendation.costPerRegistration)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Est. Registrations</dt>
            <dd className="mt-0.5 text-sm font-semibold text-indigo-700">
              {liveEstimatedRegistrations.toLocaleString()}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
