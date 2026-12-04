# 確率の出し方（草案） / Methodology (draft)

この文書は叩き台です。異論は Issue へ。 / This is a working draft; please open an issue to disagree.

## 単位

推定は「曲 × セクション × パート」ごとに出します。同じ曲でも、ヴァースとブリッジで上声部の担当が入れ替わることがあるからです。

時刻は、`source_mix` に書いた音源での秒数です。2009年リマスターはステレオ盤とモノ盤で秒数もミックスも違うため、`2009-stereo-remaster` と `2009-mono-remaster` を分けて書きます（旧値の `2009-remaster` は読めますが、新しくは使いません）。

## 根拠の種類

| kind | 例 | 扱い |
|---|---|---|
| `model` | 分離した声部の話者埋め込みと、各メンバーの参照（ソロ曲やリードが確定している曲）との距離 | モデルが出した確率をそのまま根拠1件として扱う。モデル名とバージョンを必ず書き、4人分の生スコアを `scores`、分離の指標を `model_meta` に残す |
| `documentary` | 書籍、インタビュー、ライナーノーツ | 一次資料（本人の発言、セッション記録）を二次資料より重く見る |
| `session-record` | テイク、オーバーダブの記録 | 誰が録った日かで候補を絞れる |
| `listening` | 声質、発音、ビブラート、音域 | 単独では弱い根拠として扱う |

## 合成（暫定）

1. 事前分布は4人一様（各 0.25）から始めます。音域などで明らかにありえないメンバーがいる場合は、根拠を書いたうえで下げます。
2. 各根拠を「supports のメンバーの尤度を、weight の強さで上げる」として掛け合わせ、正規化します。`supports` が複数人（例: `["john", "paul"]`）の根拠は、その全員の尤度を同じだけ上げます。
3. 根拠同士が強く対立する場合は、確率を平均で丸めずに `status: "disputed"` にして、対立していることを見せます。

モデルの精度が検証できたら（例: リードが確定している曲での正解率）、`model` の重みをその精度から決めるようにします。

## ユニゾン・ダブルトラック・未分離

- 1人が自分の声を重ねたもの: `vocal_mode: "double-tracked"`。確率はその1人に寄せます。
- 2人以上が同じ旋律を歌っているもの: `vocal_mode: "multi-singer-unison"`。確率は歌っている人で分け、根拠は `supports: ["john", "paul"]` のように書きます。
- 分離で声部を切り分けられなかった成分: `vocal_mode: "unresolved"`。確率は無理に寄せず、`uncertainty` を高くします。

## Breaker との連携

音源分離側（Breaker）の出力は、原音を公開しない形でだけ取り込みます。

- 原音は `provenance.audio_sha256`（SHA-256）とサンプルレートで照合し、ファイルそのものは置きません。
- 区間は `start_sample` / `end_sample` の半開区間 `[start, end)` で保持します。
- 声部は `voice_id`（声部交差をまたいで旋律を追う ID）と `layer_id`（重ね録りの ID）で突合します。
- 再エクスポートしても、人が足した根拠（`documentary` / `listening` / `session-record`）は `section.id` と `part.id` をキーに残します。

## 未決

- 話者埋め込みのモデルの選定と、参照セットの作り方（どの曲を「確定」とみなすか）
- 文献同士が矛盾したときの重みづけ
- `scripts/recompute-probabilities.mjs`（根拠から確率を再計算する監査用 CLI）の実装

---

## In English (summary)

**Unit.** Estimates are made per song × section × part, because the upper harmony can change hands between verse and bridge. Times are seconds in the mix named by `source_mix`; the 2009 stereo and mono remasters are distinct (`2009-stereo-remaster`, `2009-mono-remaster`).

**Kinds of evidence.** `model` (separation plus speaker embeddings; always name the model and version, keep the four raw scores in `scores` and separation metrics in `model_meta`), `documentary` (primary sources outweigh secondary ones), `session-record` (narrows candidates by who recorded on which date) and `listening` (weak on its own).

**Combining (provisional).** Start from a uniform prior of 0.25 each. Each piece of evidence raises the likelihood of its `supports` member(s) in proportion to `weight`; multiply and normalise. Evidence that supports several members raises each equally. When evidence strongly conflicts, do not average it away: mark the part `disputed`.

**Unison, double-tracking, unresolved.** `double-tracked` is one singer over themselves. `multi-singer-unison` is two or more people on the same line; split the probability between them and write `supports: ["john", "paul"]`. `unresolved` marks components the separation could not split; keep the probabilities broad and set a high `uncertainty`.

**Breaker.** Separation output comes in without the audio: the source is identified by `provenance.audio_sha256`, regions by half-open sample ranges, voices by `voice_id` / `layer_id`. Re-exports keep human-added evidence, keyed by `section.id` and `part.id`.
