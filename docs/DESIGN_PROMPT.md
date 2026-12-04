あなたはシニア・ソフトウェアアーキテクト兼アートディレクター（エディトリアル／音楽アーカイブ系Webデザインに精通）です。
すでに公開中のリポジトリ `1984dim7/beatles`（https://dim7.jp/beatles/）について、**現在の仮デザインを完全に破棄し、クラシックで品格のあるデザインとディスコグラフィ型の情報設計へ全面刷新する技術・デザイン設計書**を作成し、`docs/ARCHITECTURE.md` に書き出してください。

# プロジェクトの背景
- オーナーはInstagram「MusicBlueprint」（フォロワー51k）で名曲のハーモニー可視化ショート動画を制作している。
- ローカルの非公開Pythonリポジトリ「Breaker」でBeatlesのハーモニー分離・ML話者推定を行い、その検証結果と一次資料・コミュニティの知見を `dim7.jp/beatles` で公開・共同検証する。

# 既存リポジトリの確定資産（引き継ぐもの）
- 公開URL: `https://dim7.jp/beatles/`（GitHub Pages、`.nojekyll` 配置済み）
- ライセンス: コード `MIT`、データ（`data/`）と `METHODOLOGY.md` は `CC BY 4.0`
- 既存スキーマ: `schema/song.schema.json`
  - 構造: `id`, `title`, `album`, `year`, `notes`, `sections[]`（`name`, `start`, `end`, `source_mix`, `parts[]`）
  - 各パート: `role`, `probabilities`（`john`, `paul`, `george`, `ringo` 合計1）, `status`（`open` / `leaning` / `consensus` / `disputed`）, `evidence[]`（`kind`: `model` / `documentary` / `listening` / `session-record`, `summary`, `supports`, `weight`, `source`, `contributor`）
- 協業基盤: Issueテンプレート「根拠を出す」（`evidence` ラベル）、PR自動検証GitHub Actions、`CONTRIBUTING.md`、`METHODOLOGY.md`
- 著作権対策: 音声ファイル（`.wav/.mp3` 等）は一切置かない。歌詞全文も掲載せずタイムスタンプ参照のみ。

# 今回の刷新で実現したいコア要件（最重要）
1. **デザインの全面刷新（今の仮 `index.html` のデザインは完全無視でOK）**:
   - モダンなテック／SaaS風ではなく、**クラシックでタイムレスなデザイン**にする。
   - 方向性のイメージ: **1960年代アビーロードの録音セッションシート × ヴィンテージLPのライナーノーツ × 音楽学のアーカイブ図録**。
   - 美しいセリフ体の見出し、端正な細い罫線と余白、温かみのある紙面トーン（または格式あるクラシック配色）、確率やタイムスタンプは等幅フォント（tabular-nums）で精密に見せる。
   - IG（51k）からのスマホ流入が多いため、モバイル縦画面でも「美しい音楽書・レコードジャケット」をめくるような体験にする。

2. **Spotifyのディスコグラフィ風の時系列ナビゲーション（3階層UI）**:
   - **第1階層（ディスコグラフィ・トップ）**: BeatlesのUKオリジナルアルバム＋シングル集（Past Masters等）を**時系列順（1963〜1970）**に並べる。各アルバムにジャケット画像、リリース年、検証進捗（例：検証済み曲数 / 全曲数、`Disputed` 曲数）を表示。
   - **第2階層（アルバム展開 / トラックリスト）**: アルバムを押すと収録曲一覧（Side A / Side B あるいはトラック番号順）が開き、各曲の検証ステータス（`open / leaning / consensus / disputed`）や未解決パートの有無が一目でわかる。
   - **第3階層（楽曲詳細・検証ビュー）**: 曲を押すと、セクション×パートごとの4人の推定確率ビジュアライゼーションと、**複数の根拠ソース（`model` / `documentary` / `listening` / `session-record`）を出典・コントリビューター付きで比較閲覧できる詳細画面**を表示。
   - 各パートから、曲ID・セクション・時刻が事前入力されたGitHub Issue（「根拠を出す」）へワンクリックで飛べる導線を置く。

3. **アルバムジャケット画像のAPI取得設計**:
   - 画像ファイル自体をリポジトリに無断同梱せず、外部API等で安全に取得・表示する仕組みを設計する。
   - GitHub Pages（静的サイト・クライアント側にシークレット鍵を置けない）という制約を踏まえ、**MusicBrainz + Cover Art Archive API / iTunes Search API / Spotify oEmbed / ビルド時（GitHub Actions）メタデータ取得**などの最適解を比較し、レート制限・CORS・リンク切れ時のクラシックなタイポグラフィ代替カバー（フォールバック）まで設計する。

4. **セキュリティ & 運用性**:
   - 外部PRを受け入れる前提で、XSS（HTMLエスケープ / サニタイズ＋CSP）、CI悪用（`pull_request_target` 不使用）、音声バイナリ混入ブロックを維持・強化する。
   - 現行の「ビルド不要の静的HTML/JS/CSS」を活かすか、GitHub Actionsでの軽量ビルド（例：Astro等）へ移行すべきか、曲ごとのOGP対応やメンテナンス性の観点で明確な推奨案を出す。

# 出力してほしい内容（`docs/ARCHITECTURE.md` に保存）
1. **デザインシステム仕様（クラシック・エディトリアル）**:
   - カラーパレット（背景・紙面・インク・4人それぞれのクラシックで識別しやすいアクセント色、色覚配慮含む）、タイポグラフィ（Google Fonts等で使える日英クラシックフォント選定）、レイアウト・グリッド・余白ルール、主要3画面のテキストワイヤーフレーム。
2. **データモデル拡張設計**:
   - 既存の `schema/song.schema.json` との互換性を保ちつつ、時系列ディスコグラフィとトラックリストを管理するための `data/albums.json`（および `schema/album.schema.json`）の具体的なJSON Schema定義と、`song.schema.json` の推奨拡張項目（`track_number`, `side`, `audio_sha256`, `model_version`, 外部公式配信URL等）。
3. **ジャケット画像取得＆キャッシュ戦略**:
   - 静的サイト＋GitHub Pages環境でのAPI選定（Cover Art Archive / iTunes Search API 等）と具体的な取得フロー、エラー時フォールバック。
4. **フロントエンド設計 & URLルーティング**:
   - `https://dim7.jp/beatles/` 配下でのアルバム・曲への直リンク設計（IG動画から特定曲・特定セクションへ直リンクできるURL構造、例：`#yes-it-is` や静的パス生成＋OGP対応）。
5. **コミュニティ協業 & セキュリティ設計**:
   - 既存GitHub Actionsへの追加チェック項目（音声バイナリ遮断、アルバム・曲間の参照整合性チェック）とフロントエンドのXSS/CSP対策。
6. **実装ステップ（MVP → 拡張）**:
   - まず全ディスコグラフィの器＋最初の1〜3曲（例：`Yes It Is`）を新デザインで公開するまでの具体的タスク分解。

既存リポジトリのファイル（`schema/song.schema.json`、`examples/song.example.json`、`METHODOLOGY.md` 等）も実際に確認したうえで、そのまま実装に入れる具体度で出力してください。
