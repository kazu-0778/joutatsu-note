# 初心者向け「ポイント1つ＋工程分解」ページ 作業計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 期日も時間も使わず、「今回のポイント1つ」と「工程ごとの確認チェック」で1枚を描き進める初心者向けページを `beginner/` に作る。

**Architecture:** 今のアプリと同じ、ビルド不要の静的ファイル。画面とは独立した純粋な処理（プリセット、描きかけの判定、Claude相談文の作成と返答の読み取り、集計）を `beginner/logic.js` に分け、Node の標準テストで確かめる。画面・保存は `beginner/index.html`、動作は Playwright で確かめる。今のアプリへの変更は、復元の安全策と `sw.js` の除外だけ。

**Tech Stack:** HTML / CSS / 素の JavaScript、IndexedDB、JSZip 3.10.1（今のアプリと同じ CDN）、テストは `node --test` と Playwright（どちらもリポジトリの外のスクラッチ `/tmp/bn-tests/` に置く）

**Spec:** `docs/superpowers/specs/2026-12-04-beginner-focus-steps-design.md`

## Global Constraints

- 期日・開始日・完成予定日・作業可能時間・配分%・残り時間・遅れ日数・練習の所要時間は、入力も表示も保存もしない
- 1〜5点評価、レーダー、点数推移は作らない
- 画面の文言に「失敗」「遅れ」「未完了」「中断」を使わない。途中の絵は「ここまで」と表示する
- ポイントの分類は `ADVICE` のキーから `speed` を除いたもの
- IndexedDB の名前は `joutatsu-note-beginner`（ストアは今と同じ `works` と `images`）。localStorage のキーは先頭を `bn-` にする
- 記録には `mode:"focus"` を必ず付ける。今のアプリの `start` / `due` / `hours` / `phases` / `review` / `reflection` / `nextChallenge` は持たない
- 描きかけ（`status:"wip"` かつ `paused` でない）は同時に1枚。この制約は `logic.js` の `startWork` / `resumeWork` の2関数にだけ書く
- チェックの出どころ `source` は `preset` / `ai` / `user`
- 画像は今のアプリの `shrink` と同じ処理（長辺2400px、JPEG 0.9）
- 公開先 `https://kazu-0778.github.io/joutatsu-note/beginner/`。`beginner/` 専用の Service Worker と manifest を置く
- ページ内のバージョン表示 `BN_VERSION` と `beginner/sw.js` の `CACHE` は変更のたびに上げる。今のアプリを触ったら `APP_VERSION` と `sw.js` の `CACHE` も上げる
- テスト用ファイルはリポジトリ内に作らない（`/tmp/bn-tests/`）
- 文言は日本語、初心者向けにやさしく前向きに

## Review Focus

1. 描きかけがある状態で新しく始める／記録から再開する → 前の絵は消えず「ここまで」として残り、描きかけは常に1枚（Task 2・5）
2. 貼り付けた返答に「【上達ノート用チェック】」が無い、工程名が一致しない、空行や余計な前置きがある → 落ちずに、読めた分だけ反映し、読めなければ何も変えずに案内を出す（Task 3・7）
3. 今のアプリのZIPを初心者ページで、初心者ページのZIPを今のアプリで復元しようとする → どちらも読み込まずに案内を出し、データは混ざらない（Task 8）
4. 同じ公開元にある今のアプリのデータ → 初心者ページを使っても `joutatsu-note` データベースと `un-` で始まる localStorage は変わらない（Task 4）
5. 工程を全部消した／名前を空にした → 描き始められないよう「工程を1つ以上」と案内し、名前が空の工程は保存しない（Task 5）

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| Create `beginner/presets.js` | 分類の表示名と、分類ごとのポイント（2〜4個）と工程別の確認チェック。`window.BN_PRESETS` と `module.exports` の両方で公開 |
| Create `beginner/logic.js` | 画面に依存しない処理。`window.BN` と `module.exports` の両方で公開 |
| Create `beginner/index.html` | 画面・保存・バックアップ・Claude相談の取り込み口 |
| Create `beginner/sw.js`、`beginner/manifest.webmanifest` | PWA（スコープは `./`、アイコンは `../icons/`） |
| Modify `index.html` | `confirmImport` の安全策、`APP_VERSION` |
| Modify `sw.js` | `/beginner/` を扱わない除外、`CACHE` を `joutatsu-note-v13` に |
| Modify `docs/requirements.md`、`CLAUDE.md` | 初心者モードの章と現状メモ |

### データの形（Task 1 で定義、全タスク共通）

```js
// work
{ id, mode:"focus", status:"wip"|"done", paused?:true, title:"", tags:[], imageId?, ar?,
  focus:{ category:"face", text:"目と鼻の位置関係を測る", custom:false },
  steps:[{ id, name:"ラフ", done:false, doneAt?:"2026-12-04",
           checks:[{ id, text, checked:false, source:"preset"|"ai"|"user" }],
           tasks:[{ id, text, done:false }] }],
  focusReview?:{ result:"yes"|"some"|"hard", memo:"", at:"2026-12-04" },
  completedAt?, createdAt, updatedAt }
```

---

### Task 1: プリセットと作品の生成

**Files:**
- Create: `beginner/presets.js`, `beginner/logic.js`
- Test: `/tmp/bn-tests/logic.test.js`

**Interfaces:**
- Produces:
  - `BN_PRESETS = { categories: { [key]: { label, points: [{ text, checks: { [stepName]: string[] } }] } } }`（キーは `ADVICE` と同じ、`speed` なし）
  - `DEFAULT_STEPS = ["ラフ","線画","着色","仕上げ"]`
  - `newWork({ category, pointIndex?, text?, title? }, now: Date) -> work`：`text` があれば `custom:true` でプリセットチェックなし
  - `presetChecks(category, pointIndex, stepName) -> check[]`（`source:"preset"`）
  - `uid() -> string`, `ymd(date) -> "YYYY-MM-DD"`

- [ ] **Step 1: テストを書く**（`node:test` と `assert`。`require("/home/user/joutatsu-note/beginner/logic.js")`）
  - `newWork({category:"face",pointIndex:0},d)` → `mode==="focus"`、`status==="wip"`、`steps.map(s=>s.name)` が `DEFAULT_STEPS`、少なくとも1工程に `source:"preset"` のチェックがある
  - `newWork({category:"face",text:"自分の言葉"},d)` → `focus.custom===true`、全工程の `checks` が空
  - `Object.keys(BN_PRESETS.categories)` に `"speed"` が無く、各分類の `points.length` が 2〜4
  - 生成した work に `due`/`start`/`hours`/`phases`/`review` のキーが無い
- [ ] **Step 2: `node --test /tmp/bn-tests/` で失敗を確認**（モジュールが無いエラー）
- [ ] **Step 3: 実装**。プリセットの中身は今の `index.html` の `ADVICE` の練習と `GACHA.points` を土台に、時間に触れない文で書く。チェックは関係する工程だけに1〜2個
- [ ] **Step 4: テストが通ることを確認**
- [ ] **Step 5: コミット** `git add beginner/presets.js beginner/logic.js && git commit -m "初心者モード：プリセットと作品の生成"`

### Task 2: 描きかけは1枚・再開・前回のポイント

**Files:** Modify `beginner/logic.js` / Test `/tmp/bn-tests/logic.test.js`

**Interfaces:**
- Consumes: Task 1 の work 形
- Produces:
  - `currentWip(works) -> work|null`（`status==="wip"` かつ `!paused`、`updatedAt` が新しいもの）
  - `startWork(works, work, now) -> { save: work[] }`：描きかけがあれば `paused:true` にしたものと新しい work を返す
  - `resumeWork(works, id, now) -> { save: work[] }`：対象の `paused` を外し、ほかの描きかけを `paused:true` に
  - `previousFocus(works) -> focus|null`：最後にふり返りを終えた絵、なければ最後に `paused` にした絵
  - `stats(works) -> { drawn, stepsDone, yes, some, byFocus: [{ text, count }] }`（`hard` の数は返さない）

- [ ] **Step 1: テストを書く**
  - 描きかけ A がある状態で `startWork` → `save` に A（`paused:true`）と B、`currentWip([...])` が B
  - `resumeWork` で A を再開 → A の `paused` が無く B が `paused:true`、`currentWip` は A
  - `previousFocus`：done が1件あればその focus、done が無く paused のみならその focus、何も無ければ null
  - `stats`：`stepsDone` は描きかけも含めた完了工程数、戻り値に `hard` キーが無い
- [ ] **Step 2: 失敗を確認** / **Step 3: 実装** / **Step 4: 通過を確認**
- [ ] **Step 5: コミット** `"初心者モード：描きかけ1枚の制御と集計"`

### Task 3: Claude相談文の作成と返答の読み取り

**Files:** Modify `beginner/logic.js` / Test `/tmp/bn-tests/logic.test.js`

**Interfaces:**
- Produces:
  - `buildChecksPrompt(work) -> string`：ポイント・分類の表示名・工程名一覧を含み、「工程ごとに1〜2個」「初心者向けのやさしい言葉」「時間や速さに触れない」「次の形式のコードブロック1つで」と依頼。形式は先頭行 `【上達ノート用チェック】`、以降 `工程名：チェック文`
  - `parseChecksReply(text, stepNames) -> { items: [{ step, text }], unmatched: string[] } | null`：見出しが無ければ `null`。全角・半角コロン両対応。工程名が一致しない行は `unmatched`
  - `applyAiChecks(work, parsed) -> work`：各工程の `source:"ai"` と `"preset"` を置き換え、`"user"` は残す。`unmatched` は最初の工程に `その他：…` として `source:"ai"` で入れる

- [ ] **Step 1: テストを書く**
  - `buildChecksPrompt` の結果に `【上達ノート用チェック】`、ポイント文、全工程名が含まれ、`分` `時間` `締切` を含まない
  - 前置き文＋```で囲んだブロック＋後書き → `items` が工程ごとに読める
  - `ラフ:半角コロン` も読める。空行は無視
  - 見出し無しの文章 → `null`
  - `作画：…`（存在しない工程）→ `unmatched` に入り、`applyAiChecks` 後に最初の工程へ `その他：…`
  - `user` のチェックは `applyAiChecks` 後も残り、`preset` は消える
- [ ] **Step 2〜4: 失敗確認・実装・通過確認**
- [ ] **Step 5: コミット** `"初心者モード：Claude相談文と返答の取り込み処理"`

### Task 4: ページの土台・保存・PWA

**Files:**
- Create: `beginner/index.html`, `beginner/sw.js`, `beginner/manifest.webmanifest`
- Modify: `sw.js`（`/beginner/` 配下の要求は `return` で素通し、`CACHE="joutatsu-note-v13"`）、`index.html`（`APP_VERSION` を上げる）
- Test: `/tmp/bn-tests/page.spec.js`（Playwright、`python3 -m http.server` でリポジトリ親を配信し `/joutatsu-note/beginner/` を開く）

**Interfaces:**
- Consumes: `BN`, `BN_PRESETS`
- Produces（ページ内のグローバル）: `bnStore = { load(): Promise<work[]>, save(work): Promise, remove(id): Promise, putImage(blob): Promise<imageId>, imageURL(id): string }`、`BN_VERSION`、`render()`、`toast(msg)`、`openDlg(html, wire)` / `closeDlg()`（今のアプリと同じ名前・同じ使い方）、テーマ切替（`bn-theme`）

- [ ] **Step 1: テストを書く**
  - ページを開く → IndexedDB `joutatsu-note-beginner` が作られる。あらかじめ作った `joutatsu-note` データベースの `works` 件数と `un-` で始まる localStorage が変わらない
  - 画面にバージョン `BN_VERSION` が表示される
  - オフラインにして `/joutatsu-note/beginner/` を再読み込み → 初心者ページが表示される（今のアプリの画面ではない）
- [ ] **Step 2: 失敗を確認**
- [ ] **Step 3: 実装**。見た目・色・ダイアログの作りは今の `index.html` の CSS 変数と部品をそのまま写す。`beginner/sw.js` は今の `sw.js` と同じ方針で、`SHELL` は `./`, `index.html`, `logic.js`, `presets.js`, `manifest.webmanifest`, JSZip
- [ ] **Step 4: 通過を確認**
- [ ] **Step 5: コミット** `"初心者モード：ページの土台と保存、PWA"`

### Task 5: ポイントを選ぶ → 工程 → 描く

**Files:** Modify `beginner/index.html` / Test `/tmp/bn-tests/page.spec.js`

**Interfaces:**
- Consumes: `newWork`, `startWork`, `resumeWork`, `currentWip`, `previousFocus`, `bnStore`
- Produces: 画面「ホーム（今の1枚）」「ポイントを選ぶ」「工程の確認」

- [ ] **Step 1: テストを書く**
  - ホーム（描きかけなし）→「描きはじめる」→ 分類「顔・表情」→ ポイント1つ → 工程画面にラフ〜仕上げとプリセットのチェックが出る →「この工程で描く」でホームに今の1枚
  - ホーム上部に今回のポイント文が常に見える
  - 「ラフを完了」→ チェックマークとほめ言葉（`.bn-cheer` 要素）が出る、「元に戻す」で戻る。チェックを付けなくても完了できる
  - 工程の追加・名前変更・削除・並べ替え、チェックの追加（`source:"user"`）、小さな作業の追加ができ、再読み込み後も残る
  - 工程を全部消す → 「工程を1つ以上」と出て描き始められない。名前が空の工程は保存されない
  - 描きかけがある状態で「新しく描く」→「今の絵はここまでにして、新しく描く？」→ はい → 前の絵は記録に「ここまで」で残る
  - 「前回のポイントでもう一度」が `previousFocus` の文で始まる
  - ページ全文に `失敗` `遅れ` `未完了` `中断` `締切` `時間` が含まれない
- [ ] **Step 2〜4: 失敗確認・実装・通過確認**。ほめ言葉は5個以上からランダム
- [ ] **Step 5: コミット** `"初心者モード：ポイント選び・工程・工程完了"`

### Task 6: ふり返り・記録・見返し

**Files:** Modify `beginner/index.html` / Test `/tmp/bn-tests/page.spec.js`

**Interfaces:**
- Consumes: `stats`, `resumeWork`, `bnStore.putImage`
- Produces: 画面「ふり返り」「記録」「作品の詳細」

- [ ] **Step 1: テストを書く**
  - 最後の工程を完了 → ふり返りが開く。問いは「今回のポイント、意識できた？」、選択肢は「意識できた」「少しできた」「今回はむずかしかった」
  - 「今回はむずかしかった」→「気づけたことが次につながります」が出る。保存後 `status==="done"`、`focusReview.result==="hard"`
  - 画像なしでも保存できる。画像ありなら長辺2400px以下で保存される
  - 「次もこのポイントで」→ 同じ focus でポイント選びを飛ばして工程画面へ。「別のポイントにする」→ ポイント選びへ
  - 工程の途中でもホームの「ここでふり返る」からふり返りを開ける
  - 記録画面：描いた枚数・完了した工程の数・意識できた・少しできた・ポイントごとの回数が出る。「むずかしかった」の件数は表示されない
  - 「ここまで」の絵から「続きを描く」→ ホームの今の1枚になる
- [ ] **Step 2〜4: 失敗確認・実装・通過確認**
- [ ] **Step 5: コミット** `"初心者モード：ふり返りと記録"`

### Task 7: Claudeでチェックを考える（半自動）

**Files:** Modify `beginner/index.html` / Test `/tmp/bn-tests/page.spec.js`

**Interfaces:**
- Consumes: `buildChecksPrompt`, `parseChecksReply`, `applyAiChecks`
- Produces: 設定「Claudeを使っている」（`bn-claude`、初期値オフ）、工程画面の「Claudeでチェックを考える」（`https://claude.ai/new?q=` ＋相談文）、「相談文をコピー」、「コピーした内容を貼り付け」

- [ ] **Step 1: テストを書く**（`context.grantPermissions(["clipboard-read","clipboard-write"])`）
  - 設定オフでは「Claudeでチェックを考える」が出ない。オンで出て、リンク先が `https://claude.ai/new?q=` で始まり相談文を含む
  - クリップボードに見本の返答を入れて「コピーした内容を貼り付け」→ 工程のチェックが置き換わり、自分で足したチェックは残る
  - 見出しの無い文章 → チェックは変わらず「Claudeの返答をそのままコピーしてください」と案内
  - クリップボードが読めない場合 → 欄に貼り付けて「取り込む」で同じ結果
- [ ] **Step 2〜4: 失敗確認・実装・通過確認**。取り込み口は `importChecks(text)` 1関数にまとめる（将来の自動化で差し替える場所）
- [ ] **Step 5: コミット** `"初心者モード：Claudeでチェックを考える（半自動）"`

### Task 8: バックアップと取り違え防止

**Files:** Modify `beginner/index.html`, `index.html`（`confirmImport`）/ Test `/tmp/bn-tests/page.spec.js`, `/tmp/bn-tests/main-guard.spec.js`

**Interfaces:**
- Produces: 初心者ページの ZIP は `上達ノート/` 配下に `作品/` `記録/` `manifest.json`（`{ app:"joutatsu-note-beginner", format:1, exportedAt, count }`）。ファイル名 `上達ノート_初心者モード_バックアップ_YYYYMMDD.zip`

- [ ] **Step 1: テストを書く**
  - 初心者ページで書き出し → 復元（データを消してから）→ 作品・画像・工程・ふり返りが戻る
  - 今のアプリの形の ZIP（`manifest.app==="joutatsu-note"`、または manifest 無し）を初心者ページで復元 → 読み込まず「上達ノート（通常版）のバックアップです」と案内
  - 初心者ページの ZIP を今のアプリで復元 → `mode==="focus"` の記録は保存されず「初心者モードの記録は読み込みませんでした」と出る。今のアプリの作品数は変わらない
  - 今のアプリの通常の ZIP は今まで通り復元できる
- [ ] **Step 2〜4: 失敗確認・実装・通過確認**。今のアプリ側は `recs` から `data.mode==="focus"` を除き、全部除かれたら復元画面を開かない
- [ ] **Step 5: `APP_VERSION` と `sw.js` の `CACHE` が Task 4 から変わっていなければ上げる。コミット** `"初心者モード：バックアップと、通常版との取り違え防止"`

### Task 9: 仕様書と作業メモ

**Files:** Modify `docs/requirements.md`, `CLAUDE.md`

- [ ] **Step 1:** `requirements.md` に「10. 初心者モード（ポイント1つ＋工程分解）」の章を足す（目的、画面、データ、公開URL、通常版との関係、今のアプリ側の変更）。冒頭の日付とバージョンを更新
- [ ] **Step 2:** `CLAUDE.md` の現状に `beginner/` の構成と `BN_VERSION` / `beginner/sw.js` の `CACHE` を上げるルールを足す
- [ ] **Step 3:** `node --test /tmp/bn-tests/` と Playwright 一式を通しで1回実行し、すべて通ることを確認
- [ ] **Step 4: コミット** `"初心者モード：要件定義書と作業メモを更新"`
