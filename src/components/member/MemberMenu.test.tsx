// @vitest-environment jsdom
/**
 * 役割ごとのページの「ログイン中」のカード（MemberMenu.tsx）:
 * 役割ごとの kintone ユーザーの表示名（[区分] (部屋)名前）を分けて出し、形が合わない表示名はそのまま出す
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemberIdentityCard, parseDisplayName } from './MemberMenu';

afterEach(cleanup);

describe('表示名を分ける', () => {
  it('[区分] (部屋)名前 の形を分ける（全角のかっこや空白のゆれも）', () => {
    expect(parseDisplayName('[2026協力] (03-104)則村 篤')).toEqual({
      group: '2026協力',
      room: '03-104',
      name: '則村 篤',
    });
    expect(parseDisplayName('［2026理事会］（12-305） 山田 花子 ')).toEqual({
      group: '2026理事会',
      room: '12-305',
      name: '山田 花子',
    });
  });

  it('形が合わない表示名は分けない', () => {
    expect(parseDisplayName('山田 花子')).toBeNull();
    expect(parseDisplayName('[2026協力]則村 篤')).toBeNull();
    expect(parseDisplayName('(03-104)則村 篤')).toBeNull();
  });
});

describe('ログイン中のカード', () => {
  const card = () =>
    screen.getByRole('region', { name: 'ログイン中のアカウント' });

  it('役割ごとのユーザーは、名前・区分・部屋・役割を項目に分けて出す', () => {
    render(
      <MemberIdentityCard name="[2026協力] (03-104)則村 篤" role="広報委員" />
    );
    const c = within(card());
    expect(c.getByText('則村 篤 さん')).toBeTruthy();
    expect(c.getByText('区分')).toBeTruthy();
    expect(c.getByText('2026協力')).toBeTruthy();
    expect(c.getByText('部屋')).toBeTruthy();
    expect(c.getByText('03-104')).toBeTruthy();
    expect(c.getByText('広報委員')).toBeTruthy();
  });

  it('形が合わない表示名は、そのまま出す（区分・部屋は出さない）', () => {
    render(<MemberIdentityCard name="山田 花子" role="事務員" />);
    const c = within(card());
    expect(c.getByText('山田 花子 さん')).toBeTruthy();
    expect(c.queryByText('区分')).toBeNull();
    expect(c.queryByText('部屋')).toBeNull();
  });
});
