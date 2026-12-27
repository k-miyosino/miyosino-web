'use client';

import { ReactNode, useEffect, useState } from 'react';
import {
  hasValidToken,
  redirectToLogin,
  silentRefresh,
} from '@/shared/utils/auth';

/**
 * ページを移ったときに、ログインの期限が切れていれば、ページを出す前に更新する。
 * 外枠（MemberShell）はページを移っても作り直されないので、開いたまま期限が切れることがある。
 * 期限内なら待たずにそのまま出す。ページごとに key を変えて使う（外枠がログインを確かめたあとにだけ置く）
 */
export default function MemberSessionGate({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [ready, setReady] = useState(hasValidToken);

  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    silentRefresh()
      .then((refreshed) => {
        if (cancelled) return;
        if (refreshed) setReady(true);
        else redirectToLogin();
      })
      .catch(() => {
        if (!cancelled) redirectToLogin();
      });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  if (!ready) {
    return (
      <p className="px-4 py-16 text-center text-base text-gray-600">
        ログインを確かめています...
      </p>
    );
  }
  return children;
}
