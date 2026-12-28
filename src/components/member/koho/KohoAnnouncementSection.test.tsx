// @vitest-environment jsdom
/**
 * 広報ページの「お知らせを出す」（KohoAnnouncementSection・KohoNoticeList。LINE.md）:
 * 「LINE でも知らせる」の初めの状態、確認画面、送信、LINE だけ送る、LINE を隠したとき。
 * LINE の機能を使うかは、一覧と一緒に届く lineEnabled（kintone のサイト設定）で決まる。
 * koho Worker への通信は差し替える（LINE には届かない）
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KohoAnnouncementPreview, KohoNotice } from '@/types/koho';

const listMock = vi.fn();
const previewMock = vi.fn();
const createMock = vi.fn();
const sendLineMock = vi.fn();
const testSendMock = vi.fn();

vi.mock('@/repositories/koho/kohoRepository', () => {
  class KohoNotConfiguredError extends Error {}
  class KohoRequestError extends Error {
    constructor(readonly messages: string[]) {
      super(messages.join(' / '));
    }
  }
  return {
    KohoNotConfiguredError,
    KohoRequestError,
    fetchAnnouncementNotices: () => listMock(),
    previewAnnouncement: (input: unknown) => previewMock(input),
    createAnnouncement: (input: unknown, files: unknown, images: unknown) =>
      createMock(input, files, images),
    sendNoticeLine: (id: number) => sendLineMock(id),
    testSendLine: (input: unknown, images: unknown) =>
      testSendMock(input, images),
  };
});

// 画像を縮める処理（canvas）は jsdom では動かないので差し替える。LINE に載せられるかの判定は本物を使う
const resizeMock = vi.fn();
vi.mock('./lineImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lineImage')>();
  return { ...actual, resizeForLine: (file: File) => resizeMock(file) };
});

import KohoAnnouncementSection, {
  defaultNotifyLine,
  formatSize,
  lineProblem,
  validateAnnouncement,
} from './KohoAnnouncementSection';
import { noticeStatusLabel, sendButtonLabel } from './KohoNoticeList';
import {
  KohoNotConfiguredError,
  KohoRequestError,
} from '@/repositories/koho/kohoRepository';

const LINE_TEXT =
  '【お知らせ】断水のお知らせ\n※必ずお読みください\n\nくわしくは組合員専用ページで（ログインが必要です）\nhttps://example.com/member/announcements/?openExternalBrowser=1';

function preview(
  overrides: Partial<KohoAnnouncementPreview> = {}
): KohoAnnouncementPreview {
  return {
    lineText: LINE_TEXT,
    line: { configured: true, recipients: 30, remaining: 190, blocked: false },
    ...overrides,
  };
}

const notice = (overrides: Partial<KohoNotice> = {}): KohoNotice => ({
  id: 1,
  recordId: '101',
  title: '夏祭り',
  importance: '任意',
  status: 'skipped',
  recipients: null,
  error: null,
  postedBy: '広報 花子',
  createdAt: '2026-12-13 01:00:00',
  sentAt: null,
  sentBy: null,
  ...overrides,
});

beforeEach(() => {
  resizeMock.mockImplementation(async (file: File) => ({
    name: file.name,
    original: new Blob(['original']),
    preview: new Blob(['preview']),
  }));
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  listMock.mockResolvedValue({ notices: [], lineEnabled: true });
  previewMock.mockResolvedValue(preview());
  createMock.mockResolvedValue({
    recordId: '101',
    notice: notice({ status: 'sent', recipients: 30 }),
  });
  sendLineMock.mockResolvedValue(notice({ status: 'sent' }));
  testSendMock.mockResolvedValue({ sentTo: 1 });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const checkbox = () =>
  screen.getByRole('checkbox', {
    name: 'LINE でも知らせる',
  }) as HTMLInputElement;

async function fillForm(importance = '必須') {
  render(<KohoAnnouncementSection />);
  await screen.findByLabelText('タイトル');
  fireEvent.change(screen.getByLabelText('タイトル'), {
    target: { value: '断水のお知らせ' },
  });
  fireEvent.change(screen.getByLabelText('本文'), {
    target: { value: '12 月 20 日に断水します' },
  });
  fireEvent.change(screen.getByLabelText('重要度'), {
    target: { value: importance },
  });
}

describe('確かめの関数', () => {
  it('「LINE でも知らせる」の初めの状態は、必須・推奨なら付き、任意なら外れる', () => {
    expect(defaultNotifyLine('必須')).toBe(true);
    expect(defaultNotifyLine('推奨')).toBe(true);
    expect(defaultNotifyLine('任意')).toBe(false);
    expect(defaultNotifyLine('')).toBe(false);
  });

  it('タイトル・本文・重要度がなければ、エラーを出す。添付は 5 つまで', () => {
    expect(
      validateAnnouncement(
        { title: '', body: '', importance: '', notifyLine: false },
        []
      )
    ).toEqual([
      'タイトルを書いてください',
      '本文を書いてください',
      '重要度を選んでください',
    ]);
    const files = Array.from({ length: 6 }, (_, i) => ({
      name: `f${i}`,
      size: 1,
    }));
    expect(
      validateAnnouncement(
        { title: 't', body: 'b', importance: '任意', notifyLine: false },
        files
      )
    ).toEqual(['添付は 5 つまでです']);
  });

  it('LINE が準備中・通数が足りないときは、送れない理由を出す', () => {
    expect(lineProblem(preview())).toBeNull();
    expect(lineProblem(preview({ line: null }))).toContain('確かめられません');
    expect(
      lineProblem(
        preview({
          line: {
            configured: false,
            recipients: null,
            remaining: null,
            blocked: true,
          },
        })
      )
    ).toContain('準備中');
    expect(
      lineProblem(
        preview({
          line: {
            configured: true,
            recipients: 30,
            remaining: 5,
            blocked: true,
          },
        })
      )
    ).toContain('通数');
  });

  it('一覧の状態と、LINE で送るボタンの文字', () => {
    expect(noticeStatusLabel(notice({ status: 'sent', recipients: 30 }))).toBe(
      'LINE で送った（約 30 人）'
    );
    expect(
      noticeStatusLabel(
        notice({ status: 'sent', recipients: 30, imageCount: 2 })
      )
    ).toBe('LINE で送った（約 30 人・画像 2 枚）');
    expect(sendButtonLabel(notice({ status: 'skipped' }))).toBe(
      'LINE で知らせる'
    );
    expect(sendButtonLabel(notice({ status: 'failed' }))).toBe(
      'LINE で送り直す'
    );
    expect(sendButtonLabel(notice({ status: 'sent' }))).toBeNull();
  });
});

describe('「LINE でも知らせる」のチェック', () => {
  it('重要度で初めの状態が変わる', async () => {
    await fillForm('必須');
    expect(checkbox().checked).toBe(true);
    fireEvent.change(screen.getByLabelText('重要度'), {
      target: { value: '任意' },
    });
    expect(checkbox().checked).toBe(false);
    fireEvent.change(screen.getByLabelText('重要度'), {
      target: { value: '推奨' },
    });
    expect(checkbox().checked).toBe(true);
  });

  it('自分で付け外ししたあとは、重要度を変えてもチェックは変わらない', async () => {
    await fillForm('必須');
    fireEvent.click(checkbox());
    expect(checkbox().checked).toBe(false);
    fireEvent.change(screen.getByLabelText('重要度'), {
      target: { value: '推奨' },
    });
    expect(checkbox().checked).toBe(false);
  });
});

describe('添付', () => {
  const pick = (...names: string[]) =>
    fireEvent.change(screen.getByLabelText(/^添付/), {
      target: {
        files: names.map((n) => new File(['x'.repeat(2048)], n)),
      },
    });

  it('選んだファイルを一覧に出し、足したり外したりできる。5 つでボタンが消える', async () => {
    await fillForm('任意');
    expect(
      screen.getByRole('button', { name: '＋ ファイルを選ぶ' })
    ).toBeTruthy();
    pick('a.pdf', 'b.jpg');
    expect(screen.getByText(/a\.pdf/)).toBeTruthy();
    expect(screen.getByText(/b\.jpg/)).toBeTruthy();
    pick('c.pdf');
    expect(screen.getAllByRole('button', { name: '外す' })).toHaveLength(3);
    fireEvent.click(screen.getAllByRole('button', { name: '外す' })[0]);
    expect(screen.queryByText(/a\.pdf/)).toBeNull();
    pick('d.pdf', 'e.pdf', 'f.pdf');
    expect(screen.getAllByRole('button', { name: '外す' })).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /ファイルを/ })).toBeNull();
  });

  it('大きさは KB・MB で出す', () => {
    expect(formatSize(2048)).toBe('2 KB');
    expect(formatSize(100)).toBe('1 KB');
    expect(formatSize(3.5 * 1024 * 1024)).toBe('3.5 MB');
  });
});

describe('LINE に載せる画像', () => {
  const pick = (...names: string[]) =>
    fireEvent.change(screen.getByLabelText(/^添付/), {
      target: { files: names.map((n) => new File(['x'], n)) },
    });
  const imageBox = (name: string) =>
    screen.queryByRole('checkbox', {
      name: `${name} を LINE にも載せる`,
    }) as HTMLInputElement | null;

  it('「LINE にも載せる」は、LINE で知らせるときの JPG・PNG にだけ出る', async () => {
    await fillForm('必須');
    pick('チラシ.jpg', '地図.PNG', '議事録.pdf');
    expect(imageBox('チラシ.jpg')).toBeTruthy();
    expect(imageBox('地図.PNG')).toBeTruthy();
    expect(imageBox('議事録.pdf')).toBeNull();
    fireEvent.click(checkbox());
    expect(imageBox('チラシ.jpg')).toBeNull();
  });

  it('4 枚まで。4 枚選ぶと、残りは選べない', async () => {
    await fillForm('必須');
    pick('1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg');
    ['1', '2', '3', '4'].forEach((n) => fireEvent.click(imageBox(`${n}.jpg`)!));
    expect(imageBox('5.jpg')!.disabled).toBe(true);
    fireEvent.click(imageBox('1.jpg')!);
    expect(imageBox('5.jpg')!.disabled).toBe(false);
  });

  it('確認画面に画像を出し、出すときとテスト送信で、縮めた画像を渡す（チェックしたものだけ）', async () => {
    await fillForm('必須');
    pick('チラシ.jpg', '地図.png', '議事録.pdf');
    fireEvent.click(imageBox('チラシ.jpg')!);
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    expect(
      await screen.findByAltText('LINE に載せる画像: チラシ.jpg')
    ).toBeTruthy();
    expect(screen.queryByAltText('LINE に載せる画像: 地図.png')).toBeNull();
    expect(resizeMock).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: '運営の LINE にだけテスト送信' })
    );
    await waitFor(() => expect(testSendMock).toHaveBeenCalled());
    expect(testSendMock.mock.calls[0][1]).toHaveLength(1);

    fireEvent.click(
      screen.getByRole('button', { name: '出して、LINE でも送る' })
    );
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    const [, files, images] = createMock.mock.calls[0] as [
      unknown,
      File[],
      { name: string }[],
    ];
    expect(files.map((f) => f.name)).toEqual([
      'チラシ.jpg',
      '地図.png',
      '議事録.pdf',
    ]);
    expect(images.map((i) => i.name)).toEqual(['チラシ.jpg']);
  });

  it('画像を作り直せなければ、確認画面に進まずに理由を出す', async () => {
    resizeMock.mockRejectedValue(new Error('broken'));
    await fillForm('必須');
    pick('壊れた.jpg');
    fireEvent.click(imageBox('壊れた.jpg')!);
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      '壊れた.jpg'
    );
    expect(previewMock).not.toHaveBeenCalled();
  });
});

describe('確認と送信', () => {
  it('確認画面に LINE に届く文面と人数を出し、送ると LINE でも知らせる', async () => {
    await fillForm('必須');
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    expect(await screen.findByText('この内容で出します（確認）')).toBeTruthy();
    expect(previewMock).toHaveBeenCalledWith({
      title: '断水のお知らせ',
      body: '12 月 20 日に断水します',
      importance: '必須',
      notifyLine: true,
    });
    expect(screen.getByText(/友だち 約 30 人/)).toBeTruthy();
    expect(screen.getByText(/今月の残りの通数: 190 通/)).toBeTruthy();
    expect(screen.getByText(/※必ずお読みください/)).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: '出して、LINE でも送る' })
    );
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0][0]).toMatchObject({ notifyLine: true });
    expect(
      await screen.findByText(/LINE でも送りました（約 30 人）/)
    ).toBeTruthy();
  });

  it('チェックを外せば、LINE では送らない', async () => {
    createMock.mockResolvedValue({ recordId: '101', notice: notice() });
    await fillForm('任意');
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    expect(await screen.findByText(/LINE では送りません/)).toBeTruthy();
    expect(screen.queryByText(/届く文面/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '出す' }));
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0][0]).toMatchObject({ notifyLine: false });
  });

  it('通数が足りなければ、送るボタンを押せない', async () => {
    previewMock.mockResolvedValue(
      preview({
        line: { configured: true, recipients: 30, remaining: 5, blocked: true },
      })
    );
    await fillForm('必須');
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    await screen.findByText(/通数が足りません/);
    const button = screen.getByRole('button', {
      name: '出して、LINE でも送る',
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('入力が足りなければ、確認へ進まない（Worker に問い合わせない）', async () => {
    render(<KohoAnnouncementSection />);
    fireEvent.click(await screen.findByRole('button', { name: '確認へ →' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'タイトルを書いてください'
    );
    expect(previewMock).not.toHaveBeenCalled();
  });

  it('テスト送信は、運営の LINE にだけ送る', async () => {
    await fillForm('必須');
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: '運営の LINE にだけテスト送信',
      })
    );
    expect(await screen.findByText(/運営の LINE（1 人）にだけ/)).toBeTruthy();
    expect(createMock).not.toHaveBeenCalled();
  });
});

describe('一覧から LINE で送る', () => {
  it('送っていないものは、確かめてから LINE で送れる', async () => {
    listMock.mockResolvedValue({
      notices: [notice({ id: 7 })],
      lineEnabled: true,
    });
    render(<KohoAnnouncementSection />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'LINE で知らせる' })
    );
    expect(screen.getByText(/取り消せません。/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '送る' }));
    await waitFor(() => expect(sendLineMock).toHaveBeenCalledWith(7));
  });

  it('しくみが準備中なら、その案内を出す', async () => {
    listMock.mockRejectedValue(new KohoNotConfiguredError());
    render(<KohoAnnouncementSection />);
    expect(
      await screen.findByText(/お知らせを出すしくみは、まだ準備中です/)
    ).toBeTruthy();
  });
});

describe('サイト設定で LINE の機能が OFF のとき', () => {
  beforeEach(() => {
    listMock.mockResolvedValue({ notices: [], lineEnabled: false });
  });

  it('LINE のチェック・注意書き・画像のチェックを出さない', async () => {
    render(<KohoAnnouncementSection />);
    await screen.findByLabelText('タイトル');
    expect(
      screen.queryByRole('checkbox', { name: 'LINE でも知らせる' })
    ).toBeNull();
    expect(screen.queryByText(/LINE/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^添付/), {
      target: { files: [new File(['x'], 'チラシ.jpg')] },
    });
    expect(screen.getByText(/チラシ\.jpg/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('重要度が「必須」でも LINE では送らず、kintone に出すことはできる', async () => {
    await fillForm('必須');
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    await screen.findByText('この内容で出します（確認）');
    expect(screen.queryByText(/LINE/)).toBeNull();
    expect(previewMock.mock.calls[0][0]).toMatchObject({ notifyLine: false });
    createMock.mockResolvedValue({
      recordId: '101',
      notice: notice({ status: 'skipped' }),
    });
    fireEvent.click(screen.getByRole('button', { name: '出す' }));
    expect(await screen.findByText(/kintone に登録しました/)).toBeTruthy();
    expect(createMock.mock.calls[0][0]).toMatchObject({ notifyLine: false });
    expect(createMock.mock.calls[0][2]).toEqual([]);
    expect(testSendMock).not.toHaveBeenCalled();
  });

  it('一覧には、LINE の状態と「LINE で知らせる」ボタンを出さない', async () => {
    listMock.mockResolvedValue({
      notices: [
        notice({
          id: 7,
          title: '断水のお知らせ',
          status: 'failed',
          error: 'x',
        }),
      ],
      lineEnabled: false,
    });
    render(<KohoAnnouncementSection />);
    expect(await screen.findByText(/断水のお知らせ/)).toBeTruthy();
    expect(screen.queryByText(/LINE/)).toBeNull();
    expect(screen.queryByRole('button', { name: /LINE/ })).toBeNull();
  });

  it('開いているあいだに OFF になったら、送るのを断られたあと LINE の表示が消え、書いた内容で出せる', async () => {
    listMock.mockResolvedValueOnce({ notices: [], lineEnabled: true });
    await fillForm('必須');
    fireEvent.click(screen.getByRole('button', { name: '確認へ →' }));
    createMock.mockRejectedValueOnce(new KohoRequestError(['いま使えません']));
    fireEvent.click(
      await screen.findByRole('button', { name: '出して、LINE でも送る' })
    );
    expect((await screen.findByRole('alert')).textContent).toContain(
      'いま使えません'
    );
    createMock.mockResolvedValue({ recordId: '101', notice: notice() });
    fireEvent.click(await screen.findByRole('button', { name: '出す' }));
    await screen.findByText(/kintone に登録しました/);
    expect(createMock.mock.calls[1][0]).toMatchObject({
      title: '断水のお知らせ',
      notifyLine: false,
    });
  });
});
