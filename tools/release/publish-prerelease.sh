#!/usr/bin/env bash
# The sole publisher. A dry run cannot write. Re-runs can verify identical published
# assets or finish an identical draft, never replace files, move a tag or promote a release.
set -euo pipefail
: "${TAG:?}" "${VERSION:?}" "${GITHUB_REPOSITORY:?}" "${RUNNER_TEMP:?}" "${MANIFEST:?}"
[[ "$GITHUB_REPOSITORY" == 'Abolfazlrwm/patriki' && "$GITHUB_EVENT_NAME" == push ]]
[[ "$TAG" == "v$VERSION" && "$GITHUB_REF" == "refs/tags/$TAG" && "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$MANIFEST" =~ ^[0-9a-f]{64}$ ]]
[[ $(git rev-parse HEAD) == "$GITHUB_SHA" && $(git cat-file -t "refs/tags/$TAG") == tag ]]
[[ $(git rev-parse "refs/tags/$TAG^{commit}") == "$GITHUB_SHA" ]]
git merge-base --is-ancestor HEAD origin/main
report="docs/releases/PATRIKI_${VERSION}_FINAL_RELEASE_REPORT.md"
grep -Fxq 'RELEASE_DECISION: READY_FOR_PRERELEASE' "$report"

# Bind the final files to the read-only assembly job, not a second build or an earlier run.
verify_set() (
  cd "$1"
  printf '%s  SHA256SUMS.txt\n' "$MANIFEST" | sha256sum --check --strict
  test "$(wc -l < SHA256SUMS.txt)" -eq 7
  test "$(grep -Ec '^[a-f0-9]{64}  patriki[-_][A-Za-z0-9._-]+$' SHA256SUMS.txt)" -eq 7
  test -z "$(find . -mindepth 1 ! -type f -print -quit)"
  diff <({ echo SHA256SUMS.txt; cut -c67- SHA256SUMS.txt; } | sort) <(find . -type f -printf '%P\n' | sort)
  sha256sum --check --strict SHA256SUMS.txt
)
verify_set release-assets
verify_ref() {
  local object
  object=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/tags/$TAG" --jq '.object.sha')
  [[ "$object" == "$(git rev-parse "refs/tags/$TAG")" ]]
  if [[ "$TAG" == v0.7.0 ]]; then
    [[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')" == "$GITHUB_SHA" ]]
  fi
}
verify_ref

prerelease=true
latest=false
title="Patriki $VERSION"
if [[ "$TAG" == 'v0.7.0' ]]; then
  # The owner authorized this release only. The validate job additionally checks the
  # annotated candidate run against the exact successful main rehearsal via the Actions API.
  title='Patriki 0.7.0 — Play Pavilion'
  [[ "$GITHUB_ACTOR" == "$GITHUB_REPOSITORY_OWNER" && "$GITHUB_TRIGGERING_ACTOR" == "$GITHUB_REPOSITORY_OWNER" ]]
  [[ "$(git for-each-ref --format='%(contents:subject)' refs/tags/v0.7.0)" == "$title" ]]
  grep -Fxq 'OFFICIAL_RELEASE: v0.7.0' "$report"
  prerelease=false
  latest=true
fi
notes="$RUNNER_TEMP/patriki-notes.md"
cat "docs/releases/RELEASE_NOTES_${VERSION}.md" > "$notes"
printf '\n---\n\n' >> "$notes"
cat "docs/releases/RELEASE_NOTES_${VERSION}.fa.md" >> "$notes"
status='unsigned; Windows SmartScreen may warn'
if [[ "${SIGNED:-false}" == true ]]; then status='signed and verified'; fi
{
  printf '\n## Build / ساخت\n\nSource: [`%s`](https://github.com/%s/commit/%s) · ' "$GITHUB_SHA" "$GITHUB_REPOSITORY" "$GITHUB_SHA"
  printf '[Run %s](https://github.com/%s/actions/runs/%s). Windows: %s.\n\n' "$GITHUB_RUN_ID" "$GITHUB_REPOSITORY" "$GITHUB_RUN_ID" "$status"
  printf '| Asset / فایل | Bytes / بایت | SHA-256 |\n| --- | ---: | --- |\n'
  for file in release-assets/*; do
    digest=$(sha256sum "$file" | cut -d ' ' -f1)
    printf '| `%s` | %s | `%s` |\n' "${file##*/}" "$(stat -c %s "$file")" "$digest"
  done
} >> "$notes"

# Include drafts. A failed listing must not be treated as permission to create a release.
find_release() {
  gh api --paginate "repos/$GITHUB_REPOSITORY/releases?per_page=100" |
    jq -cs --arg tag "$TAG" 'add | map(select(.tag_name == $tag)) |
      if length > 1 then error("duplicate releases") else .[0] end'
}
meta=$(find_release)
if [[ "$meta" == null ]]; then
  gh release create "$TAG" release-assets/* --repo "$GITHUB_REPOSITORY" --verify-tag \
    --draft --prerelease="$prerelease" --latest=false --target "$GITHUB_SHA" --title "$title" --notes-file "$notes"
  meta=$(find_release)
fi
verify_meta() {
  jq -e --arg tag "$TAG" --arg title "$title" --argjson pre "$prerelease" --arg sha "$GITHUB_SHA" \
    --arg hash "$MANIFEST" '.tag_name == $tag and .name == $title and .prerelease == $pre and
    (.body | contains($sha) and contains($hash)) and (.assets | length == 8) and
    all(.assets[]; .state == "uploaded" and .size > 0)' <<< "$1" >/dev/null
}
verify_meta "$meta"
private_dir=$(mktemp -d "$RUNNER_TEMP/patriki-draft.XXXXXXXX")
gh release download "$TAG" --repo "$GITHUB_REPOSITORY" --dir "$private_dir"
verify_set "$private_dir"
cmp release-assets/SHA256SUMS.txt "$private_dir/SHA256SUMS.txt"
verify_ref
if [[ $(jq -r '.draft' <<< "$meta") == true ]]; then
  # Change publication state only on the exact draft we verified. Never change its tag or files.
  release_id=$(jq -er '.id' <<< "$meta")
  gh api --method PATCH "repos/$GITHUB_REPOSITORY/releases/$release_id" \
    -F draft=false -F prerelease="$prerelease" -f make_latest="$latest" --silent
fi
# No authentication or private draft URLs are used below. Verify anonymous access separately.
public=$(curl -fsS --retry 5 --retry-all-errors "https://api.github.com/repos/$GITHUB_REPOSITORY/releases/tags/$TAG")
verify_meta "$public"
jq -e '.draft == false' <<< "$public" >/dev/null
public_dir=$(mktemp -d "$RUNNER_TEMP/patriki-public.XXXXXXXX")
for artifact in release-assets/*; do
  file=${artifact##*/}
  url=$(jq -er --arg file "$file" '.assets[] | select(.name == $file) | .browser_download_url' <<< "$public")
  [[ "$url" == "https://github.com/$GITHUB_REPOSITORY/releases/download/$TAG/$file" ]]
  curl -fsSL --retry 5 --retry-all-errors --proto '=https' "$url" --output "$public_dir/$file"
done
verify_set "$public_dir"
cmp release-assets/SHA256SUMS.txt "$public_dir/SHA256SUMS.txt"
verify_ref
