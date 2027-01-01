# SET<<...>> — CDN notation for CBOR tag 258 (finite sets)

This document specifies the `SET<<...>>` notation implemented by the `set`
extension of [@cbortech/set-map-extensions](../README.md). The notation is
defined independently by this package, following the application-extension
mechanism of
[draft-ietf-cbor-edn-literals](https://datatracker.ietf.org/doc/draft-ietf-cbor-edn-literals/).

## Background

CBOR tag 258 is registered in the
[IANA CBOR Tags registry](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml)
as "Mathematical finite set" and defined by the
[CBOR Sets specification](https://github.com/input-output-hk/cbor-sets-spec/blob/master/CBOR_SETS.md).
Its tag content is a CBOR array whose elements are the members of the set.

## Syntax

```
SET<<[element, element, ...]>>
```

`<<...>>` must contain exactly one item, and that item must be an array —
its elements become the members of the set. Matching on `SET` is
case-sensitive; lowercase `set<<...>>` is not recognized by this extension
(it parses as an unclaimed generic app-sequence rather than an error).

```
SET<<["a", "b", "c"]>>      // a set with three elements
SET<<[]>>                   // the empty set
SET<<[1, SET<<[2, 3]>>]>>   // sets can nest
```

`SET<<[...]>>` and the generic tag notation `258([...])` are equivalent —
both parse to the same value and encode to the same bytes. The `SET'...'`
app-string form is not defined and is rejected with a `SyntaxError`.

An encoding indicator after `>>` controls the width of the tag number, as in
`258_2([...])`; that of the array goes inside it:

```
SET<<[1, 2]>>_2      // 258_2([1, 2])
SET<<[_1 1, 2]>>     // 258([_1 1, 2])
```

## Duplicate elements

The elements of a set must be distinct. Two elements are duplicates if their
CBOR encodings are the same bytes, so `0` and `0_0` are not.

| Input                      | By default (strict) | With `strict: false`                        |
| -------------------------- | ------------------- | ------------------------------------------- |
| `SET<<[1, 1]>>`            | `SyntaxError`       | removed with a warning; the first one stays |
| Binary CBOR, `258([1, 1])` | error               | kept with a warning                         |

Duplicates in binary CBOR are kept so that the item encodes to the same bytes
again. For the same reason `toCDN()` writes a set with duplicates as
`258([1, 1])` instead of `SET<<[1, 1]>>`: parsing that with `strict: false`
gives the same bytes. By default it is an error, like the binary CBOR. In the
tag notation `258([...])`, versions of `@cbortech/cbor` up to 0.27.3 don't
report duplicates.

`toJS()` collapses duplicates only if they are equal as elements of a JavaScript
`Set`: `258([1, 1])` becomes a `Set` with one element, but `258([[1], [1]])` one
with two, as the arrays are different objects.

`fromJS()` drops elements that are distinct in JavaScript but have the same
encoding, such as two `{ a: 1 }` objects.

## CBOR encoding

```
SET<<["a","b","c"]>>   ⇒   d9 0102 83 61 61 61 62 61 63
                            │      └ ["a","b","c"]
                            └ tag(258)
```
