/**
 * 広報ページの Worker（koho.ts）: 操作ごとに使える役割だけに答えること、リンク集の中身
 */

import { describe, expect, it } from 'vitest';
import koho from '../api/koho';
import { buildKintoneApps, buildMicrocms } from '../api/_koho-catalog';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const WORKER = 'https://miyosino-koho.example.workers.dev';
const env = { JWT_SECRET: TEST_SECRET, KINTONE_DOMAIN: 'example.cybozu.com' };

function request(token?: string, path = '/koho/links'): Request {
  return new Request(`${WORKER}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

describe('役割の確認', () => {
  it('トークンが無ければ 401、別の鍵の署名も 401', async () => {
    expect((await koho.fetch(request(), env)).status).toBe(401);
    const forged = await makeToken({ koho: true }, 'another-secret');
    expect((await koho.fetch(request(forged), env)).status).toBe(401);
  });

  it('役割がなければ、どのパスも 403', async () => {
    const token = await makeToken();
    for (const path of ['/koho/links', '/koho/announcements', '/koho/requests', '/koho/import-log', '/koho/events', '/koho/unknown']) {
      expect((await koho.fetch(request(token, path), env)).status).toBe(403);
    }
  });

  it('システム管理だけなら、お知らせ・言葉で頼むは 403。リンク集は空', async () => {
    const token = await makeToken({ admin: true });
    expect((await koho.fetch(request(token, '/koho/announcements'), env)).status).toBe(403);
    expect((await koho.fetch(request(token, '/koho/requests'), env)).status).toBe(403);
    const links = (await (await koho.fetch(request(token), env)).json()) as { kintone: unknown[] };
    expect(links.kintone).toEqual([]);
    expect(links).not.toHaveProperty('microcms');
  });

  it('事務員は、言葉で頼む（一覧・依頼）は 403。お知らせの API は通る', async () => {
    const calls = stubFetch(() => undefined);
    const token = await makeToken({ clerk: true });
    const send = (path: string, method = 'GET') =>
      koho.fetch(new Request(`${WORKER}${path}`, { method, headers: { Authorization: `Bearer ${token}` } }), env);
    expect((await send('/koho/requests')).status).toBe(403);
    expect((await send('/koho/requests', 'POST')).status).toBe(403);
    // 設定がないので 503 になる（役割では断られていない）
    expect((await send('/koho/announcements')).status).toBe(503);
    expect((await send('/koho/announcements', 'POST')).status).toBe(503);
    expect((await send('/koho/announcements/1/line', 'POST')).status).toBe(503);
    expect((await send('/koho/line/test', 'POST')).status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('利用者を識別できなかったトークンは、koho・clerk があっても 403', async () => {
    const token = await makeToken({ sub: 'kintone-user', koho: true, clerk: true });
    expect((await koho.fetch(request(token), env)).status).toBe(403);
  });

  it('設定が足りなければ 500', async () => {
    const token = await makeToken({ koho: true });
    const response = await koho.fetch(request(token), { ...env, KINTONE_DOMAIN: '' });
    expect(response.status).toBe(500);
  });

  it('知らないパスは 404', async () => {
    const token = await makeToken({ koho: true });
    expect((await koho.fetch(request(token, '/koho/unknown'), env)).status).toBe(404);
  });
});

describe('リンク集（GET /koho/links）', () => {
  it('広報委員には、リンク集を返す（外には問い合わせない。キャッシュさせない）', async () => {
    const calls = stubFetch(() => undefined);
    const token = await makeToken({ koho: true, name: '広報 花子', sub: 'koho-hanako' });
    const response = await koho.fetch(request(token), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = (await response.json()) as {
      me: { name: string };
      kintone: { key: string; listUrl: string; addUrl: string }[];
      microcms: { url: string };
    };
    expect(body.me.name).toBe('広報 花子');
    expect(body.kintone.find((a) => a.key === 'announcements')).toMatchObject({
      listUrl: 'https://example.cybozu.com/k/53/',
      addUrl: 'https://example.cybozu.com/k/53/edit',
    });
    expect(body.microcms.url).toBe('https://k-miyoshino.microcms.io/apis/contents');
    expect(body).not.toHaveProperty('guide');
    expect(calls).toHaveLength(0);
  });
});

describe('事務員のリンク集', () => {
  it('組合員向けのアプリだけを返す（団地の歴史・周辺施設・microCMS は返さない）', async () => {
    const token = await makeToken({ clerk: true });
    const withSite = { ...env, KINTONE_APP_ID_HISTORY: '60', KINTONE_APP_ID_PLACES: '61' };
    const body = (await (await koho.fetch(request(token), withSite)).json()) as { kintone: { key: string }[] };
    expect(body.kintone.map((a) => a.key)).toEqual([
      'announcements',
      'circulars',
      'events',
      'greenwellness',
      'minutes',
      'applications',
    ]);
    expect(body).not.toHaveProperty('microcms');
  });
});

const all = () => true;

describe('buildKintoneApps', () => {
  it('ホームページの Worker が読んでいるアプリ ID と同じ', () => {
    const ids = Object.fromEntries(buildKintoneApps(env, all).map((a) => [a.key, a.appId]));
    expect(ids).toMatchObject({
      announcements: '53',
      circulars: '54',
      events: '49',
      greenwellness: '51',
      minutes: '48',
      applications: '56',
    });
  });

  it('歴史・周辺施設は、アプリ ID が設定されているときだけ出す（数字でなければ出さない）', () => {
    expect(buildKintoneApps(env, all).map((a) => a.key)).not.toContain('history');
    const withIds = buildKintoneApps({
      ...env,
      KINTONE_APP_ID_HISTORY: '60',
      KINTONE_APP_ID_PLACES: 'abc',
    }, all);
    expect(withIds.find((a) => a.key === 'history')?.addUrl).toBe(
      'https://example.cybozu.com/k/60/edit'
    );
    expect(withIds.map((a) => a.key)).not.toContain('places');
  });

  it('公開の切り替えがあるアプリには、その注意を付ける', () => {
    const apps = Object.fromEntries(buildKintoneApps(env, all).map((a) => [a.key, a]));
    expect(apps.announcements.note).toContain('公開');
    expect(apps.applications.note).toContain('非公開');
  });
});

describe('buildMicrocms', () => {
  it('microCMS のサービスのドメインを変えられる', () => {
    expect(buildMicrocms({ ...env, MICROCMS_SERVICE_DOMAIN: 'other' }).url).toBe(
      'https://other.microcms.io/apis/contents'
    );
  });
});

describe('自動登録の結果（GET /koho/import-log）', () => {
  const withToken = { ...env, KINTONE_IMPORT_LOG_TOKEN: 'log-token' };
  const record = {
    $id: { value: '7' },
    runAt: { value: '2026-12-27T00:00:00Z' },
    result: { value: 'エラーあり' },
    registered: { value: '2' },
    rejected: { value: '1' },
    failed: { value: '' },
    errors: { value: '名前の形が違います' },
    computer: { value: 'PC-NAME' },
  };

  it('事務員・システム管理に、新しい順の結果を返す（パソコンの名前は返さない）', async () => {
    for (const role of [{ clerk: true as const }, { admin: true as const }]) {
      const calls = stubFetch(() => json({ records: [record] }));
      const response = await koho.fetch(request(await makeToken(role), '/koho/import-log'), withToken);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        listUrl: 'https://example.cybozu.com/k/152/',
        runs: [
          {
            id: '7',
            runAt: '2026-12-27T00:00:00Z',
            result: 'エラーあり',
            registered: 2,
            rejected: 1,
            failed: 0,
            errors: '名前の形が違います',
          },
        ],
      });
      expect(calls[0].url.searchParams.get('app')).toBe('152');
      expect(calls[0].url.searchParams.get('query')).toBe('order by runAt desc limit 10');
      expect(new Headers(calls[0].init?.headers).get('X-Cybozu-API-Token')).toBe('log-token');
    }
  });

  it('広報委員だけなら 403。トークンがなければ 503、kintone に断られたら 502', async () => {
    const calls = stubFetch(() => json({}, 403));
    const koh = await makeToken({ koho: true });
    const clerk = await makeToken({ clerk: true });
    expect((await koho.fetch(request(koh, '/koho/import-log'), withToken)).status).toBe(403);
    expect((await koho.fetch(request(clerk, '/koho/import-log'), env)).status).toBe(503);
    expect(calls).toHaveLength(0);
    expect((await koho.fetch(request(clerk, '/koho/import-log'), withToken)).status).toBe(502);
  });
});
