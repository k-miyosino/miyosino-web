import { KohoImportLog, KohoImportRun } from '@/types/koho';
import { PublishRow } from './publishStatus';

/** ダッシュボードの「確かめてほしいこと」の 1 つ */
export interface AttentionItem {
  id: string;
  title: string;
  detail: string;
  /** 直すところ。直せない役割の人には出さない（null） */
  href: string | null;
  /** kintone など、新しいタブで開くもの */
  external: boolean;
}

/** 1 日 1 回動くので、これより長く記録がなければ止まっているとみなす */
const STALE_HOURS = 36;

export function isStale(run: KohoImportRun, now: Date): boolean {
  return now.getTime() - new Date(run.runAt).getTime() > STALE_HOURS * 3600_000;
}

/** 自動登録がうまくいかなかった・止まっているとき */
export function importAttention(
  log: KohoImportLog,
  now: Date
): AttentionItem[] {
  const latest = log.runs[0];
  if (!latest) return [];
  const items: AttentionItem[] = [];
  if (latest.result !== '成功') {
    const count = latest.rejected + latest.failed;
    items.push({
      id: 'import-error',
      title:
        count > 0
          ? `自動登録で ${count} 件登録できませんでした`
          : '自動登録がうまくいきませんでした',
      detail: '理由は、下の「自動登録の結果」に出ています',
      href: log.listUrl,
      external: true,
    });
  }
  if (isStale(latest, now)) {
    items.push({
      id: 'import-stale',
      title: '自動登録が止まっているかもしれません',
      detail: '1 日以上、新しい記録がありません',
      href: log.listUrl,
      external: true,
    });
  }
  return items;
}

/** 発信のうち、まだ済んでいないもの（ファイルのない配布資料・議事録がまだの会議） */
export function publishAttention(
  kind: string,
  rows: readonly PublishRow[],
  href: string | null
): AttentionItem[] {
  return rows
    .filter((row) => row.pending)
    .map((row) => ({
      id: `${kind}-${row.id}`,
      title: `${kind}: ${row.note}`,
      detail: [row.title, row.date].filter(Boolean).join('・'),
      href,
      external: false,
    }));
}
