あなたはシニア・ソフトウェアアーキテクト兼プロダクトデザイナーです。
以下の確定前提のもとで、プロジェクト「dim7.jp/beatles（仮称：Beatles Vocal Attribution Atlas）」の技術設計書とMVP実装計画を作成し、このリポジトリの `docs/ARCHITECTURE.md` に書き出してください。

# 背景と目的
- オーナーはInstagramアカウント「MusicBlueprint」（フォロワー51k）で、名曲のハーモニーを可視化するショート動画を制作している。
- ローカルの非公開Pythonリポジトリ「Breaker」でBeatlesのハーモニー分離・ピッチ抽出を行っているが、「誰がどの声部を歌っているか未確定」というボトルネックがある。
- この未解決問題自体を企画化し、音源分離＋機械学習（話者推定・音響特徴）＋歴史的資料＋コミュニティ検証で「誰が歌っているか」を確率的にデータドリブン検証・公開するサイトを構築する。
- GitHubと連携し、ファン・音楽研究家・エンジニアが共同で検証・コントリビュートできるオープンな仕組みを作る。

# 確定済みのインフラ・リポジトリ構成
- **2リポジトリ完全分離**:
  - `Breaker`（ローカル・非公開）：原音WAV（`data/private/`）、音源分離、話者推定、軽量JSONエクスポートを担当。
  - `1984dim7/beatles`（公開リポジトリ、ローカル `~/Desktop/beatles`）：公開JSONデータ、検証ノート、静的Webサイト、GitHub協業の場を担当。
- **ホスティング確定**: **GitHub Pages**（カスタムドメイン `dim7.jp` は運用済み・Verified domains設定済み）。
  - 公開URLは `https://dim7.jp/beatles/`（サブパス配信のため、ビルド設定で `base: '/beatles/'` の扱いを徹底すること）。
  - DB・動的APIサーバーは持たない「Git-backed SSG（静的サイト生成）」構成。将来的に投票等の動的機能が必要になった場合は、URLを変えずに別オリジンAPI（例：`api.dim7.jp`）を後付けする前提とする。

# Breakerから継承するデータID・来歴思想
- `song_id`、`recording_family_id`（リマスター版等の識別）、`voice_id`（交差しても維持される旋律単位）、`layer_id`、`singer_id`（未確認はnull、候補は根拠とスコアの配列）。
- 原音WAVの `audio_sha256` と区間 `[start_sample, end_sample)` / 秒数を記録し、正規音源を手元に持つ検証者がローカル再現できるようにする。

# 必須の制約条件
1. **著作権・テイクダウン対策（最優先）**:
   - 原曲・分離WAV・MP3断片などの音声ファイルはリポジトリ・配信物に一切含めない。
   - 歌詞の全文掲載も行わず、セクション名＋タイムスタンプ（例：`Verse 1 / 0:42–0:48`）で参照する。
   - サイト上の試聴は「Web Audio APIによる合成ピッチガイド音（サイン波/オルガン等）」＋「公式配信サービス（Spotify / Apple Music / YouTube公式）へのタイムスタンプ参照」に限定する。
2. **UX・デザイン**:
   - IGからのスマホ流入を前提としたMobile-First設計。MusicBlueprintの動画と統一感のあるダーク＆ブループリント調UI。
   - 曲ごとに静的HTMLを生成し、IGストーリーズやXでシェアした際に曲専用のOGPカードが出るようにする。
3. **セキュリティ**:
   - 外部からのPR/Issueを受け入れる前提で、XSS（Markdown/JSONサニタイズ＋CSP）、CI悪用（`pull_request_target` 不使用）、音声バイナリ誤混入を機械的に防ぐ。

# 出力してほしい内容（docs/ARCHITECTURE.md に保存）
1. リポジトリディレクトリ構成 & GitHub Pagesデプロイ設計（`base: '/beatles/'`、曲ごとのOGP生成、GitHub Actions）
2. 公開データモデルのJSON Schema定義（Breakerからのエクスポート仕様、ピッチ軌跡軽量化、複数モデル世代 `model_version` の確率履歴、Acoustic/Historical/Communityの根拠構造）
3. フロントエンド設計 & 画面ワイヤーフレーム（Astro等推奨スタック、モバイルファースト、声部タイムライン＋確率バー＋Web Audio API合成ガイド音）
4. GitHubコミュニティ協業ワークフロー（Issue Forms YAML案、PR自動検証CI：Schema検証＋音声バイナリ混入遮断）
5. セキュリティチェックリスト & 脅威モデル
6. 最初の3曲（例：`Yes It Is` ほか）を `https://dim7.jp/beatles/` で公開するまでのMVP実装ロードマップ

抽象論を避け、そのまま初期構築・コード実装に入れる具体度で書いてください。
