/**
 * 広報ページのリンク集の中身（KOHO.md 4 章）。
 * ページの HTML はだれでも取得できるので、ここに書いて miyosino-koho が、使える役割の人にだけ返す。
 * アプリ ID は、ホームページの各 Worker（announcements.ts など）が読んでいるアプリと合わせる。
 */

import { OperationId } from '../../src/shared/permissions/opsOperations';

export interface KohoKintoneApp {
  key: string;
  name: string;
  appId: string;
  /** ホームページのどこに出るか（一文） */
  where: string;
  /** 公開・非公開の切り替え方などの注意（なければ空） */
  note: string;
  listUrl: string;
  addUrl: string;
}

export interface KohoMicrocms {
  url: string;
  /** microCMS で管理しているもの（カテゴリー）と、ホームページのどこに出るか */
  items: { name: string; where: string }[];
}

export interface KohoCatalogEnv {
  KINTONE_DOMAIN: string;
  KINTONE_APP_ID_HISTORY?: string;
  KINTONE_APP_ID_PLACES?: string;
  MICROCMS_SERVICE_DOMAIN?: string;
}

interface AppDefinition {
  key: string;
  /** このアプリを開ける操作（opsOperations.ts の表で、使える役割が決まる） */
  operation: OperationId;
  name: string;
  appId: string | undefined;
  where: string;
  note?: string;
}

/** kintone のアプリのうち、使える操作のもの（アプリ ID が分からないものは出さない） */
export function buildKintoneApps(
  env: KohoCatalogEnv,
  can: (operation: OperationId) => boolean
): KohoKintoneApp[] {
  const definitions: AppDefinition[] = [
    {
      key: 'announcements',
      operation: 'announcements',
      name: 'お知らせ',
      appId: '53',
      where: '組合員専用ページのトップと「お知らせ」に、日付の新しい順に出ます',
      note: '「公開」にしたものだけが出ます（「準備中」のあいだは出ません）',
    },
    {
      key: 'circulars',
      operation: 'circulars',
      name: '回覧板・配布資料',
      appId: '54',
      where: '組合員専用ページの「回覧板・配布資料」に出ます',
    },
    {
      key: 'events',
      operation: 'events',
      name: 'イベント',
      appId: '49',
      where: '組合員専用ページの「イベント情報」に出ます',
    },
    {
      key: 'greenwellness',
      operation: 'greenwellness',
      name: 'グリーンウェルネス',
      appId: '51',
      where: '組合員専用ページの「グリーンウェルネス」に出ます',
    },
    {
      key: 'minutes',
      operation: 'minutes',
      name: '会議情報',
      appId: '48',
      where: '組合員専用ページの「会議情報」に、議事録として出ます',
    },
    {
      key: 'applications',
      operation: 'applications',
      name: '届出・申請書',
      appId: '56',
      where: '組合員専用ページの「各種申請」に、ダウンロードできる様式として出ます',
      note: '「公開」にしたものだけが出ます（「非公開」は出ません）',
    },
    {
      key: 'history',
      operation: 'siteContent',
      name: '団地の歴史',
      appId: env.KINTONE_APP_ID_HISTORY,
      where: '団地のあゆみ・修繕の履歴として、だれでも見られるページに出ます',
    },
    {
      key: 'places',
      operation: 'siteContent',
      name: '周辺施設',
      appId: env.KINTONE_APP_ID_PLACES,
      where: 'だれでも見られる「周辺施設」のページに出ます',
      note: 'Google の情報から毎月自動で更新されます。手で直した内容は、次の更新で書き換わることがあります',
    },
  ];

  return definitions
    .filter((d) => can(d.operation))
    .filter((d): d is AppDefinition & { appId: string } => /^\d+$/.test(d.appId ?? ''))
    .map((d) => ({
      key: d.key,
      name: d.name,
      appId: d.appId,
      where: d.where,
      note: d.note ?? '',
      listUrl: `https://${env.KINTONE_DOMAIN}/k/${d.appId}/`,
      addUrl: `https://${env.KINTONE_DOMAIN}/k/${d.appId}/edit`,
    }));
}

/** microCMS（ホームページの「contents」API。カテゴリーで出し分けている） */
export function buildMicrocms(env: KohoCatalogEnv): KohoMicrocms {
  const service = env.MICROCMS_SERVICE_DOMAIN || 'k-miyoshino';
  return {
    url: `https://${service}.microcms.io/apis/contents`,
    items: [
      { name: 'トップの写真', where: 'ホームのいちばん上の写真' },
      { name: '季節の写真', where: '「特徴」のページの季節の写真' },
      { name: 'コミュニティ活動', where: '「コミュニティ」のページの「自治会活動」の紹介' },
      {
        name: 'サークル（スポーツ・文化）',
        where: 'いまはホームページに出していない（microCMS にデータはあるが、ページの表示を止めている）',
      },
      { name: '共有施設・サービス', where: '「共有施設・サービス」のページ' },
    ],
  };
}
