// @vitest-environment jsdom
/**
 * 設定値の一覧（OpsSettingsSection）: 名前・設定する場所・値の表示
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import OpsSettingsSection from './OpsSettingsSection';

afterEach(cleanup);

describe('OpsSettingsSection', () => {
  it('設定する場所を場所ごとにまとめ、リンクがあればリンクにする。値がなければ「—」', () => {
    render(
      <OpsSettingsSection
        settings={[
          {
            id: 'a',
            name: 'KINTONE_APP_ID_PARKING',
            purpose: '駐車場契約',
            registeredIn: [
              {
                place: 'Cloudflare Workers',
                label: 'office',
                url: 'https://example.com/office',
              },
            ],
            values: [
              { label: '本番', value: '136' },
              { label: '開発用', value: '50' },
            ],
          },
          {
            id: 'b',
            name: 'KINTONE_DOMAIN',
            purpose: 'ドメイン',
            registeredIn: [
              { place: 'GitHub Secrets', label: 'KINTONE_DOMAIN' },
            ],
          },
        ]}
      />
    );
    expect(screen.getByText('KINTONE_APP_ID_PARKING')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'office' }).getAttribute('href')
    ).toBe('https://example.com/office');
    expect(screen.getByText(/本番 136・開発用 50/)).toBeTruthy();
    expect(screen.getByText('Cloudflare Workers')).toBeTruthy();
    expect(screen.getAllByText(/—/)).toHaveLength(1);
  });
});
