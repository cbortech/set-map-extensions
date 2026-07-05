# MAP<<...>> — CDN notation for CBOR tag 259 (explicit maps)

This document specifies the `MAP<<...>>` notation implemented by the `map`
extension of [@cbortech/set-map-extensions](../README.md). The notation is
defined independently by this package, following the application-extension
mechanism of
[draft-ietf-cbor-edn-literals](https://datatracker.ietf.org/doc/draft-ietf-cbor-edn-literals/).

## Background

CBOR tag 259 is registered in the
[IANA CBOR Tags registry](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml)
as "Map datatype with key-value operations" and defined by the
[js-cbor-codec explicit-map specification](https://github.com/shanewholloway/js-cbor-codec/blob/master/docs/CBOR-259-spec--explicit-maps.md).
Its tag content is a CBOR map, signalling that a decoder should produce an
explicit map datatype (in JavaScript, a `Map`) rather than a plain object.

## Syntax

```
MAP<<{key: value, ...}>>
```

`<<...>>` must contain exactly one item, and that item must be a CDN map.
Matching on `MAP` is case-sensitive; lowercase `map<<...>>` is not
recognized by this extension (it parses as an unclaimed generic app-sequence
rather than an error).

```
MAP<<{"name": "Alice", "age": 30}>>   // a map with two entries
MAP<<{}>>                             // the empty map
MAP<<{1: "int", h'00': "bytes"}>>     // keys aren't limited to strings
```

`MAP<<{...}>>` and the generic tag notation `259({...})` are equivalent —
both parse to the same value and encode to the same bytes. The `MAP'...'`
app-string form is not defined and is rejected with a `SyntaxError`.

## CBOR encoding

```
MAP<<{"a": 1}>>   ⇒   d9 0103 a1 61 61 01
                       │       └ {"a": 1}
                       └ tag(259)
```
