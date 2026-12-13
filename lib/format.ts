import type { Language } from "./translations.ts";

const locale = (lang: Language) => (lang === "vi" ? "vi-VN" : "en-US");

export const formatUsd = (n: number, lang: Language): string =>
  `${n.toLocaleString(locale(lang), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USD`;

export const formatVnd = (n: number, lang: Language): string =>
  `${n.toLocaleString(locale(lang), { maximumFractionDigits: 0 })} VND`;

const two = (n: number) => String(n).padStart(2, "0");

function parts(date: Date, lang: Language) {
  const [day, month] = [two(date.getDate()), two(date.getMonth() + 1)];
  return {
    date: lang === "vi" ? `${day}/${month}` : `${month}/${day}`,
    minutes: `${two(date.getHours())}:${two(date.getMinutes())}`,
    seconds: two(date.getSeconds()),
  };
}

/** "13/12 10:42" */
export function formatDateTime(iso: string, lang: Language): string {
  const p = parts(new Date(iso), lang);
  return `${p.date} ${p.minutes}`;
}

/** Cùng ngày "10:42:05", khác ngày "12/12 16:20:11". */
export function formatStepTime(
  iso: string,
  lang: Language,
  now: Date = new Date()
): string {
  const at = new Date(iso);
  const p = parts(at, lang);
  const time = `${p.minutes}:${p.seconds}`;
  return at.toDateString() === now.toDateString() ? time : `${p.date} ${time}`;
}

export const parseVnd = (text: string): number =>
  Number(text.replace(/\D/g, ""));

/** Vị trí con trỏ ngay sau chữ số thứ digitsBefore. */
export function caretAfterFormat(
  formatted: string,
  digitsBefore: number
): number {
  let position = 0;
  for (let seen = 0; seen < digitsBefore && position < formatted.length; position++)
    if (/\d/.test(formatted[position])) seen++;
  return position;
}
