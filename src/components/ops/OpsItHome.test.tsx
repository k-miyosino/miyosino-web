// @vitest-environment jsdom
/**
 * IT委員のページ（OpsItHome）: 仕事ごとのタブの切り替えと、URL の # の扱い。
 * ホームページの運用の中身（OpsDashboard）は差し替える
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/member/ops/OpsDashboard', () => ({
  default: () => <p>運用ダッシュボード（中身）</p>,
}));

import OpsItHome, { sectionFromHash } from './OpsItHome';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/ops/it/');
});

describe('sectionFromHash', () => {
  it('#kintone・#dues はその節、運用の中のタブや空は「ホームページの運用」', () => {
    expect(sectionFromHash('#kintone')).toBe('kintone');
    expect(sectionFromHash('#dues')).toBe('dues');
    expect(sectionFromHash('#tasks')).toBe('site');
    expect(sectionFromHash('')).toBe('site');
  });
});

describe('OpsItHome', () => {
  it('最初はホームページの運用を出し、タブで kintone の管理・組合費収納管理アプリに切り替える', () => {
    render(<OpsItHome />);
    expect(screen.getByText('運用ダッシュボード（中身）')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'kintone の管理' }));
    expect(
      screen
        .getByRole('tab', { name: 'kintone の管理' })
        .getAttribute('aria-selected')
    ).toBe('true');
    expect(
      screen.getByText(/新しい組合員の kintone のユーザーを登録する/)
    ).toBeTruthy();
    expect(window.location.hash).toBe('#kintone');
    // 運用の中身は消さずに隠す（戻ったときに読み直さない）
    expect(
      screen.getByText('運用ダッシュボード（中身）').closest('[hidden]')
    ).not.toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: '組合費収納管理アプリ' }));
    expect(screen.getByText(/証明書の更新/)).toBeTruthy();
    expect(window.location.hash).toBe('#dues');

    fireEvent.click(screen.getByRole('tab', { name: 'ホームページの運用' }));
    expect(screen.getByText('運用ダッシュボード（中身）')).toBeTruthy();
    expect(window.location.hash).toBe('');
  });

  it('URL の # が #dues なら、組合費収納管理アプリを開く', () => {
    window.history.replaceState(null, '', '/ops/it/#dues');
    render(<OpsItHome />);
    expect(
      screen
        .getByRole('tab', { name: '組合費収納管理アプリ' })
        .getAttribute('aria-selected')
    ).toBe('true');
  });
});
