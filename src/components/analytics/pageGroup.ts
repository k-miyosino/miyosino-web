/**
 * アクセス解析で、公開ページと組合員専用ページを分けて見るための区分（GA4 のコンテンツ グループ。OPS.md 3-3）。
 * 名前を変えると、変える前の記録と別のグループになる
 */
export type PageGroup = '公開ページ' | '組合員専用ページ' | '組合運用ページ';

const isUnder = (path: string, parent: string) =>
  path === parent || path.startsWith(`${parent}/`);

/** pathname は usePathname の値（basePath なし） */
export function pageGroup(pathname: string): PageGroup {
  if (isUnder(pathname, '/ops')) return '組合運用ページ';
  // /auth はログインの戻り先（組合員だけが通る）
  if (isUnder(pathname, '/member') || isUnder(pathname, '/auth')) {
    return '組合員専用ページ';
  }
  return '公開ページ';
}
