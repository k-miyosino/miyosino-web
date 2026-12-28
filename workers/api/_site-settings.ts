/**
 * サイト設定（kintone の「サイト設定」アプリ）を読む。機能の ON・OFF や、受け取り先などの選択をここに集める（SITE-SETTINGS.md）。
 *
 * - 1 つの設定が 1 レコード。設定キー（key）で探し、値（value）を使う
 * - 足すときは、下の SITE_SETTINGS に 1 つ書き、kintone の「値」の選択肢とレコードを足す
 * - 読めない・レコードがない・決めた値でないときは fallback を使う。機能を出すかどうかの設定は、fallback を OFF にする
 * - 変えたらすぐ効くように、毎回 kintone に読みに行く（ためておかない）
 * - トークンなどの秘密の値は、このアプリに入れない
 */

import { KintoneAccess, KintoneRecord, kintone, text } from './_koho-kintone';

interface Definition {
  key: string;
  values: readonly string[];
  fallback: string;
}

export const SITE_SETTINGS = {
  /** お知らせを LINE公式アカウントでも知らせる機能を使うか（LINE.md 11 章） */
  lineNotice: { key: 'line_notice', values: ['ON', 'OFF'], fallback: 'OFF' },
} as const satisfies Record<string, Definition>;

export type SiteSettingName = keyof typeof SITE_SETTINGS;
export type SiteSettings = {
  [K in SiteSettingName]: (typeof SITE_SETTINGS)[K]['values'][number];
};

/** サイト設定アプリの読み方。アプリ ID かトークンがまだなければ null（すべて fallback になる） */
export interface SiteSettingsSource extends KintoneAccess {
  appId: string;
}

/** kintone が返事をしないときに、画面を待たせ続けない */
const TIMEOUT_MS = 5000;

export function toSiteSettings(records: KintoneRecord[]): SiteSettings {
  const saved = new Map(records.map((record) => [text(record.key), text(record.value)]));
  const entries = Object.entries(SITE_SETTINGS).map(([name, { key, values, fallback }]: [string, Definition]) => {
    const value = saved.get(key);
    if (value !== undefined && values.includes(value)) return [name, value];
    console.error(`[SiteSettings] ${key}: ${value === undefined ? 'no record' : 'unexpected value'}. Using ${fallback}`);
    return [name, fallback];
  });
  return Object.fromEntries(entries) as SiteSettings;
}

export async function readSiteSettings(source: SiteSettingsSource | null): Promise<SiteSettings> {
  if (!source) return toSiteSettings([]);
  try {
    const params = new URLSearchParams({ app: source.appId, query: 'limit 500' });
    const { records } = await kintone<{ records: KintoneRecord[] }>(source, `records.json?${params}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return toSiteSettings(records);
  } catch (error) {
    console.error('[SiteSettings] read failed:', error);
    return toSiteSettings([]);
  }
}
