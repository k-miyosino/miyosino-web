// @vitest-environment jsdom
/**
 * 各種申請のページ（ApplicationsContent）: このページから提出できると受け取られないように、
 * 押せない「申請する」「届出する」ボタンを出さず、紙で事務所に出すことを書いておく
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/utils/kintone', () => ({
  fetchApplications: async () => [{ id: '1', title: 'ペット飼育届出' }],
}));
vi.mock('@/shared/utils/auth', () => ({ redirectToLogin: vi.fn() }));
vi.mock('./MyParkingReservations', () => ({ default: () => null }));

import ApplicationsContent from './ApplicationsContent';

afterEach(cleanup);

describe('届出・申請書の提出', () => {
  it('「申請する」「届出する」のボタンを出さない', async () => {
    render(<ApplicationsContent />);
    // 様式はダウンロードの一覧にだけ出す（「準備中」の一覧は置かない）
    expect(await screen.findAllByText('ペット飼育届出')).toHaveLength(1);
    expect(screen.queryByText(/準備中/)).toBeNull();
    expect(
      screen.queryByRole('button', { name: /申請する|届出する/ })
    ).toBeNull();
    expect(screen.queryByText(/^(申請する|届出する)$/)).toBeNull();
  });

  it('このページからは提出できず、事務所の窓口に出すことを書く', async () => {
    render(<ApplicationsContent />);
    expect(
      await screen.findByText('このページからは提出できません')
    ).toBeTruthy();
    expect(
      screen.getByText(/管理組合事務所の窓口までお持ちください/)
    ).toBeTruthy();
  });
});
