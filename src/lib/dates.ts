// src/lib/dates.ts

/* Fechas de documentos de inventario. Todo se muestra en hora de Lima. */

const TIME_ZONE = 'America/Lima';

const DATE_FORMAT = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC', // "YYYY-MM-DD" ya es una fecha local: no se convierte
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
  timeZone: TIME_ZONE,
});

const DAY_IN_LIMA = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }); // en-CA → YYYY-MM-DD

/** "2026-12-06" → "06 dic. 2026" */
export const formatDocDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return date;
  return DATE_FORMAT.format(new Date(Date.UTC(year, month - 1, day)));
};

/** ISO → "06 dic. 2026, 10:35 a. m." (hora de Lima) */
export const formatDateTime = (iso: string) => DATE_TIME_FORMAT.format(new Date(iso));

/** Hoy en Lima como "YYYY-MM-DD" */
export const todayInLima = () => DAY_IN_LIMA.format(new Date());