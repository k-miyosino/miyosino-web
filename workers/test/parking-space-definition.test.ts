/**
 * M_駐車場アプリの定義（workers/kintone/parking-space.json）が OFFICE.md 0-9-1-1 の表に合っていること、
 * 開発用の 118 を直すとき・本番を作るときの計算（scripts/_kintone-definition.mjs）
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import definition from '../kintone/parking-space.json';
import { planFieldChanges, toKintoneProperties } from '../scripts/_kintone-definition.mjs';

interface FieldDefinition {
  type: string;
  code: string;
  label: string;
  required?: boolean;
  unique?: boolean;
  _既存?: boolean;
  options?: Record<string, { label: string; index: string }>;
  fields?: Record<string, FieldDefinition>;
  lookup?: { relatedApp: { app: string }; relatedKeyField: string };
}

const properties = definition.properties as unknown as Record<string, FieldDefinition>;

function optionsOf(code: string): string[] {
  return Object.entries(properties[code].options ?? {})
    .sort(([, a], [, b]) => Number(a.index) - Number(b.index))
    .map(([label]) => label);
}

/** OFFICE.md の「#### 0-9-1-1. M_駐車場」の最初の表から、フィールドコードを読み出す（テーブルの中のフィールドも含む） */
function codesInOfficeMd(): string[] {
  const text = readFileSync(join(__dirname, '..', '..', 'OFFICE.md'), 'utf8');
  const start = text.indexOf('#### 0-9-1-1. M_駐車場');
  expect(start).toBeGreaterThanOrEqual(0);
  const table = text.slice(start).split('\n\n').find((block) => block.startsWith('| フィールド')) ?? '';
  const codes: string[] = [];
  for (const line of table.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells.length < 5) continue;
    for (const match of `${cells[2]} ${cells[4]}`.matchAll(/`([a-z_]+)`/g)) codes.push(match[1]);
  }
  return codes;
}

/** 開発用の 118 の、直す前のフィールド（2026-12 に画面で確かめたもの。コードは定義と同じと仮定） */
const before = {
  レコード番号: { type: 'RECORD_NUMBER', code: 'レコード番号', label: 'レコード番号' },
  number: { type: 'SINGLE_LINE_TEXT', code: 'number', label: '番号' },
  区分: { type: 'DROP_DOWN', code: '区分', label: '区分' },
  price: { type: 'NUMBER', code: 'price', label: '料金' },
  // 118 の名前は、区分と番号をつなぐ自動計算だった（式は例）
  name: { type: 'SINGLE_LINE_TEXT', code: 'name', label: '名前', expression: '区分&"-"&number' },
};

describe('M_駐車場の定義', () => {
  it('キーとフィールドコードが同じ（テーブルの中も）', () => {
    for (const [key, field] of Object.entries(properties)) {
      expect(field.code).toBe(key);
      for (const [innerKey, inner] of Object.entries(field.fields ?? {})) expect(inner.code).toBe(innerKey);
    }
  });

  it('OFFICE.md 0-9-1-1 の表と同じフィールドを持つ', () => {
    const codes = [
      ...Object.keys(properties),
      ...Object.values(properties).flatMap((field) => Object.keys(field.fields ?? {})),
    ];
    expect(codes.sort()).toEqual(codesInOfficeMd().sort());
  });

  it('駐車場コードは必須・重複禁止（予約のルックアップのキー）', () => {
    expect(properties.code.required).toBe(true);
    expect(properties.code.unique).toBe(true);
  });

  it('区画は M_駐車区画の区画をルックアップする（アプリ ID は定義に書かない）', () => {
    expect(properties.section.lookup?.relatedKeyField).toBe('section');
    expect(properties.section.lookup?.relatedApp.app).toBe('');
  });

  it('ルックアップの並び順に、kintone の検索の言葉（order など）と同じフィールドコードを使わない', () => {
    // M_駐車区画の並び順のコードが order だったとき、kintone は「order asc」を Invalid sort format で受け付けなかった
    const sort = (properties.section.lookup as { sort?: string } | undefined)?.sort ?? '';
    expect(sort).toBe('section asc');
  });

  it('用途と利用の選択肢', () => {
    expect(optionsOf('usage')).toEqual(['契約', '来客用', '臨時', '事務所用']);
    expect(optionsOf('availability')).toEqual(['使用可', '使用停止', '廃止']);
  });

  it('前からあるのは番号・名前（料金は用途で決まるので持たない。Worker のコードの表）', () => {
    const existing = Object.values(properties).filter((field) => field._既存).map((field) => field.code);
    expect(existing.sort()).toEqual(['name', 'number']);
    expect(Object.keys(properties)).not.toContain('price');
  });
});

describe('kintone に送る形にする（toKintoneProperties）', () => {
  it('「_」で始まるキーを外し、ルックアップの参照先を入れる', () => {
    const sent = toKintoneProperties(definition.properties, '150');
    expect(JSON.stringify(sent)).not.toContain('"_');
    expect(sent.section.lookup).toMatchObject({ relatedApp: { app: '150' }, relatedKeyField: 'section' });
    // 定義そのものは書き換えない
    expect(properties.section.lookup?.relatedApp.app).toBe('');
  });

  it('ルックアップがあるのに参照先がなければ止める', () => {
    expect(() => toKintoneProperties(definition.properties, undefined)).toThrow('--lookup-app');
  });

  it('ルックアップのない定義は、参照先がなくてよい', () => {
    expect(() => toKintoneProperties({ note: { type: 'MULTI_LINE_TEXT', code: 'note' } }, undefined)).not.toThrow();
  });
});

describe('開発用の 118 を直す計画（planFieldChanges）', () => {
  it('足りないフィールドを足し、区分を消す。レコード番号は数えない', () => {
    expect(planFieldChanges(before, definition)).toEqual({
      add: ['section', 'code', 'usage', 'availability', 'periods', 'note'],
      remove: ['区分'],
      replace: [],
      clearExpression: ['name'],
      // 118 に前からある「料金」は定義にないが、消さずに残す（要らなければ kintone の画面で消す）
      extra: ['price'],
      errors: [],
    });
  });

  it('直したあとにもう一度実行しても、何もしない', () => {
    const after = Object.fromEntries(
      Object.entries(properties).map(([code, field]) => [code, { type: field.type, code, label: field.label }])
    );
    expect(planFieldChanges(after, definition)).toEqual({ add: [], remove: [], replace: [], clearExpression: [], extra: [], errors: [] });
  });

  it('前からあるフィールドのコードが違えば、足さずに止めて今のコードを知らせる', () => {
    const { number: _number, ...rest } = before;
    const current = { ...rest, 文字列__1行_: { type: 'SINGLE_LINE_TEXT', code: '文字列__1行_', label: '番号' } };
    const plan = planFieldChanges(current, definition);
    expect(plan.errors).toEqual([expect.stringContaining('文字列__1行_')]);
    expect(plan.add).not.toContain('number');
  });

  it('消すフィールドを使わない式は、そのまま残す', () => {
    const current = { ...before, name: { ...before.name, expression: 'number&"号"' } };
    expect(planFieldChanges(current, definition).clearExpression).toEqual([]);
  });

  it('同じコードで種類が違えば止める', () => {
    const current = { ...before, number: { type: 'NUMBER', code: 'number', label: '番号' } };
    expect(planFieldChanges(current, definition).errors).toEqual([expect.stringContaining('number')]);
  });

  it('名前が同じでも種類の違う「区分」や、定義にないフィールドは消さずに残す', () => {
    const current = {
      ...before,
      区分: { type: 'SINGLE_LINE_TEXT', code: '区分', label: '区分' },
      memo: { type: 'MULTI_LINE_TEXT', code: 'memo', label: 'メモ' },
    };
    const plan = planFieldChanges(current, definition);
    expect(plan.remove).toEqual([]);
    expect(plan.extra).toEqual(['区分', 'price', 'memo']);
    // 区分を消さないので、名前の式もそのまま
    expect(plan.clearExpression).toEqual([]);
  });
});

describe('M_駐車場に読み込む駐車場の CSV（kintone/parking-spaces.csv）', () => {
  const read = (file: string) =>
    readFileSync(join(__dirname, '..', 'kintone', file), 'utf8')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split(','));
  const [header, ...rows] = read('parking-spaces.csv');
  const column = (label: string) => header.indexOf(label);

  it('見出しは「レコードの開始行」と、フィールド・有効期間のテーブルの名前', () => {
    const labels = new Set<string>(['レコードの開始行']);
    for (const field of Object.values(properties)) {
      labels.add(field.label);
      for (const inner of Object.values(field.fields ?? {})) labels.add(inner.label);
    }
    for (const label of header) expect(labels).toContain(label);
    // テーブルの行が 1 つずつなので、どの行もレコードの開始
    expect(rows.every((row) => row.length === header.length && row[0] === '*')).toBe(true);
  });

  it('駐車場コードは「区画-番号」で重ならず、用途と利用は選択肢にあるもの', () => {
    const codes = rows.map((row) => row[column('駐車場コード')]);
    expect(new Set(codes).size).toBe(codes.length);
    for (const row of rows) {
      expect(row[column('駐車場コード')]).toBe(`${row[column('区画')]}-${row[column('番号')]}`);
      expect(optionsOf('usage')).toContain(row[column('用途')]);
      expect(optionsOf('availability')).toContain(row[column('利用')]);
    }
  });

  it('区画ごとの番号は、区画の CSV の備考の範囲（1〜N）と同じ。A 区画には事務所用の A・B がある', () => {
    const sections = read('parking-sections.csv').slice(1);
    for (const [section, , , , , , note] of sections) {
      const max = Number(/(\d+)〜(\d+)/.exec(note)?.[2]);
      const numbers = rows.filter((row) => row[column('区画')] === section).map((row) => row[column('番号')]);
      const expected = Array.from({ length: max }, (_, i) => String(i + 1));
      expect(numbers.filter((n) => /^\d+$/.test(n)), section).toEqual(expected);
    }
    const office = rows.filter((row) => row[column('用途')] === '事務所用').map((row) => row[column('駐車場コード')]);
    expect(office).toEqual(['A-A', 'A-B']);
    expect(rows).toHaveLength(444);
  });

  it('予約する駐車場（事務所用・臨時）には有効期間があり、契約にはない。料金の列はない', () => {
    for (const row of rows) {
      const usage = row[column('用途')];
      const period = [row[column('期間の名前')], row[column('開始日')], row[column('終了日')]];
      if (usage === '契約') {
        expect(period).toEqual(['', '', '']);
      } else {
        expect(period[1] <= period[2] && /^\d{4}-\d{2}-\d{2}$/.test(period[1])).toBe(true);
      }
    }
    expect(header).not.toContain('料金');
  });
});
