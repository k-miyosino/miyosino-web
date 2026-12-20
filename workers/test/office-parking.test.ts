/**
 * 来客用・臨時駐車場の予約（OFFICE.md 0-9）: 料金・予約できるか・重なり・入力の確かめ（_office-parking.ts）と、
 * office Worker の予約の API（kintone は fetch を差し替える）
 */

import { describe, expect, it } from 'vitest';
import office from '../api/office';
import {
  ParkingSpaceRecord,
  ReservationRecord,
  ReservationView,
  addDays,
  calculateFee,
  countNights,
  expiredGuestQuery,
  findConflicts,
  nightlyFee,
  guestClearBatches,
  isListedSpace,
  jstToKintone,
  kintoneToJst,
  parseRange,
  parseReservationInput,
  reservableError,
  sortSections,
  sortSpaces,
  toSectionView,
  toSpaceView,
} from '../api/_office-parking';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

// ---- テストのデータ ----

function space(
  code: string,
  usage: string,
  options: { availability?: string; periods?: [string, string, string][]; section?: string; number?: string } = {}
): ParkingSpaceRecord {
  return {
    $id: { value: code.length.toString() },
    code: { value: code },
    number: { value: options.number ?? code.split('-')[1] ?? '' },
    section: { value: options.section ?? code.split('-')[0] },
    name: { value: '' },
    usage: { value: usage },
    availability: { value: options.availability ?? '使用可' },
    periods: {
      value: (options.periods ?? []).map(([label, start, end]) => ({
        value: { period_label: { value: label }, period_start: { value: start }, period_end: { value: end } },
      })),
    },
  };
}

function reservation(
  id: string,
  parking: string,
  start: string,
  end: string,
  status = '予約中',
  extra: Partial<Record<keyof ReservationRecord, { value: unknown }>> = {}
): ReservationRecord {
  return {
    $id: { value: id },
    $revision: { value: '3' },
    parking: { value: parking },
    parking_section: { value: parking.split('-')[0] },
    parking_name: { value: '' },
    parking_usage: { value: '来客用' },
    start_at: { value: jstToKintone(start) },
    end_at: { value: jstToKintone(end) },
    property: { value: '01-101' },
    reserver: { value: [{ code: '01101yamada', name: '山田 太郎' }] },
    proxy: { value: [] },
    guest_name: { value: '山田 花子' },
    car_number: { value: '所沢 500 あ 12-34' },
    amount: { value: '300' },
    payment: { value: '未収' },
    paid_on: { value: null },
    status: { value: status },
    clerk: { value: 'clerk-a' },
    note: { value: '' },
    ...extra,
  } as ReservationRecord;
}

function view(id: string, parking: string, start: string, end: string, status = '予約中'): ReservationView {
  return {
    id,
    revision: '1',
    parking,
    section: '',
    parkingName: parking,
    usage: '来客用',
    start,
    end,
    property: '',
    reserver: '',
    reserverName: '',
    proxy: false,
    guestName: '',
    carNumber: '',
    amount: 0,
    payment: '未収',
    paidOn: '',
    status,
    clerk: '',
    note: '',
  };
}

const NOW = '2026-12-19T10:00';

// ---- 時刻 ----

describe('時刻の変換', () => {
  it('日本時間と kintone の日時（UTC）を行き来する', () => {
    expect(jstToKintone('2026-12-19T18:00')).toBe('2026-12-19T09:00:00Z');
    expect(jstToKintone('2026-12-20T08:00')).toBe('2026-12-19T23:00:00Z');
    expect(kintoneToJst('2026-12-19T23:00:00Z')).toBe('2026-12-20T08:00');
    expect(kintoneToJst('2026-12-19T23:00Z')).toBe('2026-12-20T08:00');
  });

  it('形の違う日時は空にする', () => {
    expect(kintoneToJst('2026-12-19 23:00')).toBe('');
    expect(kintoneToJst(null)).toBe('');
  });

  it('日付に日数を足す（月・年をまたぐ）', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

// ---- 料金 ----

describe('料金（午後 6 時〜翌午前 9 時に 1 時間でもかかれば 1 晩）', () => {
  it.each([
    ['2026-12-19T13:00', '2026-12-19T17:00', 0], // 昼だけ
    ['2026-12-19T17:00', '2026-12-19T19:00', 1], // 夜にかかる
    ['2026-12-19T08:00', '2026-12-19T10:00', 1], // 前の晩（朝 9 時まで）にかかる
    ['2026-12-19T20:00', '2026-12-20T20:00', 2], // 2 晩
    ['2026-12-19T09:00', '2026-12-19T18:00', 0], // 端が触れるだけ
    ['2026-12-19T18:00', '2026-12-20T09:00', 1], // ちょうど 1 晩
    ['2026-12-29T10:00', '2027-01-03T10:00', 5], // 年をまたぐ（12/29〜1/2 の晩）
  ])('%s〜%s → %i 晩', (start, end, nights) => {
    expect(countNights(start, end)).toBe(nights);
  });

  it('料金 = 晩の数 × 1 晩の料金（広場の臨時は 0 円）', () => {
    expect(calculateFee('2026-12-19T20:00', '2026-12-20T20:00', '300')).toBe(600);
    expect(calculateFee('2026-12-19T20:00', '2026-12-20T20:00', '0')).toBe(0);
    expect(calculateFee('2026-12-19T20:00', '2026-12-20T20:00', '')).toBe(0);
  });
});

// ---- 駐車場 ----

describe('予約できる駐車場か', () => {
  const visitor = toSpaceView(space('来客-1', '来客用'));
  const plaza = toSpaceView(space('広場-1', '臨時', { periods: [['2026 年末年始', '2026-12-29', '2027-01-03']] }));
  const office = toSpaceView(space('A-A', '事務所用', { periods: [['2026 年末年始', '2026-12-29', '2027-01-03']] }));

  it('来客用で期間がなければ、いつでも予約できる', () => {
    expect(reservableError(visitor, '2027-05-01T10:00', '2027-05-01T20:00')).toBeNull();
  });

  it('臨時・事務所用は期間の中だけ（期間の終了日の翌日 0 時まで）', () => {
    expect(reservableError(plaza, '2026-12-29T00:00', '2027-01-04T00:00')).toBeNull();
    expect(reservableError(plaza, '2026-12-28T20:00', '2026-12-29T10:00')).toContain('予約できる期間');
    expect(reservableError(office, '2027-01-03T10:00', '2027-01-04T01:00')).toContain('2026 年末年始');
  });

  it('期間のない臨時は予約できない', () => {
    const noPeriod = toSpaceView(space('広場-10', '臨時'));
    expect(reservableError(noPeriod, '2026-12-29T10:00', '2026-12-29T12:00')).toContain('期間が決まっていません');
  });

  it('来客用でも期間の行があれば、その期間だけ', () => {
    const limited = toSpaceView(space('来客-2', '来客用', { periods: [['工事明け', '2027-02-01', '2027-02-28']] }));
    expect(reservableError(limited, '2027-01-31T10:00', '2027-01-31T12:00')).toContain('工事明け');
    expect(reservableError(limited, '2027-02-10T10:00', '2027-02-10T12:00')).toBeNull();
  });

  it('終了日が空の期間は、開始日からずっと予約できる（終わり未定）', () => {
    const openEnded = toSpaceView(space('B-7', '来客用', { periods: [['契約が空いた', '2027-01-01', '']] }));
    expect(openEnded.periods).toEqual([{ label: '契約が空いた', start: '2027-01-01', end: '' }]);
    expect(reservableError(openEnded, '2026-12-31T20:00', '2027-01-01T08:00')).toContain('2027-01-01〜終わり未定');
    expect(reservableError(openEnded, '2027-01-01T00:00', '2027-01-01T10:00')).toBeNull();
    expect(reservableError(openEnded, '2027-12-31T20:00', '2028-01-02T09:00')).toBeNull();
  });

  it('使用停止・契約は予約できない', () => {
    expect(reservableError(toSpaceView(space('来客-3', '来客用', { availability: '使用停止' })), NOW, NOW)).toContain('使えません');
    expect(reservableError(toSpaceView(space('B-1', '契約')), NOW, NOW)).toContain('予約できる駐車場ではありません');
  });

  it('一覧に出すのは予約できる用途で、廃止していないもの', () => {
    expect(isListedSpace(visitor)).toBe(true);
    expect(isListedSpace(toSpaceView(space('B-1', '契約')))).toBe(false);
    expect(isListedSpace(toSpaceView(space('来客-4', '来客用', { availability: '廃止' })))).toBe(false);
    expect(isListedSpace(toSpaceView(space('来客-5', '来客用', { availability: '使用停止' })))).toBe(true);
  });

  it('おかしな期間の行（日付が空・逆）は数えない', () => {
    const broken = toSpaceView(
      space('広場-2', '臨時', { periods: [['空', '', ''], ['逆', '2027-01-03', '2026-12-29'], ['正', '2026-08-13', '2026-08-16']] })
    );
    expect(broken.periods.map((p) => p.label)).toEqual(['正']);
  });

  it('区画は並び順、駐車場は区画の順・番号の順（数は数として、A・B は後ろ）', () => {
    const sections = sortSections([
      toSectionView({ section: { value: '広場' }, sort_order: { value: '15' }, map_x: { value: '610' }, map_y: { value: '198' }, map_w: { value: '49' }, map_h: { value: '37' }, note: { value: '' } }),
      toSectionView({ section: { value: 'A' }, sort_order: { value: '1' }, map_x: { value: '' }, map_y: { value: '' }, map_w: { value: '' }, map_h: { value: '' }, note: { value: '' } }),
    ]);
    expect(sections.map((s) => s.section)).toEqual(['A', '広場']);
    expect(sections[0].map).toBeNull();
    expect(sections[1].map).toEqual({ x: 610, y: 198, width: 49, height: 37 });
    const spaces = sortSpaces(
      [space('広場-10', '臨時'), space('A-B', '事務所用'), space('広場-2', '臨時'), space('A-A', '事務所用')].map(toSpaceView),
      sections
    );
    expect(spaces.map((s) => s.code)).toEqual(['A-A', 'A-B', '広場-2', '広場-10']);
  });
});

// ---- 重なり ----

describe('予約の重なり', () => {
  const existing = [
    view('1', '来客-1', '2026-12-20T10:00', '2026-12-20T12:00'),
    view('2', '来客-1', '2026-12-20T14:00', '2026-12-20T16:00', '取り消し'),
    view('3', '来客-2', '2026-12-20T10:00', '2026-12-20T12:00'),
  ];

  it('同じ駐車場の予約中の予約と重なれば見つける', () => {
    expect(findConflicts(existing, '来客-1', '2026-12-20T11:00', '2026-12-20T13:00').map((r) => r.id)).toEqual(['1']);
  });

  it('端が触れるだけ・取り消した予約・ほかの駐車場は重ならない', () => {
    expect(findConflicts(existing, '来客-1', '2026-12-20T12:00', '2026-12-20T13:00')).toEqual([]);
    expect(findConflicts(existing, '来客-1', '2026-12-20T14:00', '2026-12-20T15:00')).toEqual([]);
  });

  it('変える予約そのものとは重ならない', () => {
    expect(findConflicts(existing, '来客-1', '2026-12-20T10:00', '2026-12-20T13:00', '1')).toEqual([]);
  });
});

// ---- 入力 ----

describe('予約の入力', () => {
  const base = {
    parking: '来客-1',
    start: '2026-12-20T17:00',
    end: '2026-12-20T19:00',
    property: '01-101',
    reserver: '01101yamada',
    guestName: '山田 花子',
    carNumber: '所沢 500 あ 12-34',
  };

  it('正しい入力を受け付ける（料金は送られなければ null、受け取りは未収）', () => {
    const parsed = parseReservationInput(base, NOW);
    expect(parsed).toEqual({
      ok: true,
      value: { ...base, proxy: false, amount: null, payment: '未収', paidOn: '', note: '', revision: '' },
    });
  });

  it('正時でない・終了が開始より前・過ぎた日・1 年より先・長すぎる予約は断る', () => {
    const errorsOf = (patch: object) => {
      const parsed = parseReservationInput({ ...base, ...patch }, NOW);
      return parsed.ok ? [] : parsed.errors;
    };
    expect(errorsOf({ start: '2026-12-20T17:30' })[0]).toContain('正時');
    expect(errorsOf({ end: '2026-12-20T17:00' })[0]).toContain('開始より後');
    expect(errorsOf({ start: '2026-12-18T17:00' })[0]).toContain('過ぎた日');
    expect(errorsOf({ start: '2027-12-21T10:00', end: '2027-12-21T12:00' })[0]).toContain('365 日先');
    expect(errorsOf({ end: '2027-01-30T10:00' })[0]).toContain('31 日');
    // 今日のうちの過ぎた時間は、窓口で後から入れられるように受ける
    expect(errorsOf({ start: '2026-12-19T08:00', end: '2026-12-19T09:00' })).toEqual([]);
  });

  it('変更で開始が元のままなら、過ぎた日でも受ける（駐車のあとに受領済みにする）', () => {
    const past = { ...base, start: '2026-12-10T17:00', end: '2026-12-10T19:00', revision: '4', payment: '受領済み' };
    expect(parseReservationInput(past, NOW, { requireRevision: true, existingStart: '2026-12-10T17:00' }).ok).toBe(true);
    expect(parseReservationInput(past, NOW, { requireRevision: true, existingStart: '2026-12-10T18:00' }).ok).toBe(false);
  });

  it('変更では版が要る', () => {
    const parsed = parseReservationInput(base, NOW, { requireRevision: true });
    expect(parsed.ok ? [] : parsed.errors).toEqual([expect.stringContaining('版')]);
  });

  it('代理の予約では来客の氏名が要る', () => {
    const parsed = parseReservationInput({ ...base, proxy: true, guestName: '' }, NOW);
    expect(parsed.ok ? [] : parsed.errors).toEqual([expect.stringContaining('代理')]);
  });

  it('駐車場コードに引用符やバックスラッシュは入れられない（kintone のクエリに入れるため）', () => {
    expect(parseReservationInput({ ...base, parking: 'A-1" or "1"="1' }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, parking: 'A-1\\' }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, parking: '広場-3' }, NOW).ok).toBe(true);
  });

  it('受領済みで受領日がなければ今日、未収なら受領日を空にする', () => {
    const paid = parseReservationInput({ ...base, payment: '受領済み' }, NOW);
    expect(paid.ok && paid.value.paidOn).toBe('2026-12-19');
    const unpaid = parseReservationInput({ ...base, payment: '未収', paidOn: '2026-12-19' }, NOW);
    expect(unpaid.ok && unpaid.value.paidOn).toBe('');
  });

  it('料金は 0 以上の整数。文字列や小数は断る', () => {
    expect(parseReservationInput({ ...base, amount: 600 }, NOW).ok).toBe(true);
    expect(parseReservationInput({ ...base, amount: '600' }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, amount: 1.5 }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, amount: -1 }, NOW).ok).toBe(false);
  });

  it('改行などの制御文字を消し、長すぎる文字は断る', () => {
    const parsed = parseReservationInput({ ...base, guestName: '山田\n花子', note: '1 行目\n2 行目\u0007' }, NOW);
    expect(parsed.ok && parsed.value.guestName).toBe('山田花子');
    expect(parsed.ok && parsed.value.note).toBe('1 行目\n2 行目');
  });

  it('予約者は kintone のログイン名（氏名や引用符の入ったものは断る）', () => {
    expect(parseReservationInput({ ...base, reserver: '山田 太郎' }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, reserver: '' }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, reserver: 'a"b' }, NOW).ok).toBe(false);
    expect(parseReservationInput({ ...base, reserver: 'jimukyokucho@example.jp' }, NOW).ok).toBe(true);
  });

  it('一覧の期間は日付で、62 日まで', () => {
    expect(parseRange(null, null, '2026-12-19')).toEqual({ from: '2026-12-19', to: '2026-12-19' });
    expect(parseRange('2026-12-01', '2027-01-31', '2026-12-19')).toEqual({ from: '2026-12-01', to: '2027-01-31' });
    expect(parseRange('2026-12-01', '2027-02-02', '2026-12-19')).toBeNull();
    expect(parseRange('2026-12-20', '2026-12-19', '2026-12-19')).toBeNull();
    expect(parseRange('2026-12-01"', null, '2026-12-19')).toBeNull();
  });
});

// ---- Worker の API ----

const WORKER = 'https://miyosino-office.example.workers.dev';
const KINTONE_DOMAIN = 'example.cybozu.com';
const env = {
  JWT_SECRET: TEST_SECRET,
  KINTONE_DOMAIN,
  KINTONE_API_TOKEN_OFFICE: 'token',
  KINTONE_APP_ID_PROPERTY: '40',
  KINTONE_APP_ID_OWNERSHIP: '44',
  KINTONE_APP_ID_PARKING_SECTION: '150',
  KINTONE_APP_ID_PARKING_SPACE: '118',
  KINTONE_APP_ID_PARKING_RESERVATION: '151',
};

async function call(path: string, init: RequestInit = {}, environment: Parameters<typeof office.fetch>[1] = env): Promise<Response> {
  const token = await makeToken({ clerk: true, sub: 'clerk-a', name: '事務 花子' });
  return office.fetch(
    new Request(`${WORKER}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } }),
    environment
  );
}

/** kintone の差し替え: アプリごとの records.json の答えと、record.json への書き込みを記録する */
function stubKintone(data: { spaces?: ParkingSpaceRecord[]; reservations?: ReservationRecord[]; record?: ReservationRecord; writeStatus?: number; writeBody?: unknown }) {
  return stubFetch((url, init) => {
    if (url.host !== KINTONE_DOMAIN) return undefined;
    const app = url.searchParams.get('app');
    if (url.pathname === '/k/v1/records.json') {
      if (app === '150') return json({ records: [] });
      if (app === '118') {
        const query = url.searchParams.get('query') ?? '';
        const code = /code = "([^"]+)"/.exec(query)?.[1];
        return json({ records: (data.spaces ?? []).filter((s) => !code || s.code.value === code) });
      }
      if (app === '151') return json({ records: data.reservations ?? [] });
    }
    if (url.pathname === '/k/v1/record.json') {
      if (!init?.method || init.method === 'GET') {
        return data.record ? json({ record: data.record }) : json({ code: 'GAIA_RE01' }, 404);
      }
      return json(data.writeBody ?? { id: '77', revision: '5' }, data.writeStatus ?? 200);
    }
    return undefined;
  });
}

function bodyOf(calls: { url: URL; init: RequestInit | undefined }[], method: string) {
  const write = calls.find((c) => c.url.pathname === '/k/v1/record.json' && c.init?.method === method);
  return write ? JSON.parse(String(write.init?.body)) : undefined;
}

function futureInput(patch: object = {}) {
  // 実行する日によらないよう、明日の夕方の予約にする
  const tomorrow = addDays(new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10), 1);
  return {
    parking: '来客-1',
    start: `${tomorrow}T17:00`,
    end: `${tomorrow}T19:00`,
    property: '01-101',
    reserver: '01101yamada',
    guestName: '山田 花子',
    carNumber: '所沢 500 あ 12-34',
    ...patch,
  };
}

describe('office Worker の予約の API', () => {
  it('予約のアプリを設定していなければ 500', async () => {
    stubFetch();
    const { KINTONE_APP_ID_PARKING_RESERVATION: _omit, ...partial } = env;
    const response = await call('/office/parking-spaces', {}, partial);
    expect(response.status).toBe(500);
  });

  it('事務員でなければ 403', async () => {
    stubFetch();
    const token = await makeToken({});
    const response = await office.fetch(
      new Request(`${WORKER}/office/parking-spaces`, { headers: { Authorization: `Bearer ${token}` } }),
      env
    );
    expect(response.status).toBe(403);
  });

  it('予約できる駐車場だけを返す（契約・廃止は出さない）', async () => {
    stubKintone({ spaces: [space('来客-1', '来客用'), space('B-1', '契約'), space('来客-9', '来客用', { availability: '廃止' })] });
    const response = await call('/office/parking-spaces');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { spaces: { code: string }[] };
    expect(body.spaces.map((s) => s.code)).toEqual(['来客-1']);
  });

  it('予約の一覧は、期間にかかる予約を日本時間で返す', async () => {
    const calls = stubKintone({ reservations: [reservation('5', '来客-1', '2026-12-20T17:00', '2026-12-20T19:00')] });
    const response = await call('/office/parking-reservations?from=2026-12-20&to=2026-12-21');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { reservations: ReservationView[] };
    expect(body.reservations[0]).toMatchObject({
      id: '5',
      start: '2026-12-20T17:00',
      end: '2026-12-20T19:00',
      reserver: '01101yamada',
      reserverName: '山田 太郎',
      guestName: '山田 花子',
    });
    // 期間は日本時間の 0 時を UTC にして問い合わせる（12/20 0 時〜12/22 0 時）
    const query = calls.find((c) => c.url.searchParams.get('app') === '151')?.url.searchParams.get('query');
    expect(query).toContain('start_at < "2026-12-21T15:00:00Z" and end_at > "2026-12-19T15:00:00Z"');
  });

  it('予約の一覧の期間がおかしければ 400', async () => {
    stubFetch();
    expect((await call('/office/parking-reservations?from=2026-12-01&to=2027-03-01')).status).toBe(400);
  });

  it('予約すると、料金を晩の数で出し、予約中・受け付けた事務員を入れて書く', async () => {
    const calls = stubKintone({ spaces: [space('来客-1', '来客用')] });
    const response = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput()) });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: '77', amount: 300 });
    const sent = bodyOf(calls, 'POST');
    expect(sent.app).toBe('151');
    expect(sent.record).toMatchObject({
      parking: { value: '来客-1' },
      amount: { value: '300' },
      status: { value: '予約中' },
      clerk: { value: 'clerk-a' },
      payment: { value: '未収' },
      proxy: { value: [] },
      reserver: { value: [{ code: '01101yamada' }] },
    });
    expect(sent.record.start_at.value).toMatch(/T08:00:00Z$/);
  });

  it('料金を送れば、その料金で書く（事務局員が直したとき）', async () => {
    const calls = stubKintone({ spaces: [space('来客-1', '来客用')] });
    await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput({ amount: 0 })) });
    expect(bodyOf(calls, 'POST').record.amount).toEqual({ value: '0' });
  });

  it('ほかの予約と重なれば、書かずに 400 で知らせる', async () => {
    const input = futureInput();
    const calls = stubKintone({
      spaces: [space('来客-1', '来客用')],
      reservations: [reservation('9', '来客-1', input.start, input.end)],
    });
    const response = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(input) });
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain('予約番号 9');
    expect(bodyOf(calls, 'POST')).toBeUndefined();
  });

  it('期間の外の臨時駐車場・M_駐車場にない駐車場は予約できない', async () => {
    stubKintone({ spaces: [space('広場-1', '臨時')] });
    const plaza = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput({ parking: '広場-1' })) });
    expect(plaza.status).toBe(400);
    const missing = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput({ parking: '来客-99' })) });
    expect(JSON.stringify(await missing.json())).toContain('M_駐車場にありません');
  });

  it('kintone が物件のルックアップで断れば、物件を確かめるよう知らせる', async () => {
    stubKintone({
      spaces: [space('来客-1', '来客用')],
      writeStatus: 400,
      writeBody: { code: 'GAIA_LO04', errors: { 'record.property.value': { messages: ['01-999 は…'] } } },
    });
    const response = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput({ property: '01-999' })) });
    expect(response.status).toBe(409);
    const text = JSON.stringify(await response.json());
    expect(text).toContain('物件が M_物件にありません');
    expect(text).not.toContain('01-999 は');
  });

  it('予約者のユーザーが kintone になければ、ログイン名を確かめるよう知らせる', async () => {
    stubKintone({
      spaces: [space('来客-1', '来客用')],
      writeStatus: 400,
      writeBody: { code: 'CB_VA01', errors: { 'record.reserver.value': { messages: ['ユーザー…'] } } },
    });
    const response = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput({ reserver: 'nobody' })) });
    const text = JSON.stringify(await response.json());
    expect(text).toContain('予約者の kintone ユーザーが見つかりません');
    expect(text).not.toContain('ユーザー…');
  });

  it('変えるときは版を付けて書き、自分自身とは重ならない。受け付けた事務員は元のまま', async () => {
    const input = futureInput();
    const current = reservation('9', '来客-1', input.start, input.end, '予約中', { clerk: { value: 'clerk-first' } });
    const calls = stubKintone({ spaces: [space('来客-1', '来客用')], reservations: [current], record: current });
    const response = await call('/office/parking-reservations/9', {
      method: 'PATCH',
      body: JSON.stringify({ ...input, revision: '3', payment: '受領済み' }),
    });
    expect(response.status).toBe(200);
    const sent = bodyOf(calls, 'PUT');
    expect(sent).toMatchObject({ app: '151', id: '9', revision: '3' });
    expect(sent.record.clerk).toEqual({ value: 'clerk-first' });
    expect(sent.record.payment).toEqual({ value: '受領済み' });
    expect(sent.record.status).toBeUndefined();
  });

  it('ほかの人が先に変えていれば（版が違う）409 で知らせる', async () => {
    const input = futureInput();
    const current = reservation('9', '来客-1', input.start, input.end);
    stubKintone({ spaces: [space('来客-1', '来客用')], record: current, writeStatus: 409, writeBody: { code: 'GAIA_CO02' } });
    const response = await call('/office/parking-reservations/9', { method: 'PATCH', body: JSON.stringify({ ...input, revision: '2' }) });
    expect(response.status).toBe(409);
    expect(JSON.stringify(await response.json())).toContain('ほかの人が先に');
  });

  it('取り消した予約は変えられない。ない予約は 404', async () => {
    const input = futureInput();
    stubKintone({ record: reservation('9', '来客-1', input.start, input.end, '取り消し') });
    const cancelled = await call('/office/parking-reservations/9', { method: 'PATCH', body: JSON.stringify({ ...input, revision: '3' }) });
    expect(cancelled.status).toBe(400);
    stubKintone({});
    expect((await call('/office/parking-reservations/10', { method: 'PATCH', body: '{}' })).status).toBe(404);
  });

  it('取り消すと状態だけを「取り消し」にする（レコードは消さない）。2 度目は何もしない', async () => {
    const current = reservation('9', '来客-1', '2026-12-20T17:00', '2026-12-20T19:00');
    const calls = stubKintone({ record: current });
    const response = await call('/office/parking-reservations/9/cancel', { method: 'POST' });
    expect(await response.json()).toEqual({ ok: true, alreadyCancelled: false });
    expect(bodyOf(calls, 'PUT')).toEqual({ app: '151', id: '9', revision: '3', record: { status: { value: '取り消し' } } });
    expect(calls.some((c) => c.init?.method === 'DELETE')).toBe(false);

    const again = stubKintone({ record: reservation('9', '来客-1', '2026-12-20T17:00', '2026-12-20T19:00', '取り消し') });
    expect(await (await call('/office/parking-reservations/9/cancel', { method: 'POST' })).json()).toEqual({
      ok: true,
      alreadyCancelled: true,
    });
    expect(bodyOf(again, 'PUT')).toBeUndefined();
  });

  it('CORS で PATCH を許す', async () => {
    const response = await office.fetch(new Request(`${WORKER}/office/parking-reservations/9`, { method: 'OPTIONS' }), env);
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('PATCH');
  });
});

describe('組合員が見る自分の予約', () => {
  async function callAsMember(sub: string) {
    const token = await makeToken({ sub });
    return office.fetch(
      new Request(`${WORKER}/office/my-parking-reservations`, { headers: { Authorization: `Bearer ${token}` } }),
      env
    );
  }

  it('事務員でなくても、自分が予約者の予約を新しい順に返す。来客の氏名・ナンバー・事務員・備考は出さない', async () => {
    const mine = reservation('5', '来客-1', '2026-12-20T17:00', '2026-12-20T19:00', '予約中', {
      reserver: { value: [{ code: 'user-a', name: '組合員 太郎' }] },
      note: { value: '内部のメモ' },
    });
    const older = reservation('3', '来客-2', '2026-11-01T10:00', '2026-11-01T12:00', '取り消し', {
      reserver: { value: [{ code: 'user-a', name: '組合員 太郎' }] },
    });
    // kintone の検索が誤ってほかの人の予約を返しても、Worker が除く
    const others = reservation('7', '来客-3', '2026-12-21T10:00', '2026-12-21T12:00');
    const calls = stubKintone({ reservations: [older, others, mine] });
    const response = await callAsMember('user-a');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { reservations: Record<string, unknown>[] };
    expect(body.reservations.map((r) => r.id)).toEqual(['5', '3']);
    expect(body.reservations[0]).toMatchObject({
      parkingName: '来客-1',
      start: '2026-12-20T17:00',
      end: '2026-12-20T19:00',
      reserverName: '組合員 太郎',
      amount: 300,
      payment: '未収',
      status: '予約中',
    });
    const text = JSON.stringify(body);
    for (const secret of ['山田 花子', '所沢 500', 'clerk-a', '内部のメモ']) expect(text).not.toContain(secret);

    const request = calls.find((c) => c.url.searchParams.get('app') === '151');
    expect(request?.url.searchParams.get('query')).toMatch(/^reserver in \("user-a"\) and end_at > "/);
    const fields = [...(request?.url.searchParams.entries() ?? [])].filter(([k]) => k.startsWith('fields')).map(([, v]) => v);
    expect(fields).toContain('reserver');
    for (const field of ['guest_name', 'car_number', 'clerk', 'note']) expect(fields).not.toContain(field);
  });

  it('ログイン名が分からない・クエリに入れられない形なら、kintone に問い合わせずに空を返す', async () => {
    const calls = stubKintone({ reservations: [] });
    for (const sub of ['kintone-user', 'a" or "1"="1']) {
      const response = await callAsMember(sub);
      expect(await response.json()).toEqual({ available: true, reservations: [] });
    }
    expect(calls.filter((c) => c.url.host === KINTONE_DOMAIN)).toHaveLength(0);
  });

  it('予約のアプリをまだ設定していなければ、エラーにせず available: false を返す（画面に欄を出さない）', async () => {
    stubFetch();
    const { KINTONE_APP_ID_PARKING_RESERVATION: _omit, ...partial } = env;
    const token = await makeToken({ sub: 'user-a' });
    const response = await office.fetch(
      new Request(`${WORKER}/office/my-parking-reservations`, { headers: { Authorization: `Bearer ${token}` } }),
      partial as typeof env
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ available: false, reservations: [] });
  });

  it('ログインしていなければ 401', async () => {
    stubFetch();
    const response = await office.fetch(new Request(`${WORKER}/office/my-parking-reservations`), env);
    expect(response.status).toBe(401);
  });

  it('ほかの経路は、組合員のトークンでは今までどおり 403', async () => {
    stubFetch();
    const token = await makeToken({ sub: 'user-a' });
    const response = await office.fetch(
      new Request(`${WORKER}/office/parking-reservations?from=2026-12-20`, { headers: { Authorization: `Bearer ${token}` } }),
      env
    );
    expect(response.status).toBe(403);
  });
});

describe('来客の氏名・ナンバーを空にする定期実行', () => {
  const scheduled = (environment: Parameters<typeof office.fetch>[1] = env) => office.scheduled({} as ScheduledController, environment);

  it('検索の条件は、駐車の終了が今日の 1 年前より前で、氏名かナンバーが残っているもの', () => {
    // 日本時間 2025-12-19 0:00 = UTC 2025-12-18 15:00
    expect(expiredGuestQuery('2026-12-19')).toBe('end_at < "2025-12-18T15:00:00Z" and (guest_name != "" or car_number != "")');
  });

  it('一括更新は 100 件ずつで、氏名とナンバーだけを送る', () => {
    const ids = Array.from({ length: 250 }, (_, i) => String(i + 1));
    const batches = guestClearBatches(ids);
    expect(batches.map((b) => b.length)).toEqual([100, 100, 50]);
    expect(batches[0][0]).toEqual({ id: '1', record: { guest_name: { value: '' }, car_number: { value: '' } } });
    expect(guestClearBatches([])).toEqual([]);
  });

  it('当たった予約の氏名とナンバーを空にする。レコードは消さない', async () => {
    const calls = stubFetch((url, init) => {
      if (url.host !== KINTONE_DOMAIN || url.pathname !== '/k/v1/records.json') return undefined;
      if (!init?.method || init.method === 'GET') return json({ records: [{ $id: { value: '3' } }, { $id: { value: '8' } }] });
      if (init.method === 'PUT') return json({ records: [] });
      return undefined;
    });
    await scheduled();
    const read = calls.find((c) => !c.init?.method || c.init.method === 'GET');
    expect(read?.url.searchParams.get('app')).toBe('151');
    expect(read?.url.searchParams.get('query')).toMatch(/^end_at < "[^"]+" and \(guest_name != "" or car_number != ""\) order by \$id asc limit 500$/);
    expect(read?.url.searchParams.get('fields[0]')).toBe('$id');
    const writes = calls.filter((c) => c.init?.method && c.init.method !== 'GET');
    expect(writes).toHaveLength(1);
    expect(writes[0].init?.method).toBe('PUT');
    expect(JSON.parse(String(writes[0].init?.body))).toEqual({
      app: '151',
      records: [
        { id: '3', record: { guest_name: { value: '' }, car_number: { value: '' } } },
        { id: '8', record: { guest_name: { value: '' }, car_number: { value: '' } } },
      ],
    });
  });

  it('当たる予約がなければ書き込まない', async () => {
    const calls = stubFetch((url) => (url.host === KINTONE_DOMAIN ? json({ records: [] }) : undefined));
    await scheduled();
    // 読むのは予約（151）と、来客用の期間が終わった駐車場を探す M_駐車場（118）だけ
    expect(calls.map((c) => c.url.searchParams.get('app')).sort()).toEqual(['118', '151']);
    expect(calls.every((c) => !c.init?.method || c.init.method === 'GET')).toBe(true);
  });

  it('予約のアプリをまだ設定していなければ、kintone に問い合わせない', async () => {
    const calls = stubFetch();
    const { KINTONE_APP_ID_PARKING_RESERVATION: _omit, ...partial } = env;
    await scheduled(partial as typeof env);
    expect(calls).toHaveLength(0);
  });

  it('kintone が書き込みを断ったら投げる（Worker のエラーに数えられる）', async () => {
    stubFetch((url, init) => {
      if (url.host !== KINTONE_DOMAIN) return undefined;
      if (init?.method === 'PUT') return json({ code: 'GAIA_NO01' }, 403);
      return json({ records: [{ $id: { value: '3' } }] });
    });
    await expect(scheduled()).rejects.toThrow();
  });
});

describe('アプリごとのトークン（KINTONE_API_TOKEN_OFFICE が「アプリ ID:トークン」の形）', () => {
  const byAppEnv = { ...env, KINTONE_API_TOKEN_OFFICE: '40:t40,44:t44,150:t150,118:t118,151:t151' };
  const tokenOf = (c: { init: RequestInit | undefined }) =>
    (c.init?.headers as Record<string, string> | undefined)?.['X-Cybozu-API-Token'];

  it('読むときは、そのアプリのトークンだけを送る', async () => {
    const calls = stubKintone({ spaces: [space('来客-1', '来客用')] });
    const response = await call('/office/parking-spaces', {}, byAppEnv);
    expect(response.status).toBe(200);
    const sent = calls.filter((c) => c.url.host === KINTONE_DOMAIN).map((c) => [c.url.searchParams.get('app'), tokenOf(c)]);
    expect(sent).toEqual(expect.arrayContaining([['150', 't150'], ['118', 't118']]));
    expect(sent).toHaveLength(2);
  });

  it('予約を書くときは、区画・駐車場・予約と、物件のルックアップの M_物件のトークンを送る', async () => {
    const calls = stubKintone({ spaces: [space('来客-1', '来客用')], reservations: [] });
    const response = await call('/office/parking-reservations', { method: 'POST', body: JSON.stringify(futureInput()) }, byAppEnv);
    expect(response.status).toBe(201);
    const write = calls.find((c) => c.url.pathname === '/k/v1/record.json' && c.init?.method === 'POST');
    expect(tokenOf(write!)).toBe('t150,t118,t151,t40');
  });

  it('要るアプリのトークンがなければ、kintone に送らずに 500', async () => {
    const calls = stubKintone({ spaces: [space('来客-1', '来客用')] });
    const { KINTONE_API_TOKEN_OFFICE: _omit, ...rest } = byAppEnv;
    const response = await call('/office/parking-spaces', {}, { ...rest, KINTONE_API_TOKEN_OFFICE: '150:t150' });
    expect(response.status).toBe(500);
    expect(calls.filter((c) => c.url.host === KINTONE_DOMAIN && c.url.searchParams.get('app') === '118')).toHaveLength(0);
  });
});

describe('用途ごとの 1 晩の料金（M_駐車場には持たない）', () => {
  it('来客用・事務所用は 300 円、広場の臨時は無料。契約や知らない用途は 0', () => {
    expect(nightlyFee('来客用')).toBe(300);
    expect(nightlyFee('事務所用')).toBe(300);
    expect(nightlyFee('臨時')).toBe(0);
    expect(nightlyFee('契約')).toBe(0);
    expect(nightlyFee('toString')).toBe(0);
  });

  it('駐車場の一覧の 1 晩の料金は用途から出し、kintone の料金は読まない', async () => {
    const calls = stubKintone({ spaces: [space('来客-1', '来客用'), space('A-A', '事務所用', { periods: [['年末年始', '2026-12-29', '2027-01-03']] })] });
    const response = await call('/office/parking-spaces');
    const body = (await response.json()) as { spaces: { code: string; pricePerNight: number }[] };
    expect(body.spaces.map((s) => [s.code, s.pricePerNight])).toEqual(
      expect.arrayContaining([['来客-1', 300], ['A-A', 300]])
    );
    const read = calls.find((c) => c.url.searchParams.get('app') === '118');
    const fields = [...(read?.url.searchParams.entries() ?? [])].filter(([k]) => k.startsWith('fields')).map(([, v]) => v);
    expect(fields).not.toContain('price');
  });
});
