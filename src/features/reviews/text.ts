// Textos das avaliações (K05, C04b, X04).

const DAY = 86_400_000;

/** «hoje», «há 2 dias», «há 1 semana», «há 3 meses», «há mais de um ano» (C04b). */
export function reviewAgo(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / DAY);
  if (days < 1) return 'hoje';
  if (days < 7) return days === 1 ? 'há 1 dia' : `há ${days} dias`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return weeks === 1 ? 'há 1 semana' : `há ${weeks} semanas`;
  }
  if (days < 365) {
    const months = Math.floor(days / 30);
    return months === 1 ? 'há 1 mês' : `há ${months} meses`;
  }
  return 'há mais de um ano';
}

/** As legendas da nota (K05; 2 e 3 aprovadas na X04). */
export const RATING_LABELS = ['Muito mau', 'Mau', 'Razoável', 'Bom', 'Excelente'] as const;

/** «4 de 5 · Bom». */
export function ratingText(rating: number): string {
  return `${rating} de 5 · ${RATING_LABELS[rating - 1] ?? ''}`;
}

const untilFormat = new Intl.DateTimeFormat('pt-AO', {
  timeZone: 'Africa/Luanda',
  day: 'numeric',
  month: 'long',
});

/** «Até 31 de dezembro (30 dias depois da conclusão).» (C14). */
export function reviewUntil(deadline: string): string {
  return `Até ${untilFormat.format(new Date(deadline))} (30 dias depois da conclusão).`;
}
