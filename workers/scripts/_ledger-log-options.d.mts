/** _ledger-log-options.mjs の型（テストから読むため） */

export type DropDownOptions = Record<string, { label: string; index: string }>;

export function optionLabels(options: DropDownOptions | undefined): string[];

export function mergeOptions(
  current: DropDownOptions | undefined,
  desired: DropDownOptions | undefined
): { options: DropDownOptions; added: string[]; extra: string[]; changed: boolean };

export function sameFields(
  preview: Record<string, unknown> | undefined,
  live: Record<string, unknown> | undefined
): boolean;
