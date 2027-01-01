import { describe, expect, test } from 'vitest';
import { CBOR, CddlMismatchError, type CborExtension } from '@cbortech/cbor';
import { CborMap, CborTag, CborTextString, CborUint } from '@cbortech/cbor/ast';
import { CborTaggedMapAsMapExt, CborTaggedMapExt, map, TAG_MAP } from './map';

const hexToBytes = (hex: string): Uint8Array =>
  new Uint8Array(hex.match(/.{2}/g)!.map((b) => parseInt(b, 16)));

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const cbor = new CBOR({ extensions: [map] });

describe('MAP<<{...}>> — map form', () => {
  test('parses into tag 259 over a CBOR map', () => {
    const value = cbor.fromCDN('MAP<<{"key": "value"}>>');

    expect(value).toBeInstanceOf(CborTaggedMapAsMapExt);
    expect((value as CborTaggedMapExt).tag).toBe(TAG_MAP);
    expect((value as CborTaggedMapExt).content).toBeInstanceOf(CborMap);
    expect(value.toCDN()).toBe('MAP<<{"key":"value"}>>');
  });

  test('toJS() returns a JavaScript Map', () => {
    const value = cbor.fromCDN('MAP<<{"a": 1, "b": [2, 3]}>>');
    const js = value.toJS();

    expect(js).toBeInstanceOf(Map);
    expect(js).toEqual(
      new Map<string, unknown>([
        ['a', 1],
        ['b', [2, 3]],
      ])
    );
  });

  test('parse() returns a JavaScript Map', () => {
    const js = cbor.parse('MAP<<{"a": 1}>>');

    expect(js).toBeInstanceOf(Map);
    expect((js as Map<unknown, unknown>).get('a')).toBe(1);
  });

  test('supports non-text keys', () => {
    const value = cbor.fromCDN('MAP<<{1: "int", h\'00\': "bytes"}>>');
    const js = value.toJS() as Map<unknown, unknown>;

    expect(js.size).toBe(2);
    expect(js.get(1)).toBe('int');
    expect(value.toCDN()).toBe('MAP<<{1:"int",h\'00\':"bytes"}>>');
  });

  test('empty map round-trips', () => {
    const value = cbor.fromCDN('MAP<<{}>>');

    expect(value.toCDN()).toBe('MAP<<{}>>');
    expect(value.toJS()).toEqual(new Map());
  });

  test('nested MAP notation round-trips', () => {
    const cdn = 'MAP<<{"inner":MAP<<{"a":1}>>}>>';
    const value = cbor.fromCDN(cdn);

    expect(value.toCDN()).toBe(cdn);
    const js = value.toJS() as Map<string, Map<string, number>>;
    expect(js.get('inner')).toBeInstanceOf(Map);
    expect(js.get('inner')!.get('a')).toBe(1);
  });

  test('falls back to numeric tag notation when appPrefix is false', () => {
    const value = cbor.fromCDN('MAP<<{"key": "value"}>>');

    expect(value.toCDN({ appPrefix: false })).toBe('259({"key":"value"})');
  });
});

describe('MAP — invalid input', () => {
  test.each([
    ["MAP'...'", "MAP'{}'"],
    ['zero items', 'MAP<<>>'],
    ['two items', 'MAP<<{}, {}>>'],
    ['non-container item', 'MAP<<"text">>'],
    ['array item', 'MAP<<[["a", 1]]>>'],
  ])('rejects %s (strict mode)', (_name, cdn) => {
    expect(() => cbor.fromCDN(cdn)).toThrow(SyntaxError);
  });
});

describe('MAP — CBOR encoding and decoding', () => {
  test('encodes as tag 259 (d9 0103) over a map', () => {
    const encoded = cbor.fromCDN('MAP<<{"a": 1}>>').toCBOR();

    expect(bytesToHex(encoded)).toBe('d90103a1616101');
  });

  test('decodes tag 259 binary back into MAP notation', () => {
    const decoded = cbor.fromCBOR(hexToBytes('d90103a1616101'));

    expect(decoded).toBeInstanceOf(CborTaggedMapAsMapExt);
    expect(decoded.toCDN()).toBe('MAP<<{"a":1}>>');
    expect(decoded.toJS()).toEqual(new Map([['a', 1]]));
  });

  test('decodes indefinite-length map content and re-encodes identically', () => {
    const bytes = hexToBytes('d90103bf616101ff');
    const decoded = cbor.fromCBOR(bytes);

    expect(decoded).toBeInstanceOf(CborTaggedMapAsMapExt);
    expect(decoded.toCDN()).toBe('MAP<<{_ "a":1}>>');
    expect(decoded.toCBOR()).toEqual(bytes);
  });

  test('259({...}) CDN notation is recognized and formatted as MAP', () => {
    expect(cbor.format('259({"a": 1})')).toBe('MAP<<{"a":1}>>');
  });

  test('does not claim tag 259 values whose content is not a map', () => {
    const decoded = cbor.fromCDN('259("not a map")');

    expect(decoded).toBeInstanceOf(CborTag);
    expect(decoded).not.toBeInstanceOf(CborTaggedMapExt);
    expect(decoded.toCDN()).toBe('259("not a map")');
  });
});

describe('MAP — encoding indicators', () => {
  test('MAP<<{...}>>_2 applies EI to tag 259', () => {
    const value = cbor.fromCDN('MAP<<{"a": 1}>>_2');

    expect(value.toCDN()).toBe('MAP<<{"a":1}>>_2');
    expect(bytesToHex(value.toCBOR())).toBe('da00000103' + 'a1616101');
  });

  test('CBOR decoder preserves non-canonical tag width in MAP notation', () => {
    const bytes = hexToBytes('da00000103a1616101');
    const decoded = cbor.fromCBOR(bytes);

    expect(decoded).toBeInstanceOf(CborTaggedMapAsMapExt);
    expect(decoded.toCDN()).toBe('MAP<<{"a":1}>>_2');
    expect(decoded.toCBOR()).toEqual(bytes);
    expect(decoded.toCDN({ encodingIndicators: 'never' })).toBe(
      'MAP<<{"a":1}>>'
    );
  });

  test('encodingIndicators option controls the suffix', () => {
    // 'always' also annotates the inner map's key/value (library-wide rule);
    // the MAP tag itself gets its canonical width suffix _1.
    const value = cbor.fromCDN('MAP<<{"a": 1}>>');

    expect(value.toCDN({ encodingIndicators: 'always' })).toBe(
      'MAP<<{_i "a"_i:1_i}>>_1'
    );
    expect(value.toCDN({ encodingIndicators: 'never' })).toBe('MAP<<{"a":1}>>');
  });
});

describe('MAP — fromJS', () => {
  test('fromJS(Map) produces tag 259 over a CBOR map', () => {
    const item = cbor.fromJS(new Map([['key', 'value']]));

    expect(item).toBeInstanceOf(CborTaggedMapAsMapExt);
    expect(item.toCDN()).toBe('MAP<<{"key":"value"}>>');
  });

  test('fromJS(Map) round-trips through CBOR', () => {
    const original = new Map<unknown, unknown>([
      ['text', 'value'],
      [1, [true, null]],
    ]);
    const decoded = cbor.fromCBOR(cbor.fromJS(original).toCBOR());

    expect(decoded.toJS()).toEqual(original);
  });

  test('fromJS drops distinct JS keys with identical encodings, keeping the last value', () => {
    const item = cbor.fromJS(
      new Map<unknown, unknown>([
        [{ a: 1 }, 'x'],
        [{ a: 1 }, 'y'],
      ])
    );

    expect(item).toBeInstanceOf(CborTaggedMapAsMapExt);
    expect(item.toCDN()).toBe('MAP<<{{"a":1}:"y"}>>');
    // The resulting bytes must not contain a duplicate CBOR map key, or a
    // strict binary decode of this exact output would throw.
    expect(() => cbor.fromCBOR(item.toCBOR())).not.toThrow();
  });

  test('fromJS converts nested Maps recursively', () => {
    const item = cbor.fromJS(new Map([['inner', new Map([['a', 1]])]]));

    expect(item.toCDN()).toBe('MAP<<{"inner":MAP<<{"a":1}>>}>>');
  });

  test('fromJS converts Maps nested inside objects and arrays', () => {
    const item = cbor.fromJS({ list: [new Map([['a', 1]])] });

    expect(item.toCDN()).toBe('{"list":[MAP<<{"a":1}>>]}');
  });

  test('Map instances survive a replacer pipeline via isJSType', () => {
    const item = cbor.fromJS(
      { keep: new Map([['a', 1]]), drop: 'x' },
      { replacer: (key, value) => (key === 'drop' ? undefined : value) }
    );

    expect(item.toCDN()).toBe('{"keep":MAP<<{"a":1}>>,"drop":undefined}');
  });

  test('insertion order is preserved', () => {
    const original = new Map([
      ['z', 1],
      ['a', 2],
    ]);
    const decoded = cbor.fromCBOR(cbor.fromJS(original).toCBOR());

    expect([...(decoded.toJS() as Map<string, number>).keys()]).toEqual([
      'z',
      'a',
    ]);
  });
});

describe('MAP — options', () => {
  test('comments around the map are kept', () => {
    const options = { preserveComments: true };
    const value = cbor.fromCDN('MAP<< /a/ {1: 2} # b\n >>_2', options);

    expect(value.toCDN({ indent: 2, ...options })).toBe(
      'MAP<<\n  /a/ {\n    1: 2\n  } # b\n>>_2'
    );
    expect(value.toCDN(options)).toBe('MAP<<{1:2}>>_2');
  });

  test('preserveAppPrefix keeps the tag notation of the source', () => {
    const source = '[259({1:2}),0x103_2({}),MAP<<{}>>]';
    const value = cbor.fromCDN(source);

    expect(value.toCDN({ preserveAll: true })).toBe(source);
    expect(value.toCDN()).toBe('[MAP<<{1:2}>>,MAP<<{}>>_2,MAP<<{}>>]');
  });

  test('toCDN() itemOptions get paths from the root', () => {
    const paths: (readonly unknown[])[] = [];
    cbor.fromCDN('[MAP<<{"k": [1]}>>]').toCDN({
      itemOptions: (_item, { path }) => {
        paths.push(path);
        return undefined;
      },
    });

    // The key has the path of the map
    expect(paths).toEqual([[], [0], [0], [0], [0, 'k'], [0, 'k', 0]]);
  });

  test('toJS() itemOptions apply to keys and values', () => {
    const calls: [boolean | undefined, readonly unknown[]][] = [];
    const itemOptions = (_item: unknown, ctx: object) => {
      const { isMapKey, path } = ctx as {
        isMapKey?: boolean;
        path: readonly unknown[];
      };
      calls.push([isMapKey, path]);
      return undefined;
    };
    const value = cbor.fromCDN('[MAP<<{"k": {"n": 1}}>>]');
    const expected = [
      [undefined, []],
      [undefined, [0]],
      [true, [0]],
      [undefined, [0, 'k']],
      [undefined, [0, 'k', 'n']],
    ];

    expect(value.toJS({ itemOptions })).toEqual([new Map([['k', { n: 1 }]])]);
    expect(calls).toEqual(expected);
  });

  test('toJS() hooks of extensions apply to keys and values', () => {
    const hook: CborExtension = {
      toJS: (item) =>
        item instanceof CborUint ? { value: `#${item.value}` } : undefined,
    };

    expect(
      cbor.fromCDN('MAP<<{1: 2, 3: [4]}>>').toJS({ extensions: [hook] })
    ).toEqual(
      new Map<unknown, unknown>([
        ['#1', '#2'],
        ['#3', ['#4']],
      ])
    );
  });

  test('fromJS() validates the whole value against a CDDL schema', () => {
    const cddl = 'root = #6.259({* tstr => int})';

    expect(cbor.fromJS(new Map([['a', 1]]), { cddl }).toCDN()).toBe(
      'MAP<<{"a":1}>>'
    );
    expect(() => cbor.fromJS(new Map([['a', 'x']]), { cddl })).toThrow(
      CddlMismatchError
    );
  });
});

describe('MAP — AST construction', () => {
  test('CborTaggedMapAsMapExt can be built directly', () => {
    const item = new CborTaggedMapAsMapExt(
      new CborMap([[new CborTextString('a'), new CborTextString('b')]])
    );

    expect(item.toCDN()).toBe('MAP<<{"a":"b"}>>');
    expect(item.toJS()).toEqual(new Map([['a', 'b']]));
  });
});
