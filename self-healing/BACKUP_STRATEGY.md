# Backup Strategy

## What to Back Up

### Critical Data

| Data | Location | Importance | Recovery Impact |
|------|----------|------------|-----------------|
| `leaderboard.json` | `data/` or `/data/` (Railway) | Critical | All user scores, leaderboards |
| Environment variables | `.env` or Railway Variables | Critical | Bot won't start without |
| Slack app configuration | api.slack.com | Critical | Must reconfigure app |

### Nice to Have

| Data | Location | Importance | Recovery Impact |
|------|----------|------------|-----------------|
| Source code | GitHub | Medium | Clone from repo |
| Node modules | `node_modules/` | Low | Reinstall with `npm install` |
| Logs | Railway logs | Low | Informational only |

## Backup Methods

### 1. Manual Local Backup

```bash
# Backup data file
cp data/leaderboard.json backups/leaderboard.$(date +%Y%m%d_%H%M%S).json

# Backup environment (exclude secrets from version control!)
cp .env backups/env.$(date +%Y%m%d_%H%M%S).txt
```

### 2. Automated Local Backup

Create `scripts/backup.sh`:

```bash
#!/bin/bash
set -e

BACKUP_DIR="./backups"
DATA_FILE="${LEADERBOARD_FILE:-./data/leaderboard.json}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p "$BACKUP_DIR"

if [ -f "$DATA_FILE" ]; then
    cp "$DATA_FILE" "$BACKUP_DIR/leaderboard.$TIMESTAMP.json"
    echo "Backed up to $BACKUP_DIR/leaderboard.$TIMESTAMP.json"
    
    # Keep only last 30 backups
    ls -t "$BACKUP_DIR"/leaderboard.*.json | tail -n +31 | xargs -r rm
else
    echo "No data file to backup"
fi
```

Add to crontab:
```bash
# Daily backup at 4 AM
0 4 * * * /path/to/dailygames-slackbot/scripts/backup.sh
```

### 3. Railway Volume Backup

**Export via CLI:**
```bash
railway run cat /data/leaderboard.json > backups/railway-$(date +%Y%m%d).json
```

**Export via Debug Command (add to bot):**
```javascript
app.command('/exportdata', async ({ ack, respond, command }) => {
  await ack();
  
  // Only allow from specific users
  const ADMIN_USERS = ['U0AJZA0BMEZ'];
  if (!ADMIN_USERS.includes(command.user_id)) {
    await respond('Unauthorized');
    return;
  }
  
  const dataStr = JSON.stringify(data, null, 2);
  
  // If small enough, post directly
  if (dataStr.length < 3000) {
    await respond({
      text: '```\n' + dataStr + '\n```',
      response_type: 'ephemeral',
    });
  } else {
    await respond({
      text: 'Data too large. Use `railway run cat /data/leaderboard.json`',
      response_type: 'ephemeral',
    });
  }
});
```

### 4. GitHub Backup (Data Only)

**NOT recommended for production** (commits every change), but possible:

```javascript
// After each save, commit to backup branch
const { execSync } = require('child_process');

function backupToGit() {
  try {
    execSync('git add data/leaderboard.json', { cwd: __dirname });
    execSync(`git commit -m "Auto backup ${new Date().toISOString()}"`, { cwd: __dirname });
    execSync('git push origin backup-data', { cwd: __dirname });
  } catch (err) {
    console.warn('Git backup failed:', err.message);
  }
}
```

### 5. Cloud Storage Backup

**AWS S3:**
```bash
# Install AWS CLI
# Configure credentials

# Backup
aws s3 cp data/leaderboard.json s3://my-bucket/backups/$(date +%Y%m%d).json
```

**Google Cloud Storage:**
```bash
# Install gcloud CLI
# Authenticate

# Backup
gsutil cp data/leaderboard.json gs://my-bucket/backups/$(date +%Y%m%d).json
```

## Backup Schedule

### Recommended

| Frequency | Retention | Method |
|-----------|-----------|--------|
| Daily | 7 days | Local script or cloud |
| Weekly | 4 weeks | Cloud storage |
| Monthly | 1 year | Cloud storage (archive) |

### Before Operations

Always backup before:
- Deploying new version
- Running migration scripts
- Manual data edits
- Railway volume changes

```bash
# Pre-deploy backup
npm run backup  # Add to package.json scripts
```

## Restore Procedures

### 1. Restore from Local Backup

```bash
# Stop bot first
# Find backup
ls -la backups/

# Restore
cp backups/leaderboard.20260315_120000.json data/leaderboard.json

# Validate
cat data/leaderboard.json | jq . > /dev/null

# Start bot
npm start
```

### 2. Restore to Railway

```bash
# Method 1: Via CLI
cat backups/leaderboard.20260315.json | railway run "cat > /data/leaderboard.json"

# Method 2: Local development, then deploy
# Edit data locally, push to GitHub, Railway auto-deploys
```

### 3. Restore from Cloud

```bash
# AWS S3
aws s3 cp s3://my-bucket/backups/20260315.json data/leaderboard.json

# Google Cloud Storage
gsutil cp gs://my-bucket/backups/20260315.json data/leaderboard.json
```

### 4. Emergency: Start Fresh

```bash
# Remove corrupted data
rm data/leaderboard.json

# Start bot - creates empty structure
npm start
```

## Disaster Recovery

### Scenario: Data Completely Lost

1. **Assess:** What backups exist?
2. **Restore:** Use most recent valid backup
3. **Communicate:** Inform users of data loss window
4. **Prevent:** Implement better backup strategy

### Scenario: Corrupted Data

1. **Stop bot** to prevent further corruption
2. **Diagnose:** What's wrong with data?
3. **Fix or restore:**
   - If fixable: Edit JSON manually
   - If not: Restore from backup
4. **Investigate:** What caused corruption?

### Scenario: Lost Environment Variables

1. **Slack tokens:** Regenerate in Slack app settings, reinstall to workspace
2. **Channel IDs:** Find in Slack (right-click channel → View details)
3. **Update:** Railway variables or `.env`

### Scenario: Lost Slack App

1. **Create new app:** Follow README setup
2. **Configure:** Scopes, Socket Mode, Events
3. **Install:** To workspace
4. **Update:** Environment variables with new tokens
5. **Data:** Still intact if volume preserved

## Backup Verification

### Regular Checks

```bash
# Verify backup is valid JSON
cat backups/leaderboard.20260315.json | jq . > /dev/null

# Check backup has expected structure
cat backups/leaderboard.20260315.json | jq 'keys'
# Should show: ["channels", "dailyChannels"]

# Check channel count
cat backups/leaderboard.20260315.json | jq '.dailyChannels | length'

# Sample user data
cat backups/leaderboard.20260315.json | jq '.channels | to_entries[0].value.wordle.perUser | keys[:3]'
```

### Restore Test

Periodically test restoration:

1. Create test environment
2. Restore backup
3. Start bot
4. Verify functionality
5. Document any issues

## Backup Checklist

Before deploying:
- [ ] Backup current `leaderboard.json`
- [ ] Verify backup is valid JSON
- [ ] Note current data stats (users, channels)

After incident:
- [ ] Document what happened
- [ ] Verify current data integrity
- [ ] Create fresh backup
- [ ] Review backup frequency

Monthly:
- [ ] Verify backups are running
- [ ] Test restore procedure
- [ ] Clean old backups per retention policy
- [ ] Review backup storage costs
