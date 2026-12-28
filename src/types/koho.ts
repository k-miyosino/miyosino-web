/** 広報委員のページ（/ops/koho/）で koho Worker から受け取るデータ（workers/api/_koho-catalog.ts と合わせる） */

export interface KohoKintoneApp {
  key: string;
  name: string;
  appId: string;
  where: string;
  note: string;
  listUrl: string;
  addUrl: string;
}

export interface KohoMicrocms {
  url: string;
  items: { name: string; where: string }[];
}

export interface KohoLinks {
  me: { code: string; name: string };
  /** 使える操作のアプリだけ */
  kintone: KohoKintoneApp[];
  /** 公開ページの中身を直せる人（広報委員）にだけ返る */
  microcms?: KohoMicrocms;
}

/** 「言葉で頼む」の依頼（workers/api/_koho-requests.ts の KohoRequestView と合わせる） */
export interface KohoRequest {
  id: number;
  page: string;
  body: string;
  requestedBy: string;
  createdAt: string;
  /** received（受付）／pr_open／merged／closed／failed */
  status: string;
  prUrl: string | null;
  /** 受付から時間がたっても PR ができていない */
  stalled: boolean;
}

export interface KohoRequests {
  month: string;
  used: number;
  limit: number;
  pages: { key: string; name: string }[];
  requests: KohoRequest[];
}

/** LINE の状態（workers/api/_koho-line.ts の LineStatus と合わせる） */
export interface KohoLineStatus {
  /** LINE のトークンが設定されているか */
  configured: boolean;
  /** 届く友だちのおおよその数（分からなければ null） */
  recipients: number | null;
  /** 今月の残りの通数（上限がなければ null） */
  remaining: number | null;
  /** 残りの通数が足りず、送れない */
  blocked: boolean;
}

/** 確認画面に出すもの（POST /koho/announcements/preview） */
export interface KohoAnnouncementPreview {
  /** LINE に届く文面（Worker が作る。送る文面と同じ） */
  lineText: string;
  /** LINE の状態を確かめられなかったときは null */
  line: KohoLineStatus | null;
}

/** 広報ページから出したお知らせと、LINE で送ったかどうか（_koho-line.ts の NoticeView と合わせる） */
export interface KohoNotice {
  id: number;
  recordId: string;
  title: string;
  importance: string;
  /** skipped（送らない）／pending／sending（送れたか分からない）／sent／failed */
  status: 'skipped' | 'pending' | 'sending' | 'sent' | 'failed';
  recipients: number | null;
  error: string | null;
  /** LINE に載せる画像の枚数（段階 2。前の Worker は返さない） */
  imageCount?: number;
  postedBy: string;
  createdAt: string;
  sentAt: string | null;
  sentBy: string | null;
}

/** お知らせの一覧（GET /koho/announcements） */
export interface KohoNotices {
  notices: KohoNotice[];
  /** LINE で知らせる機能を使うか（kintone の「サイト設定」。SITE-SETTINGS.md） */
  lineEnabled: boolean;
}

export interface KohoAnnouncementInput {
  title: string;
  body: string;
  importance: string;
  notifyLine: boolean;
}

/** 自動登録を 1 回動かした結果（workers/api/_koho-import-log.ts の ImportRun と合わせる） */
export interface KohoImportRun {
  id: string;
  runAt: string;
  /** 成功／エラーあり／実行できなかった */
  result: string;
  registered: number;
  rejected: number;
  failed: number;
  errors: string;
}

export interface KohoImportLog {
  /** kintone の記録の一覧 */
  listUrl: string;
  /** 新しい順 */
  runs: KohoImportRun[];
}

/** 予定（workers/api/_koho-events.ts の EventView と合わせる）。日時は日本時間の YYYY-MM-DDTHH:mm、0:00 は時刻なし */
export interface KohoEvent {
  id: string;
  /** 直す・消すときに付ける。ほかの人が先に直していたら断られる */
  revision: string;
  title: string;
  start: string;
  end: string | null;
  venue: string;
  category: string;
  owners: KohoEventOwner[];
  /** kintone のリッチエディターの HTML */
  description: string;
}

export interface KohoEventOwner {
  code: string;
  name: string;
}

export interface KohoEventInput {
  title: string;
  start: string;
  end: string | null;
  venue: string;
  category: string;
  /** 主催の組織コード */
  owners: string[];
  /** ふつうの文章。直すときに送らなければ、今の説明（書式つき）がそのまま残る */
  description?: string;
}

export type KohoEventField = 'venue' | 'category' | 'owners' | 'description';

export interface KohoEvents {
  /** kintone のイベントの一覧 */
  listUrl: string;
  events: KohoEvent[];
  venues: string[];
  categories: string[];
  /** これまでの予定で使った主催（よく使う順） */
  owners: KohoEventOwner[];
  /** kintone で必須になっている項目 */
  required: KohoEventField[];
}

/** 回覧板・配布資料の登録画面のデータ（workers/api/_koho-circulars.ts と合わせる）。新しい順 */
export interface KohoCirculars {
  circulars: KohoCircular[];
  categories: string[];
}

export interface KohoCircular {
  id: string;
  title: string;
  /** 配布日（YYYY-MM-DD） */
  date: string;
  category: string;
  distributor: string;
}

export interface KohoCircularInput {
  title: string;
  date: string;
  category: string;
  distributor: string;
  /** 先に送ったファイル */
  fileKey: string;
}

/** 会議情報の登録画面のデータ（workers/api/_koho-minutes.ts と合わせる）。日時は日本時間の YYYY-MM-DDTHH:mm。新しい順 */
export interface KohoMinutes {
  meetings: KohoMeeting[];
  events: KohoMeetingEvent[];
  categories: string[];
  /** 場所の選択肢。kintone で選択肢の項目でなければ空 */
  venues: string[];
  /** 「音声なし」「議事録なし」の印を付けられるか（kintone に項目があるか） */
  canMarkNone: boolean;
}

export interface KohoMeeting {
  id: string;
  title: string;
  category: string;
  start: string;
  venue: string;
  hasAudio: boolean;
  hasMinutes: boolean;
  /** ない会議の印 */
  noAudio: boolean;
  noMinutes: boolean;
}

/** 会議とつなぐ予定（イベントアプリ） */
export interface KohoMeetingEvent {
  title: string;
  start: string;
  venue: string;
}

export interface KohoMeetingInput {
  title: string;
  category: string;
  /** つなぐ予定の名前 */
  event: string;
  start: string;
  publishDate: string;
  venue: string;
  audio: string[];
  minutes: string[];
  materials: { title: string; fileKey: string }[];
  /** ないと分かっているもの */
  none: KohoMeetingFileKind[];
}

/** あとから足せるファイル */
export type KohoMeetingFileKind = 'audio' | 'minutes';
