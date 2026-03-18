# Self-Healing Documentation

Recovery mechanisms, resilience patterns, and operational procedures.

## Contents

| Document | Description |
|----------|-------------|
| [RECOVERY_MECHANISMS.md](./RECOVERY_MECHANISMS.md) | Auto-recovery features, graceful degradation, data recovery |
| [DATA_MIGRATION.md](./DATA_MIGRATION.md) | Automatic and manual migrations, schema evolution |
| [RESILIENCE_PATTERNS.md](./RESILIENCE_PATTERNS.md) | Defense in depth, isolation, idempotency, fail-safes |
| [MONITORING.md](./MONITORING.md) | Logging, health checks, metrics, alerting |
| [BACKUP_STRATEGY.md](./BACKUP_STRATEGY.md) | Backup methods, schedules, restore procedures |
| [RUNBOOKS.md](./RUNBOOKS.md) | Step-by-step procedures for common operations |

## Quick Actions

### Something's Broken
→ [RUNBOOKS.md](./RUNBOOKS.md) - Find the matching runbook

### Need to Restore Data
→ [BACKUP_STRATEGY.md → Restore Procedures](./BACKUP_STRATEGY.md#restore-procedures)

### Adding New Channel
→ [RUNBOOKS.md → Runbook 10](./RUNBOOKS.md#runbook-10-add-new-channel)

### Deploying New Version
→ [RUNBOOKS.md → Runbook 12](./RUNBOOKS.md#runbook-12-deploy-new-version)

## Built-in Self-Healing

The bot automatically handles:

| Situation | Recovery |
|-----------|----------|
| Socket disconnect | Auto-reconnect (Bolt) |
| Missing data file | Create empty structure |
| Missing directory | Create on save |
| Channel joined | Auto-register for daily posts |
| Bad Statpad #25 data | One-time cleanup on startup |
| Legacy data format | Auto-migrate to multi-channel |
| API call failure | Log and continue |
| One channel fails | Continue to other channels |

## Key Resilience Patterns

1. **Isolation:** Channel failures don't affect other channels
2. **Idempotency:** Running same action twice is safe
3. **Safe defaults:** Parse failures return null, not error
4. **Graceful degradation:** Individual failures don't crash bot
5. **User feedback:** Always inform user of issues

## Operational Checklist

### Daily
- [ ] Check logs for errors
- [ ] Verify daily posts happened (after 3 AM PT)

### Weekly
- [ ] Verify backups are running
- [ ] Check disk/volume usage

### Monthly
- [ ] Test restore procedure
- [ ] Review error patterns
- [ ] Clean old backups

### Before Deploy
- [ ] Backup current data
- [ ] Run tests
- [ ] Have rollback plan
