import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const alertVariants = cva('rounded-xl border px-4 py-3 text-sm', {
  variants: {
    variant: {
      error: 'border-rose-200 bg-rose-50 text-rose-800',
      warning: 'border-amber-200 bg-amber-50 text-amber-900',
      info: 'border-indigo-200 bg-indigo-50 text-indigo-900',
      success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    },
  },
  defaultVariants: {
    variant: 'info',
  },
});

export function UiAlert({ className, variant, ...props }) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertTitle({ className, ...props }) {
  return <p className={cn('font-semibold', className)} {...props} />;
}

export function AlertDescription({ className, ...props }) {
  return <p className={cn('mt-0.5 text-sm', className)} {...props} />;
}
