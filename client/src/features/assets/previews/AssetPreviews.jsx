import { formatRecommendationChannel } from '../../campaigns/utils/campaignFormatters';

export function AdCopyPreview({ content }) {
  if (!content) return null;
  const isGoogle = content.channel === 'GOOGLE_SEARCH';

  if (isGoogle) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Google Search Preview
        </p>
        <div className="mt-3 space-y-1">
          <p className="text-xs text-slate-500">Sponsored · connected.edu/admissions</p>
          <h5 className="text-lg font-medium text-blue-700">{content.headline || 'Headline'}</h5>
          <p className="text-sm text-slate-700">{content.description || 'Description'}</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>Audience: {content.targetAudience}</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
            CTA: {content.cta}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-indigo-600">
          Connected University · {formatRecommendationChannel(content.channel)}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          Sponsored
        </span>
      </div>

      <p className="mt-3 text-sm leading-6 text-slate-800">{content.primaryText}</p>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h5 className="text-base font-semibold text-slate-900">{content.headline}</h5>
        <p className="mt-1 text-xs text-slate-600">{content.description}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">Target: {content.targetAudience}</span>
          <span className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
            {content.cta}
          </span>
        </div>
      </div>
    </div>
  );
}

export function LandingPagePreview({ content }) {
  if (!content) return null;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      <div className="border-b border-slate-200 bg-slate-100 px-4 py-2 text-xs text-slate-500">
        {content.pageTitle}
      </div>

      <div className="bg-slate-900 px-6 py-8 text-white">
        <span className="inline-flex rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-200 ring-1 ring-indigo-400/30">
          Connected University · {content.eventDateTime}
        </span>
        <h4 className="mt-3 text-xl font-semibold tracking-tight">{content.heroHeadline}</h4>
        <p className="mt-2 text-sm leading-6 text-slate-300">{content.description}</p>
        <span className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
          {content.cta}
        </span>
      </div>

      <div className="space-y-5 p-6">
        <div>
          <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Program Overview
          </h5>
          <p className="mt-1.5 text-sm text-slate-700">{content.programDetails}</p>
        </div>

        <div>
          <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Why Attend
          </h5>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
            {(content.benefits || []).map((benefit, idx) => (
              <li key={`${benefit}-${idx}`} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
          <h5 className="text-sm font-semibold text-slate-900">
            {content.registrationSection?.heading}
          </h5>
          <p className="mt-1 text-xs text-slate-600">{content.registrationSection?.subheading}</p>
          <span className="mt-3 inline-flex rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white">
            {content.registrationSection?.buttonLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

export function RegistrationFormPreview({ content }) {
  if (!content) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <h4 className="text-base font-semibold text-slate-900">{content.formTitle}</h4>
      <div className="mt-4 space-y-3.5">
        {(content.fields || []).map((field, index) => {
          if (field.type === 'checkbox') {
            return (
              <label
                key={`${field.name}-${index}`}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
              >
                <input type="checkbox" readOnly checked={false} className="mt-0.5 h-4 w-4" />
                <span>
                  {field.label || content.emailConsentText}{' '}
                  {field.required && <span className="font-semibold text-rose-600">*</span>}
                </span>
              </label>
            );
          }

          if (field.type === 'select') {
            return (
              <div key={`${field.name}-${index}`}>
                <span className="block text-xs font-medium text-slate-700">
                  {field.label}{' '}
                  {field.required && <span className="text-rose-600">*</span>}
                </span>
                <select
                  disabled
                  className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                >
                  {(field.options || ['Select an option']).map((opt) => (
                    <option key={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            );
          }

          return (
            <div key={`${field.name}-${index}`}>
              <span className="block text-xs font-medium text-slate-700">
                {field.label}{' '}
                {field.required && <span className="text-rose-600">*</span>}
              </span>
              <input
                type={field.type || 'text'}
                readOnly
                placeholder={field.placeholder || ''}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
              />
            </div>
          );
        })}

        <div className="pt-2">
          <span className="inline-flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white">
            {content.submitLabel || 'Submit Registration'}
          </span>
        </div>
      </div>
    </div>
  );
}
