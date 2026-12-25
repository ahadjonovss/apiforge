const INTL_LOCALE: Record<string, string> = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-GB' }

function intlLocale(locale: string): string {
  return INTL_LOCALE[locale] ?? 'en-GB'
}

export function formatDateTime(value: number | null, locale = 'uz'): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function formatDate(value: number | null, locale: string): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}
