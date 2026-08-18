import type { Store } from '../types';

/**
 * The Store logo, or a coloured wordmark when the Store has no logo file.
 *
 * Only Lidl Schweiz ships a logo in this repository. Kaufland falls back to the
 * wordmark, which needs no asset and no licence.
 */
export function StoreMark({ store, size = 56 }: { store: Store; size?: number }) {
  const box = { width: size, height: size };

  if (store.logo !== null) {
    // The logo file is the square Store mark, cropped from the banner logo in
    // source-assets/. The white ground is part of the file.
    return (
      <div className="store-mark store-mark-logo" style={box}>
        <img src={`${import.meta.env.BASE_URL}${store.logo}`} alt="" />
      </div>
    );
  }

  return (
    <div className="store-mark" style={{ ...box, background: store.color }}>
      <span className="wordmark" style={{ fontSize: size * 0.44 }}>
        {store.name.slice(0, 1)}
      </span>
    </div>
  );
}
