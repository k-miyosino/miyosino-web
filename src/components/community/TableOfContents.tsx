import { communitySections } from './data';
import { SectionTableOfContents } from '@/components/shared/SectionTableOfContents';

export function TableOfContents() {
  return (
    <SectionTableOfContents sections={communitySections} headerOffset={140} />
  );
}
