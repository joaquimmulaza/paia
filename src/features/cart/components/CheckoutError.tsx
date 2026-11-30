// Ecrã S02 · Erro do envio (e a variante «O preço mudou» do C07b): o servidor recusou o envio
// inteiro e nada foi criado. Diz o que aconteceu, com o nome do produto, e leva ao carrinho.
import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { CheckoutErrorCode } from '../api';
import { productErrorText } from '../texts';

type CheckoutErrorProps = {
  code: CheckoutErrorCode;
  /** O produto em causa, quando o ecrã o conseguiu identificar. */
  productName?: string;
};

export function CheckoutError({ code, productName }: CheckoutErrorProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const price = code === 'PRICE_CHANGED';

  // O ecrã muda de repente: o foco vai para o título, para o leitor de ecrã o ler.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    // Sem role="alert": o foco no título já o anuncia, uma só vez.
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-lg border-2 border-ink bg-surface px-4 py-7 text-center text-ink"
    >
      <span
        aria-hidden="true"
        className={
          price
            ? 'flex size-[72px] items-center justify-center rounded-lg border-2 border-ink bg-warning-tint text-warning'
            : 'flex size-[72px] items-center justify-center rounded-lg border-2 border-ink bg-danger-tint text-danger'
        }
      >
        <CircleAlert className="size-9" />
      </span>
      <h1
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        className="m-0 font-display text-title font-bold wrap-break-word outline-none"
      >
        {price ? 'O preço mudou' : 'Não conseguimos enviar o pedido'}
      </h1>
      <p className="m-0 font-body text-[15px] leading-[22px]">
        {productErrorText(code, productName)}
      </p>
      {price && (
        <p className="m-0 font-body text-caption font-medium text-ink-muted">
          Ainda não enviámos nenhum pedido. O carrinho já mostra o preço novo.
        </p>
      )}
      <div className="flex flex-col gap-3 self-stretch">
        <Button asChild className="w-full">
          <Link to="/carrinho">Rever o carrinho</Link>
        </Button>
        {!price && (
          <Button asChild variant="link" className="self-center">
            <Link to="/">Voltar ao início</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
