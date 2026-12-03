/**
 * 広報ページの「言葉で頼む」（koho.ts の /koho/requests と _koho-requests.ts）:
 * 依頼の確かめ方、月の上限、GitHub への受け渡し、PR の状態
 */

import { describe, expect, it } from 'vitest';
import koho from '../api/koho';
import {
  KohoRequestRow,
  dispatchPayload,
  jstMonth,
  monthlyLimit,
  parseKohoRequest,
  statusFromPull,
  toView,
} from '../api/_koho-requests';
import { json, makeToken, silenceConsole, stubFetch, TEST_SECRET } from './helpers';

silenceConsole();

const WORKER = 'https://miyosino-koho.example.workers.dev';

/** koho_requests だけを扱う、D1 の小さな代わり（koho.ts が使う SQL だけに答える） */
function fakeKohoDb(initial: Partial<KohoRequestRow & { requested_by: string }>[] = []) {
  const rows: (KohoRequestRow & { requested_by: string })[] = initial.map((r, i) => ({
    id: i + 1,
    month: jstMonth(new Date()),
    page: 'home',
    body: '依頼の本文です。トップの文章を直してください',
    requested_by: 'u1',
    requested_by_name: '広報 花子',
    created_at: '2026-11-28 01:00:00',
    status: 'received',
    pr_number: null,
    pr_url: null,
    ...r,
  }));
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          params = values;
          return statement;
        },
        async first() {
          if (sql.startsWith('SELECT COUNT(*)')) {
            return { n: rows.filter((r) => r.month === params[0] && r.status !== 'failed').length };
          }
          if (sql.startsWith('INSERT INTO koho_requests')) {
            const [month, page, body, requested_by, requested_by_name] = params as string[];
            const row = {
              id: rows.length + 1,
              month,
              page,
              body,
              requested_by,
              requested_by_name,
              created_at: '2026-11-28 02:00:00',
              status: 'received',
              pr_number: null,
              pr_url: null,
            };
            rows.push(row);
            return { id: row.id };
          }
          throw new Error(`想定していない SQL: ${sql}`);
        },
        async all() {
          return { results: [...rows].sort((a, b) => b.id - a.id).map((r) => ({ ...r })) };
        },
        async run() {
          if (sql.startsWith("UPDATE koho_requests SET status = 'failed'")) {
            const row = rows.find((r) => r.id === params[0]);
            if (row) row.status = 'failed';
          } else if (sql.startsWith('UPDATE koho_requests SET status = ?, pr_number')) {
            const [status, prNumber, prUrl, id] = params as [string, number | null, string | null, number];
            const row = rows.find((r) => r.id === id);
            if (row) Object.assign(row, { status, pr_number: prNumber, pr_url: prUrl });
          } else {
            throw new Error(`想定していない SQL: ${sql}`);
          }
          return { success: true };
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
    KOHO_GITHUB_TOKEN: 'github-token',
    KOHO_GITHUB_REPO: 'k-miyosino/miyosino-web',
    KOHO_MONTHLY_LIMIT: '20',
    ...overrides,
  };
}

async function kohoRequest(method: 'GET' | 'POST', body?: unknown): Promise<Request> {
  const token = await makeToken({ sub: 'u1', name: '広報 花子', koho: true });
  return new Request(`${WORKER}/koho/requests`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const validInput = { page: 'community' as const, body: 'コミュニティのページの「夏祭り」の日付を 8 月 2 日に直してください' };

describe('parseKohoRequest', () => {
  it('ページと本文（前後の空白は除く）を通す', () => {
    const parsed = parseKohoRequest({ ...validInput, body: `  ${validInput.body}  ` });
    expect(parsed).toEqual({ ok: true, value: validInput });
  });

  it('知らないページ・短すぎる本文・長すぎる本文は断る', () => {
    expect(parseKohoRequest({ page: 'workers', body: validInput.body }).ok).toBe(false);
    expect(parseKohoRequest({ page: 'home', body: '直して' }).ok).toBe(false);
    expect(parseKohoRequest({ page: 'home', body: 'あ'.repeat(1001) }).ok).toBe(false);
    expect(parseKohoRequest(null).ok).toBe(false);
  });
});

describe('そのほかの部品', () => {
  it('jstMonth は UTC の 15:00 以降を翌日（月末なら翌月）にする', () => {
    expect(jstMonth(new Date('2026-11-30T14:59:00Z'))).toBe('2026-11');
    expect(jstMonth(new Date('2026-11-30T15:00:00Z'))).toBe('2026-12');
  });

  it('monthlyLimit は正しくなければ 20', () => {
    expect(monthlyLimit('5')).toBe(5);
    expect(monthlyLimit(undefined)).toBe(20);
    expect(monthlyLimit('0')).toBe(20);
    expect(monthlyLimit('abc')).toBe(20);
  });

  it('dispatchPayload はページの名前とパスを付けて Action に渡す（依頼した人は渡さない）', () => {
    expect(dispatchPayload(7, validInput)).toEqual({
      event_type: 'koho-edit',
      client_payload: { id: '7', page: 'コミュニティ', page_path: '/community', body: validInput.body },
    });
  });

  it('statusFromPull: PR なし→受付、開いている→pr_open、マージ→merged、閉じた→closed', () => {
    expect(statusFromPull(undefined)).toBe('received');
    expect(statusFromPull({ number: 1, html_url: 'u', state: 'open', merged_at: null })).toBe('pr_open');
    expect(statusFromPull({ number: 1, html_url: 'u', state: 'closed', merged_at: '2026-11-28T00:00:00Z' })).toBe('merged');
    expect(statusFromPull({ number: 1, html_url: 'u', state: 'closed', merged_at: null })).toBe('closed');
  });

  it('toView: 受付から 1 時間たっても PR がなければ stalled', () => {
    const row = {
      id: 1,
      month: '2026-11',
      page: 'home',
      body: 'b',
      requested_by_name: 'n',
      created_at: '2026-11-28 01:00:00',
      status: 'received',
      pr_number: null,
      pr_url: null,
    };
    expect(toView(row, new Date('2026-11-28T01:30:00Z')).stalled).toBe(false);
    expect(toView(row, new Date('2026-11-28T02:01:00Z')).stalled).toBe(true);
    expect(toView({ ...row, status: 'pr_open' }, new Date('2026-11-28T05:00:00Z')).stalled).toBe(false);
  });
});

describe('POST /koho/requests', () => {
  it('依頼を記録して repository_dispatch を送り、依頼番号を返す', async () => {
    const { db, rows } = fakeKohoDb();
    const calls = stubFetch((url) => (url.host === 'api.github.com' ? new Response(null, { status: 204 }) : undefined));
    const response = await koho.fetch(await kohoRequest('POST', validInput), makeEnv(db));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: 1 });
    expect(rows[0]).toMatchObject({ page: 'community', requested_by: 'u1', requested_by_name: '広報 花子' });
    expect(calls[0].url.pathname).toBe('/repos/k-miyosino/miyosino-web/dispatches');
    const sent = JSON.parse(String(calls[0].init?.body));
    expect(sent.client_payload).toEqual({ id: '1', page: 'コミュニティ', page_path: '/community', body: validInput.body });
    // 依頼した人の名前は GitHub に渡さない（PR に載らないように）
    expect(String(calls[0].init?.body)).not.toContain('花子');
  });

  it('今月の件数が上限に達していたら 429（GitHub には送らない）', async () => {
    const { db } = fakeKohoDb([{}, {}]);
    const calls = stubFetch(() => undefined);
    const response = await koho.fetch(await kohoRequest('POST', validInput), makeEnv(db, { KOHO_MONTHLY_LIMIT: '2' }));
    expect(response.status).toBe(429);
    expect(JSON.stringify(await response.json())).toContain('今月の依頼は 2 件まで');
    expect(calls).toHaveLength(0);
  });

  it('GitHub に渡せなかった依頼は failed にし、月の件数に数えない', async () => {
    const { db, rows } = fakeKohoDb();
    stubFetch((url) => (url.host === 'api.github.com' ? new Response('no', { status: 401 }) : undefined));
    const response = await koho.fetch(await kohoRequest('POST', validInput), makeEnv(db, { KOHO_MONTHLY_LIMIT: '1' }));
    expect(response.status).toBe(502);
    expect(rows[0].status).toBe('failed');
    // 失敗した依頼は数えないので、上限 1 でももう一度送れる
    stubFetch((url) => (url.host === 'api.github.com' ? new Response(null, { status: 204 }) : undefined));
    const retry = await koho.fetch(await kohoRequest('POST', validInput), makeEnv(db, { KOHO_MONTHLY_LIMIT: '1' }));
    expect(retry.status).toBe(201);
  });

  it('入力の誤りは 400', async () => {
    const { db } = fakeKohoDb();
    const response = await koho.fetch(await kohoRequest('POST', { page: 'home', body: '短い' }), makeEnv(db));
    expect(response.status).toBe(400);
  });

  it('D1・トークンが設定されていなければ 503（リンク集は使える）', async () => {
    const response = await koho.fetch(await kohoRequest('POST', validInput), makeEnv(undefined as unknown as D1Database));
    expect(response.status).toBe(503);
    const noToken = await koho.fetch(await kohoRequest('GET'), makeEnv(fakeKohoDb().db, { KOHO_GITHUB_TOKEN: '' }));
    expect(noToken.status).toBe(503);
  });

  it('プリフライトで POST を許す', async () => {
    const response = await koho.fetch(
      new Request(`${WORKER}/koho/requests`, { method: 'OPTIONS' }),
      makeEnv(fakeKohoDb().db)
    );
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
  });
});

describe('GET /koho/requests', () => {
  it('今月の件数・上限・ページの一覧と依頼を返し、PR の状態を GitHub で確かめて記録を直す', async () => {
    const { db, rows } = fakeKohoDb([
      { status: 'received' },
      { status: 'merged', pr_url: 'https://github.com/k-miyosino/miyosino-web/pull/5' },
    ]);
    const calls = stubFetch((url) => {
      if (url.host !== 'api.github.com') return undefined;
      expect(url.searchParams.get('head')).toBe('k-miyosino:koho/request-1');
      return json([{ number: 9, html_url: 'https://github.com/k-miyosino/miyosino-web/pull/9', state: 'open', merged_at: null }]);
    });
    const response = await koho.fetch(await kohoRequest('GET'), makeEnv(db));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      used: number;
      limit: number;
      pages: { key: string }[];
      requests: { id: number; status: string; prUrl: string | null; page: string }[];
    };
    expect(body.used).toBe(2);
    expect(body.limit).toBe(20);
    expect(body.pages.map((p) => p.key)).toContain('community');
    // マージ済みの依頼は問い合わせない（1 回だけ）
    expect(calls).toHaveLength(1);
    expect(body.requests.map((r) => [r.id, r.status, r.prUrl])).toEqual([
      [2, 'merged', 'https://github.com/k-miyosino/miyosino-web/pull/5'],
      [1, 'pr_open', 'https://github.com/k-miyosino/miyosino-web/pull/9'],
    ]);
    expect(rows[0]).toMatchObject({ status: 'pr_open', pr_number: 9 });
  });

  it('GitHub に問い合わせられなくても、記録のまま返す', async () => {
    const { db } = fakeKohoDb([{ status: 'received' }]);
    stubFetch((url) => (url.host === 'api.github.com' ? new Response('x', { status: 500 }) : undefined));
    const response = await koho.fetch(await kohoRequest('GET'), makeEnv(db));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { requests: { status: string }[] };
    expect(body.requests[0].status).toBe('received');
  });
});
