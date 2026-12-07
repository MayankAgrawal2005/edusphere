# Supabase Backup & Isolated Restore Verification

## Logical Backup
```bash
pg_dump "$DIRECT_URL" --no-owner --no-privileges --format=custom --file="edusphere_backup_$(date +%Y%m%d).dump"
```

## Isolated Restore Drill (Never Target Primary Dev/Prod DB)
```bash
# Target an isolated test database URL only
pg_restore --dbname="$TEST_DIRECT_URL" --clean --if-exists --no-owner "edusphere_backup_YYYYMMDD.dump"
```
Verify row counts against the isolated test database using `scripts/verify-db.ts` pointed at `TEST_DATABASE_URL`.
