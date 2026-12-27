import { ReactNode } from 'react';

/** 組合運用ページの入力の部品（予定・回覧板・会議情報の登録で共通） */

export const INPUT =
  'min-h-12 w-full min-w-0 rounded-xl border-2 border-slate-400 bg-white px-2 sm:px-3 text-lg font-normal';

export const requiredMark = (
  <span className="ml-2 text-sm font-bold text-red-700">必須</span>
);

export function Labeled({
  label,
  required = false,
  children,
}: Readonly<{ label: string; required?: boolean; children: ReactNode }>) {
  return (
    <label className="flex flex-col gap-2 text-base font-bold min-w-0">
      <span>
        {label}
        {required && requiredMark}
      </span>
      {children}
    </label>
  );
}

export function Choice({
  label,
  required,
  value,
  options,
  onChange,
}: Readonly<{
  label: string;
  required: boolean;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}>) {
  // kintone の選択肢から外された値でも、今の値は消さずに出す
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Labeled label={label} required={required}>
      <select
        className={INPUT}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">選んでください</option>
        {all.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </Labeled>
  );
}

/** 登録できない理由。なければ何も出さない */
export function ErrorList({ messages }: Readonly<{ messages: string[] }>) {
  if (messages.length === 0) return null;
  return (
    <ul
      role="alert"
      className="bg-red-50 border border-red-300 text-red-900 rounded-xl p-4 pl-8 list-disc text-base flex flex-col gap-1"
    >
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}
