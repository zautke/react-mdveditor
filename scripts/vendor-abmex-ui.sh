#!/usr/bin/env bash
# Rebuild the @abmex/ui kit, pack it into vendor/, and point package.json at it.
set -euo pipefail

Usage() {
  cat <<'USAGE'
Usage: scripts/vendor-abmex-ui.sh [-s|--source <kit-package-dir>] [-n|--no-install] [-h|--help]

  -s, --source      Path to the kit's packages/ui (default: MDE_ABMEX_UI_PATH from .env)
  -n, --no-install  Skip `pnpm install` after updating package.json
  -h, --help        Show this help
USAGE
}

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source_dir=""
install=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    -s|--source) source_dir="${2:?--source needs a path}"; shift 2 ;;
    -n|--no-install) install=0; shift ;;
    -h|--help) Usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; Usage >&2; exit 2 ;;
  esac
done

if [[ -z "$source_dir" ]]; then
  source_dir="$(grep -E '^MDE_ABMEX_UI_PATH=' "$repo_root/.env" | tail -1 | cut -d= -f2- | tr -d '\r')"
fi
[[ -n "$source_dir" ]] || { echo "MDE_ABMEX_UI_PATH is not set in .env and --source was not given" >&2; exit 1; }
[[ "$source_dir" = /* ]] || source_dir="$repo_root/$source_dir"
[[ -f "$source_dir/package.json" ]] || { echo "No package.json in $source_dir" >&2; exit 1; }

pnpm --dir "$source_dir" build
rm -f "$repo_root"/vendor/abmex-ui-*.tgz
mkdir -p "$repo_root/vendor"
pnpm --dir "$source_dir" pack --pack-destination "$repo_root/vendor" >/dev/null
tarball="$(cd "$repo_root/vendor" && ls abmex-ui-*.tgz | head -1)"
node -e '
  const fs = require("fs"); const f = process.argv[1];
  const p = JSON.parse(fs.readFileSync(f, "utf8"));
  p.dependencies["@abmex/ui"] = "file:vendor/" + process.argv[2];
  fs.writeFileSync(f, JSON.stringify(p, null, 2) + "\n");
' "$repo_root/package.json" "$tarball"
echo "vendored $tarball"
if [[ $install -eq 1 ]]; then (cd "$repo_root" && pnpm install); fi
