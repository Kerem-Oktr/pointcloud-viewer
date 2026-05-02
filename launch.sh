#!/usr/bin/env bash
# PointCloud Viewer launcher
APP_DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
export PATH="$APP_DIR/node/bin:$PATH"
exec "$APP_DIR/node_modules/.bin/electron" "$APP_DIR" "$@"
