// A06c · Uma pessoa para o suporte: vínculo, loja, pedidos (comprou e vendeu) e os acessos aos
// contactos. Os contactos só aparecem depois de «Ver contactos» com motivo; ficam só no estado
// deste ecrã (nunca em cache) e «Esconder contactos» apaga-os. A própria conta não os pede.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { STATUS_TAG } from '@/features/orders/labels';
import { formatDayTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { boxClass, smallClass, tdClass, thClass } from './admin-ui';
import { ContactsDialog } from './ContactsDialog';
import { getUserContacts } from './support-api';
import { supportKeys, useUserAccess, useUserOrders } from './support-queries';
import { AFFILIATION_LABEL, ROLE_LABEL } from './support-text';
import type { SupportUser, UserContacts } from './support-types';

const dlClass =
  'm-0 grid grid-cols-[140px_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 font-body text-sm leading-5';
const kickerClass = 'm-0 mt-1 font-display text-label font-bold tracking-[0.08em] uppercase';
const STORE_STATUS: Partial<Record<NonNullable<SupportUser['storeStatus']>, string>> = {
  approved: 'Aprovada',
  suspended: 'Suspensa',
  pending_approval: 'Em análise',
  rejected: 'Recusada',
  draft: 'Rascunho',
};

export function SupportUserDetail({
  user,
  isMe,
  now,
}: {
  user: SupportUser;
  isMe: boolean;
  now: Date;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const orders = useUserOrders(user.id);
  const access = useUserAccess(user.id);
  const [asking, setAsking] = useState(false);
  const [contacts, setContacts] = useState<UserContacts | null>(null);

  async function reveal(reason: string) {
    const result = await getUserContacts(user.id, reason);
    setContacts(result);
    setAsking(false);
    await queryClient.invalidateQueries({ queryKey: supportKeys.all });
  }

  const academic = contacts?.academic;
  return (
    <section
      aria-labelledby={id}
      className={cn(boxClass, 'flex min-w-0 flex-[1_1_420px] flex-col')}
    >
      <div className="border-b border-ink px-4 py-3">
        <h2 id={id} className="m-0 font-display text-[18px] leading-[22px] font-bold">
          {user.shortName}
        </h2>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <dl className={dlClass}>
          <dt className="font-medium text-ink-muted">Vínculo</dt>
          <dd className="m-0">{AFFILIATION_LABEL[user.affiliation]}</dd>
          <dt className="font-medium text-ink-muted">Loja</dt>
          <dd className="m-0">
            {user.storeName
              ? `${user.storeName} · ${STORE_STATUS[user.storeStatus ?? 'draft'] ?? ''}`
              : '—'}
          </dd>
          {user.createdAt && (
            <>
              <dt className="font-medium text-ink-muted">Conta criada</dt>
              <dd className="m-0">{formatDayTime(user.createdAt, now)}</dd>
            </>
          )}
        </dl>

        {contacts ? (
          <section
            aria-label="Contactos"
            className="flex flex-col gap-3 rounded-md border border-ink bg-warning-tint p-3.5"
          >
            <h3 className="m-0 font-display text-base font-bold">Contactos</h3>
            <dl className={dlClass}>
              <dt className="font-medium text-ink-muted">Nome completo</dt>
              <dd className="m-0">{contacts.fullName}</dd>
              <dt className="font-medium text-ink-muted">Email</dt>
              <dd className="m-0 break-all">{contacts.email ?? '—'}</dd>
              <dt className="font-medium text-ink-muted">Telefone</dt>
              <dd className="m-0">{contacts.phone ?? '—'}</dd>
              {academic && (
                <>
                  <dt className="font-medium text-ink-muted">Dados académicos</dt>
                  <dd className="m-0">
                    {[
                      academic.course,
                      academic.curricularYear,
                      academic.shift,
                      academic.classGroup,
                    ].join(' · ')}
                  </dd>
                </>
              )}
            </dl>
            <p className={cn(smallClass, 'm-0')}>
              Só tu vês isto, agora. Fechar esconde os contactos; para os voltares a ver, escreves
              outro motivo.
            </p>
            <div>
              <Button variant="secondary" size="sm" onClick={() => setContacts(null)}>
                Esconder contactos
              </Button>
            </div>
          </section>
        ) : (
          !isMe && (
            <div>
              <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>
                Ver contactos
              </Button>
            </div>
          )
        )}

        <h3 className={kickerClass}>Pedidos</h3>
        {orders.data && orders.data.length > 0 ? (
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse font-body text-sm leading-5">
              <thead>
                <tr>
                  {['Pedido', 'Papel', 'Estado', 'Data'].map((h) => (
                    <th key={h} scope="col" className={thClass}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.data.map((o) => {
                  const tag = STATUS_TAG[o.status];
                  return (
                    <tr key={`${o.role}-${o.code}`}>
                      <td className={tdClass}>#{o.code}</td>
                      <td className={tdClass}>{ROLE_LABEL[o.role]}</td>
                      <td className={tdClass}>
                        <span className={tagClass[tag.variant]}>{tag.label}</span>
                      </td>
                      <td className={tdClass}>{formatDayTime(o.createdAt, now)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          orders.isSuccess && <p className={cn(smallClass, 'm-0')}>Ainda não tem pedidos.</p>
        )}

        <h3 className={kickerClass}>Acessos aos contactos</h3>
        {access.data && access.data.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {access.data.map((a) => (
              <li
                key={`${a.createdAt}-${a.reason}`}
                className="grid grid-cols-[12px_minmax(0,1fr)] gap-2.5 font-body text-[14px] leading-5 before:mt-[5px] before:size-2.5 before:rounded-full before:bg-ink before:content-['']"
              >
                <span>
                  {formatDayTime(a.createdAt, now)} · {a.adminName ?? '—'} · «{a.reason}»
                </span>
              </li>
            ))}
          </ul>
        ) : (
          access.isSuccess && (
            <p className={cn(smallClass, 'm-0')}>Ninguém viu os contactos desta pessoa.</p>
          )
        )}
      </div>
      <ContactsDialog
        name={asking ? user.shortName : null}
        onOpenChange={(open) => !open && setAsking(false)}
        onConfirm={reveal}
      />
    </section>
  );
}
