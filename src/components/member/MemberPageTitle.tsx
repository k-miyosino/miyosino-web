import { findMemberMenu } from './memberMenu';

/** 各ページのいちばん上の名前。名前とアイコンは、メニュー（memberMenu.ts）と同じものを使う */
export default function MemberPageTitle({
  href,
  description,
}: Readonly<{ href: string; description?: string }>) {
  const item = findMemberMenu(href);
  if (!item) return null;
  const Icon = item.icon;
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-1">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-gray-900">
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center w-11 h-11 rounded-xl bg-blue-700 text-white"
        >
          <Icon className="w-6 h-6" />
        </span>
        {item.pageTitle ?? item.label}
      </h1>
      {description && (
        <p className="mt-2 text-base text-gray-600">{description}</p>
      )}
    </div>
  );
}
