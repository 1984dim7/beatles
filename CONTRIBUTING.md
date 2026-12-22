# 参加のしかた / Contributing

日本語のあとに English があります。 / English follows the Japanese.

## 1. 根拠だけ出す（いちばん簡単）

サイトの各パートにある「このパートの根拠を出す」ボタンを押すと、曲・セクション・時刻・音源・パートが入力済みの Issue が開きます。ボタンを使わない場合は [Issue の「根拠を出す」テンプレート](https://github.com/1984dim7/beatles/issues/new?template=evidence.yml) から出してください。次の4つがあれば、データに反映できます。

- **どこか**: 曲、セクション、何秒か、どの音源か（オリジナル・ステレオ、モノ、2009年リマスターのステレオかモノか、リミックスなど）。音源によってミックスも秒数も違うため、必ず選んでください。
- **どのパートか**: lead、upper-harmony、middle-harmony、lower-harmony、double-track、backing など
- **誰だと思うか**: 1人でも、ユニゾン（例: John と Paul）でも構いません。
- **根拠**: 書籍なら書名、版、ページ。耳の分析なら聴きどころ（声質、ビブラート、発音のクセなど）。モデルの出力なら、モデル名、設定、参照データ。

## 2. データを直接直す

1. `npm ci` を一度だけ実行します。
2. `data/songs/<id>.json` を作るか編集します。`<id>` は `data/albums.json` の `song_id` と同じにします。形式は `schema/song.schema.json`、見本は `examples/song.example.json` です。
3. 新しい曲なら、`data/index.json` の `songs` に id を足します。
4. `npm run check` が通ることを確かめて、Pull Request を送ります。見た目は `npm run dev` で確かめられます。

ルールは次のとおりです。`npm run check` がほとんどを機械的に確かめます。

- 1つのパートの `probabilities` は合計を 1 にします。
- 根拠がないうちは、4人とも 0.25 で `status: "open"` にします（open で 0.25 以外はエラー）。
- `status` を `open` 以外にするには、`evidence` が1件以上必要です。
- 根拠には `tier`（primary / reference / secondary / community）を付け、確率は手で書かずに `npm run recompute` で計算します（[METHODOLOGY.md](METHODOLOGY.md)）。
- セクションには `id`（例: `bridge-1`）、パートにも `id` を付けます。直リンク `#sec-bridge-1` と Issue の突合に使います。一度公開した `id` は変えないでください。
- ユニゾンや候補の絞り込みは `"supports": ["john", "paul"]`、1パートを2人で歌っている場合は `"vocal_mode": "multi-singer-unison"`、分離しきれていない成分は `"vocal_mode": "unresolved"` で表します。
- 確率を動かす PR には、どの根拠でどう動かしたかを説明に書いてください。
- 他の人が出した根拠は消さないでください。反対の根拠を足し、必要なら `disputed` にします。`disputed` には `question`（問い）と `accounts`（対立する説と、それぞれの根拠の id）も書きます。

## やらないこと

- 音源ファイル、分離ステム、ジャケットや書籍ページの画像をアップロードしないでください（Issue への添付も含みます）。CI が拡張子だけでなくファイルの中身も見て弾きます。
- 歌詞を書き写さないでください。場所は時刻とセクション名で示します。3行以上の文字列はエラーになります。
- 出典を確かめられない「誰かがそう言っていた」は、根拠になりません。

---

## In English

### 1. Just submit evidence (easiest)

Every part on the site has a **Submit evidence for this part** button that opens an issue with the song, section, time, mix and part filled in. You can also use the [evidence issue form](https://github.com/1984dim7/beatles/issues/new?template=evidence.yml) directly. We need:

- **Where**: song, section, time, and which mix (original stereo/mono, 2009 stereo or mono remaster, later remixes). Mixes differ in timing and balance, so the mix is required.
- **Which part**: lead, upper-harmony, middle-harmony, lower-harmony, double-track, backing…
- **Who**: one member, or several singing in unison.
- **Evidence**: book, edition and page; what to listen for (timbre, vibrato, pronunciation); or model name, settings and reference set.

### 2. Edit the data

1. Run `npm ci` once.
2. Create or edit `data/songs/<id>.json`, where `<id>` is the track's `song_id` in `data/albums.json`. See `schema/song.schema.json` and `examples/song.example.json`.
3. For a new song, add its id to `data/index.json`.
4. Make sure `npm run check` passes, then open a pull request. `npm run dev` shows the site locally.

Rules (mostly enforced by `npm run check`):

- Each part's `probabilities` sum to 1.
- With no evidence, all four are 0.25 and `status` is `"open"`.
- Any other `status` needs at least one `evidence` entry.
- Give each piece of evidence a `tier` (primary / reference / secondary / community) and let `npm run recompute` compute the probabilities; do not type them by hand (see [METHODOLOGY.md](METHODOLOGY.md)).
- Sections and parts carry stable `id`s (e.g. `bridge-1`). They are used for deep links and for merging evidence; never rename a published id.
- Use `"supports": ["john", "paul"]` for unison or a narrowed-down pair, `"vocal_mode": "multi-singer-unison"` when two people share one part, and `"vocal_mode": "unresolved"` for components the separation could not split.
- Explain in the PR which evidence moved which probability, and why.
- Never delete someone else's evidence. Add counter-evidence and mark the part `disputed` if needed. A `disputed` part also needs a `question` and `accounts` (each side, with the ids of its evidence).

### Please don't

- Upload audio, stems, or images of sleeves or book pages, here or in issues. CI checks file contents, not just extensions.
- Transcribe lyrics. Point to a time and section instead; strings of three or more lines are rejected.
- Cite unverifiable hearsay.

## ライセンス / License

送ったコードは MIT、データと根拠のテキストは CC BY 4.0 で公開されます（詳しくは README）。 / Code is MIT; data and evidence text are CC BY 4.0 (see README).
