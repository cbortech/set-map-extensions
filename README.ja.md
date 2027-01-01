# @cbortech/set-map-extensions

[@cbortech/cbor](https://www.npmjs.com/package/@cbortech/cbor) 用の Set(CBOR タグ 258)・Map(CBOR タグ 259)アプリケーション拡張です。

[@cbortech/cbor](https://www.npmjs.com/package/@cbortech/cbor) は [CBOR](https://www.rfc-editor.org/rfc/rfc8949.html)・[CDN](https://datatracker.ietf.org/doc/draft-ietf-cbor-edn-literals/)・JavaScript 値を相互変換する TypeScript ライブラリです。

プレイグラウンドは https://cbor.tech/cbor/ で公開されています。

このパッケージには、それぞれ独自の CDN 記法を追加する 2 つの独立した拡張が含まれています。

- **`set`** — [CBOR タグ 258](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml)(mathematical finite set。[CBOR Sets specification](https://github.com/input-output-hk/cbor-sets-spec/blob/master/CBOR_SETS.md) で定義)を `SET<<[...]>>` として表記します。記法の完全な仕様は [docs/cdn-set-notation.ja.md](docs/cdn-set-notation.ja.md) を参照してください。
- **`map`** — [CBOR タグ 259](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml)(明示的な `Map` データ型。[js-cbor-codec の explicit-map 仕様](https://github.com/shanewholloway/js-cbor-codec/blob/master/docs/CBOR-259-spec--explicit-maps.md) で定義)を `MAP<<...>>` として表記します。記法の完全な仕様は [docs/cdn-map-notation.ja.md](docs/cdn-map-notation.ja.md) を参照してください。

## インストール

```bash
npm install @cbortech/cbor @cbortech/set-map-extensions
```

## 使い方

`set`・`map` のどちらも同じ 6 種類の変換に対応しています。ここでは `CBOR`
インスタンスの API(`parse`/`stringify` は `JSON.parse`/`JSON.stringify` と
対応します。API の詳細は [@cbortech/cbor](https://www.npmjs.com/package/@cbortech/cbor)
を参照してください)を使って揃えています。

### set 拡張

```ts
import { CBOR } from '@cbortech/cbor';
import { set } from '@cbortech/set-map-extensions';

const cbor = new CBOR({ extensions: [set] });

// CDN -> JS: SET<<[...]>> は Set になる。
console.log(cbor.parse('SET<<["a","b","c"]>>'));
// Set(3) { 'a', 'b', 'c' }

// JS -> CDN: Set は SET<<[...]>> になる。
console.log(cbor.stringify(new Set(['a', 'b', 'c'])));
// SET<<["a","b","c"]>>

// JS -> CBOR: Set はタグ 258 としてエンコードされる(toHex() で注釈付きダンプを表示)。
const encoded = cbor.encode(new Set(['a', 'b', 'c']));
console.log(cbor.toHex(encoded));
// D9 01 02     -- Tag 258
//    83        -- Array of length 3
//       61 61  -- "a"
//       61 62  -- "b"
//       61 63  -- "c"

// CBOR -> JS: タグ 258 は再び Set にデコードされる。
console.log(cbor.decode(encoded));
// Set(3) { 'a', 'b', 'c' }

// CDN -> CBOR: SET<<[...]>> は上と同じタグ 258 のバイト列にコンパイルされる。
const compiled = cbor.compile('SET<<["a","b","c"]>>');
console.log(cbor.toHex(compiled));
// D9 01 02     -- Tag 258
//    83        -- Array of length 3
//       61 61  -- "a"
//       61 62  -- "b"
//       61 63  -- "c"

// CBOR -> CDN: タグ 258 は SET<<[...]>> に戻る。
console.log(cbor.decompile(compiled));
// SET<<["a","b","c"]>>
```

### map 拡張

```ts
import { CBOR } from '@cbortech/cbor';
import { map } from '@cbortech/set-map-extensions';

const cbor = new CBOR({ extensions: [map] });

// CDN -> JS: MAP<<{...}>> は Map になる。
console.log(cbor.parse('MAP<<{"a": 1, "b": 2}>>'));
// Map(2) { 'a' => 1, 'b' => 2 }

// JS -> CDN: Map は MAP<<{...}>> になる。
console.log(
  cbor.stringify(
    new Map([
      ['a', 1],
      ['b', 2],
    ])
  )
);
// MAP<<{"a":1,"b":2}>>

// JS -> CBOR: Map はタグ 259 としてエンコードされる(toHex() で注釈付きダンプを表示)。
const encoded = cbor.encode(
  new Map([
    ['a', 1],
    ['b', 2],
  ])
);
console.log(cbor.toHex(encoded));
// D9 01 03     -- Tag 259
//    A2        -- Map of length 2
//       61 61  -- "a"
//       01     -- 1
//       61 62  -- "b"
//       02     -- 2

// CBOR -> JS: タグ 259 は再び Map にデコードされる。
console.log(cbor.decode(encoded));
// Map(2) { 'a' => 1, 'b' => 2 }

// CDN -> CBOR: MAP<<{...}>> は上と同じタグ 259 のバイト列にコンパイルされる。
const compiled = cbor.compile('MAP<<{"a": 1, "b": 2}>>');
console.log(cbor.toHex(compiled));
// D9 01 03     -- Tag 259
//    A2        -- Map of length 2
//       61 61  -- "a"
//       01     -- 1
//       61 62  -- "b"
//       02     -- 2

// CBOR -> CDN: タグ 259 は MAP<<{...}>> に戻る。
console.log(cbor.decompile(compiled));
// MAP<<{"a":1,"b":2}>>

// マップのキーは文字列に限らない。マップ形式は数値などの非テキストキーも
// そのまま受け付ける。
console.log(cbor.parse('MAP<<{1: true, 2: false}>>'));
// Map(2) { 1 => true, 2 => false }
```

`set` と `map` は 1 つの `CBOR` インスタンスに組み合わせて使えます。

```ts
import { CBOR } from '@cbortech/cbor';
import { set, map } from '@cbortech/set-map-extensions';

const cbor = new CBOR({ extensions: [set, map] });
```

## CDN 記法

### set

- `SET<<[1, 2, 3]>>` は配列 `[1, 2, 3]` に対するタグ 258 を生成します。
- `SET<<[]>>` は空集合を生成します。
- 汎用タグ記法 `258([1, 2, 3])` も等価です。
- 閉じ `>>` の後のエンコーディング指標はタグヘッドの幅を制御します: `SET<<[1, 2]>>_2`。
- `SET'...'`(app-string 形式)はサポートしません。

app-sequence の中身はちょうど 1 個の配列でなければならず、その配列の要素が
集合のメンバーになります。重複要素(各要素の CBOR エンコードのバイト列で比較)は
strict モードでは `SyntaxError` になり、`strict: false` でパースすると警告付きで
除去されます。バイナリ CBOR 入力に含まれる重複の扱いを含む完全な規則は
[docs/cdn-set-notation.ja.md](docs/cdn-set-notation.ja.md) を参照してください。

### map

- `MAP<<{"key": "value", ...}>>` はタグ 259 付きの CBOR マップを生成します。
- `MAP<<{}>>` は空のマップを生成します。
- キーはテキスト文字列に限らず任意の CBOR データ項目を使えます。

記法の完全な仕様は [docs/cdn-map-notation.ja.md](docs/cdn-map-notation.ja.md) を参照してください。

## JavaScript との対応

| 拡張  | `toJS()`                                                                    | `fromJS()`                                              |
| ----- | --------------------------------------------------------------------------- | ------------------------------------------------------- |
| `set` | JavaScript `Set`(挿入順を保持、JavaScriptの Set で等しい要素は畳み込まれる) | `Set` → 挿入順のタグ 258 配列                           |
| `map` | JavaScript `Map`(挿入順を保持、重複キーは最後の出現を採用)                  | すべての `Map` インスタンス → タグ 259 付き CBOR マップ |

タグなしの CBOR マップに非テキストキーでエンコードしたい場合は、`Map` の代わりに `@cbortech/cbor` の `MapEntries` を使ってください。

重複キーが畳み込まれるのは `toJS()`/`fromJS()` の場合のみです。CDN/AST 上では重複キーがそのまま残ることがあり、バイナリ CBOR の strict デコードは重複キーを持つマップを畳み込まずにエラーにします。

## ライセンス

Apache-2.0
