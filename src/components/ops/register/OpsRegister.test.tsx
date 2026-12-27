// @vitest-environment jsdom
/** 回覧板・会議情報の登録: ファイルを送ってから登録する流れ。Worker への通信は差し替える */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchKohoCirculars: vi.fn(),
  addKohoCircular: vi.fn(),
  fetchKohoMinutes: vi.fn(),
  addKohoMeeting: vi.fn(),
  attachKohoMeetingFile: vi.fn(),
  markKohoMeetingNone: vi.fn(),
  uploadKohoFile: vi.fn(),
  fetchKohoLinks: vi.fn(),
}));
vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoNotConfiguredError extends Error {}
  class KohoRequestError extends Error {
    constructor(readonly messages: string[]) {
      super();
    }
  }
  return { ...api, KohoNotConfiguredError, KohoRequestError };
});
vi.mock('@/components/member/office/officeReservations', async (original) => ({
  ...(await original<object>()),
  todayJst: () => '2027-01-15',
}));

import {
  KohoNotConfiguredError,
  KohoRequestError,
} from '@/repositories/koho/kohoRepository';
import OpsCircularsHome from './OpsCircularsHome';
import OpsMinutesHome from './OpsMinutesHome';

const pdf = new File(['%PDF'], '回覧.pdf');
const mp3 = new File(['x'], '会議.mp3');

const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = (label: string, ...files: File[]) =>
  fireEvent.change(screen.getByLabelText(label), { target: { files } });
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const valueOf = (label: RegExp | string) =>
  (screen.getByLabelText(label) as HTMLInputElement).value;

beforeEach(() => {
  api.fetchKohoCirculars.mockResolvedValue({
    circulars: [
      {
        id: '1',
        title: '回覧板2026年12月',
        date: '2026-12-10',
        category: '回覧板',
        distributor: '自治会',
      },
    ],
    categories: ['回覧板', '配布資料'],
  });
  api.fetchKohoMinutes.mockResolvedValue({
    meetings: [
      {
        id: '7',
        title: '2026年12月度　街区班長会議（管理組合）',
        category: '管理組合',
        start: '2026-12-13T11:00',
        venue: '集会所ホール',
        hasAudio: true,
        hasMinutes: false,
        noAudio: false,
        noMinutes: false,
      },
    ],
    events: [
      {
        title: '令和9年1月度　街区班長会議',
        start: '2027-01-10T10:00',
        venue: '',
      },
    ],
    categories: ['自治会', '管理組合'],
    venues: ['集会所ホール', '会議室'],
    canMarkNone: true,
  });
  api.uploadKohoFile.mockImplementation(async (_app: string, file: File) => {
    return `key-${file.name}`;
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('回覧板・配布資料を登録する', () => {
  it('前回にならった題名と配布元で登録する', async () => {
    render(<OpsCircularsHome />);
    await screen.findByRole('form');
    pick('ファイルのファイルを選ぶ', pdf);
    type(/カテゴリ/, '回覧板');
    expect(valueOf(/配布元/)).toBe('自治会');
    press(/回覧板2027年1月/);
    press('この内容で登録する');
    expect(
      await screen.findByText('「回覧板2027年1月」を登録しました')
    ).toBeTruthy();
    expect(api.addKohoCircular).toHaveBeenCalledWith({
      title: '回覧板2027年1月',
      date: '2027-01-15',
      category: '回覧板',
      distributor: '自治会',
      fileKey: 'key-回覧.pdf',
    });
    // 続けて登録できるように、入力は空に戻る
    expect(valueOf(/題名/)).toBe('');
  });

  it('足りなければ送らない。断られて押し直したときは、ファイルを送り直さない', async () => {
    render(<OpsCircularsHome />);
    await screen.findByRole('form');
    press('この内容で登録する');
    expect(screen.getByRole('alert').textContent).toMatch(
      /ファイルを選んでください/
    );
    expect(api.uploadKohoFile).not.toHaveBeenCalled();

    pick('ファイルのファイルを選ぶ', pdf);
    type(/カテゴリ/, '回覧板');
    type(/題名/, 'お祭り');
    api.addKohoCircular.mockRejectedValueOnce(
      new KohoRequestError(['kintone に断られました'])
    );
    press('この内容で登録する');
    expect(await screen.findByText('kintone に断られました')).toBeTruthy();
    expect(valueOf(/題名/)).toBe('お祭り');
    press('この内容で登録する');
    expect(await screen.findByText('「お祭り」を登録しました')).toBeTruthy();
    expect(api.uploadKohoFile).toHaveBeenCalledTimes(1);
  });

  it('選べない種類のファイルは、理由を出して入れない', async () => {
    render(<OpsCircularsHome />);
    await screen.findByRole('form');
    pick('ファイルのファイルを選ぶ', mp3);
    expect(screen.getByRole('alert').textContent).toMatch(/種類/);
    expect(screen.queryByText('会議.mp3')).toBeNull();
  });

  it('トークンがまだなければ、kintone を開くボタンを出す', async () => {
    api.fetchKohoCirculars.mockRejectedValue(new KohoNotConfiguredError());
    api.fetchKohoLinks.mockResolvedValue({
      kintone: [
        {
          key: 'circulars',
          name: '回覧板・配布資料',
          appId: '54',
          where: '',
          note: '',
          listUrl: 'https://example.cybozu.com/k/54/',
          addUrl: '',
        },
      ],
    });
    render(<OpsCircularsHome />);
    expect(await screen.findByText(/準備がまだできていません/)).toBeTruthy();
    expect(
      (
        await screen.findByRole('link', { name: /kintone を開く/ })
      ).getAttribute('href')
    ).toBe('https://example.cybozu.com/k/54/');
  });
});

describe('会議情報を登録する', () => {
  it('予定とカテゴリを選ぶと候補が入り、音声と資料を付けて登録する', async () => {
    render(<OpsMinutesHome />);
    await screen.findByRole('form');
    type(/^予定/, '令和9年1月度　街区班長会議');
    type(/^場所/, '会議室');
    type(/カテゴリ/, '管理組合');
    expect(valueOf(/会議名/)).toBe('2027年1月度　街区班長会議（管理組合）');
    // 自分で選んだ場所は、候補で書き換えない
    expect(valueOf(/^場所/)).toBe('会議室');
    pick('音声のファイルを選ぶ', mp3);
    pick('資料のファイルを選ぶ', pdf);
    fireEvent.click(screen.getByLabelText('この会議に議事録はない'));
    type('「回覧.pdf」の資料名', '次第');
    press('この内容で登録する');
    expect(
      await screen.findByText(
        /^「2027年1月度\s街区班長会議（管理組合）」を登録/
      )
    ).toBeTruthy();
    expect(api.addKohoMeeting).toHaveBeenCalledWith({
      title: '2027年1月度　街区班長会議（管理組合）',
      category: '管理組合',
      event: '令和9年1月度　街区班長会議',
      start: '2027-01-10T11:00',
      publishDate: '2027-01-10',
      venue: '会議室',
      audio: ['key-会議.mp3'],
      minutes: [],
      materials: [{ title: '次第', fileKey: 'key-回覧.pdf' }],
      none: ['minutes'],
    });
  });

  it('議事録がない会議は、「なし」にして候補から外せる', async () => {
    render(<OpsMinutesHome />);
    fireEvent.click(
      await screen.findByRole('button', { name: /議事録を足す/ })
    );
    press('「議事録なし」にする');
    expect(await screen.findByText(/議事録なしにしました/)).toBeTruthy();
    expect(api.markKohoMeetingNone).toHaveBeenCalledWith('7', 'minutes');
  });

  it('登録してある会議に、議事録をあとから足す', async () => {
    render(<OpsMinutesHome />);
    fireEvent.click(
      await screen.findByRole('button', { name: /議事録を足す/ })
    );
    fireEvent.change(screen.getAllByLabelText('議事録のファイルを選ぶ')[0], {
      target: { files: [pdf] },
    });
    press('この会議に足す');
    expect(await screen.findByText(/に議事録を足しました/)).toBeTruthy();
    expect(api.attachKohoMeetingFile).toHaveBeenCalledWith(
      '7',
      'minutes',
      'key-回覧.pdf'
    );
  });
});
