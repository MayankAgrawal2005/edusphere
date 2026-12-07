#!/bin/sh
set -e
uvicorn app.main:app --app-dir services/python --host 127.0.0.1 --port 8000 &
PYTHON_PID=$!
node apps/backend/dist/server.js &
NODE_PID=$!
trap 'kill $PYTHON_PID $NODE_PID 2>/dev/null || true' TERM INT
wait $NODE_PID
