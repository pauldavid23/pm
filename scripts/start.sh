#!/usr/bin/env sh
docker compose -f "$(dirname "$0")/../compose.yaml" up -d --build
echo "Running at http://localhost:8000"
