import type { ComponentProps } from 'react';

/** 駐車場の「P」の印。heroicons に車・駐車場のアイコンがないので、同じ線の太さで描く */
export default function ParkingIcon(props: Readonly<ComponentProps<'svg'>>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path strokeWidth={2} d="M9.5 17V7.5h3.3a2.9 2.9 0 0 1 0 5.8H9.5" />
    </svg>
  );
}
