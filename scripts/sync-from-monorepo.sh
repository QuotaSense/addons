#!/bin/sh
# Refresh this repo from the QuotaSense monorepo's addons/ folder.
#
# Usage: scripts/sync-from-monorepo.sh /path/to/monorepo/apps/qs-machbar
#
# It exports the add-ons as committed on the monorepo's main branch (git archive, so untracked
# local files never come along) and rsyncs each add-on folder here. The monorepo keeps neutral
# examples at source, so nothing is re-edited, except where an add-on depends on monorepo files:
#   - the card renderer (quotasense/pwa/glance-web.js + glance.css) is vendored into orca/panel/
#     and vscode/media/, where scripts/copy-glance.js puts it (that script skips when the source
#     is absent, so the checked-in copy is used here);
#   - the sample glance the Orca tests import (tests/glance-fixture.mjs) is vendored into orca/test/;
#   - the cursor and waybar tests import the quotasense Python package, so they stay out.
# Afterwards it greps for private values and fails if any are found. Review `git diff` before you commit.
set -eu

SRC=${1:?usage: $0 /path/to/monorepo/apps/qs-machbar}
REF=${REF:-main}
HERE=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

git -C "$SRC" archive "$REF" addons quotasense/pwa/glance-web.js quotasense/pwa/glance.css tests/glance-fixture.mjs | tar -x -C "$TMP"

for d in claude-mod cursor herdr orca swiftbar tmux vscode waybar; do
  case $d in cursor|waybar) skip=tests/ ;; *) skip=.none ;; esac
  rsync -a --delete \
    --exclude node_modules/ --exclude dist/ --exclude out/ --exclude '*.vsix' \
    --exclude tsconfig.json --exclude .cache/ --exclude __pycache__/ --exclude '*.pyc' \
    --exclude .orca/ --exclude "/$skip" \
    "$TMP/addons/$d/" "$HERE/$d/"
done
rm -rf "$HERE/cursor/tests" "$HERE/waybar/tests" # excluded paths survive --delete, so remove a copy from an earlier sync

# The renderer, checked in here (not ignored as in the monorepo).
for dst in orca/panel vscode/media; do
  cp "$TMP/quotasense/pwa/glance-web.js" "$TMP/quotasense/pwa/glance.css" "$HERE/$dst/"
done
sed -i '/^panel\/glance/d' "$HERE/orca/.gitignore"
sed -i '/^media\/glance/d' "$HERE/vscode/.gitignore"

# The Orca tests' sample glance, with neutral machine names; the tests import it from beside them.
sed -e 's/"g[6]"/"pc"/; s/"g[3]"/"mac"/' "$TMP/tests/glance-fixture.mjs" > "$HERE/orca/test/glance-fixture.mjs"
sed -i 's#"\.\./\.\./\.\./tests/glance-fixture\.mjs"#"./glance-fixture.mjs"#' "$HERE"/orca/test/*.test.mjs
sed -i '/quotasense\/pwa\/glance-web\.js", import\.meta\.url/d' "$HERE/orca/test/panel.test.mjs" # "copied unchanged" needs the monorepo

# Nothing here may still point into the monorepo.
if grep -rnE '\.\./\.\./\.\./(tests|quotasense)/' --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=scripts "$HERE"; then
  echo "sync: monorepo paths found above" >&2
  exit 1
fi

# Values that must not be public: private machine labels, tailnet, addresses, home paths, repos, boards and credentials.
# Split the patterns so this guard does not contain the private labels it rejects. Print filenames only.
if grep -rliIE 'tonk[a](800|40[7]0|g[0-9])|tonk[a]tuff/quotasense|tail[0-9a-f]{6}|\.t[s]\.net|100\.[0-9]+\.[0-9]+\.[0-9]+|/home/use[r]/|C:\\Users|\bG[0-9]\b|\b40[7]0\b|Token[V]iew|PROJECT[S]-[0-9]|liv[e]_|Beare[r]' \
     --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=.base-ast --exclude-dir=.base-ast-cache "$HERE"; then
  echo "sync: private values found in the files above, replace them at source in the monorepo" >&2
  exit 1
else
  result=$?
  [ "$result" -eq 1 ] || exit "$result"
fi
echo "sync: done, review git diff"
