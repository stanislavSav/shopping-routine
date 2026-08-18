/**
 * Line icons for the tab bar.
 *
 * The reference design is monochrome, and emoji are neither monochrome nor
 * consistent between platforms. These are stroke paths that inherit
 * `currentColor`, so a tab icon takes the same colour as its label and needs no
 * separate active variant.
 */
import type { ReactElement } from 'react';

export type IconName = 'stores' | 'list' | 'cart' | 'more';

const PATHS: Record<IconName, ReactElement> = {
  // Storefront: awning over a shop front.
  stores: (
    <>
      <path d="M3 8.5 4.6 4h10.8L17 8.5" />
      <path d="M4 8.5V16.5h12V8.5" />
      <path d="M3 8.5h14" />
      <path d="M8 16.5v-4h4v4" />
    </>
  ),
  // Checklist: lines with a tick.
  list: (
    <>
      <path d="M7 5.5h9M7 10h9M7 14.5h5.5" />
      <path d="M3.2 5.4l1.1 1.1 1.6-1.9" />
      <path d="M3.2 9.9l1.1 1.1 1.6-1.9" />
    </>
  ),
  // Basket, the same shape as the app icon.
  cart: (
    <>
      <path d="M7 8V6.8a3 3 0 0 1 6 0V8" />
      <path d="M3.5 8h13l-1.3 8.5H4.8L3.5 8Z" />
    </>
  ),
  // Sliders, for the settings tab.
  more: (
    <>
      <path d="M3 6.5h9M15 6.5h2M3 13.5h2M8 13.5h9" />
      <circle cx="13.5" cy="6.5" r="1.8" />
      <circle cx="6.5" cy="13.5" r="1.8" />
    </>
  ),
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
