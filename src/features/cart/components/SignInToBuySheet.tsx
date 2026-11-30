// Ecrã C06 · Visitante: entrar para comprar (folha).
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

/** Depois de entrar (ou de criar conta), a pessoa volta ao carrinho, onde o produto é juntado. */
const VOLTAR = new URLSearchParams({ voltar: '/carrinho' }).toString();

type SignInToBuySheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productName: string;
  /** Corre ao tocar em «Entrar» ou «Criar conta», antes de sair: guarda o produto por juntar. */
  onContinue: () => void;
};

export function SignInToBuySheet({
  open,
  onOpenChange,
  productName,
  onContinue,
}: SignInToBuySheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Entra para fazer o pedido</SheetTitle>
          <SheetClose />
        </SheetHeader>
        <SheetDescription>
          Podes ver tudo sem conta. Para comprar, precisas de entrar, para o vendedor saber quem fez
          o pedido. Depois de entrares, {productName} vai para o carrinho.
        </SheetDescription>
        <div className="flex flex-col gap-3.5">
          <Button asChild className="w-full">
            <Link to={`/entrar?${VOLTAR}`} onClick={onContinue}>
              Entrar
            </Link>
          </Button>
          <Button asChild variant="secondary" className="w-full">
            <Link to={`/criar-conta?${VOLTAR}`} onClick={onContinue}>
              Criar conta
            </Link>
          </Button>
          <SheetClose asChild>
            <Button variant="link" className="self-center">
              Continuar a ver
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
