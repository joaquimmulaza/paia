// Ecrã K01c · Palavra-passe nova (e «Ligação expirada»). Aberto pela ligação do email.
import { zodResolver } from '@hookform/resolvers/zod';
import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useDocumentTitle } from '@/lib/use-document-title';
import { hasRecoverySession, startRecoverySession, updatePassword } from './api';
import { AuthErrorAlert, errorMessage } from './AuthErrorAlert';
import { parseRecoveryFragment } from './recovery';
import { resetPasswordSchema, type ResetPasswordInput } from './schemas';

const TOAST_MS = 4000;

type Phase = 'checking' | 'ready' | 'expired';

export function ResetPasswordPage() {
  useDocumentTitle('Palavra-passe nova');
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('checking');
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const sending = useRef(false);
  // O React em modo estrito corre o efeito duas vezes: o fragmento só se lê uma vez.
  const started = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Quando a vista muda (formulário ou ligação expirada), o foco vai para o título novo.
  useEffect(() => {
    if (phase !== 'checking') headingRef.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fragment = parseRecoveryFragment(window.location.hash);
    // Os tokens saem do URL já: não ficam no histórico, no Referer nem no ecrã.
    if (window.location.hash) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    }
    void (async () => {
      if (fragment.kind === 'error') return setPhase('expired');
      if (fragment.kind === 'tokens') {
        try {
          await startRecoverySession(fragment.accessToken, fragment.refreshToken);
          return setPhase('ready');
        } catch {
          return setPhase('expired');
        }
      }
      setPhase((await hasRecoverySession()) ? 'ready' : 'expired');
    })();
  }, []);

  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const onSubmit = form.handleSubmit(async (values) => {
    if (sending.current) return;
    sending.current = true;
    setServerError(null);
    try {
      await updatePassword(values.password);
      toast.success('Palavra-passe mudada. Já entraste.', { duration: TOAST_MS });
      navigate('/', { replace: true });
    } catch (error) {
      if ((error as { code?: string }).code === 'link_expired') setPhase('expired');
      else setServerError(errorMessage(error));
    } finally {
      sending.current = false;
    }
  });

  const submitting = form.formState.isSubmitting;

  if (phase === 'checking') return null;

  if (phase === 'expired') {
    return (
      <PageShell header={<AppHeader back="/entrar" />} className="justify-center gap-5">
        <section aria-labelledby="expirada" className="flex flex-col items-start gap-5">
          <span
            aria-hidden="true"
            className="flex size-18 items-center justify-center rounded-lg border-2 border-ink bg-warning-tint text-warning"
          >
            <Clock className="size-9" />
          </span>
          <h1
            ref={headingRef}
            tabIndex={-1}
            id="expirada"
            className="m-0 font-display text-title font-bold text-ink"
          >
            Esta ligação já não serve
          </h1>
          <p className="m-0 font-body text-body">
            As ligações de recuperação só servem uma vez e por pouco tempo. Pede uma nova.
          </p>
          <div className="flex flex-col gap-3 self-stretch">
            <Button asChild variant="primary" className="w-full">
              <Link to="/esqueci">Pedir nova ligação</Link>
            </Button>
            <Button asChild variant="link" className="self-center">
              <Link to="/entrar">Voltar a entrar</Link>
            </Button>
          </div>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell header={<AppHeader />} className="gap-5.5">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="m-0 font-display text-display-xl font-bold text-ink uppercase"
      >
        Palavra-passe <mark className="rounded-sm bg-brand px-1.5 text-ink">nova</mark>
      </h1>
      <p className="m-0 font-body text-body-lg">
        Escolhe a palavra-passe que vais usar daqui para a frente.
      </p>

      <Form {...form}>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Palavra-passe nova</FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="pr-24"
                      {...field}
                    />
                  </FormControl>
                  <Button
                    variant="link"
                    size="sm"
                    aria-label={showPassword ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1 right-1 min-w-11 text-ink"
                  >
                    {showPassword ? 'Esconder' : 'Mostrar'}
                  </Button>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <AuthErrorAlert message={serverError} />
          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            {submitting ? 'A guardar…' : 'Guardar palavra-passe'}
          </Button>
        </form>
      </Form>
    </PageShell>
  );
}
