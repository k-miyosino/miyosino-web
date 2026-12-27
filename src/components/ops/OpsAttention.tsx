import Link from 'next/link';
import {
  CheckCircleIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { AttentionItem } from './attention';

/** 確かめてほしいこと。ダッシュボードのいちばん上に、済んでいないものだけを集めて出す */
export default function OpsAttention({
  items,
  complete,
}: Readonly<{
  items: readonly AttentionItem[];
  /** すべて読めたか。読めていないものがあれば「ありません」とは言わない */
  complete: boolean;
}>) {
  if (items.length === 0) {
    if (!complete) return null;
    return (
      <p className="flex items-center gap-2 rounded-2xl border border-green-300 bg-green-50 p-4 text-base text-green-900">
        <CheckCircleIcon className="w-6 h-6 shrink-0" aria-hidden="true" />
        いま確かめてほしいことはありません
      </p>
    );
  }
  return (
    <section
      aria-labelledby="ops-attention"
      className="overflow-hidden rounded-2xl border border-amber-500 bg-white"
    >
      <h2
        id="ops-attention"
        className="flex items-center gap-2 bg-amber-50 p-4 text-xl font-bold text-amber-900"
      >
        <ExclamationTriangleIcon
          className="w-6 h-6 shrink-0"
          aria-hidden="true"
        />
        確かめてほしいこと {items.length} 件
      </h2>
      <ul>
        {items.map((item) => (
          <li key={item.id} className="border-t border-amber-200">
            <AttentionRow item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function AttentionRow({ item }: Readonly<{ item: AttentionItem }>) {
  const text = (
    <span className="flex-1 min-w-0">
      <span className="block text-lg leading-snug font-bold text-gray-900">
        {item.title}
      </span>
      <span className="block text-base leading-snug text-gray-600 mt-0.5 break-words">
        {item.detail}
      </span>
    </span>
  );
  const className = 'flex items-center gap-4 p-4 min-h-16';
  if (!item.href) return <div className={className}>{text}</div>;
  const content = (
    <>
      {text}
      <ChevronRightIcon
        className="w-6 h-6 shrink-0 text-slate-400"
        aria-hidden="true"
      />
    </>
  );
  return item.external ? (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${className} hover:bg-amber-50`}
    >
      {content}
    </a>
  ) : (
    <Link href={item.href} className={`${className} hover:bg-amber-50`}>
      {content}
    </Link>
  );
}
