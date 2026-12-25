const DATE_FORMAT = new Intl.DateTimeFormat('uz-UZ', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDateTime(value: number | null): string {
  if (!value) return '—'
  return DATE_FORMAT.format(new Date(value))
}

const INTL_LOCALE: Record<string, string> = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-GB' }

export function formatDate(value: number | null, locale: string): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(INTL_LOCALE[locale] ?? 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}
