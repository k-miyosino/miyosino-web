/** _kintone-definition.mjs の型（テストから読むため） */

export function toKintoneProperties(
  properties: Record<string, unknown>,
  lookupApps: string | Record<string, string> | undefined
): Record<string, Record<string, unknown>>;

export function parseLookupApps(value: string | undefined): Record<string, string> | undefined;

export function planFieldChanges(
  current: Record<string, { type: string; code: string; label: string; expression?: string }> | undefined,
  definition: {
    properties: Record<string, { type: string; label: string; _既存?: boolean; _置き換える?: string }>;
    remove?: { label: string; type: string }[];
  }
): { add: string[]; remove: string[]; replace: string[]; clearExpression: string[]; extra: string[]; errors: string[] };
