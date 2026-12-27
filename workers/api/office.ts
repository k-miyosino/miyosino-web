/**
 * Cloudflare Workers - 事務員専用ページ（/member/office）の API
 *
 * 事務員（JWT の clerk。auth.ts が kintone の「事務員判定」アプリのアクセス権で判定）にだけ答える。
 * 設計と設定の手順は OFFICE.md（0 章が今の設計）。
 *
 * エンドポイント（すべて Authorization: Bearer <JWT> が必要）:
 * - GET  /office/me                       ログイン中の事務員（画面の表示の確認用）
 * - GET  /office/units                    住戸の一覧と、今日の時点で所有中の組合員
 * - GET  /office/units/:物件名             住戸の詳細（所有の記録・月額・その住戸の組合員の駐車場の契約）
 * - GET  /office/parking                  駐車場の契約の一覧（終わったもの・無効のものも含む。画面で絞る）
 * - GET  /office/dues                     引落の状況（T_請求の月ごとの請求・入金と、未入金の住戸。見るだけ。OPS-PORTAL.md 2-2）
 * - POST /office/ledger/preview           名義変更・氏名の変更・所有者の登録で、台帳がどう変わるか（書き込まない。確認画面用）
 * - POST /office/ledger                   名義変更・氏名の変更を台帳に反映する（1 回の bulkRequest。更新記録も残す）
 * - POST /office/records/preview          所有状況・駐車場の契約の登録・更新で、台帳がどう変わるか（書き込まない）
 * - POST /office/records                  所有状況・駐車場の契約の登録・更新を台帳に反映する（更新記録も残す）
 * - GET  /office/ledger/logs?date=        その日（既定は今日）の台帳の更新記録
 * - POST /office/ledger/logs/:id/cancel   その日の更新を取り消す
 * - GET  /office/parking-spaces           予約できる駐車場（来客用・臨時・事務所用）と区画（OFFICE.md 0-9）
 * - GET  /office/parking-reservations?from=&to=   その期間（日付。to を含む。既定は今日）にかかる駐車場の予約
 * - POST /office/parking-reservations     駐車場を予約する（予約できる期間か・ほかの予約と重ならないかを確かめる）
 * - PATCH /office/parking-reservations/:id        予約を変える（時間・駐車場・予約者・料金・受け取りなど）
 * - POST /office/parking-reservations/:id/cancel  予約を取り消す（レコードは消さず、状態を「取り消し」にする）
 * - GET  /office/parking-usage            来客用に切り替えられる駐車場（契約・来客用）と区画（OFFICE.md 0-9-1-2）
 * - GET  /office/parking-usage/:id        その駐車場の切り替えの状態と、これからの予約
 * - POST /office/parking-usage/:id        来客用にする（action: start）・来客用を終える（action: end）
 *
 * kintone へは API トークン（KINTONE_API_TOKEN_OFFICE。「アプリ ID:トークン」をカンマでつないだもの）で読み書きする。
 * 通信ごとに要るアプリのトークンだけを送る（kintone は 10 個以上つなぐと断るため。_office-tokens.ts）。
 * 個人情報を含むので、応答はキャッシュしない。kintone のエラーの本文はログにも画面にも出さない。
 */

import {
  corsHeaders as sharedCorsHeaders,
  jsonResponse as sharedJsonResponse,
} from './_cors';
import { JWTPayload, verifyJWT } from './_jwt';
import { parseApiTokens, selectApiToken } from './_office-tokens';
import {
  OwnershipDetailRecord,
  OwnershipRecord,
  ParkingRecord,
  PropertyDetailRecord,
  PropertyRecord,
  buildParkings,
  MemberIndex,
  MemberRecord,
  buildUnitDetail,
  buildUnits,
  emptyMemberIndex,
  indexMembers,
  todayJst,
} from './_office';
import { BILLING_FIELDS, BillingRecord, billingQueries, buildDues } from './_office-dues';
import {
  BulkRequest,
  LOG_FIELDS,
  LedgerApps,
  LedgerContext,
  LedgerInput,
  LedgerMember,
  LedgerOwnership,
  LedgerParking,
  LedgerPlan,
  LogRecord,
  Parsed,
  isValidDate,
  parseLedgerInput,
  planCancel,
  planRegister,
  planRename,
  planTransfer,
  toLogView,
} from './_office-ledger';
import {
  ACTIVE,
  CANCELLED,
  MEMBER_HISTORY_DAYS,
  GUEST_CLEAR_BATCH,
  GUEST_CLEAR_LIMIT,
  expiredGuestQuery,
  guestClearBatches,
  MEMBER_RESERVATION_FIELDS,
  ParkingSectionRecord,
  ParkingSpaceRecord,
  RESERVATION_FIELDS,
  ReservationRecord,
  SECTION_FIELDS,
  SPACE_FIELDS,
  addDays,
  calculateFee,
  findConflicts,
  isListedSpace,
  jstToKintone,
  nowJst,
  parseRange,
  parseReservationInput,
  reservableError,
  sortMemberReservations,
  sortSections,
  sortSpaces,
  toMemberReservationView,
  toReservationRecord,
  toReservationView,
  toSectionView,
  toSpaceView,
} from './_office-parking';
import {
  USAGE_SPACE_FIELDS,
  UsageSpaceRecord,
  appendNote,
  isSwitchListed,
  parseUsageSwitchInput,
  periodRows,
  planEnd,
  planStart,
  revertTargets,
  toPeriodsValue,
  toUsageSpaceView,
} from './_office-parking-usage';
import {
  RecordContext,
  RecordInput,
  RecordParking,
  isRecordType,
  parseRecordInput,
  planRecord,
  planRecordCancel,
} from './_office-records';

interface Env {
  JWT_SECRET: string;
  KINTONE_DOMAIN: string;
  // 「アプリ ID:トークン」をカンマでつないだもの（OFFICE.md 0-6。前の形のトークンだけをつないだものも読む）
  KINTONE_API_TOKEN_OFFICE: string;
  KINTONE_APP_ID_PROPERTY: string; // M_物件
  KINTONE_APP_ID_OWNERSHIP: string; // M_組合員物件所有状況
  // 台帳の更新（OFFICE.md 0 章）。どれかが未設定なら、台帳の更新の API は 500 を返す（住戸の一覧は使える）
  KINTONE_APP_ID_MEMBER?: string; // M_組合員
  KINTONE_APP_ID_LEDGER_LOG?: string; // 台帳の更新記録
  KINTONE_APP_ID_PARKING?: string; // M_組合員駐車場契約（任意。無ければ駐車場の契約を見ない・写し直さない）
  // 来客用・臨時駐車場の予約（OFFICE.md 0-9）。どれかが未設定なら、予約の API は 500 を返す
  KINTONE_APP_ID_PARKING_SECTION?: string; // M_駐車区画
  KINTONE_APP_ID_PARKING_SPACE?: string; // M_駐車場
  KINTONE_APP_ID_PARKING_RESERVATION?: string; // 駐車場予約
  // 引落の状況（OPS-PORTAL.md 2-2）。どちらかが未設定なら、画面に「準備がまだ」と出す
  KINTONE_APP_ID_BILLING?: string; // T_請求
  // T_請求の閲覧だけのトークン。書き込みのトークンのまとまり（KINTONE_API_TOKEN_OFFICE）には混ぜない
  KINTONE_BILLING_READ_TOKEN?: string;
}

// 利用者を識別できなかったときの sub（auth.ts と同じ）。だれが操作したかを残せないので受けない
const UNIDENTIFIED_USER_ID = 'kintone-user';
const PAGE_SIZE = 500;
const MAX_BODY_BYTES = 16 * 1024;
const METHODS = 'GET, POST, PATCH, OPTIONS';

function corsHeaders(origin?: string): Record<string, string> {
  return sharedCorsHeaders(origin, METHODS);
}

function jsonResponse(body: unknown, status: number, origin?: string): Response {
  return sharedJsonResponse(body, status, origin, METHODS);
}

/** 組合員が自分の予約を見る経路（事務員でなくても使える。ほかの経路はすべて事務員だけ） */
const MEMBER_RESERVATIONS_PATH = '/office/my-parking-reservations';
/** 予約者（kintone のログイン名）としてクエリに入れられる形 */
const MEMBER_LOGIN_PATTERN = /^[A-Za-z0-9._@-]{1,64}$/;

/**
 * 組合員が見る、自分が予約者の予約（OFFICE.md 0-9-4-1）。駐車の終了が 1 年前より後のもの。
 * 予約者は JWT の sub（kintone のログイン名）だけで決め、ほかの人の予約は問い合わせない。
 * 来客の氏名・車のナンバー・受付した事務員・備考は kintone からも読まない
 */
async function handleMemberReservations(request: Request, env: Env, origin?: string): Promise<Response> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return jsonResponse({ error: 'Unauthorized' }, 401, origin);
  const payload = await verifyJWT(authHeader.substring(7), env.JWT_SECRET);
  if (!payload) return jsonResponse({ error: 'Invalid token' }, 401, origin);
  // 予約のアプリをまだ設定していなければ、画面に欄を出さないよう available: false を返す（組合員にエラーを見せない）
  const apps = parkingApps(env);
  if (!apps) return jsonResponse({ available: false, reservations: [] }, 200, origin);
  // ログイン名が分からない（kintone-user）・クエリに入れられない形なら、だれの予約も返さない
  if (payload.sub === UNIDENTIFIED_USER_ID || !MEMBER_LOGIN_PATTERN.test(payload.sub)) {
    return jsonResponse({ available: true, reservations: [] }, 200, origin);
  }
  const since = jstToKintone(`${addDays(todayJst(), -MEMBER_HISTORY_DAYS)}T00:00`);
  const records = await fetchAllRecords<ReservationRecord>(
    env,
    apps.reservation,
    MEMBER_RESERVATION_FIELDS,
    `reserver in ("${payload.sub}") and end_at > "${since}"`
  );
  // 念のため、予約者のログイン名が sub と同じ予約だけに絞る（ほかの人の予約を返さないことを、kintone の検索だけに頼らない）
  const mine = records.filter((r) => r.reserver?.value?.some((u) => u.code === payload.sub));
  return jsonResponse({ available: true, reservations: sortMemberReservations(mine.map(toMemberReservationView)) }, 200, origin);
}

/** 事務員の JWT か確かめる。だめなら返す Response */
async function authenticateClerk(
  request: Request,
  env: Env,
  origin?: string
): Promise<JWTPayload | Response> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401, origin);
  }
  const payload = await verifyJWT(authHeader.substring(7), env.JWT_SECRET);
  if (!payload) {
    return jsonResponse({ error: 'Invalid token' }, 401, origin);
  }
  if (payload.clerk !== true || payload.sub === UNIDENTIFIED_USER_ID) {
    return jsonResponse({ error: 'forbidden' }, 403, origin);
  }
  return payload;
}

class KintoneError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    appId: string,
    /** bulkRequest で断られた書き込みの番号（0 から）。bulkRequest でなければ undefined */
    readonly requestIndex?: number,
    /** kintone がエラーにしたフィールドのキー（例: record.user.value）。値やメッセージは持たない */
    readonly fields: string[] = []
  ) {
    super(`kintone ${status} ${code} (app ${appId})`);
  }
}

const FIELD_KEY_PATTERN = /^[A-Za-z0-9_.[\]]{1,100}$/;

/**
 * kintone が書き込みを断ったことを、原因を追えるようにログに残す（wrangler tail で見る）。
 * 残すのはエラーコード・断られた書き込みの番号とアプリ・フィールドのキーだけ。
 * kintone のメッセージや値は個人情報を含みうるので残さない
 */
function logRejected(action: string, error: KintoneError, requests?: BulkRequest[]): void {
  const index = error.requestIndex;
  const app = index === undefined ? undefined : requests?.[index]?.payload.app;
  console.warn(
    '[Office] kintone rejected',
    JSON.stringify({
      action,
      status: error.status,
      code: error.code,
      request: index,
      app: typeof app === 'string' ? app : undefined,
      fields: error.fields,
    })
  );
}

/** kintone のレコード番号（文字列か数）を文字列に。それ以外は空 */
function recordId(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

/** kintone のエラーの errors から、フィールドのキーだけを取り出す（形を確かめ、多くても 10 個） */
function errorFieldKeys(errors: unknown): string[] {
  if (typeof errors !== 'object' || errors === null) return [];
  return Object.keys(errors)
    .filter((key) => FIELD_KEY_PATTERN.test(key))
    .slice(0, 10);
}

async function kintoneFailure(response: Response, appId: string): Promise<KintoneError> {
  // 本文には個人情報が入りうるので、エラーコードだけを取り出す（bulkRequest は results の中にある）
  const data = (await response.json().catch(() => ({}))) as {
    code?: unknown;
    errors?: unknown;
    results?: { code?: unknown; errors?: unknown }[];
  };
  const results = Array.isArray(data.results) ? data.results : [];
  const index = results.findIndex((r) => r?.code);
  const failed = index >= 0 ? results[index] : undefined;
  const raw = failed?.code ?? data.code;
  const code = typeof raw === 'string' ? raw : '';
  return new KintoneError(
    response.status,
    /^[A-Z0-9_]{1,40}$/.test(code) ? code : '',
    appId,
    index >= 0 ? index : undefined,
    errorFieldKeys(failed ? failed.errors : data.errors)
  );
}

/**
 * 書き込みで送るトークンのアプリ。ルックアップの参照先を正確に書き分けず、その仕事のアプリのまとまりを全部送る
 * （参照先を見落として断られないように。まとまりは 9 個より十分少ない）。
 * - 駐車場の予約: M_駐車区画・M_駐車場・駐車場予約と M_物件（予約の物件のルックアップ）
 * - 台帳: M_物件・所有状況・M_組合員・台帳の更新記録・駐車場契約（bulkRequest でまとめて書くため）
 */
function writeAppIds(env: Env, appId: string): string[] {
  const parking = [
    env.KINTONE_APP_ID_PARKING_SECTION,
    env.KINTONE_APP_ID_PARKING_SPACE,
    env.KINTONE_APP_ID_PARKING_RESERVATION,
  ];
  if (parking.includes(appId)) return [...parking, env.KINTONE_APP_ID_PROPERTY].filter((id): id is string => !!id);
  return [
    appId,
    env.KINTONE_APP_ID_PROPERTY,
    env.KINTONE_APP_ID_OWNERSHIP,
    env.KINTONE_APP_ID_MEMBER,
    env.KINTONE_APP_ID_LEDGER_LOG,
    env.KINTONE_APP_ID_PARKING,
  ].filter((id): id is string => !!id);
}

/** その通信で送る X-Cybozu-API-Token。読むだけならそのアプリのトークン、書き込みならまとまりのトークン */
function apiToken(env: Env, appId: string, write: boolean): string {
  return selectApiToken(parseApiTokens(env.KINTONE_API_TOKEN_OFFICE), write ? writeAppIds(env, appId) : [appId]);
}

/** アプリのレコードを条件に合うだけ読む（キャッシュしない） */
async function fetchAllRecords<T>(
  env: Env,
  appId: string,
  fields: string[],
  condition = '',
  token = apiToken(env, appId, false)
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const url = new URL(`https://${env.KINTONE_DOMAIN}/k/v1/records.json`);
    url.searchParams.set('app', appId);
    url.searchParams.set(
      'query',
      `${condition} order by $id asc limit ${PAGE_SIZE} offset ${offset}`.trim()
    );
    fields.forEach((field, i) => url.searchParams.set(`fields[${i}]`, field));
    const response = await fetch(url.toString(), {
      headers: { 'X-Cybozu-API-Token': token },
    });
    if (!response.ok) throw await kintoneFailure(response, appId);
    const data = (await response.json()) as { records: T[] };
    all.push(...data.records);
    if (data.records.length < PAGE_SIZE) return all;
  }
}

async function kintoneSend<T>(
  env: Env,
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  appId: string,
  body?: unknown,
  params: Record<string, string> = {}
): Promise<T> {
  const url = new URL(`https://${env.KINTONE_DOMAIN}${path}`);
  const headers: Record<string, string> = { 'X-Cybozu-API-Token': apiToken(env, appId, method !== 'GET') };
  for (const [key, v] of Object.entries(params)) url.searchParams.set(key, v);
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const response = await fetch(url.toString(), {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await kintoneFailure(response, appId);
  return (await response.json()) as T;
}

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function handleUnits(env: Env, origin?: string): Promise<Response> {
  const [properties, ownerships] = await Promise.all([
    fetchAllRecords<PropertyRecord>(env, env.KINTONE_APP_ID_PROPERTY, [
      '$id',
      'property_name',
      'building',
      'room_number',
    ]),
    fetchAllRecords<OwnershipRecord>(env, env.KINTONE_APP_ID_OWNERSHIP, [
      '$id',
      'property',
      'member',
      'start_date',
      'end_date',
      'user',
    ]),
  ]);
  const date = todayJst();
  const members = await fetchMemberIndex(env);
  return jsonResponse({ date, units: buildUnits(properties, ownerships, date, members) }, 200, origin);
}

/**
 * M_組合員の表示・ログイン名・氏名（full_name）を読む。名前の表示と、所有状況の「組合員」が空のときの補いに使う。
 * M_組合員のアプリを設定していないとき・読めないときは使わない（台帳の表示のまま出す）
 */
async function fetchMemberIndex(env: Env): Promise<MemberIndex> {
  if (!env.KINTONE_APP_ID_MEMBER) return emptyMemberIndex();
  try {
    const members = await fetchAllRecords<MemberRecord>(env, env.KINTONE_APP_ID_MEMBER, [
      'display',
      'user',
      'status',
      'full_name',
    ]);
    return indexMembers(members);
  } catch (error) {
    console.error('M_組合員を読めませんでした', error);
    return emptyMemberIndex();
  }
}

const PROPERTY_NAME_PATTERN = /^\d{2}-\d{3,4}$/;
const LOGIN_CODE_PATTERN = /^[A-Za-z0-9._@-]{1,64}$/;
const PARKING_VIEW_FIELDS = ['$id', 'member', 'user', 'start_date', 'end_date', 'parking_fee', 'status'];

/** 住戸の詳細（物件名は形を確かめたものだけをクエリに入れる） */
async function handleUnitDetail(env: Env, propertyName: string, origin?: string): Promise<Response> {
  const [properties, ownerships] = await Promise.all([
    fetchAllRecords<PropertyDetailRecord>(
      env,
      env.KINTONE_APP_ID_PROPERTY,
      ['$id', 'property_name', 'building', 'room_number', 'management_fee', 'repair_reserve_fee'],
      `property_name = "${propertyName}"`
    ),
    fetchAllRecords<OwnershipDetailRecord>(
      env,
      env.KINTONE_APP_ID_OWNERSHIP,
      ['$id', 'property', 'member', 'start_date', 'end_date', 'status', 'user', 'management_fee', 'repair_reserve_fee'],
      `property = "${propertyName}"`
    ),
  ]);
  const property = properties.find((p) => p.property_name.value === propertyName);
  if (!property) return jsonResponse({ error: 'Not found' }, 404, origin);

  let parkings: ParkingRecord[] | null = null;
  if (env.KINTONE_APP_ID_PARKING) {
    // その住戸を持っていた組合員のログイン名と、表示の先頭の物件名で拾う（like は部分一致なので buildUnitDetail で絞り直す）
    const codes = [
      ...new Set(ownerships.map((o) => o.user.value[0]?.code ?? '').filter((c) => LOGIN_CODE_PATTERN.test(c))),
    ];
    const byUser = codes.length > 0 ? ` or user in (${codes.map((c) => `"${c}"`).join(', ')})` : '';
    parkings = await fetchAllRecords<ParkingRecord>(
      env,
      env.KINTONE_APP_ID_PARKING,
      PARKING_VIEW_FIELDS,
      `(member like "${propertyName}"${byUser})`
    );
  }
  const members = await fetchMemberIndex(env);
  return jsonResponse(buildUnitDetail(property, ownerships, parkings, todayJst(), members), 200, origin);
}

/** 駐車場の契約の一覧。駐車場契約のアプリを設定していなければ available: false */
async function handleParking(env: Env, origin?: string): Promise<Response> {
  const date = todayJst();
  if (!env.KINTONE_APP_ID_PARKING) {
    return jsonResponse({ date, available: false, parkings: [] }, 200, origin);
  }
  const [records, members] = await Promise.all([
    fetchAllRecords<ParkingRecord>(env, env.KINTONE_APP_ID_PARKING, PARKING_VIEW_FIELDS),
    fetchMemberIndex(env),
  ]);
  return jsonResponse({ date, available: true, parkings: buildParkings(records, date, members) }, 200, origin);
}

/** 引落の状況（見るだけ）。T_請求のアプリかトークンを設定していなければ available: false */
async function handleDues(env: Env, origin?: string): Promise<Response> {
  const { KINTONE_APP_ID_BILLING: app, KINTONE_BILLING_READ_TOKEN: token } = env;
  if (!app || !token) return jsonResponse({ available: false }, 200, origin);
  const today = todayJst();
  const [members, ...records] = await Promise.all([
    fetchMemberIndex(env),
    ...billingQueries(today.slice(0, 7)).map((query) =>
      fetchAllRecords<BillingRecord>(env, app, BILLING_FIELDS, query, token)
    ),
  ]);
  return jsonResponse({ available: true, ...buildDues(records.flat(), today, members) }, 200, origin);
}

const OWNERSHIP_FIELDS = [
  '$id',
  '$revision',
  'property',
  'member',
  'start_date',
  'end_date',
  'status',
  'user',
  'management_fee',
  'repair_reserve_fee',
];

/** 物件の今の台帳の状態を読む（物件名・ログイン名は parseLedgerInput が形を確かめたものだけをクエリに入れる） */
const MEMBER_FIELDS = ['$id', '$revision', 'display', 'status', 'user', 'full_name'];

async function loadContext(env: Env, apps: LedgerApps, input: LedgerInput): Promise<LedgerContext> {
  const { propertyName } = input;
  const today = todayJst();
  const propertyOwnerships = await fetchAllRecords<LedgerOwnership>(
    env,
    apps.ownership,
    OWNERSHIP_FIELDS,
    `property = "${propertyName}"`
  );
  const owned = propertyOwnerships.filter((o) => {
    const start = o.start_date.value;
    const end = o.end_date.value;
    return (!start || start <= today) && (!end || today <= end);
  });
  // 新しい「表示」が重ならないよう、その物件名を含む M_組合員の表示を読む（like は部分一致なので、先頭で絞り直す）
  const takenDisplays = (
    await fetchAllRecords<{ display: { value: string } }>(env, apps.member, ['display'], `display like "${propertyName}"`)
  )
    .map((m) => m.display?.value ?? '')
    .filter((d) => d.startsWith(propertyName));
  // 名義変更では、新しいログイン名の M_組合員がすでにあるかを読む（取り消したものは使い直す。ログイン名は形を確かめたもの）
  const loginMembers =
    input.type === '名義変更' || input.type === '所有者の登録'
      ? await fetchAllRecords<LedgerMember>(env, apps.member, MEMBER_FIELDS, `user in ("${input.newLogin}")`)
      : [];
  const userCode = owned.length === 1 ? owned[0].user.value[0]?.code : undefined;
  if (!userCode || !/^[A-Za-z0-9._@-]{1,64}$/.test(userCode)) {
    return { today, propertyOwnerships, member: null, memberOwnerships: [], memberParkings: [], takenDisplays, loginMembers };
  }
  // 同じログイン名の M_組合員が複数あっても（取り消したものなど）、所有状況の「組合員」と表示が同じものだけを使う
  const ownerDisplay = owned[0].member.value;
  const byUser = `user in ("${userCode}")`;
  const [members, memberOwnerships, memberParkings] = await Promise.all([
    fetchAllRecords<LedgerMember>(env, apps.member, MEMBER_FIELDS, byUser),
    fetchAllRecords<LedgerOwnership>(env, apps.ownership, OWNERSHIP_FIELDS, byUser),
    apps.parking
      ? fetchAllRecords<LedgerParking>(
          env,
          apps.parking,
          ['$id', '$revision', 'member', 'start_date', 'end_date'],
          byUser
        )
      : Promise.resolve([] as LedgerParking[]),
  ]);
  const matched = members.filter((m) => m.display.value === ownerDisplay);
  return {
    today,
    propertyOwnerships,
    member: matched.length === 1 ? matched[0] : null,
    memberOwnerships: memberOwnerships.filter((o) => o.member.value === ownerDisplay),
    memberParkings: memberParkings.filter((p) => p.member.value === ownerDisplay),
    takenDisplays,
    loginMembers,
  };
}

function plan(
  input: LedgerInput,
  ctx: LedgerContext,
  apps: LedgerApps,
  payload: JWTPayload
): Parsed<LedgerPlan> {
  const enteredBy = `${payload.name}（${payload.sub}）`;
  const enteredAt = new Date().toISOString();
  if (input.type === '名義変更') return planTransfer(input, ctx, apps, enteredBy, enteredAt);
  if (input.type === '所有者の登録') return planRegister(input, ctx, apps, enteredBy, enteredAt);
  return planRename(input, ctx, apps, enteredBy, enteredAt);
}

function invalid(messages: string[], origin?: string): Response {
  return jsonResponse({ error: 'invalid', messages }, 400, origin);
}

/** kintone が書き込みを断ったときに、画面に出すことば */
function rejectedMessage(error: KintoneError, input?: LedgerInput): string {
  // 新しい組合員の「Kintoneユーザ」に入れたログイン名のユーザーがない（本番で確かめた: CB_VA01・record.user.values.value）
  if (
    (input?.type === '名義変更' || input?.type === '所有者の登録') &&
    error.code === 'CB_VA01' &&
    error.fields.some((f) => f.startsWith('record.user.'))
  ) {
    return `ログイン名 ${input.newLogin} のユーザーが cybozu.com にありません。管理者にユーザーを作ってもらってから、もう一度「台帳に反映する」を押してください`;
  }
  if (error.code === 'GAIA_CO02' || error.code === 'GAIA_CO04') {
    return 'ほかの人が先に台帳を変えました。画面を開き直して、もう一度入力してください';
  }
  if (error.code.startsWith('GAIA_LO')) {
    return '台帳のつながり（ルックアップ）が合わず、更新できませんでした。管理者に台帳の確認を頼んでください';
  }
  return '台帳を更新できませんでした。ログイン名のユーザーが cybozu.com にあるか、氏名が同じ組合員がいないかを確かめて、管理者に相談してください';
}

async function handlePreview(request: Request, env: Env, apps: LedgerApps, payload: JWTPayload, origin?: string) {
  const parsed = parseLedgerInput(await readJsonBody(request));
  if (!parsed.ok) return invalid(parsed.errors, origin);
  const planned = plan(parsed.value, await loadContext(env, apps, parsed.value), apps, payload);
  if (!planned.ok) return invalid(planned.errors, origin);
  const { summary, warnings, notices, proration } = planned.value;
  return jsonResponse({ summary, warnings, notices, proration }, 200, origin);
}

async function handleApply(request: Request, env: Env, apps: LedgerApps, payload: JWTPayload, origin?: string) {
  const parsed = parseLedgerInput(await readJsonBody(request));
  if (!parsed.ok) return invalid(parsed.errors, origin);
  const input = parsed.value;

  // 同じ送信キーの記録がすでにあれば、新しく書き込まずにその番号を返す（ボタンの二度押し・通信のやり直し）
  const existing = await fetchAllRecords<LogRecord>(env, apps.log, ['$id'], `submit_key = "${input.submitKey}"`);
  if (existing.length > 0) {
    return jsonResponse({ logId: recordId(existing[0].$id?.value), duplicate: true }, 200, origin);
  }

  const planned = plan(input, await loadContext(env, apps, input), apps, payload);
  if (!planned.ok) return invalid(planned.errors, origin);
  const { requests, logRecord, summary, notices } = planned.value;
  const all: BulkRequest[] = [
    ...requests,
    { method: 'POST', api: '/k/v1/record.json', payload: { app: apps.log, record: logRecord } },
  ];
  let results: { id?: string }[];
  try {
    const data = await kintoneSend<{ results: { id?: string }[] }>(env, 'POST', '/k/v1/bulkRequest.json', apps.log, {
      requests: all,
    });
    results = data.results;
  } catch (error) {
    if (error instanceof KintoneError && error.status === 400) {
      logRejected(input.type, error, all);
      return jsonResponse({ error: 'kintone_rejected', messages: [rejectedMessage(error, input)] }, 409, origin);
    }
    throw error;
  }
  const logId = String(results.at(-1)?.id ?? '');

  // 名義変更は、取り消しに使うため、作った組合員と所有状況の番号を記録に足す（失敗しても台帳の更新は済んでいる）
  // 所有者の登録も同じ（書き込みの順番が違う。名義変更は 3・4 番目、所有者の登録は 1・2 番目が、作った組合員と所有状況）
  if (input.type === '名義変更' || input.type === '所有者の登録') {
    const [memberIndex, ownershipIndex] = input.type === '名義変更' ? [2, 3] : [0, 1];
    const after = JSON.parse(logRecord.after.value) as Record<string, unknown>;
    // 使い直した組合員・所有状況は、計画のときに番号が分かっている（書き換えの結果には id が返らない）
    const planned = (after.ids ?? {}) as { member?: string; ownership?: string };
    after.ids = {
      member: planned.member ?? String(results[memberIndex]?.id ?? ''),
      ownership: planned.ownership ?? String(results[ownershipIndex]?.id ?? ''),
    };
    try {
      await kintoneSend(env, 'PUT', '/k/v1/record.json', apps.log, {
        app: apps.log,
        id: logId,
        record: { after: { value: JSON.stringify(after) } },
      });
    } catch (error) {
      console.error('[Office] Failed to save created ids to the log:', error instanceof Error ? error.message : error);
    }
  }
  return jsonResponse({ logId, duplicate: false, summary, notices }, 201, origin);
}

async function handleLogs(url: URL, env: Env, apps: LedgerApps, origin?: string): Promise<Response> {
  const date = url.searchParams.get('date') ?? todayJst();
  if (!isValidDate(date)) return jsonResponse({ error: 'invalid date' }, 400, origin);
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const records = await fetchAllRecords<LogRecord>(
    env,
    apps.log,
    LOG_FIELDS,
    `entered_at >= "${date}T00:00:00+09:00" and entered_at < "${next.toISOString().slice(0, 10)}T00:00:00+09:00"`
  );
  return jsonResponse({ date, logs: records.map(toLogView) }, 200, origin);
}

async function handleCancel(id: string, env: Env, apps: LedgerApps, payload: JWTPayload, origin?: string) {
  let log: LogRecord;
  try {
    const data = await kintoneSend<{ record: LogRecord }>(env, 'GET', '/k/v1/record.json', apps.log, undefined, {
      app: apps.log,
      id,
    });
    log = data.record;
  } catch (error) {
    if (error instanceof KintoneError && (error.status === 404 || error.status === 400)) {
      return jsonResponse({ error: 'Not found' }, 404, origin);
    }
    throw error;
  }
  const cancelPlanner = isRecordType(typeof log.type?.value === 'string' ? log.type.value : '') ? planRecordCancel : planCancel;
  const planned = cancelPlanner(log, apps, todayJst(), `${payload.name}（${payload.sub}）`, new Date().toISOString());
  if (!planned.ok) return invalid(planned.errors, origin);
  try {
    await kintoneSend(env, 'POST', '/k/v1/bulkRequest.json', apps.log, { requests: planned.value });
  } catch (error) {
    if (error instanceof KintoneError && error.status === 400) {
      logRejected('取り消し', error, planned.value);
      return jsonResponse({ error: 'kintone_rejected', messages: [rejectedMessage(error)] }, 409, origin);
    }
    throw error;
  }
  return jsonResponse({ ok: true }, 200, origin);
}

/** 所有状況・駐車場の契約の登録・更新で、今の台帳の状態を読む（物件名・番号は parseRecordInput が形を確かめたもの） */
async function loadRecordContext(env: Env, apps: LedgerApps, input: RecordInput, today: string): Promise<RecordContext> {
  const propertyOwnerships = await fetchAllRecords<LedgerOwnership>(
    env,
    apps.ownership,
    OWNERSHIP_FIELDS,
    `property = "${input.propertyName}"`
  );
  if ((input.type !== '駐車場の終了' && input.type !== '駐車場の変更') || !apps.parking) {
    return { today, propertyOwnerships };
  }
  const parkings = await fetchAllRecords<RecordParking>(
    env,
    apps.parking,
    ['$id', '$revision', 'member', 'user', 'start_date', 'end_date', 'parking_fee', 'status'],
    `$id = ${input.parkingId}`
  );
  return { today, propertyOwnerships, parking: parkings[0] ?? null };
}

async function planRecordRequest(body: unknown, env: Env, apps: LedgerApps, payload: JWTPayload) {
  const today = todayJst();
  const parsed = parseRecordInput(body, today);
  if (!parsed.ok) return parsed;
  const input = parsed.value;
  const ctx = await loadRecordContext(env, apps, input, today);
  const planned = planRecord(input, ctx, apps, `${payload.name}（${payload.sub}）`, new Date().toISOString());
  return planned.ok ? { ok: true as const, input, plan: planned.value } : planned;
}

/** 所有状況・駐車場の契約の登録・更新を kintone が断ったときに、画面に出すことば */
function recordRejectedMessage(error: KintoneError, requestCount: number): string {
  // 台帳の更新記録（最後の書き込み）の「手続き」に、新しい手続きの選択肢がまだない（OFFICE.md 0-7 の準備）
  if (error.requestIndex === requestCount - 1 && error.fields.some((f) => f.startsWith('record.type'))) {
    return '台帳の更新記録アプリの「手続き」に、この手続きの選択肢がまだありません。管理者に足してもらってください（台帳は変わっていません）';
  }
  if (error.code === 'GAIA_CO02' || error.code === 'GAIA_CO04') {
    return 'ほかの人が先に台帳を変えました。画面を開き直して、もう一度入力してください';
  }
  if (error.code.startsWith('GAIA_LO')) {
    return '台帳のつながり（ルックアップ）が合わず、更新できませんでした。管理者に台帳の確認を頼んでください';
  }
  return '台帳を更新できませんでした（台帳は変わっていません）。管理者に相談してください';
}

async function handleRecordPreview(request: Request, env: Env, apps: LedgerApps, payload: JWTPayload, origin?: string) {
  const result = await planRecordRequest(await readJsonBody(request), env, apps, payload);
  if (!result.ok) return invalid(result.errors, origin);
  const { summary, warnings, notices } = result.plan;
  return jsonResponse({ summary, warnings, notices, proration: null }, 200, origin);
}

async function handleRecordApply(request: Request, env: Env, apps: LedgerApps, payload: JWTPayload, origin?: string) {
  const body = await readJsonBody(request);
  const submitKey = typeof (body as { submitKey?: unknown } | null)?.submitKey === 'string' ? (body as { submitKey: string }).submitKey : '';
  // 同じ送信キーの記録がすでにあれば、新しく書き込まずにその番号を返す（形を確かめてからクエリに入れる）
  if (/^[A-Za-z0-9-]{8,64}$/.test(submitKey)) {
    const existing = await fetchAllRecords<LogRecord>(env, apps.log, ['$id'], `submit_key = "${submitKey}"`);
    if (existing.length > 0) {
      return jsonResponse({ logId: recordId(existing[0].$id?.value), duplicate: true }, 200, origin);
    }
  }
  const result = await planRecordRequest(body, env, apps, payload);
  if (!result.ok) return invalid(result.errors, origin);
  const { input, plan: planned } = result;
  const all: BulkRequest[] = [
    ...planned.requests,
    { method: 'POST', api: '/k/v1/record.json', payload: { app: apps.log, record: planned.logRecord } },
  ];
  let results: { id?: string }[];
  try {
    const data = await kintoneSend<{ results: { id?: string }[] }>(env, 'POST', '/k/v1/bulkRequest.json', apps.log, {
      requests: all,
    });
    results = data.results;
  } catch (error) {
    if (error instanceof KintoneError && error.status === 400) {
      logRejected(input.type, error, all);
      return jsonResponse({ error: 'kintone_rejected', messages: [recordRejectedMessage(error, all.length)] }, 409, origin);
    }
    throw error;
  }
  const logId = String(results.at(-1)?.id ?? '');
  // 駐車場の登録は、取り消しに使うため、作った契約の番号を記録に足す（失敗しても台帳の更新は済んでいる）
  if (input.type === '駐車場の登録') {
    const after = JSON.parse(planned.logRecord.after.value) as Record<string, unknown>;
    after.ids = { parking: String(results[0]?.id ?? '') };
    try {
      await kintoneSend(env, 'PUT', '/k/v1/record.json', apps.log, {
        app: apps.log,
        id: logId,
        record: { after: { value: JSON.stringify(after) } },
      });
    } catch (error) {
      console.error('[Office] Failed to save created ids to the log:', error instanceof Error ? error.message : error);
    }
  }
  return jsonResponse({ logId, duplicate: false, summary: planned.summary, notices: planned.notices }, 201, origin);
}

// ---- 来客用・臨時駐車場の予約（OFFICE.md 0-9） ----

interface ParkingApps {
  section: string;
  space: string;
  reservation: string;
}

function parkingApps(env: Env): ParkingApps | null {
  if (!env.KINTONE_APP_ID_PARKING_SECTION || !env.KINTONE_APP_ID_PARKING_SPACE || !env.KINTONE_APP_ID_PARKING_RESERVATION) {
    return null;
  }
  return {
    section: env.KINTONE_APP_ID_PARKING_SECTION,
    space: env.KINTONE_APP_ID_PARKING_SPACE,
    reservation: env.KINTONE_APP_ID_PARKING_RESERVATION,
  };
}

/** 予約できる駐車場と区画 */
async function handleParkingSpaces(env: Env, apps: ParkingApps, origin?: string): Promise<Response> {
  const [sectionRecords, spaceRecords] = await Promise.all([
    fetchAllRecords<ParkingSectionRecord>(env, apps.section, SECTION_FIELDS),
    fetchAllRecords<ParkingSpaceRecord>(env, apps.space, SPACE_FIELDS),
  ]);
  const sections = sortSections(sectionRecords.map(toSectionView));
  const spaces = sortSpaces(spaceRecords.map(toSpaceView).filter(isListedSpace), sections);
  return jsonResponse({ date: todayJst(), sections, spaces }, 200, origin);
}

/** その期間にかかる予約（取り消したものも含む。画面で分けて出す） */
async function handleReservations(url: URL, env: Env, apps: ParkingApps, origin?: string): Promise<Response> {
  const range = parseRange(url.searchParams.get('from'), url.searchParams.get('to'), todayJst());
  if (!range) return jsonResponse({ error: 'invalid range' }, 400, origin);
  const from = jstToKintone(`${range.from}T00:00`);
  const until = jstToKintone(`${addDays(range.to, 1)}T00:00`);
  const records = await fetchAllRecords<ReservationRecord>(
    env,
    apps.reservation,
    RESERVATION_FIELDS,
    `start_at < "${until}" and end_at > "${from}"`
  );
  return jsonResponse({ ...range, reservations: records.map(toReservationView) }, 200, origin);
}

/** 駐車場コードの M_駐車場を読む（コードは parseReservationInput が形を確かめたもの） */
async function loadSpace(env: Env, apps: ParkingApps, code: string) {
  const records = await fetchAllRecords<ParkingSpaceRecord>(env, apps.space, SPACE_FIELDS, `code = "${code}"`);
  const record = records.find((r) => r.code.value === code);
  return record ? toSpaceView(record) : null;
}

/** 同じ駐車場の、その時間にかかる「予約中」の予約を、書き込みの直前に読み直す（kintone は重なりを防げないため） */
async function loadConflicts(env: Env, apps: ParkingApps, code: string, start: string, end: string, excludeId?: string) {
  const records = await fetchAllRecords<ReservationRecord>(
    env,
    apps.reservation,
    RESERVATION_FIELDS,
    `parking = "${code}" and status in ("${ACTIVE}") and start_at < "${jstToKintone(end)}" and end_at > "${jstToKintone(start)}"`
  );
  return findConflicts(records.map(toReservationView), code, start, end, excludeId);
}

/** 予約できるか（駐車場があるか・期間の中か・ほかの予約と重ならないか）。できなければ断る理由 */
async function checkReservation(
  env: Env,
  apps: ParkingApps,
  input: { parking: string; start: string; end: string },
  excludeId?: string
): Promise<{ ok: true; pricePerNight: number } | { ok: false; errors: string[] }> {
  const space = await loadSpace(env, apps, input.parking);
  if (!space) return { ok: false, errors: [`駐車場 ${input.parking} が M_駐車場にありません`] };
  const notReservable = reservableError(space, input.start, input.end);
  if (notReservable) return { ok: false, errors: [notReservable] };
  const conflicts = await loadConflicts(env, apps, input.parking, input.start, input.end, excludeId);
  if (conflicts.length > 0) {
    const list = conflicts.map((c) => `${c.start.replace('T', ' ')}〜${c.end.replace('T', ' ')}（予約番号 ${c.id}）`);
    return { ok: false, errors: [`${space.name} は、その時間にほかの予約があります: ${list.join('、')}`] };
  }
  return { ok: true, pricePerNight: space.pricePerNight };
}

/** 予約の書き込みを kintone が断ったときに、画面に出すことば */
function reservationRejectedMessage(error: KintoneError): string {
  if (error.code === 'GAIA_CO02' || error.code === 'GAIA_CO04') {
    return 'ほかの人が先にこの予約を変えました。画面を開き直して、もう一度入力してください';
  }
  if (error.fields.some((f) => f.startsWith('record.reserver'))) {
    return '予約者の kintone ユーザーが見つかりません。ログイン名を確かめてください';
  }
  if (error.code.startsWith('GAIA_LO')) {
    return error.fields.some((f) => f.startsWith('record.property'))
      ? '物件が M_物件にありません。物件名（01-101 の形）を確かめてください'
      : '駐車場が M_駐車場にありません。管理者に M_駐車場の確認を頼んでください';
  }
  return '予約を保存できませんでした。管理者に相談してください';
}

async function sendReservation(
  env: Env,
  apps: ParkingApps,
  method: 'POST' | 'PUT',
  body: Record<string, unknown>,
  action: string,
  origin?: string
): Promise<{ ok: true; data: { id?: string; revision?: string } } | { ok: false; response: Response }> {
  try {
    const data = await kintoneSend<{ id?: string; revision?: string }>(env, method, '/k/v1/record.json', apps.reservation, {
      app: apps.reservation,
      ...body,
    });
    return { ok: true, data };
  } catch (error) {
    if (error instanceof KintoneError && (error.status === 400 || error.status === 409)) {
      logRejected(action, error);
      return {
        ok: false,
        response: jsonResponse({ error: 'kintone_rejected', messages: [reservationRejectedMessage(error)] }, 409, origin),
      };
    }
    throw error;
  }
}

async function handleReservationCreate(request: Request, env: Env, apps: ParkingApps, payload: JWTPayload, origin?: string) {
  const parsed = parseReservationInput(await readJsonBody(request), nowJst());
  if (!parsed.ok) return invalid(parsed.errors, origin);
  const input = parsed.value;
  const checked = await checkReservation(env, apps, input);
  if (!checked.ok) return invalid(checked.errors, origin);
  const amount = input.amount ?? calculateFee(input.start, input.end, String(checked.pricePerNight));
  const record = { ...toReservationRecord(input, amount, payload.sub), status: { value: ACTIVE } };
  const sent = await sendReservation(env, apps, 'POST', { record }, '駐車場の予約', origin);
  if (!sent.ok) return sent.response;
  return jsonResponse({ id: String(sent.data.id ?? ''), amount }, 201, origin);
}

/** 予約を 1 件読む。なければ null */
async function loadReservation(env: Env, apps: ParkingApps, id: string): Promise<ReservationRecord | null> {
  try {
    const data = await kintoneSend<{ record: ReservationRecord }>(env, 'GET', '/k/v1/record.json', apps.reservation, undefined, {
      app: apps.reservation,
      id,
    });
    return data.record;
  } catch (error) {
    if (error instanceof KintoneError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

async function handleReservationUpdate(
  id: string,
  request: Request,
  env: Env,
  apps: ParkingApps,
  payload: JWTPayload,
  origin?: string
) {
  const current = await loadReservation(env, apps, id);
  if (!current) return jsonResponse({ error: 'Not found' }, 404, origin);
  const existing = toReservationView(current);
  if (existing.status !== ACTIVE) return invalid(['取り消した予約は変えられません。新しく予約してください'], origin);
  const parsed = parseReservationInput(await readJsonBody(request), nowJst(), {
    requireRevision: true,
    existingStart: existing.start,
  });
  if (!parsed.ok) return invalid(parsed.errors, origin);
  const input = parsed.value;
  const checked = await checkReservation(env, apps, input, id);
  if (!checked.ok) return invalid(checked.errors, origin);
  const amount = input.amount ?? calculateFee(input.start, input.end, String(checked.pricePerNight));
  // 受け付けた事務員は、最初に受けた人のまま残す
  const record = toReservationRecord(input, amount, existing.clerk || payload.sub);
  const sent = await sendReservation(env, apps, 'PUT', { id, revision: input.revision, record }, '駐車場の予約の変更', origin);
  if (!sent.ok) return sent.response;
  return jsonResponse({ id, revision: String(sent.data.revision ?? ''), amount }, 200, origin);
}

async function handleReservationCancel(id: string, env: Env, apps: ParkingApps, origin?: string) {
  const current = await loadReservation(env, apps, id);
  if (!current) return jsonResponse({ error: 'Not found' }, 404, origin);
  if (current.status.value === CANCELLED) return jsonResponse({ ok: true, alreadyCancelled: true }, 200, origin);
  const sent = await sendReservation(
    env,
    apps,
    'PUT',
    { id, revision: current.$revision.value, record: { status: { value: CANCELLED } } },
    '駐車場の予約の取り消し',
    origin
  );
  if (!sent.ok) return sent.response;
  return jsonResponse({ ok: true, alreadyCancelled: false }, 200, origin);
}

// ---- 空いた契約駐車場を来客用にする・来客用を終える（OFFICE.md 0-9-1-2） ----

/** 切り替えられる駐車場（契約・来客用）と区画 */
async function handleUsageSpaces(env: Env, apps: ParkingApps, origin?: string): Promise<Response> {
  const [sectionRecords, spaceRecords] = await Promise.all([
    fetchAllRecords<ParkingSectionRecord>(env, apps.section, SECTION_FIELDS),
    fetchAllRecords<UsageSpaceRecord>(env, apps.space, USAGE_SPACE_FIELDS, 'usage in ("契約", "来客用")'),
  ]);
  const today = todayJst();
  const sections = sortSections(sectionRecords.map(toSectionView));
  const views = spaceRecords.filter(isSwitchListed).map((r) => toUsageSpaceView(r, today));
  // 並びは予約の一覧と同じ（区画の並び順・番号の順）
  const order = new Map(sortSpaces(views.map((v) => ({ ...v, pricePerNight: 0 })), sections).map((v, i) => [v.id, i]));
  views.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return jsonResponse({ date: today, sections, spaces: views }, 200, origin);
}

/** M_駐車場を 1 件読む（備考も）。なければ null */
async function loadUsageSpace(env: Env, apps: ParkingApps, id: string): Promise<UsageSpaceRecord | null> {
  try {
    const data = await kintoneSend<{ record: UsageSpaceRecord }>(env, 'GET', '/k/v1/record.json', apps.space, undefined, {
      app: apps.space,
      id,
    });
    return data.record;
  } catch (error) {
    if (error instanceof KintoneError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/** その駐車場の「予約中」の予約のうち、from の 0 時より後に終わり、to の翌日の 0 時より前に始まるもの（to が空なら終わりなし） */
async function loadReservationsBetween(env: Env, apps: ParkingApps, code: string, from: string, to: string) {
  const after = jstToKintone(from + 'T00:00');
  const conditions = [`parking = "${code}"`, `status in ("${ACTIVE}")`, `end_at > "${after}"`];
  if (to) {
    const before = jstToKintone(addDays(to, 1) + 'T00:00');
    conditions.push(`start_at < "${before}"`);
  }
  const records = await fetchAllRecords<ReservationRecord>(env, apps.reservation, RESERVATION_FIELDS, conditions.join(' and '));
  return records.map(toReservationView).sort((a, b) => a.start.localeCompare(b.start));
}

/** 切り替えの状態と、今日からの予約（来客用を終える前に確かめるため） */
async function handleUsageSpace(id: string, env: Env, apps: ParkingApps, origin?: string): Promise<Response> {
  const record = await loadUsageSpace(env, apps, id);
  if (!record || !isSwitchListed(record)) return jsonResponse({ error: 'Not found' }, 404, origin);
  const today = todayJst();
  const reservations = await loadReservationsBetween(env, apps, record.code.value, today, '');
  return jsonResponse(
    { date: today, space: { ...toUsageSpaceView(record, today), note: record.note?.value ?? '' }, reservations },
    200,
    origin
  );
}

/** M_駐車場の書き込みを kintone が断ったときに、画面に出すことば */
function usageRejectedMessage(error: KintoneError): string {
  if (error.code === 'GAIA_CO02' || error.code === 'GAIA_CO04') {
    return 'ほかの人が先にこの駐車場を変えました。画面を開き直して、もう一度切り替えてください';
  }
  if (error.status === 403) return 'M_駐車場を書き換える権限がありません。管理者に、API トークンの権限（編集）を確かめるよう頼んでください';
  return '切り替えを保存できませんでした。管理者に相談してください';
}

async function handleUsageSwitch(
  id: string,
  request: Request,
  env: Env,
  apps: ParkingApps,
  payload: JWTPayload,
  origin?: string
): Promise<Response> {
  const parsed = parseUsageSwitchInput(await readJsonBody(request));
  if (!parsed.ok) return invalid(parsed.errors, origin);
  const record = await loadUsageSpace(env, apps, id);
  if (!record || !isSwitchListed(record)) return jsonResponse({ error: 'Not found' }, 404, origin);
  const input = parsed.value;
  if (record.$revision.value !== input.revision) {
    return invalid(['ほかの人が先にこの駐車場を変えました。画面を開き直して、もう一度切り替えてください'], origin);
  }
  const today = todayJst();
  const view = toUsageSpaceView(record, today);
  const rows = periodRows(record);
  const plan =
    input.action === 'start'
      ? planStart(view, rows, input, today, payload.sub)
      : planEnd(view, rows, input, today, payload.sub);
  if (!plan.ok) return invalid(plan.errors, origin);
  const check = plan.value.reservationCheck;
  if (check) {
    const left = await loadReservationsBetween(env, apps, view.code, check.from, check.to);
    if (left.length > 0) {
      const list = left.map((r) => `${r.start.replace('T', ' ')}〜${r.end.replace('T', ' ')}（予約番号 ${r.id}）`);
      return invalid(
        [`最後の日より後に予約が残っています。窓口で連絡して取り消してから、もう一度終えてください: ${list.join('、')}`],
        origin
      );
    }
  }
  try {
    const data = await kintoneSend<{ revision?: string }>(env, 'PUT', '/k/v1/record.json', apps.space, {
      app: apps.space,
      id,
      revision: input.revision,
      record: {
        usage: { value: plan.value.usage },
        periods: { value: toPeriodsValue(plan.value.rows) },
        note: { value: appendNote(record.note?.value ?? '', plan.value.noteLine) },
      },
    });
    return jsonResponse({ id, revision: String(data.revision ?? ''), usage: plan.value.usage }, 200, origin);
  } catch (error) {
    if (error instanceof KintoneError && [400, 403, 409].includes(error.status)) {
      logRejected('駐車場の切り替え', error);
      return jsonResponse({ error: 'kintone_rejected', messages: [usageRejectedMessage(error)] }, 409, origin);
    }
    throw error;
  }
}

/** 駐車場の切り替え（OFFICE.md 0-9-1-2）の経路 */
async function routeParkingUsage(
  request: Request,
  env: Env,
  apps: ParkingApps,
  payload: JWTPayload,
  path: string,
  origin?: string
): Promise<Response> {
  if (request.method === 'GET' && path === '/office/parking-usage') return handleUsageSpaces(env, apps, origin);
  const usage = /^\/office\/parking-usage\/(\d{1,10})$/.exec(path);
  if (usage && request.method === 'GET') return handleUsageSpace(usage[1], env, apps, origin);
  if (usage && request.method === 'POST') return handleUsageSwitch(usage[1], request, env, apps, payload, origin);
  return jsonResponse({ error: 'Not found' }, 404, origin);
}

/** 予約の API の経路。予約の API でなければ null */
async function routeParking(
  request: Request,
  env: Env,
  payload: JWTPayload,
  path: string,
  origin?: string
): Promise<Response | null> {
  if (!path.startsWith('/office/parking-')) return null;
  const apps = parkingApps(env);
  if (!apps) {
    console.error('[Office] KINTONE_APP_ID_PARKING_SECTION, _SPACE or _RESERVATION is not set');
    return jsonResponse({ error: 'Server configuration error' }, 500, origin);
  }
  if (request.method === 'GET' && path === '/office/parking-spaces') return handleParkingSpaces(env, apps, origin);
  if (request.method === 'GET' && path === '/office/parking-reservations') {
    return handleReservations(new URL(request.url), env, apps, origin);
  }
  if (request.method === 'POST' && path === '/office/parking-reservations') {
    return handleReservationCreate(request, env, apps, payload, origin);
  }
  const match = /^\/office\/parking-reservations\/(\d{1,10})(\/cancel)?$/.exec(path);
  if (match && request.method === 'PATCH' && !match[2]) {
    return handleReservationUpdate(match[1], request, env, apps, payload, origin);
  }
  if (match && request.method === 'POST' && match[2]) return handleReservationCancel(match[1], env, apps, origin);
  if (path.startsWith('/office/parking-usage')) return routeParkingUsage(request, env, apps, payload, path, origin);
  return jsonResponse({ error: 'Not found' }, 404, origin);
}

function ledgerApps(env: Env): LedgerApps | null {
  if (!env.KINTONE_APP_ID_MEMBER || !env.KINTONE_APP_ID_LEDGER_LOG) return null;
  return {
    member: env.KINTONE_APP_ID_MEMBER,
    ownership: env.KINTONE_APP_ID_OWNERSHIP,
    parking: env.KINTONE_APP_ID_PARKING || undefined,
    log: env.KINTONE_APP_ID_LEDGER_LOG,
  };
}

async function route(
  request: Request,
  env: Env,
  payload: JWTPayload,
  path: string,
  origin?: string
): Promise<Response> {
  if (request.method === 'GET' && path === '/office/me') {
    return jsonResponse({ code: payload.sub, name: payload.name }, 200, origin);
  }
  if (request.method === 'GET' && path === '/office/units') {
    return handleUnits(env, origin);
  }
  const unitMatch = /^\/office\/units\/([^/]+)$/.exec(path);
  if (request.method === 'GET' && unitMatch) {
    const name = unitMatch[1];
    if (!PROPERTY_NAME_PATTERN.test(name)) return jsonResponse({ error: 'Not found' }, 404, origin);
    return handleUnitDetail(env, name, origin);
  }
  if (request.method === 'GET' && path === '/office/parking') {
    return handleParking(env, origin);
  }
  if (request.method === 'GET' && path === '/office/dues') {
    return handleDues(env, origin);
  }
  const parking = await routeParking(request, env, payload, path, origin);
  if (parking) return parking;
  if (!path.startsWith('/office/ledger') && !path.startsWith('/office/records')) {
    return jsonResponse({ error: 'Not found' }, 404, origin);
  }
  const apps = ledgerApps(env);
  if (!apps) {
    console.error('[Office] KINTONE_APP_ID_MEMBER or KINTONE_APP_ID_LEDGER_LOG is not set');
    return jsonResponse({ error: 'Server configuration error' }, 500, origin);
  }
  if (request.method === 'POST' && path === '/office/ledger/preview') {
    return handlePreview(request, env, apps, payload, origin);
  }
  if (request.method === 'POST' && path === '/office/ledger') {
    return handleApply(request, env, apps, payload, origin);
  }
  if (request.method === 'POST' && path === '/office/records/preview') {
    return handleRecordPreview(request, env, apps, payload, origin);
  }
  if (request.method === 'POST' && path === '/office/records') {
    return handleRecordApply(request, env, apps, payload, origin);
  }
  if (request.method === 'GET' && path === '/office/ledger/logs') {
    return handleLogs(new URL(request.url), env, apps, origin);
  }
  const match = /^\/office\/ledger\/logs\/(\d{1,10})\/cancel$/.exec(path);
  if (request.method === 'POST' && match) {
    return handleCancel(match[1], env, apps, payload, origin);
  }
  return jsonResponse({ error: 'Not found' }, 404, origin);
}

/**
 * 駐車の終了から 1 年たった予約の、来客の氏名と車のナンバーを空にする（OFFICE.md 0-9-3-1。定期実行）。
 * レコードは消さない（API トークンに削除の権限を付けない）。予約の日時・駐車場・料金・予約者は残す。
 * 1 回に空にするのは GUEST_CLEAR_LIMIT 件まで。残りは次の日の実行で当たる。空にした数を返す
 */
async function clearExpiredGuests(env: Env, apps: ParkingApps, today: string = todayJst()): Promise<number> {
  const data = await kintoneSend<{ records: { $id: { value: string } }[] }>(env, 'GET', '/k/v1/records.json', apps.reservation, undefined, {
    app: apps.reservation,
    query: `${expiredGuestQuery(today)} order by $id asc limit ${GUEST_CLEAR_LIMIT}`,
    'fields[0]': '$id',
  });
  const ids = data.records.map((r) => recordId(r.$id?.value)).filter(Boolean);
  let cleared = 0;
  for (const records of guestClearBatches(ids)) {
    try {
      await kintoneSend(env, 'PUT', '/k/v1/records.json', apps.reservation, { app: apps.reservation, records });
    } catch (error) {
      if (error instanceof KintoneError) logRejected('来客の氏名・ナンバーを空にする', error);
      throw error;
    }
    cleared += records.length;
  }
  return cleared;
}

/**
 * 空いた契約駐車場を来客用にした期間が終わったら、用途を「契約」に戻す（OFFICE.md 0-9-1-2。定期実行）。
 * 戻すのは、来客用の駐車場で、切り替えの画面で足した期間（SWITCH_LABEL）がすべて今日より前に終わったものだけ。
 * 備考に 1 行足す。戻した数を返す
 */
async function revertEndedVisitorSpaces(env: Env, apps: ParkingApps, today: string = todayJst()): Promise<number> {
  const records = await fetchAllRecords<UsageSpaceRecord>(env, apps.space, ['$id', 'usage', 'periods', 'note'], 'usage in ("来客用")');
  const targets = revertTargets(records, today);
  for (let i = 0; i < targets.length; i += GUEST_CLEAR_BATCH) {
    const batch = targets.slice(i, i + GUEST_CLEAR_BATCH);
    try {
      await kintoneSend(env, 'PUT', '/k/v1/records.json', apps.space, { app: apps.space, records: batch });
    } catch (error) {
      if (error instanceof KintoneError) logRejected('来客用の期間が終わった駐車場を契約に戻す', error);
      throw error;
    }
  }
  return targets.length;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname.replace(/\/$/, '');
    const origin = request.headers.get('Origin') || undefined;

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(origin) });
    }
    if (
      !env.JWT_SECRET ||
      !env.KINTONE_DOMAIN ||
      !env.KINTONE_API_TOKEN_OFFICE ||
      !env.KINTONE_APP_ID_PROPERTY ||
      !env.KINTONE_APP_ID_OWNERSHIP
    ) {
      console.error('[Office] Required environment variables are not set');
      return jsonResponse({ error: 'Server configuration error' }, 500, origin);
    }

    if (request.method === 'GET' && path === MEMBER_RESERVATIONS_PATH) {
      try {
        return await handleMemberReservations(request, env, origin);
      } catch (error) {
        console.error('[Office] Error:', error instanceof Error ? error.message : error);
        return jsonResponse({ error: 'Internal server error' }, 500, origin);
      }
    }

    const auth = await authenticateClerk(request, env, origin);
    if (auth instanceof Response) {
      return auth;
    }
    try {
      return await route(request, env, auth, path, origin);
    } catch (error) {
      console.error('[Office] Error:', error instanceof Error ? error.message : error);
      return jsonResponse({ error: 'Internal server error' }, 500, origin);
    }
  },

  // 定期実行（wrangler.office.toml の [triggers]）: 保存期間を過ぎた来客の氏名・ナンバーを空にする。
  // 来客用の期間が終わった駐車場の用途を契約に戻す。予約のアプリをまだ設定していなければ何もしない。
  // 片方が失敗してももう片方は動かし、失敗は最後に投げて、Worker のエラーに数えさせる
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    const apps = parkingApps(env);
    if (!env.KINTONE_DOMAIN || !env.KINTONE_API_TOKEN_OFFICE || !apps) return;
    const [guests, spaces] = await Promise.allSettled([clearExpiredGuests(env, apps), revertEndedVisitorSpaces(env, apps)]);
    if (guests.status === 'fulfilled') console.log(`[Office] Cleared guest name and car number of ${guests.value} reservations`);
    if (spaces.status === 'fulfilled') console.log(`[Office] Reverted ${spaces.value} visitor parking spaces to contract`);
    const failed = [guests, spaces].find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed) throw failed.reason;
  },
};
