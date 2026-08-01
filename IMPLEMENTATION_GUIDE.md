# Minecraft 座標マップメモ 実装解説

## 1. このドキュメントの目的

このドキュメントは、`Minecraft 座標マップメモ` の実装を技術的に理解し、独自の機能追加や画面変更を行うための開発者向け資料です。

利用者向けの操作説明ではなく、主に次の内容を扱います。

- HTML、CSS、JavaScriptの役割分担
- JavaScript内部のデータ構造
- LocalStorageへの保存と復元
- 複数ワールド管理の仕組み
- 座標一覧の生成、編集、削除
- Canvasを使ったXZ平面の描画
- 拡大縮小、ドラッグ移動、全体表示
- 補助線間隔の自動調整
- マーカーのマウスオーバー判定
- CSV出力
- 独自改修を行う際の着眼点

本アプリはフレームワークや外部ライブラリを使用せず、ブラウザ標準機能だけで構成しています。そのため、基本的なHTML/CSS/JavaScriptを追うことで、アプリ全体の動作を確認できます。

---

## 2. ファイル構成

```text
minecraft_coordinate_map/
├─ index.html
├─ style.css
├─ script.js
├─ README.md
└─ IMPLEMENTATION_GUIDE.md
```

| ファイル | 役割 |
| --- | --- |
| `index.html` | 画面の構造、入力欄、ボタン、Canvas、座標行テンプレートを定義 |
| `style.css` | レイアウト、テーマ、表、Canvas領域、レスポンシブ表示を定義 |
| `script.js` | データ管理、イベント処理、LocalStorage、Canvas描画、CSV出力を実装 |
| `README.md` | 利用者向けの機能説明と起動方法 |
| `IMPLEMENTATION_GUIDE.md` | 開発者向けの実装解説 |

アプリを起動する入口は `index.html` です。

```html
<link rel="stylesheet" href="style.css">
...
<script src="script.js"></script>
```

CSSを先に読み込み、HTML要素を生成した後、最後にJavaScriptを読み込んでいます。

---

## 3. 全体構成

本アプリは、簡易的に次の3層に分けて考えられます。

```text
画面層
  index.html / style.css
        ↓ 入力イベント
処理・状態管理層
  script.js の store / state / view
        ↓ 保存・描画
ブラウザ機能層
  LocalStorage / Canvas / Blob / Download
```

大きな処理の流れは次のとおりです。

```text
利用者が入力
  ↓
JavaScriptが現在ワールドのデータを更新
  ↓
LocalStorageへ遅延保存
  ↓
必要に応じて表やCanvasを再描画
```

サーバ通信は行いません。すべて利用者のブラウザ内で完結します。

---

## 4. HTMLの構成

`index.html` は大きく次の領域に分かれています。

```text
header
  ├─ タイトル
  ├─ 説明文
  └─ テーマ選択

main
  ├─ ワールド管理
  ├─ 座標マップ
  ├─ 座標一覧
  └─ 保存データ操作
```

### 4.1 ワールド管理

主な要素は次のとおりです。

| ID | 用途 |
| --- | --- |
| `worldSelect` | ワールド切替 |
| `newWorldBtn` | 新規ワールドメモ作成 |
| `deleteWorldBtn` | 現在ワールドメモ削除 |
| `worldName` | ワールド名 |
| `seedValue` | シード値 |
| `dimensionSelect` | ディメンジョン選択 |
| `saveStatus` | 保存中・保存済み表示 |

JavaScriptはこれらのIDを使ってHTML要素を取得します。IDを変更した場合は、`script.js` 側も同時に変更する必要があります。

### 4.2 Canvas領域

XZ平面は次のCanvasへ描画します。

```html
<canvas id="mapCanvas" aria-label="登録座標のXZ平面図"></canvas>
```

マーカー情報の吹き出しは、Canvas上へ直接描かず、Canvasの上に重ねたHTML要素を利用しています。

```html
<div id="tooltip" class="tooltip" hidden></div>
```

この構成により、吹き出し内の改行や文字装飾をCSSで扱いやすくしています。

### 4.3 座標行テンプレート

座標一覧の行は、HTMLの `<template>` から複製します。

```html
<template id="rowTemplate">
  <tr>
    ...
  </tr>
</template>
```

行を追加するたびにJavaScriptでこのテンプレートを複製し、名前、XYZ、色、メモ、削除ボタンを設定します。

テンプレート方式を採用することで、JavaScript内へ長いHTML文字列を直接記述せずに済みます。

---

## 5. CSSの構成

## 5.1 CSSカスタムプロパティによるテーマ管理

色は `:root` と `body[data-theme="pastel"]` にまとめています。

```css
:root {
  --bg: #0e1418;
  --panel: #172126;
  --text: #edf5f7;
  --grid: #78909a;
  --accent: #75d5a7;
  --canvas: #0b1114;
}
```

パステルテーマでは同名の変数を上書きします。

```css
body[data-theme="pastel"] {
  --bg: #eef3ed;
  --panel: #fbfcf8;
  --text: #33413f;
  --grid: #8fa69a;
  --accent: #79b894;
  --canvas: #f6f8f1;
}
```

各部品は具体的な色ではなく `var(--text)` などを参照します。そのため、新しいテーマを追加する場合は、同じ変数を別の `data-theme` に定義する方法が基本となります。

## 5.2 縦並びレイアウト

メイン領域はFlexboxの縦方向配置です。

```css
.layout {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
```

ワールド管理、マップ、座標一覧、保存操作が上から順番に並びます。

## 5.3 座標一覧の横幅

表は列幅を維持するため、最小幅を設定しています。

```css
table {
  min-width: 1040px;
  table-layout: fixed;
}
```

画面が狭い場合は `.table-scroll` の横スクロールが有効になります。

```css
.table-scroll {
  overflow-x: auto;
}
```

列を追加する場合は、HTMLの `<th>` と `<td>` だけでなく、CSSの列幅指定も確認してください。

## 5.4 Canvasの表示サイズ

画面上のCanvas高さはCSSで決めています。

```css
#mapCanvas {
  width: 100%;
  height: 560px;
}
```

スマートフォン幅では430pxへ変更します。

```css
@media (max-width: 780px) {
  #mapCanvas {
    height: 430px;
  }
}
```

JavaScript側では、このCSS上の大きさに合わせて内部解像度を調整しています。

---

## 6. JavaScriptの基本構造

`script.js` 全体は即時実行関数で囲んでいます。

```javascript
(() => {
  'use strict';

  // アプリ本体
})();
```

これにより、内部変数や関数が不用意にグローバル領域へ公開されることを防いでいます。

処理はおおむね次の順に並んでいます。

1. 定数とHTML要素の取得
2. 初期データ生成
3. LocalStorage読込と正規化
4. 初期化とイベント登録
5. ワールド管理
6. 座標一覧管理
7. CSV出力
8. Canvas描画
9. ズーム、移動、ホバー処理
10. 初期化実行

---

## 7. 主要な状態データ

本アプリでは、役割の異なる3種類の状態を使用しています。

```javascript
let store = loadStore();
let state = currentWorld();
let view = {
  centerX: 0,
  centerZ: 0,
  pixelsPerBlock: 0.1
};
```

### 7.1 `store`

アプリ全体の保存対象です。

- 全ワールドメモ
- 次に採番するワールドメモID
- 現在選択中のワールドメモID
- テーマ

LocalStorageへ保存されるのは、この `store` です。

### 7.2 `state`

現在選択しているワールドへの参照です。

```javascript
let state = currentWorld();
```

`state.worldName` や `state.points` を更新すると、実体である `store.worlds` 内の現在ワールドも更新されます。

### 7.3 `view`

Canvasの表示状態です。

| プロパティ | 内容 |
| --- | --- |
| `centerX` | Canvas中央に表示するMinecraftのX座標 |
| `centerZ` | Canvas中央に表示するMinecraftのZ座標 |
| `pixelsPerBlock` | Minecraftの1ブロックを画面上で何pxとして描くか |

`view` はLocalStorageへ保存していません。そのため、ページを再読込するとマップの表示位置と拡大率は初期化されます。

表示位置も保存したい場合は、ワールドデータへ `view` を持たせる改修が必要です。

---

## 8. 保存データの構造

LocalStorageには、次のようなJSONを保存します。

```json
{
  "nextWorldId": 3,
  "activeWorldId": 1,
  "theme": "dark",
  "worlds": [
    {
      "id": 1,
      "worldName": "サバイバル",
      "seedValue": "1234567890",
      "dimension": "overworld",
      "points": [
        {
          "id": "550e8400-e29b-41d4-a716-446655440000",
          "name": "拠点",
          "x": 120,
          "y": 64,
          "z": -350,
          "color": "#73c7ff",
          "note": "平原バイオーム"
        }
      ]
    }
  ]
}
```

## 8.1 LocalStorageキー

保存先のキーは次の定数です。

```javascript
const STORAGE_KEY = 'minecraft-coordinate-map-memo-v1';
```

保存形式を大きく変更し、旧データを読み込みたくない場合は、このキーの末尾を `v2` などへ変更できます。

```javascript
const STORAGE_KEY = 'minecraft-coordinate-map-memo-v2';
```

反対に、既存データを引き継ぐ場合は、キーを変えずに `normalizeStore()` で不足項目を補完する方法が基本です。

## 8.2 ワールドメモIDと座標IDの違い

ワールドメモIDは利用者が確認できる連番です。

```javascript
nextWorldId: 2
activeWorldId: 1
```

新規作成時は `nextWorldId` を使用し、その後に1増やします。

```javascript
const id = store.nextWorldId++;
```

削除済みIDは再利用しません。

一方、各座標の `id` は内部処理用で、UUIDを使用します。

```javascript
function randomId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}
```

表の行番号は並び順で変わりますが、座標IDは変わりません。このIDを使うことで、特定の行を安全に更新・削除できます。

---

## 9. 起動時の処理

ファイル末尾で `initialize()` を呼び出します。

```javascript
initialize();
```

初期化処理は次の順番です。

```javascript
function initialize() {
  bindEvents();
  applyTheme();
  renderWorldSelect();
  loadWorldIntoForm();
  resizeCanvas();
  fitAllPoints();
}
```

| 処理 | 内容 |
| --- | --- |
| `bindEvents()` | ボタン、入力欄、Canvas操作へイベントを登録 |
| `applyTheme()` | 保存テーマを画面へ適用 |
| `renderWorldSelect()` | ワールド選択肢を生成 |
| `loadWorldIntoForm()` | 現在ワールドを入力欄と表へ反映 |
| `resizeCanvas()` | Canvas内部解像度を画面サイズへ合わせる |
| `fitAllPoints()` | 登録座標が収まるよう表示範囲を調整 |

---

## 10. LocalStorageへの保存

保存には `scheduleSave()` を使用します。

```javascript
function scheduleSave() {
  elements.saveStatus.textContent = '保存中...';
  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    elements.saveStatus.textContent = '保存済み';
  }, 200);
}
```

入力のたびに即座に保存するのではなく、200ミリ秒待ってから保存しています。

これはデバウンスと呼ばれる簡易的な制御です。文字入力中に何度もLocalStorageへ書き込むことを避け、最後の入力から200ミリ秒後に1回だけ保存します。

```text
1文字目入力 → 予約
2文字目入力 → 前の予約を取消して再予約
3文字目入力 → 前の予約を取消して再予約
入力停止     → 200ms後に保存
```

### 注意点

ブラウザやタブを入力直後に閉じた場合、200ミリ秒の保存待ちが完了しない可能性があります。より厳密に保存する場合は、次の対応が考えられます。

- `beforeunload` で同期的に最終保存する
- 重要操作では即時保存用関数を呼ぶ
- デバウンス時間を短くする

通常利用では現在の方式で十分軽量です。

---

## 11. 保存データの正規化

LocalStorageのJSONは、直接そのまま信用せず `normalizeStore()` を通します。

主な目的は次のとおりです。

- `worlds` が配列であることを確認
- ワールドメモIDを数値へ変換
- 文字列項目を文字列へ変換
- 不正なディメンジョンを `overworld` へ戻す
- 座標を数値または空文字へ統一
- 色コードを検証
- メモを100文字へ制限
- 現在ワールドメモIDが存在するか確認
- 次のワールドメモIDが最大ID以下にならないよう補正

例えば色は次の正規表現で確認しています。

```javascript
/^#[0-9a-f]{6}$/i
```

これは `#73c7ff` のような6桁16進カラーだけを許可します。

正規化処理は、保存データの形式変更や手動編集に対する簡易的な防御です。

---

## 12. ワールド管理

## 12.1 ワールド選択肢の生成

`renderWorldSelect()` は `store.worlds` から `<option>` を生成します。

表示文字列は `worldLabel()` が組み立てます。

```text
ID 1［オーバーワールド］：サバイバル
```

ワールド名が未入力の場合は、IDとディメンジョンだけを表示します。

## 12.2 ワールド切替

ワールド選択欄が変更されると、次の処理を行います。

```text
activeWorldIdを変更
  ↓
stateを現在ワールドへ切替
  ↓
入力欄と座標表を再生成
  ↓
全座標が収まるようマップ表示を調整
```

関連関数は次のとおりです。

- `switchWorld()`
- `currentWorld()`
- `loadWorldIntoForm()`
- `fitAllPoints()`

## 12.3 新規ワールドメモ作成

`createNewWorld()` では、次の処理を行います。

```javascript
const id = store.nextWorldId++;
store.worlds.push(createWorld(id));
store.activeWorldId = id;
```

新しいワールドには初期値として、原点のサンプル座標が1件入ります。

```javascript
points: [createPoint(0, true)]
```

空の状態から開始したい場合は、`createWorld()` を次のように変更します。

```javascript
function createWorld(id) {
  return {
    id,
    worldName: '',
    seedValue: '',
    dimension: 'overworld',
    points: []
  };
}
```

## 12.4 ワールドメモ削除

削除前にブラウザ標準の `confirm()` を表示します。

```javascript
if (!confirm(`ワールドメモID ${state.id} を削除します。よろしいですか？`)) {
  return;
}
```

すべてのワールドが削除された場合は、新しい空のワールドを自動作成します。アプリ内部で「ワールドが0件」という状態を持たせないためです。

---

## 13. 座標一覧の描画

座標表は `renderRows()` で作り直します。

```text
既存のtbodyを空にする
  ↓
state.pointsを先頭から処理
  ↓
templateを複製
  ↓
各入力欄へ値を設定
  ↓
inputイベントと削除イベントを登録
  ↓
tbodyへ追加
```

行生成の中心は次の処理です。

```javascript
const row = elements.rowTemplate.content
  .firstElementChild
  .cloneNode(true);
```

`cloneNode(true)` の `true` は、子要素を含めて複製する指定です。

## 13.1 入力値の反映

各行の入力欄へ `input` イベントを設定します。

```javascript
row.querySelectorAll('input, textarea').forEach(input => {
  input.addEventListener('input', () => {
    updatePointFromRow(point.id, row);
  });
});
```

入力されるたびに、座標IDから対象データを探し、入力欄の内容を反映します。

```javascript
const p = state.points.find(v => v.id === id);
```

更新後は次の2処理を行います。

```javascript
scheduleSave();
drawMap();
```

そのため、座標入力や色変更が即座にマップへ反映されます。

## 13.2 空文字と数値の扱い

数値欄が空の場合は `0` ではなく空文字として保存します。

```javascript
function readNum(input) {
  return input.value === '' ? '' : Number(input.value);
}
```

空欄を0として扱うと、未入力の座標が原点へ表示されてしまいます。空文字を明確に残すことで、未入力と0を区別しています。

## 13.3 メモ文字数

HTMLの `maxlength="100"` と、JavaScriptの `slice(0, 100)` の両方で制限しています。

```javascript
p.note = row.querySelector('.note-input').value.slice(0, 100);
```

HTML制限だけでなくJavaScript側でも切り詰めることで、保存データを直接変更した場合にも100文字を超えにくくしています。

---

## 14. 座標行の削除確認

削除ボタンを押すと `deleteRow()` が呼ばれます。

削除前に対象座標の情報を組み立てます。

```text
次の座標を削除します。

名前: 拠点
X: 120 / Y: 64 / Z: -350

この操作は元に戻せません。よろしいですか？
```

`confirm()` が `false` の場合は、そのまま処理を終了します。

```javascript
if (!confirm(message)) return;
```

確認された場合だけ、IDが一致する座標を配列から除外します。

```javascript
state.points = state.points.filter(p => p.id !== id);
```

その後、保存と表の再描画を行います。

この削除は論理削除ではなく、配列から完全に取り除く物理削除です。元に戻す機能を追加する場合は、次のような設計が必要です。

- 削除前データを一時変数へ保持する
- Undo用スタックを持つ
- `deleted` フラグを持つ論理削除へ変更する

---

## 15. Canvas描画の基本

XZ平面の描画は `drawMap()` が入口です。

```javascript
function drawMap() {
  // 背景色取得
  // Canvasクリア
  // 補助線間隔を決定
  // 補助線描画
  // 原点軸描画
  // Z方向表示
  // マーカー描画
}
```

描画順序は次のとおりです。

```text
背景
  ↓
補助線
  ↓
X=0、Z=0の軸
  ↓
「↓Z」表示
  ↓
座標マーカー
```

後から描いたものが前面へ表示されます。

---

## 16. 高DPI画面への対応

Canvasには、CSS上の表示サイズと内部描画サイズがあります。

Retinaディスプレイなどでは、CSS上の1pxに対して複数の物理ピクセルが割り当てられます。内部サイズをCSSサイズのままにすると、線や文字がぼやける場合があります。

`resizeCanvas()` では `devicePixelRatio` を利用して内部解像度を調整しています。

```javascript
const dpr = window.devicePixelRatio || 1;
canvas.width = Math.round(rect.width * dpr);
canvas.height = Math.round(rect.height * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
```

`setTransform()` を設定した後は、描画処理ではCSSピクセル単位をそのまま使用できます。

ウィンドウサイズ変更時にも `resizeCanvas()` を呼び出します。

```javascript
window.addEventListener('resize', resizeCanvas);
```

---

## 17. ワールド座標と画面座標の変換

Canvas描画で最も重要な処理です。

Minecraft座標 `(x, z)` をCanvas座標 `(screenX, screenY)` へ変換します。

```javascript
function worldToScreen(x, z, width, height) {
  return {
    x: width / 2 + (x - view.centerX) * view.pixelsPerBlock,
    y: height / 2 + (z - view.centerZ) * view.pixelsPerBlock
  };
}
```

式を分解すると次のようになります。

```text
画面X = 画面中央X + (Minecraft X - 表示中央X) × 1ブロックのpx数
画面Y = 画面中央Y + (Minecraft Z - 表示中央Z) × 1ブロックのpx数
```

画面Yは下方向が正なので、MinecraftのZ正方向も画面下方向になります。

これがマップ左側の `↓Z` 表示と対応しています。

### 17.1 逆変換

マウス位置をMinecraft座標へ戻す処理が `screenToWorld()` です。

```javascript
function screenToWorld(x, y) {
  return {
    x: view.centerX
      + (x - canvasWidth / 2) / view.pixelsPerBlock,
    z: view.centerZ
      + (y - canvasHeight / 2) / view.pixelsPerBlock
  };
}
```

これはマウス位置を基準にしたズームで使用します。

---

## 18. 補助線間隔の自動調整

補助線間隔は固定ではなく、拡大率に応じて変更します。

```javascript
function chooseGridStep(ppb) {
  const raw = 70 / ppb;
  const steps = [
    1, 2, 5, 10, 20, 50,
    100, 200, 500, 1000,
    2000, 5000, 10000,
    20000, 50000, 100000
  ];

  return steps.find(step => step >= raw) || 100000;
}
```

`ppb` は `pixelsPerBlock` です。

目標として、補助線同士が画面上で約70px以上離れるようにしています。

例えば、1ブロックが1pxで表示されている場合は次の計算です。

```text
raw = 70 / 1 = 70ブロック
```

候補のうち70以上で最初の値は100なので、100ブロック間隔になります。

補助線間隔の候補を変更したい場合は `steps` を編集します。

### 18.1 主線

通常線の5本ごとに主線を描きます。

```javascript
const major = step * 5;
```

主線にはXまたはZの座標ラベルも表示します。

### 18.2 線の視認性

通常線と主線は、色と透明度を変えています。

```javascript
ctx.strokeStyle = major ? muted : gridColor;
ctx.globalAlpha = major ? 0.68 : 0.42;
```

補助線をさらに目立たせたい場合は、主に次を変更します。

- CSSの `--grid`
- `ctx.globalAlpha`
- `ctx.lineWidth`

---

## 19. 原点と軸の描画

`drawAxes()` では、X=0とZ=0の位置をアクセント色で描画します。

```text
縦線: X = 0
横線: Z = 0
交点: 原点 (0, 0)
```

原点が現在の表示範囲外にある場合、該当する軸や原点ラベルは描画されません。

---

## 20. マーカー描画

`drawMarkers()` は、入力済みの座標から描画可能なものだけを抽出します。

```javascript
const valid = state.points.filter(isPlottable);
```

描画条件はXとZが入力済みで数値として扱えることです。

```javascript
function isPlottable(point) {
  return point.x !== ''
    && point.z !== ''
    && Number.isFinite(Number(point.x))
    && Number.isFinite(Number(point.z));
}
```

Y座標は高さ情報なので、XZ平面へのプロット条件には使用しません。

マーカーは次の順で描画します。

1. 半透明の影
2. 選択色の円
3. 文字色の外枠
4. 座標件数が20件以下なら名前ラベル

件数が多い場合に名前を非表示にしているのは、ラベル同士の重なりを抑えるためです。

```javascript
if (valid.length <= 20 && point.name) {
  // 名前を描画
}
```

この20件という閾値は自由に変更できます。

---

## 21. マウスオーバー判定

Canvas内の円はHTML要素ではないため、通常の `mouseover` イベントをマーカー単位で設定できません。

そのため、描画時にマーカーの画面座標を `renderedMarkers` へ保存します。

```javascript
renderedMarkers.push({
  point,
  x: position.x,
  y: position.y,
  radius: radius + 7
});
```

マウス移動時に、マウス座標と各マーカー中心の距離を計算します。

```javascript
Math.hypot(marker.x - mouseX, marker.y - mouseY)
```

距離が判定半径以下なら、そのマーカーにマウスが重なっていると判断します。

```javascript
const marker = renderedMarkers.find(value =>
  Math.hypot(value.x - x, value.y - y) <= value.radius
);
```

見つかった場合は、HTMLのツールチップへ名前、XYZ、メモを設定します。

メモや名前には `escapeHtml()` を通し、HTMLとして解釈されないようにしています。

```javascript
escapeHtml(point.note)
```

これは、入力欄へ `<script>` などが入った場合に、ツールチップ内でHTMLとして実行されることを防ぐ基本的な対策です。

---

## 22. ズーム処理

ズーム倍率は `pixelsPerBlock` を変更して実現します。

```javascript
view.pixelsPerBlock *= factor;
```

ただし、単純に倍率だけを変えると、常に画面中央を基準に拡大縮小されます。

本アプリでは、マウスホイールの場合はマウスポインターが指している地点を基準にズームします。

処理は次のとおりです。

```text
ズーム前のマウス位置をワールド座標へ変換
  ↓
pixelsPerBlockを変更
  ↓
ズーム後の同じ画面位置をワールド座標へ変換
  ↓
前後の差だけcenterX、centerZを補正
```

中心部分は次のコードです。

```javascript
const before = screenToWorld(screenX, screenY);
view.pixelsPerBlock = clamp(view.pixelsPerBlock * factor, 0.0008, 8);
const after = screenToWorld(screenX, screenY);

view.centerX += before.x - after.x;
view.centerZ += before.z - after.z;
```

この補正により、マウスが指している地点がズーム前後でほぼ同じ位置に残ります。

### 22.1 ズーム範囲

```javascript
clamp(value, 0.0008, 8)
```

1ブロックあたり0.0008pxから8pxまでに制限しています。

極端な拡大縮小による計算不安定や描画不能を避けるための制限です。

---

## 23. ドラッグ移動

ドラッグ開始時に、次の情報を記録します。

```javascript
{
  clientX: event.clientX,
  clientY: event.clientY,
  centerX: view.centerX,
  centerZ: view.centerZ
}
```

ドラッグ中は、開始位置からのマウス移動量をブロック数へ換算します。

```javascript
view.centerX = startCenterX
  - (currentMouseX - startMouseX) / pixelsPerBlock;
```

画面を右へドラッグした場合、地図の中心座標は左側へ移動します。そのため計算では移動量を減算しています。

Pointer Eventsを使っているため、マウスだけでなくタッチ操作にも対応しやすい実装です。

---

## 24. 全体表示

`fitAllPoints()` は、登録座標全体がCanvas内へ収まる倍率と中心を計算します。

処理は次のとおりです。

1. 描画可能な座標だけ抽出
2. XとZの最小値・最大値を取得
3. 中央値を表示中心へ設定
4. X方向とZ方向の両方が収まる倍率を計算
5. 小さい方の倍率を採用

```javascript
view.centerX = (minX + maxX) / 2;
view.centerZ = (minZ + maxZ) / 2;
```

倍率は次の考え方です。

```text
X方向倍率 = 利用可能な画面幅 ÷ X座標範囲
Z方向倍率 = 利用可能な画面高さ ÷ Z座標範囲
```

両方が収まるよう、小さい方を採用します。

```javascript
Math.min(xScale, zScale)
```

座標が1点だけの場合は範囲が0になるため、前後100ブロックを仮の範囲として追加します。

---

## 25. CSV出力

CSV出力は `exportCsv()` で行います。

### 25.1 出力項目

```text
world_memo_id,world_name,seed,dimension,name,x,y,z,color,note
```

現在選択しているワールドだけを出力します。

### 25.2 CSVエスケープ

値に次の文字が含まれる場合は、CSV規則に従ってダブルクォートで囲みます。

- カンマ
- ダブルクォート
- 改行

内部のダブルクォートは2つへ置換します。

```javascript
"村,拠点"     → ""村,拠点""
彼は"北"と言った → "彼は""北""と言った"
```

実装は `csvEscape()` です。

### 25.3 UTF-8 BOM

CSVの先頭へBOMを付けています。

```javascript
const csv = '\uFEFF' + ...;
```

日本語を含むCSVをWindows版Excelで開いた際の文字化けを起こしにくくするためです。

### 25.4 ダウンロード

CSV文字列から `Blob` を作り、一時URLを生成します。

```javascript
const blob = new Blob([csv], {
  type: 'text/csv;charset=utf-8'
});

const url = URL.createObjectURL(blob);
```

一時的な `<a>` 要素へ `download` 属性を付け、JavaScriptからクリックします。

```javascript
anchor.download = filename;
anchor.click();
```

処理後は一時URLを解放します。

```javascript
URL.revokeObjectURL(url);
```

### 25.5 ファイル名

```text
minecraft_coordinate_map_memo_yyyymmdd_hhmmss_worldmemoid1.csv
```

日時を秒まで含めるため、通常は出力ごとに異なる名前になります。


### 25.6 CSVインポート

CSVインポートは `importCsv()` から始まります。

```text
ファイル選択
  ↓
file.text() でCSV文字列を取得
  ↓
parseImportCsv() でCSVを解析
  ↓
seed + dimension が一致する既存ワールドメモを検索
  ↓
追記・新規・キャンセル選択
  ↓
保存、画面再描画、全体表示
```

CSVの解析は `parseCsvRecords()` で行います。カンマ区切りだけでなく、ダブルクォートで囲まれた値、値内のカンマ、改行、二重化されたダブルクォートを扱えるようにしています。

### 25.7 インポート時のワールド判定

既存ワールドメモへ追記するかどうかは、CSV内の `seed` と `dimension` を使って判定します。

```javascript
String(w.seedValue || '').trim() === importedSeed &&
normalizeDimension(w.dimension) === importedDimension
```

Minecraftでは同じシード値でも、オーバーワールド、ネザー、エンドではメモしたい座標の意味が異なります。そのため、シード値だけではなくディメンジョンも一致した場合だけ、既存ワールドメモ候補として扱います。

同じシード値・同じディメンジョンの候補がある場合は、確認ダイアログで次のどちらかを選びます。

- 既存ワールドメモへ座標を追記
- 新規ワールドメモとして追加

候補が複数ある場合は、確認ダイアログ内のプルダウンで追記先のワールドメモを選択します。既存ワールドメモへ追記する場合も、CSV内の `world_memo_id` はそのまま使わず、座標IDは新しく採番します。

シード値が空のCSVは、既存ワールドメモ候補の自動判定を行わず、新規ワールドメモとして追加します。

---

## 26. テーマ切替

テーマ選択時に、保存データの `theme` を変更します。

```javascript
store.theme = elements.themeSelect.value;
```

`applyTheme()` は `<body>` の `data-theme` を更新します。

```javascript
elements.body.dataset.theme = store.theme;
```

CSS側で次のセレクタが有効になります。

```css
body[data-theme="pastel"]
```

CanvasはCSSの色を自動では利用できないため、描画時に `getComputedStyle()` でCSS変数を読み取ります。

```javascript
const css = getComputedStyle(document.body);
const canvasColor = css.getPropertyValue('--canvas').trim();
```

テーマ切替後に `drawMap()` を呼び直すことで、Canvas内の背景、補助線、文字も新テーマへ更新されます。

---

## 27. 主なイベントと呼び出し先

| 操作 | イベント | 主な関数 |
| --- | --- | --- |
| ワールド切替 | `change` | `switchWorld()` |
| 新規ワールドメモ | `click` | `createNewWorld()` |
| ワールドメモ削除 | `click` | `deleteCurrentWorld()` |
| ワールド名入力 | `input` | データ更新、`scheduleSave()` |
| ディメンジョン変更 | `change` | データ更新、`renderWorldSelect()` |
| テーマ変更 | `change` | `applyTheme()`、`drawMap()` |
| 行追加 | `click` | `addRow()` |
| 座標入力 | `input` | `updatePointFromRow()` |
| 行削除 | `click` | `deleteRow()` |
| CSV出力 | `click` | `exportCsv()` |
| 全データ削除 | `click` | `deleteAllData()` |
| ホイール | `wheel` | `onWheel()`、`zoomAt()` |
| ドラッグ開始 | `pointerdown` | `onPointerDown()` |
| ドラッグ移動 | `pointermove` | `onPointerMove()` |
| マーカー確認 | `pointermove` | `onCanvasHover()` |
| 画面サイズ変更 | `resize` | `resizeCanvas()` |

---

## 28. 独自改修の例

## 28.1 座標にカテゴリを追加する

例えば「拠点」「村」「要塞」「ゲート」などのカテゴリを追加する場合は、次の箇所を変更します。

### 1. データ生成

`createPoint()` へ項目を追加します。

```javascript
category: 'other'
```

### 2. 保存データ正規化

`normalizePoints()` へ追加します。

```javascript
category: String(point.category ?? 'other')
```

### 3. HTMLテンプレート

`rowTemplate` へ `<select>` を追加します。

### 4. 表への値設定

`renderRows()` で選択値を設定します。

### 5. 入力値反映

`updatePointFromRow()` でデータへ戻します。

### 6. CSV

ヘッダと各行へ `category` を追加します。

このように、データ項目を増やす改修では「生成・正規化・画面・更新・出力」の5か所以上を確認する必要があります。

## 28.2 マーカー形状を変更する

現在は `ctx.arc()` で円を描いています。

四角へ変更する場合は、`drawMarkers()` の円描画部分を `fillRect()` へ変更します。

```javascript
ctx.fillRect(pos.x - 6, pos.y - 6, 12, 12);
```

カテゴリごとに形状を変える場合は、`point.category` で分岐します。

## 28.3 表示位置と拡大率をワールドごとに保存する

現在の `view` は一時データです。

ワールドごとに保存するなら、ワールド構造へ次を追加します。

```json
"view": {
  "centerX": 0,
  "centerZ": 0,
  "pixelsPerBlock": 0.1
}
```

必要な変更箇所は次のとおりです。

- `createWorld()`
- `normalizeStore()`
- ワールド切替時に `view` を復元
- ズーム・ドラッグ後に `state.view` を更新
- 保存処理を呼ぶ

ただし、ドラッグ中に毎回LocalStorageへ保存すると書込み回数が増えるため、ドラッグ終了時だけ保存する設計が適しています。

## 28.4 ネザー座標換算を追加する

オーバーワールドとネザーのX/Z換算を表示する場合、一般的には次の計算を使用します。

```text
オーバーワールド → ネザー: XとZを8で割る
ネザー → オーバーワールド: XとZを8倍する
```

Y座標は換算対象にしません。

実装例としては、座標一覧へ換算結果列を追加する方法と、マーカーのツールチップへ表示する方法があります。

本アプリではワールドごとにディメンジョンを持っているため、`state.dimension` で処理を分岐できます。

## 28.5 JSONバックアップを追加する

CSVは表形式で扱いやすい一方、複数ワールドを完全復元する用途には向きません。

完全バックアップ機能を追加する場合は、`store` 全体をJSONとして出力します。

```javascript
const json = JSON.stringify(store, null, 2);
```

復元ではファイル入力欄からJSONを読み、`normalizeStore()` を通してから保存すると安全です。

---

## 29. 改修時に注意する整合性

## 29.1 HTMLのIDとJavaScript

JavaScriptは `getElementById()` で要素を取得しています。

HTML側のIDを変更した場合、JavaScript側で取得できず、`null` に対してイベント登録しようとしてエラーになる可能性があります。

## 29.2 データ項目の追加漏れ

座標項目を追加する場合、最低限次を確認してください。

- `createPoint()`
- `normalizePoints()`
- `rowTemplate`
- `renderRows()`
- `updatePointFromRow()`
- `exportCsv()`

ワールド項目の場合は次を確認します。

- `createWorld()`
- `normalizeStore()`
- HTML入力欄
- `elements`
- `bindEvents()`
- `loadWorldIntoForm()`
- `exportCsv()`

## 29.3 CanvasのCSSサイズと内部サイズ

CSSでCanvas高さを変更した場合も、`resizeCanvas()` が呼ばれれば内部サイズは追随します。

ただし、JavaScriptから要素サイズを変更した直後は、必要に応じて `resizeCanvas()` を明示的に呼んでください。

## 29.4 `innerHTML` と入力値

ツールチップでは一部に `innerHTML` を使用しています。そのため、利用者入力は必ず `escapeHtml()` を通す必要があります。

安全性をさらに高めたい場合は、ツールチップ内の要素を `createElement()` と `textContent` で組み立てる方法があります。

## 29.5 LocalStorageの容量

LocalStorage容量はブラウザごとに異なりますが、一般的なテキストデータを数百件、数千件保存する程度なら大きな問題になりにくい構成です。

ただし、次のような拡張では容量に注意が必要です。

- 画像をBase64で保存する
- 非常に長いメモを大量保存する
- 数万件の座標を保存する

大規模化する場合はIndexedDBの利用を検討します。

---

## 30. 動作確認の観点

改修後は、少なくとも次を確認してください。

### ワールド管理

- 初回起動時にワールドメモID 1が作成される
- 新規ワールドメモのIDが連番になる
- ワールドを切り替えると入力内容が切り替わる
- ワールド名変更が選択肢へ反映される
- ディメンジョン変更が選択肢へ反映される
- ワールドメモ削除確認でキャンセルできる
- 最後のワールドメモ削除後も操作可能なワールドが残る

### 座標一覧

- 行追加後に入力できる
- XYZ、色、メモが保存される
- XまたはZが空欄ならマーカー表示されない
- X=0、Z=0は正しく原点へ表示される
- メモは100文字を超えない
- 行削除確認でキャンセルした場合、データが残る
- 削除確認後だけ行が消える

### マップ

- 入力変更が即座に反映される
- X正方向が右、Z正方向が下になる
- マウスホイールで拡大縮小できる
- マウス位置を基準にズームする
- ドラッグで表示位置を変更できる
- 全体表示ですべての点が収まる
- 原点へボタンで原点が中央になる
- テーマ変更でCanvas色も変わる
- マーカーのツールチップが表示される

### 保存

- ページ再読込後もデータが残る
- ワールドごとのデータが混ざらない
- テーマが保持される
- 全データ削除後に初期状態へ戻る

### CSV

- 現在ワールドだけが出力される
- ファイル名へ日時とワールドメモIDが `worldmemoid1` の形式で入る
- 日本語が文字化けしない
- カンマやダブルクォートを含むメモが崩れない
- 座標0が空欄にならない

---

## 31. ブラウザ開発者ツールでの確認

独自改修時はブラウザの開発者ツールを活用します。

### Console

JavaScriptエラーや警告を確認します。

```text
F12
  → Console
```

### LocalStorage

保存JSONを確認できます。

```text
F12
  → Application
  → Local Storage
  → file:// または対象オリジン
```

キーは次のとおりです。

```text
minecraft-coordinate-map-memo-v1
```

### 一時的なデータ確認

即時実行関数内の `store` はConsoleから直接参照できません。

デバッグ中だけ確認したい場合は、初期化前後へ次を追加できます。

```javascript
window.debugStore = store;
```

ただし、公開状態のままにするとConsoleからデータを変更できるため、確認後は削除してください。

---

## 32. 設計上の特徴と制約

### 特徴

- サーバ不要
- 外部ライブラリ不要
- 1フォルダで完結
- データ構造が単純
- Canvas座標変換を学習しやすい
- ワールド単位の状態分離が明確
- UI入力から保存、描画まで追いやすい

### 制約

- ブラウザやPCをまたいだ自動同期はない
- LocalStorage削除でデータも消える
- CSVインポートは、このアプリで出力したCSV形式を前提としている
- 画像地図や地形情報は表示しない
- マーカー名の重なり回避は簡易的
- 大量座標向けの描画最適化は行っていない
- Undo機能はない
- マップ表示位置は再読込後に保持しない

これらは用途を「探索済み座標の簡易メモと位置関係確認」に絞った結果です。

---

## 33. 改修方針の考え方

小規模な改修では、現在の構成を維持したまま関数を追加する方法で十分です。

例えば次の機能です。

- カテゴリ追加
- 座標検索
- 表の並び替え
- JSONバックアップ
- ネザー座標換算
- マーカー表示切替

一方、次のような規模へ拡張する場合は、JavaScriptを複数ファイルへ分割することを検討します。

- 複数のマップレイヤー
- 数千件以上の座標
- JSONバックアップ/復元
- Undo/Redo
- 複雑な絞り込み
- 画像やアイコン管理
- IndexedDB利用

分割例は次のとおりです。

```text
js/
├─ app.js
├─ storage.js
├─ world-manager.js
├─ point-table.js
├─ map-renderer.js
└─ csv-exporter.js
```

現状の規模では、1つの `script.js` にまとまっている利点の方が大きく、学習や配布もしやすい構成です。

---

## 34. まとめ

本アプリの中心は、次の3点です。

1. `store` に複数ワールドメモと座標を保持する
2. 入力変更をLocalStorageへ自動保存する
3. MinecraftのXZ座標をCanvas座標へ変換して描画する

特に独自改修では、次の対応関係を意識すると理解しやすくなります。

```text
HTML入力欄
  ↕
JavaScriptのstate / store
  ↕
LocalStorage
  ↕
CanvasとCSV
```

新しい項目を追加する場合は、データ生成、正規化、HTML表示、入力反映、保存、CSV出力まで一連で確認してください。

マップ機能を変更する場合は、`view`、`worldToScreen()`、`screenToWorld()`、`drawMap()`、`fitAllPoints()` の関係を追うことが重要です。


## 補助線ごとの座標ラベル

`drawGrid()` では拡大率から補助線間隔を決定し、画面上で文字が詰まりすぎない間隔であれば、細い補助線にも `X 100`、`Z 100` のような座標ラベルを薄く描画します。スマートフォンで太い補助線が見えない場面でも、現在位置の目安を確認しやすくするためです。
