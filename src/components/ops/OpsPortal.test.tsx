// @vitest-environment jsdom
/**
 * 運用ダッシュボードと外枠: 使える操作だけが出ること、使えない役割では「お知らせを出す」のページを開けないこと。
 * koho Worker への通信とログインは差し替える
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flags = { clerk: false, koho: false, admin: false };
const linksMock = vi.fn();
let pathname = '/ops/';

vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/components/member/MemberAuthWrapper', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/shared/utils/auth', () => ({
  AUTH_CHANGE_EVENT: 'test-auth-change',
  getToken: () => 'token',
  getRefreshToken: () => null,
  getTokenUserName: () => '練習 太郎',
  isOfficeClerk: () => flags.clerk,
  isKohoMember: () => flags.koho,
  isOpsAdmin: () => flags.admin,
}));
vi.mock('@/repositories/koho/kohoRepository', () => ({
  fetchKohoLinks: () => linksMock(),
}));

import OpsPortalHome from './OpsPortalHome';
import OpsShell from './OpsShell';

const app = (key: string, name: string) => ({
  key,
  name,
  appId: '1',
  where: '',
  note: '',
  listUrl: `https://example.cybozu.com/k/${key}/`,
  addUrl: `https://example.cybozu.com/k/${key}/edit`,
});

beforeEach(() => {
  Object.assign(flags, { clerk: false, koho: false, admin: false });
  pathname = '/ops/';
  linksMock.mockResolvedValue({
    kintone: [
      app('announcements', 'お知らせ'),
      app('minutes', '会議情報'),
      app('circulars', '回覧板・配布資料'),
      app('applications', '届出・申請書'),
      app('history', '団地の歴史'),
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('運用ダッシュボード', () => {
  it('事務員に、お知らせを出すと、会議情報・配布資料などの kintone のボタンを出す', async () => {
    flags.clerk = true;
    render(<OpsPortalHome />);
    expect(
      screen
        .getByRole('link', { name: /^お知らせを出す/ })
        .getAttribute('href')
        ?.replace(/\/$/, '')
    ).toBe('/ops/notice');
    expect(
      await screen.findByRole('heading', { name: '会議情報' })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: '回覧板・配布資料' })
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: '届出・申請書' })).toBeTruthy();
    // お知らせは専用の画面から出す。使えない操作は、Worker が返しても出さない
    expect(screen.queryByRole('heading', { name: 'お知らせ' })).toBeNull();
    expect(screen.queryByRole('heading', { name: '団地の歴史' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^広報委員/ })).toBeNull();
  });

  it('システム管理だけなら操作は出さず、Worker にも問い合わせない', () => {
    flags.admin = true;
    render(<OpsPortalHome />);
    expect(screen.queryByRole('link', { name: /^お知らせを出す/ })).toBeNull();
    expect(screen.getByRole('link', { name: /^IT委員/ })).toBeTruthy();
    expect(linksMock).not.toHaveBeenCalled();
  });

  it('リンクを読めなくても、お知らせを出すは使える', async () => {
    flags.koho = true;
    linksMock.mockRejectedValue(new Error('403'));
    render(<OpsPortalHome />);
    expect(await screen.findByText(/読み込めませんでした/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /^お知らせを出す/ })).toBeTruthy();
  });
});

describe('お知らせを出すページの外枠', () => {
  it('事務員には中身とメニューを出し、システム管理だけの人には断る', () => {
    pathname = '/ops/notice/';
    flags.clerk = true;
    render(<OpsShell>中身</OpsShell>);
    expect(screen.getByText('中身')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'お知らせを出す' })
        .getAttribute('aria-current')
    ).toBe('page');
    cleanup();

    Object.assign(flags, { clerk: false, admin: true });
    render(<OpsShell>中身</OpsShell>);
    expect(screen.queryByText('中身')).toBeNull();
    expect(screen.getByText(/今のアカウントの役割では使えません/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'お知らせを出す' })).toBeNull();
  });
});
