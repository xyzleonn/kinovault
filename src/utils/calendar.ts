import type { AppLanguage, ReleaseEvent } from '../types/media';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/([,;])/g, '\\$1')
    .replace(/\r?\n/g, '\\n');
}

function formatIcsDate(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

function formatIcsDateTime(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function downloadCalendarEvent(event: ReleaseEvent, language: AppLanguage): void {
  const start = new Date(event.date);
  if (Number.isNaN(start.getTime())) return;

  const title = `${event.media.title} — ${event.label}`;
  const isAllDay = !event.isEpisode;
  const uid = `${event.id.replace(/[^a-zA-Z0-9._-]/g, '-')}-${start.getTime()}@kinovault`;
  const description = language === 'de'
    ? `${event.label}\nKinoVault Release-Kalender`
    : `${event.label}\nKinoVault release calendar`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KinoVault//Release Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsDateTime(new Date())}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    ...(isAllDay
      ? [
          `DTSTART;VALUE=DATE:${formatIcsDate(start)}`,
          `DTEND;VALUE=DATE:${formatIcsDate(addDays(start, 1))}`,
        ]
      : [
          `DTSTART:${formatIcsDateTime(start)}`,
          `DTEND:${formatIcsDateTime(
            new Date(start.getTime() + (event.media.runtimeMinutes ?? 45) * 60 * 1000),
          )}`,
        ]),
    ...(event.media.trailerUrl ? [`URL:${event.media.trailerUrl}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([`${lines.join('\r\n')}\r\n`], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `KinoVault-${event.media.title.replace(/[^a-zA-Z0-9äöüÄÖÜß]+/g, '-')}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Sofortiges Freigeben bricht den Download in manchen Browsern ab
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
