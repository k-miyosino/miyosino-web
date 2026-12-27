/**
 * 駐車場の区画の中の配置（parkingLayout.ts）: 台帳の番号がすべて 1 回ずつあること、ますが重ならないこと
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PARKING_LAYOUTS } from './parkingLayout';

/** M_駐車場の見本（workers/kintone/parking-spaces.csv）の、区画ごとの番号。広場は配置図がないので除く */
function numbersBySection(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const lines = readFileSync('workers/kintone/parking-spaces.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1);
  for (const line of lines) {
    const [mark, , section, number] = line.split(',');
    if (mark !== '*' || section === '広場') continue;
    (result[section] ??= []).push(number);
  }
  return result;
}

describe('駐車場の区画の中の配置', () => {
  it('台帳のすべての番号が、1 回ずつある', () => {
    const expected = numbersBySection();
    const actual = Object.fromEntries(
      Object.entries(PARKING_LAYOUTS).map(([section, layout]) => [
        section,
        layout.slots.map((s) => s.number).toSorted(),
      ])
    );
    for (const numbers of Object.values(expected)) numbers.sort();
    expect(actual).toEqual(expected);
  });

  it.each(Object.entries(PARKING_LAYOUTS))(
    '区画 %s: ますが枠からはみ出さず、中心どうしが 1 台の幅より近くない',
    (_, layout) => {
      const { slots, width, height } = layout;
      for (const [i, a] of slots.entries()) {
        expect(a.cx).toBeGreaterThan(0);
        expect(a.cx).toBeLessThan(width);
        expect(a.cy).toBeGreaterThan(0);
        expect(a.cy).toBeLessThan(height);
        for (const b of slots.slice(i + 1)) {
          expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(42);
        }
      }
    }
  );
});
