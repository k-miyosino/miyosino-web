/**
 * 広報ページの「お知らせを出す」（koho.ts の /koho/announcements… と _koho-line.ts・_koho-announcements.ts。LINE.md）:
 * 入力の確かめ方、kintone への登録、LINE に送る文面、二重に送らないこと、残りの通数が足りないときに止めること。
 *
 * LINE の配信は取り消せないので、kintone・LINE への通信はすべて偽物に差し替える（stubFetch は、想定していない
 * 通信をテストの失敗にする）。本物の api.line.me には 1 度も届かない。
 */

import { describe, expect, it, vi } from 'vitest';
import koho from '../api/koho';
import {
  NoticeRow,
  bodyToHtml,
  classifyLineResponse,
  defaultNotifyLine,
  lineStatus,
  lineText,
  parseAnnouncement,
  testUserIds,
} from '../api/_koho-line';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const WORKER = 'https://miyosino-koho.example.workers.dev';
const SITE = 'https://k-miyosino.github.io/miyosino-web';
const TEST_USER = `U${'a'.repeat(32)}`;

/** line_notices だけを扱う、D1 の小さな代わり（_koho-announcements.ts が使う SQL だけに答える） */
function fakeNoticesDb(initial: Partial<NoticeRow>[] = []) {
  const rows: (NoticeRow & { posted_by: string })[] = initial.map((r, i) => ({
    id: i + 1,
    record_id: String(100 + i),
    title: '断水のお知らせ',
    importance: '必須',
    status: 'pending',
    retry_key: `key-${i + 1}`,
    recipients: null,
    error: null,
    posted_by: 'u1',
    posted_by_name: '広報 花子',
    created_at: '2026-12-13 01:00:00',
    attempted_at: null,
    sent_at: null,
    sent_by_name: null,
    ...r,
  }));
  const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const find = (id: unknown) => rows.find((r) => r.id === Number(id));
      const statement = {
        bind(...values: unknown[]) {
          params = values;
          return statement;
        },
        async first() {
          if (sql.startsWith('INSERT INTO line_notices')) {
            const [record_id, title, importance, status, retry_key, posted_by, posted_by_name] = params as string[];
            const row = {
              id: rows.length + 1,
              record_id,
              title,
              importance,
              status: status as NoticeRow['status'],
              retry_key,
              recipients: null,
              error: null,
              posted_by,
              posted_by_name,
              created_at: now(),
              attempted_at: null,
              sent_at: null,
              sent_by_name: null,
            };
            rows.push(row);
            return { ...row };
          }
          if (sql.includes('FROM line_notices WHERE id = ?')) {
            const row = find(params[0]);
            return row ? { ...row } : null;
          }
          throw new Error(`想定していない SQL: ${sql}`);
        },
        async all() {
          return { results: [...rows].sort((a, b) => b.id - a.id).map((r) => ({ ...r })) };
        },
        async run() {
          if (sql.includes("SET status = 'sending'")) {
            const [retryKey, sender, id, expected] = params as [string, string, number, string];
            const row = find(id);
            if (!row || row.status !== expected) return { meta: { changes: 0 } };
            Object.assign(row, { status: 'sending', retry_key: retryKey, attempted_at: now(), sent_by_name: sender, error: null });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("SET status = 'sent'")) {
            const [recipients, id] = params as [number | null, number];
            Object.assign(find(id) ?? {}, { status: 'sent', sent_at: now(), recipients, error: null });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE line_notices SET status = ?, error = ?')) {
            const [status, error, id] = params as [NoticeRow['status'], string, number];
            Object.assign(find(id) ?? {}, { status, error });
            return { meta: { changes: 1 } };
          }
          throw new Error(`想定していない SQL: ${sql}`);
        },
      };
      return statement;
    },
  };
  return { db: db as unknown as D1Database, rows };
}

function makeEnv(db: D1Database, overrides: Record<string, unknown> = {}) {
  return {
    JWT_SECRET: TEST_SECRET,
    KINTONE_DOMAIN: 'example.cybozu.com',
    KOHO_DB: db,
    KINTONE_ANNOUNCEMENTS_WRITE_TOKEN: 'kintone-write-token',
    LINE_CHANNEL_ACCESS_TOKEN: 'line-token',
    LINE_TEST_USER_IDS: TEST_USER,
    LINE_SITE_URL: SITE,
    ...overrides,
  };
}

interface FakeOptions {
  remaining?: number;
  followers?: number;
  broadcast?: () => Response;
  kintoneFails?: boolean;
}

/** kintone と LINE の偽物。送った中身を調べられるよう、呼ばれた通信を返す */
function fakeServices(options: FakeOptions = {}) {
  const { remaining = 190, followers = 30, broadcast = () => json({}), kintoneFails = false } = options;
  return stubFetch((url) => {
    if (url.hostname === 'example.cybozu.com') {
      if (kintoneFails) return json({ message: 'error' }, 520);
      if (url.pathname === '/k/v1/file.json') return json({ fileKey: 'file-key-1' });
      if (url.pathname === '/k/v1/record.json') return json({ id: '101', revision: '1' });
      return undefined;
    }
    if (url.hostname !== 'api.line.me') return undefined;
    if (url.pathname === '/v2/bot/message/quota') return json({ type: 'limited', value: 200 });
    if (url.pathname === '/v2/bot/message/quota/consumption') return json({ totalUsage: 200 - remaining });
    if (url.pathname === '/v2/bot/insight/followers') return json({ status: 'ready', followers: followers + 2, blocks: 2 });
    if (url.pathname === '/v2/bot/message/broadcast') return broadcast();
    if (url.pathname === '/v2/bot/message/multicast') return json({});
    return undefined;
  });
}

type Call = { url: URL; init: RequestInit | undefined };
const sentTo = (calls: Call[], path: string) => calls.filter((c) => c.url.pathname === path);
const headerOf = (init: RequestInit | undefined, name: string) => new Headers(init?.headers).get(name);

async function token(overrides = {}) {
  return makeToken({ sub: 'u1', name: '広報 花子', koho: true, ...overrides });
}

async function postForm(fields: Record<string, string>, files: File[] = [], auth?: string): Promise<Request> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  for (const file of files) form.append('files', file);
  return new Request(`${WORKER}/koho/announcements`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth ?? (await token())}` },
    body: form,
  });
}

async function postJson(path: string, body: unknown = {}): Promise<Request> {
  return new Request(`${WORKER}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const input = { title: '断水のお知らせ', body: '12 月 20 日 9 時から 12 時まで断水します。\n<b>水をためて</b>おいてください', importance: '必須' };

describe('テストが本物に届かないこと', () => {
  it('fetch は偽物に差し替わり、偽物が知らない通信はテストを失敗させる', async () => {
    const calls = fakeServices();
    expect(vi.isMockFunction(globalThis.fetch)).toBe(true);
    await expect(fetch('https://example.com/')).rejects.toThrow('想定していない通信');
    expect(calls).toHaveLength(1);
  });
});

describe('文面と入力の確かめ', () => {
  it('LINE の文面は、タイトルとリンクだけ（本文は入れない）。必須なら一言そえる', () => {
    const text = lineText('断水のお知らせ', '必須', `${SITE}/`);
    expect(text).toContain('【お知らせ】断水のお知らせ');
    expect(text).toContain('※必ずお読みください');
    expect(text).toContain(`${SITE}/member/announcements/?openExternalBrowser=1`);
    expect(lineText('夏祭り', '任意', SITE)).not.toContain('必ず');
  });

  it('「LINE でも知らせる」の初めの状態は、必須・推奨なら付き、任意なら外れる', () => {
    expect(defaultNotifyLine('必須')).toBe(true);
    expect(defaultNotifyLine('推奨')).toBe(true);
    expect(defaultNotifyLine('任意')).toBe(false);
  });

  it('タイトル・本文・重要度がなければ断る。タイトルは 1 行・80 文字まで', () => {
    expect(parseAnnouncement({})).toEqual({
      ok: false,
      errors: ['タイトルを書いてください', '本文を書いてください', '重要度を選んでください'],
    });
    expect(parseAnnouncement({ ...input, title: 'a'.repeat(81) }).ok).toBe(false);
    expect(parseAnnouncement({ ...input, title: '1 行目\n2 行目' }).ok).toBe(false);
    expect(parseAnnouncement({ ...input, notifyLine: 'true' })).toMatchObject({ ok: true, value: { notifyLine: true } });
  });

  it('本文は HTML として逃がしてから kintone に入れる', () => {
    expect(bodyToHtml('<b>a</b> & "b"\n\nc')).toBe('<div>&lt;b&gt;a&lt;/b&gt; &amp; &quot;b&quot;</div><div><br /></div><div>c</div>');
  });

  it('テスト送信の宛先は、LINE のユーザー ID の形のものだけ', () => {
    expect(testUserIds(` ${TEST_USER}, abc ,`)).toEqual([TEST_USER]);
    expect(testUserIds(undefined)).toEqual([]);
  });
});

describe('LINE の返事の読み方', () => {
  it('200 と、同じ retry key で受け付け済みの 409 は「送れた」', async () => {
    expect(await classifyLineResponse(json({}))).toEqual({ result: 'sent' });
    const accepted = new Response('{}', { status: 409, headers: { 'x-line-accepted-request-id': 'r1' } });
    expect(await classifyLineResponse(accepted)).toEqual({ result: 'sent' });
  });

  it('5xx は「分からない」、429・400 は「送れなかった」', async () => {
    expect((await classifyLineResponse(json({}, 500))).result).toBe('unknown');
    expect((await classifyLineResponse(json({}, 429))).result).toBe('failed');
    expect((await classifyLineResponse(json({}, 400))).result).toBe('failed');
  });

  it('残りの通数が届く人数より少なければ、送れない（blocked）', async () => {
    fakeServices({ remaining: 20, followers: 30 });
    expect(await lineStatus('line-token', new Date())).toEqual({ configured: true, recipients: 30, remaining: 20, blocked: true });
    fakeServices({ remaining: 190, followers: 30 });
    expect((await lineStatus('line-token', new Date())).blocked).toBe(false);
  });
});

describe('POST /koho/announcements', () => {
  it('広報委員でなければ 403。kintone にも LINE にも通信しない', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const response = await koho.fetch(await postForm(input, [], await makeToken({ clerk: true })), makeEnv(db));
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('kintone のトークンかサイトの URL がなければ 503', async () => {
    const { db } = fakeNoticesDb();
    const env = makeEnv(db, { KINTONE_ANNOUNCEMENTS_WRITE_TOKEN: '' });
    expect((await koho.fetch(await postForm(input), env)).status).toBe(503);
    expect((await koho.fetch(await postForm(input), makeEnv(db, { LINE_SITE_URL: 'http://x' }))).status).toBe(503);
  });

  it('LINE で知らせないなら、kintone に「公開」で登録するだけ（LINE には通信しない）', async () => {
    const calls = fakeServices();
    const { db, rows } = fakeNoticesDb();
    const file = new File(['%PDF'], 'お知らせ.pdf', { type: 'application/pdf' });
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'false' }, [file]), makeEnv(db));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ recordId: '101', notice: { status: 'skipped' } });

    const record = sentTo(calls, '/k/v1/record.json')[0];
    expect(headerOf(record.init, 'X-Cybozu-API-Token')).toBe('kintone-write-token');
    const sent = JSON.parse(String(record.init?.body)) as { app: string; record: Record<string, { value: unknown }> };
    expect(sent.app).toBe('53');
    expect(sent.record.publish.value).toBe('公開');
    expect(sent.record.importance.value).toBe('必須');
    expect(sent.record.body.value).toContain('&lt;b&gt;');
    expect(sent.record.attachment.value).toEqual([{ fileKey: 'file-key-1' }]);
    expect(calls.some((c) => c.url.hostname === 'api.line.me')).toBe(false);
    expect(rows[0]).toMatchObject({ record_id: '101', status: 'skipped', posted_by: 'u1' });
  });

  it('LINE で知らせるなら、友だち全員に 1 度だけ送る（タイトルとリンクだけ。本文は送らない）', async () => {
    const calls = fakeServices();
    const { db, rows } = fakeNoticesDb();
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'true' }), makeEnv(db));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ notice: { status: 'sent', recipients: 30, sentBy: '広報 花子' } });

    const broadcasts = sentTo(calls, '/v2/bot/message/broadcast');
    expect(broadcasts).toHaveLength(1);
    expect(headerOf(broadcasts[0].init, 'Authorization')).toBe('Bearer line-token');
    expect(headerOf(broadcasts[0].init, 'X-Line-Retry-Key')).toBe(rows[0].retry_key);
    const text = (JSON.parse(String(broadcasts[0].init?.body)) as { messages: { text: string }[] }).messages[0].text;
    expect(text).toBe(lineText(input.title, input.importance, SITE));
    expect(text).not.toContain('断水します');
  });

  it('今月の通数が足りなければ、kintone に登録する前に止める', async () => {
    const calls = fakeServices({ remaining: 10, followers: 30 });
    const { db, rows } = fakeNoticesDb();
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'true' }), makeEnv(db));
    expect(response.status).toBe(409);
    expect(((await response.json()) as { messages: string[] }).messages[0]).toContain('通数');
    expect(calls.some((c) => c.url.hostname === 'example.cybozu.com')).toBe(false);
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
    expect(rows).toHaveLength(0);
  });

  it('kintone に登録できなければ 502 で、LINE には送らない', async () => {
    const calls = fakeServices({ kintoneFails: true });
    const { db, rows } = fakeNoticesDb();
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'true' }), makeEnv(db));
    expect(response.status).toBe(502);
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
    expect(rows).toHaveLength(0);
  });

  it('入力や添付が正しくなければ 400（どこにも通信しない）', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const files = Array.from({ length: 6 }, (_, i) => new File(['x'], `f${i}.pdf`));
    const response = await koho.fetch(await postForm({ ...input, title: '' }, files), makeEnv(db));
    expect(response.status).toBe(400);
    const { messages } = (await response.json()) as { messages: string[] };
    expect(messages).toEqual(['タイトルを書いてください', '添付は 5 つまでです']);
    expect(calls).toHaveLength(0);
  });
});

describe('LINE だけ送る・送り直す（POST /koho/announcements/:id/line）', () => {
  it('LINE が 5xx なら「送れたか分からない」のまま。送り直しは同じ retry key で、受け付け済みなら送れたことにする', async () => {
    const { db, rows } = fakeNoticesDb();
    fakeServices({ broadcast: () => json({ message: 'server error' }, 500) });
    await koho.fetch(await postForm({ ...input, notifyLine: 'true' }), makeEnv(db));
    expect(rows[0].status).toBe('sending');
    expect(rows[0].error).toContain('分かりません');
    const firstKey = rows[0].retry_key;

    const calls = fakeServices({
      broadcast: () => new Response('{}', { status: 409, headers: { 'x-line-accepted-request-id': 'r1' } }),
    });
    const response = await koho.fetch(await postJson('/koho/announcements/1/line'), makeEnv(db));
    expect(response.status).toBe(200);
    expect(rows[0].status).toBe('sent');
    expect(headerOf(sentTo(calls, '/v2/bot/message/broadcast')[0].init, 'X-Line-Retry-Key')).toBe(firstKey);
  });

  it('LINE が断ったら「送れなかった」。送り直しは新しい retry key', async () => {
    const { db, rows } = fakeNoticesDb([{ status: 'failed', retry_key: 'old-key', error: '断られた' }]);
    const calls = fakeServices();
    const response = await koho.fetch(await postJson('/koho/announcements/1/line'), makeEnv(db));
    expect(response.status).toBe(200);
    const key = headerOf(sentTo(calls, '/v2/bot/message/broadcast')[0].init, 'X-Line-Retry-Key');
    expect(key).not.toBe('old-key');
    expect(rows[0]).toMatchObject({ status: 'sent', error: null });
  });

  it('登録のときに外したもの（skipped）も、あとから送れる', async () => {
    const { db, rows } = fakeNoticesDb([{ status: 'skipped' }]);
    fakeServices();
    expect((await koho.fetch(await postJson('/koho/announcements/1/line'), makeEnv(db))).status).toBe(200);
    expect(rows[0].status).toBe('sent');
  });

  it('もう送ったものは 409 で、LINE には通信しない', async () => {
    const { db } = fakeNoticesDb([{ status: 'sent' }]);
    const calls = fakeServices();
    expect((await koho.fetch(await postJson('/koho/announcements/1/line'), makeEnv(db))).status).toBe(409);
    expect(calls).toHaveLength(0);
  });

  it('送っている途中のまま 1 日近くたったものは、ここからは送り直さない（retry key が切れるため）', async () => {
    const { db } = fakeNoticesDb([{ status: 'sending', attempted_at: '2026-01-01 00:00:00' }]);
    const calls = fakeServices();
    expect((await koho.fetch(await postJson('/koho/announcements/1/line'), makeEnv(db))).status).toBe(409);
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
  });

  it('ない記録は 404', async () => {
    const { db } = fakeNoticesDb();
    fakeServices();
    expect((await koho.fetch(await postJson('/koho/announcements/9/line'), makeEnv(db))).status).toBe(404);
  });
});

describe('確認画面・一覧・テスト送信', () => {
  it('preview は、LINE に届く文面と、届く人数・残りの通数を返す（送らない）', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const response = await koho.fetch(await postJson('/koho/announcements/preview', input), makeEnv(db));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      lineText: lineText(input.title, input.importance, SITE),
      line: { configured: true, recipients: 30, remaining: 190, blocked: false },
    });
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
  });

  it('LINE のトークンがなければ、preview は「準備中」を返し、LINE には通信しない', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const response = await koho.fetch(
      await postJson('/koho/announcements/preview', input),
      makeEnv(db, { LINE_CHANNEL_ACCESS_TOKEN: '' })
    );
    expect(((await response.json()) as { line: unknown }).line).toEqual({
      configured: false,
      recipients: null,
      remaining: null,
      blocked: true,
    });
    expect(calls).toHaveLength(0);
  });

  it('一覧は新しい順', async () => {
    const { db } = fakeNoticesDb([{ title: '古い' }, { title: '新しい', status: 'sent' }]);
    const request = new Request(`${WORKER}/koho/announcements`, { headers: { Authorization: `Bearer ${await token()}` } });
    const body = (await (await koho.fetch(request, makeEnv(db))).json()) as { notices: { title: string }[] };
    expect(body.notices.map((n) => n.title)).toEqual(['新しい', '古い']);
  });

  it('テスト送信は、運営の LINE にだけ送る（友だち全員には送らない）', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const response = await koho.fetch(await postJson('/koho/line/test', input), makeEnv(db));
    expect(response.status).toBe(200);
    const multicast = sentTo(calls, '/v2/bot/message/multicast');
    expect(multicast).toHaveLength(1);
    expect(JSON.parse(String(multicast[0].init?.body))).toMatchObject({ to: [TEST_USER] });
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
  });

  it('テスト送信の宛先がなければ 409', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const response = await koho.fetch(await postJson('/koho/line/test', input), makeEnv(db, { LINE_TEST_USER_IDS: '' }));
    expect(response.status).toBe(409);
    expect(calls).toHaveLength(0);
  });
});
