// O rascunho da entrega (C08) e da proposta de local (C11b): o que o formulário guarda, a
// validação antes de enviar e a conversão para o JSON que a base valida.
import type { ProposalInput } from '@/features/orders/types';
import { customTimeToIso, isPast } from '@/lib/delivery-time';
import { MESSAGES } from '@/lib/errors';

/**
 * Um `ProposalInput` com a escolha de «Escolher outra hora»: `customTime` é `null` quando a hora
 * vem da lista (`preferredAt`, ou `null` = «O mais cedo possível»), e o «HH:MM» escrito (pode
 * estar vazio) quando a pessoa escolheu outra hora; nesse caso `preferredAt` fica `null`.
 */
export interface DeliveryDraft extends ProposalInput {
  customTime: string | null;
}

export type DeliveryField = 'building' | 'room' | 'meetingPoint' | 'preferredAt' | 'customTime';
export type DeliveryErrors = Partial<Record<DeliveryField, string>>;

/** A ordem dos campos no ecrã, para levar o foco ao primeiro erro. */
export const DELIVERY_FIELDS: readonly DeliveryField[] = [
  'building',
  'room',
  'meetingPoint',
  'preferredAt',
  'customTime',
];

export const LIMITS = { building: 40, room: 40, meetingPoint: 120, message: 280 } as const;

/** Por omissão: entrega na sala, o mais cedo possível. */
export function emptyDraft(): DeliveryDraft {
  return {
    mode: 'classroom',
    building: null,
    room: null,
    meetingPoint: null,
    preferredAt: null,
    message: null,
    customTime: null,
  };
}

const blank = (v: string | null) => (v ?? '').trim() === '';
const clean = (v: string | null) => (blank(v) ? null : (v as string).trim());

export function validateDraft(draft: DeliveryDraft, now: Date): DeliveryErrors {
  const errors: DeliveryErrors = {};
  if (draft.mode === 'classroom') {
    if (blank(draft.building)) errors.building = MESSAGES.buildingRequired;
    if (blank(draft.room)) errors.room = MESSAGES.roomRequired;
  }
  if (draft.mode === 'meeting_point' && blank(draft.meetingPoint)) {
    errors.meetingPoint = MESSAGES.meetingPointRequired;
  }
  if (draft.customTime !== null) {
    if (customTimeToIso(draft.customTime, now) === null) errors.customTime = MESSAGES.invalidTime;
  } else if (isPast(draft.preferredAt, now)) {
    errors.preferredAt = MESSAGES.invalidTime;
  }
  return errors;
}

/** Só os campos da modalidade escolhida, sem espaços à volta; texto vazio vai como `null`. */
export function toProposalInput(draft: DeliveryDraft, now: Date): ProposalInput {
  return {
    mode: draft.mode,
    building: draft.mode === 'classroom' ? clean(draft.building) : null,
    room: draft.mode === 'classroom' ? clean(draft.room) : null,
    meetingPoint: draft.mode === 'meeting_point' ? clean(draft.meetingPoint) : null,
    preferredAt:
      draft.customTime !== null ? customTimeToIso(draft.customTime, now) : draft.preferredAt,
    message: clean(draft.message),
  };
}
