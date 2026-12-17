const INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';

export default function LandingPageEditor({ draft, onChange, disabled }) {
  const benefitsText = Array.isArray(draft.benefits) ? draft.benefits.join('\n') : '';

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="lp-title" className="text-xs font-semibold text-slate-600">
          Page Title <span className="text-rose-500">*</span>
        </label>
        <input
          id="lp-title"
          type="text"
          disabled={disabled}
          value={draft.pageTitle || ''}
          onChange={(e) => onChange({ ...draft, pageTitle: e.target.value })}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label htmlFor="lp-hero" className="text-xs font-semibold text-slate-600">
          Hero Headline <span className="text-rose-500">*</span>
        </label>
        <input
          id="lp-hero"
          type="text"
          disabled={disabled}
          value={draft.heroHeadline || ''}
          onChange={(e) => onChange({ ...draft, heroHeadline: e.target.value })}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label htmlFor="lp-description" className="text-xs font-semibold text-slate-600">
          Description <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="lp-description"
          rows={3}
          disabled={disabled}
          value={draft.description || ''}
          onChange={(e) => onChange({ ...draft, description: e.target.value })}
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="lp-datetime" className="text-xs font-semibold text-slate-600">
            Event Date &amp; Time <span className="text-rose-500">*</span>
          </label>
          <input
            id="lp-datetime"
            type="text"
            disabled={disabled}
            value={draft.eventDateTime || ''}
            onChange={(e) => onChange({ ...draft, eventDateTime: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="lp-cta" className="text-xs font-semibold text-slate-600">
            CTA Label <span className="text-rose-500">*</span>
          </label>
          <input
            id="lp-cta"
            type="text"
            disabled={disabled}
            value={draft.cta || ''}
            onChange={(e) => onChange({ ...draft, cta: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="lp-program" className="text-xs font-semibold text-slate-600">
          Program Details <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="lp-program"
          rows={2}
          disabled={disabled}
          value={draft.programDetails || ''}
          onChange={(e) => onChange({ ...draft, programDetails: e.target.value })}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label htmlFor="lp-benefits" className="text-xs font-semibold text-slate-600">
          Benefits (one per line) <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="lp-benefits"
          rows={3}
          disabled={disabled}
          value={benefitsText}
          onChange={(e) =>
            onChange({
              ...draft,
              benefits: e.target.value
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
            })
          }
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="lp-reg-heading" className="text-xs font-semibold text-slate-600">
            Registration Section Heading <span className="text-rose-500">*</span>
          </label>
          <input
            id="lp-reg-heading"
            type="text"
            disabled={disabled}
            value={draft.registrationSection?.heading || ''}
            onChange={(e) =>
              onChange({
                ...draft,
                registrationSection: {
                  ...(draft.registrationSection || {}),
                  heading: e.target.value,
                },
              })
            }
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="lp-reg-sub" className="text-xs font-semibold text-slate-600">
            Subheading <span className="text-rose-500">*</span>
          </label>
          <input
            id="lp-reg-sub"
            type="text"
            disabled={disabled}
            value={draft.registrationSection?.subheading || ''}
            onChange={(e) =>
              onChange({
                ...draft,
                registrationSection: {
                  ...(draft.registrationSection || {}),
                  subheading: e.target.value,
                },
              })
            }
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="lp-reg-btn" className="text-xs font-semibold text-slate-600">
            Button Label <span className="text-rose-500">*</span>
          </label>
          <input
            id="lp-reg-btn"
            type="text"
            disabled={disabled}
            value={draft.registrationSection?.buttonLabel || ''}
            onChange={(e) =>
              onChange({
                ...draft,
                registrationSection: {
                  ...(draft.registrationSection || {}),
                  buttonLabel: e.target.value,
                },
              })
            }
            className={INPUT_CLASS}
          />
        </div>
      </div>
    </div>
  );
}
