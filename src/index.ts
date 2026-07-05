/**
 * Set and Map application-extensions for @cbortech/cbor.
 *
 * - `set` (CBOR tag 258) — see docs/cdn-set-notation.md.
 * - `map` (CBOR tag 259) — see docs/cdn-map-notation.md.
 */

export {
  CborSetExt,
  CborSetAsSetExt,
  set,
  PREFIX_SET,
  TAG_SET,
} from './extensions/set';

export {
  CborTaggedMapExt,
  CborTaggedMapAsMapExt,
  map,
  PREFIX_MAP,
  TAG_MAP,
} from './extensions/map';
