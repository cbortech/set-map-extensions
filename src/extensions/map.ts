/**
 * "MAP" application-extension for @cbortech/cbor — CBOR tag 259
 * (explicit Map datatype, https://github.com/shanewholloway/js-cbor-codec/
 * blob/master/docs/CBOR-259-spec--explicit-maps.md).
 *
 * CDN notation (custom, defined by this package — see docs/cdn-map-notation.md):
 *   MAP<<{"key": "value", ...}>>
 *
 * Produces tag 259 over a CBOR map. toJS() returns a JavaScript Map, and
 * fromJS(Map) converts Map instances back to tag 259.
 */

import {
  CBOR,
  type CborExtension,
  type FromJSOptions,
  type ToCDNOptions,
  type ToJSOptions,
} from '@cbortech/cbor';
import { CborMap, CborTag, type CborItem } from '@cbortech/cbor/ast';

export const PREFIX_MAP = 'MAP';
export const TAG_MAP = 259n;

type EncodingWidth = NonNullable<CborTag['encodingWidth']>;

// Tag 259 needs a two-byte argument (0x0103), so its canonical width is 1.
const CANONICAL_TAG_WIDTH: EncodingWidth = 1;

function resolveEiSuffix(
  options: ToCDNOptions | undefined,
  encodingWidth: CborTag['encodingWidth'],
  canonicalWidth: EncodingWidth
): string {
  const mode = options?.encodingIndicators ?? 'auto';
  if (mode === 'never') return '';
  if (mode === 'always') return `_${encodingWidth ?? canonicalWidth}`;
  return encodingWidth !== undefined ? `_${encodingWidth}` : '';
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * CBOR tag(259, map) whose toCDN() emits `MAP<<{...}>>` notation.
 * Falls back to generic `259({...})` tag notation only when `appStrings` is
 * `false`; a suffix after `>>` controls the tag head's encoding width, same
 * as `SET<<...>>_N`.
 */
export class CborTaggedMapExt extends CborTag {
  constructor(content: CborMap, options?: { encodingWidth?: EncodingWidth }) {
    super(TAG_MAP, content, options);
  }

  override _toCDN(options: ToCDNOptions | undefined, depth: number): string {
    if (options?.appStrings === false) return super._toCDN(options, depth);
    const eiSuffix = resolveEiSuffix(
      options,
      this.encodingWidth,
      CANONICAL_TAG_WIDTH
    );
    return `${PREFIX_MAP}<<${this.content._toCDN(options, depth)}>>${eiSuffix}`;
  }
}

/**
 * CBOR tag(259, map) whose toJS() returns a JavaScript Map object.
 * Produced by the `map` extension.
 *
 * Entries keep insertion order; duplicate keys collapse to the last
 * occurrence (JS Map.set semantics). `ToJSOptions.mapAs` and `reviver` do not
 * apply to the tagged map itself — tag 259 explicitly requests a Map — but
 * options are forwarded to nested keys and values.
 */
export class CborTaggedMapAsMapExt extends CborTaggedMapExt {
  override _toJS(options?: ToJSOptions): Map<unknown, unknown> {
    const result = new Map<unknown, unknown>();
    for (const [k, v] of (this.content as CborMap).entries) {
      result.set(k._toJS(options), v._toJS(options));
    }
    return result;
  }
}

/**
 * MAP CborExtension for CBOR tag 259.
 * Tag 259 values produce CborTaggedMapAsMapExt; toJS() returns a JavaScript
 * Map, and fromJS(Map) converts Map instances to tag 259 over a CBOR map.
 */
export const map: CborExtension = {
  appStringPrefixes: [PREFIX_MAP],
  tagNumbers: [TAG_MAP],

  parseAppString(): CborItem {
    throw new SyntaxError(
      `${PREFIX_MAP}'...': string form is not supported; use ${PREFIX_MAP}<<{...}>> instead`
    );
  },

  parseAppSequence(_prefix: string, items: CborItem[]): CborItem {
    if (items.length !== 1) {
      throw new SyntaxError(
        `${PREFIX_MAP}<<...>>: expected exactly one item, got ${items.length}`
      );
    }

    const item = items[0];
    if (item instanceof CborMap) return new CborTaggedMapAsMapExt(item);

    throw new SyntaxError(`${PREFIX_MAP}<<...>>: expected a map`);
  },

  parseTag(tag: bigint, value: CborItem): CborItem | undefined {
    if (tag !== TAG_MAP) return undefined;
    if (value instanceof CborMap) return new CborTaggedMapAsMapExt(value);
    return undefined;
  },

  fromJS(value: unknown, options: FromJSOptions): CborItem | undefined {
    if (!(value instanceof Map)) return undefined;
    // Distinct JS keys may still encode to identical CBOR bytes (e.g. two
    // {a: 1} objects); a plain CBOR map cannot contain duplicate keys, so
    // collapse them here the same way toJS() collapses decoded duplicates —
    // last value wins, keeping the first occurrence's position.
    const seen = new Map<string, [CborItem, CborItem]>();
    for (const [k, v] of value) {
      const keyItem = CBOR.fromJS(k, options);
      const valueItem = CBOR.fromJS(v, options);
      seen.set(toHex(keyItem.toCBOR()), [keyItem, valueItem]);
    }
    return new CborTaggedMapAsMapExt(new CborMap([...seen.values()]));
  },

  isJSType: (value: unknown): value is Map<unknown, unknown> =>
    value instanceof Map,
};

export default map;
