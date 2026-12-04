#!/usr/bin/env bash
set -euo pipefail

root="$HOME/.local/share/group-order-tools"
destination="$root/agave-2.3.13-anchor-0.32.1"
case "$(uname -sm)" in
  "Darwin arm64")
    target=aarch64-apple-darwin
    agave_hash=b2045f2c2ca8c97b82733bada6c9c11b46196c1acd8f00e33742a7d2c2060a12
    anchor_hash=10c63cc7af8aaa3e0dde9c4bfad17c6a47797e7685d5f25236b14d6d5642a02a ;;
  "Linux x86_64")
    target=x86_64-unknown-linux-gnu
    agave_hash=c43539ebdf6942472e8b87635d6ea55f428a51e3d0219f7b6f720fc6b19fade0
    anchor_hash=5f25b850ce80278507a98947833fcd48423391f6d145046ffb0c5fd130dec436 ;;
  *) echo '이 설치 스크립트는 Apple Silicon macOS와 x86-64 Linux를 지원합니다.' >&2; exit 1 ;;
esac

if [[ ! -x "$destination/bin/anchor" ]]; then
  mkdir -p "$root"
  staging=$(mktemp -d "$root/download.XXXXXX")
  trap 'rm -rf "$staging"' EXIT
  curl -fLsS --retry 2 "https://github.com/anza-xyz/agave/releases/download/v2.3.13/solana-release-$target.tar.bz2" -o "$staging/agave.tar.bz2"
  curl -fLsS --retry 2 "https://github.com/solana-foundation/anchor/releases/download/v0.32.1/anchor-0.32.1-$target" -o "$staging/anchor"
  (cd "$staging" && printf '%s  %s\n' "$agave_hash" agave.tar.bz2 "$anchor_hash" anchor | shasum -a 256 -c -)
  tar -xjf "$staging/agave.tar.bz2" -C "$staging"
  chmod 755 "$staging/anchor"
  mv "$staging/anchor" "$staging/solana-release/bin/"
  mv "$staging/solana-release" "$destination"
fi
"$destination/bin/solana" --version
"$destination/bin/anchor" --version
