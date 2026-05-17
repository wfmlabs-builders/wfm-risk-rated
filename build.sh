#!/bin/bash
# Build script for Risk-Rated Capacity Planner
# Uses /tmp for node_modules (R2/cloud filesystem doesn't support bun symlinks)

BUILD_DIR="/tmp/risk-rated-build"
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Building Risk-Rated Capacity Planner..."

# Setup build directory
mkdir -p "$BUILD_DIR"
cp "$SRC_DIR/package.json" "$BUILD_DIR/"
cp "$SRC_DIR/vite.config.ts" "$BUILD_DIR/"
cp "$SRC_DIR/tailwind.config.js" "$BUILD_DIR/"
cp "$SRC_DIR/postcss.config.js" "$BUILD_DIR/"
cp "$SRC_DIR/tsconfig.json" "$BUILD_DIR/"
cp "$SRC_DIR/index.html" "$BUILD_DIR/"

# Copy source
rm -rf "$BUILD_DIR/src" "$BUILD_DIR/public"
cp -r "$SRC_DIR/src" "$BUILD_DIR/src"
[ -d "$SRC_DIR/public" ] && cp -r "$SRC_DIR/public" "$BUILD_DIR/public"

# Install deps (if not already there)
if [ ! -d "$BUILD_DIR/node_modules" ]; then
  echo "Installing dependencies..."
  cd "$BUILD_DIR" && bun install
fi

# Build
cd "$BUILD_DIR" && bun run build

# Copy dist back
rm -rf "$SRC_DIR/dist"
cp -r "$BUILD_DIR/dist" "$SRC_DIR/dist"

echo "Build complete! Output in $SRC_DIR/dist/"
