// @vitest-environment jsdom
/**
 * 広報ページのトップ（KohoHome）: メニューのカード（状態の表示）、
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

const kintoneApp = (key: string, name: string, appId: string) => ({
  key,
  name,
  appId,
  where: `${name}のページ`,
  note: '',
  listUrl: `https://example.cybozu.com/k/${appId}/`,
  addUrl: `https://example.cybozu.com/k/${appId}/edit`,
});

const LINKS: KohoLinks = {
  me: { code: 'u1', name: '広報 花子' },
  kintone: [
    kintoneApp('announcements', 'お知らせ', '53'),
    kintoneApp('events', 'イベント', '49'),
    kintoneApp('greenwellness', 'グリーンウェルネス', '51'),
    kintoneApp('history', '団地の歴史', '60'),
  ],
  microcms: {
    url: 'https://example.microcms.io/',
    items: [{ name: 'トップの写真', where: 'ホームのいちばん上の写真' }],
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
  it('「ログイン中」のカードは出さない（組合運用ページの上のバーに名前を出すため）', async () => {
    render(<KohoHome />);
    await screen.findByText('今月 3 / 20 件');
    expect(
      screen.queryByRole('region', { name: 'ログイン中のアカウント' })
    ).toBeNull();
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

    // 出したお知らせを直す・消すときは、kintone の一覧だけを開ける（新しく書くのはこの画面から）
    expect(
      screen
        .getByRole('link', { name: 'kintone のお知らせの一覧を開く' })
        .getAttribute('href')
    ).toBe('https://example.cybozu.com/k/53/');
    expect(screen.queryByRole('link', { name: '新しく書く' })).toBeNull();
  });

  it('よく使うもの（イベントなど）は、トップから kintone を直接開ける。お知らせは kintone のボタンを出さない', async () => {
    render(<KohoHome />);
    const frequent = (
      await screen.findByRole('heading', {
        name: '組合員に知らせる（よく使う）',
      })
    ).closest('section') as HTMLElement;
    expect(
      within(frequent).getByRole('heading', { name: 'イベント' })
    ).toBeTruthy();
    expect(
      within(frequent)
        .getByRole('link', { name: '新しく書く' })
        .getAttribute('href')
    ).toBe('https://example.cybozu.com/k/49/edit');
    // お知らせ・あまり変えない資料・ホームページの中身は、トップに kintone のボタンを出さない
    expect(
      within(frequent).getAllByRole('link', { name: '新しく書く' })
    ).toHaveLength(1);
    expect(
      screen.queryByRole('heading', { name: 'グリーンウェルネス' })
    ).toBeNull();
  });

  it('ホームページの中身の画面に、microCMS・kintone（団地の歴史）・言葉で頼むをまとめる', async () => {
    render(<KohoHome />);
    fireEvent.click(
      await screen.findByRole('button', { name: /^ホームページの中身を直す/ })
    );
    expect(screen.getByRole('link', { name: 'microCMS を開く' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '団地の歴史' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'イベント' })).toBeNull();
    const pageText = screen.getByRole('region', { name: 'ページの文章' });
    expect(within(pageText).getByText(/各ページの文章/)).toBeTruthy();
    fireEvent.click(
      within(pageText).getByRole('button', {
        name: /ページの文章を直してと頼む/,
      })
    );
    expect(screen.getByText('言葉で頼む（画面）')).toBeTruthy();
  });

  it('あまり変えない資料は、別の画面にまとめる', async () => {
    render(<KohoHome />);
    fireEvent.click(
      await screen.findByRole('button', { name: /^組合員専用ページの資料/ })
    );
    expect(
      screen.getByRole('heading', { name: 'グリーンウェルネス' })
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '団地の歴史' })).toBeNull();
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
