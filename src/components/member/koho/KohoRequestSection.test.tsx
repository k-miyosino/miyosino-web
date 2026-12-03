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

import KohoRequestSection, {
  statusLabel,
  validateRequest,
} from './KohoRequestSection';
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
