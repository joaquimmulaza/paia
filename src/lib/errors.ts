export const MESSAGES = {
  generic: 'Algo correu mal. Tenta outra vez.',
  invalidCredentials: 'Email ou palavra-passe errados.',
  signUpFailed: 'Não foi possível criar a conta. Se já tens conta, entra.',
  signUpDataRejected: 'Não foi possível criar a conta. Revê os dados e tenta outra vez.',
  emailNotConfirmed: 'Confirma o teu email antes de entrares.',
  /** K02b e K01d: depois de reenviar a ligação de confirmação. */
  confirmResent: 'Enviámos outra ligação.',
  /** Depois de abrir a ligação de confirmação (`/confirmar`). */
  emailConfirmed: 'Email confirmado. Já entraste.',
  weakPassword: 'Pelo menos 8 caracteres.',
  notFound: 'Não encontrámos o que procuras.',
  notAllowed: 'Não tens permissão para fazer isto.',
  termsRequired: 'Tens de aceitar os Termos e a Política de privacidade.',
  invalidPhone: 'Indica um número angolano com 9 algarismos, a começar por 9.',
  invalidName: 'Escreve o teu nome completo.',
  academicRequired: 'Preenche os dados académicos.',
  invalidAcademic: 'Revê os dados académicos.',
  invalidText: 'Há caracteres que não podemos aceitar.',
  invalidAffiliation: 'Escolhe o teu vínculo à UGS.',
  storeNotApproved: 'Esta loja não está aprovada.',
  invalidPeriod: 'A data de fim tem de ser depois da data de início.',
  featureExists: 'Esta loja já está em destaque. Encontra-a na lista.',
  invalidPosition: 'A ordem tem de ser 0 ou mais.',
  invalidCursor: 'Não foi possível carregar mais resultados. Tenta outra vez.',
  notStudent: 'Só os estudantes podem abrir uma loja.',
  storeLocked: 'A loja está em análise. Espera pela resposta para a mudar.',
  storeIncomplete: 'Falta preencher a descrição ou o logótipo.',
  noStore: 'Ainda não tens loja. Preenche os dados e guarda.',
  invalidTransition: 'Esta loja já não pode ser enviada para análise.',
  invalidPath: 'Não foi possível usar esta imagem. Escolhe outra.',
  photoRequired: 'Junta pelo menos uma foto.',
  invalidOrder: 'A ordem das fotos mudou. Atualizámos a lista; tenta outra vez.',
  categoryNotFound: 'Escolhe uma categoria disponível.',
  imageFormat: 'Este formato não é aceite. Escolhe uma foto JPG, PNG ou WebP.',
  uploadFailed: 'Não foi possível enviar a imagem. Verifica a ligação e tenta outra vez.',
  alreadyDecided:
    'Esta candidatura já foi decidida por outra pessoa da equipa. Atualizámos o estado.',
  messageRequired: 'Para recusar, diz à candidata o que deve corrigir.',
  /** A01b: a decisão falhou por um motivo que não é de negócio (ligação, servidor). */
  decisionFailed: 'Não foi possível guardar a decisão. Tenta outra vez.',
  storeNameRequired: 'Escreve o nome da loja.',
  storeDescriptionRequired: 'Diz em poucas palavras o que vendes.',
  storeCategoryRequired: 'Escolhe a categoria principal.',
  storeLogoRequired: 'Escolhe o logótipo ou uma foto da loja.',
  submitFailed:
    'Não foi possível enviar o pedido. Verifica a ligação e tenta outra vez. O que escreveste ficou guardado.',
  saveFailed:
    'Não foi possível guardar o rascunho. Verifica a ligação e tenta outra vez. O que escreveste continua aqui.',
  // V05b e V06b: produtos.
  productsLoadFailed:
    'Não foi possível carregar os produtos. Verifica a ligação e tenta outra vez.',
  productNameRequired: 'Escreve o nome do produto.',
  productPriceInvalid: 'O preço tem de ser pelo menos 1 Kz, sem casas decimais.',
  productPriceTooHigh: 'O preço pode ir até 10 000 000 Kz.',
  productStockInvalid: 'Indica um número inteiro, 0 ou mais.',
  productPhotosFull: 'Já tens 5 fotos. Remove uma para juntar outra.',
  productPhotosUploading: 'Espera que as fotos acabem de enviar e guarda outra vez.',
  storeImagesUploading: 'Espera que as imagens acabem de enviar e guarda outra vez.',
  /** V02b: o resumo dos campos em falta ao enviar. */
  missingFields: (n: number) =>
    n === 1
      ? 'Falta preencher 1 campo. Corrige-o e envia outra vez.'
      : `Falta preencher ${n} campos. Corrige-os e envia outra vez.`,
  // F3 (folha X03): carrinho, checkout e pedidos.
  /** Com o nome do produto quando o ecrã o sabe (relê o carrinho); sem nome, a frase genérica. */
  outOfStock: (name?: string) =>
    name
      ? `${name} esgotou entretanto. Os outros produtos continuam no carrinho.`
      : 'Um produto esgotou entretanto. Revê o carrinho.',
  productUnavailable: 'Já não está à venda.',
  /** O produto do servidor é aproximado (Ruling 16): o ecrã relê o carrinho para o nomear. */
  priceChanged: (name?: string) =>
    name
      ? `O preço de ${name} mudou. Revê o total e envia outra vez.`
      : 'Um preço mudou. Revê o total e envia outra vez.',
  /** Limite de emails de recuperação do GoTrue (K01b). */
  /** Ligação de recuperação sem efeito (sessão que não veio dela, ou já gasta). */
  linkNoLongerValid: 'Esta ligação já não serve. Pede uma nova para mudar a palavra-passe.',
  samePassword: 'Escolhe uma palavra-passe diferente da atual.',
  resetRateLimited: 'Pediste muitas ligações. Espera um minuto e tenta outra vez.',
  rateLimited: 'Fizeste muitos pedidos na última hora. Espera um pouco e tenta outra vez.',
  ownStore: 'Não podes comprar na tua própria loja.',
  invalidQuantity: 'Escolhe entre 1 e 99.',
  cartFull: 'O carrinho já tem 50 produtos. Envia ou remove alguns antes de juntar mais.',
  cartEmpty: 'O carrinho está vazio.',
  /** Junto a `cartEmpty`, depois de um envio que pode ter passado. */
  cartEmptyAfterSend: 'Vê se o pedido já aparece em Os meus pedidos.',
  invalidDelivery: 'Revê os dados da entrega.',
  /** C08 e C11b: os campos do local (folha X03). */
  buildingRequired: 'Escreve o bloco.',
  roomRequired: 'Escreve a sala.',
  meetingPointRequired: 'Escreve onde se encontram.',
  invalidTime: 'Escolhe uma hora mais tarde do que agora.',
  /** Ao confirmar um local cuja hora já passou. */
  timePassed: 'A hora pedida já passou.',
  /** INVALID_TRANSITION e STALE_PROPOSAL no pedido: o ecrã relê o pedido. */
  orderChanged: 'Este pedido mudou. Atualizámos o estado.',
  locationNotAgreed: 'Primeiro combinem o local. Depois marca como pronto.',
  locationLocked: 'O local já não pode mudar: o pedido está pronto para entregar.',
  reasonRequired: 'Escolhe o motivo para cancelar.',
  storeNotAcceptingOrders: 'Esta loja não está a aceitar pedidos agora.',
  /** O mesmo para um produto com pedidos ou com denúncias (não revela a denúncia; X04). */
  productHasOrders: 'Este produto já não se pode apagar. Oculta-o.',
  // F4a · Avaliações e denúncias (folha X04).
  alreadyReviewed: 'Já avaliaste este pedido.',
  reviewWindowClosed:
    'Já passaram 30 dias desde que o pedido foi concluído. Já não dá para avaliar.',
  invalidRating: 'Escolhe uma nota de 1 a 5.',
  alreadyReported: 'Já denunciaste isto. A equipa está a analisar.',
  invalidReason: 'Escolhe um motivo.',
  descriptionRequired: 'Descreve o que aconteceu.',
  reportRateLimited: 'Fizeste muitas denúncias hoje. Tenta outra vez amanhã.',
  reportTargetGone: 'Isto já não está disponível.',
  reportNotAllowed: 'Já não podes denunciar isto.',
  // F4b1 · Moderação (folha X05).
  noteRequired: 'Escreve uma nota interna a explicar a decisão.',
  reportAlreadyDecided: 'Outra pessoa da equipa já decidiu isto. Atualizámos a lista.',
  moderationReasonRequired: 'Escreve o motivo que o dono vai ver.',
  categoryNameTaken: 'Já existe uma categoria com esse nome.',
  categoryNameRequired: 'Escreve o nome da categoria.',
  supportReasonRequired: 'Escreve o motivo (5 caracteres ou mais).',
  supportCancelReasonRequired: 'Escreve o motivo do cancelamento (5 caracteres ou mais).',
  supportOrderChanged:
    'Este pedido mudou entretanto. Atualizámos o estado; vê se ainda precisas de o cancelar.',
  supportCannotCancel: 'Este pedido já não se pode cancelar.',
  decisionRequired: 'Escolhe uma decisão.',
  suspensionReasonRequired: 'Escolhe o motivo.',
  /** `mb` com vírgula decimal quando não é inteiro (por exemplo 16,3). */
  imageTooLarge: (mb: number) =>
    `A imagem tem ${Number.isInteger(mb) ? mb : mb.toFixed(1).replace('.', ',')} MB. Escolhe uma com até 15 MB.`,
} as const;

const AUTH_BY_CODE: Record<string, string> = {
  invalid_credentials: MESSAGES.invalidCredentials,
  user_already_exists: MESSAGES.signUpFailed,
  email_exists: MESSAGES.signUpFailed,
  email_not_confirmed: MESSAGES.emailNotConfirmed,
  weak_password: MESSAGES.weakPassword,
  // Entrada que o GoTrue recusa (por exemplo, palavra-passe longa demais): sem detalhe técnico.
  validation_failed: MESSAGES.generic,
  over_email_send_rate_limit: MESSAGES.resetRateLimited,
  over_request_rate_limit: MESSAGES.resetRateLimited,
  current_password_required: MESSAGES.linkNoLongerValid,
  reauthentication_needed: MESSAGES.linkNoLongerValid,
  same_password: MESSAGES.samePassword,
};

const AUTH_BY_MESSAGE: Record<string, string> = {
  'Invalid login credentials': MESSAGES.invalidCredentials,
  'User already registered': MESSAGES.signUpFailed,
  'Email not confirmed': MESSAGES.emailNotConfirmed,
  'email rate limit exceeded': MESSAGES.resetRateLimited,
  'Database error saving new user': MESSAGES.signUpDataRejected,
};

const DB_BY_CODE: Record<string, string> = {
  NOT_FOUND: MESSAGES.notFound,
  NOT_ALLOWED: MESSAGES.notAllowed,
  TERMS_REQUIRED: MESSAGES.termsRequired,
  INVALID_PHONE: MESSAGES.invalidPhone,
  INVALID_NAME: MESSAGES.invalidName,
  ACADEMIC_REQUIRED: MESSAGES.academicRequired,
  INVALID_ACADEMIC: MESSAGES.invalidAcademic,
  INVALID_TEXT: MESSAGES.invalidText,
  INVALID_AFFILIATION: MESSAGES.invalidAffiliation,
  STORE_NOT_APPROVED: MESSAGES.storeNotApproved,
  INVALID_PERIOD: MESSAGES.invalidPeriod,
  FEATURE_EXISTS: MESSAGES.featureExists,
  INVALID_POSITION: MESSAGES.invalidPosition,
  INVALID_CURSOR: MESSAGES.invalidCursor,
  NOT_STUDENT: MESSAGES.notStudent,
  STORE_LOCKED: MESSAGES.storeLocked,
  STORE_INCOMPLETE: MESSAGES.storeIncomplete,
  NO_STORE: MESSAGES.noStore,
  INVALID_TRANSITION: MESSAGES.invalidTransition,
  INVALID_PATH: MESSAGES.invalidPath,
  PHOTO_REQUIRED: MESSAGES.photoRequired,
  INVALID_ORDER: MESSAGES.invalidOrder,
  CATEGORY_NOT_FOUND: MESSAGES.categoryNotFound,
  ALREADY_DECIDED: MESSAGES.alreadyDecided,
  MESSAGE_REQUIRED: MESSAGES.messageRequired,
  OUT_OF_STOCK: MESSAGES.outOfStock(),
  PRODUCT_UNAVAILABLE: MESSAGES.productUnavailable,
  PRICE_CHANGED: MESSAGES.priceChanged(),
  RATE_LIMITED: MESSAGES.rateLimited,
  OWN_STORE: MESSAGES.ownStore,
  INVALID_QUANTITY: MESSAGES.invalidQuantity,
  CART_FULL: MESSAGES.cartFull,
  CART_EMPTY: MESSAGES.cartEmpty,
  INVALID_DELIVERY: MESSAGES.invalidDelivery,
  INVALID_TIME: MESSAGES.invalidTime,
  LOCATION_NOT_AGREED: MESSAGES.locationNotAgreed,
  LOCATION_LOCKED: MESSAGES.locationLocked,
  REASON_REQUIRED: MESSAGES.reasonRequired,
  PRODUCT_HAS_ORDERS: MESSAGES.productHasOrders,
  ALREADY_REVIEWED: MESSAGES.alreadyReviewed,
  REVIEW_WINDOW_CLOSED: MESSAGES.reviewWindowClosed,
  INVALID_RATING: MESSAGES.invalidRating,
  ALREADY_REPORTED: MESSAGES.alreadyReported,
  INVALID_REASON: MESSAGES.invalidReason,
  DESCRIPTION_REQUIRED: MESSAGES.descriptionRequired,
  NOTE_REQUIRED: MESSAGES.noteRequired,
  INVALID_RESOLUTION: MESSAGES.generic,
  // Só aparecem por erro de programação: texto genérico, mas são códigos conhecidos.
  INVALID_FILTER: MESSAGES.generic,
  INVALID_INPUT: MESSAGES.generic,
  NAME_TAKEN: MESSAGES.categoryNameTaken,
  NAME_REQUIRED: MESSAGES.categoryNameRequired,
};

/**
 * No carrinho e nos pedidos, alguns códigos do F2 têm outro sentido: INVALID_TRANSITION é o
 * pedido que mudou (não a loja), e STORE_NOT_APPROVED é a loja que não aceita pedidos.
 */
const ORDER_BY_CODE: Record<string, string> = {
  INVALID_TRANSITION: MESSAGES.orderChanged,
  STALE_PROPOSAL: MESSAGES.orderChanged,
  STORE_NOT_APPROVED: MESSAGES.storeNotAcceptingOrders,
};

/** Nas denúncias: o limite é por dia, e o alvo pode ter desaparecido ou o prazo passado. */
const REPORT_BY_CODE: Record<string, string> = {
  RATE_LIMITED: MESSAGES.reportRateLimited,
  NOT_FOUND: MESSAGES.reportTargetGone,
  NOT_ALLOWED: MESSAGES.reportNotAllowed,
};

/** Na moderação (A02–A04): outra pessoa decidiu primeiro, ou falta o motivo para o dono. */
const MODERATION_BY_CODE: Record<string, string> = {
  ALREADY_DECIDED: MESSAGES.reportAlreadyDecided,
  REASON_REQUIRED: MESSAGES.moderationReasonRequired,
  MESSAGE_REQUIRED: MESSAGES.moderationReasonRequired,
};

/** No suporte (A06): o motivo da equipa, e o pedido que mudou entretanto. */
const SUPPORT_BY_CODE: Record<string, string> = {
  REASON_REQUIRED: MESSAGES.supportReasonRequired,
  ALREADY_DECIDED: MESSAGES.supportOrderChanged,
  INVALID_TRANSITION: MESSAGES.supportCannotCancel,
};

/** Onde o erro aconteceu, quando o mesmo código tem textos diferentes. */
export type ErrorContext = 'order' | 'report' | 'moderation' | 'support';

const BY_CONTEXT: Record<ErrorContext, Record<string, string>> = {
  order: ORDER_BY_CODE,
  report: REPORT_BY_CODE,
  moderation: MODERATION_BY_CODE,
  support: SUPPORT_BY_CODE,
};

function lookup(table: Record<string, string>, key: string | undefined): string | undefined {
  return key !== undefined && Object.hasOwn(table, key) ? table[key] : undefined;
}

/** Traduz erros do Supabase Auth (código primeiro, depois mensagem). Nunca devolve texto técnico. */
export function translateAuthError(err: { message?: string; code?: string } | null): string {
  if (!err) return MESSAGES.generic;
  return lookup(AUTH_BY_CODE, err.code) ?? lookup(AUTH_BY_MESSAGE, err.message) ?? MESSAGES.generic;
}

/** Traduz os códigos de erro levantados pelas funções e triggers da base de dados. */
export function translateDbError(code: string, context?: ErrorContext): string {
  const own = context ? lookup(BY_CONTEXT[context], code) : undefined;
  return own ?? lookup(DB_BY_CODE, code) ?? MESSAGES.generic;
}

/** Verdadeiro se o código é um dos que a base de dados levanta (e que `translateDbError` conhece). */
export function isKnownDbCode(code: string | undefined): code is string {
  return lookup(DB_BY_CODE, code) !== undefined;
}
