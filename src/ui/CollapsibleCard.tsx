import type { ReactNode } from 'react';

export interface CollapsibleCardProps {
  readonly id: string;
  readonly testId: string;
  readonly title: string;
  readonly summary: string;
  readonly customized: boolean;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}

function CustomizedPill({ visible, testId }: { readonly visible: boolean; readonly testId: string }) {
  if (!visible) {
    return null;
  }
  return (
    <span
      data-testid={`${testId}-customized`}
      className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
    >
      Customized
    </span>
  );
}

function CollapsedSummary({
  visible,
  testId,
  summary,
}: {
  readonly visible: boolean;
  readonly testId: string;
  readonly summary: string;
}) {
  if (!visible) {
    return null;
  }
  return (
    <span data-testid={`${testId}-summary`} className="mt-1 block text-xs font-normal text-slate-600">
      {summary}
    </span>
  );
}

function ChevronIcon({ isOpen }: { readonly isOpen: boolean }) {
  const rotation = isOpen ? 'rotate-180' : '';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${rotation}`}
    >
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function CollapsiblePanel({
  isOpen,
  panelId,
  children,
}: {
  readonly isOpen: boolean;
  readonly panelId: string;
  readonly children: ReactNode;
}) {
  if (!isOpen) {
    return null;
  }
  return (
    <div id={panelId} className="rounded-b-lg border-t border-slate-200/80 bg-white p-4">
      {children}
    </div>
  );
}

export function CollapsibleCard({
  id,
  testId,
  title,
  summary,
  customized,
  isOpen,
  onToggle,
  children,
}: CollapsibleCardProps) {
  const panelId = `${id}-panel`;

  return (
    <section
      data-testid={testId}
      className="rounded-lg border border-slate-200/90 bg-slate-50/80"
    >
      <h2>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition-colors hover:bg-slate-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-700">{title}</span>
              <CustomizedPill visible={customized} testId={testId} />
            </span>
            <CollapsedSummary visible={!isOpen} testId={testId} summary={summary} />
          </span>
          <ChevronIcon isOpen={isOpen} />
        </button>
      </h2>

      <CollapsiblePanel isOpen={isOpen} panelId={panelId}>
        {children}
      </CollapsiblePanel>
    </section>
  );
}
