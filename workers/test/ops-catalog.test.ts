/**
 * 運用ダッシュボードの秘密情報・設定値の一覧（_ops-catalog.ts）と、見本の .dev.vars.example が、実際の設定と合っていること。
 * Worker のコードが読む環境変数と、GitHub Actions が使う Secrets が、どれも一覧（と見本）に載っているかを確かめる
 * （新しい secret を足して一覧に載せ忘れると、ここで気づく）
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OPS_SECRETS, OPS_SECRET_CATEGORIES, OPS_SETTINGS, OpsPlace } from '../api/_ops-catalog';

const WORKERS_DIR = join(__dirname, '..');
const WORKFLOWS_DIR = join(WORKERS_DIR, '..', '.github', 'workflows');

/** wrangler.*.toml ごとの、Worker の名前（miyosino- の後ろ）・コードのファイル・バインディングと [vars] の名前 */
function workerConfigs() {
  return readdirSync(WORKERS_DIR)
    .filter((f) => /^wrangler\..+\.toml$/.test(f))
    .map((file) => {
      const toml = readFileSync(join(WORKERS_DIR, file), 'utf8');
      const name = /^name\s*=\s*"miyosino-([^"]+)"/m.exec(toml)?.[1] ?? '';
      const main = /^main\s*=\s*"([^"]+)"/m.exec(toml)?.[1] ?? '';
      const bindings = [...toml.matchAll(/^binding\s*=\s*"([A-Z0-9_]+)"/gm)].map((m) => m[1]);
      const varsBlock = /^\[vars\]\s*\n([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(toml)?.[1] ?? '';
      const vars = [...varsBlock.matchAll(/^([A-Z0-9_]+)\s*=/gm)].map((m) => m[1]);
      return { file, name, main, ignored: new Set([...bindings, ...vars, 'NODE_ENV']) };
    });
}

/** Worker のコードが読む環境変数（env.XXX） */
function envNames(main: string): string[] {
  const code = readFileSync(join(WORKERS_DIR, main), 'utf8');
  return [...new Set([...code.matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]))];
}

/** 一覧のどこかに「この Worker のこの変数」が載っているか */
function listed(worker: string, variable: string): boolean {
  const onWorker = (places: OpsPlace[]) =>
    places.some(
      (p) => p.place === 'Cloudflare Workers' && (p.label === worker || p.label.startsWith(`${worker}（`))
    );
  const named = (places: OpsPlace[]) =>
    places.some((p) => p.place === 'Cloudflare Workers' && p.label === `${worker}（${variable}）`);
  return [...OPS_SECRETS, ...OPS_SETTINGS].some(
    (item) => (item.name === variable && onWorker(item.registeredIn)) || named(item.registeredIn)
  );
}

/** GitHub Secrets として一覧に載っている名前（ラベルの先頭の名前） */
function listedGithubSecrets(): string[] {
  return [...OPS_SECRETS, ...OPS_SETTINGS]
    .flatMap((item) => item.registeredIn)
    .filter((p) => p.place === 'GitHub Secrets')
    .map((p) => p.label.replace(/（.*$/, ''));
}

describe('運用ダッシュボードの秘密情報・設定値の一覧', () => {
  it('Worker のコードが読む環境変数は、どれも秘密情報か設定値の一覧に載っている', () => {
    const missing: string[] = [];
    for (const config of workerConfigs()) {
      for (const variable of envNames(config.main)) {
        if (config.ignored.has(variable)) continue;
        if (!listed(config.name, variable)) missing.push(`${config.name}: ${variable}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('GitHub Actions が使う Secrets は、どれも一覧に載っている（NEXT_PUBLIC_… はまとめて 1 つ）', () => {
    const used = new Set<string>();
    for (const file of readdirSync(WORKFLOWS_DIR).filter((f) => /\.ya?ml$/.test(f))) {
      const text = readFileSync(join(WORKFLOWS_DIR, file), 'utf8');
      for (const m of text.matchAll(/secrets\.([A-Z0-9_]+)/g)) used.add(m[1]);
    }
    const listedNames = listedGithubSecrets();
    const missing = [...used].filter(
      (name) => name !== 'GITHUB_TOKEN' && !name.startsWith('NEXT_PUBLIC_') && !listedNames.includes(name)
    );
    expect(missing).toEqual([]);
  });

  it('Worker のコードが読む環境変数は、どれも見本の .dev.vars.example に載っている', () => {
    const example = readFileSync(join(WORKERS_DIR, '.dev.vars.example'), 'utf8');
    const documented = new Set([...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]));
    const missing = new Set<string>();
    for (const config of workerConfigs()) {
      for (const variable of envNames(config.main)) {
        if (!config.ignored.has(variable) && !documented.has(variable)) missing.add(variable);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('id は重ならず、秘密情報の種類はどれも定義にある', () => {
    const ids = [...OPS_SECRETS, ...OPS_SETTINGS].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const categories = new Set(OPS_SECRET_CATEGORIES.map((c) => c.id));
    for (const secret of OPS_SECRETS) expect(categories.has(secret.category)).toBe(true);
  });

  it('秘密情報には値らしいものを書かない（設定値の values は秘密でないものだけ）', () => {
    const text = JSON.stringify(OPS_SECRETS);
    expect(text).not.toMatch(/"value"/);
    for (const setting of OPS_SETTINGS) {
      for (const v of setting.values ?? []) expect(v.value).toMatch(/^\d{1,6}$/);
    }
  });
});
