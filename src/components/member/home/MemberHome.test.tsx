// @vitest-environment jsdom
/** 組合員専用ページのホーム: 1 つ読めなくてもほかは出ること、読み直し、ログイン切れ、予約の欄 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const announcements = vi.fn();
const circulars = vi.fn();
const meetings = vi.fn();
const events = vi.fn();
const reservations = vi.fn();
const loginMock = vi.fn();

vi.mock('@/repositories/kintone/announcementRepository', () => ({
  fetchAnnouncements: () => announcements(),
}));
vi.mock('@/repositories/kintone/circularRepository', () => ({
  fetchCirculars: () => circulars(),
}));
vi.mock('@/repositories/kintone/minuteRepository', () => ({
  fetchMeetings: () => meetings(),
}));
vi.mock('@/repositories/kintone/eventRepository', () => ({
  fetchEvents: () => events(),
}));
vi.mock('@/repositories/office/officeRepository', () => ({
  fetchMyParkingReservations: () => reservations(),
}));
vi.mock('@/shared/utils/auth', () => ({
  redirectToLogin: () => loginMock(),
}));

import MemberHome from './MemberHome';

const today = new Date();
const card = (name: string) => screen.findByRole('region', { name });

beforeEach(() => {
  vi.resetAllMocks();
  announcements.mockResolvedValue([
    {
      id: '1',
      title: '断水のお知らせ',
      description: '<p>見本の本文</p>',
      importance: 1,
      date: today,
      publish: '公開',
    },
  ]);
  circulars.mockResolvedValue([]);
  meetings.mockResolvedValue([]);
  events.mockResolvedValue({ upcomingEvents: [], pastEvents: [] });
  reservations.mockResolvedValue(null);
});
afterEach(cleanup);

describe('MemberHome', () => {
  it('重要なお知らせを上に出し、押すと中身を開く', async () => {
    render(<MemberHome />);
    const list = await screen.findByRole('list', { name: '重要なお知らせ' });
    fireEvent.click(within(list).getByRole('button'));
    expect(await screen.findByText('見本の本文')).toBeTruthy();
  });

  it('1 つ読めなくても、ほかのカードは出す。予約がなければ欄ごと出さない', async () => {
    circulars.mockRejectedValue(new Error('500'));
    render(<MemberHome />);
    await within(await card('回覧板・配布資料')).findByText(
      /読み込めませんでした/
    );
    await within(await card('お知らせ')).findByText('断水のお知らせ');
    await within(await card('会議情報')).findByText(
      '会議情報はまだありません。'
    );
    expect(screen.queryByRole('region', { name: '駐車場の予約' })).toBeNull();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('トークンを更新したあとは、もう一度読む', async () => {
    meetings
      .mockRejectedValueOnce(new Error('AUTH_REFRESH_NEEDED'))
      .mockResolvedValueOnce([
        {
          id: '1',
          title: '第8回 理事会',
          StartDateTime: '2026-01-10T10:00:00Z',
          category: '理事会',
        },
      ]);
    render(<MemberHome />);
    await within(await card('会議情報')).findByText('第8回 理事会');
    expect(meetings).toHaveBeenCalledTimes(2);
  });

  it('ログインが切れていたら、ログインの画面へ移す', async () => {
    events.mockRejectedValue(new Error('認証に失敗しました'));
    render(<MemberHome />);
    await waitFor(() => expect(loginMock).toHaveBeenCalled());
  });
});
