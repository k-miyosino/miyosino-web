/**
 * 事務員専用ページ（office Worker）の、kintone に頼らない計算。テストしやすいように分けている。
 *
 * 住戸は請求アプリ（union-dues-manager）の M_物件、所有者は M_組合員物件所有状況を読む（OFFICE.md 4 章）。
 * フィールドコードは union-dues-manager の kintone/definitions に合わせる。
 */

interface KintoneField<T> {
  value: T;
}

/** M_物件のレコード（使うフィールドだけ） */
export interface PropertyRecord {
  $id: KintoneField<string>;
  property_name: KintoneField<string>; // '01-101'
  building: KintoneField<string>; // 号棟（M_棟のルックアップ）
  room_number: KintoneField<string>;
}

/** M_組合員物件所有状況のレコード（使うフィールドだけ） */
export interface OwnershipRecord {
  $id: KintoneField<string>;
  property: KintoneField<string>; // 物件名（M_物件のルックアップ）
  member: KintoneField<string>; // 組合員の表示（M_組合員のルックアップ）
  start_date: KintoneField<string | null>; // 'YYYY-MM-DD'
  end_date: KintoneField<string | null>;
  user: KintoneField<{ code: string; name: string }[]>;
}

export interface UnitOwner {
  /** M_組合員の表示（物件名＋名前） */
  display: string;
  /** Kintone ユーザーのコード（ログイン名） */
  userCode: string;
  startDate: string | null;
  /** M_組合員の氏名（入っていなければ空） */
  fullName: string;
  /** 所有状況の「組合員」が空で、ログイン名から M_組合員の表示を補ったもの（台帳の直しが要る） */
  memberMissing: boolean;
}

export interface Unit {
  id: string;
  /** 物件名（'01-101'） */
  name: string;
  building: string;
  room: string;
  /** 今日の時点で所有中の組合員。いなければ null */
  owner: UnitOwner | null;
  /** 今日の時点で所有中の記録が 2 件以上ある（台帳の誤り。画面で知らせる） */
  ownerConflict: boolean;
}

/** M_組合員のレコード（名前を出すのに使うフィールドだけ） */
export interface MemberRecord {
  display: KintoneField<string>;
  user: KintoneField<{ code: string; name: string }[]>;
  status?: KintoneField<string>; // 有効・無効
  full_name?: KintoneField<string>; // 氏名（例: 則村 太郎）
}

/** M_組合員の引き当て: ログイン名 → 表示（「組合員」が空の所有状況を補う）と、表示 → 氏名 */
export interface MemberIndex {
  displayByUser: Map<string, string>;
  fullNameByDisplay: Map<string, string>;
}

export function emptyMemberIndex(): MemberIndex {
  return { displayByUser: new Map(), fullNameByDisplay: new Map() };
}

/** M_組合員から引き当てを作る。同じログイン名が複数あれば、有効なものを先にする */
export function indexMembers(members: MemberRecord[]): MemberIndex {
  const index = emptyMemberIndex();
  const ordered = [...members].sort(
    (a, b) => Number(b.status?.value === '有効') - Number(a.status?.value === '有効')
  );
  for (const m of ordered) {
    const display = m.display.value;
    const code = m.user.value[0]?.code;
    if (code && display && !index.displayByUser.has(code)) index.displayByUser.set(code, display);
    const fullName = m.full_name?.value?.trim().replace(/\s+/gu, ' ');
    if (display && fullName) index.fullNameByDisplay.set(display, fullName);
  }
  return index;
}

/** 組合員の表示の、M_組合員の氏名（入っていなければ空） */
function fullNameOf(display: string, members: MemberIndex): string {
  return members.fullNameByDisplay.get(display) ?? '';
}

/** 所有状況の組合員の表示と氏名。「組合員」が空なら、ログイン名から M_組合員の表示を補う */
function ownershipMember(
  ownership: OwnershipRecord,
  members: MemberIndex
): { member: string; fullName: string; memberMissing: boolean } {
  const own = ownership.member.value.trim();
  const code = ownership.user.value[0]?.code ?? '';
  const member = own || (members.displayByUser.get(code) ?? '');
  return { member, fullName: fullNameOf(member, members), memberMissing: !own };
}

/** その日に所有中か（開始日 ≤ その日 ≤ 終了日。開始日・終了日が空なら、その側は限りなし） */
export function isOwnedOn(ownership: OwnershipRecord, date: string): boolean {
  const start = ownership.start_date.value;
  const end = ownership.end_date.value;
  return (!start || start <= date) && (!end || date <= end);
}

/** 住戸の一覧に、その日に所有中の組合員を付ける。物件名の順に並べる */
export function buildUnits(
  properties: PropertyRecord[],
  ownerships: OwnershipRecord[],
  date: string,
  members: MemberIndex = emptyMemberIndex()
): Unit[] {
  const ownedByProperty = new Map<string, OwnershipRecord[]>();
  for (const ownership of ownerships) {
    if (!isOwnedOn(ownership, date)) continue;
    const key = ownership.property.value;
    const list = ownedByProperty.get(key) ?? [];
    list.push(ownership);
    ownedByProperty.set(key, list);
  }

  return properties
    .map((property) => {
      const owned = ownedByProperty.get(property.property_name.value) ?? [];
      const first = owned[0];
      return {
        id: property.$id.value,
        name: property.property_name.value,
        building: property.building.value,
        room: property.room_number.value,
        owner: first ? toUnitOwner(first, members) : null,
        ownerConflict: owned.length > 1,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }));
}

function toUnitOwner(ownership: OwnershipRecord, members: MemberIndex): UnitOwner {
  const { member, fullName, memberMissing } = ownershipMember(ownership, members);
  return {
    display: member,
    fullName,
    userCode: ownership.user.value[0]?.code ?? '',
    startDate: ownership.start_date.value,
    memberMissing,
  };
}

/** 日本時間の今日（'YYYY-MM-DD'） */
export function todayJst(now: number = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// ---- 住戸の詳細・駐車場の契約（見るだけ。OFFICE.md 0-5） ----

/** M_物件のレコード（詳細で使うフィールド） */
export interface PropertyDetailRecord extends PropertyRecord {
  management_fee?: KintoneField<string>;
  repair_reserve_fee?: KintoneField<string>;
}

/** M_組合員物件所有状況のレコード（詳細で使うフィールド） */
export interface OwnershipDetailRecord extends OwnershipRecord {
  status?: KintoneField<string>; // 所有中・所有前・譲渡済
  management_fee?: KintoneField<string>;
  repair_reserve_fee?: KintoneField<string>;
}

/** M_組合員駐車場契約のレコード（使うフィールドだけ） */
export interface ParkingRecord {
  $id: KintoneField<string>;
  member: KintoneField<string>; // 組合員の表示（M_組合員のルックアップ。物件名＋名前）
  user: KintoneField<{ code: string; name: string }[]>;
  start_date: KintoneField<string | null>;
  end_date: KintoneField<string | null>;
  parking_fee?: KintoneField<string>;
  status?: KintoneField<string>; // 有効・無効
}

export interface OwnershipView {
  id: string;
  /** M_組合員の表示（物件名＋名前） */
  member: string;
  /** M_組合員の氏名（入っていなければ空） */
  fullName: string;
  /** 「組合員」が空で、ログイン名から M_組合員の表示を補ったもの（台帳の直しが要る） */
  memberMissing: boolean;
  userCode: string;
  startDate: string | null;
  endDate: string | null;
  status: string;
  managementFee: number | null;
  repairReserveFee: number | null;
  /** その日に所有中か */
  current: boolean;
}

export interface ParkingView {
  id: string;
  /** M_組合員の表示（物件名＋名前） */
  member: string;
  /** M_組合員の氏名（入っていなければ空） */
  fullName: string;
  /** 組合員の表示の先頭から取った物件名（取れなければ空） */
  propertyName: string;
  userCode: string;
  startDate: string | null;
  endDate: string | null;
  fee: number | null;
  status: string;
  /** その日に続いている有効な契約か（状況が「無効」なら false） */
  current: boolean;
}

export interface UnitDetail {
  date: string;
  unit: {
    id: string;
    name: string;
    building: string;
    room: string;
    /** M_物件の月額（所有状況の月額が空のときの目安） */
    managementFee: number | null;
    repairReserveFee: number | null;
  };
  /** その住戸の所有の記録（新しい順） */
  ownerships: OwnershipView[];
  /** その住戸の組合員の駐車場の契約（新しい順）。駐車場契約のアプリを設定していなければ null */
  parkings: ParkingView[] | null;
}

/** kintone の数値（文字列）を数に。空や数でなければ null */
function toNumber(field: KintoneField<string> | undefined): number | null {
  const raw = field?.value;
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** 期間がその日を含むか（開始日・終了日が空なら、その側は限りなし） */
function coversDate(start: string | null, end: string | null, date: string): boolean {
  return (!start || start <= date) && (!end || date <= end);
}

const PROPERTY_PREFIX = /^(\d{2}-\d{3,4})(?!\d)/;

/** 組合員の表示（`01-101田中 太郎`）の先頭の物件名。取れなければ空 */
export function propertyOfDisplay(display: string): string {
  return PROPERTY_PREFIX.exec(display)?.[1] ?? '';
}

/** 新しい順（開始日の遅い順。開始日が同じならレコード番号の大きい順） */
function newestFirst<T extends { startDate: string | null; id: string }>(a: T, b: T): number {
  const byStart = (b.startDate ?? '').localeCompare(a.startDate ?? '');
  return byStart !== 0 ? byStart : Number(b.id) - Number(a.id);
}

export function toOwnershipView(
  record: OwnershipDetailRecord,
  date: string,
  members: MemberIndex = emptyMemberIndex()
): OwnershipView {
  return {
    id: record.$id.value,
    ...ownershipMember(record, members),
    userCode: record.user.value[0]?.code ?? '',
    startDate: record.start_date.value,
    endDate: record.end_date.value,
    status: record.status?.value ?? '',
    managementFee: toNumber(record.management_fee),
    repairReserveFee: toNumber(record.repair_reserve_fee),
    current: isOwnedOn(record, date),
  };
}

export function toParkingView(
  record: ParkingRecord,
  date: string,
  members: MemberIndex = emptyMemberIndex()
): ParkingView {
  const status = record.status?.value ?? '';
  return {
    id: record.$id.value,
    member: record.member.value,
    fullName: fullNameOf(record.member.value, members),
    propertyName: propertyOfDisplay(record.member.value),
    userCode: record.user.value[0]?.code ?? '',
    startDate: record.start_date.value,
    endDate: record.end_date.value,
    fee: toNumber(record.parking_fee),
    status,
    current: status !== '無効' && coversDate(record.start_date.value, record.end_date.value, date),
  };
}

/** 駐車場の契約を、住戸（物件名）の順、同じ住戸は新しい順に並べる */
export function buildParkings(
  records: ParkingRecord[],
  date: string,
  members: MemberIndex = emptyMemberIndex()
): ParkingView[] {
  return records
    .map((r) => toParkingView(r, date, members))
    .sort((a, b) => a.propertyName.localeCompare(b.propertyName, 'ja', { numeric: true }) || newestFirst(a, b));
}

/**
 * 住戸の詳細を組み立てる。
 * 駐車場の契約は、その住戸の所有の記録にあるログイン名か、組合員の表示の先頭がその物件名のものを拾う
 */
export function buildUnitDetail(
  property: PropertyDetailRecord,
  ownerships: OwnershipDetailRecord[],
  parkings: ParkingRecord[] | null,
  date: string,
  members: MemberIndex = emptyMemberIndex()
): UnitDetail {
  const name = property.property_name.value;
  const own = ownerships.filter((o) => o.property.value === name);
  const userCodes = new Set(own.map((o) => o.user.value[0]?.code).filter((c): c is string => !!c));
  return {
    date,
    unit: {
      id: property.$id.value,
      name,
      building: property.building.value,
      room: property.room_number.value,
      managementFee: toNumber(property.management_fee),
      repairReserveFee: toNumber(property.repair_reserve_fee),
    },
    ownerships: own.map((o) => toOwnershipView(o, date, members)).sort(newestFirst),
    parkings:
      parkings === null
        ? null
        : parkings
            .filter(
              (p) =>
                propertyOfDisplay(p.member.value) === name || userCodes.has(p.user.value[0]?.code ?? '')
            )
            .map((p) => toParkingView(p, date, members))
            .sort(newestFirst),
  };
}
