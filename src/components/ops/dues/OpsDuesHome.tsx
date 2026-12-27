'use client';

import { useEffect, useState } from 'react';
import {
  fetchOfficeDues,
  officeLoadErrorMessage,
} from '@/repositories/office/officeRepository';
import { OfficeDues } from '@/types/office';
import DuesBillingTab from './DuesBillingTab';
import DuesUnpaidTab from './DuesUnpaidTab';

type Tab = 'billing' | 'unpaid';

/**
 * 引落の状況（/ops/dues/。事務員だけ。OPS-PORTAL.md 2-2）。
 * 「請求・入金」（今月の進み具合・入金額・推移）と「未入金」（住戸ごとの一覧・数の動き）に分ける。
 * 請求アプリの T_請求を office Worker が集計して返す。ここから記録は変えない
 */
export default function OpsDuesHome() {
  const [data, setData] = useState<OfficeDues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('billing');

  useEffect(() => {
    let cancelled = false;
    fetchOfficeDues()
      .then((dues) => {
        if (!cancelled) setData(dues);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(
          officeLoadErrorMessage(
            e,
            '引落の状況を読み込めませんでした。時間をおいて、もう一度開いてください。'
          )
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p className="text-lg text-gray-600">読み込み中...</p>;
  if (!data.available) {
    return (
      <Notice>
        準備がまだできていません。請求の記録（T_請求）を読む設定を、システム管理の担当に頼んでください。
      </Notice>
    );
  }

  const tabs: readonly (readonly [Tab, string])[] = [
    ['billing', '請求・入金'],
    ['unpaid', `未入金（${data.unpaid.length}戸）`],
  ];
  return (
    <div className="flex flex-col gap-6 text-gray-900">
      <div
        role="group"
        aria-label="見るもの"
        className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200 p-1 md:max-w-xl"
      >
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-12 rounded-lg px-2 text-lg font-bold ${
              tab === id
                ? 'bg-white text-ops-strong shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'billing' ? (
        <DuesBillingTab dues={data} onOpenUnpaid={() => setTab('unpaid')} />
      ) : (
        <DuesUnpaidTab dues={data} />
      )}
    </div>
  );
}

function Notice({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
      {children}
    </p>
  );
}
