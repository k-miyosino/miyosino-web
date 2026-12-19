/**
 * M_駐車区画アプリの定義（workers/kintone/parking-section.json）が、OFFICE.md 0-9-1 の表に合っていること。
 * アプリは定義から作る（workers/scripts/create-kintone-apps.mjs --definition parking-section.json）ので、
 * 表と定義がずれると、Worker が読むフィールドコードと kintone が食い違う
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import definition from '../kintone/parking-section.json';

interface FieldDefinition {
  type: string;
  code: string;
  required?: boolean;
  unique?: boolean;
}

const properties = definition.properties as Record<string, FieldDefinition>;

/** OFFICE.md の「#### 0-9-1. M_駐車区画」の表から、フィールドコードを読み出す */
function codesInOfficeMd(): string[] {
  const text = readFileSync(join(__dirname, '..', '..', 'OFFICE.md'), 'utf8');
  const start = text.indexOf('#### 0-9-1. M_駐車区画');
  const end = text.indexOf('\n#### ', start + 1);
  expect(start).toBeGreaterThanOrEqual(0);
  const section = text.slice(start, end);
  const codes: string[] = [];
  for (const line of section.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells.length < 4) continue;
    for (const match of cells[2].matchAll(/`([a-z_]+)`/g)) codes.push(match[1]);
  }
  return codes;
}

describe('M_駐車区画の定義', () => {
  it('キーとフィールドコードが同じ', () => {
    for (const [key, field] of Object.entries(properties)) expect(field.code).toBe(key);
  });

  it('OFFICE.md 0-9-1 の表と同じフィールドを持つ', () => {
    expect(Object.keys(properties).sort()).toEqual(codesInOfficeMd().sort());
  });

  it('区画は必須・重複禁止（M_駐車場のルックアップのキーになる）', () => {
    expect(properties.section.type).toBe('SINGLE_LINE_TEXT');
    expect(properties.section.required).toBe(true);
    expect(properties.section.unique).toBe(true);
  });

  it('地図の位置と並び順は数値', () => {
    for (const code of ['sort_order', 'map_x', 'map_y', 'map_w', 'map_h']) {
      expect(properties[code].type).toBe('NUMBER');
    }
  });

  it('並び順のコードに、kintone の検索の言葉（order）を使わない', () => {
    // kintone はルックアップの並び「order asc」を Invalid sort format で受け付けなかった。Worker の「order by」でも同じになる
    expect(Object.keys(properties)).not.toContain('order');
  });

  it('事務員は閲覧だけ。削除はだれにもさせない', () => {
    const { clerkGroup, adminGroup } = definition.rights;
    expect(clerkGroup.recordViewable).toBe(true);
    expect(clerkGroup.recordAddable || clerkGroup.recordEditable || clerkGroup.appEditable).toBe(false);
    expect(clerkGroup.recordDeletable).toBe(false);
    expect(adminGroup.recordDeletable).toBe(false);
  });

  it('区画の CSV（kintone/parking-sections.csv）の見出しがフィールドの名前と同じで、区画が重ならない', () => {
    const csv = readFileSync(join(__dirname, '..', 'kintone', 'parking-sections.csv'), 'utf8').replace(/^\uFEFF/, '');
    const [header, ...rows] = csv.trim().split(/\r?\n/).map((line) => line.split(','));
    expect(header).toEqual(Object.values(properties).map((field) => (field as { label: string }).label));
    const sections = rows.map((row) => row[0]);
    expect(new Set(sections).size).toBe(sections.length);
    expect(sections).toEqual([...'ABCDEFGHIJKLMN', '広場']);
  });

  it('作ったあとに設定するシークレットの名前を持つ', () => {
    expect(definition.secret).toBe('KINTONE_APP_ID_PARKING_SECTION');
  });
});
