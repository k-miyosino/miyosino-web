import { SectionTableOfContents } from '@/components/shared/SectionTableOfContents';

const sections = [
  { id: 'map', label: '所在地マップ', icon: '📍' },
  { id: 'train', label: '電車でのアクセス', icon: '🚃' },
  { id: 'car', label: '車でのアクセス', icon: '🚗' },
];

export function TableOfContents() {
  return <SectionTableOfContents sections={sections} headerOffset={80} />;
}
