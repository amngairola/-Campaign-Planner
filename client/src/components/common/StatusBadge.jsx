import { STATUS_BADGE_MAP } from '../../features/campaigns/utils/campaignFormatters';

export default function StatusBadge({ status }) {
  const meta = STATUS_BADGE_MAP[status] || {
    label: status || 'Unknown',
    classes: 'bg-slate-100 text-slate-700 ring-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
