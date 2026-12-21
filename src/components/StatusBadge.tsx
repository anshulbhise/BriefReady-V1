import type { ReviewItem } from '../../shared/schemas';
import { STATUS_LABELS } from '../lib/types';
import { AlertTriangleIcon, CheckCircleIcon, HelpCircleIcon } from './Icons';

interface StatusBadgeProps {
  readonly label: ReviewItem['label'];
  readonly className?: string;
}

const BADGE_STYLES: Readonly<Record<ReviewItem['label'], string>> = {
  confirmed: 'border-confirmed-border bg-confirmed-bg text-confirmed-text',
  unclear: 'border-unclear-border bg-unclear-bg text-unclear-text',
  missing: 'border-missing-border bg-missing-bg text-missing-text',
};

export function StatusBadge({ label, className = '' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${BADGE_STYLES[label]} ${className}`}
    >
      {label === 'confirmed' && <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />}
      {label === 'unclear' && <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />}
      {label === 'missing' && <HelpCircleIcon className="h-3.5 w-3.5 shrink-0" />}
      <span>{STATUS_LABELS[label]}</span>
    </span>
  );
}
