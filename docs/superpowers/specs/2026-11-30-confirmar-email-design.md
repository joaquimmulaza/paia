# Confirmar o email no registo (K02b, K01d, K02c)

Aprovado pelo responsável em 2026-11-30. Desenho: canvas dos ecrãs, prancha «K02b, K01d e K02c · Confirmar o email» (Lote 2 · Conta).

## Porquê

Online, a confirmação de email está ligada. Depois de «Criar conta», a conta fica sem sessão, mas o K02 seguia para `?voltar=`/`/perfil` como se a pessoa tivesse entrado e não dizia para confirmar o email. Quem perdia o email não tinha como pedir outro (5 contas por confirmar em 2026-11-30). E a ligação do email não abria a sessão: o cliente tem `detectSessionInUrl: false` e nenhuma rota lia o fragmento.

## O que muda

- **K02b · Confirma o teu email:** se `signUp` voltar sem sessão, o K02 mostra este estado (ícone de email, «Confirma o teu email», o email escrito, «Enviar outra vez», «Voltar a entrar»). Com sessão (local, sem confirmação), segue como hoje.
- **K01d:** no K01, o erro `email_not_confirmed` mostra, dentro do aviso, o botão «Enviar outra ligação» para o email escrito.
- **Reenvio:** `supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo } })`. Sucesso: «Enviámos outra ligação.». Limite do GoTrue: a mensagem de limite que já existe. Rede/servidor: a mensagem genérica.
- **Ligação do email:** `emailRedirectTo` = `${origin}/confirmar` (no registo e no reenvio). A rota aberta `/confirmar` lê o fragmento (`type=signup`/`email` com tokens), abre a sessão com `setSession`, limpa o URL e vai para o Início com «Email confirmado. Já entraste.». Com `error`/`error_code`, ou tokens que falham, mostra o **K02c · Esta ligação já não serve** com «Entrar».

## Abordagens

1. **Rota `/confirmar` (escolhida):** igual ao `/recuperar`, isolada e testável. Custo: o responsável junta `https://paia-ugs.vercel.app/confirmar` às Redirect URLs do Supabase; sem isso, o GoTrue manda para o Site URL e a sessão não abre.
2. Ler o fragmento em qualquer rota (no `AuthProvider`): não pede mudança no painel, mas mistura-se com a recuperação e com todas as páginas.
3. `detectSessionInUrl: true`: o supabase-js consumiria também os tokens da recuperação antes do `ResetPasswordPage`, que depende de os ler.

## Fora do âmbito

Voltar à página de origem (`?voltar=`) depois de confirmar; CAPTCHA; PKCE.
