'use client';

/**
 * 選ぶボタン（事務員専用ページ）。押されているものを青くする。窓口のタブレットでも押せるよう大きめにする
 */
export default function ChoiceButton({
  selected,
  disabled = false,
  onClick,
  children,
}: Readonly<{
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-14 px-5 rounded-xl border-2 text-lg font-bold transition-colors disabled:cursor-not-allowed disabled:bg-gray-100 disabled:border-gray-200 disabled:text-gray-400 ${
        selected
          ? 'bg-blue-700 border-blue-700 text-white'
          : 'bg-white border-gray-300 text-gray-900 hover:border-blue-700'
      }`}
    >
      {children}
    </button>
  );
}
