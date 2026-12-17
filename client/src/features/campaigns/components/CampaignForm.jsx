import { useMemo, useState } from 'react';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import { usePersistentForm } from '../../../hooks/usePersistentForm';
import { buildDraftKey } from '../../../lib/draftStorage';
import {
  EVENT_TYPE_OPTIONS,
  PROGRAM_SUGGESTIONS,
  toDateInputValue,
} from '../utils/campaignFormatters';

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none';

const ERROR_INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-rose-400 bg-rose-50/30 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:outline-none';

function buildInitialValues(initialValues = {}) {
  return {
    title: initialValues.title || '',
    eventType: initialValues.eventType || EVENT_TYPE_OPTIONS[0].value,
    program: initialValues.program || '',
    eventDate: toDateInputValue(initialValues.eventDate),
    eventTime: initialValues.eventTime || '',
    audience: initialValues.audience || '',
    registrationGoal:
      initialValues.registrationGoal !== undefined ? String(initialValues.registrationGoal) : '',
    paidBudget: initialValues.paidBudget !== undefined ? String(initialValues.paidBudget) : '',
  };
}

function validateFields(values) {
  const errors = {};
  const title = (values.title || '').trim();
  const program = (values.program || '').trim();
  const audience = (values.audience || '').trim();
  const registrationGoal = Number(values.registrationGoal);
  const paidBudget = Number(values.paidBudget);

  if (title.length < 3) {
    errors.title = 'Event title must be at least 3 characters long.';
  }
  if (program.length < 2) {
    errors.program = 'Enter or select a Connected University program.';
  }
  if (!values.eventDate) {
    errors.eventDate = 'Select an event date.';
  }
  if (!(values.eventTime || '').trim()) {
    errors.eventTime = 'Specify an event time (e.g. 6:00 PM EST).';
  }
  if (audience.length < 2) {
    errors.audience = 'Describe the target audience.';
  }
  if (!Number.isInteger(registrationGoal) || registrationGoal < 1) {
    errors.registrationGoal = 'Registration goal must be a whole number of at least 1.';
  }
  if (values.paidBudget === '' || !Number.isFinite(paidBudget) || paidBudget < 0) {
    errors.paidBudget = 'Paid budget must be 0 or greater.';
  }

  return errors;
}

export default function CampaignForm({
  campaignId = null,
  initialValues,
  onSubmit,
  onCancel,
  submitLabel = 'Create Campaign',
  submittingLabel = 'Saving...',
}) {
  const baseline = useMemo(() => buildInitialValues(initialValues), [initialValues]);
  const draftKey = campaignId
    ? buildDraftKey('campaign', campaignId, 'edit')
    : buildDraftKey('campaign-create');

  const {
    values: formData,
    setFieldValue,
    isDirty,
    hasRestoredDraft,
    draftSavedAt,
    clearDraft,
    discardDraft,
  } = usePersistentForm({
    draftKey,
    initialValues: baseline,
    serverUpdatedAt: initialValues?.updatedAt || null,
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFieldValue(name, value);
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleCancel = () => {
    discardDraft();
    setFieldErrors({});
    setFormError('');
    if (onCancel) {
      onCancel();
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setFormError('');
    const nextFieldErrors = validateFields(formData);
    setFieldErrors(nextFieldErrors);

    if (Object.keys(nextFieldErrors).length > 0) {
      setFormError('Please review the highlighted fields before saving.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: formData.title.trim(),
        eventType: formData.eventType,
        program: formData.program.trim(),
        eventDate: formData.eventDate,
        eventTime: formData.eventTime.trim(),
        audience: formData.audience.trim(),
        registrationGoal: Number(formData.registrationGoal),
        paidBudget: Number(formData.paidBudget),
      });
      clearDraft();
    } catch (err) {
      setFormError(err?.response?.data?.message || err?.message || 'Unable to save campaign.');
    } finally {
      setSubmitting(false);
    }
  };

  const getInputClass = (fieldName) => (fieldErrors[fieldName] ? ERROR_INPUT_CLASS : INPUT_CLASS);

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {(hasRestoredDraft || isDirty) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
          <span>
            {hasRestoredDraft
              ? 'Unsaved form draft restored from your browser.'
              : 'Draft changes are automatically saved locally.'}
            {draftSavedAt && ` Last saved ${new Date(draftSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`}
          </span>
          <button
            type="button"
            onClick={() => {
              discardDraft();
              setFieldErrors({});
              setFormError('');
            }}
            className="font-semibold text-indigo-700 underline hover:text-indigo-900"
          >
            Discard draft
          </button>
        </div>
      )}

      <Alert variant="error" message={formError} />

      <div className="space-y-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">1. Event Overview</h4>
          <p className="text-xs text-slate-500">Define the core admissions event and academic program.</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="eventType" className="block text-sm font-medium text-slate-700">
              Event type <span className="text-rose-500">*</span>
            </label>
            <select
              id="eventType"
              name="eventType"
              value={formData.eventType}
              onChange={handleChange}
              className={getInputClass('eventType')}
            >
              {EVENT_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="program" className="block text-sm font-medium text-slate-700">
              Program <span className="text-rose-500">*</span>
            </label>
            <input
              id="program"
              name="program"
              type="text"
              list="cu-program-suggestions"
              required
              value={formData.program}
              onChange={handleChange}
              placeholder="e.g. M.S. Data Analytics"
              className={getInputClass('program')}
            />
            <datalist id="cu-program-suggestions">
              {PROGRAM_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            {fieldErrors.program && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.program}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="title" className="block text-sm font-medium text-slate-700">
            Event title <span className="text-rose-500">*</span>
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            value={formData.title}
            onChange={handleChange}
            placeholder="e.g. Fall 2026 M.S. Data Analytics Virtual Info Session"
            className={getInputClass('title')}
          />
          {fieldErrors.title && <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p>}
        </div>
      </div>

      <div className="space-y-4 border-t border-slate-100 pt-5">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">2. Schedule &amp; Audience</h4>
          <p className="text-xs text-slate-500">Used across AI channel suggestions, landing pages, and ad copy.</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="eventDate" className="block text-sm font-medium text-slate-700">
              Event date <span className="text-rose-500">*</span>
            </label>
            <input
              id="eventDate"
              name="eventDate"
              type="date"
              required
              value={formData.eventDate}
              onChange={handleChange}
              className={getInputClass('eventDate')}
            />
            {fieldErrors.eventDate && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventDate}</p>
            )}
          </div>

          <div>
            <label htmlFor="eventTime" className="block text-sm font-medium text-slate-700">
              Event time <span className="text-rose-500">*</span>
            </label>
            <input
              id="eventTime"
              name="eventTime"
              type="text"
              required
              value={formData.eventTime}
              onChange={handleChange}
              placeholder="e.g. 6:00 PM EST"
              className={getInputClass('eventTime')}
            />
            {fieldErrors.eventTime && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventTime}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="audience" className="block text-sm font-medium text-slate-700">
            Target audience <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="audience"
            name="audience"
            rows={3}
            required
            value={formData.audience}
            onChange={handleChange}
            placeholder="e.g. Working STEM professionals exploring graduate analytics certificates"
            className={getInputClass('audience')}
          />
          {fieldErrors.audience && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.audience}</p>
          )}
        </div>
      </div>

      <div className="space-y-4 border-t border-slate-100 pt-5">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">3. Targets &amp; Paid Media Budget</h4>
          <p className="text-xs text-slate-500">All paid media allocations are capped deterministically by this budget.</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="registrationGoal" className="block text-sm font-medium text-slate-700">
              Registration goal <span className="text-rose-500">*</span>
            </label>
            <input
              id="registrationGoal"
              name="registrationGoal"
              type="number"
              min="1"
              step="1"
              required
              value={formData.registrationGoal}
              onChange={handleChange}
              placeholder="150"
              className={getInputClass('registrationGoal')}
            />
            {fieldErrors.registrationGoal && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.registrationGoal}</p>
            )}
          </div>

          <div>
            <label htmlFor="paidBudget" className="block text-sm font-medium text-slate-700">
              Paid budget (INR) <span className="text-rose-500">*</span>
            </label>
            <input
              id="paidBudget"
              name="paidBudget"
              type="number"
              min="0"
              step="1"
              required
              value={formData.paidBudget}
              onChange={handleChange}
              placeholder="170000"
              className={getInputClass('paidBudget')}
            />
            <p className="mt-1 text-xs text-slate-500">
              Enter total budget in INR (e.g. 170000 displays as ₹1,70,000).
            </p>
            {fieldErrors.paidBudget && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.paidBudget}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
        {onCancel && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? <Spinner label={submittingLabel} size="sm" /> : submitLabel}
        </button>
      </div>
    </form>
  );
}
