#!/usr/bin/env bash
set -euo pipefail

if ! command -v cargo >/dev/null 2>&1; then
  echo "==> Install Rust (khusus server build)"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal -t wasm32-unknown-unknown
  export PATH="$HOME/.cargo/bin:$PATH"
fi

echo "==> Build Rust ke WebAssembly"
npx wasm-pack build wasm --target web --release --out-dir ../public/pkg
rm -f public/pkg/.gitignore public/pkg/package.json public/pkg/README.md

echo "==> Compile TypeScript"
npx tsc -p tsconfig.json

echo "==> Selesai"