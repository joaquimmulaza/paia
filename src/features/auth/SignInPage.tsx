// Ecrã K01 · Entrar.
import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
import { MESSAGES } from '@/lib/errors';
import { resendConfirmation, signIn } from './api';
import { AuthErrorAlert, errorMessage } from './AuthErrorAlert';
import { safeRedirect } from './redirect';
import { signInSchema, type SignInInput } from './schemas';

export function SignInPage() {
  useDocumentTitle('Entrar');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const sending = useRef(false);
  // K01d: o email com que se tentou entrar, quando o GoTrue diz que ainda não foi confirmado.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  // O botão fica desativado durante o envio e o browser tira-lhe o foco: no fim, o foco volta
  // ao botão (erro, para tentar outra vez) ou vai para a confirmação (sucesso).
  const [refocus, setRefocus] = useState<'button' | 'status' | null>(null);
  const resendRef = useRef<HTMLButtonElement>(null);
  const resentRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (refocus === 'button') resendRef.current?.focus();
    if (refocus === 'status') resentRef.current?.focus();
    if (refocus) setRefocus(null);
  }, [refocus]);

  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const onSubmit = form.handleSubmit(async (values) => {
    if (sending.current) return;
    sending.current = true;
    setServerError(null);
    setUnconfirmedEmail(null);
    setResent(false);
    try {
      await signIn(values);
      navigate(safeRedirect(params.get('voltar')), { replace: true });
    } catch (error) {
      const message = errorMessage(error);
      setServerError(message);
      if (message === MESSAGES.emailNotConfirmed) setUnconfirmedEmail(values.email);
    } finally {
      sending.current = false;
    }
  });

  async function resend() {
    if (!unconfirmedEmail || sending.current) return;
    sending.current = true;
    setResending(true);
    try {
      await resendConfirmation(unconfirmedEmail);
      setServerError(null);
      setUnconfirmedEmail(null);
      setResent(true);
      setRefocus('status');
    } catch (error) {
      // O botão fica no aviso para tentar outra vez.
      setServerError(errorMessage(error));
      setRefocus('button');
    } finally {
      sending.current = false;
      setResending(false);
    }
  }

  const submitting = form.formState.isSubmitting;

  return (
    <PageShell header={<AppHeader back="/" />} className="gap-5.5">
      <img src="/paia-logo.png" alt="PAIÁ" className="block h-10 w-auto self-start" />
      <h1 className="m-0 font-display text-display-xl font-bold text-ink uppercase">
        Entra no <mark className="rounded-sm bg-brand px-1.5 text-ink">PAIÁ</mark>
      </h1>
      <p className="m-0 font-body text-body-lg">Compra e vende dentro da comunidade da UGS.</p>

      <Form {...form}>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="nome@exemplo.ao"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Palavra-passe</FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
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

          <Button asChild variant="link" size="sm" className="-mt-1.5 self-start">
            <Link to="/esqueci">Esqueci-me da palavra-passe</Link>
          </Button>

          <AuthErrorAlert
            message={serverError}
            action={
              unconfirmedEmail ? (
                <Button
                  ref={resendRef}
                  variant="secondary"
                  className="w-full"
                  loading={resending}
                  onClick={resend}
                >
                  Enviar outra ligação
                </Button>
              ) : null
            }
          />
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
          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            {submitting ? 'A entrar…' : 'Entrar'}
          </Button>
        </form>
      </Form>

      <div className="flex flex-col items-stretch gap-3">
        <p className="m-0 text-center font-body text-caption font-medium text-ink-muted">
          Ainda não tens conta?
        </p>
        <Button asChild variant="secondary" className="w-full">
          <Link to="/criar-conta">Criar conta</Link>
        </Button>
        <Button asChild variant="link" className="self-center">
          <Link to="/">Continuar sem conta</Link>
        </Button>
      </div>
    </PageShell>
  );
}
