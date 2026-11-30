// Ecrãs C08 e C11b: a modalidade de entrega (ModalidadeEntrega, p-mode), os campos do local,
// «Quando?» e as observações (checkout) ou a mensagem (proposta de local).
import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  controlClass,
  describe,
  FieldError,
  fieldClass,
  hintClass,
} from '@/features/seller/components/form-ui';
import type { DeliveryMode } from '@/features/orders/types';
import { timeOptions } from '@/lib/delivery-time';
import { cn } from '@/lib/utils';
import { LIMITS, type DeliveryDraft, type DeliveryErrors } from '../delivery';

export interface ModeOption {
  value: DeliveryMode;
  title: string;
  description: string;
}

const MODES: ReadonlyArray<ModeOption> = [
  {
    value: 'classroom',
    title: 'Entrega na sala',
    description: 'O vendedor leva à tua sala de aula.',
  },
  {
    value: 'meeting_point',
    title: 'Ponto de encontro',
    description: 'Escreves onde queres encontrar o vendedor.',
  },
  {
    value: 'arrange',
    title: 'Combinar com o vendedor',
    description: 'Combinam depois de ele aceitar o pedido.',
  },
];

/** O valor do `<select>` para «Escolher outra hora» e para «O mais cedo possível». */
const CUSTOM = 'outra';
const ASAP = '';

const labelClass = 'font-display text-label font-bold text-ink uppercase';
const optional = (
  <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
    {' '}
    (opcional)
  </span>
);
const inputClass = cn(controlClass, 'min-h-[52px] aria-invalid:border-danger');

type DeliveryFieldsProps = {
  value: DeliveryDraft;
  onChange: (next: DeliveryDraft) => void;
  errors: DeliveryErrors;
  /** As meias-horas de «Quando?» contam a partir daqui (Luanda). */
  now: Date;
  /** O título das modalidades. Por omissão, «Como queres receber?». */
  legend?: string;
  /**
   * As modalidades oferecidas. Por omissão, as três no checkout e só sala e ponto de encontro
   * numa proposta (C11b): uma proposta de local tem sempre um local.
   */
  modes?: ReadonlyArray<ModeOption>;
} & ({ withNotes: true; withMessage?: never } | { withMessage: true; withNotes?: never });

export function DeliveryFields({
  value,
  onChange,
  errors,
  now,
  withNotes,
  legend = 'Como queres receber?',
  modes,
}: DeliveryFieldsProps) {
  const modeOptions = modes ?? (withNotes ? MODES : MODES.filter((m) => m.value !== 'arrange'));
  const id = useId();
  const ids = {
    mode: `${id}-mode`,
    building: `${id}-building`,
    room: `${id}-room`,
    meetingPoint: `${id}-meeting`,
    meetingHint: `${id}-meeting-hint`,
    when: `${id}-when`,
    whenHint: `${id}-when-hint`,
    time: `${id}-time`,
    text: `${id}-text`,
    err: (f: string) => `${id}-${f}-error`,
  };
  const set = (patch: Partial<DeliveryDraft>) => onChange({ ...value, ...patch });

  const options = timeOptions(now);
  const custom = value.customTime !== null;
  // Uma meia-hora que já saiu da lista continua escolhida até ser validada.
  const listed = options.some((o) => o.value === value.preferredAt);
  const selectValue = custom ? CUSTOM : (value.preferredAt ?? ASAP);

  function onWhen(v: string) {
    if (v === CUSTOM) set({ customTime: '', preferredAt: null });
    else set({ customTime: null, preferredAt: v === ASAP ? null : v });
  }

  const textField = withNotes
    ? { label: 'Observações', placeholder: 'Ex.: estou na fila do meio, perto da janela.' }
    : { label: 'Mensagem', placeholder: undefined };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <p id={ids.mode} className={cn(labelClass, 'm-0')}>
          {legend}
        </p>
        <RadioGroup
          aria-labelledby={ids.mode}
          value={value.mode}
          onValueChange={(mode) => set({ mode: mode as DeliveryMode })}
        >
          {modeOptions.map((m) => (
            <RadioGroupItem
              key={m.value}
              variant="card"
              value={m.value}
              title={m.title}
              description={m.description}
            />
          ))}
        </RadioGroup>
      </div>

      {value.mode === 'classroom' && (
        <div className="grid grid-cols-2 gap-3">
          <div className={fieldClass}>
            <label htmlFor={ids.building} className={labelClass}>
              Bloco
            </label>
            <input
              id={ids.building}
              className={inputClass}
              maxLength={LIMITS.building}
              autoComplete="off"
              value={value.building ?? ''}
              onChange={(e) => set({ building: e.target.value })}
              aria-invalid={errors.building ? true : undefined}
              aria-describedby={describe(errors.building && ids.err('building'))}
            />
            {errors.building && <FieldError id={ids.err('building')}>{errors.building}</FieldError>}
          </div>
          <div className={fieldClass}>
            <label htmlFor={ids.room} className={labelClass}>
              Sala
            </label>
            <input
              id={ids.room}
              className={inputClass}
              maxLength={LIMITS.room}
              autoComplete="off"
              value={value.room ?? ''}
              onChange={(e) => set({ room: e.target.value })}
              aria-invalid={errors.room ? true : undefined}
              aria-describedby={describe(errors.room && ids.err('room'))}
            />
            {errors.room && <FieldError id={ids.err('room')}>{errors.room}</FieldError>}
          </div>
        </div>
      )}

      {value.mode === 'meeting_point' && (
        <div className={fieldClass}>
          <label htmlFor={ids.meetingPoint} className={labelClass}>
            Onde?
          </label>
          <input
            id={ids.meetingPoint}
            className={inputClass}
            maxLength={LIMITS.meetingPoint}
            value={value.meetingPoint ?? ''}
            onChange={(e) => set({ meetingPoint: e.target.value })}
            aria-invalid={errors.meetingPoint ? true : undefined}
            aria-describedby={describe(
              errors.meetingPoint && ids.err('meetingPoint'),
              ids.meetingHint,
            )}
          />
          {errors.meetingPoint && (
            <FieldError id={ids.err('meetingPoint')}>{errors.meetingPoint}</FieldError>
          )}
          <p id={ids.meetingHint} className={hintClass}>
            Descreve um sítio fácil de encontrar dentro da universidade.
          </p>
        </div>
      )}

      <div className={fieldClass}>
        <label htmlFor={ids.when} className={labelClass}>
          Quando?{optional}
        </label>
        <div className="relative">
          <select
            id={ids.when}
            className={cn(inputClass, 'cursor-pointer appearance-none pr-11')}
            value={selectValue}
            onChange={(e) => onWhen(e.target.value)}
            aria-invalid={errors.preferredAt ? true : undefined}
            aria-describedby={describe(
              errors.preferredAt && ids.err('preferredAt'),
              custom && ids.whenHint,
            )}
          >
            {options.map((o) => (
              <option key={o.value ?? ASAP} value={o.value ?? ASAP}>
                {o.label}
              </option>
            ))}
            {!custom && !listed && value.preferredAt !== null && (
              // Escolhida antes, já não está entre as próximas: fica visível até ser corrigida.
              <option value={value.preferredAt}>A hora escolhida</option>
            )}
            <option value={CUSTOM}>Escolher outra hora</option>
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-ink"
          />
        </div>
        {errors.preferredAt && (
          <FieldError id={ids.err('preferredAt')}>{errors.preferredAt}</FieldError>
        )}
        {custom && (
          <p id={ids.whenHint} className={hintClass}>
            Mostramos as próximas 6 meias-horas, a partir de 30 minutos depois de agora.
          </p>
        )}
      </div>

      {custom && (
        <div className={fieldClass}>
          <label htmlFor={ids.time} className={labelClass}>
            Hora, hoje
          </label>
          <input
            id={ids.time}
            type="time"
            className={inputClass}
            value={value.customTime ?? ''}
            onChange={(e) => set({ customTime: e.target.value })}
            aria-invalid={errors.customTime ? true : undefined}
            aria-describedby={describe(errors.customTime && ids.err('customTime'))}
          />
          {errors.customTime && (
            <FieldError id={ids.err('customTime')}>{errors.customTime}</FieldError>
          )}
        </div>
      )}

      <div className={fieldClass}>
        <label htmlFor={ids.text} className={labelClass}>
          {textField.label}
          {optional}
        </label>
        <textarea
          id={ids.text}
          className={cn(controlClass, 'min-h-20 resize-y')}
          maxLength={LIMITS.message}
          placeholder={textField.placeholder}
          value={value.message ?? ''}
          onChange={(e) => set({ message: e.target.value })}
        />
      </div>
    </div>
  );
}
