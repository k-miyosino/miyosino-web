/** 広報ページ（/member/koho）で koho Worker から受け取るデータ（workers/api/_koho-catalog.ts と合わせる） */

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

export interface KohoGuideRow {
  area: string;
  editIn: 'kintone' | 'microCMS' | 'ソース';
  target: string;
}

export interface KohoLinks {
  me: { code: string; name: string };
  kintone: KohoKintoneApp[];
  microcms: KohoMicrocms;
  guide: KohoGuideRow[];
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
