// Hash routing.
//
// The app uses the fragment for routing because a shared link carries the list
// payload in the fragment as well, and because GitHub Pages serves no rewrite
// rules for path routing.
//
// Route shapes:
//   #/                    Store selection
//   #/store/<storeId>      browse the Products of one Store
//   #/list                 the Shopping List
//   #/import               Import view, optional ?d=<payload>
//   #/shop                 Shopping Mode
//   #/settings             language and Product Base information

import { useEffect, useState } from 'react';

export interface Route {
  path: string;
  params: URLSearchParams;
}

function currentRoute(): Route {
  const hash = location.hash.replace(/^#/, '') || '/';
  const separator = hash.indexOf('?');
  if (separator === -1) return { path: hash, params: new URLSearchParams() };
  return {
    path: hash.slice(0, separator),
    params: new URLSearchParams(hash.slice(separator + 1)),
  };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(currentRoute);

  useEffect(() => {
    const update = () => setRoute(currentRoute());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);

  return route;
}

export function navigate(path: string): void {
  if (location.hash === `#${path}`) return;
  location.hash = path;
}

/**
 * Replace the current route without adding a history entry.
 *
 * The Import view uses this to drop the payload out of the address bar once the
 * list is read. A very long fragment otherwise stays in the browser history.
 */
export function replaceRoute(path: string): void {
  history.replaceState(null, '', `${location.pathname}${location.search}#${path}`);
  dispatchEvent(new HashChangeEvent('hashchange'));
}
