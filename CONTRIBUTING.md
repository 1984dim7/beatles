# 参加のしかた / Contributing

## 1. 根拠だけ出す（いちばん簡単）

[Issue の「根拠を出す」テンプレート](https://github.com/1984dim7/beatles/issues/new?template=evidence.yml) から出してください。次の4つを書いてもらえると、データに反映できます。

- **どこか**: 曲、セクション、何秒か、どの音源か（オリジナル・ステレオ、モノ、リミックスなど）。音源によってミックスが違うため、どれかを必ず書いてください。
- **どのパートか**: lead、upper-harmony、lower-harmony、double-track、backing など
- **誰だと思うか**
- **根拠**: 書籍なら書名、版、ページ。耳の分析なら聴きどころ（どこの声質、ビブラート、発音のクセなど）。モデルの出力なら、モデル名、設定、参照データ。

## 2. データを直接直す

1. `data/songs/<id>.json` を作るか編集します。形式は `schema/song.schema.json`、見本は `examples/song.example.json` です。
2. 新しい曲なら、`data/index.json` の `songs` に id を足します。
3. `node scripts/check.mjs` が通ることを確かめて、Pull Request を送ります。

ルールは次のとおりです。

- 1つのパートの `probabilities` は合計が 1 になるようにします。
- 根拠がないうちは、4人とも 0.25 で `status: "open"` にします。
- `status` を `open` 以外にするには、`evidence` が1件以上必要です。
- 確率を動かす PR には、どの根拠でどう動かしたかを説明に書いてください。
- 他の人が出した根拠は消さないでください。反対の根拠を足し、必要なら `disputed` にします。

## やらないこと

- 音源ファイルや分離ステムをアップロードしないでください（Issue への添付も含みます）。代わりに時刻で場所を示してください。
- 出典を確かめられない「誰かがそう言っていた」は、根拠になりません。
