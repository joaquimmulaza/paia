// Classes partilhadas dos ecrãs da administração (modo denso), como no A01.
import { cn, focusRing } from '@/lib/utils';

export const chipClass = cn(
  'inline-flex min-h-11 flex-none items-center rounded-md border border-ink bg-surface px-3.5',
  'font-display text-label font-bold tracking-[0.04em] whitespace-nowrap text-ink uppercase',
  'cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent]',
  'transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)]',
  'aria-pressed:bg-ink aria-pressed:text-on-ink not-aria-pressed:hover:bg-brand-tint',
  focusRing,
);
export const thClass =
  'border-b border-ink bg-paper px-3.5 py-2.5 text-left font-display text-tag font-bold whitespace-nowrap text-ink-muted uppercase';
export const tdClass = 'border-b border-line-muted px-3.5 py-2.5 align-middle';
export const smallClass = 'font-body text-small font-medium text-ink-muted';
export const boxClass = 'min-w-0 overflow-hidden rounded-md border border-ink bg-surface';
export const labelClass = 'font-display text-label font-bold text-ink uppercase';
export const rowButtonClass = cn(
  'inline-flex min-h-11 cursor-pointer items-center rounded-sm text-left font-bold text-ink underline underline-offset-3',
  focusRing,
);
