import { featuresSections } from './data';
import { SectionTableOfContents } from '@/components/shared/SectionTableOfContents';

export function TableOfContents() {
  return (
    <SectionTableOfContents sections={featuresSections} headerOffset={80} />
  );
}
