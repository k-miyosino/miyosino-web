import { parseDisplayName } from './MemberMenu';

/** バーなどに出す、ログイン中の人（「[区分] (部屋)名前」の形なら、名前を太く、区分と部屋を薄く出す）。文字の大きさと色は className で決める */
export default function UserLabel({
  name,
  className = 'text-sm text-white',
}: Readonly<{ name: string; className?: string }>) {
  const parsed = parseDisplayName(name);
  return (
    <span className={`min-w-0 truncate ${className}`}>
      {parsed && (
        <span className="hidden sm:inline opacity-75">
          {parsed.group} {parsed.room}{' '}
        </span>
      )}
      <span className="font-bold">{parsed ? parsed.name : name}</span> さん
    </span>
  );
}
