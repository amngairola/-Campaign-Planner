import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '../../lib/cn';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({ className, sideOffset = 6, side = 'left', ...props }) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        side={side}
        sideOffset={sideOffset}
        className={cn(
          'z-50 max-w-64 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-50 shadow-md',
          className
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}
