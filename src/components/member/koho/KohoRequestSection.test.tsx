// @vitest-environment jsdom
/**
 * 広報ページの「ページの文章を言葉で頼む」（KohoRequestSection）: 入力の確かめ・確認・送信・状態の表示。
 * koho Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KohoRequest, KohoRequests } from '@/types/koho';

const fetchMock = vi.fn();
const createMock = vi.fn();

vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoNotConfiguredError extends Error {}
  class KohoRequestError extends Error {
    constructor(readonly messages: string[]) {
      super(messages.join(' / '));
    }
  }
  return {
    KohoNotConfiguredError,
    KohoRequestError,
    fetchKohoRequests: () => fetchMock(),
    createKohoRequest: (input: unknown) => createMock(input),
  };
});

import KohoRequestSection, { validateRequest } from './KohoRequestSection';
import { bodyPreview, isDone, statusLabel } from './KohoRequestList';
import {
  KohoNotConfiguredError,
  KohoRequestError,
} from '@/repositories/koho/kohoRepository';

function data(overrides: Partial<KohoRequests> = {}): KohoRequests {
  return {
    month: '2026-11',
    used: 3,
    limit: 20,
    pages: [
      { key: 'home', name: 'トップ' },
      { key: 'access', name: 'アクセス' },
    ],
    requests: [
      {
        id: 2,
        page: 'アクセス',
        body: 'バス停の名前を直してください',
        requestedBy: '広報 花子',
        createdAt: '2026-11-28 01:00:00',
        status: 'pr_open',
        prUrl: 'https://github.com/k-miyosino/miyosino-web/pull/9',
        stalled: false,
      },
    ],
    ...overrides,
  };
}

const request = (overrides: Partial<KohoRequest> = {}): KohoRequest => ({
  id: 1,
  page: 'トップ',
  body: 'b',
  requestedBy: 'n',
  createdAt: '2026-11-28 01:00:00',
  status: 'received',
  prUrl: null,
  stalled: false,
  ...overrides,
});

beforeEach(() => {
  fetchMock.mockResolvedValue(data());
  createMock.mockResolvedValue({ id: 4 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('validateRequest・statusLabel', () => {
  it('ページを選び、10〜1000 文字で書く', () => {
    expect(validateRequest('', 'あ'.repeat(10))).toEqual([
      '直すページを選んでください',
    ]);
    expect(validateRequest('home', '短い')[0]).toContain('10 文字以上');
    expect(validateRequest('home', 'あ'.repeat(1001))[0]).toContain(
      '1000 文字まで'
    );
    expect(validateRequest('home', 'あ'.repeat(10))).toEqual([]);
  });

  it('状態を広報委員に分かることばにする（時間がたっても PR がなければ管理者に）', () => {
    expect(statusLabel(request()).text).toContain('Claude が直しています');
    expect(statusLabel(request({ stalled: true })).text).toContain(
      'システム管理者に確かめて'
    );
    expect(statusLabel(request({ status: 'pr_open' })).text).toContain(
      'PR ができました'
    );
    expect(statusLabel(request({ status: 'merged' })).text).toContain(
      'マージ済み'
    );
  });
});

describe('ページの文章を言葉で頼む', () => {
  it('今月の件数と依頼の一覧を出し、確認してから送る', async () => {
    render(<KohoRequestSection />);
    expect(
      await screen.findByText('今月の依頼: 3 / 20 件（あと 17 件）')
    ).toBeTruthy();
    expect(screen.getByText(/PR ができました/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'PR を見る' })).toBeTruthy();

    // 入力が足りなければ確認に進まない
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    expect(screen.getByRole('alert').textContent).toContain(
      '直すページを選んでください'
    );

    fireEvent.change(screen.getByLabelText('直すページ'), {
      target: { value: 'access' },
    });
    fireEvent.change(screen.getByLabelText('どこを、どう直すか'), {
      target: { value: '  バス停の名前を「三芳野団地」に直してください  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    expect(screen.getByText('ページ: アクセス')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '頼む' }));
    expect(await screen.findByText(/依頼番号 4 で受け付けました/)).toBeTruthy();
    expect(createMock).toHaveBeenCalledWith({
      page: 'access',
      body: 'バス停の名前を「三芳野団地」に直してください',
    });
    // 送ったあとは一覧を読み直す
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('Worker が断ったら理由を出す（月の上限など）', async () => {
    createMock.mockRejectedValueOnce(
      new KohoRequestError(['今月の依頼は 20 件までです'])
    );
    render(<KohoRequestSection />);
    await screen.findByText(/今月の依頼/);
    fireEvent.change(screen.getByLabelText('直すページ'), {
      target: { value: 'home' },
    });
    fireEvent.change(screen.getByLabelText('どこを、どう直すか'), {
      target: { value: 'トップの見出しを直してください' },
    });
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    fireEvent.click(screen.getByRole('button', { name: '頼む' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('20 件まで')
    );
  });

  it('今月の上限に達していたら、ボタンを押せない', async () => {
    fetchMock.mockResolvedValue(data({ used: 20 }));
    render(<KohoRequestSection />);
    const button = await screen.findByRole('button', {
      name: '今月はここまで',
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('しくみがまだ準備できていなければ、準備中と出す', async () => {
    fetchMock.mockRejectedValue(new KohoNotConfiguredError());
    render(<KohoRequestSection />);
    expect(await screen.findByText(/まだ準備中です/)).toBeTruthy();
  });
});

describe('これまでの依頼の一覧', () => {
  it('長い本文は折りたたむ（2 行・80 文字まで）', () => {
    expect(bodyPreview('短い依頼')).toBeNull();
    expect(bodyPreview('1行目\n2行目')).toBeNull();
    expect(bodyPreview('1行目\n2行目\n3行目')).toBe('1行目\n2行目…');
    expect(bodyPreview('あ'.repeat(81))).toBe(`${'あ'.repeat(80)}…`);
  });

  it('マージ済み・取りやめ・送れなかった依頼は「済んだ依頼」', () => {
    expect(isDone(request({ status: 'merged' }))).toBe(true);
    expect(isDone(request({ status: 'closed' }))).toBe(true);
    expect(isDone(request({ status: 'failed' }))).toBe(true);
    expect(isDone(request({ status: 'pr_open' }))).toBe(false);
    expect(isDone(request())).toBe(false);
  });

  it('「続きを見る」で全文を開き、「たたむ」で戻す', async () => {
    const long = `${'い'.repeat(100)}おわり`;
    fetchMock.mockResolvedValue(data({ requests: [request({ body: long })] }));
    render(<KohoRequestSection />);
    const more = await screen.findByRole('button', { name: '続きを見る' });
    expect(screen.queryByText(long)).toBeNull();
    fireEvent.click(more);
    expect(screen.getByText(long)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'たたむ' }));
    expect(screen.queryByText(long)).toBeNull();
  });

  it('動いている依頼を上に出し、済んだ依頼はたたんで 10 件ずつ出す', async () => {
    const done = Array.from({ length: 12 }, (_, i) =>
      request({ id: 100 - i, status: 'merged', body: `済んだ依頼 ${i + 1}` })
    );
    fetchMock.mockResolvedValue(
      data({
        requests: [request({ id: 200, body: '動いている依頼' }), ...done],
      })
    );
    render(<KohoRequestSection />);
    expect(await screen.findByText('動いている依頼')).toBeTruthy();
    expect(screen.getByText('済んだ依頼（12 件）')).toBeTruthy();
    expect(screen.getByText('済んだ依頼 10')).toBeTruthy();
    expect(screen.queryByText('済んだ依頼 11')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'もっと見る（あと 2 件）' })
    );
    expect(screen.getByText('済んだ依頼 12')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /もっと見る/ })).toBeNull();
  });

  it('済んだ依頼しかなければ、動いている依頼はないと出す', async () => {
    fetchMock.mockResolvedValue(
      data({ requests: [request({ status: 'closed' })] })
    );
    render(<KohoRequestSection />);
    expect(
      await screen.findByText('いま動いている依頼はありません。')
    ).toBeTruthy();
  });
});
