/**
 * office Worker の API トークン（KINTONE_API_TOKEN_OFFICE）の読み方と、通信ごとに送るトークンの選び方（OFFICE.md 0-6）。
 *
 * kintone の API トークンは 1 つのアプリにしか効かず、1 回の通信に 10 個以上つなぐと断られる（GAIA_TM13）。
 * そこで secret は「アプリ ID:トークン」をカンマでつないだ形にし、通信ごとに要るアプリのトークンだけを送る。
 * - 読むだけ: そのアプリのトークン
 * - 書き込み: その仕事のアプリのまとまり（ルックアップの参照先を含む）のトークン。まとまりは office.ts が決める
 *
 * 前の形（トークンだけをカンマでつないだもの）なら、今までどおり全部を送る（secret を入れ直す前でも動くように）。
 * エラーのことばにはトークンを入れない（ログに出るため）。
 */

export type ApiTokens =
  | { kind: 'all'; header: string }
  | { kind: 'byApp'; tokens: Map<string, string> };

const ENTRY_PATTERN = /^(\d{1,10}):([A-Za-z0-9]{1,100})$/;

/** secret を読む。「アプリ ID:トークン」と前の形が混ざっている・形がおかしい・同じアプリが 2 回あるときは投げる */
export function parseApiTokens(raw: string): ApiTokens {
  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!entries.some((entry) => entry.includes(':'))) return { kind: 'all', header: entries.join(',') };

  const tokens = new Map<string, string>();
  entries.forEach((entry, i) => {
    const match = ENTRY_PATTERN.exec(entry);
    if (!match) throw new Error(`KINTONE_API_TOKEN_OFFICE の ${i + 1} 番目が「アプリ ID:トークン」の形ではありません`);
    if (tokens.has(match[1])) throw new Error(`KINTONE_API_TOKEN_OFFICE に app ${match[1]} のトークンが 2 つあります`);
    tokens.set(match[1], match[2]);
  });
  return { kind: 'byApp', tokens };
}

/** 送る X-Cybozu-API-Token の値。アプリ ID ごとの形で、要るアプリのトークンがなければ投げる */
export function selectApiToken(tokens: ApiTokens, appIds: string[]): string {
  if (tokens.kind === 'all') return tokens.header;
  const unique = [...new Set(appIds.filter(Boolean))];
  const missing = unique.filter((id) => !tokens.tokens.has(id));
  if (missing.length > 0) {
    throw new Error(`KINTONE_API_TOKEN_OFFICE に app ${missing.join(', ')} のトークンがありません`);
  }
  return unique.map((id) => tokens.tokens.get(id)).join(',');
}
