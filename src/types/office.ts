/** 事務員のページ（/ops/office/）で office Worker から受け取るデータ（workers/api/office.ts・_office.ts と合わせる） */

export interface OfficeMe {
  code: string;
  name: string;
}

export interface OfficeUnitOwner {
  /** M_組合員の表示（物件名＋名前） */
  display: string;
  /** Kintone ユーザーのコード（ログイン名） */
  userCode: string;
  startDate: string | null;
  /** M_組合員の氏名（入っていなければ空。古い Worker からは来ない） */
  fullName?: string;
  /** 所有状況の「組合員」が空で、ログイン名から M_組合員の表示を補ったもの（台帳の直しが要る） */
  memberMissing?: boolean;
}

export interface OfficeUnit {
  id: string;
  /** 物件名（'01-101'） */
  name: string;
  building: string;
  room: string;
  owner: OfficeUnitOwner | null;
  /** 同じ日に所有中の記録が 2 件以上ある（台帳の誤り） */
  ownerConflict: boolean;
}

export interface OfficeUnits {
  /** 所有中かを判定した日（日本時間 'YYYY-MM-DD'） */
  date: string;
  units: OfficeUnit[];
}

/** 所有の記録 1 件（workers/api/_office.ts の OwnershipView と合わせる） */
export interface OfficeOwnership {
  id: string;
  /** M_組合員の表示（物件名＋名前） */
  member: string;
  /** M_組合員の氏名（入っていなければ空。古い Worker からは来ない） */
  fullName?: string;
  /** 所有状況の「組合員」が空で、ログイン名から M_組合員の表示を補ったもの（台帳の直しが要る） */
  memberMissing?: boolean;
  userCode: string;
  startDate: string | null;
  endDate: string | null;
  /** 所有中・所有前・譲渡済 */
  status: string;
  managementFee: number | null;
  repairReserveFee: number | null;
  /** 今日の時点で所有中か */
  current: boolean;
}

/** 駐車場の契約 1 件（workers/api/_office.ts の ParkingView と合わせる） */
export interface OfficeParking {
  id: string;
  /** M_組合員の表示（物件名＋名前） */
  member: string;
  /** M_組合員の氏名（入っていなければ空。古い Worker からは来ない） */
  fullName?: string;
  /** 組合員の表示の先頭の物件名（取れなければ空） */
  propertyName: string;
  userCode: string;
  startDate: string | null;
  endDate: string | null;
  fee: number | null;
  /** 有効・無効 */
  status: string;
  /** 今日の時点で続いている有効な契約か */
  current: boolean;
}

/** 住戸の詳細（GET /office/units/:物件名） */
export interface OfficeUnitDetail {
  date: string;
  unit: {
    id: string;
    name: string;
    building: string;
    room: string;
    managementFee: number | null;
    repairReserveFee: number | null;
  };
  /** 新しい順 */
  ownerships: OfficeOwnership[];
  /** 新しい順。駐車場契約のアプリを設定していなければ null */
  parkings: OfficeParking[] | null;
}

/** 駐車場の契約の一覧（GET /office/parking） */
export interface OfficeParkingList {
  date: string;
  /** 駐車場契約のアプリを設定しているか */
  available: boolean;
  parkings: OfficeParking[];
}

/** 所有状況・駐車場の契約の登録・更新（workers/api/_office-records.ts の RECORD_TYPES と合わせる） */
export type OfficeRecordType =
  '駐車場の登録' | '駐車場の終了' | '駐車場の変更' | '所有期間の変更';

/** 所有状況・駐車場の契約の登録・更新で送る内容（POST /office/records・/office/records/preview） */
export type OfficeRecordInput =
  | {
      type: '駐車場の登録';
      submitKey: string;
      propertyName: string;
      /** 'YYYY-MM'（その月の 1 日から） */
      startMonth: string;
      fee: number;
    }
  | {
      type: '駐車場の終了';
      submitKey: string;
      propertyName: string;
      parkingId: string;
      /** 'YYYY-MM'（その月の末日まで） */
      endMonth: string;
    }
  | {
      type: '駐車場の変更';
      submitKey: string;
      propertyName: string;
      parkingId: string;
      startMonth: string;
      /** '' なら終了日なし（続く） */
      endMonth: string;
      fee: number;
    }
  | {
      type: '所有期間の変更';
      submitKey: string;
      propertyName: string;
      ownershipId: string;
      startDate: string;
      /** '' なら終了日なし（続く） */
      endDate: string;
    };

export type OfficeLedgerType = '名義変更' | '氏名の変更' | '所有者の登録';

/** 台帳の更新で送る内容（workers/api/_office-ledger.ts の parseLedgerInput が受け取る形） */
export interface OfficeLedgerInput {
  type: OfficeLedgerType;
  submitKey: string;
  propertyName: string;
  newName: string;
  newLogin?: string;
  switchDate?: string;
  transferDate?: string;
}

export interface OfficeLedgerProration {
  daysInMonth: number;
  oldDays: number;
  newDays: number;
  monthlyFee: number;
  oldAmount: number;
  newAmount: number;
}

/** 確認画面に出す「台帳がこう変わります」（POST /office/ledger/preview） */
export interface OfficeLedgerPreview {
  summary: string[];
  warnings: string[];
  notices: string[];
  proration: OfficeLedgerProration | null;
}

/** 台帳に反映したあとの結果（POST /office/ledger） */
export interface OfficeLedgerResult {
  logId: string;
  duplicate: boolean;
  summary?: string[];
  notices?: string[];
}

/** 台帳の更新記録（workers/api/_office-ledger.ts の LogView と合わせる） */
export interface OfficeLedgerLog {
  id: string;
  type: string;
  status: string;
  propertyName: string;
  oldMember: string;
  newName: string;
  newLogin: string;
  switchDate: string;
  transferDate: string;
  enteredBy: string;
  enteredAt: string;
  canceledBy: string;
  canceledAt: string;
  /** 何をしたかの説明（所有状況・駐車場の契約の登録・更新。なければ空） */
  detail?: string[];
}

// ---- 来客用・臨時駐車場の予約（OFFICE.md 0-9。workers/api/_office-parking.ts と合わせる） ----

/** M_駐車区画（地図の位置は buildingLayout.ts と同じ横 870・縦 612 の座標。なければ null） */
export interface ParkingSection {
  section: string;
  order: number;
  map: { x: number; y: number; width: number; height: number } | null;
  note: string;
}

/** 予約できる駐車場の期間（日付。両端を含む） */
export interface ParkingPeriod {
  label: string;
  start: string;
  /** 空なら終わりは未定（開始日からずっと） */
  end: string;
}

/** 予約できる駐車場（M_駐車場の来客用・臨時・事務所用で、廃止していないもの） */
export interface ParkingSpace {
  id: string;
  code: string;
  section: string;
  number: string;
  name: string;
  /** 来客用・臨時・事務所用 */
  usage: string;
  /** 使用可・使用停止 */
  availability: string;
  pricePerNight: number;
  /** 来客用で空なら、いつでも予約できる */
  periods: ParkingPeriod[];
}

/** GET /office/parking-spaces */
export interface ParkingSpaceList {
  date: string;
  sections: ParkingSection[];
  spaces: ParkingSpace[];
}

/** 予約 1 件（時刻は日本時間の 'YYYY-MM-DDTHH:00'） */
export interface ParkingReservation {
  id: string;
  revision: string;
  parking: string;
  section: string;
  parkingName: string;
  usage: string;
  start: string;
  end: string;
  property: string;
  /** 予約者の kintone のログイン名 */
  reserver: string;
  /** 予約者の表示名 */
  reserverName: string;
  proxy: boolean;
  guestName: string;
  carNumber: string;
  amount: number;
  /** 未収・受領済み */
  payment: string;
  paidOn: string;
  /** 予約中・取り消し */
  status: string;
  clerk: string;
  note: string;
}

/** GET /office/parking-reservations?from=&to= */
export interface ParkingReservationList {
  from: string;
  to: string;
  reservations: ParkingReservation[];
}

/** 予約の登録・変更で送る内容（POST /office/parking-reservations・PATCH /office/parking-reservations/:id） */
export interface ParkingReservationInput {
  parking: string;
  start: string;
  end: string;
  property: string;
  reserver: string;
  proxy: boolean;
  guestName: string;
  carNumber: string;
  /** 送らなければ（undefined）料金のルールで Worker が出す */
  amount?: number;
  payment: '未収' | '受領済み';
  paidOn: string;
  note: string;
  /** 変更のときだけ */
  revision?: string;
}

/** 来客用に切り替えられる駐車場（契約・来客用。GET /office/parking-usage。OFFICE.md 0-9-1-2） */
export interface ParkingUsageSpace {
  id: string;
  /** kintone のレコードの版（切り替えるときに送る） */
  revision: string;
  code: string;
  section: string;
  number: string;
  name: string;
  /** 契約・来客用 */
  usage: string;
  availability: string;
  periods: ParkingPeriod[];
  /** start: 来客用にする、end: 来客用を終える、none: どちらもできない（reason に理由） */
  mode: 'start' | 'end' | 'none';
  /** 来客用を終えるときに書き換える期間。いつでも予約できる来客用（有効期間の行がない）は null */
  current: ParkingPeriod | null;
  reason: string;
}

/** GET /office/parking-usage */
export interface ParkingUsageList {
  date: string;
  sections: ParkingSection[];
  spaces: ParkingUsageSpace[];
}

/** GET /office/parking-usage/:id（今日からの予約も付く） */
export interface ParkingUsageDetail {
  date: string;
  space: ParkingUsageSpace & { note: string };
  reservations: ParkingReservation[];
}

/** POST /office/parking-usage/:id */
export type ParkingUsageSwitchInput =
  | { action: 'start'; start: string; end: string; revision: string }
  | { action: 'end'; lastDay: string; revision: string };

/** 組合員が見る自分の予約（GET /office/my-parking-reservations。来客の氏名・ナンバーなどは来ない） */
export interface MemberParkingReservation {
  id: string;
  parkingName: string;
  section: string;
  usage: string;
  start: string;
  end: string;
  property: string;
  reserverName: string;
  amount: number;
  /** 未収・受領済み */
  payment: string;
  paidOn: string;
  /** 予約中・取り消し */
  status: string;
}

// ---- 引落の状況（/ops/dues/。workers/api/_office-dues.ts もこの型を使う。OPS-PORTAL.md 2-2） ----

/** 月ごとの請求と入金 */
export interface DuesMonth {
  /** 請求の月（'2027-06'） */
  month: string;
  /** 請求の件数。0 なら、まだ請求データがない */
  count: number;
  billed: number;
  /** 請求データを作った日 */
  createdOn: string | null;
  /** 引落の結果が入っているか */
  hasResult: boolean;
  /** 口座振替の日 */
  transferDate: string | null;
  paid: number;
  transferCount: number;
  counterCount: number;
  unpaidCount: number;
  unpaid: number;
}

/** 未入金の住戸 */
export interface UnpaidUnit {
  key: string;
  propertyName: string;
  /** M_組合員の表示（物件名＋名前） */
  member: string;
  /** M_組合員の氏名（入っていなければ空） */
  fullName: string;
  /** 未入金の請求の月（古い順） */
  months: string[];
  amount: number;
  /** いちばん新しい未入金の、振替の結果（資金不足など。記録がなければ空） */
  result: string;
}

/** 引落が終わった時点の、未入金の住戸の数 */
export interface UnpaidTrend {
  month: string;
  one: number;
  two: number;
  threeOrMore: number;
}

export interface DuesStatus {
  available: true;
  currentMonth: string;
  /** 古い順。今月は、請求がなくても入っている */
  months: DuesMonth[];
  /** 月数の多い順 */
  unpaid: UnpaidUnit[];
  trend: UnpaidTrend[];
}

/** available: false は、T_請求を読む設定がまだのとき */
export type OfficeDues = DuesStatus | { available: false };
