// Ecrã K02b · Confirma o teu email. Depois de «Criar conta», quando o GoTrue não abriu sessão.
import { Check, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { MESSAGES } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/use-document-title';
import { resendConfirmation } from './api';
import { AuthErrorAlert, errorMessage } from './AuthErrorAlert';

export function ConfirmEmailSent({ email }: { email: string }) {
  useDocumentTitle('Confirma o teu email');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // O botão fica desativado durante o envio e o browser tira-lhe o foco: no fim, o foco volta
  // ao botão (erro) ou vai para a confirmação (sucesso).
  const [refocus, setRefocus] = useState<'button' | 'status' | null>(null);
  const resendRef = useRef<HTMLButtonElement>(null);
  const resentRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (refocus === 'button') resendRef.current?.focus();
    if (refocus === 'status') resentRef.current?.focus();
    if (refocus) setRefocus(null);
  }, [refocus]);

  async function resend() {
    if (sending.current) return;
    sending.current = true;
    setResending(true);
    setServerError(null);
    setResent(false);
    try {
      await resendConfirmation(email);
      setResent(true);
      setRefocus('status');
    } catch (error) {
      setServerError(errorMessage(error));
      setRefocus('button');
    } finally {
      sending.current = false;
      setResending(false);
    }
  }

  return (
    <PageShell header={<AppHeader back="/entrar" />} className="gap-5.5">
      <span
        aria-hidden="true"
        className="flex size-16 items-center justify-center rounded-lg border-2 border-ink bg-brand shadow-hard"
      >
        <Mail className="size-8" />
      </span>
      <h1 ref={headingRef} tabIndex={-1} className="m-0 font-display text-title font-bold text-ink">
        Confirma o teu email
      </h1>
      <p className="m-0 font-body text-body-lg break-words">
        Enviámos uma ligação para <b>{email}</b>. Abre-a neste telemóvel para ativares a conta.
      </p>
      <p className="m-0 font-body text-body text-ink-muted">
        Não chegou? Vê a pasta de spam ou pede outra ligação daqui a um minuto.
      </p>
      <AuthErrorAlert message={serverError} />
      <Button
        ref={resendRef}
        variant="secondary"
        className="w-full"
        loading={resending}
        onClick={resend}
      >
        Enviar outra vez
      </Button>
      <div role="status">
        {resent ? (
          <p
            ref={resentRef}
            tabIndex={-1}
            className="m-0 flex items-start gap-2.5 rounded-md border-2 border-ink bg-success-tint px-3.5 py-3 font-body text-body text-ink"
          >
            <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            {MESSAGES.confirmResent}
          </p>
        ) : null}
      </div>
      <Button asChild variant="link" className="self-center">
        <Link to="/entrar">Voltar a entrar</Link>
      </Button>
    </PageShell>
  );
}
