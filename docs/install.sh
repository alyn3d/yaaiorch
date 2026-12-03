#!/bin/sh
# YAAIORCH installer for macOS and Linux:
#
#   curl -fsSL https://yaaiorch.dev/install.sh | sh
#
# It downloads the desktop app from the project's GitHub releases with curl. A file curl downloads is not marked as
# downloaded from the internet (no quarantine attribute), so macOS Gatekeeper does not stop the app, which is not
# notarized. The download is checked against the release's SHA256SUMS.txt.
#
# macOS: YAAIORCH.app goes to /Applications (~/Applications if that is not writable).
# Linux (x86_64): the AppImage goes to ~/.local/bin/yaaiorch, with a menu entry.
#
# Settings, all optional:
#   YAAIORCH_VERSION=0.7.8       a version instead of the latest
#   YAAIORCH_INSTALL_DIR=<dir>   where the app goes
#   YAAIORCH_DRY_RUN=1           download and check, install nothing
#
# Read it before you run it: https://github.com/alyn3d/yaaiorch/blob/main/docs/install.sh

set -eu

RELEASES="${YAAIORCH_RELEASES:-https://github.com/alyn3d/yaaiorch/releases}"

say() { printf '%s\n' "$*"; }
fail() {
  printf 'yaaiorch install: %s\n' "$*" >&2
  exit 1
}

latest_version() {
  # releases/latest redirects to releases/tag/vX.Y.Z: no API call, no rate limit, no JSON to parse.
  url=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$RELEASES/latest") || fail "cannot reach $RELEASES"
  case "$url" in
  */tag/v*) printf '%s\n' "${url##*/tag/v}" ;;
  *) fail "no release found at $RELEASES" ;;
  esac
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d ' ' -f 1
  else
    shasum -a 256 "$1" | cut -d ' ' -f 1
  fi
}

verify() {
  # $1 file, $2 its name in SHA256SUMS.txt
  if ! curl -fsSL -o "$TMP/SHA256SUMS.txt" "$BASE/SHA256SUMS.txt" 2>/dev/null; then
    say "Warning: v$VERSION has no SHA256SUMS.txt; the download is not checked."
    return
  fi
  expected=$(awk -v f="$2" '{ sub(/\r$/, "") } $2 == f || $2 == "*" f { print $1 }' "$TMP/SHA256SUMS.txt")
  [ -n "$expected" ] || fail "$2 is not listed in SHA256SUMS.txt"
  actual=$(sha256_of "$1")
  [ "$actual" = "$expected" ] || fail "checksum mismatch for $2 (expected $expected, got $actual)"
  say "Checksum OK."
}

download() {
  # $1 asset name
  say "Downloading $1 ..."
  curl -fL --progress-bar -o "$TMP/$1" "$BASE/$1" || fail "download failed: $BASE/$1 (is there a build for your system in v$VERSION?)"
  verify "$TMP/$1" "$1"
}

install_macos() {
  asset="YAAIORCH_universal.app.tar.gz"
  download "$asset"
  [ "${YAAIORCH_DRY_RUN:-}" = 1 ] && {
    say "Dry run: nothing installed."
    return
  }
  dir="${YAAIORCH_INSTALL_DIR:-}"
  if [ -z "$dir" ]; then
    if [ -w /Applications ]; then dir=/Applications; else dir="$HOME/Applications"; fi
  fi
  mkdir -p "$dir" "$TMP/app"
  tar -xzf "$TMP/$asset" -C "$TMP/app"
  [ -d "$TMP/app/YAAIORCH.app" ] || fail "the archive has no YAAIORCH.app"
  if pgrep -f "$dir/YAAIORCH.app/Contents/MacOS/" >/dev/null 2>&1; then
    fail "YAAIORCH is running. Quit it (tray icon → Quit) and run this again."
  fi
  rm -rf "$dir/YAAIORCH.app"
  mv "$TMP/app/YAAIORCH.app" "$dir/"
  # curl set no quarantine attribute; clear it anyway in case something else did.
  xattr -dr com.apple.quarantine "$dir/YAAIORCH.app" 2>/dev/null || true
  say ""
  say "YAAIORCH $VERSION is in $dir. Open it from Launchpad or run: open \"$dir/YAAIORCH.app\""
}

install_linux() {
  case "$(uname -m)" in
  x86_64 | amd64) ;;
  *) fail "only x86_64 Linux has a build; see $RELEASES for the CLI, or build from source" ;;
  esac
  asset="YAAIORCH_${VERSION}_amd64.AppImage"
  download "$asset"
  [ "${YAAIORCH_DRY_RUN:-}" = 1 ] && {
    say "Dry run: nothing installed."
    return
  }
  dir="${YAAIORCH_INSTALL_DIR:-$HOME/.local/bin}"
  mkdir -p "$dir"
  # Write next to the target, then rename: replacing a running AppImage in place would break it.
  cp "$TMP/$asset" "$dir/.yaaiorch.new"
  chmod +x "$dir/.yaaiorch.new"
  mv -f "$dir/.yaaiorch.new" "$dir/yaaiorch"
  apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$apps"
  cat >"$apps/yaaiorch.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=YAAIORCH
Comment=Yet Another AI Orchestrator
Exec="$dir/yaaiorch"
Terminal=false
Categories=Development;
EOF
  say ""
  say "YAAIORCH $VERSION is $dir/yaaiorch (and in your app menu)."
  case ":$PATH:" in
  *":$dir:"*) ;;
  *) say "$dir is not on your PATH; start it from the app menu or add the folder to PATH." ;;
  esac
  say "AppImages need FUSE 2: if it does not start, install libfuse2 (Debian/Ubuntu: sudo apt install libfuse2)."
}

main() {
  command -v curl >/dev/null 2>&1 || fail "curl is needed"
  VERSION="${YAAIORCH_VERSION:-}"
  VERSION="${VERSION#v}"
  [ -n "$VERSION" ] || VERSION=$(latest_version)
  BASE="$RELEASES/download/v$VERSION"
  TMP=$(mktemp -d 2>/dev/null || mktemp -d -t yaaiorch)
  trap 'rm -rf "$TMP"' EXIT
  trap 'exit 130' INT TERM
  say "Installing YAAIORCH $VERSION"
  case "$(uname -s)" in
  Darwin) install_macos ;;
  Linux) install_linux ;;
  *) fail "this script is for macOS and Linux. On Windows, in PowerShell: irm https://yaaiorch.dev/install.ps1 | iex" ;;
  esac
  say "YAAIORCH needs Claude Code (installed and logged in) and git."
}

# Everything runs from here, so a download cut off halfway runs nothing.
main "$@"
