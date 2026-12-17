const INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';

export default function RegistrationFormEditor({ draft, onChange, disabled }) {
  const fields = Array.isArray(draft.fields) ? draft.fields : [];
  const consentMissing = !draft.emailConsentRequired;

  const updateField = (index, patch) => {
    const nextFields = fields.map((field, idx) =>
      idx === index ? { ...field, ...patch } : field
    );
    const consentField = nextFields.find(
      (f) => f.name === 'emailConsent' || f.type === 'checkbox'
    );
    onChange({
      ...draft,
      fields: nextFields,
      emailConsentRequired: consentField ? Boolean(consentField.required) : draft.emailConsentRequired,
      emailConsentText: consentField?.label || draft.emailConsentText,
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="rf-title" className="text-xs font-semibold text-slate-600">
            Form Title <span className="text-rose-500">*</span>
          </label>
          <input
            id="rf-title"
            type="text"
            disabled={disabled}
            value={draft.formTitle || ''}
            onChange={(e) => onChange({ ...draft, formTitle: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="rf-submit" className="text-xs font-semibold text-slate-600">
            Submit Button Label <span className="text-rose-500">*</span>
          </label>
          <input
            id="rf-submit"
            type="text"
            disabled={disabled}
            value={draft.submitLabel || ''}
            onChange={(e) => onChange({ ...draft, submitLabel: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      {consentMissing && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          Mandatory email consent must remain required to pass backend approval validation.
        </p>
      )}

      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Form Fields &amp; Email Consent
        </p>
        {fields.map((field, index) => (
          <div
            key={`${field.name}-${index}`}
            className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex-1">
              <input
                type="text"
                aria-label={`${field.name} label`}
                disabled={disabled}
                value={field.label || ''}
                onChange={(e) => updateField(index, { label: e.target.value })}
                className="block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100"
              />
              <span className="mt-1 inline-block text-[11px] text-slate-500">
                {field.name} ({field.type})
              </span>
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(field.required)}
                onChange={(e) => updateField(index, { required: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Required</span>
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}
