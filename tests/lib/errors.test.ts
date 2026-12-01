import { describe, expect, it } from 'vitest';
import { MESSAGES, isKnownDbCode, translateAuthError, translateDbError } from '@/lib/errors';

const GENERIC = 'Algo correu mal. Tenta outra vez.';

describe('translateAuthError', () => {
  it.each([
    [{ message: 'Invalid login credentials' }, 'Email ou palavra-passe errados.'],
    [{ code: 'invalid_credentials' }, 'Email ou palavra-passe errados.'],
    [
      { message: 'User already registered' },
      'Não foi possível criar a conta. Se já tens conta, entra.',
    ],
    [{ code: 'user_already_exists' }, 'Não foi possível criar a conta. Se já tens conta, entra.'],
    [{ code: 'email_exists' }, 'Não foi possível criar a conta. Se já tens conta, entra.'],
    [{ message: 'Email not confirmed' }, 'Confirma o teu email antes de entrares.'],
    [{ code: 'email_not_confirmed' }, 'Confirma o teu email antes de entrares.'],
    [{ code: 'weak_password' }, 'Pelo menos 8 caracteres.'],
    [{ code: 'validation_failed' }, 'Algo correu mal. Tenta outra vez.'],
  ])('traduz %j', (err, expected) => {
    expect(translateAuthError(err)).toBe(expected);
  });

  it('o código tem prioridade sobre a mensagem', () => {
    expect(
      translateAuthError({ code: 'weak_password', message: 'Invalid login credentials' }),
    ).toBe('Pelo menos 8 caracteres.');
  });

  it.each([null, {}, { message: 'boom: connection refused 10.0.0.1' }, { code: 'xyz' }])(
    'dá a mensagem genérica para %j',
    (err) => {
      expect(translateAuthError(err)).toBe(GENERIC);
    },
  );

  it('não revela se a conta existe: credenciais erradas e conta inexistente iguais', () => {
    expect(translateAuthError({ code: 'invalid_credentials' })).toBe(
      translateAuthError({ message: 'Invalid login credentials' }),
    );
    const msg = translateAuthError({ code: 'user_already_exists' });
    expect(msg).not.toMatch(/já (está|existe)|registad/i);
  });

  it('não deixa passar texto técnico', () => {
    expect(translateAuthError({ message: 'JWT expired at pg_catalog' })).not.toMatch(/JWT|pg_/);
  });
});

describe('translateDbError', () => {
  it.each([
    ['NOT_FOUND', 'Não encontrámos o que procuras.'],
    ['NOT_ALLOWED', 'Não tens permissão para fazer isto.'],
    ['TERMS_REQUIRED', 'Tens de aceitar os Termos e a Política de privacidade.'],
    ['23505 duplicate key value', GENERIC],
    ['', GENERIC],
  ])('traduz %s', (code, expected) => {
    expect(translateDbError(code)).toBe(expected);
  });
});

describe('códigos dos triggers de registo', () => {
  it.each([
    ['INVALID_PHONE', 'Indica um número angolano com 9 algarismos, a começar por 9.'],
    ['INVALID_NAME', 'Escreve o teu nome completo.'],
    ['ACADEMIC_REQUIRED', 'Preenche os dados académicos.'],
    ['INVALID_ACADEMIC', 'Revê os dados académicos.'],
    ['INVALID_TEXT', 'Há caracteres que não podemos aceitar.'],
    ['INVALID_AFFILIATION', 'Escolhe o teu vínculo à UGS.'],
  ])('translateDbError(%s)', (code, expected) => {
    expect(translateDbError(code)).toBe(expected);
  });
});

describe('códigos do catálogo e dos destaques', () => {
  it.each([
    ['STORE_NOT_APPROVED', 'Esta loja não está aprovada.'],
    ['INVALID_PERIOD', 'A data de fim tem de ser depois da data de início.'],
    ['FEATURE_EXISTS', 'Esta loja já está em destaque. Encontra-a na lista.'],
    ['INVALID_POSITION', 'A ordem tem de ser 0 ou mais.'],
    ['INVALID_CURSOR', 'Não foi possível carregar mais resultados. Tenta outra vez.'],
  ])('translateDbError(%s)', (code, expected) => {
    expect(translateDbError(code)).toBe(expected);
  });
});

describe('erro genérico do trigger no registo', () => {
  it('Database error saving new user tem mensagem própria', () => {
    expect(translateAuthError({ message: 'Database error saving new user' })).toBe(
      'Não foi possível criar a conta. Revê os dados e tenta outra vez.',
    );
  });
});

describe('códigos do carrinho e dos pedidos (X03)', () => {
  it.each([
    ['OUT_OF_STOCK', 'Um produto esgotou entretanto. Revê o carrinho.'],
    ['PRODUCT_UNAVAILABLE', 'Já não está à venda.'],
    ['PRICE_CHANGED', 'Um preço mudou. Revê o total e envia outra vez.'],
    ['RATE_LIMITED', 'Fizeste muitos pedidos na última hora. Espera um pouco e tenta outra vez.'],
    ['OWN_STORE', 'Não podes comprar na tua própria loja.'],
    ['INVALID_QUANTITY', 'Escolhe entre 1 e 99.'],
    ['CART_FULL', 'O carrinho já tem 50 produtos. Envia ou remove alguns antes de juntar mais.'],
    ['CART_EMPTY', 'O carrinho está vazio.'],
    ['INVALID_DELIVERY', 'Revê os dados da entrega.'],
    ['INVALID_TIME', 'Escolhe uma hora mais tarde do que agora.'],
    ['LOCATION_NOT_AGREED', 'Primeiro combinem o local. Depois marca como pronto.'],
    ['LOCATION_LOCKED', 'O local já não pode mudar: o pedido está pronto para entregar.'],
    ['REASON_REQUIRED', 'Escolhe o motivo para cancelar.'],
    ['PRODUCT_HAS_ORDERS', 'Este produto já não se pode apagar. Oculta-o.'],
    ['INVALID_FILTER', GENERIC],
    ['INVALID_INPUT', GENERIC],
  ])('translateDbError(%s)', (code, expected) => {
    expect(translateDbError(code)).toBe(expected);
  });

  it('com o nome do produto', () => {
    expect(MESSAGES.outOfStock('Bolo de ginguba')).toBe(
      'Bolo de ginguba esgotou entretanto. Os outros produtos continuam no carrinho.',
    );
    expect(MESSAGES.priceChanged('Bolo de ginguba')).toBe(
      'O preço de Bolo de ginguba mudou. Revê o total e envia outra vez.',
    );
  });

  it('no contexto do pedido, a transição, a proposta desatualizada e a loja têm o texto do pedido', () => {
    expect(translateDbError('INVALID_TRANSITION', 'order')).toBe(
      'Este pedido mudou. Atualizámos o estado.',
    );
    expect(translateDbError('STALE_PROPOSAL', 'order')).toBe(
      'Este pedido mudou. Atualizámos o estado.',
    );
    expect(translateDbError('STORE_NOT_APPROVED', 'order')).toBe(
      'Esta loja não está a aceitar pedidos agora.',
    );
    // Os outros códigos são os de sempre.
    expect(translateDbError('NOT_FOUND', 'order')).toBe('Não encontrámos o que procuras.');
    expect(translateDbError('xyz', 'order')).toBe(GENERIC);
  });

  it('fora do pedido, os textos da loja do F2 não mudam', () => {
    expect(translateDbError('INVALID_TRANSITION')).toBe(
      'Esta loja já não pode ser enviada para análise.',
    );
    expect(translateDbError('STORE_NOT_APPROVED')).toBe('Esta loja não está aprovada.');
  });
});

describe('translateAuthError: limite de emails de recuperação', () => {
  it('traduz over_email_send_rate_limit e a mensagem do GoTrue', () => {
    const msg = 'Pediste muitas ligações. Espera um minuto e tenta outra vez.';
    expect(translateAuthError({ code: 'over_email_send_rate_limit' })).toBe(msg);
    expect(translateAuthError({ message: 'email rate limit exceeded' })).toBe(msg);
  });
});

describe('códigos das avaliações e das denúncias (F4a)', () => {
  it.each([
    ['ALREADY_REVIEWED', MESSAGES.alreadyReviewed],
    ['REVIEW_WINDOW_CLOSED', MESSAGES.reviewWindowClosed],
    ['INVALID_RATING', MESSAGES.invalidRating],
    ['ALREADY_REPORTED', MESSAGES.alreadyReported],
    ['INVALID_REASON', MESSAGES.invalidReason],
    ['DESCRIPTION_REQUIRED', MESSAGES.descriptionRequired],
  ])('translateDbError(%s)', (code, expected) => {
    expect(translateDbError(code)).toBe(expected);
  });

  it('nas denúncias, o limite, o alvo que desapareceu e o prazo têm textos próprios', () => {
    expect(translateDbError('RATE_LIMITED', 'report')).toBe(MESSAGES.reportRateLimited);
    expect(translateDbError('NOT_FOUND', 'report')).toBe(MESSAGES.reportTargetGone);
    expect(translateDbError('NOT_ALLOWED', 'report')).toBe(MESSAGES.reportNotAllowed);
    // Fora das denúncias, o RATE_LIMITED continua a ser o do checkout.
    expect(translateDbError('RATE_LIMITED')).toBe(MESSAGES.rateLimited);
  });
});

describe('códigos da moderação (F4b1)', () => {
  it.each([
    ['INVALID_RESOLUTION', MESSAGES.generic],
    ['NOTE_REQUIRED', MESSAGES.noteRequired],
    ['REASON_REQUIRED', MESSAGES.reasonRequired],
  ])('translateDbError(%s)', (code, expected) => {
    expect(translateDbError(code)).toBe(expected);
  });

  it('na moderação, ALREADY_DECIDED diz que alguém já decidiu', () => {
    expect(translateDbError('ALREADY_DECIDED', 'moderation')).toBe(MESSAGES.reportAlreadyDecided);
    expect(translateDbError('ALREADY_DECIDED')).toBe(MESSAGES.alreadyDecided);
  });
});

describe('erros da gestão e do suporte (F4b2)', () => {
  it.each([
    ['NAME_TAKEN', undefined, 'Já existe uma categoria com esse nome.'],
    ['NAME_REQUIRED', undefined, 'Escreve o nome da categoria.'],
    ['REASON_REQUIRED', 'support', 'Escreve o motivo (5 caracteres ou mais).'],
    [
      'ALREADY_DECIDED',
      'support',
      'Este pedido mudou entretanto. Atualizámos o estado; vê se ainda precisas de o cancelar.',
    ],
    ['INVALID_TRANSITION', 'support', 'Este pedido já não se pode cancelar.'],
  ] as const)('%s (%s)', (code, context, text) => {
    expect(translateDbError(code, context)).toBe(text);
  });
  it('os códigos novos são conhecidos', () => {
    expect(isKnownDbCode('NAME_TAKEN')).toBe(true);
    expect(isKnownDbCode('NAME_REQUIRED')).toBe(true);
  });
});
