#!/usr/bin/env bash
# This workflow is the only publisher. Never replace an existing asset, promote a stable
# release, or create/move a tag. Re-running with identical bytes is a verification-only no-op.
set -euo pipefail
: "${TAG:?}" "${VERSION:?}" "${GITHUB_REPOSITORY:?}" "${RUNNER_TEMP:?}"
[[ "$TAG" == "v$VERSION" && "$GITHUB_REPOSITORY" == 'Abolfazlrwm/patriki' ]]
notes="$RUNNER_TEMP/patriki-notes.md"
cp "docs/releases/RELEASE_NOTES_${VERSION}.md" "$notes"
status='unsigned; Windows SmartScreen may warn'
if [[ "${SIGNED:-false}" == true ]]; then status='signed and verified'; fi
printf '\nBuild commit: `%s`. Windows installers: %s.\n\n```text\n%s\n```\n' \
  "$(git rev-parse HEAD)" "$status" "$(cat release-assets/SHA256SUMS.txt)" >> "$notes"
if meta=$(gh release view "$TAG" --repo "$GITHUB_REPOSITORY" --json tagName,isPrerelease,isDraft); then
  jq -e --arg tag "$TAG" '.tagName == $tag and .isPrerelease' <<< "$meta" >/dev/null
else
  gh release create "$TAG" release-assets/* --repo "$GITHUB_REPOSITORY" --verify-tag \
    --draft --prerelease --latest=false --title "Patriki ${VERSION}" --notes-file "$notes"
  meta=$(gh release view "$TAG" --repo "$GITHUB_REPOSITORY" --json tagName,isPrerelease,isDraft)
fi
verify_download() {
  local target
  target=$(mktemp -d "$RUNNER_TEMP/patriki-download.XXXXXXXX")
  gh release download "$TAG" --repo "$GITHUB_REPOSITORY" --dir "$target"
  diff <(find release-assets -maxdepth 1 -type f -printf '%f\n' | sort) \
       <(find "$target" -maxdepth 1 -type f -printf '%f\n' | sort)
  cmp release-assets/SHA256SUMS.txt "$target/SHA256SUMS.txt"
  (cd "$target" && sha256sum --check --strict SHA256SUMS.txt)
}
verify_download
if [[ $(jq -r '.isDraft' <<< "$meta") == true ]]; then
  gh release edit "$TAG" --repo "$GITHUB_REPOSITORY" --draft=false --prerelease --latest=false
fi
# Public metadata and unauthenticated asset downloads, not only the owner-visible draft.
public=$(curl --fail --silent --show-error "https://api.github.com/repos/$GITHUB_REPOSITORY/releases/tags/$TAG")
jq -e '.prerelease and (.draft | not)' <<< "$public" >/dev/null
public_dir=$(mktemp -d "$RUNNER_TEMP/patriki-public.XXXXXXXX")
for artifact in release-assets/*; do
  file=$(basename "$artifact")
  url=$(jq -er --arg file "$file" '.assets[] | select(.name == $file) | .browser_download_url' <<< "$public")
  curl --fail --silent --show-error --location --retry 3 "$url" --output "$public_dir/$file"
done
cmp release-assets/SHA256SUMS.txt "$public_dir/SHA256SUMS.txt"
(cd "$public_dir" && sha256sum --check --strict SHA256SUMS.txt)
