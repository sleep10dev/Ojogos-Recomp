#!/usr/bin/env bash
cd "$(dirname "$0")"
command -v xdg-open >/dev/null && (sleep 1; xdg-open http://127.0.0.1:4181/) &
node tools/serve.mjs 4181
