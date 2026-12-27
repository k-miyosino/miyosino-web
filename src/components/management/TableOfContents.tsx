'use client';

import { useRef } from 'react';
import { managementSections } from './data';

export function TableOfContents() {
  const navRef = useRef<HTMLElement>(null);
  const sections = managementSections.map(({ id, label, icon }) => ({
    id,
    label,
    icon,
  }));

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    const nav = navRef.current;
    if (element && nav) {
      // 上に固定している分（外枠のバー・メニューとこの目次）だけ、見出しを下げる
      const headerOffset =
        Number.parseFloat(getComputedStyle(nav).top) + nav.offsetHeight + 8;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition =
        elementPosition + window.pageYOffset - headerOffset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth',
      });
    }
  };

  return (
    <nav
      ref={navRef}
      aria-label="団地運営の目次"
      className="bg-white border-y border-gray-200 sticky top-16 lg:top-30 z-30 shadow-sm"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-start sm:justify-center gap-4 sm:gap-8 py-2 overflow-x-auto">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => scrollToSection(section.id)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-green-600 transition-colors duration-200 whitespace-nowrap flex-shrink-0"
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
