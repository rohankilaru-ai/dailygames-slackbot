# Add the 3 Slack variables in Railway

## Step A: Get the 3 values from Slack

1. Go to **https://api.slack.com/apps** and click your app (e.g. "Daily Games" or whatever you named it).

2. **SLACK_BOT_TOKEN** (starts with `xoxb-`)
   - In the left sidebar: **OAuth & Permissions**
   - Under **OAuth Tokens for Your Workspace**, find **Bot User OAuth Token**
   - Click **Copy** (or copy the token that starts with `xoxb-`)
   - You’ll paste this as the value for `SLACK_BOT_TOKEN` in Railway

3. **SLACK_SIGNING_SECRET**
   - In the left sidebar: **Basic Information**
   - Under **App Credentials**, find **Signing Secret**
   - Click **Show** then **Copy**
   - You’ll paste this as the value for `SLACK_SIGNING_SECRET` in Railway

4. **SLACK_APP_TOKEN** (starts with `xapp-`)
   - In the left sidebar: **Basic Information**
   - Under **App-Level Tokens**, find your token (the one with scope `connections:write`)
   - Click **Show** then **Copy** (or create one with scope `connections:write` if you don’t have it)
   - You’ll paste this as the value for `SLACK_APP_TOKEN` in Railway

---

## Step B: Add them in Railway

1. Go to your **Railway project** → click your **service** (the app you deployed from GitHub).

2. Open the **Variables** tab (or **Settings** → **Variables**).

3. Add three variables. You can use **New Variable** for each, or **RAW Editor** and paste all three at once.

   **Option 1 – One by one**

   - Click **New Variable**
   - Name: `SLACK_BOT_TOKEN`  
     Value: paste your `xoxb-...` token  
     Add
   - Name: `SLACK_SIGNING_SECRET`  
     Value: paste your signing secret  
     Add
   - Name: `SLACK_APP_TOKEN`  
     Value: paste your `xapp-...` token  
     Add

   **Option 2 – RAW Editor**

   - Click **RAW Editor** (or **Bulk add**)
   - Paste (replace the placeholders with your real values):

   ```
   SLACK_BOT_TOKEN=xoxb-your-bot-token-here
   SLACK_SIGNING_SECRET=your-signing-secret-here
   SLACK_APP_TOKEN=xapp-your-app-token-here
   ```

4. Save. Railway will redeploy with the new variables. When the deploy finishes, check **Deployments** → **View Logs** for: `Daily Games Slack bot is running.`

---

## Checklist

| Variable name             | Where in Slack                         | Starts with |
|--------------------------|----------------------------------------|-------------|
| `SLACK_BOT_TOKEN`        | OAuth & Permissions → Bot User OAuth Token | `xoxb-`     |
| `SLACK_SIGNING_SECRET`   | Basic Information → Signing Secret     | (no prefix) |
| `SLACK_APP_TOKEN`        | Basic Information → App-Level Tokens  | `xapp-`    |

Do **not** put quotes around the values in Railway. No spaces before or after the `=` in RAW Editor.
