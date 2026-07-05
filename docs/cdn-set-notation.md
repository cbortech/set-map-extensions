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

## CBOR encoding

```
SET<<["a","b","c"]>>   ⇒   d9 0102 83 61 61 61 62 61 63
                            │      └ ["a","b","c"]
                            └ tag(258)
```
