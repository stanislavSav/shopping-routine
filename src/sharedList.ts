// Encode and decode a Shared List.
//
// Wire format: one version character, then base64url of the payload.
//
//   "1" + base64url(utf8 json)                  no compression
//   "2" + base64url(deflate-raw(utf8 json))     compressed
//
// The encoder prefers "2" and falls back to "1" when the browser has no
// CompressionStream. The decoder reads the version character, so a phone with
// an older browser still reads a compressed list as long as it can decompress.
//
// The payload travels in the URL fragment. A fragment is never sent to the
// server, so a shared link keeps the list off the network.

import { SHARED_LIST_TYPE, type ListItem, type SharedList } from './types';

const VERSION_PLAIN = '1';
const VERSION_DEFLATE = '2';

// --- keys --------------------------------------------------------------------

/**
 * A Product Item uses a key derived from Store and Article ID, so one Product
 * can appear only once on a list and further taps raise the quantity instead.
 */
export const productItemKey = (store: string, artId: string) => `p:${store}:${artId}`;

/** A Free-text Item needs a unique key, because two typed names may match. */
export const freeTextItemKey = () =>
  `f:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// --- building ----------------------------------------------------------------

export function buildSharedList(items: ListItem[], title: string): SharedList {
  const createdAt = new Date().toISOString();
  return {
    type: SHARED_LIST_TYPE,
    schemaVersion: 1,
    id: `sl_${createdAt.replace(/[:.]/g, '-')}`,
    createdAt,
    title,
    items,
  };
}

export const sharedListJson = (list: SharedList) => JSON.stringify(list, null, 2);

// --- base64url ---------------------------------------------------------------

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000; // btoa on a very long string can fail on some engines
  for (let index = 0; index < bytes.length; index += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(text: string): Uint8Array {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

// --- compression -------------------------------------------------------------

async function through(bytes: Uint8Array, stream: ReadableWritablePair): Promise<Uint8Array> {
  const source = new Blob([bytes as BlobPart]).stream();
  const response = new Response(source.pipeThrough(stream));
  return new Uint8Array(await response.arrayBuffer());
}

export async function encodeSharedList(list: SharedList): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(list));

  if (typeof CompressionStream === 'function') {
    try {
      const deflated = await through(bytes, new CompressionStream('deflate-raw'));
      return VERSION_DEFLATE + bytesToBase64Url(deflated);
    } catch {
      // Fall through to the uncompressed format.
    }
  }
  return VERSION_PLAIN + bytesToBase64Url(bytes);
}

async function decodePayload(payload: string): Promise<unknown> {
  const version = payload[0];
  const bytes = base64UrlToBytes(payload.slice(1));

  if (version === VERSION_DEFLATE) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('This browser cannot read a compressed list');
    }
    const inflated = await through(bytes, new DecompressionStream('deflate-raw'));
    return JSON.parse(new TextDecoder().decode(inflated));
  }
  if (version === VERSION_PLAIN) {
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  throw new Error(`Unknown payload version "${version}"`);
}

// --- reading user input ------------------------------------------------------

/**
 * Read a Shared List out of whatever the user provides: a full share link, a
 * bare payload, or the raw JSON document.
 *
 * @returns the Shared List, or null when the input is not a Shared List.
 */
export async function readSharedListInput(input: string): Promise<SharedList | null> {
  const text = input.trim();
  if (text.length === 0) return null;

  try {
    if (text.startsWith('{')) return asSharedList(JSON.parse(text));

    const payload = /[?&]d=([^&\s]+)/.exec(text)?.[1] ?? text;
    return asSharedList(await decodePayload(payload));
  } catch {
    return null;
  }
}

export async function readSharedListPayload(payload: string): Promise<SharedList | null> {
  try {
    return asSharedList(await decodePayload(payload));
  } catch {
    return null;
  }
}

/** Validate an unknown value against the Shared List shape. */
export function asSharedList(value: unknown): SharedList | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.type !== SHARED_LIST_TYPE) return null;
  if (!Array.isArray(candidate.items)) return null;

  const items: ListItem[] = [];
  for (const raw of candidate.items) {
    const item = asListItem(raw);
    if (item === null) return null;
    items.push(item);
  }

  return {
    type: SHARED_LIST_TYPE,
    schemaVersion: 1,
    id: typeof candidate.id === 'string' ? candidate.id : 'sl_unknown',
    createdAt:
      typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    title: typeof candidate.title === 'string' ? candidate.title : '',
    items,
  };
}

function asListItem(raw: unknown): ListItem | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const item = raw as Record<string, unknown>;

  if (typeof item.store !== 'string' || typeof item.name !== 'string') return null;
  const quantity = Number(item.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  const artId = typeof item.artId === 'string' ? item.artId : null;

  return {
    key: typeof item.key === 'string' ? item.key : freeTextItemKey(),
    store: item.store,
    artId,
    name: item.name,
    category: typeof item.category === 'string' ? item.category : null,
    quantity,
    unit: item.unit === 'kg' ? 'kg' : 'pc',
    unitPrice: Number.isFinite(Number(item.unitPrice)) ? Number(item.unitPrice) : null,
  };
}

// --- links -------------------------------------------------------------------

/** The absolute link that opens the Import view with the list already decoded. */
export function shareLink(payload: string): string {
  const appRoot = new URL(import.meta.env.BASE_URL, location.origin).href;
  return `${appRoot}#/import?d=${payload}`;
}
