import { KohoImportLog } from '@/types/koho';
import { isStale } from './attention';
import { Loaded } from './useDashboardStatus';

function jstDateTime(value: string): string {
  return new Date(value).toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/**
 * 自動登録の結果: NAS のフォルダから配布資料・会議情報を kintone に登録するしくみ（miyosino-kintone-importer）が
 * 残した記録（kintone のアプリ 152）。最後の結果と、うまくいかなかった理由を出す
 */
export default function OpsImportStatus({
  data: log,
  message,
}: Readonly<Loaded<KohoImportLog>>) {
  if (message) return <Box>{message}</Box>;
  if (!log) return <Box>読み込み中...</Box>;
  const latest = log.runs[0];
  if (!latest) return <Box>まだ一度も動いていません</Box>;

  const ok = latest.result === '成功';
  const stale = isStale(latest, new Date());
  return (
    <div className="bg-white border border-slate-300 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={`rounded-full px-3 py-0.5 font-bold ${ok ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'}`}
        >
          {latest.result}
        </span>
        <span className="text-base text-gray-900">
          {jstDateTime(latest.runAt)}
        </span>
        <span className="text-base text-gray-700">
          登録 {latest.registered} 件・登録できなかった{' '}
          {latest.rejected + latest.failed} 件
        </span>
        <a
          href={log.listUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-base text-blue-700 underline"
        >
          これまでの記録を kintone で見る
        </a>
      </div>
      {stale && (
        <p className="text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
          1
          日以上、新しい記録がありません。自動登録を動かしているパソコンが止まっていないか確かめてください。
        </p>
      )}
      {latest.errors && (
        <p className="text-base text-red-900 bg-red-50 rounded-lg px-3 py-2 whitespace-pre-wrap break-words">
          {latest.errors}
        </p>
      )}
    </div>
  );
}

function Box({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <p className="bg-white border border-slate-300 rounded-2xl p-5 text-base text-gray-600">
      {children}
    </p>
  );
}
