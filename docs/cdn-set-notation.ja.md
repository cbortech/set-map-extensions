# SET<<...>> — CBOR タグ 258(有限集合)用の CDN 記法

このドキュメントは、[@cbortech/set-map-extensions](../README.md) の `set`
拡張が実装する `SET<<...>>` 記法を規定します。この記法は、
[draft-ietf-cbor-edn-literals](https://datatracker.ietf.org/doc/draft-ietf-cbor-edn-literals/)
が定めるアプリケーション拡張(application extension)の仕組みに沿って、
本パッケージが独自に定義したものです。

## 背景

CBOR タグ 258 は [IANA CBOR Tags レジストリ](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml)
に "Mathematical finite set" として登録されており、
[CBOR Sets specification](https://github.com/input-output-hk/cbor-sets-spec/blob/master/CBOR_SETS.md)
で定義されています。タグの内容は、集合のメンバーを要素とする CBOR 配列です。

## 構文

```
SET<<[element, element, ...]>>
```

`<<...>>` の中身はちょうど 1 個の配列でなければならず、その配列の要素が
集合のメンバーになります。`SET` のマッチングは大文字小文字を区別します。
小文字の `set<<...>>` はこの拡張には認識されません(エラーにはならず、
未解決の汎用 app-sequence としてパースされます)。

```
SET<<["a", "b", "c"]>>      // 3 要素の集合
SET<<[]>>                   // 空集合
SET<<[1, SET<<[2, 3]>>]>>   // 集合はネストできる
```

`SET<<[...]>>` と汎用タグ記法 `258([...])` は等価です — どちらも同じ値にパースされ、
同じバイト列にエンコードされます。`SET'...'`(app-string 形式)は定義されておらず、
`SyntaxError` になります。

## CBOR エンコーディング

```
SET<<["a","b","c"]>>   ⇒   d9 0102 83 61 61 61 62 61 63
                            │      └ ["a","b","c"]
                            └ tag(258)
```
