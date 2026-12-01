// /confirmar: aberta pela ligação de confirmação do registo. Abre a sessão e vai para o Início,
// ou mostra o K02c · Esta ligação já não serve.
import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { MESSAGES } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/use-document-title';
import { hasSession, startRecoverySession } from './api';
import { parseConfirmFragment } from './confirm';

const TOAST_MS = 4000;

export function ConfirmEmailPage() {
  useDocumentTitle('Confirmar o email');
  const navigate = useNavigate();
  const [expired, setExpired] = useState(false);
  // O React em modo estrito corre o efeito duas vezes: o fragmento só se lê uma vez.
  const started = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (expired) headingRef.current?.focus();
  }, [expired]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fragment = parseConfirmFragment(window.location.hash);
    // Os tokens saem do URL já: não ficam no histórico, no Referer nem no ecrã.
    if (window.location.hash) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    }
    void (async () => {
      if (fragment.kind === 'tokens') {
        try {
          await startRecoverySession(fragment.accessToken, fragment.refreshToken);
          toast.success(MESSAGES.emailConfirmed, { duration: TOAST_MS });
          return navigate('/', { replace: true });
        } catch {
          return setExpired(true);
        }
      }
      if (fragment.kind === 'none' && (await hasSession())) return navigate('/', { replace: true });
      setExpired(true);
    })();
  }, [navigate]);

  if (!expired) return null;

  return (
    <PageShell header={<AppHeader back="/entrar" />} className="justify-center gap-5">
      <section aria-labelledby="confirmacao-expirada" className="flex flex-col items-start gap-5">
        <span
          aria-hidden="true"
          className="flex size-18 items-center justify-center rounded-lg border-2 border-ink bg-warning-tint text-warning"
        >
          <Clock className="size-9" />
        </span>
        <h1
          ref={headingRef}
          tabIndex={-1}
          id="confirmacao-expirada"
          className="m-0 font-display text-title font-bold text-ink"
        >
          Esta ligação já não serve
        </h1>
        <p className="m-0 font-body text-body">
          Se já confirmaste o email, entra. Se não, entra com o teu email e pede outra ligação.
        </p>
        <Button asChild variant="primary" className="w-full">
          <Link to="/entrar">Entrar</Link>
        </Button>
      </section>
    </PageShell>
  );
}
