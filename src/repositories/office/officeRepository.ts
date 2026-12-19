import {
  MemberParkingReservation,
  OfficeLedgerInput,
  OfficeLedgerLog,
  OfficeLedgerPreview,
  OfficeLedgerResult,
  OfficeMe,
  OfficeParkingList,
  OfficeRecordInput,
  OfficeUnitDetail,
  OfficeUnits,
  ParkingReservationInput,
  ParkingReservationList,
  ParkingSpaceList,
} from '@/types/office';
import { getToken } from '@/shared/utils/auth';

const OFFICE_API_ENDPOINT =
  process.env.NEXT_PUBLIC_OFFICE_API_URL ||
  'https://miyosino-office.anorimura-miyosino.workers.dev';

/** 事務員でないとき（office Worker が 403 を返したとき）に投げる */
export class OfficeForbiddenError extends Error {
  constructor() {
    super('このページは事務員だけが使えます');
    this.name = 'OfficeForbiddenError';
  }
}

/** 入力の誤りなど、画面にそのまま出せるメッセージがあるとき（Worker が 400・409 で messages を返したとき）に投げる */
export class OfficeInputError extends Error {
  constructor(readonly messages: string[]) {
    super(messages.join(' / '));
    this.name = 'OfficeInputError';
  }
}

async function requestOfficeApi<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const token = getToken();
  if (!token) {
    throw new Error('認証トークンがありません');
  }
  const response = await fetch(`${OFFICE_API_ENDPOINT}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });
  if (response.status === 403) {
    throw new OfficeForbiddenError();
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      messages?: unknown;
    } | null;
    if (Array.isArray(body?.messages) && body.messages.length > 0) {
      throw new OfficeInputError(body.messages.map(String));
    }
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  return (await response.json()) as T;
}

export function fetchOfficeMe(): Promise<OfficeMe> {
  return requestOfficeApi<OfficeMe>('/office/me');
}

export function fetchOfficeUnits(): Promise<OfficeUnits> {
  return requestOfficeApi<OfficeUnits>('/office/units');
}

/** 住戸の詳細（所有の記録・月額・駐車場の契約） */
export function fetchOfficeUnitDetail(
  propertyName: string
): Promise<OfficeUnitDetail> {
  return requestOfficeApi<OfficeUnitDetail>(
    `/office/units/${encodeURIComponent(propertyName)}`
  );
}

/** 駐車場の契約の一覧（終わったもの・無効のものも含む） */
export function fetchOfficeParking(): Promise<OfficeParkingList> {
  return requestOfficeApi<OfficeParkingList>('/office/parking');
}

/** 台帳がどう変わるかを確かめる（書き込まない）。入力の誤りは OfficeInputError で返る */
export function previewOfficeLedger(
  input: OfficeLedgerInput
): Promise<OfficeLedgerPreview> {
  return requestOfficeApi<OfficeLedgerPreview>('/office/ledger/preview', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** 台帳に反映する。入力の誤り・kintone が断ったときは OfficeInputError で返る */
export function applyOfficeLedger(
  input: OfficeLedgerInput
): Promise<OfficeLedgerResult> {
  return requestOfficeApi<OfficeLedgerResult>('/office/ledger', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** 所有状況・駐車場の契約の登録・更新で、台帳がどう変わるかを確かめる（書き込まない） */
export function previewOfficeRecord(
  input: OfficeRecordInput
): Promise<OfficeLedgerPreview> {
  return requestOfficeApi<OfficeLedgerPreview>('/office/records/preview', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** 所有状況・駐車場の契約の登録・更新を台帳に反映する */
export function applyOfficeRecord(
  input: OfficeRecordInput
): Promise<OfficeLedgerResult> {
  return requestOfficeApi<OfficeLedgerResult>('/office/records', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** その日（既定は今日）の台帳の更新記録 */
export async function fetchOfficeLedgerLogs(
  date?: string
): Promise<OfficeLedgerLog[]> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  const data = await requestOfficeApi<{ logs: OfficeLedgerLog[] }>(
    `/office/ledger/logs${query}`
  );
  return data.logs;
}

/** その日の更新を取り消す */
export async function cancelOfficeLedgerLog(id: string): Promise<void> {
  await requestOfficeApi<{ ok: boolean }>(
    `/office/ledger/logs/${encodeURIComponent(id)}/cancel`,
    { method: 'POST', body: '{}' }
  );
}

// ---- 来客用・臨時駐車場の予約（OFFICE.md 0-9-4） ----

/** 予約できる駐車場と区画 */
export function fetchParkingSpaces(): Promise<ParkingSpaceList> {
  return requestOfficeApi<ParkingSpaceList>('/office/parking-spaces');
}

/** その期間（日付。両端を含む）にかかる予約。取り消したものも含む */
export function fetchParkingReservations(
  from: string,
  to: string
): Promise<ParkingReservationList> {
  const query = new URLSearchParams({ from, to }).toString();
  return requestOfficeApi<ParkingReservationList>(
    `/office/parking-reservations?${query}`
  );
}

/** 予約する。入力の誤り・ほかの予約との重なりは OfficeInputError で返る */
export function createParkingReservation(
  input: ParkingReservationInput
): Promise<{ id: string; amount: number }> {
  return requestOfficeApi<{ id: string; amount: number }>(
    '/office/parking-reservations',
    { method: 'POST', body: JSON.stringify(input) }
  );
}

/** 予約を変える（revision が要る。ほかの人が先に変えていれば OfficeInputError） */
export function updateParkingReservation(
  id: string,
  input: ParkingReservationInput
): Promise<{ id: string; revision: string; amount: number }> {
  return requestOfficeApi<{ id: string; revision: string; amount: number }>(
    `/office/parking-reservations/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(input) }
  );
}

/** 予約を取り消す（レコードは消さず、状態を「取り消し」にする） */
export async function cancelParkingReservation(id: string): Promise<void> {
  await requestOfficeApi<{ ok: boolean }>(
    `/office/parking-reservations/${encodeURIComponent(id)}/cancel`,
    { method: 'POST', body: '{}' }
  );
}

/**
 * 組合員が見る、自分が予約者の来客用・臨時駐車場の予約（事務員でなくても使える。OFFICE.md 0-9-4-1）。
 * 駐車の終了が 1 年前より後のもの、新しい順。予約のアプリをまだ設定していなければ null（画面に欄を出さない）
 */
export async function fetchMyParkingReservations(): Promise<
  MemberParkingReservation[] | null
> {
  const data = await requestOfficeApi<{
    available?: boolean;
    reservations: MemberParkingReservation[];
  }>('/office/my-parking-reservations');
  return data.available === false ? null : data.reservations;
}
