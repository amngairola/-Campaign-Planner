export const EVENT_TYPE_OPTIONS = [
  { value: 'OPEN_HOUSE', label: 'Open House' },
  { value: 'WEBINAR', label: 'Live Webinar' },
  { value: 'CAMPUS_TOUR', label: 'Campus Tour' },
  { value: 'INFO_SESSION', label: 'Information Session' },
  { value: 'ADMISSIONS_FAIR', label: 'Admissions Fair' },
  { value: 'WORKSHOP', label: 'Program Workshop' },
];

export const PROGRAM_SUGGESTIONS = [
  'B.S. Computer Science',
  'M.S. Data Analytics',
  'Master of Business Administration (MBA)',
  'B.A. Digital Media & Communications',
  'B.S. Nursing',
  'Undergraduate Admissions (All Programs)',
  'Graduate Studies (All Programs)',
];

export const STATUS_BADGE_MAP = {
  DRAFT: {
    label: 'Draft',
    classes: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
  PLANNING: {
    label: 'Planning',
    classes: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  APPROVED: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  LAUNCHED: {
    label: 'Launched',
    classes: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  },
};

export const RECOMMENDATION_CHANNEL_META = {
  META: {
    label: 'Meta Ads (Facebook & Instagram)',
    badgeClasses: 'bg-blue-50 text-blue-700 ring-blue-200',
    zeroBudget: false,
  },
  LINKEDIN: {
    label: 'LinkedIn Ads',
    badgeClasses: 'bg-sky-50 text-sky-700 ring-sky-200',
    zeroBudget: false,
  },
  GOOGLE_SEARCH: {
    label: 'Google Search Ads',
    badgeClasses: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    zeroBudget: false,
  },
  RETARGETING: {
    label: 'Cross-Channel Retargeting',
    badgeClasses: 'bg-violet-50 text-violet-700 ring-violet-200',
    zeroBudget: false,
  },
  ORGANIC: {
    label: 'Organic Social & Campus Channels',
    badgeClasses: 'bg-teal-50 text-teal-700 ring-teal-200',
    zeroBudget: true,
  },
  EMAIL: {
    label: 'Email CRM Nurture',
    badgeClasses: 'bg-amber-50 text-amber-800 ring-amber-200',
    zeroBudget: true,
  },
};

export function formatEventType(value) {
  const match = EVENT_TYPE_OPTIONS.find((item) => item.value === value);
  return match ? match.label : value;
}

export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

export function formatDate(dateValue) {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function toDateInputValue(dateValue) {
  if (!dateValue) return '';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

export function formatRecommendationChannel(channel) {
  return RECOMMENDATION_CHANNEL_META[channel]?.label || channel;
}
