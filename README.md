# 結局誰が歌ってるの？ — Beatles Vocal Attribution

https://dim7.jp/beatles/

ビートルズの曲で、どのパートを誰が歌っているのかを確率で検証する公開プロジェクトです。根拠は次の4種類で、すべてを並べて公開します。

- 音源分離と機械学習の出力
- 文献とインタビュー
- セッション記録
- 耳による分析

MusicBlueprint のショート動画シリーズと連動しています。

Which Beatle sings which part? This is an open, data-driven attempt to answer that, with probabilities and cited evidence. The site and the contribution guide are bilingual, and contributions in English are welcome.

## 構成 / Layout

| パス | 中身 |
|---|---|
| `data/albums.json` | ディスコグラフィ: 15リリース・226トラック（UK オリジナル LP 12作、*Magical Mystery Tour*、*Past Masters* Vol. 1・2）と、どれにも入っていない68曲をまとめた「Other Recordings」（*Anthology* 1–3、BBC 音源、1995年以降のシングル。出典は `sources` に MusicBrainz ID で記録）。Side ごとの曲順、作曲者（`writers`）、通説のリード・ボーカル（`credited_lead`。根拠ではない）、外部 ID（Spotify / MusicBrainz）を持つ。画像は持たない |
| `data/index.json` | 解析を公開している曲の id 一覧 |
| `data/songs/<id>.json` | 1曲ぶんの推定と根拠。`<id>` は `albums.json` の `song_id`。最初の56曲は2026年12月4日の文献調査（論争パート、リードが確実な曲、3声ハーモニー）から作った |
| `data/voicemap.json` | 217曲の「声の地図」: 同時に鳴っている音の数と左右の位置（0.5秒刻みの計測値。音高・音声・歌詞は含まない） |
| `data/scores/<id>.json` | 声の譜面: どの音をいつ誰が歌っているか（0.05秒刻みの音高。音声・歌詞は含まない）。`checked` は耳で確かめた割合 |
| `data/findings/*.json` | 声を分けて聴いて分かったこと。確かでないものはそう書く |
| `data/questions.json` | 投票を受け付けている問い。一度公開した `id` は変えない |
| `data/playback.json` | 譜面と並べて再生する YouTube 動画 |
| `schema/*.schema.json` | データの形式 |
| `examples/song.example.json` | 書き方の見本 |
| `scripts/check.mjs` | 検査（ファイル全体・スキーマ・確率・歌詞の転載・クライアントコード） |
| `scripts/recompute-probabilities.mjs` | 根拠から確率を計算して `data/songs/` に書き込む（`npm run recompute`） |
| `scripts/build.mjs` | 静的サイトを `dist/` に書き出す（曲ごとの OGP 画像も） |
| `src/` | ビルド用のテンプレート |
| `assets/` | CSS・クライアント JS・フォント（Archivo、[OFL](assets/fonts/OFL.txt)）・ファビコン |
| `scripts/fonts/` | 共有画像用に書き出した Archivo（[OFL](assets/fonts/OFL.txt)） |
| `worker/` | 投票とメモを受ける Cloudflare Worker（[説明](worker/README.md)）。`data/questions.json` を変えたら `node worker/sync-questions.mjs` のあとに再デプロイする |
| `METHODOLOGY.md` | 確率の出し方 |
| `CONTRIBUTING.md` | 参加のしかた |

## 手元で動かす / Run locally

Node.js 20 以上が要ります。

```bash
npm ci
```

```bash
npm run check
```

```bash
npm run dev
```

`npm run dev` はビルドしてから http://localhost:8000/ で `dist/` を配信します（`/beatles/` 以下でも同じものが見えます）。

- `npm run build:offline` は外部と通信せずにビルドします。ジャケットは Cover Art Archive か代替ジャケットになります。
- `node scripts/build.mjs --with-example` は見本の曲を `dist/songs/example-song/` に出します（確率帯の見た目を確かめる用。公開はしません）。
- `node scripts/serve.mjs --port 8001 --block-external` は外部の画像と通信を止めて配信します。Spotify や Cover Art Archive が落ちたときの表示を確かめられます。

## 公開 / Deploy

`main` に push すると `.github/workflows/deploy.yml` が `npm run check` と `npm run build` を走らせ、`dist/` を GitHub Pages に出します。リポジトリの Settings → Pages → Source を **GitHub Actions** にしておく必要があります。

## ジャケット画像について / Cover art

このリポジトリにも公開サイトにも、ジャケット画像のファイルは置いていません。次の順に表示します。

1. ビルド時に Spotify oEmbed で引いた画像 URL（Spotify の CDN）
2. それが読めなければ、ブラウザで oEmbed を引き直し、だめなら Cover Art Archive（MusicBrainz の release group ID）
3. どちらも読めなければ、CSS で組んだ EMI テープ箱風の代替ジャケット

外部 ID は実在を確かめたものだけを入れ、確かめられないものは `null` にしています（いまは *Help!*、*Yellow Submarine*、*Past Masters* の Spotify ID が `null`）。

## 音源について / Audio

音源や分離したステムは、このリポジトリに置きません。`npm run check` が音声・動画・MIDI・無断の画像を、拡張子を偽装したものも含めて弾きます。公開するのは推定と根拠のテキスト、数値、コードだけです。

## ライセンス / License

- コード（`assets/`、`scripts/`、`src/`、`schema/`、`worker/`、`.github/`）: [MIT](LICENSE)
- 声の譜面（`data/scores/`）: どちらのライセンスにも含みません。
- それ以外のデータ（`data/`）と `METHODOLOGY.md`: [CC BY 4.0](data/LICENSE)。使うときは「Beatles Vocal Attribution, dim7.jp/beatles (CC BY 4.0)」とクレジットしてください。

PR を送った時点で、その変更をこのライセンスで公開することに同意したものとします。
