import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  Circle,
  Clock,
  CornerDownRight,
  GitBranch,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useWorkflowProgress } from '../../../app/providers/WorkflowProgressProvider';
import { cn } from '../../../lib/cn';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Progress } from '../../../components/ui/progress';
import { Separator } from '../../../components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../../../components/ui/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../../../components/ui/tooltip';
import { deriveCampaignWorkflowProgress } from '../utils/workflowProgress';

const STATE_STYLES = {
  completed: {
    container: 'border-emerald-200/90 bg-emerald-50/40 hover:bg-emerald-50/80',
    iconWrap: 'bg-emerald-600 text-white',
    line: 'bg-emerald-300',
    badgeVariant: 'success',
    title: 'text-slate-900',
  },
  active: {
    container: 'border-indigo-300 bg-indigo-50/60 ring-1 ring-indigo-200/80 hover:bg-indigo-50',
    iconWrap: 'bg-indigo-600 text-white',
    line: 'bg-indigo-300',
    badgeVariant: 'default',
    title: 'text-indigo-950',
  },
  awaiting_approval: {
    container: 'border-amber-300 bg-amber-50/70 ring-1 ring-amber-200 hover:bg-amber-50',
    iconWrap: 'bg-amber-500 text-white',
    line: 'bg-amber-300',
    badgeVariant: 'warning',
    title: 'text-amber-950',
  },
  rejected: {
    container: 'border-rose-300 bg-rose-50/70 ring-1 ring-rose-200 hover:bg-rose-50',
    iconWrap: 'bg-rose-600 text-white',
    line: 'bg-rose-300',
    badgeVariant: 'destructive',
    title: 'text-rose-950',
  },
  pending: {
    container: 'border-slate-200/80 bg-white/70 hover:bg-slate-50',
    iconWrap: 'bg-slate-100 text-slate-400 border border-slate-200',
    line: 'bg-slate-200',
    badgeVariant: 'secondary',
    title: 'text-slate-500',
  },
};

function NodeIcon({ state, isApproval, id }) {
  if (state === 'completed') {
    return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (state === 'rejected') {
    return <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (state === 'awaiting_approval') {
    return <Clock className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (isApproval) {
    return <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (state === 'active') {
    if (id === 'ai_recommendations' || id === 'generate_assets') {
      return <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />;
    }
    return <Play className="h-3 w-3 fill-current" aria-hidden="true" />;
  }
  return <Circle className="h-2.5 w-2.5" aria-hidden="true" />;
}

function WorkflowTreeContent({ progress, onNavigate }) {
  return (
    <div className="space-y-3.5">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
              Campaign Workflow
            </p>
            <h2 className="text-sm font-semibold text-slate-900">
              {progress.hasCampaign ? 'Live Progress Map' : 'Planning Journey'}
            </h2>
          </div>
          <Badge variant={progress.isLaunched ? 'success' : 'default'} className="shrink-0">
            {progress.completedMilestones}/{progress.totalMilestones} steps
          </Badge>
        </div>

        <Progress value={progress.percentComplete} aria-label="Campaign workflow completion" />

        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span className="truncate">
            Current:{' '}
            <strong className="font-semibold text-slate-900">{progress.currentPhaseLabel}</strong>
          </span>
          <span className="shrink-0 font-medium text-slate-500">{progress.percentComplete}%</span>
        </div>
      </div>

      <Separator />

      <ol className="space-y-0" aria-label="Campaign workflow steps">
        {progress.nodes.map((node, index) => {
          const isLast = index === progress.nodes.length - 1;
          const style = STATE_STYLES[node.state] || STATE_STYLES.pending;
          const clickable = Boolean(node.sectionId || node.route);

          return (
            <li key={node.id} className="relative">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => onNavigate(node)}
                    className={cn(
                      'group relative flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                      style.container,
                      node.isApproval && 'border-dashed',
                      clickable ? 'cursor-pointer' : 'cursor-default'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                        style.iconWrap
                      )}
                    >
                      <NodeIcon state={node.state} isApproval={node.isApproval} id={node.id} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className={cn('text-xs font-semibold leading-tight', style.title)}>
                          {node.label}
                        </span>
                        {node.badgeText && (
                          <Badge
                            variant={style.badgeVariant}
                            className="px-1.5 py-0 text-[10px] leading-4"
                          >
                            {node.badgeText}
                          </Badge>
                        )}
                      </div>

                      {node.isApproval && (
                        <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                          Human Approval {node.approvalStage}
                        </p>
                      )}

                      {node.progressText && node.state !== 'pending' && (
                        <div className="mt-1.5 space-y-1">
                          <Progress
                            value={node.progressValue}
                            className="h-1.5"
                            indicatorClassName={
                              node.state === 'completed' ? 'bg-emerald-600' : 'bg-amber-500'
                            }
                          />
                        </div>
                      )}

                      {node.firstBlocker && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] leading-snug text-amber-800">
                          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{node.firstBlocker}</span>
                        </p>
                      )}
                    </div>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  <p className="font-semibold text-white">{node.label}</p>
                  <p className="mt-1 text-slate-200">{node.description}</p>
                </TooltipContent>
              </Tooltip>

              {node.branch && (
                <div className="my-1 ml-3 flex items-start gap-2 pl-2">
                  <CornerDownRight
                    className={cn(
                      'mt-1.5 h-3.5 w-3.5 shrink-0',
                      node.branch.active ? 'text-rose-600' : 'text-slate-300'
                    )}
                    aria-hidden="true"
                  />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        disabled={!node.branch.sectionId}
                        onClick={() => onNavigate(node.branch)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors',
                          node.branch.active
                            ? 'border-rose-300 bg-rose-50 font-semibold text-rose-900 ring-1 ring-rose-200'
                            : 'border-slate-200/70 bg-slate-50/70 text-slate-500',
                          node.branch.sectionId ? 'cursor-pointer hover:bg-rose-50/80' : 'cursor-default'
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{node.branch.label}</span>
                        </span>
                        <span className="text-[10px] font-medium uppercase">
                          {node.branch.active ? 'Active' : node.branch.branchTag}
                        </span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="left">
                      <p className="font-semibold text-white">Plan Revision Branch</p>
                      <p className="mt-1 text-slate-200">{node.branch.description}</p>
                    </TooltipContent>
                  </Tooltip>
                </div>
              )}

              {!isLast && (
                <div className="flex justify-start pl-[1.15rem]" aria-hidden="true">
                  <div className={cn('h-2.5 w-0.5', style.line)} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function CampaignWorkflowPanel() {
  const { snapshot } = useWorkflowProgress();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const progress = useMemo(() => deriveCampaignWorkflowProgress(snapshot), [snapshot]);

  const handleNavigate = (node) => {
    if (node.route) {
      setMobileOpen(false);
      navigate(node.route);
      return;
    }

    if (node.sectionId) {
      setMobileOpen(false);
      const element = document.getElementById(node.sectionId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <>
      {/* Tablet & Mobile compact progress bar + Sheet drawer */}
      <div className="mb-5 lg:hidden">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Workflow
              </span>
              <Badge variant={progress.isLaunched ? 'success' : 'default'}>
                {progress.completedMilestones}/{progress.totalMilestones}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-sm font-medium text-slate-900">
              {progress.currentPhaseLabel}
            </p>
          </div>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                Workflow Map
              </Button>
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>EDMO 360 Campaign Journey</SheetTitle>
                <SheetDescription>
                  Click any unlocked step to jump directly to its controls.
                </SheetDescription>
              </SheetHeader>
              <WorkflowTreeContent progress={progress} onNavigate={handleNavigate} />
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {/* Desktop vertically centered sticky right-hand tree panel */}
      <aside
        aria-label="Campaign workflow progress"
        className="hidden lg:block lg:w-80 xl:w-[21rem] shrink-0"
      >
        <div className="sticky top-20 flex h-[calc(100vh-6rem)] items-center">
          <div className="max-h-full w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <WorkflowTreeContent progress={progress} onNavigate={handleNavigate} />
          </div>
        </div>
      </aside>
    </>
  );
}
