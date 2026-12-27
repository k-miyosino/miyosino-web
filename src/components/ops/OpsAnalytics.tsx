'use client';

import { useEffect, useState } from 'react';
import OpsLookerStudioFrame from '@/components/member/ops/OpsLookerStudioFrame';
import { fetchOpsOverview } from '@/repositories/ops/opsRepository';

/**
 * アクセス解析（Looker Studio の埋め込み）。レポートの URL は ops Worker がシステム管理者にだけ返す。
 * レポートの共有が「特定のユーザー」なので、ほかの役割には出さない（出すときは OPS-PORTAL.md 2-4）
 */
export default function OpsAnalytics() {
  const [url, setUrl] = useState<string | null>(null);
  const [message, setMessage] = useState('読み込み中...');

  useEffect(() => {
    let cancelled = false;
    fetchOpsOverview()
      .then((overview) => {
        if (cancelled) return;
        setUrl(overview.lookerStudioEmbedUrl);
        setMessage('レポートがまだ設定されていません（OPS.md 3-3）');
      })
      .catch(() => {
        if (!cancelled) setMessage('読み込めませんでした');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (url) return <OpsLookerStudioFrame src={url} />;
  return (
    <p className="bg-white border border-slate-300 rounded-2xl p-5 text-base text-gray-600">
      {message}
    </p>
  );
}
