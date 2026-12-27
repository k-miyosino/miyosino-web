import { KohoKintoneApp } from '@/types/koho';

/**
 * 広報委員のページで、kintone のアプリを「何を直すか」で分ける（KOHO.md 4 章）。
 * - frequent: 組合員に知らせるもので、よく足すもの（トップに直接ボタンを出す）
 * - site: だれでも見られるホームページの中身（microCMS の写真・紹介文と同じ画面にまとめる）
 * - memberDocs: 組合員専用ページの資料で、あまり変えないもの
 * お知らせと予定は専用の画面（お知らせを出す・予定のカレンダー）があるので、どこにも入れず announcements・events に分ける。
 * 分け方は画面の側だけで決める（koho Worker が返すリンクの中身はそのまま使う）
 */

/** よく足すもの（並びはトップのカードの順） */
const FREQUENT_KEYS = ['circulars', 'minutes'];
/** ホームページの中身（公開ページ）として kintone で直すもの */
const SITE_KEYS = ['history', 'places'];

export interface GroupedKintoneApps {
  /** お知らせのアプリ（専用の画面から、一覧を開く（直す・消す）だけに使う） */
  announcements: KohoKintoneApp | null;
  /** イベントのアプリ（予定のカレンダーがまだ使えないときに、kintone を開くためだけに使う） */
  events: KohoKintoneApp | null;
  frequent: KohoKintoneApp[];
  site: KohoKintoneApp[];
  /** あまり変えない組合員向けの資料。知らないアプリ（あとから足したもの）もここに出し、見えなくならないようにする */
  memberDocs: KohoKintoneApp[];
}

export function groupKintoneApps(
  apps: readonly KohoKintoneApp[]
): GroupedKintoneApps {
  const byKeys = (keys: string[]) =>
    keys.flatMap((key) => apps.filter((app) => app.key === key));
  const known = new Set([
    'announcements',
    'events',
    ...FREQUENT_KEYS,
    ...SITE_KEYS,
  ]);
  return {
    announcements: apps.find((app) => app.key === 'announcements') ?? null,
    events: apps.find((app) => app.key === 'events') ?? null,
    frequent: byKeys(FREQUENT_KEYS),
    site: byKeys(SITE_KEYS),
    memberDocs: apps.filter((app) => !known.has(app.key)),
  };
}
