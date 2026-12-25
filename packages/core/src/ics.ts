import { addDays } from './dates';
import type { Reminder } from './reminders';

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
const plain = (d: string) => d.replaceAll('-', '');

/** A calendar file, so the phone's own Calendar does the reminding, even with the app closed. */
export function remindersIcs(list: Reminder[], stamp: string): string {
  const events = list.flatMap((r, i) => [
    'BEGIN:VEVENT', `UID:olw-${plain(r.date)}-${i}@ourlittleworld`, `DTSTAMP:${plain(stamp)}T000000Z`, `DTSTART;VALUE=DATE:${plain(r.date)}`, `DTEND;VALUE=DATE:${plain(addDays(r.date, 1))}`,
    `SUMMARY:${esc(`${r.title}: ${r.body}`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', `TRIGGER:PT${r.hour}H`, 'END:VALARM', 'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Our Little World//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
