# MAP<<...>> — CBOR タグ 259(明示的マップ)用の CDN 記法

このドキュメントは、[@cbortech/set-map-extensions](../README.md) の `map`
拡張が実装する `MAP<<...>>` 記法を規定します。この記法は、
[draft-ietf-cbor-edn-literals](https://datatracker.ietf.org/doc/draft-ietf-cbor-edn-literals/)
が定めるアプリケーション拡張(application extension)の仕組みに沿って、
本パッケージが独自に定義したものです。

## 背景

CBOR タグ 259 は [IANA CBOR Tags レジストリ](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml)
に "Map datatype with key-value operations" として登録されており、
[js-cbor-codec の explicit-map 仕様](https://github.com/shanewholloway/js-cbor-codec/blob/master/docs/CBOR-259-spec--explicit-maps.md)
で定義されています。タグの内容は CBOR マップで、デコーダがプレーンオブジェクトでは
なく明示的なマップ型(JavaScript では `Map`)を生成すべきことを示します。

## 構文

```
MAP<<{key: value, ...}>>
```

`<<...>>` の中身はちょうど 1 個の項目でなければならず、その項目は CDN マップで
なければなりません。`MAP` のマッチングは大文字小文字を区別します。小文字の
`map<<...>>` はこの拡張には認識されません(エラーにはならず、未解決の汎用
app-sequence としてパースされます)。

```
MAP<<{"name": "Alice", "age": 30}>>   // 2 エントリーのマップ
MAP<<{}>>                             // 空のマップ
MAP<<{1: "int", h'00': "bytes"}>>     // キーは文字列に限らない
```

`MAP<<{...}>>` と汎用タグ記法 `259({...})` は等価です — どちらも同じ値にパースされ、
同じバイト列にエンコードされます。`MAP'...'`(app-string 形式)は定義されておらず、
`SyntaxError` になります。

## CBOR エンコーディング

```
MAP<<{"a": 1}>>   ⇒   d9 0103 a1 61 61 01
                       │       └ {"a": 1}
                       └ tag(259)
```
