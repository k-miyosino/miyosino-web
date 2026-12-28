import {
  KohoAnnouncementInput,
  KohoAnnouncementPreview,
  KohoCircularInput,
  KohoCirculars,
  KohoEvent,
  KohoEventInput,
  KohoEvents,
  KohoImportLog,
  KohoLinks,
  KohoMeetingFileKind,
  KohoMeetingInput,
  KohoMinutes,
  KohoNotice,
  KohoNotices,
  KohoRequests,
} from '@/types/koho';
import { getToken } from '@/shared/utils/auth';

const KOHO_API_ENDPOINT =
  process.env.NEXT_PUBLIC_KOHO_API_URL ||
  'https://miyosino-koho.anorimura-miyosino.workers.dev';

/** 使える役割でないとき（koho Worker が 403 を返したとき）に投げる */
export class KohoForbiddenError extends Error {
  constructor() {
    super('今のアカウントの役割では使えません');
    this.name = 'KohoForbiddenError';
  }
}

export async function fetchKohoLinks(): Promise<KohoLinks> {
  const token = getToken();
  if (!token) {
    throw new Error('認証トークンがありません');
  }
  const response = await fetch(`${KOHO_API_ENDPOINT}/koho/links`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (response.status === 403) {
    throw new KohoForbiddenError();
  }
  if (!response.ok) {
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  return (await response.json()) as KohoLinks;
}

/** 「言葉で頼む」が使えないとき（Worker に D1・トークンがまだない） */
export class KohoNotConfiguredError extends Error {
  constructor() {
    super('言葉で頼むしくみは、まだ準備中です');
    this.name = 'KohoNotConfiguredError';
  }
}

/** 依頼を受け付けなかったとき（入力の誤り・月の上限・GitHub に渡せなかった）。messages は画面にそのまま出せる */
export class KohoRequestError extends Error {
  constructor(readonly messages: string[]) {
    super(messages.join(' / '));
    this.name = 'KohoRequestError';
  }
}

async function requestKoho(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = getToken();
  if (!token) {
    throw new Error('認証トークンがありません');
  }
  const response = await fetch(`${KOHO_API_ENDPOINT}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    cache: 'no-store',
  });
  if (response.status === 403) throw new KohoForbiddenError();
  if (response.status === 503) throw new KohoNotConfiguredError();
  return response;
}

export async function fetchKohoRequests(): Promise<KohoRequests> {
  const response = await requestKoho('/koho/requests');
  if (!response.ok) {
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  return (await response.json()) as KohoRequests;
}

export async function createKohoRequest(input: {
  page: string;
  body: string;
}): Promise<{ id: number }> {
  const response = await requestKoho('/koho/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if ([400, 429, 502].includes(response.status)) {
    const data = (await response.json().catch(() => ({}))) as {
      messages?: unknown;
    };
    const messages = Array.isArray(data.messages)
      ? data.messages.filter((m): m is string => typeof m === 'string')
      : [];
    throw new KohoRequestError(
      messages.length > 0 ? messages : ['依頼を送れませんでした']
    );
  }
  if (!response.ok) {
    throw new Error(`送れませんでした（${response.status}）`);
  }
  return (await response.json()) as { id: number };
}

// ---- お知らせを出す（LINE.md） ----

/** 断られたとき（入力の誤り・通数が足りない・kintone や LINE の失敗）に、画面に出す文を取り出して投げる */
async function throwWithMessages(
  response: Response,
  fallback: string
): Promise<never> {
  const data = (await response.json().catch(() => ({}))) as {
    messages?: unknown;
  };
  const messages = Array.isArray(data.messages)
    ? data.messages.filter((m): m is string => typeof m === 'string')
    : [];
  throw new KohoRequestError(messages.length > 0 ? messages : [fallback]);
}

export async function previewAnnouncement(
  input: KohoAnnouncementInput
): Promise<KohoAnnouncementPreview> {
  const response = await requestKoho('/koho/announcements/preview', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!response.ok) await throwWithMessages(response, '確かめられませんでした');
  return (await response.json()) as KohoAnnouncementPreview;
}

/** LINE に載せる画像（ブラウザで縮めた JPEG。lineImage.ts）を、元とプレビューの組で同じ順に入れる */
function appendLineImages(form: FormData, images: LineImageBlobs[]) {
  images.forEach((image, i) => {
    form.append('lineImages', image.original, `line-${i + 1}.jpg`);
    form.append('linePreviews', image.preview, `line-${i + 1}-preview.jpg`);
  });
}

export interface LineImageBlobs {
  original: Blob;
  preview: Blob;
}

/**
 * kintone に登録し、notifyLine なら LINE でも知らせる。添付があるので multipart で送る。
 * lineImages は LINE にも載せる画像（notifyLine のときだけ Worker が使う）
 */
export async function createAnnouncement(
  input: KohoAnnouncementInput,
  files: File[],
  lineImages: LineImageBlobs[] = []
): Promise<{ recordId: string; notice: KohoNotice }> {
  const token = getToken();
  if (!token) {
    throw new Error('認証トークンがありません');
  }
  const form = new FormData();
  form.append('title', input.title);
  form.append('body', input.body);
  form.append('importance', input.importance);
  form.append('notifyLine', input.notifyLine ? 'true' : 'false');
  for (const file of files) form.append('files', file, file.name);
  appendLineImages(form, lineImages);
  const response = await fetch(`${KOHO_API_ENDPOINT}/koho/announcements`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    cache: 'no-store',
  });
  if (response.status === 403) throw new KohoForbiddenError();
  if (response.status === 503) throw new KohoNotConfiguredError();
  if (!response.ok) await throwWithMessages(response, '送れませんでした');
  return (await response.json()) as { recordId: string; notice: KohoNotice };
}

export async function fetchAnnouncementNotices(): Promise<KohoNotices> {
  const response = await requestKoho('/koho/announcements');
  if (!response.ok) {
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  const data = (await response.json()) as {
    notices: KohoNotice[];
    lineEnabled?: boolean;
  };
  // 前の Worker は lineEnabled を返さない。はっきり true のときだけ LINE の表示を出す
  return { notices: data.notices, lineEnabled: data.lineEnabled === true };
}

/** LINE だけ送る・送り直す */
export async function sendNoticeLine(id: number): Promise<KohoNotice> {
  const response = await requestKoho(`/koho/announcements/${id}/line`, {
    method: 'POST',
    body: '{}',
  });
  if (!response.ok)
    await throwWithMessages(response, 'LINE で送れませんでした');
  return ((await response.json()) as { notice: KohoNotice }).notice;
}

/** 運営の LINE にだけ送る。画像があれば multipart、なければ JSON */
export async function testSendLine(
  input: KohoAnnouncementInput,
  lineImages: LineImageBlobs[] = []
): Promise<{ sentTo: number }> {
  let response: Response;
  if (lineImages.length === 0) {
    response = await requestKoho('/koho/line/test', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  } else {
    const token = getToken();
    if (!token) {
      throw new Error('認証トークンがありません');
    }
    const form = new FormData();
    form.append('title', input.title);
    form.append('body', input.body);
    form.append('importance', input.importance);
    appendLineImages(form, lineImages);
    response = await fetch(`${KOHO_API_ENDPOINT}/koho/line/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      cache: 'no-store',
    });
  }
  if (!response.ok)
    await throwWithMessages(response, 'テスト送信できませんでした');
  return (await response.json()) as { sentTo: number };
}

/** 自動登録の結果（事務員・システム管理）。トークンがまだなければ KohoNotConfiguredError */
export async function fetchImportLog(): Promise<KohoImportLog> {
  const response = await requestKoho('/koho/import-log');
  if (!response.ok) {
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  return (await response.json()) as KohoImportLog;
}

// ---- 予定のカレンダー（OPS-PORTAL.md 2-5） ----

/** 予定の全部と選択肢。トークンがまだない・Worker がまだ新しくなっていなければ KohoNotConfiguredError */
export async function fetchKohoEvents(): Promise<KohoEvents> {
  const response = await requestKoho('/koho/events');
  if (response.status === 404) throw new KohoNotConfiguredError();
  if (!response.ok) await throwWithMessages(response, '読み込めませんでした');
  return (await response.json()) as KohoEvents;
}

/** 登録する。current があれば、その予定を直す */
export async function saveKohoEvent(
  input: KohoEventInput,
  current: KohoEvent | null
): Promise<KohoEvent> {
  const response = await requestKoho(
    current ? `/koho/events/${current.id}` : '/koho/events',
    {
      method: current ? 'PUT' : 'POST',
      body: JSON.stringify(
        current ? { ...input, revision: current.revision } : input
      ),
    }
  );
  if (!response.ok) await throwWithMessages(response, '保存できませんでした');
  return ((await response.json()) as { event: KohoEvent }).event;
}

export async function deleteKohoEvent(event: KohoEvent): Promise<void> {
  const response = await requestKoho(
    `/koho/events/${event.id}?revision=${event.revision}`,
    { method: 'DELETE' }
  );
  if (!response.ok) await throwWithMessages(response, '消せませんでした');
}

// ---- 回覧板・配布資料と会議情報の登録（OPS-PORTAL.md 2-6） ----

/** トークンがまだない・Worker がまだ新しくなっていなければ KohoNotConfiguredError */
async function fetchRegisterData<T>(path: string): Promise<T> {
  const response = await requestKoho(path);
  if (response.status === 404) throw new KohoNotConfiguredError();
  if (!response.ok) await throwWithMessages(response, '読み込めませんでした');
  return (await response.json()) as T;
}

export const fetchKohoCirculars = () =>
  fetchRegisterData<KohoCirculars>('/koho/circulars');
export const fetchKohoMinutes = () =>
  fetchRegisterData<KohoMinutes>('/koho/minutes');

async function postRegister(path: string, body: unknown): Promise<void> {
  const response = await requestKoho(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!response.ok) await throwWithMessages(response, '登録できませんでした');
}

export const addKohoCircular = (input: KohoCircularInput) =>
  postRegister('/koho/circulars', input);
export const addKohoMeeting = (input: KohoMeetingInput) =>
  postRegister('/koho/minutes', input);
/** 登録してある会議に、音声か議事録を足す */
export const attachKohoMeetingFile = (
  id: string,
  kind: KohoMeetingFileKind,
  fileKey: string
) => postRegister(`/koho/minutes/${id}/files`, { kind, fileKey });
/** 音声か議事録がない会議の印を付ける */
export const markKohoMeetingNone = (id: string, kind: KohoMeetingFileKind) =>
  postRegister(`/koho/minutes/${id}/none`, { kind });

/**
 * ファイルを 1 つ送り、レコードに付けるための fileKey を受け取る。
 * 会議の音声は大きく、送るのに時間がかかるので、進みぐあい（0〜1）を知らせる（fetch では分からないため XMLHttpRequest を使う）
 */
export function uploadKohoFile(
  app: 'circulars' | 'minutes',
  file: File,
  onProgress: (ratio: number) => void
): Promise<string> {
  const token = getToken();
  if (!token) return Promise.reject(new Error('認証トークンがありません'));
  const form = new FormData();
  form.append('file', file, file.name);
  return new Promise((resolve, reject) => {
    const failed = (messages?: string[]) =>
      reject(
        new KohoRequestError(
          messages ?? [
            `「${file.name}」を送れませんでした。通信を確かめて、もう一度押してください`,
          ]
        )
      );
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${KOHO_API_ENDPOINT}/koho/${app}/files`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onerror = () => failed();
    xhr.onload = () => {
      const data = xhr.response as {
        fileKey?: string;
        messages?: string[];
      } | null;
      if (xhr.status === 201 && data?.fileKey) resolve(data.fileKey);
      else failed(data?.messages);
    };
    xhr.send(form);
  });
}
