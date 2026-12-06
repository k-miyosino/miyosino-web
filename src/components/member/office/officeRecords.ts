import { OfficeOwnership, OfficeParking } from '@/types/office';

/**
 * 所有状況・駐車場の契約の登録・更新（OFFICE.md 0-7）の、画面で使う計算。
 * 決まりの正は office Worker（workers/api/_office-records.ts）。画面はボタンを出すかどうかと、選べる月を決めるだけ
 */

/** 今月 1 日（これより前の期間は、画面からは変えない） */
export function earliestEditable(today: string): string {
  return `${today.slice(0, 7)}-01`;
}

/** 'YYYY-MM' を「2026年12月」にする */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}年${m}月`;
}

/** from（'YYYY-MM'）から count か月分の月 */
export function monthsFrom(from: string, count: number): string[] {
  const [y, m] = from.split('-').map(Number);
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7)
  );
}

/** 選べる月。今月から count か月分に、今の値（過去の月など）があれば先頭に足す */
export function monthOptions(
  today: string,
  count: number,
  current?: string | null
): string[] {
  const months = monthsFrom(today.slice(0, 7), count);
  return current && !months.includes(current) ? [current, ...months] : months;
}

/** 駐車場の契約を、終える・直すボタンを出すか（無効の契約と、先月までに終わった契約は出さない） */
export function canEditParking(parking: OfficeParking, today: string): boolean {
  if (parking.status === '無効') return false;
  return !parking.endDate || parking.endDate >= earliestEditable(today);
}

/** 所有の記録の期間を直すボタンを出すか（取り消した記録と、先月までに終わった記録は出さない） */
export function canEditOwnership(
  ownership: OfficeOwnership,
  today: string
): boolean {
  const { startDate, endDate } = ownership;
  if (startDate && endDate && endDate < startDate) return false;
  return !endDate || endDate >= earliestEditable(today);
}

/** 月額の入力（半角・全角の数字）を数にする。数でなければ null */
export function parseFeeInput(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，円\s]/g, '');
  if (!/^\d{1,6}$/.test(normalized)) return null;
  return Number(normalized);
}

/** いちばん新しい契約の月額（新しい契約の月額の初めの値に使う。なければ空） */
export function latestFee(parkings: OfficeParking[] | null): string {
  const fee = parkings?.find((p) => p.fee !== null)?.fee;
  return fee === undefined || fee === null ? '' : String(fee);
}
