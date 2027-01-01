/**
 * What the `set` and `map` extensions have in common: both are a tag around
 * one container, written as `PREFIX<<container>>`.
 */

import type { FromJSOptions, ToCDNOptions } from '@cbortech/cbor';
import type { CborItem, CborTag } from '@cbortech/cbor/ast';

/**
 * Turn `N(content)`, as `CborTag` writes `node`, into `PREFIX<<content>>`,
 * unless the options ask for the tag notation: with `appPrefix: false`, or
 * with `preserveAppPrefix` if the source was `N(content)`.
 *
 * `CborTag` already takes care of the comments around the content, of
 * `itemOptions` and of the encoding indicator, which only has to be moved:
 * `N_2(content)` is `PREFIX<<content>>_2`.
 */
export function withPrefix(
  prefix: string,
  node: CborTag,
  options: ToCDNOptions | undefined,
  tagNotation: string
): string {
  // `ednSource` is the spelling of the tag number, so it is only there if the
  // source had one.
  if (
    options?.appPrefix === false ||
    (options?.preserveAppPrefix && node.ednSource !== undefined)
  )
    return tagNotation;
  const open = tagNotation.indexOf('(');
  const content = tagNotation.slice(open + 1, -1);
  const indicator = /_[0-3i]$/.exec(tagNotation.slice(0, open))?.[0] ?? '';
  return `${prefix}<<${content}>>${indicator}`;
}

// As one character per byte. Unlike a loop, this is fast for long strings too.
const latin1 = new TextDecoder('latin1');

/** A string that is the same for two items only if their encoding is. */
export function encodingKey(item: CborItem): string {
  return latin1.decode(item.toCBOR());
}

/**
 * The options for converting what is in a `Set` or `Map`. A CDDL schema is for
 * the whole value, which is validated once it is converted, not for its parts.
 *
 * Not `{ ...options, cddl: undefined }`, which would lack all options that
 * aren't enumerable or that are inherited. Nor a `Proxy` of `options` itself,
 * as that can't hide a `cddl` that is frozen.
 */
export function optionsForContent(options: FromJSOptions): FromJSOptions {
  if (options.cddl === undefined) return options;
  return new Proxy<FromJSOptions>(
    {},
    {
      get: (_, key) =>
        key === 'cddl' ? undefined : (Reflect.get(options, key) as unknown),
      has: (_, key) => key !== 'cddl' && Reflect.has(options, key),
      ownKeys: () => Reflect.ownKeys(options).filter((key) => key !== 'cddl'),
      getOwnPropertyDescriptor: (_, key) => {
        if (key === 'cddl') return undefined;
        const property = Reflect.getOwnPropertyDescriptor(options, key);
        // A `Proxy` can't have others than its target that aren't configurable
        return property && { ...property, configurable: true };
      },
      getPrototypeOf: () => Reflect.getPrototypeOf(options),
    }
  );
}
