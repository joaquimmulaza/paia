// O botão que abre a folha «Denunciar». Sem sessão leva a entrar e volta à mesma página (o
// visitante toca outra vez); com sessão abre a folha. Depois de enviar, o aviso da R02 e o foco
// volta ao botão (a folha do Radix devolve-o a quem a abriu).
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import { cn } from '@/lib/utils';
import { ReportSheet } from './ReportSheet';
import type { ReportAudience, ReportKind } from './types';

export const REPORT_SENT = 'Recebemos a tua denúncia. A equipa do PAIÁ vai analisá-la.';

type ReportButtonProps = {
  audience: ReportAudience;
  kind: ReportKind;
  id: string;
  /** O texto do botão e o título da folha. */
  label: string;
  /** O que se denuncia, mostrado na folha. */
  target: string;
  /** O nome acessível do botão, quando o texto sozinho é ambíguo («Denunciar» numa lista). */
  ariaLabel?: string;
  variant?: 'link' | 'secondary';
  className?: string;
};

export function ReportButton({
  audience,
  kind,
  id,
  label,
  target,
  ariaLabel,
  variant = 'link',
  className,
}: ReportButtonProps) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  function start() {
    if (!session) {
      const voltar = `${location.pathname}${location.search}${location.hash}`;
      navigate(`/entrar?${new URLSearchParams({ voltar })}`);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <Button
        variant={variant}
        size={variant === 'link' ? 'sm' : undefined}
        className={cn(variant === 'link' ? 'self-start text-ink-muted' : 'w-full', className)}
        aria-label={ariaLabel}
        onClick={start}
      >
        {label}
      </Button>
      <ReportSheet
        open={open}
        onOpenChange={setOpen}
        audience={audience}
        kind={kind}
        id={id}
        title={label}
        target={target}
        onSent={() => {
          setOpen(false);
          toast.success(REPORT_SENT);
        }}
      />
    </>
  );
}
