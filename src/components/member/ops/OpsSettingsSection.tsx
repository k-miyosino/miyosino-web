import { OpsPlace, OpsSetting } from '@/types/ops';

const ROW_GRID =
  'lg:grid lg:grid-cols-[minmax(0,15rem)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,8rem)] lg:items-start';

/** 設定する場所を、場所の種類ごとにまとめる */
function groupPlaces(
  places: OpsPlace[]
): { place: string; items: OpsPlace[] }[] {
  const groups = new Map<string, OpsPlace[]>();
  for (const item of places) {
    groups.set(item.place, [...(groups.get(item.place) ?? []), item]);
  }
  return [...groups].map(([place, items]) => ({ place, items }));
}

/**
 * 設定値の一覧（運用ダッシュボードの秘密情報タブ）。アプリ ID・ドメインなど、秘密ではないが
 * Worker・GitHub に設定するもの。値が分かっているもの（本番・開発用のアプリ ID）は値も出す
 */
export default function OpsSettingsSection({
  settings,
}: Readonly<{ settings: OpsSetting[] }>) {
  return (
    <div className="bg-white rounded-2xl border border-slate-300 overflow-hidden">
      <div
        className={`hidden ${ROW_GRID} gap-3 px-4 py-2 bg-gray-50 border-b border-gray-200 text-sm font-medium text-gray-500`}
      >
        <span>名前</span>
        <span>用途</span>
        <span>設定する場所</span>
        <span>値</span>
      </div>
      <ul className="divide-y divide-gray-100">
        {settings.map((setting) => (
          <li
            key={setting.id}
            className={`px-4 py-3 flex flex-col gap-1.5 lg:gap-3 ${ROW_GRID}`}
          >
            <p className="font-mono text-base font-semibold text-gray-900 break-words">
              {setting.name}
            </p>
            <p className="text-base text-gray-700">
              <span className="lg:hidden text-sm text-gray-500">用途：</span>
              {setting.purpose}
            </p>
            <ul className="flex flex-wrap gap-1">
              {groupPlaces(setting.registeredIn).map(({ place, items }) => (
                <li key={place} className="w-full">
                  <p className="text-sm text-gray-500">{place}</p>
                  <div className="flex flex-wrap gap-1">
                    {items.map((item) =>
                      item.url ? (
                        <a
                          key={item.label}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm px-2 py-0.5 rounded bg-blue-50 text-blue-800 underline hover:bg-blue-100 break-words"
                        >
                          {item.label}
                        </a>
                      ) : (
                        <span
                          key={item.label}
                          className="text-sm px-2 py-0.5 rounded bg-slate-100 text-slate-700 break-words"
                        >
                          {item.label}
                        </span>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-base text-gray-700">
              <span className="lg:hidden text-sm text-gray-500">値：</span>
              {setting.values && setting.values.length > 0
                ? setting.values.map((v) => `${v.label} ${v.value}`).join('・')
                : '—'}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
