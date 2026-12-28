#!/usr/bin/env node
/**
 * 事務員専用ページ・広報ページの「練習用」の起動（手元の PC で画面を操作して確かめるためのもの）。
 *
 * 本物の Worker・kintone の代わりに、架空のデータを返す練習用のサーバー（http://localhost:8787）を立て、
 * 画面の開発用サーバー（http://localhost:3000）をそこにつないで起動する。
 * ログインも練習用のサーバーが「事務員・広報委員としてログインした」ことにするので、kintone にはつながず、
 * 本物のデータにも触れない。台帳への反映・取り消しは、このサーバーを止めると消える。
 *
 * 使い方（リポジトリのいちばん上のフォルダで）:
 *   npm run office:practice
 *   → ブラウザで http://localhost:3000/ops/office/（事務員のページ）か
 *     http://localhost:3000/ops/koho/（広報委員のページ）を開く
 *   止めるときは Ctrl + C
 *
 * 本番のビルドやデプロイには使わない（このファイルは画面のコードから読み込まれない）
 */

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const MOCK_PORT = 8787;
const SITE_PORT = 3000;
const MOCK_URL = `http://localhost:${MOCK_PORT}`;

/** 練習用のユーザーの表示名（役割ごとの kintone ユーザーと同じ「[区分] (部屋)名前」の形） */
const PRACTICE_NAME = '[2026練習] (01-101)練習 事務員';

// ---- 練習用のログイン（署名のない JWT。画面は署名を確かめないので、中身だけあればよい） ----

function base64Url(value) {
  return Buffer.from(JSON.stringify(value))
    .toString('base64url');
}

function practiceToken() {
  const now = Math.floor(Date.now() / 1000);
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({
    sub: 'practice-clerk',
    name: PRACTICE_NAME,
    email: 'member@example.com',
    clerk: true,
    koho: true,
    iat: now,
    exp: now + 12 * 60 * 60,
  })}.practice`;
}

// ---- 架空のデータ ----

const OWNERS = {
  '01-101': '山田 太郎',
  '01-102': '鈴木 花子',
  '01-103': '高橋 一郎',
  '01-201': '田中 次郎',
  '01-202': '伊藤 三郎',
  '02-101': '渡辺 四郎',
  '02-102': '小林 五郎',
  '02-201': '加藤 六郎',
  '03-101': '吉田 七郎',
  '03-102': '山本 八郎',
};

const UNITS = [];
// 号棟は団地と同じ 1〜47（事務員ページの配置図で選べるように）。1〜3 号棟は部屋を多めにし、所有者のいない部屋も置く
const FAMILY_NAMES = ['佐藤', '高木', '中村', '小川', '松本', '井上', '木村', '林', '清水', '森'];
for (let b = 1; b <= 47; b++) {
  const building = String(b);
  const rooms = b <= 3 ? ['101', '102', '103', '201', '202', '203'] : ['101', '102', '201', '202'];
  for (const room of rooms) {
    const name = `${building.padStart(2, '0')}-${room}`;
    const ownerName = b <= 3 ? OWNERS[name] : `${FAMILY_NAMES[(b + Number(room)) % FAMILY_NAMES.length]} 練習`;
    UNITS.push({
      id: name,
      name,
      building,
      room,
      owner: ownerName
        ? { display: `${name}${ownerName}`, userCode: `${name.replace('-', '')}practice`, startDate: '2015-04-01' }
        : null,
      ownerConflict: false,
    });
  }
}

const MANAGEMENT_FEE = 9000;
const REPAIR_RESERVE_FEE = 6000;

/** 前の組合員の所有の記録（練習用。名義変更で足し、取り消しで外す） */
const PAST_OWNERS = {
  '01-101': [{ display: '01-101前田 一夫', userCode: '01101maeda', startDate: '2005-04-01', endDate: '2015-03-31' }],
};

/** 駐車場の契約（練習用。見るだけ） */
const PARKINGS = [
  { id: '1', member: '01-101山田 太郎', userCode: '01101practice', startDate: '2018-04-01', endDate: null, fee: 3000, status: '有効' },
  { id: '2', member: '01-101前田 一夫', userCode: '01101maeda', startDate: '2008-04-01', endDate: '2015-03-31', fee: 2500, status: '有効' },
  { id: '3', member: '01-102鈴木 花子', userCode: '01102practice', startDate: '2020-10-01', endDate: null, fee: 3000, status: '有効' },
  { id: '4', member: '02-101渡辺 四郎', userCode: '02101practice', startDate: '2019-04-01', endDate: '2024-03-31', fee: 3000, status: '有効' },
  { id: '5', member: '03-101吉田 七郎', userCode: '03101practice', startDate: '2016-04-01', endDate: null, fee: 3000, status: '有効' },
  { id: '6', member: '03-101吉田 七郎', userCode: '03101practice', startDate: '2022-01-01', endDate: null, fee: 3500, status: '有効' },
  { id: '7', member: '03-102山本 八郎', userCode: '03102practice', startDate: '2023-01-01', endDate: null, fee: 3000, status: '無効' },
];

function covers(start, end, date) {
  return (!start || start <= date) && (!end || date <= end);
}

function parkingView(p, date) {
  return {
    ...p,
    propertyName: /^(\d{2}-\d{3,4})/.exec(p.member)?.[1] ?? '',
    current: p.status !== '無効' && covers(p.startDate, p.endDate, date),
  };
}

/** 所有の期間を練習で直したもの（組合員の表示ごと。名義変更で並びが変わっても付いていくように） */
const OWNERSHIP_OVERRIDES = new Map();

/** 住戸の所有の記録（古い順）。番号は数字（本物の kintone のレコード番号に似せる） */
function practiceOwnerships(unit) {
  const base = 1000 + UNITS.indexOf(unit) * 20;
  const list = [
    ...(PAST_OWNERS[unit.name] ?? []).map((o) => ({ ...o, status: '譲渡済' })),
    ...(unit.owner ? [{ ...unit.owner, endDate: null, status: '所有中' }] : []),
  ];
  return list.map((o, i) => ({
    id: String(base + i),
    member: o.display,
    userCode: o.userCode,
    startDate: o.startDate,
    endDate: o.endDate ?? null,
    status: o.status,
    ...OWNERSHIP_OVERRIDES.get(o.display),
  }));
}

/** 住戸の詳細（GET /office/units/:物件名。workers/api/_office.ts の buildUnitDetail と同じ形） */
function unitDetail(unit) {
  const date = todayJst();
  const ownerships = practiceOwnerships(unit)
    .map((o) => ({
      ...o,
      managementFee: MANAGEMENT_FEE,
      repairReserveFee: REPAIR_RESERVE_FEE,
      current: covers(o.startDate, o.endDate, date),
    }))
    .toReversed();
  const codes = new Set(ownerships.map((o) => o.userCode));
  return {
    date,
    unit: {
      id: unit.id,
      name: unit.name,
      building: unit.building,
      room: unit.room,
      managementFee: MANAGEMENT_FEE,
      repairReserveFee: REPAIR_RESERVE_FEE,
    },
    ownerships,
    parkings: PARKINGS.filter((p) => p.member.startsWith(unit.name) || codes.has(p.userCode))
      .map((p) => parkingView(p, date))
      .toSorted((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '')),
  };
}

/** 台帳の更新記録（練習用。止めると消える） */
const logs = [];
const submitKeys = new Map();
const MONTHLY_FEE = 15000;

function formatJapaneseDate(value) {
  const [y, m, d] = value.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

function previousDay(value) {
  const time = Date.parse(`${value}T00:00:00Z`) - 24 * 60 * 60 * 1000;
  return new Date(time).toISOString().slice(0, 10);
}

/** ISO の日時の、日本時間の日付（'YYYY-MM-DD'） */
function jstDateOf(iso) {
  return new Date(Date.parse(iso) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 日本時間の今日 */
function todayJst() {
  return jstDateOf(new Date().toISOString());
}

/** お部屋の所有者のあるなしが、手続きに合っているか */
function unitError(input, unit) {
  if (!unit) return 'お部屋を選んでください';
  if (input.type === '所有者の登録' && unit.owner) {
    return 'このお部屋には、いま所有している組合員がいます。所有者が替わるときは「名義変更」を使ってください';
  }
  if (input.type !== '所有者の登録' && !unit.owner) {
    return 'このお部屋には、いま所有している組合員が登録されていません。管理者に台帳の確認を頼んでください';
  }
  return null;
}

/** 新しい組合員のログイン名と日付（名義変更・所有者の登録） */
function newOwnerErrors(input) {
  const errors = [];
  const code = String(input.propertyName ?? '').replace('-', '');
  if (!/^[A-Za-z0-9._@-]{1,64}$/.test(input.newLogin ?? '') || !input.newLogin.startsWith(code)) {
    errors.push(`ログイン名は、お部屋の番号（${code}）で始まる半角の英数字です`);
  }
  if (input.type === '所有者の登録') {
    if (!input.switchDate) errors.push('所有を始める日を入れてください');
    return errors;
  }
  if (!input.switchDate) errors.push('新しい組合員の負担となる日を入れてください');
  if (!input.transferDate) errors.push('名義変更日を入れてください');
  return errors;
}

/** 本物の Worker（workers/api/_office-ledger.ts）の確認のうち、主なものだけをまねる */
function checkLedgerInput(input) {
  const errors = [];
  if (!['名義変更', '氏名の変更', '所有者の登録'].includes(input.type)) errors.push('手続きを選んでください');
  const unit = UNITS.find((u) => u.name === input.propertyName);
  const unitMessage = unitError(input, unit);
  if (unitMessage) errors.push(unitMessage);
  if (!input.newName?.trim()) errors.push('氏名を入れてください');
  if (input.type === '所有者の登録' || input.type === '名義変更') errors.push(...newOwnerErrors(input));
  if (input.type === '氏名の変更' && unit?.owner?.display === `${input.propertyName}${practiceName(input.newName)}`) {
    errors.push('変更後の氏名が、いまの登録と同じです');
  }
  return { errors, unit };
}

/** 氏名の空白をそろえる（本物の normalizeName と同じ。間の空白は半角 1 つ） */
function practiceName(name) {
  return String(name ?? '').trim().replace(/\s+/gu, ' ');
}

/** 新しい「表示」（本物と同じく、物件名と空けずにつなぐ。名義変更で旧組合員と重なれば (2) を付ける） */
function practiceDisplay(unit, input) {
  const base = `${unit.name}${practiceName(input.newName)}`;
  return input.type === '名義変更' && base === unit.owner.display ? `${base}(2)` : base;
}

/** 確認画面に出す「台帳がこう変わります」（本物と同じことばに近づける） */
function planLedger(input, unit) {
  if (input.type === '所有者の登録') {
    const newDisplay = `${unit.name}${practiceName(input.newName)}`;
    const status = input.switchDate > todayJst() ? '所有前' : '所有中';
    return {
      summary: [
        `新しい組合員「${newDisplay}」（ログイン名 ${input.newLogin}）を登録します`,
        `${newDisplay} 様の所有を ${formatJapaneseDate(input.switchDate)} から始めます（${status}）`,
      ],
      warnings: [],
      notices: [
        `会計担当へ: 新しい組合員（${newDisplay} 様、ログイン名 ${input.newLogin}）の口座振替の登録をお願いします（口座振替の依頼書は紙で回します）`,
      ],
      proration: null,
    };
  }
  const oldDisplay = unit.owner.display;
  const newDisplay = practiceDisplay(unit, input);
  if (input.type === '氏名の変更') {
    return {
      summary: [
        `組合員の表示を「${oldDisplay}」から「${newDisplay}」に変えます`,
        '所有状況の「組合員」を、新しい表示に写し直します（1 件）',
      ],
      warnings: [],
      notices: [],
      proration: null,
    };
  }
  const day = Number(input.switchDate.slice(8, 10));
  const [y, m] = input.switchDate.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const proration =
    day === 1
      ? null
      : {
          daysInMonth,
          oldDays: day - 1,
          newDays: daysInMonth - day + 1,
          monthlyFee: MONTHLY_FEE,
          oldAmount: Math.floor((MONTHLY_FEE * (day - 1)) / daysInMonth),
          newAmount: Math.floor((MONTHLY_FEE * (daysInMonth - day + 1)) / daysInMonth),
        };
  const notices = [
    `管理者へ: ${formatJapaneseDate(input.switchDate)} に、旧組合員のアカウント（${unit.owner.userCode}）を止めてください`,
    `会計担当へ: 新しい組合員（${newDisplay} 様、ログイン名 ${input.newLogin}）の口座振替の登録をお願いします（口座振替の依頼書は紙で回します）`,
  ];
  if (proration) {
    notices.push(
      `会計担当へ: ${y}年${m}月分の管理費・修繕積立費を日割りに直してください（旧組合員 ${proration.oldDays} 日・新しい組合員 ${proration.newDays} 日、参考の金額 ${proration.oldAmount} 円・${proration.newAmount} 円。月額 ${MONTHLY_FEE} 円をその月の ${daysInMonth} 日で割り、円未満を切り捨て）`
    );
  }
  return {
    summary: [
      `${oldDisplay} 様の所有を ${formatJapaneseDate(previousDay(input.switchDate))} で終えます（譲渡済）`,
      `${oldDisplay} 様の組合員の登録を「無効」にします`,
      `新しい組合員「${newDisplay}」（ログイン名 ${input.newLogin}）を登録します`,
      `${newDisplay} 様の所有を ${formatJapaneseDate(input.switchDate)} から始めます`,
    ],
    // 練習用: 01-101 には駐車場の契約がある、ことにする
    warnings:
      unit.name === '01-101'
        ? [`${oldDisplay} 様には、続いている駐車場の契約が 1 件あります。駐車場の契約は、この手続きでは変わりません`]
        : [],
    notices,
    proration,
  };
}
// ---- 練習用のサーバー ----

function send(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body === null ? '' : JSON.stringify(body));
}

async function readBody(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** ログイン・お知らせ（組合員専用ページの共通の部分）。扱ったら true */
function handleCommon(req, res, url, path) {
  // ログイン: kintone の代わりに、すぐに事務員・広報委員の練習用トークンを持たせて元の画面に戻す
  if (path === '/login') {
    const redirect = url.searchParams.get('redirect_uri') || `http://localhost:${SITE_PORT}/member/`;
    const target = new URL(redirect);
    if (target.hostname !== 'localhost') {
      send(res, 400, { error: 'localhost だけに戻します' });
      return true;
    }
    target.hash = new URLSearchParams({ token: practiceToken(), refresh_token: 'practice' }).toString();
    res.writeHead(302, { Location: target.toString() });
    res.end();
    return true;
  }
  const fixed = {
    '/verify': { authenticated: true, user: { id: 'practice-clerk', name: PRACTICE_NAME, email: 'member@example.com' } },
    '/logout': { ok: true },
    // 組合員専用ページのほかの部分（お知らせ）は空で返す
    '/announcements/years': { yearMonths: [] },
    '/announcements': {
      announcements: [
        { id: '2', title: '断水のお知らせ', description: '', importance: 1, date: '2026-12-20', publish: '公開' },
        { id: '1', title: '年末年始の事務所の休み', description: '', importance: 2, date: '2026-12-10', publish: '公開' },
      ],
    },
    '/circulars': {
      circulars: [
        { id: '2', title: '三芳野ニュース 12月号', distributionDate: '2026-12-15', category: 'ニュース', distributor: '広報委員会', file: { url: '' } },
        { id: '1', title: '防災訓練のご案内', distributionDate: '2026-12-01', category: 'その他', distributor: '防災委員会' },
      ],
    },
    '/minutes': {
      meetings: [
        { id: '2', title: '1月度 街区班長会議', StartDateTime: '2026-12-26T01:00:00Z', venue: '', category: '', audios: [{ fileKey: 'a', name: 'a.mp3' }] },
        { id: '1', title: '12月度 街区班長会議', StartDateTime: '2026-11-28T01:00:00Z', venue: '', category: '', minutes: { fileKey: 'b', name: 'b.pdf' } },
      ],
    },
    '/koho/import-log': {
      listUrl: 'https://example.cybozu.com/k/152/',
      runs: [
        { id: '1', runAt: new Date(Date.now() - 6 * 3600_000).toISOString(), result: 'エラーあり', registered: 2, rejected: 1, failed: 0, errors: '練習.pdf: ファイル名の形が「日付-タイトル-配布元」ではありません' },
      ],
    },
  };
  if (path === '/refresh') {
    send(res, 200, { token: practiceToken(), refresh_token: 'practice' });
    return true;
  }
  if (fixed[path]) {
    send(res, 200, fixed[path]);
    return true;
  }
  return false;
}

/** 広報ページの API（workers/api/koho.ts と同じ形。リンク先は練習用の仮のもの）。扱ったら true */
// ---- 広報ページの「言葉で頼む」（練習用。GitHub には送らない。止めると消える） ----

const KOHO_PAGES = [
  { key: 'home', name: 'トップ' },
  { key: 'features', name: '特徴' },
  { key: 'community', name: 'コミュニティ' },
  { key: 'access', name: 'アクセス' },
];
const KOHO_LIMIT = 20;
const kohoRequests = [];

/** 「言葉で頼む」の API（workers/api/koho.ts の /koho/requests と同じ形）。扱ったら true */
async function handleKohoRequests(req, res, path) {
  if (path !== '/koho/requests') return false;
  if (req.method === 'GET') {
    send(res, 200, {
      month: todayJst().slice(0, 7),
      used: kohoRequests.length,
      limit: KOHO_LIMIT,
      pages: KOHO_PAGES,
      requests: [...kohoRequests].reverse(),
    });
    return true;
  }
  if (req.method !== 'POST') return false;
  const input = (await readBody(req)) ?? {};
  const page = KOHO_PAGES.find((p) => p.key === input.page);
  const body = String(input.body ?? '').trim();
  const errors = [];
  if (!page) errors.push('直すページを選んでください');
  if (body.length < 10) errors.push('どこを、どう直すかを 10 文字以上で書いてください');
  if (errors.length > 0) {
    send(res, 400, { error: 'invalid', messages: errors });
    return true;
  }
  if (kohoRequests.length >= KOHO_LIMIT) {
    send(res, 429, { error: 'limit', messages: [`今月の依頼は ${KOHO_LIMIT} 件までです`] });
    return true;
  }
  const id = kohoRequests.length + 1;
  kohoRequests.push({
    id,
    page: page.name,
    body,
    requestedBy: PRACTICE_NAME,
    createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    // 練習用: 送るとすぐ「PR ができた」ことにする
    status: 'pr_open',
    prUrl: 'https://github.com/k-miyosino/miyosino-web/pulls',
    stalled: false,
  });
  console.log(`[練習] 広報の依頼 ${id} を受け付けました（${page.name}）`);
  send(res, 201, { id });
  return true;
}

// ---- 広報ページの「お知らせを出す」（練習用。kintone にも LINE にも送らない。止めると消える。LINE.md） ----

const PRACTICE_SITE = 'https://k-miyosino.github.io/miyosino-web';
const practiceNotices = [];
const practiceLine = { configured: true, recipients: 12, remaining: 176, blocked: false };

function practiceLineText(title, importance) {
  return [
    `【お知らせ】${title}`,
    ...(importance === '必須' ? ['※必ずお読みください'] : []),
    '',
    'くわしくは組合員専用ページで（ログインが必要です）',
    `${PRACTICE_SITE}/member/announcements/?openExternalBrowser=1`,
  ].join('\n');
}

function practiceAnnouncementErrors(input) {
  const errors = [];
  if (!String(input.title ?? '').trim()) errors.push('タイトルを書いてください');
  if (!String(input.body ?? '').trim()) errors.push('本文を書いてください');
  if (!['必須', '推奨', '任意'].includes(input.importance)) errors.push('重要度を選んでください');
  return errors;
}

/** 練習用: 送ったことにする（LINE には送らない） */
function practiceSend(notice) {
  Object.assign(notice, {
    status: 'sent',
    recipients: practiceLine.recipients,
    sentAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    sentBy: PRACTICE_NAME,
    error: null,
  });
  practiceLine.remaining -= practiceLine.recipients;
  console.log(`[練習] LINE で送ったことにしました（「${notice.title}」。本物の LINE には送っていません）`);
}

/** お知らせを出す API（workers/api/_koho-announcements.ts と同じ形）。扱ったら true */
/** multipart を Node の Request に読ませる */
function readForm(req) {
  return new Request(MOCK_URL, { method: 'POST', headers: req.headers, body: req, duplex: 'half' }).formData();
}

async function handleKohoAnnouncements(req, res, path) {
  if (path === '/koho/announcements' && req.method === 'GET') {
    // LINE の表示も練習できるよう、サイト設定の LINE 配信は ON にしたことにする
    send(res, 200, { notices: [...practiceNotices].reverse(), lineEnabled: true });
    return true;
  }
  if (req.method !== 'POST') return false;
  if (path === '/koho/announcements/preview' || path === '/koho/line/test') {
    // テスト送信は、画像があれば multipart で届く
    let input;
    let imageCount = 0;
    if (String(req.headers['content-type'] ?? '').startsWith('multipart/form-data')) {
      const form = await readForm(req);
      input = Object.fromEntries(['title', 'body', 'importance'].map((k) => [k, form.get(k)]));
      imageCount = form.getAll('lineImages').length;
    } else {
      input = (await readBody(req)) ?? {};
    }
    const errors = practiceAnnouncementErrors(input);
    if (errors.length > 0) {
      send(res, 400, { error: 'invalid', messages: errors });
    } else if (path === '/koho/line/test') {
      console.log(`[練習] テスト送信したことにしました（画像 ${imageCount} 枚。本物の LINE には送っていません）`);
      send(res, 200, { sentTo: 1 });
    } else {
      send(res, 200, { lineText: practiceLineText(input.title.trim(), input.importance), line: practiceLine });
    }
    return true;
  }
  if (path === '/koho/announcements') {
    // 添付があるので multipart
    const form = await readForm(req);
    const input = Object.fromEntries(['title', 'body', 'importance', 'notifyLine'].map((k) => [k, form.get(k)]));
    const errors = practiceAnnouncementErrors(input);
    if (errors.length > 0) {
      send(res, 400, { error: 'invalid', messages: errors });
      return true;
    }
    const files = form.getAll('files').filter((f) => typeof f !== 'string');
    const notifyLine = input.notifyLine === 'true';
    const imageCount = notifyLine ? form.getAll('lineImages').length : 0;
    const notice = {
      id: practiceNotices.length + 1,
      recordId: String(200 + practiceNotices.length),
      title: String(input.title).trim(),
      importance: input.importance,
      status: notifyLine ? 'pending' : 'skipped',
      recipients: null,
      error: null,
      imageCount,
      postedBy: PRACTICE_NAME,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      sentAt: null,
      sentBy: null,
    };
    practiceNotices.push(notice);
    console.log(`[練習] お知らせ「${notice.title}」を登録したことにしました（添付 ${files.length} つ、LINE の画像 ${imageCount} 枚。kintone には送っていません）`);
    if (notice.status === 'pending') practiceSend(notice);
    send(res, 201, { recordId: notice.recordId, notice });
    return true;
  }
  const match = /^\/koho\/announcements\/(\d+)\/line$/.exec(path);
  if (match) {
    const notice = practiceNotices.find((n) => n.id === Number(match[1]));
    if (!notice) {
      send(res, 404, { error: 'Not found' });
    } else if (notice.status === 'sent') {
      send(res, 409, { error: 'invalid', messages: ['このお知らせは、もう LINE で送りました'] });
    } else {
      practiceSend(notice);
      send(res, 200, { notice });
    }
    return true;
  }
  return false;
}

/** 練習用の予定。今月と去年の同じ月に、いくつか入れておく */
const thisMonth = todayJst().slice(0, 7);
const lastYearMonth = `${Number(thisMonth.slice(0, 4)) - 1}${thisMonth.slice(4)}`;
const PRACTICE_OWNERS = [
  { code: 'practice-board', name: '理事会' },
  { code: 'practice-jichikai', name: '自治会' },
];
const practiceEvent = (id, title, start, end, venue, category, owner, description = '') => ({
  id: String(id), revision: '1', title, start, end, venue, category, owners: [PRACTICE_OWNERS[owner]], description,
});
let practiceEvents = [
  practiceEvent(1, `${Number(thisMonth.slice(5))}月 理事会`, `${thisMonth}-12T10:00`, `${thisMonth}-12T12:00`, '集会所ホール', '会議', 0),
  practiceEvent(2, `もちつき大会${thisMonth.slice(0, 4)}`, `${thisMonth}-20T09:30`, `${thisMonth}-20T13:00`, '中央広場', '行事', 1, '<div><b>雨天中止</b></div><div>参加費は無料です。</div>'),
  practiceEvent(3, `防災用品の展示${thisMonth.slice(0, 4)}`, `${thisMonth}-20T00:00`, `${thisMonth}-22T00:00`, '集会所ロビー', '行事', 1),
  practiceEvent(4, `クリーン活動${lastYearMonth.slice(0, 4)}`, `${lastYearMonth}-26T09:00`, `${lastYearMonth}-26T10:30`, '中央広場', '清掃', 1, '<div>軍手を持ってきてください。</div>'),
  practiceEvent(5, `もちつき大会${lastYearMonth.slice(0, 4)}`, `${lastYearMonth}-21T09:30`, `${lastYearMonth}-21T13:00`, '中央広場', '行事', 1),
];
let practiceEventId = practiceEvents.length;

/** 予定のカレンダーの API（workers/api/_koho-events.ts と同じ形。入力の確かめは画面の側だけ）。扱ったら true */
async function handleKohoEvents(req, res, path) {
  const match = /^\/koho\/events(?:\/(\d+))?$/.exec(path);
  if (!match) return false;
  const current = practiceEvents.find((e) => e.id === match[1]);
  if (match[1] && !current) {
    send(res, 409, { error: 'gone', messages: ['この予定は、もう消されています。画面を読み込み直してください'] });
  } else if (req.method === 'GET') {
    send(res, 200, {
      listUrl: 'https://example.cybozu.com/k/49/',
      events: practiceEvents,
      venues: ['集会所ホール', '集会所ロビー', '中央広場'],
      categories: ['行事', '会議', '清掃'],
      owners: PRACTICE_OWNERS,
      required: [],
    });
  } else if (req.method === 'DELETE') {
    practiceEvents = practiceEvents.filter((e) => e !== current);
    send(res, 200, { ok: true });
  } else {
    const input = (await readBody(req)) ?? {};
    const event = {
      ...input,
      id: current?.id ?? String(++practiceEventId),
      revision: String(Number(current?.revision ?? 0) + 1),
      owners: PRACTICE_OWNERS.filter((o) => input.owners.includes(o.code)),
      description: input.description?.replaceAll('\n', '<br>') ?? current?.description ?? '',
    };
    practiceEvents = [event, ...practiceEvents.filter((e) => e !== current)];
    send(res, current ? 200 : 201, { event });
  }
  return true;
}

function handleKoho(req, res, path) {
  if (path !== '/koho/links') return false;
  const app = (key, name, appId, where, note = '') => ({
    key, name, appId, where, note,
    listUrl: `https://example.cybozu.com/k/${appId}/`,
    addUrl: `https://example.cybozu.com/k/${appId}/edit`,
  });
  send(res, 200, {
    me: { code: 'practice-clerk', name: PRACTICE_NAME },
    kintone: [
      app('announcements', 'お知らせ', '53', '組合員専用ページのトップと「お知らせ」に、日付の新しい順に出ます', '「公開」にしたものだけが出ます（「準備中」のあいだは出ません）'),
      app('circulars', '回覧板・配布資料', '54', '組合員専用ページの「回覧板・配布資料」に出ます'),
      app('events', 'イベント', '49', '組合員専用ページの「イベント情報」に出ます'),
      app('greenwellness', 'グリーンウェルネス', '51', '組合員専用ページの「グリーンウェルネス」に出ます'),
      app('minutes', '会議情報', '48', '組合員専用ページの「会議情報」に、議事録として出ます'),
      app('applications', '届出・申請書', '56', '組合員専用ページの「各種申請」に、ダウンロードできる様式として出ます', '「公開」にしたものだけが出ます（「非公開」は出ません）'),
      app('history', '団地の歴史', '60', '団地のあゆみ・修繕の履歴として、だれでも見られるページに出ます'),
      app('places', '周辺施設', '61', 'だれでも見られる「周辺施設」のページに出ます', 'Google の情報から毎月自動で更新されます。手で直した内容は、次の更新で書き換わることがあります'),
    ],
    microcms: {
      url: 'https://example.microcms.io/apis/contents',
      items: [
        { name: 'トップの写真', where: 'ホームのいちばん上の写真' },
        { name: '共有施設・サービス', where: '「共有施設・サービス」のページ' },
      ],
    },
  });
  return true;
}

/** 台帳を更新する（POST /office/ledger/preview と POST /office/ledger） */
async function handleLedger(req, res, apply) {
  const input = (await readBody(req)) ?? {};
  if (apply && submitKeys.has(input.submitKey)) {
    return send(res, 200, { logId: submitKeys.get(input.submitKey), duplicate: true });
  }
  const { errors, unit } = checkLedgerInput(input);
  if (errors.length > 0) return send(res, 400, { error: 'invalid', messages: errors });
  const plan = planLedger(input, unit);
  if (!apply) return send(res, 200, plan);

  const id = String(logs.length + 1);
  const oldOwner = unit.owner;
  const newDisplay =
    input.type === '所有者の登録' ? `${unit.name}${practiceName(input.newName)}` : practiceDisplay(unit, input);
  logs.push({
    id,
    type: input.type,
    status: '反映済み',
    propertyName: unit.name,
    oldMember: oldOwner?.display ?? '',
    newName: practiceName(input.newName),
    newLogin: input.newLogin ?? '',
    switchDate: input.switchDate ?? '',
    transferDate: input.transferDate ?? '',
    enteredBy: `${PRACTICE_NAME}（practice-clerk）`,
    enteredAt: new Date().toISOString(),
    canceledBy: '',
    canceledAt: '',
    restore: { unit: unit.name, owner: oldOwner },
  });
  if (input.type === '名義変更') {
    (PAST_OWNERS[unit.name] ??= []).push({ ...oldOwner, endDate: previousDay(input.switchDate) });
  }
  unit.owner =
    input.type === '名義変更' || input.type === '所有者の登録'
      ? { display: newDisplay, userCode: input.newLogin, startDate: input.switchDate }
      : { ...oldOwner, display: newDisplay };
  submitKeys.set(input.submitKey, id);
  console.log(`[練習] 記録番号 ${id}: ${input.type}を台帳に反映しました（${unit.name}）`);
  return send(res, 201, { logId: id, duplicate: false, summary: plan.summary, notices: plan.notices });
}

/** 所有状況・駐車場の契約の登録・更新（POST /office/records/preview と POST /office/records）。決まりは本物の主なものだけ */
function planRecord(input) {
  const today = todayJst();
  const thisMonth = today.slice(0, 7);
  const earliest = `${thisMonth}-01`;
  const tooEarly = `${Number(thisMonth.slice(0, 4))}年${Number(thisMonth.slice(5, 7))}月より前の期間は、ここでは変えられません（請求を締めた月を変えないため）。管理者に頼んでください`;
  const unit = UNITS.find((u) => u.name === input.propertyName);
  if (!unit) return { errors: ['お部屋を選び直してください'] };
  const lastDay = (month) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  };
  const yen = (n) => `${Number(n).toLocaleString('ja-JP')} 円`;
  const monthJa = (month) => `${Number(month.slice(0, 4))}年${Number(month.slice(5, 7))}月`;
  const fee = Number(input.fee);
  const badFee = !Number.isInteger(fee) || fee < 0 || fee > 100000;
  const accountant = '今月分の請求をすでに作っていたら、今月分は手で直してください';

  if (input.type === '駐車場の登録') {
    if (!unit.owner) return { errors: ['このお部屋には、いま所有している組合員が登録されていません'] };
    if (!input.startMonth || input.startMonth < thisMonth) return { errors: [tooEarly] };
    if (badFee) return { errors: ['月額は 0 から 100000 までの整数（円）で入れてください'] };
    const start = `${input.startMonth}-01`;
    const member = unit.owner.display;
    return {
      summary: [`${member} 様の駐車場の契約を、${formatJapaneseDate(start)} から（終了日なし）、月額 ${yen(fee)} で登録します`],
      warnings: [],
      notices: [`会計担当へ: ${member} 様の駐車場代（月額 ${yen(fee)}）が ${monthJa(input.startMonth)}分から請求に入ります`],
      apply: () => {
        const id = String(PARKINGS.length + 1);
        PARKINGS.push({ id, member, userCode: unit.owner.userCode, startDate: start, endDate: null, fee, status: '有効' });
        return () => {
          const p = PARKINGS.find((x) => x.id === id);
          p.status = '無効';
          p.endDate = previousDay(start);
        };
      },
      member,
    };
  }

  if (input.type === '所有期間の変更') {
    const list = practiceOwnerships(unit);
    const target = list.find((o) => o.id === input.ownershipId);
    if (!target) return { errors: ['この住戸の所有の記録が見つかりません'] };
    const end = input.endDate || null;
    if (!input.startDate) return { errors: ['開始日を入れてください'] };
    if (end && end < input.startDate) return { errors: ['終了日は、開始日と同じ日か、それより後にしてください'] };
    if (input.startDate === target.startDate && end === target.endDate) return { errors: ['期間が変わっていません'] };
    if (input.startDate !== target.startDate && (target.startDate < earliest || input.startDate < earliest)) return { errors: [tooEarly] };
    if (end !== target.endDate && ((target.endDate && target.endDate < earliest) || (end && end < earliest))) return { errors: [tooEarly] };
    const overlap = list.find(
      (o) => o.id !== target.id && (!o.endDate || input.startDate <= o.endDate) && (!end || o.startDate <= end)
    );
    if (overlap) return { errors: [`${overlap.member} 様の所有と期間が重なります`] };
    const status = end && end < today ? '譲渡済' : input.startDate > today ? '所有前' : '所有中';
    const period = (s, e) => `${formatJapaneseDate(s)} 〜${e ? ` ${formatJapaneseDate(e)}` : '（続く）'}`;
    return {
      summary: [`${target.member} 様の所有の期間を、${period(target.startDate, target.endDate)} から ${period(input.startDate, end)} に変えます`],
      warnings: [],
      notices: [`会計担当へ: ${target.member} 様の管理費・修繕積立費の請求の期間が変わります。${accountant}`],
      apply: () => {
        const before = OWNERSHIP_OVERRIDES.get(target.member);
        OWNERSHIP_OVERRIDES.set(target.member, { startDate: input.startDate, endDate: end, status });
        return () => (before ? OWNERSHIP_OVERRIDES.set(target.member, before) : OWNERSHIP_OVERRIDES.delete(target.member));
      },
      member: target.member,
    };
  }

  const parking = PARKINGS.find((p) => p.id === input.parkingId);
  if (!parking || parking.status === '無効') return { errors: ['この住戸の駐車場の契約が見つかりません'] };
  const restore = { ...parking };
  const undo = () => Object.assign(parking, restore);
  if (input.type === '駐車場の終了') {
    if (!input.endMonth || input.endMonth < thisMonth) return { errors: [tooEarly] };
    const end = lastDay(input.endMonth);
    if (end < parking.startDate) return { errors: ['終了の月は、契約の開始より後にしてください'] };
    return {
      summary: [`${parking.member} 様の駐車場の契約を、${formatJapaneseDate(end)} で終えます`],
      warnings: [],
      notices: [`会計担当へ: ${parking.member} 様の駐車場代は ${monthJa(input.endMonth)}分までで、請求から外れます`],
      apply: () => {
        parking.endDate = end;
        return undo;
      },
      member: parking.member,
    };
  }
  if (badFee) return { errors: ['月額は 0 から 100000 までの整数（円）で入れてください'] };
  const start = parking.startDate.slice(0, 7) === input.startMonth ? parking.startDate : `${input.startMonth}-01`;
  const end = input.endMonth ? (parking.endDate?.slice(0, 7) === input.endMonth ? parking.endDate : lastDay(input.endMonth)) : null;
  const lines = [];
  if (start !== parking.startDate) {
    if (parking.startDate < earliest || start < earliest) return { errors: [tooEarly] };
    lines.push(`開始日を ${formatJapaneseDate(start)} に`);
  }
  if (end !== parking.endDate) {
    if (end && end < earliest) return { errors: [tooEarly] };
    lines.push(end ? `終了日を ${formatJapaneseDate(end)} に` : '終了日を消して、続く契約に');
  }
  if (fee !== parking.fee) lines.push(`月額を ${yen(parking.fee)} から ${yen(fee)} に`);
  if (lines.length === 0) return { errors: ['変えるところがありません'] };
  return {
    summary: [`${parking.member} 様の駐車場の契約の、${lines.join('、')}変えます`],
    warnings: [],
    notices: [`会計担当へ: ${parking.member} 様の駐車場代の請求が変わります（${lines.join('、')}）。${accountant}`],
    apply: () => {
      Object.assign(parking, { startDate: start, endDate: end, fee });
      return undo;
    },
    member: parking.member,
  };
}

async function handleRecords(req, res, apply) {
  const input = (await readBody(req)) ?? {};
  if (apply && submitKeys.has(input.submitKey)) {
    return send(res, 200, { logId: submitKeys.get(input.submitKey), duplicate: true });
  }
  const plan = planRecord(input);
  if (plan.errors) return send(res, 400, { error: 'invalid', messages: plan.errors });
  const { summary, warnings, notices } = plan;
  if (!apply) return send(res, 200, { summary, warnings, notices, proration: null });
  const id = String(logs.length + 1);
  const undo = plan.apply();
  logs.push({
    id,
    type: input.type,
    status: '反映済み',
    propertyName: input.propertyName,
    oldMember: plan.member,
    newName: '',
    newLogin: '',
    switchDate: '',
    transferDate: '',
    enteredBy: `${PRACTICE_NAME}（practice-clerk）`,
    enteredAt: new Date().toISOString(),
    canceledBy: '',
    canceledAt: '',
    detail: summary,
    restore: { undo },
  });
  submitKeys.set(input.submitKey, id);
  console.log(`[練習] 記録番号 ${id}: ${input.type}を台帳に反映しました（${input.propertyName}）`);
  return send(res, 201, { logId: id, duplicate: false, summary, notices });
}

/** 取り消し（POST /office/ledger/logs/:id/cancel）。本物と同じく、今日・反映済みのものだけ */
function handleCancel(res, id) {
  const log = logs.find((l) => l.id === id);
  if (!log) return send(res, 404, { error: 'Not found' });
  if (log.status !== '反映済み') {
    return send(res, 400, { error: 'invalid', messages: ['この更新は、もう取り消されています'] });
  }
  if (jstDateOf(log.enteredAt) !== todayJst()) {
    return send(res, 400, { error: 'invalid', messages: ['取り消せるのは、今日の更新だけです。管理者に頼んでください'] });
  }
  if (log.restore.undo) {
    log.restore.undo();
  } else {
    const unit = UNITS.find((u) => u.name === log.restore.unit);
    unit.owner = log.restore.owner;
    if (log.type === '名義変更') PAST_OWNERS[unit.name]?.pop();
  }
  log.status = '取り消し';
  log.canceledBy = `${PRACTICE_NAME}（practice-clerk）`;
  log.canceledAt = new Date().toISOString();
  console.log(`[練習] 記録番号 ${id} を取り消しました`);
  return send(res, 200, { ok: true });
}

/** 事務員専用ページの API（workers/api/office.ts と同じ形）。扱ったら true */
async function handleOffice(req, res, url, path) {
  if (path === '/office/me') {
    send(res, 200, { code: 'practice-clerk', name: PRACTICE_NAME });
    return true;
  }
  if (path === '/office/units') {
    send(res, 200, { date: todayJst(), units: UNITS });
    return true;
  }
  const unitMatch = /^\/office\/units\/([^/]+)$/.exec(path);
  if (unitMatch && req.method === 'GET') {
    const unit = UNITS.find((u) => u.name === unitMatch[1]);
    if (!unit) send(res, 404, { error: 'Not found' });
    else send(res, 200, unitDetail(unit));
    return true;
  }
  if (path === '/office/dues' && req.method === 'GET') {
    send(res, 200, practiceDues());
    return true;
  }
  if (path === '/office/parking' && req.method === 'GET') {
    const date = todayJst();
    const parkings = PARKINGS.map((p) => parkingView(p, date)).toSorted(
      (a, b) =>
        a.propertyName.localeCompare(b.propertyName, 'ja', { numeric: true }) ||
        (b.startDate ?? '').localeCompare(a.startDate ?? '')
    );
    send(res, 200, { date, available: true, parkings });
    return true;
  }
  if ((path === '/office/records/preview' || path === '/office/records') && req.method === 'POST') {
    await handleRecords(req, res, path === '/office/records');
    return true;
  }
  if ((path === '/office/ledger/preview' || path === '/office/ledger') && req.method === 'POST') {
    await handleLedger(req, res, path === '/office/ledger');
    return true;
  }
  if (path === '/office/ledger/logs' && req.method === 'GET') {
    const date = url.searchParams.get('date') ?? todayJst();
    // restore は練習用の中身なので返さない
    const view = logs.filter((l) => jstDateOf(l.enteredAt) === date).map(({ restore, ...rest }) => rest);
    send(res, 200, { date, logs: view.toReversed() });
    return true;
  }
  const match = /^\/office\/ledger\/logs\/(\d+)\/cancel$/.exec(path);
  if (match && req.method === 'POST') {
    handleCancel(res, match[1]);
    return true;
  }
  return false;
}

// ---- 引落の状況（今月は結果待ち、前の月までは結果が入っている形。数字も住戸も架空） ----

function practiceDues() {
  const today = todayJst();
  const monthAgo = (n) => {
    const total = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 - n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  };
  // [何か月前か, まだ入金がない額, まだ入金がない戸数, 引落が終わった時点の戸数（1 か月分・2 か月分・3 か月分以上）]
  const past = [
    [12, 0, 0, 4, 0, 0],
    [11, 0, 0, 5, 1, 0],
    [10, 0, 0, 3, 1, 0],
    [9, 0, 0, 4, 0, 0],
    [8, 0, 0, 6, 0, 0],
    [7, 0, 0, 4, 1, 0],
    [6, 0, 0, 4, 0, 0],
    [5, 28500, 1, 5, 0, 0],
    [4, 28500, 1, 4, 2, 0],
    [3, 51500, 2, 4, 1, 1],
    [2, 80000, 3, 5, 1, 1],
    [1, 206000, 8, 5, 1, 2],
  ];
  const billed = 12650000;
  const month = (n, unpaid, unpaidCount, hasResult) => ({
    month: monthAgo(n),
    count: 500,
    billed,
    createdOn: `${monthAgo(n)}-05`,
    hasResult,
    transferDate: hasResult ? `${monthAgo(n)}-28` : null,
    paid: hasResult ? billed - unpaid : 0,
    transferCount: hasResult ? 497 - unpaidCount : 0,
    counterCount: hasResult ? 3 : 0,
    unpaidCount: hasResult ? unpaidCount : 500,
    unpaid: hasResult ? unpaid : billed,
  });
  const unit = (propertyName, fullName, count, fee, result) => ({
    key: propertyName,
    propertyName,
    member: `${propertyName}${fullName}`,
    fullName,
    months: Array.from({ length: count }, (_, i) => monthAgo(count - i)),
    amount: fee * count,
    result,
  });
  return {
    available: true,
    currentMonth: today.slice(0, 7),
    months: [...past.map(([n, unpaid, count]) => month(n, unpaid, count, true)), month(0, 0, 0, false)],
    unpaid: [
      unit('03-201', '見本 一郎', 5, 28500, '資金不足'),
      unit('12-104', '見本 二郎', 3, 23000, '取引なし'),
      unit('07-302', '見本 三郎', 2, 28500, '資金不足'),
      unit('01-402', '見本 四郎', 1, 28500, '資金不足'),
      unit('05-103', '見本 五郎', 1, 23000, '資金不足'),
      unit('08-501', '見本 六郎', 1, 23000, ''),
      unit('10-203', '見本 七郎', 1, 28500, '資金不足'),
      unit('15-304', '見本 八郎', 1, 23000, '資金不足'),
    ],
    trend: past.map(([n, , , one, two, threeOrMore]) => ({ month: monthAgo(n), one, two, threeOrMore })),
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, MOCK_URL);
  const path = url.pathname.replace(/\/$/, '');
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (handleCommon(req, res, url, path) || handleKoho(req, res, path)) return;
  if (await handleKohoRequests(req, res, path)) return;
  if (await handleKohoEvents(req, res, path)) return;
  if (await handleKohoAnnouncements(req, res, path)) return;
  if (await handleOffice(req, res, url, path)) return;
  return send(res, 404, { error: 'Not found' });
});

server.listen(MOCK_PORT, () => {
  console.log(`練習用のサーバーを ${MOCK_URL} で起動しました（架空のデータ。止めると入力は消えます）`);

  const env = {
    ...process.env,
    NEXT_PUBLIC_AUTH_API_URL: MOCK_URL,
    NEXT_PUBLIC_ANNOUNCEMENTS_API_URL: MOCK_URL,
    NEXT_PUBLIC_CIRCULARS_API_URL: MOCK_URL,
    NEXT_PUBLIC_MINUTES_API_URL: MOCK_URL,
    NEXT_PUBLIC_OPS_API_URL: MOCK_URL,
    NEXT_PUBLIC_OFFICE_API_URL: MOCK_URL,
    NEXT_PUBLIC_KOHO_API_URL: MOCK_URL,
    // kintone のログアウトの画面は開かない
    NEXT_PUBLIC_KINTONE_LOGOUT_URL: '',
  };
  // PATH から npx を探さず、いま動いている Node でこのリポジトリの Next.js を直接起動する
  const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
  const site = spawn(process.execPath, [nextBin, 'dev', '-p', String(SITE_PORT)], {
    env,
    stdio: 'inherit',
  });
  console.log(
    `\n画面の起動を待って、ブラウザで http://localhost:${SITE_PORT}/ops/office/（事務員のページ）か http://localhost:${SITE_PORT}/ops/koho/（広報委員のページ）を開いてください。止めるときは Ctrl + C\n`
  );
  const stop = () => {
    site.kill();
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  site.on('exit', (code) => {
    server.close();
    process.exit(code ?? 0);
  });
});
