import { cn } from '../../lib/cn';

export function Skeleton({ className, ...props }) {
  return (
    <div className={cn('animate-pulse rounded-lg bg-slate-200/80', className)} {...props} />
  );
}
