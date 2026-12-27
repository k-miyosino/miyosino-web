// @vitest-environment jsdom
/**
 * 組合員専用ページの外枠: 今いるページに印が付くこと、組合運用ページへのボタンは役割のある人だけに出ること、
 * スマホの「メニュー」、ログアウトしたら中身を消すこと、期限が切れていたら更新してからページを出すこと
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = {
  clerk: false,
  token: 'token' as string | null,
  valid: true,
};
const refreshMock = vi.fn();
const loginMock = vi.fn();
let pathname = '/member/events/';

vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('./MemberAuthWrapper', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('./ChatWidgetGate', () => ({ default: () => null }));
vi.mock('@/shared/utils/auth', () => ({
  AUTH_CHANGE_EVENT: 'test-auth-change',
  getToken: () => auth.token,
  getRefreshToken: () => null,
  getTokenUserName: () => '[組合員] (99-999)見本 花子',
  hasValidToken: () => auth.valid,
  silentRefresh: () => refreshMock(),
  redirectToLogin: () => loginMock(),
  logout: vi.fn(),
  isOfficeClerk: () => auth.clerk,
  isKohoMember: () => false,
  isOpsAdmin: () => false,
}));

import MemberShell from './MemberShell';

const renderShell = () =>
  render(
    <MemberShell>
      <p>ページの中身</p>
    </MemberShell>
  );
const topMenu = () =>
  screen.getByRole('navigation', { name: '組合員専用ページのメニュー' });
const bottomMenu = () =>
  screen.getByRole('navigation', { name: '組合員専用ページの下のメニュー' });

beforeEach(() => {
  Object.assign(auth, { clerk: false, token: 'token', valid: true });
  pathname = '/member/events/';
  refreshMock.mockReset();
  loginMock.mockReset();
});
afterEach(cleanup);

describe('MemberShell', () => {
  it('URL の末尾に / があっても、今いるページに印が付く', () => {
    renderShell();
    for (const menu of [topMenu(), bottomMenu()]) {
      const current = within(menu)
        .getAllByRole('link')
        .filter((a) => a.getAttribute('aria-current') === 'page');
      expect(current).toHaveLength(1);
      expect(current[0].getAttribute('href')).toBe('/member/events');
    }
  });

  it('組合運用ページへのボタンは、役割のある人だけに出す', () => {
    const { unmount } = renderShell();
    expect(screen.queryByText('組合運用ページ')).toBeNull();
    unmount();
    auth.clerk = true;
    renderShell();
    const link = screen.getByRole('link', { name: /組合運用ページ/ });
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('下のメニューの「メニュー」で、残りのページを開け閉めする', () => {
    renderShell();
    const button = within(bottomMenu()).getByRole('button', {
      name: 'メニュー',
    });
    expect(within(bottomMenu()).queryByText('会議情報')).toBeNull();
    fireEvent.click(button);
    expect(within(bottomMenu()).getByText('会議情報')).toBeTruthy();
    fireEvent.click(button);
    expect(within(bottomMenu()).queryByText('会議情報')).toBeNull();
  });

  it('別のウィンドウでログアウトしたら、中身を消して案内を出す', () => {
    renderShell();
    expect(screen.getByText('ページの中身')).toBeTruthy();
    auth.token = null;
    act(() => {
      window.dispatchEvent(new Event('storage'));
    });
    expect(screen.queryByText('ページの中身')).toBeNull();
    expect(screen.getByText('ログアウトしました')).toBeTruthy();
  });

  it('期限が切れていたら、更新してからページを出す', async () => {
    auth.valid = false;
    refreshMock.mockResolvedValue(true);
    renderShell();
    expect(screen.queryByText('ページの中身')).toBeNull();
    await screen.findByText('ページの中身');
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('更新できなければ、ログインの画面へ移す', async () => {
    auth.valid = false;
    refreshMock.mockResolvedValue(false);
    renderShell();
    await waitFor(() => expect(loginMock).toHaveBeenCalledOnce());
    expect(screen.queryByText('ページの中身')).toBeNull();
  });
});
