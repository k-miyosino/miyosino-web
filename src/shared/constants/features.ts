// 画面に出すかどうかを切り替える機能のフラグ。
// 変えたら、develop → staging → main の順にマージして公開する（環境変数ではないので、GitHub Secrets の設定は要らない）

/**
 * 広報ページの「お知らせを出す」で、LINE公式アカウントにも知らせる機能を出すか（LINE.md 11 章）。
 * 理事会で正式に使うと決まるまで false（隠す）。false のあいだも、お知らせを kintone に出す機能はそのまま使える。
 * true にすると「LINE でも知らせる」のチェック、画像の「LINE にも載せる」、テスト送信、
 * 一覧の LINE の状態と「LINE で知らせる」ボタンが出る
 */
export const LINE_NOTICE_ENABLED = false;
