-- F4b2 · Gestão e suporte (desenho: docs/superpowers/specs/2026-12-01-f4b2-gestao-suporte-design.md).
-- Migração própria só com o valor novo: um valor de enum acabado de criar não
-- se pode usar na mesma transação (CHECKs e funções da migração seguinte).
alter type public.order_party add value 'admin';
