// @vitest-environment jsdom
/**
 * ホームページの編集（KohoHome）: 公開ページの中身だけを出し、頼む画面と行き来できること。
 * koho Worker への通信は差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KohoLinks } from '@/types/koho';

const linksMock = vi.fn();
const requestsMock = vi.fn();
let kohoMember = true;

vi.mock('@/shared/utils/auth', () => ({ isKohoMember: () => kohoMember }));
vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoForbiddenError extends Error {}
  return {
    KohoForbiddenError,
    fetchKohoLinks: () => linksMock(),
    fetchKohoRequests: () => requestsMock(),
  };
});
// 開いた先の画面は、ここでは中身を確かめない（それぞれのテストがある）
vi.mock('./KohoRequestSection', () => ({
  default: () => <h2>言葉で頼む（画面）</h2>,
}));

import KohoHome from './KohoHome';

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

beforeEach(() => {
  kohoMember = true;
  linksMock.mockResolvedValue(LINKS);
  requestsMock.mockResolvedValue({ used: 3, limit: 20 });
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ホームページの編集', () => {
  it('microCMS・kintone（団地の歴史）・ページの文章を頼む、をまとめて出す。今月の件数も出す', async () => {
    render(<KohoHome />);
    expect(
      await screen.findByRole('link', { name: 'microCMS を開く' })
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: '団地の歴史' })).toBeTruthy();
    const pageText = screen.getByRole('region', { name: 'ページの文章' });
    expect(await within(pageText).findByText('今月 3 / 20 件')).toBeTruthy();
  });

  it('組合員への発信（お知らせなど）は、別のメニューなので出さない', async () => {
    render(<KohoHome />);
    await screen.findByRole('link', { name: 'microCMS を開く' });
    for (const name of ['お知らせ', 'イベント', 'グリーンウェルネス']) {
      expect(screen.queryByRole('heading', { name })).toBeNull();
    }
  });

  it('「頼む」を押すとその画面だけが出て、戻れる', async () => {
    render(<KohoHome />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: /ページの文章を直してと頼む/,
      })
    );
    expect(screen.getByText('言葉で頼む（画面）')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'microCMS を開く' })).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: /ホームページの編集に戻る/ })
    );
    expect(screen.getByRole('link', { name: 'microCMS を開く' })).toBeTruthy();
  });

  it('広報委員でなければ、Worker に問い合わせずに断る', async () => {
    kohoMember = false;
    render(<KohoHome />);
    expect(
      await screen.findByText(/このページは広報委員だけが使えます/)
    ).toBeTruthy();
    expect(linksMock).not.toHaveBeenCalled();
  });
});
