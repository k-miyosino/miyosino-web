/**
 * 空いた契約駐車場を来客用にする・来客用を終える（OFFICE.md 0-9-1-2）: 判定と計算（_office-parking-usage.ts）と、
 * office Worker の API・定期実行（kintone は fetch を差し替える）
 */

import { describe, expect, it } from 'vitest';
import office from '../api/office';
import {
  MAX_NOTE_LENGTH,
  PeriodRow,
  SWITCH_LABEL,
  UsageSpaceRecord,
  appendNote,
  currentRowIndex,
  isSwitchListed,
  parseUsageSwitchInput,
  periodsOverlap,
  planEnd,
  planStart,
  revertTargets,
  shouldRevertToContract,
  toPeriodsValue,
  toUsageSpaceView,
} from '../api/_office-parking-usage';
import { addDays } from '../api/_office-parking';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const TODAY = '2026-10-20';

function usageSpace(
  usage: string,
  periods: [string, string, string, string?][] = [],
  options: { availability?: string; code?: string; note?: string; id?: string; revision?: string } = {}
): UsageSpaceRecord {
  const code = options.code ?? 'B-7';
  return {
    $id: { value: options.id ?? '7' },
    $revision: { value: options.revision ?? '3' },
    code: { value: code },
    number: { value: code.split('-')[1] },
    section: { value: code.split('-')[0] },
    name: { value: '' },
    usage: { value: usage },
    availability: { value: options.availability ?? '使用可' },
    note: { value: options.note ?? '' },
    periods: {
      value: periods.map(([label, start, end, id]) => ({
        id,
        value: { period_label: { value: label }, period_start: { value: start || null }, period_end: { value: end || null } },
      })),
    },
  };
}

function rowsOf(record: UsageSpaceRecord): PeriodRow[] {
  return record.periods.value.map((r) => ({
    id: r.id,
    label: r.value.period_label.value,
    start: r.value.period_start.value ?? '',
    end: r.value.period_end.value ?? '',
  }));
}

describe('期間の計算', () => {
  it('期間の重なり（終了日が空なら終わりなし。端の日が同じなら重なる）', () => {
    expect(periodsOverlap({ start: '2026-11-01', end: '2026-11-30' }, { start: '2026-11-30', end: '' })).toBe(true);
    expect(periodsOverlap({ start: '2026-11-01', end: '2026-11-30' }, { start: '2026-12-01', end: '' })).toBe(false);
    expect(periodsOverlap({ start: '2026-11-01', end: '' }, { start: '2030-01-01', end: '2030-01-02' })).toBe(true);
  });

  it('いまの期間は、今日以後も続く期間のうちいちばん早く始まるもの', () => {
    const rows: PeriodRow[] = [
      { label: '前', start: '2026-01-01', end: '2026-01-31' },
      { label: '先', start: '2027-01-01', end: '' },
      { label: '今', start: '2026-10-01', end: '2026-10-20' },
    ];
    expect(currentRowIndex(rows, TODAY)).toBe(2);
    expect(currentRowIndex(rows, '2026-10-21')).toBe(1);
    expect(currentRowIndex([], TODAY)).toBe(-1);
  });

  it('切り替えの画面に出すのは、契約と来客用で、廃止していないもの', () => {
    expect(isSwitchListed(usageSpace('契約'))).toBe(true);
    expect(isSwitchListed(usageSpace('来客用'))).toBe(true);
    expect(isSwitchListed(usageSpace('臨時'))).toBe(false);
    expect(isSwitchListed(usageSpace('契約', [], { availability: '廃止' }))).toBe(false);
  });

  it('できること: 契約は来客用にする、期間の中の来客用と、行のない（いつでもの）来客用は終える', () => {
    expect(toUsageSpaceView(usageSpace('契約'), TODAY).mode).toBe('start');
    const visiting = toUsageSpaceView(usageSpace('来客用', [[SWITCH_LABEL, '2026-11-01', '2026-11-30']]), TODAY);
    expect(visiting.mode).toBe('end');
    expect(visiting.current).toEqual({ label: SWITCH_LABEL, start: '2026-11-01', end: '2026-11-30' });
    const always = toUsageSpaceView(usageSpace('来客用'), TODAY);
    expect(always).toMatchObject({ mode: 'end', current: null, reason: '' });
    // 期間が全部終わった来客用は、また来客用にできる
    expect(toUsageSpaceView(usageSpace('来客用', [[SWITCH_LABEL, '2026-01-01', '2026-01-31']]), TODAY).mode).toBe('start');
  });
});

describe('入力', () => {
  it('来客用にする: 最初の日は要る。最後の日は空でよい（終わり未定）', () => {
    expect(parseUsageSwitchInput({ action: 'start', start: '2026-11-01', end: '', revision: '3' })).toEqual({
      ok: true,
      value: { action: 'start', start: '2026-11-01', end: '', revision: '3' },
    });
    const bad = parseUsageSwitchInput({ action: 'start', start: '', end: '11/30', revision: 3 });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors).toHaveLength(2);
  });

  it('来客用を終える: 最後の日が要る。版がなければ断る', () => {
    expect(parseUsageSwitchInput({ action: 'end', lastDay: '2026-11-30', revision: '3' }).ok).toBe(true);
    const bad = parseUsageSwitchInput({ action: 'end', lastDay: '2026-11-30' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toContain('版がありません');
    expect(parseUsageSwitchInput({ action: 'delete', revision: '3' }).ok).toBe(false);
    expect(parseUsageSwitchInput(null).ok).toBe(false);
  });
});

describe('来客用にする', () => {
  it('用途を来客用にし、期間の行を足す。前の行は id を付けたまま残す', () => {
    const record = usageSpace('契約', [['前の空き', '2026-01-01', '2026-01-31', '41']]);
    const plan = planStart(toUsageSpaceView(record, TODAY), rowsOf(record), { start: '2026-11-01', end: '2026-11-30' }, TODAY, 'clerk-a');
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.usage).toBe('来客用');
    expect(plan.value.rows).toEqual([
      { id: '41', label: '前の空き', start: '2026-01-01', end: '2026-01-31' },
      { label: SWITCH_LABEL, start: '2026-11-01', end: '2026-11-30' },
    ]);
    expect(plan.value.noteLine).toBe('2026-10-20 来客用にする 2026-11-01〜2026-11-30（受付: clerk-a）');
    expect(plan.value.reservationCheck).toBeNull();
    expect(toPeriodsValue(plan.value.rows)).toEqual([
      { id: '41', value: { period_label: { value: '前の空き' }, period_start: { value: '2026-01-01' }, period_end: { value: '2026-01-31' } } },
      { value: { period_label: { value: SWITCH_LABEL }, period_start: { value: '2026-11-01' }, period_end: { value: '2026-11-30' } } },
    ]);
  });

  it('終わり未定は、終了日を空で書く', () => {
    const record = usageSpace('契約');
    const plan = planStart(toUsageSpaceView(record, TODAY), [], { start: TODAY, end: '' }, TODAY, 'clerk-a');
    expect(plan.ok && plan.value.noteLine).toContain('2026-10-20〜終わり未定');
    expect(plan.ok && toPeriodsValue(plan.value.rows)[0].value.period_end).toEqual({ value: null });
  });

  it('過ぎた日から・最後の日が先・ほかの期間と重なるときは断る', () => {
    const record = usageSpace('契約', [['年末年始', '2026-12-29', '2027-01-03']]);
    const view = toUsageSpaceView(record, TODAY);
    const past = planStart(view, rowsOf(record), { start: '2026-10-19', end: '' }, TODAY, 'c');
    expect(!past.ok && past.errors[0]).toContain('今日か今日より後');
    const reversed = planStart(view, rowsOf(record), { start: '2026-11-30', end: '2026-11-01' }, TODAY, 'c');
    expect(!reversed.ok && reversed.errors[0]).toContain('最初の日より後');
    const overlap = planStart(view, rowsOf(record), { start: '2026-11-01', end: '' }, TODAY, 'c');
    expect(!overlap.ok && overlap.errors[0]).toContain('年末年始');
  });

  it('もう来客用にしている・いつでも予約できる来客用・廃止は断る', () => {
    const visiting = usageSpace('来客用', [[SWITCH_LABEL, '2026-10-01', '']]);
    const again = planStart(toUsageSpaceView(visiting, TODAY), rowsOf(visiting), { start: '2026-11-01', end: '' }, TODAY, 'c');
    expect(!again.ok && again.errors[0]).toContain('もう来客用にしています');
    const always = planStart(toUsageSpaceView(usageSpace('来客用'), TODAY), [], { start: '2026-11-01', end: '' }, TODAY, 'c');
    expect(!always.ok && always.errors[0]).toContain('もう来客用にしています（いつでも）');
  });
});

describe('来客用を終える', () => {
  const visiting = (end = '') => usageSpace('来客用', [[SWITCH_LABEL, '2026-10-01', end, '52']]);

  it('いまの期間の終了日を最後の日にする。最後の日が今日以後なら用途は来客用のまま', () => {
    const record = visiting();
    const plan = planEnd(toUsageSpaceView(record, TODAY), rowsOf(record), { lastDay: '2026-11-30' }, TODAY, 'clerk-a');
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.usage).toBe('来客用');
    expect(plan.value.rows).toEqual([{ id: '52', label: SWITCH_LABEL, start: '2026-10-01', end: '2026-11-30' }]);
    expect(plan.value.noteLine).toBe('2026-10-20 来客用を終える 2026-10-01〜2026-11-30（受付: clerk-a）');
    // 最後の日の翌日から、もとの期間の終わり（終わり未定なら終わりなし）までの予約を確かめる
    expect(plan.value.reservationCheck).toEqual({ from: '2026-12-01', to: '' });
  });

  it('最後の日が昨日なら、用途もすぐ契約に戻す', () => {
    const record = visiting();
    const plan = planEnd(toUsageSpaceView(record, TODAY), rowsOf(record), { lastDay: '2026-10-19' }, TODAY, 'c');
    expect(plan.ok && plan.value.usage).toBe('契約');
    expect(plan.ok && plan.value.noteLine).toContain('用途を契約に戻す');
  });

  it('まだ始まっていない期間は、最初の日の前の日にすると行を消す（来客用にするのをやめる）', () => {
    const record = usageSpace('来客用', [[SWITCH_LABEL, '2026-11-01', '2026-11-30', '52']]);
    const plan = planEnd(toUsageSpaceView(record, TODAY), rowsOf(record), { lastDay: '2026-10-31' }, TODAY, 'c');
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.rows).toEqual([]);
    // 行がないまま来客用に残すと「いつでも予約できる」になるので、契約に戻す
    expect(plan.value.usage).toBe('契約');
    expect(plan.value.noteLine).toContain('来客用にするのをやめる');
    expect(plan.value.reservationCheck).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('いつでも予約できる来客用: 最後の日までの行を足し、過ぎたら定期実行が契約に戻す', () => {
    const always = usageSpace('来客用');
    const view = toUsageSpaceView(always, TODAY);
    const plan = planEnd(view, [], { lastDay: '2026-10-31' }, TODAY, 'clerk-a');
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.usage).toBe('来客用');
    // いま停めている予約（31 日まで）が期間に収まるように、前から始める
    expect(plan.value.rows).toEqual([{ label: SWITCH_LABEL, start: '2026-09-19', end: '2026-10-31' }]);
    expect(plan.value.reservationCheck).toEqual({ from: '2026-11-01', to: '' });
    expect(shouldRevertToContract(plan.value.rows, '2026-11-01')).toBe(true);
  });

  it('いつでも予約できる来客用: 最後の日が昨日ならすぐ契約に戻す。それより前は断る', () => {
    const view = toUsageSpaceView(usageSpace('来客用'), TODAY);
    const now = planEnd(view, [], { lastDay: '2026-10-19' }, TODAY, 'c');
    expect(now.ok && now.value).toMatchObject({
      usage: '契約',
      rows: [],
      reservationCheck: { from: TODAY, to: '' },
    });
    expect(planEnd(view, [], { lastDay: '2026-10-18' }, TODAY, 'c').ok).toBe(false);
  });

  it('昨日より前・最初の日の前の日より前は断る。来客用にしていなければ断る', () => {
    const record = visiting();
    const view = toUsageSpaceView(record, TODAY);
    const tooEarly = planEnd(view, rowsOf(record), { lastDay: '2026-10-18' }, TODAY, 'c');
    expect(!tooEarly.ok && tooEarly.errors[0]).toContain('昨日より前');
    const future = usageSpace('来客用', [[SWITCH_LABEL, '2026-11-10', '']]);
    const beforeStart = planEnd(toUsageSpaceView(future, TODAY), rowsOf(future), { lastDay: '2026-11-01' }, TODAY, 'c');
    expect(!beforeStart.ok && beforeStart.errors[0]).toContain('前の日より前');
    const contract = usageSpace('契約');
    const none = planEnd(toUsageSpaceView(contract, TODAY), [], { lastDay: '2026-11-30' }, TODAY, 'c');
    expect(!none.ok && none.errors[0]).toContain('期間がありません');
  });
});

describe('用途を契約に戻すか', () => {
  it('この画面で足した期間が最後で、すべて今日より前に終わっていれば戻す', () => {
    expect(shouldRevertToContract([{ label: SWITCH_LABEL, start: '2026-11-01', end: '2026-11-30' }], '2026-12-01')).toBe(true);
    expect(shouldRevertToContract([{ label: SWITCH_LABEL, start: '2026-11-01', end: '2026-11-30' }], '2026-11-30')).toBe(false);
    expect(shouldRevertToContract([{ label: SWITCH_LABEL, start: '2026-11-01', end: '' }], '2027-12-01')).toBe(false);
    // 画面で足していない期間（工事明けなど、もとからの来客用）は戻さない
    expect(shouldRevertToContract([{ label: '工事明け', start: '2026-11-01', end: '2026-11-30' }], '2026-12-01')).toBe(false);
    expect(shouldRevertToContract([], '2026-12-01')).toBe(false);
  });

  it('定期実行で戻すのは来客用だけで、備考に 1 行足す', () => {
    const ended = usageSpace('来客用', [[SWITCH_LABEL, '2026-11-01', '2026-11-30']], { id: '7', note: '2026-10-20 来客用にする' });
    const running = usageSpace('来客用', [[SWITCH_LABEL, '2026-11-01', '']], { id: '8' });
    const contract = usageSpace('契約', [[SWITCH_LABEL, '2026-11-01', '2026-11-30']], { id: '9' });
    expect(revertTargets([ended, running, contract], '2026-12-01')).toEqual([
      {
        id: '7',
        record: {
          usage: { value: '契約' },
          note: { value: '2026-10-20 来客用にする\n2026-12-01 来客用の期間が終わったので用途を契約に戻す（定期実行）' },
        },
      },
    ]);
  });

  it('備考が長すぎれば古い行から落とす', () => {
    const long = Array.from({ length: 200 }, (_, i) => `2026-01-01 古い行 ${i} ${'あ'.repeat(20)}`).join('\n');
    const note = appendNote(long, '新しい行');
    expect(note.length).toBeLessThanOrEqual(MAX_NOTE_LENGTH);
    expect(note.endsWith('新しい行')).toBe(true);
    expect(appendNote('', '最初の行')).toBe('最初の行');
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

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await makeToken({ clerk: true, sub: 'clerk-a', name: '事務 花子' });
  return office.fetch(new Request(`${WORKER}${path}`, { ...init, headers: { Authorization: `Bearer ${token}` } }), env);
}

/** 実行する日によらないよう、今日（日本時間）からの日付で作る */
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

function stubKintone(data: {
  spaces?: UsageSpaceRecord[];
  record?: UsageSpaceRecord;
  reservations?: unknown[];
  writeStatus?: number;
  writeBody?: unknown;
}) {
  return stubFetch((url, init) => {
    if (url.host !== KINTONE_DOMAIN) return undefined;
    const app = url.searchParams.get('app');
    if (url.pathname === '/k/v1/records.json') {
      if (app === '150') return json({ records: [] });
      if (app === '118') return json({ records: data.spaces ?? [] });
      if (app === '151') return json({ records: data.reservations ?? [] });
    }
    if (url.pathname === '/k/v1/record.json') {
      if (!init?.method || init.method === 'GET') return data.record ? json({ record: data.record }) : json({ code: 'GAIA_RE01' }, 404);
      return json(data.writeBody ?? { revision: '4' }, data.writeStatus ?? 200);
    }
    return undefined;
  });
}

function writeBody(calls: { url: URL; init: RequestInit | undefined }[]) {
  const write = calls.find((c) => c.url.pathname === '/k/v1/record.json' && c.init?.method === 'PUT');
  return write ? JSON.parse(String(write.init?.body)) : undefined;
}

describe('office Worker の切り替えの API', () => {
  it('一覧は契約と来客用だけを読み、できることを付けて返す', async () => {
    const calls = stubKintone({ spaces: [usageSpace('契約', [], { id: '1', code: 'B-1' }), usageSpace('来客用', [], { id: '2', code: 'C-1' })] });
    const response = await call('/office/parking-usage');
    expect(response.status).toBe(200);
    const data = (await response.json()) as { spaces: { code: string; mode: string }[] };
    expect(data.spaces.map((s) => [s.code, s.mode])).toEqual([
      ['B-1', 'start'],
      ['C-1', 'end'],
    ]);
    const read = calls.find((c) => c.url.searchParams.get('app') === '118');
    expect(read?.url.searchParams.get('query')).toContain('usage in ("契約", "来客用")');
  });

  it('来客用にする: 用途・期間・備考を版を付けて書く', async () => {
    const start = addDays(today(), 10);
    const calls = stubKintone({ record: usageSpace('契約', [], { note: '前からの備考', revision: '3' }) });
    const response = await call('/office/parking-usage/7', {
      method: 'POST',
      body: JSON.stringify({ action: 'start', start, end: '', revision: '3' }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: '7', revision: '4', usage: '来客用' });
    const body = writeBody(calls);
    expect(body.app).toBe('118');
    expect(body.id).toBe('7');
    expect(body.revision).toBe('3');
    expect(body.record.usage).toEqual({ value: '来客用' });
    expect(body.record.periods.value).toEqual([
      { value: { period_label: { value: SWITCH_LABEL }, period_start: { value: start }, period_end: { value: null } } },
    ]);
    expect(body.record.note.value).toBe(`前からの備考\n${today()} 来客用にする ${start}〜終わり未定（受付: clerk-a）`);
  });

  it('版が違えば書かずに断る', async () => {
    const calls = stubKintone({ record: usageSpace('契約', [], { revision: '5' }) });
    const response = await call('/office/parking-usage/7', {
      method: 'POST',
      body: JSON.stringify({ action: 'start', start: addDays(today(), 1), end: '', revision: '3' }),
    });
    expect(response.status).toBe(400);
    expect(writeBody(calls)).toBeUndefined();
  });

  it('来客用を終える: 最後の日より後に予約が残っていれば書かずに断る', async () => {
    const lastDay = addDays(today(), 5);
    const calls = stubKintone({
      record: usageSpace('来客用', [[SWITCH_LABEL, today(), '', '52']]),
      reservations: [
        {
          $id: { value: '90' },
          $revision: { value: '1' },
          parking: { value: 'B-7' },
          start_at: { value: `${addDays(today(), 6)}T01:00:00Z` },
          end_at: { value: `${addDays(today(), 6)}T03:00:00Z` },
          status: { value: '予約中' },
        },
      ],
    });
    const response = await call('/office/parking-usage/7', {
      method: 'POST',
      body: JSON.stringify({ action: 'end', lastDay, revision: '3' }),
    });
    expect(response.status).toBe(400);
    const data = (await response.json()) as { messages: string[] };
    expect(data.messages[0]).toContain('予約番号 90');
    expect(writeBody(calls)).toBeUndefined();
    const query = calls.find((c) => c.url.searchParams.get('app') === '151')?.url.searchParams.get('query') ?? '';
    expect(query).toContain('parking = "B-7"');
    expect(query).toContain('status in ("予約中")');
  });

  it('来客用を終える: 予約が残っていなければ期間の終了日を書く（行の id は残す）', async () => {
    const lastDay = addDays(today(), 5);
    const calls = stubKintone({ record: usageSpace('来客用', [[SWITCH_LABEL, today(), '', '52']]) });
    const response = await call('/office/parking-usage/7', {
      method: 'POST',
      body: JSON.stringify({ action: 'end', lastDay, revision: '3' }),
    });
    expect(response.status).toBe(200);
    const body = writeBody(calls);
    expect(body.record.usage).toEqual({ value: '来客用' });
    expect(body.record.periods.value).toEqual([
      { id: '52', value: { period_label: { value: SWITCH_LABEL }, period_start: { value: today() }, period_end: { value: lastDay } } },
    ]);
  });

  it('いつでも予約できる来客用を、すぐ契約に戻す。今日からの予約があれば書かずに断る', async () => {
    const send = () =>
      call('/office/parking-usage/7', {
        method: 'POST',
        body: JSON.stringify({ action: 'end', lastDay: addDays(today(), -1), revision: '3' }),
      });
    const calls = stubKintone({ record: usageSpace('来客用') });
    const response = await send();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ usage: '契約' });
    expect(writeBody(calls).record.usage).toEqual({ value: '契約' });
    const blocked = stubKintone({
      record: usageSpace('来客用'),
      reservations: [
        {
          $id: { value: '90' },
          $revision: { value: '1' },
          parking: { value: 'B-7' },
          start_at: { value: `${addDays(today(), 60)}T01:00:00Z` },
          end_at: { value: `${addDays(today(), 60)}T03:00:00Z` },
          status: { value: '予約中' },
        },
      ],
    });
    expect((await send()).status).toBe(400);
    expect(writeBody(blocked)).toBeUndefined();
  });

  it('トークンに編集の権限がなければ、その旨を返す', async () => {
    stubKintone({ record: usageSpace('契約'), writeStatus: 403, writeBody: { code: 'GAIA_NO01' } });
    const response = await call('/office/parking-usage/7', {
      method: 'POST',
      body: JSON.stringify({ action: 'start', start: addDays(today(), 1), end: '', revision: '3' }),
    });
    expect(response.status).toBe(409);
    const data = (await response.json()) as { messages: string[] };
    expect(data.messages[0]).toContain('権限');
  });

  it('詳しくは、その駐車場の状態と今日からの予約を返す。契約・来客用でなければ 404', async () => {
    stubKintone({ record: usageSpace('契約', [], { note: 'メモ' }) });
    const response = await call('/office/parking-usage/7');
    expect(response.status).toBe(200);
    const data = (await response.json()) as { space: { mode: string; note: string }; reservations: unknown[] };
    expect(data.space).toMatchObject({ mode: 'start', note: 'メモ' });
    expect(data.reservations).toEqual([]);
    stubKintone({ record: usageSpace('臨時') });
    expect((await call('/office/parking-usage/7')).status).toBe(404);
  });
});

describe('来客用の期間が終わった駐車場を契約に戻す定期実行', () => {
  it('当たった駐車場の用途と備考だけを書く', async () => {
    const ended = usageSpace('来客用', [[SWITCH_LABEL, '2020-11-01', '2020-11-30']], { id: '7' });
    const calls = stubFetch((url, init) => {
      if (url.host !== KINTONE_DOMAIN || url.pathname !== '/k/v1/records.json') return undefined;
      const app = url.searchParams.get('app');
      if (init?.method === 'PUT') return json({ records: [] });
      return json({ records: app === '118' ? [ended] : [] });
    });
    await office.scheduled({} as ScheduledController, env);
    const read = calls.find((c) => c.url.searchParams.get('app') === '118');
    expect(read?.url.searchParams.get('query')).toContain('usage in ("来客用")');
    const writes = calls.filter((c) => c.init?.method === 'PUT');
    expect(writes).toHaveLength(1);
    const body = JSON.parse(String(writes[0].init?.body));
    expect(body.app).toBe('118');
    expect(body.records).toHaveLength(1);
    expect(body.records[0].id).toBe('7');
    expect(Object.keys(body.records[0].record).sort()).toEqual(['note', 'usage']);
    expect(body.records[0].record.usage).toEqual({ value: '契約' });
  });

  it('片方が失敗しても、もう片方は動かし、最後に投げる', async () => {
    const ended = usageSpace('来客用', [[SWITCH_LABEL, '2020-11-01', '2020-11-30']], { id: '7' });
    const calls = stubFetch((url, init) => {
      if (url.host !== KINTONE_DOMAIN) return undefined;
      const app = url.searchParams.get('app');
      if (app === '151') return json({ code: 'GAIA_NO01' }, 403);
      if (init?.method === 'PUT') return json({ records: [] });
      return json({ records: [ended] });
    });
    await expect(office.scheduled({} as ScheduledController, env)).rejects.toThrow();
    expect(calls.some((c) => c.init?.method === 'PUT' && c.url.searchParams.get('app') === null)).toBe(true);
  });
});
