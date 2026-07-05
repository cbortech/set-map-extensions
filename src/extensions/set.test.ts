import { describe, expect, test } from 'vitest';
import { CBOR, type DecodeWarning, type ParseWarning } from '@cbortech/cbor';
import { CborArray, CborTag, CborUint } from '@cbortech/cbor/ast';
import { CborSetAsSetExt, CborSetExt, set, PREFIX_SET, TAG_SET } from './set';

const hexToBytes = (hex: string): Uint8Array =>
  new Uint8Array(hex.match(/.{2}/g)!.map((b) => parseInt(b, 16)));

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

// 258(["a","b","c"]) — d9 0102 (tag 258) 83 (array of 3) 61 61 / 61 62 / 61 63
const CDN = 'SET<<["a","b","c"]>>';
const HEX = 'd90102' + '83' + '616161626163';

const cbor = new CBOR({ extensions: [set] });

describe('set — SET<<[...]>>', () => {
  test('parses SET<<[...]>> into tag 258 over an array', () => {
    const value = cbor.fromCDN(CDN);

    expect(value).toBeInstanceOf(CborSetAsSetExt);
    expect((value as CborSetExt).tag).toBe(TAG_SET);
    expect((value as CborSetExt).content).toBeInstanceOf(CborArray);
    expect(value.toCDN()).toBe(CDN);
    expect(bytesToHex(value.toCBOR())).toBe(HEX);
  });

  test('parses the empty set SET<<[]>>', () => {
    const value = cbor.fromCDN('SET<<[]>>');

    expect(value).toBeInstanceOf(CborSetAsSetExt);
    expect(value.toCDN()).toBe('SET<<[]>>');
    expect(bytesToHex(value.toCBOR())).toBe('d9010280');
  });

  test('falls back to numeric tag notation when appStrings is false', () => {
    const value = cbor.fromCDN(CDN);

    expect(value.toCDN({ appStrings: false })).toBe('258(["a","b","c"])');
  });

  test('round-trips through CBOR decoding with the extension', () => {
    const decoded = cbor.fromCBOR(hexToBytes(HEX));

    expect(decoded).toBeInstanceOf(CborSetAsSetExt);
    expect(decoded.toCDN()).toBe(CDN);
    expect(bytesToHex(decoded.toCBOR())).toBe(HEX);
  });

  test('258([...]) integer-tag notation produces CborSetAsSetExt', () => {
    const value = cbor.fromCDN('258(["a","b","c"])');

    expect(value).toBeInstanceOf(CborSetAsSetExt);
    expect(value.toCDN()).toBe(CDN);
  });

  test('does not claim tag 258 over a non-array', () => {
    const value = cbor.fromCDN("258(h'00')");

    expect(value).toBeInstanceOf(CborTag);
    expect(value).not.toBeInstanceOf(CborSetExt);
  });

  test('toJS() returns a Set', () => {
    const js = cbor.fromCDN(CDN).toJS();

    expect(js).toBeInstanceOf(Set);
    expect([...(js as Set<string>)]).toEqual(['a', 'b', 'c']);
  });

  test('nested sets round-trip', () => {
    const nested = 'SET<<[1,SET<<[2,3]>>]>>';
    const value = cbor.fromCDN(nested);

    expect(value.toCDN()).toBe(nested);
    expect(cbor.fromCBOR(value.toCBOR()).toCDN()).toBe(nested);
  });
});

describe('set — encoding indicators', () => {
  test('SET<<[...]>>_2 applies EI to tag 258', () => {
    const value = cbor.fromCDN(`${CDN}_2`);

    expect(value.toCDN()).toBe(`${CDN}_2`);
    expect(bytesToHex(value.toCBOR())).toBe('da00000102' + '83616161626163');
  });

  test('CBOR decoder preserves non-canonical tag width in SET notation', () => {
    const bytes = hexToBytes('da00000102' + '83616161626163');
    const value = cbor.fromCBOR(bytes);

    expect(value).toBeInstanceOf(CborSetExt);
    expect(value.toCDN()).toBe(`${CDN}_2`);
    expect(value.toCBOR()).toEqual(bytes);
  });

  test('encodingIndicators option controls the suffix', () => {
    // 'always' also annotates the inner array and elements (library-wide rule);
    // the SET tag itself gets its canonical width suffix _1.
    expect(cbor.fromCDN(CDN).toCDN({ encodingIndicators: 'always' })).toBe(
      'SET<<[_i "a"_i,"b"_i,"c"_i]>>_1'
    );
    expect(
      cbor.fromCDN(`${CDN}_2`).toCDN({ encodingIndicators: 'never' })
    ).toBe(CDN);
  });

  test('indefinite-length inner array is preserved inside SET<<...>>', () => {
    const value = cbor.fromCDN('SET<<[_ 1,2]>>');

    expect(value.toCDN()).toBe('SET<<[_ 1,2]>>');
    expect(bytesToHex(value.toCBOR())).toBe('d90102' + '9f0102ff');
  });

  test('non-canonical inner array head is preserved inside SET<<...>>', () => {
    const bytes = hexToBytes('d90102' + '98020102'); // array head 98 02 (_0)
    const value = cbor.fromCBOR(bytes);

    expect(value.toCDN()).toBe('SET<<[_0 1,2]>>');
    expect(value.toCBOR()).toEqual(bytes);
  });
});

describe('set — validation', () => {
  test("SET'...' app-string form is rejected", () => {
    expect(() => cbor.fromCDN("SET'a'")).toThrow(SyntaxError);
    expect(() => cbor.fromCDN("SET'a'")).toThrow(/SET<<\[\.\.\.\]>>/);
  });

  test('SET<<...>> without an array throws in strict mode', () => {
    expect(() => cbor.fromCDN('SET<<1, 2>>')).toThrow(SyntaxError);
    expect(() => cbor.fromCDN('SET<<"a">>')).toThrow(SyntaxError);
    expect(() => cbor.fromCDN('SET<<>>')).toThrow(SyntaxError);
  });

  test('SET<<1, 2>> recovers bare items as elements in non-strict mode', () => {
    const warnings: ParseWarning[] = [];
    const value = cbor.fromCDN('SET<<1, 2>>', {
      strict: false,
      onWarning: (w) => warnings.push(w),
      silent: true,
    });

    expect(value).toBeInstanceOf(CborSetExt);
    expect(value.toCDN()).toBe('SET<<[1,2]>>');
    expect(warnings).toHaveLength(1);
    expect(warnings[0].message).toContain('expected a single array');
  });

  test('duplicate elements throw in strict mode', () => {
    expect(() => cbor.fromCDN('SET<<[1, 2, 1]>>')).toThrow(SyntaxError);
    expect(() => cbor.fromCDN('SET<<[1, 2, 1]>>')).toThrow(/duplicate/);
  });

  test('duplicate elements are removed with a warning in non-strict mode', () => {
    const warnings: ParseWarning[] = [];
    const value = cbor.fromCDN('SET<<[1, 2, 1]>>', {
      strict: false,
      onWarning: (w) => warnings.push(w),
      silent: true,
    });

    expect(value.toCDN()).toBe('SET<<[1,2]>>');
    expect(warnings).toHaveLength(1);
    expect(warnings[0].message).toContain('duplicate');
  });

  test('duplicate detection is byte-wise on the encoded element', () => {
    // 0 encodes as 00, 0_0 encodes as 18 00 — different bytes, not duplicates.
    const value = cbor.fromCDN('SET<<[0, 0_0]>>');

    expect(bytesToHex(value.toCBOR())).toBe('d90102' + '82001800');
  });

  test('binary decode of duplicates throws in strict mode', () => {
    const bytes = hexToBytes('d90102' + '820101');

    expect(() => cbor.fromCBOR(bytes)).toThrow(/duplicate/);
  });

  test('binary decode of duplicates warns and preserves them in non-strict mode', () => {
    const warnings: DecodeWarning[] = [];
    const bytes = hexToBytes('d90102' + '820101');
    const value = cbor.fromCBOR(bytes, {
      strict: false,
      onWarning: (w) => warnings.push(w),
      silent: true,
    });

    expect(value).toBeInstanceOf(CborSetExt);
    expect(value.toCBOR()).toEqual(bytes);
    expect(value.toCDN()).toBe('SET<<[1,1]>>');
    expect(warnings).toHaveLength(1);
    expect(warnings[0].message).toContain('duplicate');
  });

  test('258([...]) integer-tag notation does not validate duplicates', () => {
    const value = cbor.fromCDN('258([1, 1])');

    expect(value).toBeInstanceOf(CborSetExt);
    expect(bytesToHex(value.toCBOR())).toBe('d90102' + '820101');
  });
});

describe('set — fromJS', () => {
  test('fromJS(Set) produces tag 258 in insertion order', () => {
    const item = cbor.fromJS(new Set(['a', 'b', 'c']));

    expect(item).toBeInstanceOf(CborSetAsSetExt);
    expect(item.toCDN()).toBe(CDN);
    expect(bytesToHex(item.toCBOR())).toBe(HEX);
  });

  test('fromJS(Set) round-trips through CBOR', () => {
    const original = new Set([1, 'two', [3]]);
    const decoded = cbor.fromCBOR(cbor.fromJS(original).toCBOR());

    expect(decoded.toJS()).toEqual(original);
  });

  test('fromJS drops distinct JS values with identical encodings', () => {
    const item = cbor.fromJS(new Set([{ a: 1 }, { a: 1 }]));

    expect(item).toBeInstanceOf(CborSetAsSetExt);
    expect(((item as CborSetAsSetExt).content as CborArray).items).toHaveLength(
      1
    );
  });

  test('Sets nest inside plain objects and arrays via fromJS()', () => {
    const item = cbor.fromJS({ tags: new Set(['x', 'y']), list: [1] });

    expect(item.toCDN()).toBe('{"tags":SET<<["x","y"]>>,"list":[1]}');
  });

  test('nested Sets convert recursively', () => {
    const item = cbor.fromJS(new Set([1, new Set([2])]));

    expect(item.toCDN()).toBe('SET<<[1,SET<<[2]>>]>>');
    const js = item.toJS() as Set<unknown>;
    expect(js).toBeInstanceOf(Set);
    expect([...js][1]).toBeInstanceOf(Set);
  });

  test('duplicates preserved from lenient decode collapse in toJS()', () => {
    const value = cbor.fromCBOR(hexToBytes('d90102' + '820101'), {
      strict: false,
      silent: true,
    });

    expect(value.toJS()).toEqual(new Set([1]));
  });
});

describe('set — misc', () => {
  test('exported constants', () => {
    expect(PREFIX_SET).toBe('SET');
    expect(TAG_SET).toBe(258n);
  });

  test('CborSetExt accepts a plain item array', () => {
    const item = new CborSetExt([new CborUint(1), new CborUint(2)]);

    expect(item.toCDN()).toBe('SET<<[1,2]>>');
    expect(bytesToHex(item.toCBOR())).toBe('d90102' + '820102');
  });
});
