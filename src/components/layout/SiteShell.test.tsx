// @vitest-environment jsdom
/** 公開ページの下のメニュー: 並べるページ、今いるページの印、「メニュー」の開け閉め */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

import SiteShell from './SiteShell';

const shell = () => (
  <SiteShell>
    <p>ページの中身</p>
  </SiteShell>
);
const bottomMenu = () =>
  within(screen.getByRole('navigation', { name: '下のメニュー' }));
const hrefs = (links: HTMLElement[]) =>
  links.map((a) => a.getAttribute('href'));

beforeEach(() => {
  pathname = '/';
});
afterEach(cleanup);

describe('SiteShell', () => {
  it('下のメニューに、よく使うページと組合員専用を並べる', () => {
    render(shell());
    expect(hrefs(bottomMenu().getAllByRole('link'))).toEqual([
      '/',
      '/features',
      '/access',
      '/member',
    ]);
  });

  it('URL の末尾に / があっても、今いるページだけに印が付く', () => {
    pathname = '/access/';
    render(shell());
    const current = bottomMenu()
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page');
    expect(hrefs(current)).toEqual(['/access']);
  });

  it('「メニュー」で残りのページを開け閉めし、ページを移ったら閉じる', () => {
    const { rerender } = render(shell());
    const button = bottomMenu().getByRole('button', { name: 'メニュー' });
    expect(bottomMenu().queryByText('お問い合わせ')).toBeNull();
    fireEvent.click(button);
    for (const name of [
      'コミュニティ',
      '共有施設・サービス',
      '周辺施設',
      'お問い合わせ',
    ]) {
      expect(bottomMenu().getByRole('link', { name })).toBeTruthy();
    }
    pathname = '/community/';
    rerender(shell());
    expect(bottomMenu().queryByText('お問い合わせ')).toBeNull();
  });
});
