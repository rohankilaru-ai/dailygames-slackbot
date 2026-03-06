# Troubleshooting: bot doesn’t respond / “doesn’t recognize”

## 1. Check Railway

- **Variables:** Exactly `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_APP_TOKEN`. No quotes, no extra spaces. Bot token must start with `xoxb-`.
- **Redeploy:** After changing variables, redeploy (Deployments → ⋮ → Redeploy). Wait until status is **Active**.
- **Logs:** Deployments → latest → **View Logs**. You should see:
  - `Daily Games Slack bot is running.`
  - `Now connected to Slack`
  - If you see `invalid_auth` or `not_authed`, the Bot token is wrong — copy it again from Slack (OAuth & Permissions → Bot User OAuth Token) and update `SLACK_BOT_TOKEN` in Railway, then redeploy.

## 2. Check Slack app settings (api.slack.com/apps → your app)

- **Event Subscriptions:** Enable Events **On**. Under “Subscribe to bot events” add: `app_mention`, `member_joined_channel`. **Save.**
- **OAuth & Permissions:** Under “Bot Token Scopes” you must have: `app_mentions:read`, `chat:write`, `channels:history`, `im:history`, `users:read`, `commands`.
- **Socket Mode:** **On**, with an App-Level Token (scope `connections:write`). That token is `SLACK_APP_TOKEN` (starts with `xapp-`).
- After changing **scopes or events**, click **Install to Workspace** (or Reinstall). Then copy the **new** Bot User OAuth Token and set it as `SLACK_BOT_TOKEN` in Railway again.

## 3. Where you’re testing

- The bot only responds in **channels it’s in** or in **DMs with the app**.
- In the channel, run: `/invite @SAGBDailyPuzzles` (use your bot’s name if different).
- Then in that same channel type: `@SAGBDailyPuzzles help`. You should get a reply (or an ephemeral message only you see).

## 4. Quick checklist

| Check | Where |
|-------|--------|
| Bot token is the one from **OAuth & Permissions** (starts with `xoxb-`) | Railway → Variables → `SLACK_BOT_TOKEN` |
| Redeployed after changing variables | Railway → Deployments → Redeploy |
| Logs show “Daily Games Slack bot is running” and “Now connected to Slack” | Railway → Deployments → View Logs |
| Event `app_mention` is subscribed | Slack app → Event Subscriptions |
| Bot is in the channel | In channel: `/invite @SAGBDailyPuzzles` |
| You’re typing in a channel where the bot was invited | Same channel as `/invite` |

If you’re still stuck, copy the **exact** error or log line from Railway (or a screenshot of the logs) and use that to narrow it down.
