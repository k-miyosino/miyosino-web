import { OfficeUnit } from '@/types/office';

export interface BuildingGroup {
  building: string;
  units: OfficeUnit[];
  /** 所有中の組合員がいない住戸の数 */
  vacantCount: number;
  /** 所有中の記録が重なっている住戸の数（台帳の誤り） */
  conflictCount: number;
}

/** 住戸を号棟ごとにまとめる（号棟は数字として並べる。住戸の順は受け取った順のまま） */
export function groupUnitsByBuilding(units: OfficeUnit[]): BuildingGroup[] {
  const groups = new Map<string, OfficeUnit[]>();
  for (const unit of units) {
    const list = groups.get(unit.building) ?? [];
    list.push(unit);
    groups.set(unit.building, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'ja', { numeric: true }))
    .map(([building, list]) => ({
      building,
      units: list,
      vacantCount: list.filter((u) => !u.owner).length,
      conflictCount: list.filter((u) => u.ownerConflict).length,
    }));
}

/** 組合員の表示（「01-101田中 太郎」「01-101 山田」）から、先頭の物件名（とその後の空白）を除いた名前 */
export function memberName(display: string, propertyName: string): string {
  if (!propertyName || !display.startsWith(propertyName)) return display;
  return display.slice(propertyName.length).trimStart() || display;
}

/** 住戸の、いま所有している組合員の名前 */
export function ownerName(unit: OfficeUnit): string {
  return memberName(unit.owner?.display ?? '', unit.name);
}

/** 期間の表示（「2020-04-01 〜 2026-03-31」。終了日が空なら「2020-04-01 〜」、取り消した記録は「（取り消したもの）」） */
export function formatPeriod(start: string | null, end: string | null): string {
  // 取り消した記録は、終了日を開始日の前日にして期間を空にしている
  if (start && end && end < start) return '（取り消したもの）';
  return `${start ?? '（開始日なし）'} 〜 ${end ?? ''}`.trimEnd();
}

/** 金額の表示（「12,000 円」。空なら「—」） */
export function formatYen(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('ja-JP')} 円`;
}

export type ParkingFilter = 'current' | 'all';

/** 駐車場の契約を、今続いているものだけ（current）か、すべて（all）に絞る */
export function filterParkings<T extends { current: boolean }>(
  parkings: T[],
  filter: ParkingFilter
): T[] {
  return filter === 'current' ? parkings.filter((p) => p.current) : parkings;
}

/** 駐車場の契約の、いまの状態のことば（契約中・無効・終了・開始前） */
export function parkingStateLabel(
  parking: { current: boolean; status: string; endDate: string | null },
  date: string
): string {
  if (parking.current) return '契約中';
  if (parking.status === '無効') return '無効';
  return parking.endDate && parking.endDate < date ? '終了' : '開始前';
}
