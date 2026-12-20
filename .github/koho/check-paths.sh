#!/bin/bash
# 広報の依頼（koho-edit.yml）で Claude が変えたファイルを、直してよい範囲の中と外に分ける。
# 結果を $GITHUB_OUTPUT に書く: changed=true|false、outside=範囲外のファイル（改行は「, 」でつなぐ）
# 範囲の外のファイルがあっても止めず、PR を下書きにして印を付ける（koho-edit.yml）。KOHO.md 5-2
set -euo pipefail

# 直してよい範囲: 公開ページの中身と画像・定数だけ（組合員専用ページ・認証・Workers・設定・CI は外）
ALLOWED='^(src/app/\(site\)/(page\.tsx|features/|community/|facilities/|surrounding/|access/|contact/|privacy/)|src/components/(home|features|community|facilities|surrounding|access|contact|layout|shared|ui)/|src/shared/constants/|public/)'

# 依頼の本文（.koho-request.md）と Claude が書く作業メモ（.koho-summary.md。PR の説明に使う）は、変更に数えない
changed_files=$(git status --porcelain --untracked-files=all | sed -E 's/^.{3}//; s/^.* -> //' | grep -Ev '^\.koho-(request|summary)\.md$' || true)

if [[ -z "$changed_files" ]]; then
  echo "changed=false" >> "$GITHUB_OUTPUT"
  echo "outside=" >> "$GITHUB_OUTPUT"
  exit 0
fi

outside=$(printf '%s\n' "$changed_files" | grep -Ev "$ALLOWED" || true)
echo "changed=true" >> "$GITHUB_OUTPUT"
echo "outside=$(printf '%s' "$outside" | paste -sd ',' - | sed 's/,/, /g')" >> "$GITHUB_OUTPUT"
echo "変更したファイル:"
printf '%s\n' "$changed_files"
if [[ -n "$outside" ]]; then
  echo "範囲の外のファイル:"
  printf '%s\n' "$outside"
fi
