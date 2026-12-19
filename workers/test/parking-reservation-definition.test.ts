/**
 * 駐車場予約アプリの定義（workers/kintone/parking-reservation.json）が OFFICE.md 0-9-2 の表に合っていること。
 * アプリは定義から作る（workers/scripts/create-kintone-apps.mjs --definition parking-reservation.json）ので、
 * 表と定義がずれると、Worker が読み書きするフィールドコードと kintone が食い違う
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import definition from '../kintone/parking-reservation.json';
import spaceDefinition from '../kintone/parking-space.json';
import { parseLookupApps, planFieldChanges, toKintoneProperties } from '../scripts/_kintone-definition.mjs';

interface FieldDefinition {
  type: string;
  code: string;
  label: string;
  required?: boolean;
  defaultValue?: unknown;
  options?: Record<string, { label: string; index: string }>;
  lookup?: {
    relatedApp: { app: string };
    relatedKeyField: string;
    fieldMappings: { field: string; relatedField: string }[];
  };
}

const properties = definition.properties as unknown as Record<string, FieldDefinition>;

function optionsOf(code: string): string[] {
  return Object.entries(properties[code].options ?? {})
    .sort(([, a], [, b]) => Number(a.index) - Number(b.index))
    .map(([label]) => label);
}

/** OFFICE.md の「#### 0-9-2. 駐車場予約」の表から、フィールドコードを読み出す（レコード番号の行は除く） */
function codesInOfficeMd(): string[] {
  const text = readFileSync(join(__dirname, '..', '..', 'OFFICE.md'), 'utf8');
  const start = text.indexOf('#### 0-9-2. 駐車場予約');
  expect(start).toBeGreaterThanOrEqual(0);
  const table = text.slice(start).split('\n\n').find((block) => block.startsWith('| フィールド')) ?? '';
  return table
    .split('\n')
    .map((line) => /^\| [^|]+ \| `([a-z_]+)` \|/.exec(line)?.[1])
    .filter((code): code is string => Boolean(code));
}

describe('駐車場予約の定義', () => {
  it('キーとフィールドコードが同じ', () => {
    for (const [key, field] of Object.entries(properties)) expect(field.code).toBe(key);
  });

  it('OFFICE.md 0-9-2 の表と同じフィールドを、同じ順に持つ', () => {
    expect(Object.keys(properties)).toEqual(codesInOfficeMd());
  });

  it('駐車場は M_駐車場の駐車場コードをルックアップし、区画・名前・用途を写す', () => {
    const lookup = properties.parking.lookup!;
    expect(properties.parking.required).toBe(true);
    expect(lookup.relatedKeyField).toBe('code');
    expect(lookup.fieldMappings).toEqual([
      { field: 'parking_section', relatedField: 'section' },
      { field: 'parking_name', relatedField: 'name' },
      { field: 'parking_usage', relatedField: 'usage' },
    ]);
    // 写す先は予約のフィールドに、写す元は M_駐車場のフィールドにある
    const spaceCodes = Object.keys(spaceDefinition.properties);
    for (const { field, relatedField } of lookup.fieldMappings) {
      expect(properties[field]).toBeDefined();
      expect(spaceCodes).toContain(relatedField);
    }
    // M_駐車場の駐車場コードは重複禁止（ルックアップのキーにするため）
    expect(spaceDefinition.properties.code.unique).toBe(true);
  });

  it('物件は M_物件の物件名をルックアップする（外部の人の予約では空なので必須にしない）', () => {
    expect(properties.property.lookup?.relatedKeyField).toBe('property_name');
    expect(properties.property.required).toBe(false);
  });

  it('受け取り・状態の選択肢と初めの値', () => {
    expect(optionsOf('payment')).toEqual(['未収', '受領済み']);
    expect(properties.payment.defaultValue).toBe('未収');
    expect(optionsOf('status')).toEqual(['予約中', '取り消し']);
    expect(properties.status.defaultValue).toBe('予約中');
  });

  it('開始・終了の日時と予約者は必須', () => {
    for (const code of ['start_at', 'end_at', 'reserver']) expect(properties[code].required).toBe(true);
    expect(properties.start_at.type).toBe('DATETIME');
    expect(properties.end_at.type).toBe('DATETIME');
  });

  it('予約者は kintone ユーザー（外部の人の予約では事務局長のユーザー）', () => {
    expect(properties.reserver.type).toBe('USER_SELECT');
    expect(toKintoneProperties({ reserver: properties.reserver }, undefined).reserver).not.toHaveProperty('_置き換える');
  });

  it('文字列で作った開発用の 151 の予約者は、消して作り直す計画になる', () => {
    const current = Object.fromEntries(
      Object.entries(properties).map(([code, field]) => [code, { code, label: field.label, type: field.type }])
    );
    current.reserver = { code: 'reserver', label: '予約者', type: 'SINGLE_LINE_TEXT' };
    const plan = planFieldChanges(current, definition);
    expect(plan).toMatchObject({ add: ['reserver'], remove: ['reserver'], replace: ['reserver'], errors: [] });
  });

  it('予約はだれにも消させない（取り消しは状態で表す）。事務員は閲覧・追加・編集', () => {
    const { clerkGroup, adminGroup } = definition.rights;
    expect(clerkGroup.recordDeletable).toBe(false);
    expect(adminGroup.recordDeletable).toBe(false);
    expect([clerkGroup.recordViewable, clerkGroup.recordAddable, clerkGroup.recordEditable]).toEqual([true, true, true]);
    expect(clerkGroup.appEditable).toBe(false);
  });

  it('ルックアップごとに参照先のアプリを入れる', () => {
    const sent = toKintoneProperties(definition.properties, parseLookupApps('parking=118,property=40'));
    expect(sent.parking.lookup).toMatchObject({ relatedApp: { app: '118' } });
    expect(sent.property.lookup).toMatchObject({ relatedApp: { app: '40' } });
    expect(() => toKintoneProperties(definition.properties, parseLookupApps('parking=118'))).toThrow('property');
  });

  it('--lookup-apps の書き方がおかしければ止める', () => {
    expect(parseLookupApps('parking=0118')).toEqual({ parking: '118' });
    expect(() => parseLookupApps('parking=abc')).toThrow('--lookup-apps');
    expect(() => parseLookupApps('Parking=1')).toThrow('--lookup-apps');
    expect(parseLookupApps(undefined)).toBeUndefined();
  });

  it('作ったあとに設定するシークレットの名前を持つ', () => {
    expect(definition.secret).toBe('KINTONE_APP_ID_PARKING_RESERVATION');
  });
});
