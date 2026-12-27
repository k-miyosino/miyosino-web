/**
 * 予定の登録・編集・削除の API（_koho-events.ts）: 使える役割、入力の確かめ、kintone に送る中身、断られたときの文
 */

import { describe, expect, it } from 'vitest';
import koho from '../api/koho';
import { parseEvent, textToHtml, usedOwners, toEventView } from '../api/_koho-events';
import { toJstLocal } from '../api/_koho-kintone';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const env = { JWT_SECRET: TEST_SECRET, KINTONE_DOMAIN: 'example.cybozu.com', KINTONE_EVENTS_WRITE_TOKEN: 'events-token' };

const record = (overrides = {}) => ({
  $id: { value: '7' },
  $revision: { value: '3' },
  title: { value: '夏まつり2026' },
  startDateTime: { value: '2026-08-01T01:00:00Z' },
  endDateTime: { value: '' },
  venue: { value: '集会所ホール' },
  category: { value: '行事' },
  owner: { value: [{ code: 'jichikai', name: '自治会' }] },
  description: { value: '<b>雨天中止</b>' },
  ...overrides,
});

const input = {
  title: ' 夏まつり2026 ',
  start: '2026-08-01T10:00',
  end: '2026-08-01T15:00',
  venue: '集会所ホール',
  category: '行事',
  owners: ['jichikai'],
  description: '雨天<中止>\n雨具',
};

async function send(method: string, path: string, body?: unknown, flags: object = { clerk: true }, bindings: object = env) {
  const request = new Request(`https://koho.example.workers.dev${path}`, {
    method,
    headers: { Authorization: `Bearer ${await makeToken(flags)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return koho.fetch(request, bindings as typeof env);
}
const sentBody = (call: { init?: RequestInit }) => JSON.parse(String(call.init?.body));
const readBack = (url: URL, init?: RequestInit) =>
  !init?.method && url.pathname.endsWith('/record.json') ? json({ record: record() }) : undefined;

describe('使える人と設定', () => {
  it('事務員と広報委員だけが使える。システム管理だけの人は、読むのも書くのも 403', async () => {
    const calls = stubFetch();
    for (const [method, path] of [
      ['GET', '/koho/events'],
      ['POST', '/koho/events'],
      ['PUT', '/koho/events/7'],
      ['DELETE', '/koho/events/7?revision=3'],
    ]) {
      expect((await send(method, path, method === 'GET' ? undefined : input, { admin: true })).status).toBe(403);
    }
    expect(calls).toHaveLength(0);
    const { KINTONE_EVENTS_WRITE_TOKEN: _, ...noToken } = env;
    expect((await send('GET', '/koho/events', undefined, { koho: true }, noToken)).status).toBe(503);
  });

  it('ブラウザからの PUT・DELETE を許す。扱わない方法は 405、知らないパスは 404', async () => {
    const preflight = await koho.fetch(new Request('https://koho.example.workers.dev/koho/events/7', { method: 'OPTIONS' }), env);
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
    stubFetch();
    expect((await send('DELETE', '/koho/events')).status).toBe(405);
    expect((await send('GET', '/koho/events/abc')).status).toBe(404);
  });
});

describe('一覧（GET /koho/events）', () => {
  it('予定を日本時間で返し、選択肢は kintone の並び順、必須の項目も返す', async () => {
    const calls = stubFetch(
      (url) => (url.pathname.endsWith('/records.json') ? json({ records: [record()] }) : undefined),
      (url) =>
        url.pathname.endsWith('/form/fields.json')
          ? json({
              properties: {
                venue: { required: true, options: { b: { label: '広場', index: '1' }, a: { label: '集会所ホール', index: '0' } } },
                category: { options: { 行事: { label: '行事', index: '0' } } },
                owner: { required: true },
                description: {},
              },
            })
          : undefined
    );
    const response = await send('GET', '/koho/events');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      events: [{ id: '7', revision: '3', start: '2026-08-01T10:00', end: null, owners: [{ code: 'jichikai', name: '自治会' }] }],
      venues: ['集会所ホール', '広場'],
      categories: ['行事'],
      owners: [{ code: 'jichikai', name: '自治会' }],
      required: ['venue', 'owners'],
    });
    for (const call of calls) {
      expect((call.init?.headers as Record<string, string>)['X-Cybozu-API-Token']).toBe('events-token');
    }
  });

  it('500 件を超えても、続きを読む', async () => {
    const calls = stubFetch(
      (url) =>
        url.pathname.endsWith('/records.json')
          ? json({ records: Array.from({ length: url.searchParams.get('query')?.endsWith('offset 0') ? 500 : 1 }, () => record()) })
          : undefined,
      () => json({ properties: {} })
    );
    const { events } = (await (await send('GET', '/koho/events')).json()) as { events: unknown[] };
    expect(events).toHaveLength(501);
    expect(calls).toHaveLength(3);
  });
});

describe('登録・編集・削除', () => {
  it('登録: 日本時間を付けて送り、説明のタグは文字にする', async () => {
    const calls = stubFetch(readBack, (_, init) => (init?.method === 'POST' ? json({ id: '7', revision: '1' }) : undefined));
    const response = await send('POST', '/koho/events', input);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ event: { id: '7', title: '夏まつり2026' } });
    expect(sentBody(calls[0])).toEqual({
      app: '49',
      record: {
        title: { value: '夏まつり2026' },
        startDateTime: { value: '2026-08-01T10:00:00+09:00' },
        endDateTime: { value: '2026-08-01T15:00:00+09:00' },
        venue: { value: '集会所ホール' },
        category: { value: '行事' },
        owner: { value: [{ code: 'jichikai' }] },
        description: { value: '雨天&lt;中止&gt;<br>雨具' },
      },
    });
  });

  it('編集: revision を付ける。説明を送らなければ、今の説明（書式つき）に触らない', async () => {
    const calls = stubFetch(readBack, (_, init) => (init?.method === 'PUT' ? json({ revision: '4' }) : undefined));
    const { description: _, ...rest } = input;
    expect((await send('PUT', '/koho/events/7', { ...rest, end: null, revision: '3' })).status).toBe(200);
    const body = sentBody(calls[0]);
    expect(body).toMatchObject({ app: '49', id: '7', revision: '3', record: { endDateTime: { value: '' } } });
    expect(body.record).not.toHaveProperty('description');
  });

  it('削除: その 1 件だけを、revision を付けて消す', async () => {
    const calls = stubFetch((_, init) => (init?.method === 'DELETE' ? json({}) : undefined));
    expect((await send('DELETE', '/koho/events/7?revision=3')).status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({ app: '49', 'ids[0]': '7', 'revisions[0]': '3' });
  });

  it('revision がなければ、kintone に送らずに断る', async () => {
    const calls = stubFetch();
    expect((await send('PUT', '/koho/events/7', input)).status).toBe(400);
    expect((await send('DELETE', '/koho/events/7')).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('kintone の断りを、画面に出せる文にする', async () => {
    const put = () => send('PUT', '/koho/events/7', { ...input, revision: '3' });
    stubFetch(() => json({ code: 'GAIA_CO02', message: 'x' }, 409));
    const conflict = await put();
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ messages: [expect.stringContaining('ほかの人が先に')] });
    stubFetch(() => json({ code: 'GAIA_RE01' }, 404));
    expect(await (await put()).json()).toMatchObject({ error: 'gone' });
    stubFetch(() => json({ code: 'CB_VA01', errors: { 'record.title.value': { messages: ['値が重複しています。'] } } }, 400));
    const duplicate = await put();
    expect(duplicate.status).toBe(400);
    expect(await duplicate.json()).toMatchObject({ messages: ['予定の名前: 値が重複しています。'] });
    stubFetch(() => json({ code: 'GAIA_NO01' }, 403));
    expect((await put()).status).toBe(502);
  });
});

describe('入力の確かめ', () => {
  const errors = (overrides: object) => {
    const parsed = parseEvent({ ...input, ...overrides });
    return parsed.ok ? [] : parsed.errors;
  };

  it('名前と始まりは要る。ない日付・逆の順は断る', () => {
    expect(errors({ title: ' ' })).toHaveLength(1);
    expect(errors({ start: '2026-02-30T10:00', end: null })).toHaveLength(1);
    expect(errors({ end: '2026-08-01T10:00' })).toEqual(['終わりは、始まりより後にしてください']);
    expect(errors({ owners: [1] })).toHaveLength(1);
    expect(errors({ description: 'あ'.repeat(5001) })).toHaveLength(1);
    expect(parseEvent(null).ok).toBe(false);
  });

  it('終わりの 0:00 は「時刻なし」なので、同じ日でも通す。前の日は断る', () => {
    expect(errors({ end: '2026-08-01T00:00' })).toEqual([]);
    expect(errors({ end: '2026-07-31T00:00' })).toHaveLength(1);
  });

  it('日時と文章の変換、主催のよく使う順', () => {
    expect(toJstLocal('2026-07-31T15:00:00Z')).toBe('2026-08-01T00:00');
    expect(toJstLocal('')).toBe('');
    expect(textToHtml('a & "b"\r\nc')).toBe('a &amp; &quot;b&quot;<br>c');
    const by = (code: string) => toEventView(record({ owner: { value: [{ code, name: code }] } }));
    expect(usedOwners([by('a'), by('b'), by('b')]).map((o) => o.code)).toEqual(['b', 'a']);
  });
});
