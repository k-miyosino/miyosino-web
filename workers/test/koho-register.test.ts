/**
 * 回覧板・配布資料と会議情報の登録の API（_koho-circulars.ts・_koho-minutes.ts）: 使える役割、kintone に送る中身、断り方
 */

import { describe, expect, it } from 'vitest';
import koho from '../api/koho';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const env = {
  JWT_SECRET: TEST_SECRET,
  KINTONE_DOMAIN: 'example.cybozu.com',
  KINTONE_EVENTS_WRITE_TOKEN: 'events-token',
  KINTONE_CIRCULARS_WRITE_TOKEN: 'circulars-token',
  KINTONE_MINUTES_WRITE_TOKEN: 'minutes-token',
};

async function send(
  method: string,
  path: string,
  body?: BodyInit | object,
  { flags = { clerk: true }, bindings = env, headers = {} }: { flags?: object; bindings?: object; headers?: object } = {}
) {
  const raw = body instanceof FormData || body === undefined;
  const request = new Request(`https://koho.example.workers.dev${path}`, {
    method,
    headers: { Authorization: `Bearer ${await makeToken(flags)}`, ...headers },
    body: raw ? body : JSON.stringify(body),
  });
  return koho.fetch(request, bindings as typeof env);
}
const sentBody = (call: { init?: RequestInit }) => JSON.parse(String(call.init?.body));
const sentToken = (call: { init?: RequestInit }) => (call.init?.headers as Record<string, string>)['X-Cybozu-API-Token'];
const found = (records: object[]) => (url: URL) =>
  url.pathname.endsWith('/records.json') ? json({ records }) : undefined;
const added = (url: URL, init?: RequestInit) =>
  init?.method === 'POST' && url.pathname.endsWith('/record.json') ? json({ id: '99' }) : undefined;
const noFiles = {
  options: { 音声なし: { label: '音声なし', index: '0' }, 議事録なし: { label: '議事録なし', index: '1' } },
};
const fileForm = () => {
  const form = new FormData();
  form.append('file', new File(['pdf'], '資料.pdf'));
  return form;
};

const circular = {
  title: ' 給水設備の"点検" ',
  date: '2027-01-15',
  category: '委員会資料',
  distributor: '設備委員会',
  fileKey: 'key-1',
};
const meeting = {
  title: '2027年1月度　街区班長会議（自治会）',
  category: '街区班長会議　自治会',
  event: '令和9年1月度　街区班長会議',
  start: '2027-01-10T10:00',
  publishDate: '2027-01-10',
  venue: '集会所ホール',
  audio: ['a1'],
  minutes: [],
  materials: [{ title: '予算案', fileKey: 'm1' }],
};

describe('使える人と設定', () => {
  it('事務員と広報委員だけが使える。トークンがなければ準備中', async () => {
    const calls = stubFetch();
    for (const path of ['/koho/circulars', '/koho/minutes']) {
      expect((await send('GET', path, undefined, { flags: { admin: true } })).status).toBe(403);
      expect((await send('POST', `${path}/files`, fileForm(), { flags: { admin: true } })).status).toBe(403);
      const bindings = { JWT_SECRET: TEST_SECRET, KINTONE_DOMAIN: 'example.cybozu.com' };
      expect((await send('GET', path, undefined, { flags: { koho: true }, bindings })).status).toBe(503);
      expect((await send('DELETE', path)).status).toBe(405);
      expect((await send('GET', `${path}/abc`)).status).toBe(404);
    }
    expect(calls).toHaveLength(0);
  });
});

describe('ファイル', () => {
  it('中身を読まずに、そのまま kintone に渡す', async () => {
    const calls = stubFetch(() => json({ fileKey: 'k' }));
    const response = await send('POST', '/koho/circulars/files', fileForm());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ fileKey: 'k' });
    expect(calls[0].url.pathname).toBe('/k/v1/file.json');
    expect(calls[0].init?.body).toBeInstanceOf(ReadableStream);
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers['Content-Type']).toMatch(/^multipart\/form-data; boundary=/);
    expect(headers['X-Cybozu-API-Token']).toBe('circulars-token');
  });

  it('大きすぎるもの・ファイルでないものは、kintone に送らない', async () => {
    const calls = stubFetch();
    const large = { headers: { 'Content-Length': '100000001' } };
    expect((await send('POST', '/koho/minutes/files', fileForm(), large)).status).toBe(413);
    expect((await send('POST', '/koho/minutes/files', {})).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('回覧板・配布資料', () => {
  it('同じ題名がないことを確かめてから登録する', async () => {
    const calls = stubFetch(found([]), added);
    const response = await send('POST', '/koho/circulars', circular);
    expect(response.status).toBe(201);
    expect(calls[0].url.searchParams.get('query')).toBe(String.raw`title = "給水設備の\"点検\"" limit 1`);
    expect(sentBody(calls[1])).toEqual({
      app: '54',
      record: {
        title: { value: '給水設備の"点検"' },
        distributionDate: { value: '2027-01-15' },
        category: { value: '委員会資料' },
        distributor: { value: '設備委員会' },
        file: { value: [{ fileKey: 'key-1' }] },
      },
    });
  });

  it('同じ題名があれば 409、入力が足りなければ 400（どちらも書かない）', async () => {
    const calls = stubFetch(found([{ $id: { value: '1' } }]));
    expect((await send('POST', '/koho/circulars', circular)).status).toBe(409);
    const invalid = await send('POST', '/koho/circulars', { ...circular, date: '2027-02-30', fileKey: '' });
    expect(invalid.status).toBe(400);
    expect(((await invalid.json()) as { messages: string[] }).messages).toEqual([
      '配布日を選んでください',
      'ファイルを選んでください',
    ]);
    expect(calls).toHaveLength(1);
  });

  it('kintone が項目を断ったら、画面の名前で返す', async () => {
    stubFetch(found([]), (_, init) =>
      init?.method === 'POST'
        ? json({ code: 'CB_VA01', errors: { 'record.category.value': { messages: ['選択肢にありません'] } } }, 400)
        : undefined
    );
    const response = await send('POST', '/koho/circulars', circular);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { messages: string[] }).messages).toEqual(['カテゴリ: 選択肢にありません']);
  });
});

describe('会議情報', () => {
  it('予定とつなぎ、選んだファイルだけを付けて登録する（2 つのアプリのトークンを使う）', async () => {
    const calls = stubFetch(found([]), added);
    expect((await send('POST', '/koho/minutes', meeting)).status).toBe(201);
    expect(sentToken(calls[1])).toBe('minutes-token,events-token');
    expect(sentBody(calls[1])).toEqual({
      app: '48',
      record: {
        title: { value: meeting.title },
        category: { value: meeting.category },
        relatedSchedule: { value: meeting.event },
        StartDateTime: { value: '2027-01-10T10:00:00+09:00' },
        公開日: { value: '2027-01-10' },
        venue: { value: '集会所ホール' },
        audio: { value: [{ fileKey: 'a1' }] },
        materials: {
          value: [{ value: { relatedMaterialTitle: { value: '予算案' }, file: { value: [{ fileKey: 'm1' }] } } }],
        },
      },
    });
  });

  it('ないと分かっている議事録には、印を付けて登録する。ファイルと両方は断る', async () => {
    const calls = stubFetch(found([]), added);
    expect((await send('POST', '/koho/minutes', { ...meeting, none: ['minutes'] })).status).toBe(201);
    expect(sentBody(calls[1]).record.noFiles).toEqual({ value: ['議事録なし'] });
    expect((await send('POST', '/koho/minutes', { ...meeting, none: ['audio'] })).status).toBe(400);
    expect(calls).toHaveLength(2);
  });

  it('登録してある会議に「なし」の印を付ける。もう片方の印は残し、ファイルがあれば断る', async () => {
    const read = (minutes: object[]) => (_: URL, init?: RequestInit) =>
      init?.method
        ? undefined
        : json({ record: { $revision: { value: '4' }, minutes: { value: minutes }, noFiles: { value: ['音声なし'] } } });
    const calls = stubFetch(read([]), () => json({ revision: '5' }));
    expect((await send('POST', '/koho/minutes/5/none', { kind: 'minutes' })).status).toBe(200);
    expect(sentBody(calls[1])).toEqual({
      app: '48',
      id: '5',
      revision: '4',
      record: { noFiles: { value: ['音声なし', '議事録なし'] } },
    });
    const again = stubFetch(read([{ fileKey: 'old' }]));
    expect((await send('POST', '/koho/minutes/5/none', { kind: 'minutes' })).status).toBe(409);
    expect((await send('POST', '/koho/minutes/5/none', { kind: 'x' })).status).toBe(400);
    expect(again).toHaveLength(1);
  });

  it('一覧は、音声・議事録があるかと、つなぐ予定・選択肢を返す', async () => {
    stubFetch(
      (url) => {
        if (!url.pathname.endsWith('/records.json')) return undefined;
        return url.searchParams.get('app') === '48'
          ? json({
              records: [
                {
                  $id: { value: '5' },
                  title: { value: '理事会' },
                  category: { value: '理事会' },
                  StartDateTime: { value: '2027-01-09T10:00:00Z' },
                  venue: { value: '集会所' },
                  audio: { value: [{ fileKey: 'x' }] },
                  minutes: { value: [] },
                  noFiles: { value: ['議事録なし'] },
                },
              ],
            })
          : json({ records: [{ title: { value: '理事会の予定' }, startDateTime: { value: '2027-01-09T10:00:00Z' }, venue: { value: '' } }] });
      },
      () => json({ properties: { category: { options: { 理事会: { label: '理事会', index: '0' } } }, venue: {}, noFiles } })
    );
    expect(await (await send('GET', '/koho/minutes')).json()).toEqual({
      meetings: [
        { id: '5', title: '理事会', category: '理事会', start: '2027-01-09T19:00', venue: '集会所', hasAudio: true, hasMinutes: false, noAudio: false, noMinutes: true },
      ],
      events: [{ title: '理事会の予定', start: '2027-01-09T19:00', venue: '' }],
      categories: ['理事会'],
      venues: [],
      canMarkNone: true,
    });
  });

  it('議事録は、まだない会議にだけ足す（上書きしない）', async () => {
    const read = (minutes: object[]) => (_: URL, init?: RequestInit) =>
      init?.method ? undefined : json({ record: { $revision: { value: '4' }, minutes: { value: minutes } } });
    const calls = stubFetch(read([]), () => json({ revision: '5' }));
    const body = { kind: 'minutes', fileKey: 'p1' };
    expect((await send('POST', '/koho/minutes/5/files', body)).status).toBe(200);
    expect(calls[1].init?.method).toBe('PUT');
    expect(sentBody(calls[1])).toEqual({
      app: '48',
      id: '5',
      revision: '4',
      record: { minutes: { value: [{ fileKey: 'p1' }] } },
    });
    const again = stubFetch(read([{ fileKey: 'old' }]));
    expect((await send('POST', '/koho/minutes/5/files', body)).status).toBe(409);
    expect(again).toHaveLength(1);
    expect((await send('POST', '/koho/minutes/5/files', { kind: 'materials', fileKey: 'p1' })).status).toBe(400);
  });
});
