export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/** 曜日（0 が日曜）の文字の色 */
export function weekdayColor(day: number): string {
  if (day === 0) return 'text-red-700';
  if (day === 6) return 'text-blue-700';
  return 'text-gray-900';
}
