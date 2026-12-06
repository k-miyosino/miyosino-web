/** _jwt-workers.mjs の型（テストから読むため） */

export function jwtWorkers(workersDir: string): { config: string; name: string }[];

export function replaceJwtSecretLine(text: string, secret: string): string;
