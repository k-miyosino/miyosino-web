import { parseDisplayName } from './MemberMenu';

/** 濃い色のバーに出す、ログイン中の人（「[区分] (部屋)名前」の形なら、名前を太く、区分と部屋を薄く出す） */
export default function UserLabel({ name }: Readonly<{ name: string }>) {
  const parsed = parseDisplayName(name);
  return (
    <span className="min-w-0 truncate text-sm text-white">
      {parsed && (
        <span className="hidden sm:inline opacity-75">
          {parsed.group} {parsed.room}{' '}
        </span>
      )}
      <span className="font-bold">{parsed ? parsed.name : name}</span> さん
    </span>
  );
}
