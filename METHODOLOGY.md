# 確率の出し方（草案） / Methodology (draft)

この文書は叩き台です。異論は Issue へ。 / This is a working draft; please open an issue to disagree.

## 単位

推定は「曲 × セクション × パート」ごとに出します。同じ曲でも、ヴァースとブリッジで上声部の担当が入れ替わることがあるからです。

時刻は、`source_mix` に書いた音源での秒数です。2009年リマスターはステレオ盤とモノ盤で秒数もミックスも違うため、`2009-stereo-remaster` と `2009-mono-remaster` を分けて書きます（旧値の `2009-remaster` は読めますが、新しくは使いません）。

時刻の確かさは `time_basis` で示します。

| time_basis | 意味 | 画面 |
|---|---|---|
| `measured`（省略時） | 実際の音源で測った | 2:18–2:45 |
| `approximate` | 文献や曲の構成から出した目安。±5秒程度ずれうる | ≈ 2:18–2:45（approximate, not yet measured） |
| `unmeasured` | 時刻なし。`start` / `end` を書かない | Time not yet measured |

時刻のない区間がある曲は、曲全体の平均を区間の長さで重みづけせず、区間ごとに同じ重みで平均します。

## 根拠の種類

| kind | 例 | 扱い |
|---|---|---|
| `model` | 分離した声部の話者埋め込みと、各メンバーの参照（ソロ曲やリードが確定している曲）との距離 | モデルが出した確率をそのまま根拠1件として扱う。モデル名とバージョンを必ず書き、4人分の生スコアを `scores`、分離の指標を `model_meta` に残す |
| `documentary` | 書籍、インタビュー、ライナーノーツ | 一次資料（本人の発言、セッション記録）を二次資料より重く見る |
| `session-record` | テイク、オーバーダブの記録 | 誰が録った日かで候補を絞れる |
| `listening` | 声質、発音、ビブラート、音域 | 単独では弱い根拠として扱う |

## 出典の格と重み

根拠には `tier`（出典の格）を付けます。`weight` を書かなければ、格ごとの既定値を使います（`src/lib/combine.mjs` の `TIER_WEIGHT`）。

| tier | 既定の weight | 例 |
|---|---|---|
| `primary` | 0.8 | 本人や関係者の証言、セッション記録、マルチトラックやステムを実際に確かめた人の説明 |
| `reference` | 0.7 | 定評のある研究書（Lewisohn、MacDonald、Everett、Winn、Pollack など） |
| `secondary` | 0.5 | 参考サイト、出版された楽譜、記事 |
| `community` | 0.3 | フォーラム、ニュースグループ、ファンの採譜、耳での聞き取り |

一次資料でも食い違うことはあります（例: A Day in the Life の Emerick と Okell）。格は「どれだけ信じるか」の目安で、正しさの保証ではありません。

## 合成

`npm run recompute` が、根拠から確率を計算して `data/songs/*.json` に書き込みます。手で数字は書きません。`npm run check` は、書かれた確率が計算と合っているかを確かめます。

1. 事前分布は4人一様（各 0.25）です。
2. 根拠1件は「確率 weight で正しく、そうでなければ何も言っていない」と読みます。歌っているのがメンバー m のとき、その根拠が出てくる尤度は
   `weight × q(m) + (1 − weight) / 4`
   です。q は根拠が挙げたメンバーへの配分で、`supports` が1人ならその人に 1、k 人なら各 1/k、誰も挙げていなければ全員 1/4（確率は動かない）。`kind: "model"` の根拠は `scores` をそのまま q に使います。
3. 根拠ごとの尤度を掛け合わせて正規化し、小数3桁に丸めます（合計がちょうど 1 になるように）。

たとえば weight 0.7 の根拠が1件だけ Paul を挙げると Paul は約 78%、weight 0.7 と 0.5 の2件がそろうと約 95% になります。

### status

status は編集者が決めますが、`npm run check` が数字と合っているかを確かめます。

- `open`: 根拠なし。4人とも 0.25。
- `leaning`: 根拠があり、まだ固まっていない。
- `consensus`: 最も高い確率が 0.85 以上。複数人のユニゾン（`vocal_mode: "multi-singer-unison"`）では、根拠が挙げた人数ぶんの上位の和で見ます。
- `disputed`: 根拠同士がはっきり食い違う。対立する根拠が2件以上必要です。確率は計算どおりに出しますが、平均で丸めて対立を隠さず、食い違いがあることを見せます。

モデルの精度が検証できたら（例: リードが確定している曲での正解率）、`model` の重みをその精度から決めるようにします。

## 通説のリード（credited_lead）

`data/albums.json` の各曲には、作曲者（`writers`）と、一般に知られているリード・ボーカル（`credited_lead`）を載せています。これは根拠ではなく、確率は動かしません。曲目と曲ページで参考として見せるだけです。

ビートルズ以外の声（ファン、セッション合唱団など）は、4人の確率では表せません。そうした事実は曲のメモや `credited_lead.note` に書きます。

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
- 出典の格ごとの重みが妥当か（いまは目安の値）

---

## In English (summary)

**Unit.** Estimates are made per song × section × part, because the upper harmony can change hands between verse and bridge. Times are seconds in the mix named by `source_mix`; the 2009 stereo and mono remasters are distinct (`2009-stereo-remaster`, `2009-mono-remaster`).

**Kinds of evidence.** `model` (separation plus speaker embeddings; always name the model and version, keep the four raw scores in `scores` and separation metrics in `model_meta`), `documentary` (primary sources outweigh secondary ones), `session-record` (narrows candidates by who recorded on which date) and `listening` (weak on its own).

**Times.** `time_basis` says how far to trust them: `measured` (default), `approximate` (from literature or song structure, about ±5 s, shown as ≈) or `unmeasured` (no `start` / `end`).

**Source tiers.** Evidence carries a `tier` that sets its default weight: `primary` 0.8 (participants, session documentation, multitrack inspection), `reference` 0.7 (established books), `secondary` 0.5 (reference websites, sheet music, journalism), `community` 0.3 (forums, fan transcriptions, listening).

**Combining.** `npm run recompute` writes the probabilities; nobody types them by hand, and `npm run check` verifies them. Start from 0.25 each. Each piece of evidence is read as right with probability `weight` and uninformative otherwise, so its likelihood for member m is `weight × q(m) + (1 − weight) / 4`, where q splits the claim over the members it names (1/k each for k members, 1/4 each when it names nobody, the raw `scores` for model output). Multiply, normalise, round to three decimals. One weight-0.7 source naming Paul gives him about 78%; adding a 0.5 source gives about 95%.

**Status.** Chosen by the editor and checked against the numbers: `open` has no evidence; `consensus` needs a top probability of at least 0.85 (for multi-singer unison, the top k combined, k being the number of singers the evidence names); `disputed` needs at least two conflicting pieces of evidence and shows the conflict instead of averaging it away.

**Credited lead.** `writers` and `credited_lead` in `data/albums.json` are the commonly cited credits. They are context, not evidence, and do not move probabilities. Non-Beatle voices (fans, session choirs) cannot be expressed as the four-member probabilities and are described in notes instead.

**Unison, double-tracking, unresolved.** `double-tracked` is one singer over themselves. `multi-singer-unison` is two or more people on the same line; split the probability between them and write `supports: ["john", "paul"]`. `unresolved` marks components the separation could not split; keep the probabilities broad and set a high `uncertainty`.

**Breaker.** Separation output comes in without the audio: the source is identified by `provenance.audio_sha256`, regions by half-open sample ranges, voices by `voice_id` / `layer_id`. Re-exports keep human-added evidence, keyed by `section.id` and `part.id`.

## 論争の見せ方 / Disputed parts

`disputed` のパートには、問い（`question`）と対立する説（`accounts`）を書きます。説ごとに、支える根拠の id を並べます。どちらの説も認める根拠は両方に入れます。確率の計算は変わりません。4人の割合では「1人の二重録音か、2人か」を表せないので、画面では説を先に並べ、割合は折りたたみます。

A disputed part states its `question` and the competing `accounts`, each listing the evidence ids behind it. Accounts never move a probability.

## 声の地図 / Voice map

`data/voicemap.json` は、歌を機械で分離した音から測った「同時に鳴っている音の数」と「左右の位置」です（0.5 秒刻み）。誰が歌っているかの根拠には使いません。確率の計算にも入りません。

- 数は音高の数です。2人が同じ高さで歌う区間（ユニゾン、ダブルトラック）は 1 と数えます。
- 分離しきれなかった楽器が 1 音として混ざることがあります。
- 音高、音声、歌詞は載せていません。
- トップの色は通説のリード・ボーカル（`credited_lead`）で、計測値ではありません。

The voice map counts how many notes are sung at once, and where the voice sits between left and right, every half second on a machine-separated vocal. It is not evidence of who is singing and never moves a probability. Singers in unison count as one note, and leaked instruments can add one. Colour on the home page is the credited lead, not a measurement.
