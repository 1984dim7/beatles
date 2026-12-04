# 結局誰が歌ってるの？ — Beatles Vocal Attribution

https://dim7.jp/beatles/

ビートルズの曲で、どのパートを誰が歌っているのかを確率で検証する公開プロジェクトです。根拠は次の4種類で、すべてを並べて公開します。

- 音源分離と機械学習の出力
- 文献とインタビュー
- セッション記録
- 耳による分析

MusicBlueprint のショート動画シリーズと連動しています。

Which Beatle sings which part? This is an open, data-driven attempt to answer that, with probabilities and cited evidence. Contributions in English are welcome.

## 構成

| パス | 中身 |
|---|---|
| `index.html`, `assets/` | サイト（ビルド不要の静的ページ。GitHub Pages で配信） |
| `data/index.json` | 掲載する曲の id 一覧 |
| `data/songs/<id>.json` | 1曲ぶんの推定と根拠 |
| `schema/song.schema.json` | データの形式 |
| `examples/song.example.json` | 書き方の見本 |
| `scripts/check.mjs` | 整合性チェック（確率の合計など） |
| `METHODOLOGY.md` | 確率の出し方 |
| `CONTRIBUTING.md` | 参加のしかた |

## 手元で見る

```bash
python3 -m http.server 8000
```

ブラウザで http://localhost:8000 を開きます。

```bash
node scripts/check.mjs
```

## 音源について

音源や分離したステムは、このリポジトリに置きません（`.gitignore` で除外しています）。公開するのは推定と根拠のテキスト、数値、コードだけです。

## ライセンス / License

- コード（`index.html`、`assets/`、`scripts/`、`schema/`、`.github/`）: [MIT](LICENSE)
- データ（`data/`）と `METHODOLOGY.md`: [CC BY 4.0](data/LICENSE)。使うときは「Beatles Vocal Attribution, dim7.jp/beatles (CC BY 4.0)」とクレジットしてください。

PR を送った時点で、その変更をこのライセンスで公開することに同意したものとします。
