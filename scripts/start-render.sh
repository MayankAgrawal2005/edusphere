#!/bin/sh
set -e

uvicorn app.main:app --app-dir services/python --host 127.0.0.1 --port 8000 --workers 1 &
PYTHON_PID=$!

node apps/backend/dist/jobs/worker.js &
WORKER_PID=$!

node apps/backend/dist/server.js &
NODE_PID=$!

trap 'kill -TERM $PYTHON_PID $WORKER_PID $NODE_PID 2>/dev/null || true; wait' TERM INT

wait $NODE_PID
