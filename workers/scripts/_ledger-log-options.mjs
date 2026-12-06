/**
 * 台帳の更新記録アプリの「手続き」（ドロップダウン）の選択肢を、定義（workers/kintone/ledger-log.json）に合わせるときの計算。
 * kintone に頼らないので、テストしやすいように分けている（workers/test/ledger-log-options.test.ts）
 */

/** 選択肢（{ ラベル: { label, index } }）を、index の順のラベルの並びにする */
export function optionLabels(options) {
  return Object.entries(options ?? {})
    .sort(([, a], [, b]) => Number(a.index) - Number(b.index))
    .map(([label]) => label);
}

/**
 * 今の選択肢に、定義にあって今ない選択肢を足す。
 * 並びは定義の順。定義にない今の選択肢は消さずに後ろに残す（その選択肢の記録が読めなくならないように）
 *
 * @returns {{ options: Record<string, { label: string; index: string }>, added: string[], extra: string[], changed: boolean }}
 */
export function mergeOptions(current, desired) {
  const now = optionLabels(current);
  const want = optionLabels(desired);
  const added = want.filter((label) => !now.includes(label));
  const extra = now.filter((label) => !want.includes(label));
  const order = [...want, ...extra];
  const options = Object.fromEntries(order.map((label, i) => [label, { label, index: String(i) }]));
  const changed = added.length > 0 || order.some((label, i) => now[i] !== label);
  return { options, added, extra, changed };
}

/**
 * テスト環境（preview）のフィールドが、運用環境と同じか。
 * 違えば、ほかの人がアプリの設定を変えている途中なので、反映すると一緒に反映されてしまう
 */
export function sameFields(preview, live) {
  return stableJson(preview ?? {}) === stableJson(live ?? {});
}

/** キーの並びによらない JSON（入れ子のオブジェクトもキーで並べる） */
function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}
