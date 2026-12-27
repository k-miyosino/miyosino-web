// @vitest-environment jsdom
/**
 * アクセス解析（GoogleAnalytics・pageGroup）: ページの区分と、サイトの中を移ったときに送る page_view
 */

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next/script', () => ({
  default: ({ id, children }: { id?: string; children?: string }) => (
    <pre data-testid={id}>{children}</pre>
  ),
}));

import { pageGroup } from './pageGroup';

const gtag = vi.fn();

async function loadComponent() {
  vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-TEST');
  vi.resetModules();
  return (await import('./GoogleAnalytics')).GoogleAnalytics;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('gtag', gtag);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('pageGroup', () => {
  it.each([
    ['/', '公開ページ'],
    ['/access/', '公開ページ'],
    ['/members-guide/', '公開ページ'],
    ['/member/', '組合員専用ページ'],
    ['/member/announcements/', '組合員専用ページ'],
    ['/auth/callback/', '組合員専用ページ'],
    ['/ops', '組合運用ページ'],
    ['/ops/office/', '組合運用ページ'],
  ])('%s は %s', (path, group) => {
    expect(pageGroup(path)).toBe(group);
  });
});

describe('GoogleAnalytics', () => {
  it('最初のページは config で区分を付け、page_view は重ねて送らない', async () => {
    pathname = '/member/';
    const GoogleAnalytics = await loadComponent();
    const { getByTestId } = render(<GoogleAnalytics />);
    vi.runAllTimers();
    expect(getByTestId('ga-config').textContent).toContain(
      "content_group: '組合員専用ページ'"
    );
    expect(gtag).not.toHaveBeenCalled();
  });

  it('ページを移ったら、今の URL（? より後ろを除く）と、変わったあとのタイトルと区分を 1 回送る', async () => {
    pathname = '/';
    const GoogleAnalytics = await loadComponent();
    const { rerender } = render(<GoogleAnalytics />);

    pathname = '/member/';
    window.history.pushState({}, '', '/member/?token=secret');
    rerender(<GoogleAnalytics />);
    document.title = '組合員専用ページ';
    vi.runAllTimers();

    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith('event', 'page_view', {
      page_location: `${window.location.origin}/member/`,
      page_title: '組合員専用ページ',
      content_group: '組合員専用ページ',
    });
  });
});
