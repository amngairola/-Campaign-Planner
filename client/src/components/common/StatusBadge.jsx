import { STATUS_BADGE_MAP } from '../../features/campaigns/utils/campaignFormatters';
import { Badge } from '../ui/badge';

const STATUS_VARIANTS = {
  DRAFT: 'secondary',
  PLANNING: 'warning',
  APPROVED: 'success',
  LAUNCHED: 'default',
};

export default function StatusBadge({ status }) {
  const meta = STATUS_BADGE_MAP[status] || {
    label: status || 'Unknown',
  };

  return <Badge variant={STATUS_VARIANTS[status] || 'secondary'}>{meta.label}</Badge>;
}
