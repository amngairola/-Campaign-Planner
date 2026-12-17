const INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';

const OVER_LIMIT_CLASS =
  'mt-1 block w-full rounded-xl border border-rose-400 bg-rose-50/30 px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';

export default function AdCopyEditor({ draft, onChange, disabled }) {
  const isGoogle = draft.channel === 'GOOGLE_SEARCH';
  const headlineLen = (draft.headline || '').trim().length;
  const descLen = (draft.description || '').trim().length;
  const headlineTooLong = isGoogle && headlineLen > 30;
  const descTooLong = isGoogle && descLen > 90;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="ad-headline" className="text-xs font-semibold text-slate-600">
            Headline <span className="text-rose-500">*</span>
          </label>
          {isGoogle && (
            <span
              className={`text-xs font-semibold ${
                headlineTooLong ? 'text-rose-600' : 'text-slate-500'
              }`}
            >
              {headlineLen}/30 chars
            </span>
          )}
        </div>
        <input
          id="ad-headline"
          type="text"
          disabled={disabled}
          value={draft.headline || ''}
          onChange={(e) => onChange({ ...draft, headline: e.target.value })}
          className={headlineTooLong ? OVER_LIMIT_CLASS : INPUT_CLASS}
        />
        {headlineTooLong && (
          <p className="mt-1 text-xs text-rose-600">
            Google Search headline must be 30 characters or fewer to pass approval.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="ad-primary-text" className="text-xs font-semibold text-slate-600">
          Primary Text <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="ad-primary-text"
          rows={3}
          disabled={disabled}
          value={draft.primaryText || ''}
          onChange={(e) => onChange({ ...draft, primaryText: e.target.value })}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="ad-description" className="text-xs font-semibold text-slate-600">
            Description <span className="text-rose-500">*</span>
          </label>
          {isGoogle && (
            <span
              className={`text-xs font-semibold ${
                descTooLong ? 'text-rose-600' : 'text-slate-500'
              }`}
            >
              {descLen}/90 chars
            </span>
          )}
        </div>
        <textarea
          id="ad-description"
          rows={2}
          disabled={disabled}
          value={draft.description || ''}
          onChange={(e) => onChange({ ...draft, description: e.target.value })}
          className={descTooLong ? OVER_LIMIT_CLASS : INPUT_CLASS}
        />
        {descTooLong && (
          <p className="mt-1 text-xs text-rose-600">
            Google Search description must be 90 characters or fewer to pass approval.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ad-cta" className="text-xs font-semibold text-slate-600">
            Call to Action (CTA) <span className="text-rose-500">*</span>
          </label>
          <input
            id="ad-cta"
            type="text"
            disabled={disabled}
            value={draft.cta || ''}
            onChange={(e) => onChange({ ...draft, cta: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="ad-audience" className="text-xs font-semibold text-slate-600">
            Target Audience <span className="text-rose-500">*</span>
          </label>
          <input
            id="ad-audience"
            type="text"
            disabled={disabled}
            value={draft.targetAudience || ''}
            onChange={(e) => onChange({ ...draft, targetAudience: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>
      </div>
    </div>
  );
}
