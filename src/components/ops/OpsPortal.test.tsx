// @vitest-environment jsdom
/**
 * 組合運用ページのダッシュボード・外枠・組合員への発信: 使える仕事だけがメニューに出ること、
 * ダッシュボードに役割に合う状況だけが出ること。Worker への通信とログインは差し替える
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flags = { clerk: false, koho: false, admin: false };
const linksMock = vi.fn();
const importLogMock = vi.fn();
const overviewMock = vi.fn();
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
vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoNotConfiguredError extends Error {}
  return {
    KohoNotConfiguredError,
    fetchKohoLinks: () => linksMock(),
    fetchImportLog: () => importLogMock(),
  };
});
vi.mock('@/repositories/ops/opsRepository', () => ({
  fetchOpsOverview: () => overviewMock(),
}));
vi.mock('@/components/member/ops/OpsLookerStudioFrame', () => ({
  default: ({ src }: { src: string }) => <p>レポート {src}</p>,
}));
vi.mock('@/repositories/kintone/announcementRepository', () => ({
  fetchAnnouncements: async () => [
    {
      id: '1',
      title: '断水のお知らせ',
      importance: 1,
      date: new Date('2026-12-01'),
    },
  ],
}));
vi.mock('@/repositories/kintone/circularRepository', () => ({
  fetchCirculars: async () => [],
}));
vi.mock('@/repositories/kintone/minuteRepository', () => ({
  fetchMeetings: () => Promise.reject(new Error('500')),
}));

import { KohoNotConfiguredError } from '@/repositories/koho/kohoRepository';
import OpsPortalHome from './OpsPortalHome';
import OpsPublishHome from './OpsPublishHome';
import OpsShell from './OpsShell';

const run = (overrides = {}) => ({
  id: '1',
  runAt: new Date().toISOString(),
  result: '成功',
  registered: 2,
  rejected: 0,
  failed: 0,
  errors: '',
  ...overrides,
});
const listUrl = 'https://example.cybozu.com/k/152/';

beforeEach(() => {
  Object.assign(flags, { clerk: false, koho: false, admin: false });
  pathname = '/ops/';
  importLogMock.mockResolvedValue({ listUrl, runs: [run()] });
  overviewMock.mockResolvedValue({ lookerStudioEmbedUrl: 'https://report' });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ダッシュボード', () => {
  it('発信の状況を種類ごとに出す。1 つ読めなくても、ほかは出す', async () => {
    flags.koho = true;
    render(<OpsPortalHome />);
    expect(await screen.findByText('断水のお知らせ')).toBeTruthy();
    expect(await screen.findByText('まだありません')).toBeTruthy();
    expect(await screen.findByText('読み込めませんでした')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: '登録する' })).toHaveLength(3);
  });

  it('広報委員には自動登録の結果とアクセス解析を出さず、問い合わせもしない', () => {
    flags.koho = true;
    render(<OpsPortalHome />);
    expect(screen.queryByText('自動登録の結果')).toBeNull();
    expect(screen.queryByText('アクセス解析')).toBeNull();
    expect(importLogMock).not.toHaveBeenCalled();
    expect(overviewMock).not.toHaveBeenCalled();
  });

  it('自動登録のエラーは「確かめてほしいこと」で知らせ、結果のページへつなぐ', async () => {
    flags.clerk = true;
    importLogMock.mockResolvedValue({
      listUrl,
      runs: [run({ result: 'エラーあり', rejected: 1, errors: '名前が違う' })],
    });
    render(<OpsPortalHome />);
    const link = await screen.findByRole('link', {
      name: /自動登録で 1 件登録できませんでした/,
    });
    expect(link.textContent).toContain('名前が違う');
    expect(link.getAttribute('href')).toMatch(/^\/ops\/publish\/?$/);
    expect(screen.queryByText('自動登録の結果')).toBeNull();
    expect(screen.queryByText('アクセス解析')).toBeNull();
  });

  it('システム管理には、アクセス解析を出す', async () => {
    flags.admin = true;
    render(<OpsPortalHome />);
    expect(await screen.findByText('レポート https://report')).toBeTruthy();
    // 登録はできないので、入口は出さない
    expect(screen.queryByRole('link', { name: '登録する' })).toBeNull();
  });
});

describe('外枠', () => {
  const nav = (name = '組合運用ページのメニュー') =>
    within(screen.getByRole('navigation', { name }));
  const menu = (name?: string) =>
    nav(name)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
      .filter(Boolean);

  it('左のメニューは仕事で分け、使えるものだけを出す', () => {
    flags.clerk = true;
    pathname = '/ops/publish/';
    render(<OpsShell>中身</OpsShell>);
    expect(menu()).toEqual([
      'ダッシュボード',
      '組合員への発信',
      '台帳の管理',
      '引落の状況',
    ]);
    expect(
      nav()
        .getByRole('link', { name: '組合員への発信' })
        .getAttribute('aria-current')
    ).toBe('page');
    expect(screen.getByText('中身')).toBeTruthy();
  });

  it('スマホの下のメニューは短い名前で同じものを出し、読み上げには元の名前を使う', () => {
    flags.clerk = true;
    pathname = '/ops/office/';
    render(<OpsShell>中身</OpsShell>);
    const bottom = '組合運用ページの下のメニュー';
    expect(menu(bottom)).toEqual(['ホーム', '発信', '台帳', '引落']);
    expect(
      nav(bottom)
        .getByRole('link', { name: '台帳の管理' })
        .getAttribute('aria-current')
    ).toBe('page');
  });

  it('スマホのアカウントの欄を開くと、名前・役割・ログアウトが出る', () => {
    flags.clerk = true;
    render(<OpsShell>中身</OpsShell>);
    expect(
      screen.queryByRole('region', { name: 'ログイン中のアカウント' })
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'アカウントとログアウト' })
    );
    const card = within(
      screen.getByRole('region', { name: 'ログイン中のアカウント' })
    );
    expect(card.getByText('練習 太郎 さん')).toBeTruthy();
    expect(card.getByText('事務員')).toBeTruthy();
  });

  it('使えないページを直接開いたら、中身を出さずに断る', () => {
    flags.admin = true;
    pathname = '/ops/office/';
    render(<OpsShell>中身</OpsShell>);
    expect(menu()).toEqual(['ダッシュボード', 'システム管理']);
    expect(screen.queryByText('中身')).toBeNull();
    expect(screen.getByText(/今のアカウントの役割では使えません/)).toBeTruthy();
  });
});

describe('組合員への発信', () => {
  const app = (key: string, name: string) => ({
    key,
    name,
    appId: '1',
    where: '',
    note: '',
    listUrl: `https://example.cybozu.com/k/${key}/`,
    addUrl: `https://example.cybozu.com/k/${key}/edit`,
  });

  it('お知らせを出す画面への入口と、kintone のカードを出す。公開ページのものは出さない', async () => {
    linksMock.mockResolvedValue({
      kintone: [
        app('announcements', 'お知らせ'),
        app('events', 'イベント'),
        app('minutes', '会議情報'),
        app('applications', '届出・申請書'),
        app('history', '団地の歴史'),
      ],
    });
    render(<OpsPublishHome />);
    expect(
      await screen.findByRole('heading', { name: '会議情報' })
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: '届出・申請書' })).toBeTruthy();
    // 押す前に kintone が開くと分かるよう、kintone へのボタンは「kintone を開く」1つだけ
    expect(
      screen
        .getAllByRole('link', { name: /kintone を開く/ })
        .map((link) => link.getAttribute('href'))
    ).toEqual([
      'https://example.cybozu.com/k/minutes/',
      'https://example.cybozu.com/k/applications/',
    ]);
    // 画面から登録できるものだけ、その画面へのボタンも出す
    expect(
      screen
        .getAllByRole('link', { name: /新しく登録する/ })
        .map((link) => link.getAttribute('href')?.replace(/\/$/, ''))
    ).toEqual(['/ops/minutes']);
    expect(
      screen.getByRole('link', { name: /お知らせを出す/ }).getAttribute('href')
    ).toMatch(/^\/ops\/notice\/?$/);
    // お知らせは kintone で直接書かないので、kintone のカードは出さない
    expect(screen.queryByRole('heading', { name: 'お知らせ' })).toBeNull();
    // 予定も専用の画面で登録する
    expect(screen.queryByRole('heading', { name: 'イベント' })).toBeNull();
    expect(
      screen
        .getByRole('link', { name: /予定のカレンダー/ })
        .getAttribute('href')
    ).toMatch(/^\/ops\/events\/?$/);
    expect(screen.queryByRole('heading', { name: '団地の歴史' })).toBeNull();
  });

  it('kintone のリンクが読めなくても、お知らせへの入口は出す', async () => {
    linksMock.mockRejectedValue(new Error('500'));
    render(<OpsPublishHome />);
    expect(await screen.findByText(/読み込みに失敗しました/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /お知らせを出す/ })).toBeTruthy();
  });

  describe('自動登録の結果', () => {
    beforeEach(() => {
      linksMock.mockResolvedValue({
        kintone: [
          app('minutes', '会議情報'),
          app('applications', '届出・申請書'),
        ],
      });
    });

    it('資料の中に出す（予定とは分ける）', async () => {
      flags.clerk = true;
      importLogMock.mockResolvedValue({
        listUrl,
        runs: [
          run({ result: 'エラーあり', rejected: 1, errors: '名前が違う' }),
        ],
      });
      render(<OpsPublishHome />);
      expect(await screen.findByText('名前が違う')).toBeTruthy();
      expect(screen.queryByText(/新しい記録がありません/)).toBeNull();
      expect(
        screen
          .getAllByRole('heading', { level: 2 })
          .map((heading) => heading.textContent)
      ).toEqual(['予定', '資料', 'あまり変えないもの']);
      const docs = screen
        .getByRole('heading', { name: '資料' })
        .closest('section') as HTMLElement;
      expect(within(docs).getByText('自動登録の結果')).toBeTruthy();
    });

    it('記録が途切れていれば知らせる。トークンがなければ準備中と出す', async () => {
      flags.clerk = true;
      importLogMock.mockResolvedValue({
        listUrl,
        runs: [run({ runAt: '2026-01-01T00:00:00Z' })],
      });
      render(<OpsPublishHome />);
      expect(await screen.findByText(/新しい記録がありません/)).toBeTruthy();
      cleanup();
      importLogMock.mockRejectedValue(new KohoNotConfiguredError());
      render(<OpsPublishHome />);
      expect(await screen.findByText(/準備がまだできていません/)).toBeTruthy();
    });

    it('広報委員には出さず、問い合わせもしない', async () => {
      flags.koho = true;
      render(<OpsPublishHome />);
      await screen.findByRole('heading', { name: '会議情報' });
      expect(screen.queryByText('自動登録の結果')).toBeNull();
      expect(importLogMock).not.toHaveBeenCalled();
    });
  });
});
