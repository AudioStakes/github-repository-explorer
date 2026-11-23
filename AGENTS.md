# エージェント向け作業ガイド

## 作業別の参照先

以下の節番号と見出し名は[README](README.md)を指す。変更に関係する箇所だけを読み、その内容に従う。環境とコマンドは[package.json](package.json)の定義に従う。採用した仕様・設計判断はREADMEに、保守手順は本書に反映する。

| 作業 | 参照先・条件 |
| --- | --- |
| 起動・環境準備 | §2 |
| 責務・配置の変更 | 「責務と配置」「構成を見直す目安」。UIの操作に関する文脈を取得関数へ渡さない。 |
| 検索・URL・入力・履歴 | §4.2。qは前後のtrimだけを行い、多値queryは先頭の値を使う。詳細対象と復旧文脈はそれぞれ独立に検査し、復旧先は既知の内部pathから作る。IMEの入力を確定するEnterでは送信せず、sortには確定した条件を使う。待機中は以前の行とhrefを一組で保ち、古い応答で新しい操作を上書きしない。 |
| GitHub取得・DTO・エラー・環境変数・診断 | §4.3。環境変数を変更する際は「環境変数」も読む。データの取得と、token・環境変数の検査はServerで行う。秘密・生body・生error・stackはClientやログへ出さず、raw q・完全URLも診断に記録しない。正常な0・null・未取得・欠損・失敗を区別する。 |
| UI・外観 | §4.4、[ESLint設定](eslint.config.mjs)。spread・propsを介した外観の責務もレビューする。 |
| キャッシュ | §4.5。snapshotは不変に保ち、検索seedでfreshな完全DTOの値・期限を上書きしない。 |
| レンダリング・遷移 | §4.1・§4.6。 |

## 検証と完了

- 文書のみの変更：差分・リンク・手順を確認し、基準となる資料と内容が合っているか確かめる。
- アプリ・テスト・検査設定・依存の変更：変更を共有する前に`pnpm run quality`と安全検査を実行する。devを起動したままbuildする場合は、ソース・テスト・設定が一致する隔離コピーを使う。
- テストの変更：「テストの分担」から追加の欠陥を検出できる最小の層を選び、期待値は実装と独立に要件から書く。静的規則は既存の検査に任せる。MSWの応答・保留中の要求はケースごとに初期化・回収し、未定義の外部通信を拒否する。非同期の動作は固定sleepやretryの増量ではなく通信の保留・解放で再現し、テスト専用の注入は公開buildから隔離する。
- 規則の変更：「設計上のルールを機械的に検査する」を参照し、既存の設定・CLIを使う。runner・設定値の複製・検査器の自己検証基盤は増やさない。対象・例外・限界と実効設定は独立したレビューで確認し、正例・負例の確認には一時的な例を使う。設定の読み込みに失敗したことを、規則による検出として数えない。意味的な責務と保証の範囲はレビューで判断する。
- 判定・報告：検査を弱めて失敗を隠さず、診断・終了値を確認する。0件・未実行は成功として数えない。実行や画面の検証では固定HTTP・実API・実OSのIME・読み上げ・外観・公開の証拠を区別する。対象SHAまたは作業状態、環境、コマンドと終了結果、未確認の事項を報告する。開発途中の調査・比較・作業記録、検証の生ログ・機械生成レポートはGitへ追加しない。
- Issueの完了：対象のIssueを確認し、blockerの解消・ローカル検証・独立レビューへの対応・統合コミットの証拠を残してcloseする。

## 安全検査と環境変更

- 方針の変更：採用条件・外部契約・権限・送信先・費用・運用について、まだ合意していない変更は本人と判断する。
- 安全検査・公開検証：「安全検査」「実行方法」に従い、各検査を別々に実行する。auditには開発依存も含める。CLIを取得・展開する独自ツールは維持しない。CIの実行・方針の変更は、本人から明示的な依頼があった場合に限る。
- 依存の更新：package.jsonとlockfileを同時に更新し、指定されたバージョン・単一のlockfileと[pnpm設定](pnpm-workspace.yaml)の保護を維持する。`pnpm install --frozen-lockfile`のあとに再検証する。Dependabot PRはローカル検査と独立したレビューのあとに手動でmergeし、有効化・更新に成功したかはGitHub上の実際の状態で確認する。Dependabotの内部処理の許可を、自動merge・公開の許可に広げない。
- Git hookの有効化：任意。既存の`core.hooksPath`・実行可能なフック・worktree間での設定の共有状況を確認し、競合のない単一のcheckoutでのみ`git config --local core.hooksPath .githooks`を使う。複数のworktreeは既存の方針に沿って統合する。環境の準備と初回の`pnpm exec next typegen`を終えてから使う。pre-commitはlintのみで、品質検査全体や一部だけstageした場合の成功は保証しない。

## Next.jsアプリ向けの指示

`src/`・`tests/`・Next.jsの実行／build設定を変更する場合に適用する。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
