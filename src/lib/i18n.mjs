// 日英の UI 文言。両方を出力し、CSS が <html data-lang> に応じて片方を隠す。
import { html } from "./html.mjs";

export const DICT = {
  siteTitle: ["結局誰が歌ってるの？", "Who’s Actually Singing?"],
  siteDek: [
    "ビートルズの曲で、どのパートを誰が歌っているのか。音源分離と機械学習、文献、セッション記録、耳の分析を根拠として並べ、確率として公開する。",
    "Which Beatle sings which part? Model output, documents, session records and close listening, laid side by side and published as probabilities.",
  ],
  legendLabel: ["凡例", "Legend"],
  stripLabel: ["凡例と年代", "Legend and years"],
  skipToContent: ["本文へ", "Skip to content"],
  releases: ["リリース", "Releases"],
  tracks: ["トラック", "Tracks"],
  charted: ["解析済み", "Charted"],
  disputed: ["対立中のパート", "Disputed parts"],
  discography: ["ディスコグラフィ", "Discography"],
  filterAll: ["すべて", "All"],
  filterCharted: ["解析済み", "Charted"],
  filterDisputed: ["対立", "Disputed"],
  filterLabel: ["表示", "Show"],
  side: ["Side", "Side"],
  disc: ["Disc", "Disc"],
  cd: ["CD", "CD"],
  uncharted: ["未解析", "Uncharted"],
  instrumental: ["インスト（ボーカルなし）", "Instrumental — no vocals"],
  submitEvidence: ["根拠を出す", "Submit evidence"],
  submitEvidencePart: ["このパートの根拠を出す", "Submit evidence for this part"],
  listenSpotify: ["Spotify で聴く", "Listen on Spotify"],
  permalink: ["この盤へのリンク", "Permalink"],
  close: ["閉じる", "Close"],
  openTracks: ["曲目を開く", "Open track list"],
  backToDiscography: ["ディスコグラフィへ", "Back to discography"],
  recordingSheet: ["録音シート", "Recording Sheet"],
  album: ["アルバム", "Album"],
  position: ["収録位置", "Position"],
  firstIssued: ["初出", "First issued"],
  alsoOn: ["ほかの収録", "Also on"],
  recordingDates: ["録音日", "Recording dates"],
  studio: ["スタジオ", "Studio"],
  referenceMix: ["基準ミックス", "Reference mix"],
  audioHash: ["音源 SHA-256", "Audio SHA-256"],
  analysis: ["解析", "Analysis"],
  listen: ["試聴", "Listen"],
  reel: ["解説動画", "Explainer reel"],
  structure: ["曲の構造", "Structure"],
  notRecorded: ["未記入", "Not yet recorded"],
  unchartedTitle: ["まだ誰も根拠を出していない曲です", "No one has charted this song yet"],
  unchartedBody: [
    "推定は「セクション × パート」ごとに、4人一様（各 25%）から始めます。文献、セッション記録、耳の分析、モデル出力のどれでも、1件あれば動き出します。",
    "Every estimate starts from a uniform prior (25% each) per section and part. One piece of evidence — a document, session record, careful listening or model output — is enough to get it moving.",
  ],
  unverifiedPrior: ["未検証の事前分布（各 25%）", "Unverified prior (25% × 4)"],
  evidence: ["根拠", "Evidence"],
  noEvidence: ["根拠はまだありません", "No evidence yet"],
  copyLink: ["リンクをコピー", "Copy link"],
  copied: ["コピーしました", "Copied"],
  supports: ["支持", "Supports"],
  weight: ["重み", "Weight"],
  source: ["出典", "Source"],
  contributor: ["提供", "Contributor"],
  rawScores: ["モデルの生スコア", "Raw model scores"],
  averageNote: ["全パートの平均（区間の長さで加重）", "Mean over all parts, weighted by section length"],
  license: [
    "コードは MIT、データと根拠のテキストは CC BY 4.0。ジャケット画像はこのサイトに置いておらず、Spotify と Cover Art Archive から表示しています。",
    "Code under MIT; data and evidence text under CC BY 4.0. No cover art is hosted here — sleeves are shown from Spotify and the Cover Art Archive.",
  ],
  openData: ["データ（JSON）", "Open data (JSON)"],
  methodology: ["確率の出し方", "Methodology"],
  contributing: ["参加のしかた", "Contributing"],
  source_code: ["ソースコード", "Source code"],
  status_open: ["未検証", "Unverified"],
  status_leaning: ["傾き", "Leaning"],
  status_consensus: ["合意", "Consensus"],
  status_disputed: ["対立", "Disputed"],
  mode_single: ["1人", "Single voice"],
  "mode_double-tracked": ["ダブルトラック", "Double-tracked"],
  "mode_multi-singer-unison": ["複数人のユニゾン", "Multi-singer unison"],
  mode_unresolved: ["未分離", "Unresolved"],
  kind_model: ["MODEL", "MODEL"],
  kind_documentary: ["DOC", "DOC"],
  "kind_session-record": ["SESSION", "SESSION"],
  kind_listening: ["EAR", "EAR"],
  exampleBanner: [
    "これは書き方の見本です（実在の曲ではありません）。--with-example を付けたローカルビルドでだけ出力されます。",
    "Format example, not a real song. Built only with --with-example for local review.",
  ],
};

export function t(key) {
  const entry = DICT[key];
  if (!entry) throw new Error(`i18n: unknown key ${key}`);
  const [ja, en] = entry;
  if (ja === en) return html`${ja}`;
  return html`<span class="l-ja" lang="ja">${ja}</span><span class="l-en" lang="en">${en}</span>`;
}

// 属性値など、片方しか入れられない場所用
export const ja = (key) => DICT[key][0];
export const en = (key) => DICT[key][1];
export const both = (key) => (DICT[key][0] === DICT[key][1] ? DICT[key][0] : `${DICT[key][0]} / ${DICT[key][1]}`);
