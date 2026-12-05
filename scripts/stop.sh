#!/usr/bin/env sh
docker compose -f "$(dirname "$0")/../compose.yaml" down
