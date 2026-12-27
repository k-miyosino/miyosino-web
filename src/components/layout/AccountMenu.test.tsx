// @vitest-environment jsdom
/** 公開ページの右上の人の印: ログインしているときだけ出すこと、欄の開け閉め、ログアウト */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = { valid: true, refresh: null as string | null };
const logoutMock = vi.fn();

vi.mock('next/navigation', () => ({ usePathname: () => '/access/' }));
vi.mock('@/shared/utils/auth', () => ({
  AUTH_CHANGE_EVENT: 'test-auth-change',
  hasValidToken: () => auth.valid,
  getRefreshToken: () => auth.refresh,
  getTokenUserName: () => (auth.valid ? '[組合員] (99-999)見本 花子' : null),
  logout: () => logoutMock(),
}));

import AccountMenu from './AccountMenu';

const icon = () =>
  screen.queryByRole('button', { name: 'アカウントとログアウト' });

beforeEach(() => {
  Object.assign(auth, { valid: true, refresh: null });
  logoutMock.mockReset();
});
afterEach(cleanup);

describe('AccountMenu', () => {
  it('ログインしていなければ、何も出さない', () => {
    auth.valid = false;
    render(<AccountMenu />);
    expect(icon()).toBeNull();
  });

  it('押すと、名前・組合員専用ページ・ログアウトを出し、外を押すか Escape で閉じる', () => {
    render(<AccountMenu />);
    fireEvent.click(icon()!);
    expect(screen.getByText('見本 花子')).toBeTruthy();
    const link = screen.getByRole('link', { name: '組合員専用ページ' });
    expect(link.getAttribute('href')).toBe('/member');
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText('ログアウト')).toBeNull();
    fireEvent.click(icon()!);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('ログアウト')).toBeNull();
  });

  it('期限が切れていても、更新用のトークンが残っていればログアウトできる', () => {
    Object.assign(auth, { valid: false, refresh: 'r' });
    render(<AccountMenu />);
    fireEvent.click(icon()!);
    expect(screen.getByText('ログイン中')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ログアウト' })).toBeTruthy();
  });

  it('ログアウトを押すと、終わるまで「ログアウトしています」を出す', () => {
    logoutMock.mockReturnValue(new Promise(() => {}));
    render(<AccountMenu />);
    fireEvent.click(icon()!);
    fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(logoutMock).toHaveBeenCalledOnce();
    act(() => {
      auth.valid = false;
      window.dispatchEvent(new Event('test-auth-change'));
    });
    expect(screen.getByText('ログアウトしています...')).toBeTruthy();
  });

  it('別のタブでログアウトしたら、印を消す', () => {
    render(<AccountMenu />);
    expect(icon()).toBeTruthy();
    act(() => {
      auth.valid = false;
      window.dispatchEvent(new Event('storage'));
    });
    expect(icon()).toBeNull();
  });
});
