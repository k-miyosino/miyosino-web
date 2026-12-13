/** 事務員専用ページ（/member/office）で office Worker から受け取るデータ（workers/api/office.ts・_office.ts と合わせる） */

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
