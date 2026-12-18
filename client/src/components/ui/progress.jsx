import * as ProgressPrimitive from '@radix-ui/react-progress';
import { cn } from '../../lib/cn';

export function Progress({ className, indicatorClassName, value = 0, ...props }) {
  const safeValue = Math.min(100, Math.max(0, Number(value) || 0));

  return (
    <ProgressPrimitive.Root
      value={safeValue}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-slate-100', className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn('h-full w-full flex-1 bg-indigo-600 transition-all', indicatorClassName)}
        style={{ transform: `translateX(-${100 - safeValue}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}
