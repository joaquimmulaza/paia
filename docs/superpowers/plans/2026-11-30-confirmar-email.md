# Confirmar o email no registo — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Com a confirmação de email ligada, o registo mostra «Confirma o teu email» (K02b), o K01 deixa reenviar a ligação (K01d) e a ligação do email abre a sessão em `/confirmar` ou mostra «Esta ligação já não serve» (K02c).

**Architecture:** A camada `src/features/auth/api.ts` passa a dizer se o registo abriu sessão e ganha `resendConfirmation`. O fragmento da ligação lê-se numa rota própria, como o `/recuperar`. Sem mudanças na base de dados.

**Tech Stack:** React 18, React Router, supabase-js, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-30-confirmar-email-design.md`. Desenho: prancha «K02b, K01d e K02c · Confirmar o email» no canvas dos ecrãs.

## Global Constraints

- Textos PT-AO com «tu», exatamente os da prancha: «Confirma o teu email», «Enviámos uma ligação para [email]. Abre-a neste telemóvel para ativares a conta.», «Não chegou? Vê a pasta de spam ou pede outra ligação daqui a um minuto.», «Enviar outra vez», «Enviámos outra ligação.», «Voltar a entrar», «Enviar outra ligação», «Esta ligação já não serve», «Se já confirmaste o email, entra. Se não, entra com o teu email e pede outra ligação.», «Entrar», «Email confirmado. Já entraste.».
- Nunca mostrar texto técnico; os tokens saem do URL antes de qualquer `await`.
- Alvos de toque ≥ 44 px, foco visível, foco no título novo quando a vista muda (como no K01b).

## Review Focus

- Reenvio com limite do GoTrue (`over_email_send_rate_limit`/429) → «Pediste muitas ligações. Espera um minuto e tenta outra vez.» (teste na Task 1).
- Duplo clique em «Enviar outra vez» → um só pedido (teste na Task 2).
- Fragmento com tokens mas `setSession` falha → K02c e URL limpo (teste na Task 4).
- Utilizador já com sessão abre `/confirmar` sem fragmento → vai para o Início, sem K02c (teste na Task 4).
- Local sem confirmação (`signUp` com sessão) → continua a seguir para `?voltar=` (teste na Task 2).

---

### Task 1: API do registo e do reenvio

**Files:** Modify `src/features/auth/api.ts`, `src/lib/errors.ts`; Create `src/features/auth/confirm.ts`; Test `tests/features/auth/api.test.ts`, `tests/features/auth/confirm.test.ts`.

**Interfaces — Produces:**
- `signUp(input): Promise<'signed-in' | 'confirm-email'>` — envia `options.emailRedirectTo = ${window.location.origin}/confirmar`; `'confirm-email'` quando `data.session` é null.
- `resendConfirmation(email: string): Promise<void>` — `supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo } })`; limite → `MESSAGES.resetRateLimited`; resto → `MESSAGES.generic`.
- `startLinkSession(accessToken, refreshToken)` — o atual `startRecoverySession`, renomeado e usado por ambos.
- `parseConfirmFragment(hash): RecoveryFragment` em `confirm.ts` — `tokens` quando `type` é `signup` ou `email`.
- `MESSAGES.confirmResent = 'Enviámos outra ligação.'`, `MESSAGES.emailConfirmed = 'Email confirmado. Já entraste.'`.

- [ ] Testes: `signUp` devolve `'confirm-email'` sem sessão e `'signed-in'` com sessão; envia `emailRedirectTo` acabado em `/confirmar`; `resendConfirmation` chama `resend` com `type: 'signup'`, traduz 429 e rede; `parseConfirmFragment` aceita `type=signup` e `type=email`, recusa `type=recovery`, devolve `error` com `error_code`.
- [ ] Ver falhar, implementar, ver passar, commit `feat(auth): registo diz se falta confirmar o email e reenvio da ligação`.

### Task 2: K02b no Criar conta

**Files:** Modify `src/features/auth/SignUpPage.tsx`; Test `tests/features/auth/SignUpPage.test.tsx`.

**Consumes:** `signUp`, `resendConfirmation`, `MESSAGES.confirmResent`.

- [ ] Testes: com `'confirm-email'` mostra o título «Confirma o teu email» com foco, o email escrito, e não navega; «Enviar outra vez» chama `resendConfirmation(email)` uma só vez com duplo clique e mostra «Enviámos outra ligação.» (`role="status"`); erro do reenvio num alerta; «Voltar a entrar» leva a `/entrar`; com `'signed-in'` segue para `?voltar=`.
- [ ] Ver falhar, implementar (vista como a «Ligação enviada» do `ForgotPasswordPage`), ver passar, commit `feat(auth): K02b, confirma o teu email depois de criar a conta`.

### Task 3: K01d no Entrar

**Files:** Modify `src/features/auth/SignInPage.tsx`, `src/features/auth/AuthErrorAlert.tsx` (prop opcional `action?: ReactNode` dentro do aviso); Test `tests/features/auth/SignInPage.test.tsx`.

- [ ] Testes: erro `MESSAGES.emailNotConfirmed` mostra «Enviar outra ligação» dentro do alerta; clicar chama `resendConfirmation` com o email do formulário e mostra «Enviámos outra ligação.»; outros erros não mostram o botão.
- [ ] Ver falhar, implementar, ver passar, commit `feat(auth): K01d, reenviar a ligação de confirmação ao entrar`.

### Task 4: `/confirmar` e K02c

**Files:** Create `src/features/auth/ConfirmEmailPage.tsx`; Modify `src/app/router.tsx` (rota aberta `/confirmar`); Test `tests/features/auth/ConfirmEmailPage.test.tsx`, `tests/app/routes.test.tsx`.

- [ ] Testes: tokens → `setSession`, URL limpo, toast «Email confirmado. Já entraste.» e Início; `error_code=otp_expired` → K02c com foco no título e «Entrar» para `/entrar`; `setSession` falha → K02c e URL limpo; sem fragmento com sessão → Início; sem fragmento sem sessão → K02c; a rota `/confirmar` existe e não exige sessão.
- [ ] Ver falhar, implementar (como o `ResetPasswordPage`, com `useRef` contra o modo estrito), ver passar, commit `feat(auth): K02c e rota /confirmar para a ligação do email`.

### Task 5: Verificação e estado

- [ ] `npm run verify` (ou, sem Docker, `npm run lint`, `npx tsc -b`, `npx vitest run` e `npm run build`, dizendo o que ficou por correr).
- [ ] `docs/ESTADO.md`: tarefa feita, Rulings, ponto adiado resolvido, e a ação do responsável: juntar `https://paia-ugs.vercel.app/confirmar` às Redirect URLs. Commit `docs(estado): confirmar o email no registo`.
