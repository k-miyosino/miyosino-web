'use client';

export interface TocSection {
  id: string;
  label: string;
  icon: string;
}

// ページの上に固定する目次。押すと、その見出しまでなめらかにスクロールする。
// headerOffset は、固定のヘッダーと目次に見出しが隠れないように空ける高さ（px）
export function SectionTableOfContents({
  sections,
  headerOffset = 80,
}: Readonly<{ sections: readonly TocSection[]; headerOffset?: number }>) {
  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      const elementPosition = element.getBoundingClientRect().top;
      window.scrollTo({
        top: elementPosition + window.scrollY - headerOffset,
        behavior: 'smooth',
      });
    }
  };

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-14 lg:top-16 z-40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-start sm:justify-center gap-4 sm:gap-8 py-4 overflow-x-auto">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => scrollToSection(section.id)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-green-700 transition-colors duration-200 whitespace-nowrap flex-shrink-0"
            >
              <span>{section.icon}</span>
              <span>{section.label}</span>
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
}
