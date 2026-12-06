import { facilitiesSections } from './data';
import { SectionTableOfContents } from '@/components/shared/SectionTableOfContents';

export function TableOfContents() {
  return (
    <SectionTableOfContents sections={facilitiesSections} headerOffset={140} />
  );
}
