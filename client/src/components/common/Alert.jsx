import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { AlertDescription, AlertTitle, UiAlert } from '../ui/alert';

const ICONS = {
  error: AlertCircle,
  warning: TriangleAlert,
  info: Info,
  success: CheckCircle2,
};

export default function Alert({ variant = 'error', title, message, className = '' }) {
  if (!message) return null;

  const Icon = ICONS[variant] || AlertCircle;

  return (
    <UiAlert variant={variant} className={className}>
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {title && <AlertTitle>{title}</AlertTitle>}
          <AlertDescription className={title ? '' : 'mt-0'}>{message}</AlertDescription>
        </div>
      </div>
    </UiAlert>
  );
}
