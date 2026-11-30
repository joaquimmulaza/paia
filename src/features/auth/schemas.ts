import { z } from 'zod';
import { normalizePhone } from '@/lib/phone';

const MSG = {
  email: 'Indica um email válido.',
  password: 'Pelo menos 8 caracteres.',
  passwordRequired: 'Indica a tua palavra-passe.',
  name: 'Escreve o teu nome completo.',
  tooLong: 'Demasiado longo.',
  phone: 'Indica um número angolano com 9 algarismos, a começar por 9.',
  terms: 'Tens de aceitar os Termos e a Política de privacidade.',
  affiliation: 'Escolhe o teu vínculo à UGS.',
  course: 'Indica o teu curso.',
  curricularYear: 'Indica o teu ano curricular.',
  shift: 'Indica o teu turno.',
  classGroup: 'Indica a tua turma.',
} as const;

const AFFILIATIONS = ['student', 'teacher', 'staff'] as const;
export type Affiliation = (typeof AFFILIATIONS)[number];

const email = z.string().trim().toLowerCase().email(MSG.email);

const academicText = (required: string, max: number) =>
  z.string().trim().min(1, required).max(max, MSG.tooLong);

const academicSchema = z.object({
  course: academicText(MSG.course, 80),
  curricularYear: academicText(MSG.curricularYear, 20),
  shift: academicText(MSG.shift, 20),
  classGroup: academicText(MSG.classGroup, 20),
});

export type Academic = z.infer<typeof academicSchema>;

/** Campos em bruto (antes de validar). Os dados académicos são validados só para estudantes. */
const signUpBase = z.object({
  fullName: z.string().trim().min(2, MSG.name).max(120, MSG.tooLong),
  email,
  phone: z
    .string()
    .trim()
    .refine((v) => normalizePhone(v) !== null, MSG.phone),
  password: z.string().min(8, MSG.password).max(72, 'No máximo 72 caracteres.'),
  affiliation: z.enum(AFFILIATIONS, { error: MSG.affiliation }),
  academic: z.unknown().optional(),
  // boolean + refine (e não literal) para não abortar o objeto e os outros erros aparecerem juntos.
  termsAccepted: z.boolean().refine((v): v is true => v === true, MSG.terms),
});

export const signUpSchema = signUpBase
  .superRefine((value, ctx) => {
    if (value.affiliation !== 'student') return;
    const raw = (
      typeof value.academic === 'object' && value.academic !== null ? value.academic : {}
    ) as Record<string, unknown>;
    const parsed = academicSchema.safeParse({
      course: raw.course ?? '',
      curricularYear: raw.curricularYear ?? '',
      shift: raw.shift ?? '',
      classGroup: raw.classGroup ?? '',
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: 'custom', message: issue.message, path: ['academic', ...issue.path] });
      }
    }
  })
  .transform((value) => {
    const { academic, phone, ...rest } = value;
    const out = { ...rest, phone: normalizePhone(phone) as string };
    if (value.affiliation !== 'student') return out;
    return { ...out, academic: academicSchema.parse(academic) };
  });

/** Resultado validado de `signUpSchema.parse`. Só estudantes têm `academic`. */
export type SignUpInput = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  affiliation: Affiliation;
  academic?: Academic;
  termsAccepted: true;
};

/** Valores do formulário (react-hook-form): `academic` está sempre presente, com strings. */
export type SignUpFormValues = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  affiliation: Affiliation;
  academic: Academic;
  termsAccepted: boolean;
};

export const signInSchema = z.object({
  email,
  password: z.string().min(1, MSG.passwordRequired),
});

export type SignInInput = z.infer<typeof signInSchema>;

/** K01b: pedir a ligação de recuperação. */
export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** K01c: palavra-passe nova (mesmas regras do K02). */
export const resetPasswordSchema = z.object({
  password: signUpBase.shape.password,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
