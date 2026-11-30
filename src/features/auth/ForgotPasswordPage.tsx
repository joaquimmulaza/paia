// Ecrã K01b · Recuperar a palavra-passe (pedir a ligação e «Ligação enviada»).
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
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
import { requestPasswordReset } from './api';
import { AuthErrorAlert, errorMessage } from './AuthErrorAlert';
import { forgotPasswordSchema, type ForgotPasswordInput } from './schemas';

export function ForgotPasswordPage() {
  useDocumentTitle('Recuperar a palavra-passe');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const sending = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Ao passar a «Ligação enviada», o foco vai para o título novo.
  useEffect(() => {
    if (sentTo) headingRef.current?.focus();
  }, [sentTo]);

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  async function send(email: string): Promise<boolean> {
    if (sending.current) return false;
    sending.current = true;
    setServerError(null);
    try {
      await requestPasswordReset(email);
      setSentTo(email);
      return true;
    } catch (error) {
      setServerError(errorMessage(error));
      return false;
    } finally {
      sending.current = false;
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    await send(values.email);
  });

  async function resend() {
    if (!sentTo) return;
    setResending(true);
    await send(sentTo);
    setResending(false);
  }

  const submitting = form.formState.isSubmitting;

  if (sentTo) {
    return (
      <PageShell header={<AppHeader back="/entrar" />} className="gap-5.5">
        <span
          aria-hidden="true"
          className="flex size-16 items-center justify-center rounded-lg border-2 border-ink bg-brand shadow-hard"
        >
          <Mail className="size-8" />
        </span>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="m-0 font-display text-title font-bold text-ink"
        >
          Vê o teu email
        </h1>
        <p className="m-0 font-body text-body-lg">
          Se houver uma conta com este email, enviámos uma ligação. Abre-a neste telemóvel para
          escolheres a palavra-passe nova.
        </p>
        <p className="m-0 font-body text-body text-ink-muted">
          Não chegou? Vê a pasta de spam ou pede outra ligação daqui a um minuto.
        </p>
        <AuthErrorAlert message={serverError} />
        <Button variant="secondary" className="w-full" loading={resending} onClick={resend}>
          Enviar outra vez
        </Button>
        <Button asChild variant="link" className="self-center">
          <Link to="/entrar">Voltar a entrar</Link>
        </Button>
      </PageShell>
    );
  }

  return (
    <PageShell header={<AppHeader back="/entrar" />} className="gap-5.5">
      <h1 className="m-0 font-display text-display-xl font-bold text-ink uppercase">
        Recuperar a <mark className="rounded-sm bg-brand px-1.5 text-ink">palavra-passe</mark>
      </h1>
      <p className="m-0 font-body text-body-lg">
        Escreve o email da tua conta. Enviamos uma ligação para escolheres uma palavra-passe nova.
      </p>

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
          <AuthErrorAlert message={serverError} />
          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            {submitting ? 'A enviar…' : 'Enviar ligação'}
          </Button>
        </form>
      </Form>

      <Button asChild variant="link" className="self-center">
        <Link to="/entrar">Voltar a entrar</Link>
      </Button>
    </PageShell>
  );
}
