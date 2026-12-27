// @vitest-environment jsdom
/**
 * 予定のカレンダー: 日を押して登録・直す・消す流れ。Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KohoEvent } from '@/types/koho';

const fetchMock = vi.fn();
const saveMock = vi.fn();
const deleteMock = vi.fn();
const linksMock = vi.fn();
vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoNotConfiguredError extends Error {}
  class KohoRequestError extends Error {
    constructor(readonly messages: string[]) {
      super();
    }
  }
  return {
    KohoNotConfiguredError,
    KohoRequestError,
    fetchKohoEvents: () => fetchMock(),
    saveKohoEvent: (...args: unknown[]) => saveMock(...args),
    deleteKohoEvent: (...args: unknown[]) => deleteMock(...args),
    fetchKohoLinks: () => linksMock(),
  };
});
vi.mock('@/components/member/office/officeReservations', async (original) => ({
  ...(await original<object>()),
  todayJst: () => '2027-01-05',
}));

import {
  KohoNotConfiguredError,
  KohoRequestError,
} from '@/repositories/koho/kohoRepository';
import OpsEventsHome from './OpsEventsHome';

const event = (overrides: Partial<KohoEvent> = {}): KohoEvent => ({
  id: '1',
  revision: '4',
  title: '理事会2027年1月',
  start: '2027-01-10T10:00',
  end: '2027-01-10T12:00',
  venue: '集会所ホール',
  category: '会議',
  owners: [{ code: 'board', name: '理事会' }],
  description: '<b>資料</b>あり',
  ...overrides,
});
const lastYear = event({
  id: '2',
  title: 'どんど焼き2026',
  start: '2026-01-11T09:00',
  end: '2026-01-11T11:00',
  venue: '広場',
});

beforeEach(() => {
  fetchMock.mockResolvedValue({
    listUrl: 'https://example.cybozu.com/k/49/',
    events: [event(), lastYear],
    venues: ['集会所ホール', '広場'],
    categories: ['会議', '行事'],
    owners: [{ code: 'board', name: '理事会' }],
    required: ['venue'],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
async function openDay(name: RegExp) {
  render(<OpsEventsHome />);
  fireEvent.click(await screen.findByRole('button', { name }));
}

describe('予定のカレンダー', () => {
  it('日を押して登録する。去年の同じ時期の予定から写せる', async () => {
    await openDay(/^1月17日/);
    press(/この日に予定を登録する/);
    press(/どんど焼き2026/);
    expect(
      (screen.getByLabelText(/予定の名前/) as HTMLInputElement).value
    ).toBe('どんど焼き2027');
    saveMock.mockResolvedValue(
      event({
        id: '9',
        title: 'どんど焼き2027',
        start: '2027-01-17T09:00',
        end: '2027-01-17T11:00',
      })
    );
    press('この内容で登録する');
    expect(await screen.findByText(/登録しました/)).toBeTruthy();
    expect(saveMock.mock.calls[0]).toEqual([
      expect.objectContaining({
        title: 'どんど焼き2027',
        start: '2027-01-17T09:00',
        end: '2027-01-17T11:00',
        venue: '広場',
        owners: ['board'],
      }),
      null,
    ]);
    expect(
      screen.getByRole('button', { name: '1月17日 どんど焼き2027' })
    ).toBeTruthy();
  });

  it('足りないものがあれば、送らずに知らせる', async () => {
    await openDay(/^1月17日/);
    press(/この日に予定を登録する/);
    press('この内容で登録する');
    const alert = within(screen.getByRole('alert'));
    expect(alert.getByText('予定の名前を書いてください')).toBeTruthy();
    expect(alert.getByText('場所を選んでください')).toBeTruthy();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('直すとき、説明に触らなければ送らない。断られたら理由を出し、入力は残す', async () => {
    await openDay(/^1月10日/);
    press('理事会2027年1月を直す');
    expect(screen.getByText(/書式があります/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('始まりの時刻'), {
      target: { value: '13:00' },
    });
    saveMock.mockRejectedValue(
      new KohoRequestError(['ほかの人が先にこの予定を直しました'])
    );
    press('この内容で直す');
    expect(await screen.findByText(/ほかの人が先に/)).toBeTruthy();
    const [input, current] = saveMock.mock.calls[0];
    expect(input).toMatchObject({
      start: '2027-01-10T13:00',
      end: '2027-01-10T15:00',
    });
    expect(input).not.toHaveProperty('description');
    expect(current).toMatchObject({ id: '1', revision: '4' });
    // ほかの人の変更を取り込む
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(
      (screen.getByLabelText('始まりの時刻') as HTMLInputElement).value
    ).toBe('13:00');
  });

  it('消すのは、確かめてから', async () => {
    await openDay(/^1月10日/);
    press('理事会2027年1月を消す');
    expect(deleteMock).not.toHaveBeenCalled();
    deleteMock.mockResolvedValue(undefined);
    press('消す');
    expect(await screen.findByText(/を消しました/)).toBeTruthy();
    expect(deleteMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: '1', revision: '4' })
    );
    expect(
      screen.getByRole('button', { name: '1月10日 予定なし' })
    ).toBeTruthy();
  });

  it('年・月・週・日を切り替える。選んだ日を持ったまま動く', async () => {
    await openDay(/^1月10日/);
    press('週');
    expect(
      screen.getByRole('region', { name: '1月10日（日）からの週' })
    ).toBeTruthy();
    press('次の週');
    expect(
      screen.getByRole('heading', { name: '1月17日（日）の予定' })
    ).toBeTruthy();
    press('日');
    press('前の日');
    // 空いている時間から登録すると、その日と時刻が入る
    press('1月16日（土） 14時から登録する');
    expect(
      (screen.getByLabelText('始まりの時刻') as HTMLInputElement).value
    ).toBe('14:00');
    expect(
      (screen.getByLabelText('始まりの日') as HTMLInputElement).value
    ).toBe('2027-01-16');
    press('やめる');
    press('年');
    press('前の年');
    press('1月 予定 1 件');
    expect(
      screen.getByRole('button', { name: '1月11日 どんど焼き2026' })
    ).toBeTruthy();
    // 見ている月に選んだ日がなければ、その月の 1 日から開く
    press('日');
    expect(
      screen.getByRole('heading', { name: '1月1日（木）の予定' })
    ).toBeTruthy();
  });

  it('設定がまだなら、kintone で登録できるようにする', async () => {
    fetchMock.mockRejectedValue(new KohoNotConfiguredError());
    linksMock.mockResolvedValue({
      kintone: [
        {
          key: 'events',
          name: 'イベント',
          appId: '49',
          where: '',
          note: '',
          listUrl: 'https://example.cybozu.com/k/49/',
          addUrl: 'https://example.cybozu.com/k/49/edit',
        },
      ],
    });
    render(<OpsEventsHome />);
    expect(await screen.findByText(/準備がまだできていません/)).toBeTruthy();
    expect(
      (
        await screen.findByRole('link', { name: /kintone を開く/ })
      ).getAttribute('href')
    ).toBe('https://example.cybozu.com/k/49/');
  });
});
