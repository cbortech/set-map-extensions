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
  type EncodingWidth,
  type FromJSOptions,
  type ToCDNOptions,
  type ToJSOptions,
} from '@cbortech/cbor';
import { CborMap, CborTag, type CborItem } from '@cbortech/cbor/ast';
import { encodingKey, optionsForContent, withPrefix } from './shared';

export const PREFIX_MAP = 'MAP';
export const TAG_MAP = 259n;

/**
 * CBOR tag(259, map) whose toCDN() emits `MAP<<{...}>>` notation.
 * The `MAP<<...>>` notation is specific to this extension; see
 * docs/cdn-map-notation.md.
 */
export class CborTaggedMapExt extends CborTag {
  constructor(content: CborMap, options?: { encodingWidth?: EncodingWidth }) {
    super(TAG_MAP, content, options);
  }

  override _toCDN(
    options: ToCDNOptions | undefined,
    depth: number,
    path?: readonly unknown[]
  ): string {
    return withPrefix(
      PREFIX_MAP,
      this,
      options,
      super._toCDN(options, depth, path)
    );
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
  override _toJS(
    options?: ToJSOptions,
    path: readonly unknown[] = [],
    occurrence: readonly unknown[] = []
  ): Map<unknown, unknown> {
    const parent = this.content as CborMap;
    const result = new Map<unknown, unknown>();
    if (!options?.itemOptions && !options?.extensions?.length) {
      for (const [k, v] of parent.entries)
        result.set(k._toJS(options), v._toJS(options));
      return result;
    }
    // `itemOptions` and the hooks of extensions are for keys and values too.
    // The same paths and occurrences as for the entries of a CborMap.
    parent.entries.forEach(([k, v], i) => {
      const key = k._toJSChild(options, path, [...occurrence, `k${i}`], {
        parent,
        isMapKey: true,
        keyNode: k,
      });
      const value = v._toJSChild(
        options,
        [...path, key],
        [...occurrence, `v${i}`],
        { parent, keyNode: k }
      );
      result.set(key, value);
    });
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
    const contentOptions = optionsForContent(options);
    const seen = new Map<string, [CborItem, CborItem]>();
    for (const [k, v] of value) {
      const keyItem = CBOR.fromJS(k, contentOptions);
      const valueItem = CBOR.fromJS(v, contentOptions);
      seen.set(encodingKey(keyItem), [keyItem, valueItem]);
    }
    return new CborTaggedMapAsMapExt(new CborMap([...seen.values()]));
  },

  isJSType: (value: unknown): value is Map<unknown, unknown> =>
    value instanceof Map,
};

export default map;
