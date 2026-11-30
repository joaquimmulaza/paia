// Design system: Folha (p-sheet), sobre o véu (p-overlay), como no C06 e no C11b.
//
// Folha surface presa ao fundo do ecrã, com o contorno ink de 2 px em cima, os cantos de cima
// de 16 px (radius-lg) e a pega. Assenta no Dialog do Radix: `role="dialog"` modal, foco preso
// lá dentro, Esc e o toque no véu fecham, e o foco volta a quem a abriu.
import { X } from 'lucide-react';
import * as React from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn, focusRing } from '@/lib/utils';

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;

function SheetContent({
  className,
  children,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
  // O Radix só devolve o foco a um `SheetTrigger`. As folhas abertas por código (por exemplo o
  // «Adicionar» do C06) devolvem-no ao elemento que estava focado quando abriram.
  const returnTo = React.useRef<HTMLElement | null>(null);
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-overlay"
      />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md',
          'flex max-h-[calc(100dvh-24px)] flex-col gap-3.5 overflow-y-auto',
          'rounded-t-lg border-t-2 border-ink bg-surface text-ink',
          'px-5 pt-3 pb-[max(--spacing(5),env(safe-area-inset-bottom))]',
          'outline-none',
          className,
        )}
        onOpenAutoFocus={(event) => {
          returnTo.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          onOpenAutoFocus?.(event);
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event);
          if (event.defaultPrevented) return;
          const target = returnTo.current;
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
        {...props}
      >
        <span
          aria-hidden="true"
          className="h-[5px] w-11 shrink-0 self-center rounded-full bg-line-muted"
        />
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/** p-sheet__head: o título à esquerda e, normalmente, o `SheetClose` à direita. */
function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex items-start justify-between gap-3', className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn('m-0 font-display text-title font-bold wrap-break-word', className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn('m-0 font-body text-[15px] leading-[22px] text-ink', className)}
      {...props}
    />
  );
}

/**
 * Sem filhos, o botão «Fechar» de 44 px (p-close). Com `asChild`, fecha a folha a partir de
 * outro elemento (por exemplo «Continuar a ver»).
 */
function SheetClose({
  className,
  children,
  asChild,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  if (asChild || children) {
    return (
      <DialogPrimitive.Close asChild={asChild} className={className} {...props}>
        {children}
      </DialogPrimitive.Close>
    );
  }
  return (
    <DialogPrimitive.Close
      data-slot="sheet-close"
      aria-label="Fechar"
      className={cn(
        'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border-2 border-ink bg-surface text-ink',
        'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
        focusRing,
        className,
      )}
      {...props}
    >
      <X aria-hidden="true" className="size-6" />
    </DialogPrimitive.Close>
  );
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger };
