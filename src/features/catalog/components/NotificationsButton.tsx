// Design system: Botão de ícone (s-iconbtn) com o contador (p-count), as notificações do
// cabeçalho. Liga a /notificacoes; com sessão, mostra as notificações por ler. Sem sessão, a
// rota pede para entrar e volta às notificações.
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useUnreadNotifications } from '@/features/notifications/queries';
import { iconButtonClass } from './icon-button';

/** «Notificações», ou «Notificações, N por ler» para os leitores de ecrã (folha X03). */
export function notificationsLabel(count: number): string {
  return count > 0 ? `Notificações, ${count} por ler` : 'Notificações';
}

export function NotificationsButton() {
  const { session } = useAuth();
  const unread = useUnreadNotifications({ enabled: !!session });
  const count = session ? (unread.data ?? 0) : 0;
  return (
    <Link
      to="/notificacoes"
      aria-label={notificationsLabel(count)}
      className={iconButtonClass('surface')}
    >
      <Bell aria-hidden="true" className="size-6" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-brand px-[5px] font-display text-[12px] leading-none font-bold text-ink"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
