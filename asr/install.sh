#!/usr/bin/env bash
# Installs TinyASR (https://github.com/dkaraush/tinyasr, Apache-2.0) for the bot's voice messages
# into /opt/tinyasr. Run on the server as root: sudo bash asr/install.sh
# Safe to re-run; change COMMIT to upgrade.
set -euo pipefail

COMMIT=c2e03f26442ab2e4b9e14c3919a85eede2f86d84
DEST=/opt/tinyasr
HERE=$(cd "$(dirname "$0")" && pwd)

apt-get update -qq
apt-get install -y --no-install-recommends ffmpeg git gcc libc6-dev rustc-1.89 cargo-1.89

mkdir -p "$DEST"/{src,cli/src,bin,models}

# Only the source and the two model files: the whole repository is about 2 GB.
cd "$DEST/src"
[ -d .git ] || { git init -q . && git remote add origin https://github.com/dkaraush/tinyasr.git; }
git sparse-checkout set --no-cone '/Cargo.toml' '/LICENSE' '/src/' '/models/fa.tzf.gz' '/models/silero_vad.onnx.gz'
git fetch -q --depth 1 --filter=blob:none origin "$COMMIT"
git checkout -q --detach "$COMMIT"

gunzip -c models/fa.tzf.gz > "$DEST/models/fa.tzf"
gunzip -c models/silero_vad.onnx.gz > "$DEST/models/silero_vad.onnx"

cp "$HERE/Cargo.toml" "$DEST/cli/Cargo.toml"
cp "$HERE/src/main.rs" "$DEST/cli/src/main.rs"
cd "$DEST/cli"
# One job at low priority: the server is small and also runs other services.
RUSTC=rustc-1.89 CARGO_HOME="$DEST/.cargo" nice -n 19 cargo-1.89 build --release --offline -j 1
install -m 755 target/release/tinyasr-cli "$DEST/bin/tinyasr-cli"

chmod -R a+rX "$DEST"
echo "TinyASR $COMMIT installed in $DEST"
