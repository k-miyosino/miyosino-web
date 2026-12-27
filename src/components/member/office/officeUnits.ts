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

/** 名前の表示。M_組合員の氏名（full_name）があればそれを、なければ表示から物件名を除いたもの */
export function personName(
  display: string,
  propertyName: string,
  fullName?: string
): string {
  return fullName?.trim() || memberName(display, propertyName);
}

/** 住戸の、いま所有している組合員の名前 */
export function ownerName(unit: OfficeUnit): string {
  return personName(unit.owner?.display ?? '', unit.name, unit.owner?.fullName);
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

/** 物件名（「01-101」）を号棟（「1」）と部屋（「101」）に分ける。形が違えば空 */
export function splitPropertyName(propertyName: string): {
  building: string;
  room: string;
} {
  const match = /^(\d+)-(\d+)$/.exec(propertyName);
  if (!match) return { building: '', room: '' };
  return { building: String(Number(match[1])), room: match[2] };
}

/** 駐車場の契約の絞り込みの条件（空の項目は絞らない） */
export interface ParkingQuery {
  /** 号棟（「1」。数字だけ） */
  building: string;
  /** 部屋の番号（「101」。ちょうど合うものだけ） */
  room: string;
  /** 契約者の氏名（一部が合えばよい。空白は無視する） */
  name: string;
}

export const EMPTY_PARKING_QUERY: ParkingQuery = {
  building: '',
  room: '',
  name: '',
};

/** 駐車場の契約の一覧の出し方（住戸の詳細から戻ったときに、同じ一覧を出すために親が持つ） */
export interface ParkingListState {
  filter: ParkingFilter;
  query: ParkingQuery;
}

export const INITIAL_PARKING_LIST: ParkingListState = {
  filter: 'current',
  query: EMPTY_PARKING_QUERY,
};

/** 絞り込みの条件のことば（「3号棟 101号室・氏名に「田中」」）。条件がなければ空 */
export function parkingQueryLabel(query: ParkingQuery): string {
  const place = [
    query.building && `${query.building}号棟`,
    query.room && `${query.room}号室`,
  ]
    .filter(Boolean)
    .join(' ');
  const name = query.name.trim();
  return [place, name && `氏名に「${name}」`].filter(Boolean).join('・');
}

/** 空白（全角も）を除き、全角の英数字を半角にする */
function normalize(text: string): string {
  return text
    .replace(/[\s　]/g, '')
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0xfee0)
    )
    .toLowerCase();
}

/** 駐車場の契約を、号棟・部屋・契約者の氏名（M_組合員の氏名と、表示の名前のどちらか）で絞る */
export function searchParkings<
  T extends { propertyName: string; member: string; fullName?: string },
>(parkings: T[], query: ParkingQuery): T[] {
  const building = normalize(query.building);
  const room = normalize(query.room);
  const name = normalize(query.name);
  return parkings.filter((p) => {
    const unit = splitPropertyName(p.propertyName);
    if (building && unit.building !== String(Number(building))) return false;
    if (room && unit.room !== room) return false;
    if (
      name &&
      !normalize(memberName(p.member, p.propertyName)).includes(name) &&
      !normalize(p.fullName ?? '').includes(name)
    )
      return false;
    return true;
  });
}

/**
 * 組合員の表示（「03-104則村」）を「3号棟 104号室 則村」の形にする。氏名（full_name）があれば名前はそれを使う。
 * 物件名が先頭になければ氏名か表示のまま。空なら空
 */
export function memberLabel(display: string, fullName?: string): string {
  const property = /^(\d{2}-\d{3,4})(?!\d)/.exec(display)?.[1];
  if (!property) return fullName?.trim() || display.trim();
  const { building, room } = splitPropertyName(property);
  const shown = memberName(display, property);
  const name = fullName?.trim() || (shown === display ? '' : shown);
  return `${building}号棟 ${room}号室 ${name}`.trim();
}

/** 所有状況の「組合員」が空で、ログイン名から補ったことを知らせることば */
export const MISSING_MEMBER_NOTE =
  '台帳の所有の記録で「組合員」が空です（ログイン名から名前を出しています）。kintone で組合員を選び直してください';

/** 部屋のボタンを並べる階の行（cells は横の位置 1, 2, … の順。その位置に部屋がなければ null） */
export interface RoomFloor {
  floor: string;
  cells: (OfficeUnit | null)[];
}

/**
 * 号棟の部屋を、建物の形に並べる（上の行が上の階）。部屋番号の 1 桁目（4 桁なら 2 桁目まで）が階、
 * 下 2 桁が横の位置。部屋番号がその形でないものが 1 つでもあれば null（並べ替えずにそのまま出す）
 */
export function roomFloors(units: OfficeUnit[]): RoomFloor[] | null {
  const parsed = units.map((unit) => {
    const match = /^(\d{1,2})(\d{2})$/.exec(unit.room);
    return match
      ? { unit, floor: String(Number(match[1])), position: Number(match[2]) }
      : null;
  });
  if (parsed.length === 0 || parsed.some((p) => p === null || p.position < 1))
    return null;
  const rooms = parsed as {
    unit: OfficeUnit;
    floor: string;
    position: number;
  }[];
  const width = Math.max(...rooms.map((r) => r.position));
  const floors = [...new Set(rooms.map((r) => r.floor))].sort(
    (a, b) => Number(b) - Number(a)
  );
  return floors.map((floor) => {
    const cells: (OfficeUnit | null)[] = Array.from(
      { length: width },
      () => null
    );
    for (const r of rooms)
      if (r.floor === floor) cells[r.position - 1] = r.unit;
    return { floor, cells };
  });
}
