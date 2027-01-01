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
  type EncodingWidth,
  type FromCBOROptions,
  type FromJSOptions,
  type ToCDNOptions,
  type ToJSOptions,
} from '@cbortech/cbor';
import { CborArray, CborTag, type CborItem } from '@cbortech/cbor/ast';
import { encodingKey, optionsForContent, withPrefix } from './shared';

export const PREFIX_SET = 'SET';
export const TAG_SET = 258n;

/**
 * Indexes of the elements whose encoded CBOR bytes duplicate an earlier
 * element.  Equality is byte-wise on each element's own encoding, so two
 * encodings of the same value with different encoding indicators (e.g. `0`
 * and `0_0`) are NOT duplicates.
 */
function duplicateIndexes(items: readonly CborItem[]): number[] {
  // Nothing to compare, so don't encode what may be deeply nested
  if (items.length < 2) return [];
  const seen = new Set<string>();
  const duplicates: number[] = [];
  items.forEach((item, i) => {
    const key = encodingKey(item);
    if (seen.has(key)) duplicates.push(i);
    else seen.add(key);
  });
  return duplicates;
}

/** `items` without those at `indexes`. */
function withoutItems(
  items: readonly CborItem[],
  indexes: readonly number[]
): CborItem[] {
  const removed = new Set(indexes);
  return items.filter((_, i) => !removed.has(i));
}

/**
 * A copy of `array` with other items, but the same encoding, position and
 * comments. The array itself may be used elsewhere, as an extension can return
 * the same one again.
 */
function arrayWithItems(array: CborArray, items: CborItem[]): CborArray {
  const copy = new CborArray(items, {
    indefiniteLength: array.indefiniteLength,
    encodingWidth: array.encodingWidth,
  });
  copy.start = array.start;
  copy.end = array.end;
  copy.blankLineBefore = array.blankLineBefore;
  // The parser adds to these lists
  copy.warnings = array.warnings && [...array.warnings];
  const { leading, trailing, dangling } = array.comments ?? {};
  copy.comments = array.comments && {
    ...array.comments,
    ...(leading && { leading: [...leading] }),
    ...(trailing && { trailing: [...trailing] }),
    ...(dangling && { dangling: [...dangling] }),
  };
  return copy;
}

/**
 * CBOR tag(258, array) whose toCDN() emits `SET<<[...]>>` notation, or
 * `258([...])` if there are duplicate elements.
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

  override _toCDN(
    options: ToCDNOptions | undefined,
    depth: number,
    path?: readonly unknown[]
  ): string {
    const tagNotation = super._toCDN(options, depth, path);
    // Parsing `SET<<[1, 1]>>` with `strict: false` removes the duplicate, while
    // `258([1, 1])` keeps it, and so the bytes.
    if (duplicateIndexes((this.content as CborArray).items).length > 0)
      return tagNotation;
    return withPrefix(PREFIX_SET, this, options, tagNotation);
  }
}

/**
 * CBOR tag(258, array) whose toJS() returns a JavaScript `Set`.
 * Produced by the `set` extension.
 */
export class CborSetAsSetExt extends CborSetExt {
  override _toJS(
    options?: ToJSOptions,
    path?: readonly unknown[],
    occurrence?: readonly unknown[]
  ): Set<unknown> {
    return new Set(this.content._toJS(options, path, occurrence) as unknown[]);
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

    const duplicates = duplicateIndexes(array.items);
    if (duplicates.length > 0) {
      const [first] = duplicates;
      const msg = `${PREFIX_SET}<<...>>: duplicate element at index ${first}: ${array.items[first].toCDN()}`;
      if (!onError) throw new SyntaxError(msg);
      onError(msg);
      array = arrayWithItems(array, withoutItems(array.items, duplicates));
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

    // Duplicate elements are a validity violation of tag 258.  Report it
    // through the warning machinery of `options`, but always preserve the
    // elements as-is so the item re-encodes byte-for-byte.  Without `options`
    // (`258([...])` in CDN before @cbortech/cbor passed them there too) it
    // isn't known whether to be strict, so nothing is reported.
    if (options !== undefined) {
      const [first] = duplicateIndexes(value.items);
      if (first !== undefined) {
        const msg = `tag 258: set contains duplicate elements (element ${first})`;
        if (options.onWarning)
          options.onWarning({
            message: msg,
            offset: value.items[first].start ?? 0,
          });
        else if (options.silent !== true) console.warn(`CBOR: ${msg}`);
        // A SyntaxError is what the CDN parser adds the position to
        if (options.strict !== false) throw new SyntaxError(msg);
      }
    }

    return new CborSetAsSetExt(value);
  },

  fromJS(value: unknown, options: FromJSOptions): CborItem | undefined {
    if (!(value instanceof Set)) return undefined;
    const contentOptions = optionsForContent(options);
    const items = Array.from(value, (element) =>
      CBOR.fromJS(element, contentOptions)
    );
    // Distinct JS values may still encode to identical CBOR (e.g. two
    // {a: 1} objects); drop them so the encoded set stays valid.
    return new CborSetAsSetExt(
      new CborArray(withoutItems(items, duplicateIndexes(items)))
    );
  },

  isJSType: (value: unknown): value is Set<unknown> => value instanceof Set,
};

export default set;
