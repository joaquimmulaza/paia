// Ecrã K04 · Notificações. Da mais recente para a mais antiga, agrupadas por «Hoje», «Ontem» e
// datas (dia de Africa/Luanda). As não lidas ficam a negrito, com «Não lida» para os leitores de
// ecrã; tocar numa marca-a como lida e abre o pedido ou a loja. «Marcar como lidas» marca todas.
import {
  Check,
  Eye,
  EyeOff,
  Flag,
  MapPin,
  ReceiptText,
  Star,
  Store,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/features/catalog/components/LoadError';
import { formatDayTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn, focusRing } from '@/lib/utils';
import { useMarkNotificationsRead, useNotifications, useUnreadNotifications } from './queries';
import { notificationText } from './text';
import type { AppNotification, NotificationType } from './types';

const ICON: Record<NotificationType, LucideIcon> = {
  order_new: ReceiptText,
  order_accepted: ReceiptText,
  order_rejected: X,
  order_cancelled: X,
  location_proposed: MapPin,
  location_agreed: MapPin,
  order_ready: ReceiptText,
  order_delivered: Check,
  order_completed: Check,
  store_approved: Store,
  store_rejected: Store,
  review_received: Star,
  product_hidden: EyeOff,
  product_shown: Eye,
  store_suspended: Store,
  store_reactivated: Store,
  report_resolved: Flag,
};

const kicker = 'm-0 font-display text-label font-bold tracking-[0.08em] uppercase';

/** «Hoje, 09:40» → dia «Hoje» e hora «09:40». */
function dayAndTime(iso: string, now: Date): { day: string; time: string } {
  const full = formatDayTime(iso, now);
  const cut = full.lastIndexOf(', ');
  return { day: full.slice(0, cut), time: full.slice(cut + 2) };
}

interface Group {
  day: string;
  items: { n: AppNotification; time: string }[];
}

function groupByDay(items: AppNotification[], now: Date): Group[] {
  const groups: Group[] = [];
  for (const n of items) {
    const { day, time } = dayAndTime(n.createdAt, now);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push({ n, time });
    else groups.push({ day, items: [{ n, time }] });
  }
  return groups;
}

function NotificationRow({
  n,
  time,
  onOpen,
}: {
  n: AppNotification;
  time: string;
  onOpen: (n: AppNotification) => void;
}) {
  const { text, hint, to } = notificationText(n);
  const unread = n.readAt === null;
  const Icon = ICON[n.type];
  return (
    <Link
      to={to}
      onClick={() => onOpen(n)}
      className={cn(
        'flex items-start gap-3 px-3.5 py-3 text-ink no-underline',
        'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
        unread && 'bg-brand-tint',
        focusRing,
        '-outline-offset-[3px]',
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-surface"
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            'font-body text-[15px] leading-5 wrap-break-word',
            unread ? 'font-bold' : 'font-medium',
          )}
        >
          {text}
        </span>{' '}
        <span className="font-body text-small font-medium text-ink-muted">
          {time}
          {(unread || hint) && ' · '}
          {unread && <span className="sr-only">Não lida. </span>}
          {hint}
        </span>
      </span>
    </Link>
  );
}

export function NotificationsPage() {
  useDocumentTitle('Notificações');
  const now = useNow(60_000);
  const query = useNotifications();
  const unread = useUnreadNotifications({ enabled: true });
  const mark = useMarkNotificationsRead();
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const listRef = useRef<HTMLDivElement>(null);
  // «Carregar mais»: quando chegam, o foco passa para a primeira notificação nova (as listas
  // estão agrupadas por dia, por isso conta-se pelas ligações e não pelos filhos de uma lista).
  const focusFrom = useRef<number | null>(null);
  const markLoadMore = () => {
    focusFrom.current = items.length;
  };
  useEffect(() => {
    if (query.isFetchNextPageError) focusFrom.current = null;
  }, [query.isFetchNextPageError]);
  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || items.length <= from) return;
    focusFrom.current = null;
    listRef.current?.querySelectorAll<HTMLAnchorElement>('li a')[from]?.focus();
  }, [items.length]);
  const [attempt, setAttempt] = useState(0);

  const hasUnread = (unread.data ?? 0) > 0 || items.some((n) => n.readAt === null);

  function open(n: AppNotification) {
    if (n.readAt === null) mark.mutate([n.id]);
  }

  return (
    <PageShell
      header={
        <AppHeader
          back="/"
          backLabel="Voltar"
          title="Notificações"
          actions={
            hasUnread ? (
              <Button
                variant="link"
                className="text-[14px]"
                loading={mark.isPending && mark.variables === null}
                onClick={() => mark.mutate(null)}
              >
                Marcar como lidas
              </Button>
            ) : undefined
          }
        />
      }
      className="gap-3.5"
    >
      {query.isPending && (
        <div key={attempt} role="status" className="flex flex-col gap-3">
          <span className="sr-only">A carregar as notificações…</span>
          {[0, 1, 2].map((i) => (
            <span key={i} aria-hidden="true" className="block h-16 rounded-md bg-brand-tint" />
          ))}
        </div>
      )}
      {query.isError && !query.isFetchNextPageError && (
        <LoadError
          error={query.error}
          retrying={query.isFetching}
          onRetry={() => {
            setAttempt((a) => a + 1);
            void query.refetch();
          }}
        />
      )}
      {query.isSuccess && items.length === 0 && (
        <p
          role="status"
          className="m-0 rounded-lg border-2 border-ink bg-surface px-4 py-4.5 font-body text-body text-ink"
        >
          Não tens notificações.
        </p>
      )}
      {items.length > 0 && (
        <div ref={listRef} className="flex flex-col gap-3.5">
          {groupByDay(items, now).map((g) => (
            <section key={g.day} aria-label={g.day} className="flex flex-col gap-2">
              <h2 className={kicker}>{g.day}</h2>
              <ul className="m-0 flex list-none flex-col overflow-hidden rounded-md border border-ink bg-surface p-0">
                {g.items.map(({ n, time }) => (
                  <li key={n.id} className="border-t border-line-muted first:border-t-0">
                    <NotificationRow n={n} time={time} onOpen={open} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {query.hasNextPage && !query.isFetchNextPageError && (
        <Button
          variant="secondary"
          className="self-center"
          loading={query.isFetchingNextPage}
          onClick={() => {
            markLoadMore();
            void query.fetchNextPage();
          }}
        >
          Carregar mais
        </Button>
      )}
      {query.isFetchNextPageError && (
        <LoadError
          error={query.error}
          retrying={query.isFetchingNextPage}
          onRetry={() => {
            markLoadMore();
            void query.fetchNextPage();
          }}
        />
      )}
      <p className="m-0 font-body text-small font-medium text-ink-muted">
        As notificações aparecem aqui, dentro do PAIÁ. Avisos no ecrã do telemóvel ficam para uma
        fase seguinte.
      </p>
    </PageShell>
  );
}
