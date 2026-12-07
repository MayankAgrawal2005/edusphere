# Render Backend Deployment Guide (Free Tier Compatible)

1. Use `render.yaml` or create a **Docker Web Service** pointing to `./apps/backend/Dockerfile.render`.
2. `scripts/start-render.sh` launches:
   - Python FastAPI bound to `127.0.0.1:8000`
   - Express.js listening on Render's `$PORT` (with bounded 30s outbox draining)
3. **Health Check Path**: `/health`
4. **Limitations**: Render Free sleeps after inactivity and does not guarantee background execution while sleeping. Pending `OutboxEvent` records remain safely persisted in Supabase PostgreSQL and drain automatically when the service wakes.
