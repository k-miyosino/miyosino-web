/**
 * 組合運用ページのボタン（OPS-PORTAL.md 3-2）。主な操作は塗り、ほかの操作は枠だけ。高さは 48px、色は仕事の色
 */
const BASE =
  'inline-flex items-center justify-center gap-2 min-h-12 px-5 rounded-xl text-lg font-bold';

export const PRIMARY_BUTTON = `${BASE} bg-ops hover:bg-ops-strong text-white`;
export const SECONDARY_BUTTON = `${BASE} border-2 border-ops bg-white text-ops-strong hover:bg-ops-soft`;
