/**
 * 台帳の更新記録アプリの「手続き」に選択肢を足すスクリプト（scripts/update-ledger-log-options.mjs）の計算
 */

import { describe, expect, it } from 'vitest';
import definition from '../kintone/ledger-log.json';
import { mergeOptions, optionLabels, sameFields } from '../scripts/_ledger-log-options.mjs';

function options(...labels: string[]) {
  return Object.fromEntries(labels.map((label, i) => [label, { label, index: String(i) }]));
}

const desired = definition.properties.type.options as Record<string, { label: string; index: string }>;

describe('mergeOptions', () => {
  it('名義変更・氏名の変更だけのアプリに、定義の残りを足す。並びは定義の順', () => {
    const result = mergeOptions(options('名義変更', '氏名の変更'), desired);
    expect(result.added).toEqual(['駐車場の登録', '駐車場の終了', '駐車場の変更', '所有期間の変更', '所有者の登録']);
    expect(result.changed).toBe(true);
    expect(optionLabels(result.options)).toEqual(optionLabels(desired));
    expect(result.options['駐車場の登録']).toEqual({ label: '駐車場の登録', index: '2' });
  });

  it('駐車場などの 4 つまで足したアプリには、「所有者の登録」だけを最後に足す（今ある並びは変えない）', () => {
    const result = mergeOptions(
      options('名義変更', '氏名の変更', '駐車場の登録', '駐車場の終了', '駐車場の変更', '所有期間の変更'),
      desired
    );
    expect(result.added).toEqual(['所有者の登録']);
    expect(result.options['所有者の登録']).toEqual({ label: '所有者の登録', index: '6' });
    expect(result.options['駐車場の登録'].index).toBe('2');
  });

  it('定義のとおりなら何もしない（何度実行してもよい）', () => {
    const result = mergeOptions(desired, desired);
    expect(result.changed).toBe(false);
    expect(result.added).toEqual([]);
  });

  it('定義にない選択肢は消さずに後ろに残す', () => {
    const result = mergeOptions(options('名義変更', '手で足した手続き', '氏名の変更'), options('名義変更', '氏名の変更', '駐車場の登録'));
    expect(result.extra).toEqual(['手で足した手続き']);
    expect(optionLabels(result.options)).toEqual(['名義変更', '氏名の変更', '駐車場の登録', '手で足した手続き']);
  });

  it('選択肢はそろっていて並びだけ違うときは、並びをそろえる（足すものはなし）', () => {
    const result = mergeOptions(options('氏名の変更', '名義変更'), options('名義変更', '氏名の変更'));
    expect(result.added).toEqual([]);
    expect(result.changed).toBe(true);
    expect(optionLabels(result.options)).toEqual(['名義変更', '氏名の変更']);
  });

  it('index は数として並べる（"10" は "2" より後）', () => {
    const current = { a: { label: 'a', index: '10' }, b: { label: 'b', index: '2' } };
    expect(optionLabels(current)).toEqual(['b', 'a']);
  });
});

describe('sameFields', () => {
  it('フィールドや中のキーの並びが違っても、中身が同じなら同じ', () => {
    expect(sameFields({ a: { type: 'X' }, b: { type: 'Y' } }, { b: { type: 'Y' }, a: { type: 'X' } })).toBe(true);
    expect(sameFields({ a: { type: 'X', label: 'L' } }, { a: { label: 'L', type: 'X' } })).toBe(true);
  });

  it('テスト環境だけに変更があれば違う', () => {
    expect(sameFields({ a: { type: 'X', label: '新' } }, { a: { type: 'X', label: '旧' } })).toBe(false);
    expect(sameFields({ a: { type: 'X' }, b: { type: 'Y' } }, { a: { type: 'X' } })).toBe(false);
  });
});
