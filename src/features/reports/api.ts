// Camada de dados das denúncias. A base decide o alvo de uma denúncia a partir de um pedido (a
// loja, se é o comprador; o comprador, se é o vendedor) e aplica os limites. Os erros usam os
// textos das denúncias (contexto 'report').
import { exec } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { ReportInput } from './types';

/** Envia a denúncia e devolve o id. Uma descrição só com espaços vai como `null`. */
export async function createReport(input: ReportInput): Promise<string> {
  const data = await exec(
    () =>
      supabase.rpc('create_report', {
        p_kind: input.kind,
        p_id: input.id,
        p_reason: input.reason,
        p_description: input.description?.trim() ? input.description : undefined,
      }),
    'report',
  );
  return data as string;
}
