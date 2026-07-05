/**
 * "SET" application-extension for @cbortech/cbor — CBOR tag 258
 * (mathematical finite set, https://github.com/input-output-hk/
 * cbor-sets-spec/blob/master/CBOR_SETS.md).
 *
 * CDN notation (custom, defined by this package — see docs/cdn-set-notation.md):
 *   SET<<[element, element, ...]>>
 *
 * Produces tag 258 over a CBOR array whose elements are the set's members.
 * toJS() returns a JavaScript Set, and fromJS(Set) converts Set instances
 * back to tag 258.
 */

import {
  CBOR,
  type CborExtension,
  type FromCBOROptions,
  type FromJSOptions,
  type ToCDNOptions,
  type ToJSOptions,
} from '@cbortech/cbor';
import { CborArray, CborTag, type CborItem } from '@cbortech/cbor/ast';

export const PREFIX_SET = 'SET';
export const TAG_SET = 258n;

type EncodingWidth = Exclude<CborTag['encodingWidth'], undefined>;

// Tag 258 needs a two-byte argument (0x0102), so its canonical width is 1.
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
 * Index of the first element whose encoded CBOR bytes duplicate an earlier
 * element, or -1 when all elements are distinct.  Equality is byte-wise on
 * each element's own encoding, so two encodings of the same value with
 * different encoding indicators (e.g. `0` and `0_0`) are NOT duplicates.
 */
function firstDuplicateIndex(items: readonly CborItem[]): number {
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const key = toHex(items[i].toCBOR());
    if (seen.has(key)) return i;
    seen.add(key);
  }
  return -1;
}

function dedupeItems(items: readonly CborItem[]): CborItem[] {
  const seen = new Set<string>();
  const result: CborItem[] = [];
  for (const item of items) {
    const key = toHex(item.toCBOR());
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

/**
 * CBOR tag(258, array) whose toCDN() emits `SET<<[...]>>` notation.
 * The `SET<<...>>` notation is specific to this extension; see
 * docs/cdn-set-notation.md.
 */
export class CborSetExt extends CborTag {
  constructor(
    elements: CborArray | CborItem[],
    options?: { encodingWidth?: EncodingWidth }
  ) {
    super(
      TAG_SET,
      elements instanceof CborArray ? elements : new CborArray(elements),
      options
    );
  }

  override _toCDN(options: ToCDNOptions | undefined, depth: number): string {
    if (options?.appStrings === false) return super._toCDN(options, depth);
    // SET<<[...]>>_N controls the tag number's width; the inner array carries
    // its own indicators (e.g. [_ ...], [_1 ...]) inside the sequence.
    const eiSuffix = resolveEiSuffix(
      options,
      this.encodingWidth,
      CANONICAL_TAG_WIDTH
    );
    return `${PREFIX_SET}<<${this.content._toCDN(options, depth)}>>${eiSuffix}`;
  }
}

/**
 * CBOR tag(258, array) whose toJS() returns a JavaScript `Set`.
 * Produced by the `set` extension.
 */
export class CborSetAsSetExt extends CborSetExt {
  override _toJS(options?: ToJSOptions): Set<unknown> {
    return new Set(this.content._toJS(options) as unknown[]);
  }
}

/**
 * SET CborExtension for CBOR tag 258.
 * Tag 258 values produce CborSetAsSetExt; toJS() returns a JavaScript Set,
 * and fromJS(Set) converts Set instances to tag 258 values.
 */
export const set: CborExtension = {
  appStringPrefixes: [PREFIX_SET],
  tagNumbers: [TAG_SET],

  parseAppString(): CborItem {
    throw new SyntaxError(
      `${PREFIX_SET}'...' app-string form is not supported; use ${PREFIX_SET}<<[...]>> instead`
    );
  },

  parseAppSequence(
    _prefix: string,
    items: CborItem[],
    onError?: (msg: string) => void
  ): CborItem {
    let array: CborArray;
    if (items.length === 1 && items[0] instanceof CborArray) {
      array = items[0];
    } else {
      // Requiring a single array keeps SET<<[[1, 2]]>> (a set containing
      // one array) unambiguous.  In lenient mode the bare items are
      // recovered as the set's elements.
      const msg = `${PREFIX_SET}<<...>>: expected a single array of elements, e.g. ${PREFIX_SET}<<[1, 2]>>`;
      if (!onError) throw new SyntaxError(msg);
      onError(msg);
      array = new CborArray([...items]);
    }

    const dupIndex = firstDuplicateIndex(array.items);
    if (dupIndex >= 0) {
      const msg = `${PREFIX_SET}<<...>>: duplicate element at index ${dupIndex}: ${array.items[dupIndex].toCDN()}`;
      if (!onError) throw new SyntaxError(msg);
      onError(msg);
      array = new CborArray(dedupeItems(array.items), {
        indefiniteLength: array.indefiniteLength,
      });
    }

    return new CborSetAsSetExt(array);
  },

  parseTag(
    tag: bigint,
    value: CborItem,
    options?: FromCBOROptions
  ): CborItem | undefined {
    if (tag !== TAG_SET) return undefined;
    if (!(value instanceof CborArray)) return undefined;

    // Duplicate elements are a validity violation of tag 258.  `options`
    // is only supplied by the binary CBOR decoder; report the violation
    // through its warning machinery, but always preserve the elements
    // as-is so the item re-encodes byte-for-byte.
    if (options !== undefined) {
      const dupIndex = firstDuplicateIndex(value.items);
      if (dupIndex >= 0) {
        const msg = `tag 258: set contains duplicate elements (element ${dupIndex})`;
        if (options.onWarning)
          options.onWarning({
            message: msg,
            offset: value.items[dupIndex].start ?? 0,
          });
        else if (options.silent !== true) console.warn(`CBOR: ${msg}`);
        if (options.strict !== false) throw new Error(msg);
      }
    }

    return new CborSetAsSetExt(value);
  },

  fromJS(value: unknown, options: FromJSOptions): CborItem | undefined {
    if (!(value instanceof Set)) return undefined;
    const items: CborItem[] = [];
    const seen = new Set<string>();
    for (const element of value) {
      const item = CBOR.fromJS(element, options);
      // Distinct JS values may still encode to identical CBOR (e.g. two
      // {a: 1} objects); drop them so the encoded set stays valid.
      const key = toHex(item.toCBOR());
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
    return new CborSetAsSetExt(new CborArray(items));
  },

  isJSType: (value: unknown): value is Set<unknown> => value instanceof Set,
};

export default set;
