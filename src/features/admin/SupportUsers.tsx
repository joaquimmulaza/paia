// A06c · Utilizadores: pesquisa pelo nome (2 letras ou mais) e o detalhe de uma pessoa. A
// pessoa aberta fica no endereço (`&pessoa=<id>`), para a ligação de um pedido a abrir.
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import { AuthErrorAlert, errorMessage } from '@/features/auth/AuthErrorAlert';
import { controlClass } from '@/features/seller/components/form-ui';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { boxClass, rowButtonClass, smallClass, tdClass, thClass } from './admin-ui';
import { useSupportUser, useSupportUsers } from './support-queries';
import { AFFILIATION_LABEL } from './support-text';
import { SupportUserDetail } from './SupportUserDetail';

export function SupportUsers({ personId }: { personId: string | null }) {
  const id = useId();
  const now = useNow(60_000);
  const myId = useAuth().session?.user.id ?? null;
  const [, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const query = useDebouncedValue(q.trim(), 300);
  const list = useSupportUsers(query);
  const person = useSupportUser(personId);
  const items = list.data ?? [];

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label className="sr-only" htmlFor={`${id}-q`}>
          Pesquisar pelo nome
        </label>
        <input
          id={`${id}-q`}
          type="search"
          className={cn(controlClass, 'min-h-11 w-full max-w-80 border py-2')}
          placeholder="Pesquisar pelo nome"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-describedby={`${id}-hint`}
        />
        {q.trim().length === 1 && (
          <p id={`${id}-hint`} className={cn(smallClass, 'm-0 text-[13px]')}>
            Escreve pelo menos 2 letras.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-4.5">
        <section aria-label="Utilizadores" className={cn(boxClass, 'flex-[2_1_520px]')}>
          {list.isError && (
            <div className="flex flex-col items-start gap-3 p-4">
              <AuthErrorAlert message={errorMessage(list.error)} />
              <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
                Tentar outra vez
              </Button>
            </div>
          )}
          {list.isSuccess && items.length === 0 && (
            <p className="m-0 p-4 font-display font-bold">Não encontrámos ninguém com esse nome.</p>
          )}
          {query.length < 2 && !list.isSuccess && (
            <p className={cn(smallClass, 'm-0 p-4 text-[13px]')}>
              Pesquisa uma pessoa pelo nome para veres a loja, os pedidos e, com motivo, os
              contactos.
            </p>
          )}
          {items.length > 0 && (
            <div className="relative overflow-x-auto">
              <table className="w-full border-collapse font-body text-sm leading-5">
                <thead>
                  <tr>
                    {['Nome', 'Vínculo', 'Loja', 'Pedidos'].map((h) => (
                      <th key={h} scope="col" className={thClass}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((u) => (
                    <tr
                      key={u.id}
                      aria-selected={u.id === personId}
                      className="aria-selected:bg-brand-tint"
                    >
                      <td className={tdClass}>
                        <button
                          type="button"
                          className={rowButtonClass}
                          onClick={() => setParams({ ver: 'utilizadores', pessoa: u.id })}
                        >
                          {u.shortName}
                        </button>
                      </td>
                      <td className={tdClass}>{AFFILIATION_LABEL[u.affiliation]}</td>
                      <td className={tdClass}>{u.storeName ?? '—'}</td>
                      <td className={tdClass}>{u.ordersCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {personId !== null && person.isError && (
          <section className={cn(boxClass, 'flex-[1_1_420px] p-4')}>
            <AuthErrorAlert message={errorMessage(person.error)} />
          </section>
        )}
        {person.data && (
          <SupportUserDetail
            key={person.data.id}
            user={person.data}
            isMe={person.data.id === myId}
            now={now}
          />
        )}
      </div>
    </>
  );
}
