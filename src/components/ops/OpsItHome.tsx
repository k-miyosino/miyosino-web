'use client';

import { useEffect, useState } from 'react';
import OpsDashboard from '@/components/member/ops/OpsDashboard';

/**
 * システム管理（/ops/it/。以前のIT委員のページ）。仕事ごとにタブで切り替える（OPS-PORTAL.md 2 章）。
 * - ホームページの運用: 以前の運用ダッシュボード。中のタブ（概要・定期タスクなど）はそのまま
 * - kintone の管理: 組合員の入居・退去などに合わせた kintone のユーザーの登録・変更（これから作る）
 * - 組合費収納管理アプリ: 証明書の更新などの定期タスク・秘密情報・ソースコード・構成の説明（これから作る）
 * 開いたタブは URL の #（#kintone・#dues）に残す。ホームページの運用の中のタブ（#tasks など）は、そのまま運用の中で使う
 */
export const IT_SECTIONS = [
  { id: 'site', label: 'ホームページの運用' },
  { id: 'kintone', label: 'kintone の管理' },
  { id: 'dues', label: '組合費収納管理アプリ' },
] as const;
export type ItSectionId = (typeof IT_SECTIONS)[number]['id'];

/** URL の # から開く節を決める。運用の中のタブ（#tasks など）や知らない値は「ホームページの運用」 */
export function sectionFromHash(hash: string): ItSectionId {
  const id = hash.replace(/^#/, '');
  return id === 'kintone' || id === 'dues' ? id : 'site';
}

export default function OpsItHome() {
  const [section, setSection] = useState<ItSectionId>('site');

  useEffect(() => {
    const sync = () => setSection(sectionFromHash(window.location.hash));
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const select = (id: ItSectionId) => {
    setSection(id);
    const { pathname, search } = window.location;
    window.history.replaceState(
      null,
      '',
      id === 'site' ? `${pathname}${search}` : `#${id}`
    );
  };

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="システム管理の仕事"
        className="flex flex-wrap gap-2 rounded-xl bg-slate-200/70 p-1.5"
      >
        {IT_SECTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`ops-it-tab-${id}`}
            aria-selected={section === id}
            aria-controls={`ops-it-panel-${id}`}
            onClick={() => select(id)}
            className={`min-h-11 rounded-lg px-4 text-base font-bold transition-colors ${
              section === id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ホームページの運用は、ほかのタブを開いても消さない（戻ったときに読み直さない） */}
      <div
        id="ops-it-panel-site"
        role="tabpanel"
        aria-labelledby="ops-it-tab-site"
        hidden={section !== 'site'}
      >
        <OpsDashboard />
      </div>
      {section === 'kintone' && (
        <ComingSoon
          id="kintone"
          lead="組合員の入居・退去や、住戸の持ち主が変わったときに、kintone のユーザーを登録・変更します。"
          items={[
            '新しい組合員の kintone のユーザーを登録する',
            '住戸を持った・手放した組合員の、ユーザーの情報（所属・グループ）を変える',
            '退去した組合員のユーザーを止める',
            '事務員が台帳に登録・変更した内容と、kintone のユーザーを突き合わせる',
          ]}
        />
      )}
      {section === 'dues' && (
        <ComingSoon
          id="dues"
          lead="組合費の請求・収納を管理するアプリの、運用に必要な情報をまとめます。"
          items={[
            '定期タスク（証明書の更新など）と、次の期限',
            '秘密情報（どこに何を置いているか、いつ入れ替えるか）',
            'ソースコードの管理（リポジトリ・ブランチ・公開のしかた）',
            '構成の説明（使っている kintone のアプリ・サービスと、そのつながり）',
          ]}
        />
      )}
    </div>
  );
}

/** これから作る節。何をする予定かだけを出す */
function ComingSoon({
  id,
  lead,
  items,
}: Readonly<{ id: ItSectionId; lead: string; items: string[] }>) {
  return (
    <div
      id={`ops-it-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`ops-it-tab-${id}`}
      className="rounded-2xl border border-slate-300 bg-white p-6 space-y-4"
    >
      <p className="text-base text-gray-800">{lead}</p>
      <div>
        <p className="text-sm font-bold text-gray-600">ここに置く予定のもの</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-base text-gray-800">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <p className="inline-block rounded-lg bg-gray-100 px-3 py-1 text-sm text-gray-700">
        準備中です
      </p>
    </div>
  );
}
