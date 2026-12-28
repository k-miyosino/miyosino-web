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
  checkLineImages,
  isJpeg,
  lineMessages,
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
/** 「サイト設定」アプリの ID（_site-settings.ts） */
const SETTINGS_APP = '160';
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
    image_ids: '[]',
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
            const [record_id, title, importance, status, retry_key, posted_by, posted_by_name, image_ids] = params as string[];
            const row = {
              id: rows.length + 1,
              record_id,
              title,
              importance,
              status: status as NoticeRow['status'],
              retry_key,
              recipients: null,
              error: null,
              image_ids,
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

/** KV の小さな代わり（put・get だけ）。期限も残して調べられるようにする */
function fakeBucket(options: { putFails?: boolean } = {}) {
  const objects = new Map<string, Uint8Array>();
  const ttls = new Map<string, number | undefined>();
  const store = {
    async put(key: string, value: Uint8Array, opts?: { expirationTtl?: number }) {
      if (options.putFails) throw new Error('KV down');
      objects.set(key, value);
      ttls.set(key, opts?.expirationTtl);
    },
    async get(key: string, type: string) {
      if (type !== 'arrayBuffer') throw new Error(`想定していない type: ${type}`);
      const value = objects.get(key);
      return value ? value.slice().buffer : null;
    },
  };
  return { bucket: store as unknown as KVNamespace, objects, ttls };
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
    KINTONE_APP_ID_SITE_SETTINGS: SETTINGS_APP,
    KINTONE_SITE_SETTINGS_TOKEN: 'settings-token',
    ...overrides,
  };
}

interface FakeOptions {
  remaining?: number;
  followers?: number;
  broadcast?: () => Response;
  kintoneFails?: boolean;
  /** サイト設定の「お知らせの LINE 配信」。null なら、サイト設定を読めない */
  lineNotice?: string | null;
}

const isSettingsRead = (url: URL) =>
  url.pathname === '/k/v1/records.json' && url.searchParams.get('app') === SETTINGS_APP;

/** kintone と LINE の偽物。送った中身を調べられるよう、呼ばれた通信を返す */
function fakeServices(options: FakeOptions = {}) {
  const { remaining = 190, followers = 30, broadcast = () => json({}), kintoneFails = false, lineNotice = 'ON' } = options;
  return stubFetch((url) => {
    if (url.hostname === 'example.cybozu.com') {
      if (isSettingsRead(url)) {
        if (lineNotice === null) return json({ message: 'error' }, 520);
        return json({ records: [{ key: { value: 'line_notice' }, value: { value: lineNotice } }] });
      }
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
/** サイト設定を読む通信のほか */
const otherCalls = (calls: Call[]) => calls.filter((c) => !isSettingsRead(c.url));
const sentTo = (calls: Call[], path: string) => calls.filter((c) => c.url.pathname === path);
const headerOf = (init: RequestInit | undefined, name: string) => new Headers(init?.headers).get(name);

async function token(overrides = {}) {
  return makeToken({ sub: 'u1', name: '広報 花子', koho: true, ...overrides });
}

/** JPEG の先頭（FF D8 FF）を付けた、小さな偽の画像 */
const jpeg = (name: string, size = 100) =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, ...new Array<number>(size).fill(1)])], name, { type: 'image/jpeg' });

async function postForm(
  fields: Record<string, string>,
  files: File[] = [],
  auth?: string,
  lineImages: number | { originals: File[]; previews: File[] } = 0,
  path = '/koho/announcements'
): Promise<Request> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  for (const file of files) form.append('files', file);
  const images =
    typeof lineImages === 'number'
      ? {
          originals: Array.from({ length: lineImages }, (_, i) => jpeg(`${i}.jpg`)),
          previews: Array.from({ length: lineImages }, (_, i) => jpeg(`${i}-preview.jpg`)),
        }
      : lineImages;
  for (const f of images.originals) form.append('lineImages', f);
  for (const f of images.previews) form.append('linePreviews', f);
  return new Request(`${WORKER}${path}`, {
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
  it('事務員も出せる。だれが出したかを記録する', async () => {
    fakeServices();
    const { db } = fakeNoticesDb();
    const token = await makeToken({ clerk: true, name: '事務 一郎' });
    const response = await koho.fetch(await postForm(input, [], token), makeEnv(db));
    expect(response.status).toBe(201);
    const { notice } = (await response.json()) as { notice: { postedBy: string } };
    expect(notice.postedBy).toBe('事務 一郎');
  });

  it('事務員でも広報委員でもなければ 403。kintone にも LINE にも通信しない', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const response = await koho.fetch(await postForm(input, [], await makeToken({ admin: true })), makeEnv(db));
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
    expect(otherCalls(calls).some((c) => c.url.hostname === 'example.cybozu.com')).toBe(false);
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
    expect(otherCalls(calls)).toHaveLength(0);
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
    expect(otherCalls(calls)).toHaveLength(0);
  });
});

describe('LINE に載せる画像（段階 2。LINE.md 7 章）', () => {
  type Broadcast = { messages: { type: string; text?: string; originalContentUrl?: string; previewImageUrl?: string }[] };

  it('画像の確かめ: JPEG だけ、4 枚まで、元とプレビューの数がそろっていること', () => {
    const ok = { original: new Uint8Array([0xff, 0xd8, 0xff, 0]), preview: new Uint8Array([0xff, 0xd8, 0xff, 0]) };
    const png = { ...ok, original: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) };
    expect(isJpeg(ok.original)).toBe(true);
    expect(checkLineImages([ok], 1)).toEqual([]);
    expect(checkLineImages([png], 1)).toEqual(['LINE に載せる 1 枚目の画像が JPEG ではありません']);
    expect(checkLineImages([ok, ok, ok, ok, ok], 5)).toContain('LINE に載せる画像は 4 枚までです');
    expect(checkLineImages([ok], 0)).toContain('LINE に載せる画像の送り方が正しくありません');
  });

  it('吹き出しは文字 1 つ ＋ 画像。画像の URL はこの Worker の /line/images/…', () => {
    const id = 'a'.repeat(32);
    expect(lineMessages('本文', [id], `${WORKER}/`)).toEqual([
      { type: 'text', text: '本文' },
      {
        type: 'image',
        originalContentUrl: `${WORKER}/line/images/${id}.jpg`,
        previewImageUrl: `${WORKER}/line/images/${id}-preview.jpg`,
      },
    ]);
  });

  it('チェックした画像を KV に置き、文字のあとに画像を付けて 1 度だけ送る。LINE はその URL から読める（ログインなし）', async () => {
    const calls = fakeServices();
    const { db, rows } = fakeNoticesDb();
    const { bucket, objects, ttls } = fakeBucket();
    const env = makeEnv(db, { LINE_IMAGES: bucket });
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'true' }, [], undefined, 2), env);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ notice: { status: 'sent', imageCount: 2 } });
    expect(objects.size).toBe(4);
    // 1 年で消える
    expect([...ttls.values()]).toEqual(Array(4).fill(365 * 24 * 60 * 60));
    const ids = JSON.parse(rows[0].image_ids) as string[];
    expect(ids).toHaveLength(2);
    ids.forEach((id) => expect(id).toMatch(/^[0-9a-f]{32}$/));

    const broadcasts = sentTo(calls, '/v2/bot/message/broadcast');
    expect(broadcasts).toHaveLength(1);
    const { messages } = JSON.parse(String(broadcasts[0].init?.body)) as Broadcast;
    expect(messages.map((m) => m.type)).toEqual(['text', 'image', 'image']);
    expect(messages[1].originalContentUrl).toBe(`${WORKER}/line/images/${ids[0]}.jpg`);

    // LINE が読みに来る（Authorization なし）
    const image = await koho.fetch(new Request(`${WORKER}/line/images/${ids[0]}-preview.jpg`), env);
    expect(image.status).toBe(200);
    expect(image.headers.get('Content-Type')).toBe('image/jpeg');
    expect(new Uint8Array(await image.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
  });

  it('画像の URL は、置いていない名前や形の違うものには 404（一覧も返さない）', async () => {
    const { db } = fakeNoticesDb();
    const { bucket } = fakeBucket();
    const env = makeEnv(db, { LINE_IMAGES: bucket });
    for (const path of [`/line/images/${'b'.repeat(32)}.jpg`, '/line/images/', '/line/images/../secret.jpg', '/line/images/abc.jpg']) {
      expect((await koho.fetch(new Request(`${WORKER}${path}`), env)).status).toBe(404);
    }
  });

  it('LINE で知らせないなら、画像があっても KV には置かない', async () => {
    fakeServices();
    const { db, rows } = fakeNoticesDb();
    const { bucket, objects } = fakeBucket();
    const response = await koho.fetch(
      await postForm({ ...input, notifyLine: 'false' }, [], undefined, 2),
      makeEnv(db, { LINE_IMAGES: bucket })
    );
    expect(response.status).toBe(201);
    expect(objects.size).toBe(0);
    expect(rows[0].image_ids).toBe('[]');
  });

  it('JPEG でない画像や 5 枚以上は 400 で、どこにも通信せず、KV にも置かない', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const { bucket, objects } = fakeBucket();
    const env = makeEnv(db, { LINE_IMAGES: bucket });
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'a.png', { type: 'image/png' });
    const bad = await koho.fetch(
      await postForm({ ...input, notifyLine: 'true' }, [], undefined, { originals: [png], previews: [jpeg('p.jpg')] }),
      env
    );
    expect(bad.status).toBe(400);
    expect((await koho.fetch(await postForm({ ...input, notifyLine: 'true' }, [], undefined, 5), env)).status).toBe(400);
    expect(calls).toHaveLength(0);
    expect(objects.size).toBe(0);
  });

  it('KV がなければ、画像付きは kintone に登録する前に止める', async () => {
    const calls = fakeServices();
    const { db, rows } = fakeNoticesDb();
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'true' }, [], undefined, 1), makeEnv(db));
    expect(response.status).toBe(409);
    expect(((await response.json()) as { messages: string[] }).messages[0]).toContain('準備中');
    expect(otherCalls(calls).some((c) => c.url.hostname === 'example.cybozu.com')).toBe(false);
    expect(rows).toHaveLength(0);
  });

  it('KV に置けなければ 502 で、kintone にも LINE にも送らない', async () => {
    const calls = fakeServices();
    const { db, rows } = fakeNoticesDb();
    const { bucket } = fakeBucket({ putFails: true });
    const response = await koho.fetch(
      await postForm({ ...input, notifyLine: 'true' }, [], undefined, 1),
      makeEnv(db, { LINE_IMAGES: bucket })
    );
    expect(response.status).toBe(502);
    // KV の 1 日の書き込みの上限を超えたときにも、どうすればよいかが分かる
    expect(((await response.json()) as { messages: string[] }).messages[0]).toContain('1 日に置ける写真の数');
    expect(otherCalls(calls).some((c) => c.url.hostname === 'example.cybozu.com')).toBe(false);
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
    expect(rows).toHaveLength(0);
  });

  it('送り直すときも、登録のときに選んだ画像を同じように付ける', async () => {
    const id = 'c'.repeat(32);
    const { db } = fakeNoticesDb([{ status: 'failed', image_ids: JSON.stringify([id]) }]);
    const calls = fakeServices();
    expect((await koho.fetch(await postJson('/koho/announcements/1/line'), makeEnv(db))).status).toBe(200);
    const { messages } = JSON.parse(String(sentTo(calls, '/v2/bot/message/broadcast')[0].init?.body)) as Broadcast;
    expect(messages[1]).toMatchObject({ type: 'image', previewImageUrl: `${WORKER}/line/images/${id}-preview.jpg` });
  });

  it('テスト送信も画像を付けられる（運営の LINE にだけ）', async () => {
    const calls = fakeServices();
    const { db } = fakeNoticesDb();
    const { bucket, objects } = fakeBucket();
    const response = await koho.fetch(
      await postForm(input, [], undefined, 1, '/koho/line/test'),
      makeEnv(db, { LINE_IMAGES: bucket })
    );
    expect(response.status).toBe(200);
    expect(objects.size).toBe(2);
    const body = JSON.parse(String(sentTo(calls, '/v2/bot/message/multicast')[0].init?.body)) as Broadcast & { to: string[] };
    expect(body.to).toEqual([TEST_USER]);
    expect(body.messages.map((m) => m.type)).toEqual(['text', 'image']);
    expect(body.messages[0].text).toMatch(/^【テスト送信】/);
    expect(sentTo(calls, '/v2/bot/message/broadcast')).toHaveLength(0);
  });
});

describe('サイト設定で LINE の機能が ON でないとき（SITE-SETTINGS.md）', () => {
  const list = async (env: ReturnType<typeof makeEnv>) => {
    const request = new Request(`${WORKER}/koho/announcements`, { headers: { Authorization: `Bearer ${await token()}` } });
    return (await (await koho.fetch(request, env)).json()) as { lineEnabled: boolean };
  };

  it('一覧の lineEnabled は、設定が ON のときだけ true', async () => {
    const { db } = fakeNoticesDb();
    for (const [lineNotice, expected] of [['ON', true], ['OFF', false], [null, false]] as const) {
      fakeServices({ lineNotice });
      expect((await list(makeEnv(db))).lineEnabled).toBe(expected);
    }
    fakeServices();
    expect((await list(makeEnv(db, { KINTONE_SITE_SETTINGS_TOKEN: '' }))).lineEnabled).toBe(false);
  });

  it.each(['OFF', null])('設定が %s なら、LINE に送る操作をすべて断り、kintone にも登録しない', async (lineNotice) => {
    const calls = fakeServices({ lineNotice });
    const { db, rows } = fakeNoticesDb([{ status: 'failed' }]);
    const { bucket, objects } = fakeBucket();
    const env = makeEnv(db, { LINE_IMAGES: bucket });
    const requests = [
      await postForm({ ...input, notifyLine: 'true' }, [], undefined, 1),
      await postJson('/koho/announcements/preview', { ...input, notifyLine: true }),
      await postJson('/koho/announcements/1/line'),
      await postJson('/koho/line/test', input),
    ];
    for (const request of requests) {
      const response = await koho.fetch(request, env);
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: 'line_disabled' });
    }
    expect(otherCalls(calls)).toHaveLength(0);
    expect(objects.size).toBe(0);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('failed');
  });

  it('OFF でも、LINE で知らせないお知らせは kintone に出せる', async () => {
    const calls = fakeServices({ lineNotice: 'OFF' });
    const { db } = fakeNoticesDb();
    const preview = await koho.fetch(await postJson('/koho/announcements/preview', { ...input, notifyLine: false }), makeEnv(db));
    expect(preview.status).toBe(200);
    const response = await koho.fetch(await postForm({ ...input, notifyLine: 'false' }), makeEnv(db));
    expect(response.status).toBe(201);
    expect(sentTo(calls, '/k/v1/record.json')).toHaveLength(1);
    expect(calls.some((c) => c.url.hostname === 'api.line.me')).toBe(false);
  });
});
