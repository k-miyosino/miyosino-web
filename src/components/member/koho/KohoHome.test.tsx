// @vitest-environment jsdom
/**
 * 広報ページのトップ（KohoHome）: 「ログイン中」のカード、メニューのカード（状態の表示）、
 * カードを押すとその画面だけが出て、「メニューに戻る」で戻ること。koho Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KohoLinks, KohoNotice } from '@/types/koho';

const linksMock = vi.fn();
const requestsMock = vi.fn();
const noticesMock = vi.fn();
let kohoMember = true;

vi.mock('@/shared/utils/auth', () => ({ isKohoMember: () => kohoMember }));
vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoForbiddenError extends Error {}
  return {
    KohoForbiddenError,
    fetchKohoLinks: () => linksMock(),
    fetchKohoRequests: () => requestsMock(),
    fetchAnnouncementNotices: () => noticesMock(),
  };
});
// 開いた先の画面は、ここでは中身を確かめない（それぞれのテストがある）
vi.mock('./KohoAnnouncementSection', () => ({
  default: () => <h2>お知らせを出す（画面）</h2>,
}));
vi.mock('./KohoRequestSection', () => ({
  default: () => <h2>言葉で頼む（画面）</h2>,
}));

import KohoHome, { announceStatus } from './KohoHome';

const LINKS: KohoLinks = {
  me: { code: 'u1', name: '広報 花子' },
  kintone: [
    {
      key: 'announcements',
      name: 'お知らせ',
      appId: '53',
      where: '組合員専用ページのお知らせ',
      note: '',
      listUrl: 'https://example.cybozu.com/k/53/',
      addUrl: 'https://example.cybozu.com/k/53/edit',
    },
  ],
  microcms: {
    url: 'https://example.microcms.io/',
    items: [{ name: '団地の紹介', where: 'トップ' }],
  },
} as KohoLinks;

const notice = (status: KohoNotice['status']) =>
  ({ id: 1, status }) as KohoNotice;

beforeEach(() => {
  kohoMember = true;
  linksMock.mockResolvedValue(LINKS);
  requestsMock.mockResolvedValue({ used: 3, limit: 20 });
  noticesMock.mockResolvedValue([]);
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('広報ページのトップ', () => {
  it('「ログイン中」のカードに、名前と役割を項目名つきで出す', async () => {
    render(<KohoHome />);
    const card = await screen.findByRole('region', {
      name: 'ログイン中のアカウント',
    });
    expect(within(card).getByText('ログイン中')).toBeTruthy();
    expect(within(card).getByText('広報 花子 さん')).toBeTruthy();
    expect(within(card).getByText('役割')).toBeTruthy();
    expect(within(card).getByText('広報委員')).toBeTruthy();
  });

  it('メニューのカードに、今月の依頼の数を出す。機能の中身はトップには出さない', async () => {
    render(<KohoHome />);
    expect(await screen.findByText('今月 3 / 20 件')).toBeTruthy();
    expect(screen.queryByText('お知らせを出す（画面）')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('カードを押すとその画面だけが出て、「メニューに戻る」でトップに戻る', async () => {
    render(<KohoHome />);
    fireEvent.click(
      await screen.findByRole('button', { name: /^お知らせを出す/ })
    );
    expect(screen.getByText('お知らせを出す（画面）')).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: 'ログイン中のアカウント' })
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '← メニューに戻る' }));
    fireEvent.click(
      await screen.findByRole('button', { name: /^kintone・microCMS を開く/ })
    );
    expect(screen.getByRole('link', { name: '新しく書く' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'microCMS を開く' })).toBeTruthy();
  });

  it('早見表はなく、kintone・microCMS で直せないものは「頼む」の画面へ案内する', async () => {
    render(<KohoHome />);
    await screen.findByText('今月 3 / 20 件');
    expect(screen.queryByRole('button', { name: /どこで直す/ })).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: /^kintone・microCMS を開く/ })
    );
    const notHere = screen.getByRole('region', { name: 'ここにないもの' });
    expect(within(notHere).getByText(/各ページの文章/)).toBeTruthy();
    fireEvent.click(
      within(notHere).getByRole('button', {
        name: /ページの文章を直してと頼む/,
      })
    );
    expect(screen.getByText('言葉で頼む（画面）')).toBeTruthy();
  });

  it('広報委員でなければ、Worker に問い合わせずに断る', async () => {
    kohoMember = false;
    render(<KohoHome />);
    expect(
      await screen.findByText(/このページは広報委員だけが使えます/)
    ).toBeTruthy();
    expect(linksMock).not.toHaveBeenCalled();
  });

  it('お知らせのカードには、LINE で送れていないものの数だけを出す', () => {
    expect(announceStatus(null, true)).toBeNull();
    expect(
      announceStatus([notice('sent'), notice('skipped')], true)
    ).toBeNull();
    expect(
      announceStatus(
        [notice('failed'), notice('sending'), notice('sent')],
        true
      )
    ).toBe('LINE で送れていないものが 2 件');
  });

  it('LINE を隠しているときは、送れていないものがあってもカードに出さない', () => {
    expect(
      announceStatus([notice('failed'), notice('sending')], false)
    ).toBeNull();
  });
});
