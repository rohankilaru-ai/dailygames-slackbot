# Deploy the bot on Railway (step-by-step)

Get the Slack bot running 24/7 on Railway in a few minutes.

---

## Before you start

You need:

1. **A Slack app** with the bot set up and these three values (from [api.slack.com/apps](https://api.slack.com/apps) → your app):
   - **Bot User OAuth Token** (starts with `xoxb-`)
   - **Signing Secret** (under “Basic Information”)
   - **App-Level Token** (starts with `xapp-`), with scope `connections:write` (for Socket Mode)

2. **Your bot code on GitHub.** If it’s only on your computer, push it first (see below).

---

## Step 1: Put the project on GitHub (if you haven’t yet)

1. Create a new repo on [github.com](https://github.com) (e.g. `dailygames-slackbot`). Don’t add a README if the folder already has one.

2. In your project folder on your computer, run:

   ```bash
   cd "/Users/rohankilaru/dailygames slackbot"
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/dailygames-slackbot.git
   git push -u origin main
   ```
   Replace `YOUR_USERNAME` and `dailygames-slackbot` with your GitHub username and repo name.

   If the folder name has a space (e.g. `dailygames slackbot`), the path in the `cd` command is correct as shown. Otherwise adjust the path.

---

## Step 2: Sign up and create a project on Railway

1. Go to **[railway.app](https://railway.app)** and click **“Login”** or **“Start a New Project”**.

2. Sign in with **GitHub** (so Railway can see your repos).

3. Click **“New Project”**.

4. Choose **“Deploy from GitHub repo”**.

5. If asked to install the Railway GitHub app, approve access to the repo (or “All repos” if you prefer).

6. Select your **dailygames-slackbot** repo (or whatever you named it).

7. Railway will create a project and start a **service** from that repo. It may ask “What do you want to deploy?” — pick **this repo** if there are multiple options.

---

## Step 3: Add your Slack tokens (Variables)

1. In the Railway project, click the **service** (the box that represents your app).

2. Open the **“Variables”** tab (or **“Settings”** → **Variables**).

3. Click **“New Variable”** or **“Add variable”** / **“RAW Editor”** and add these three (use your real values from the Slack app):

   | Variable name          | Value (your real token) |
   |------------------------|-------------------------|
   | `SLACK_BOT_TOKEN`      | `xoxb-...` (Bot User OAuth Token) |
   | `SLACK_SIGNING_SECRET` | Your Signing Secret |
   | `SLACK_APP_TOKEN`      | `xapp-...` (App-Level Token) |

   You can add them one by one, or in **RAW Editor** paste:

   ```
   SLACK_BOT_TOKEN=xoxb-your-actual-bot-token
   SLACK_SIGNING_SECRET=your-actual-signing-secret
   SLACK_APP_TOKEN=xapp-your-actual-app-token
   ```

4. **Daily posts on Railway:** The list of “channels I was invited to” does *not* persist across deploys (the app’s data file is reset). So for “post today” and the 3 AM daily run to work, add:
   - **Variable:** `DAILY_GAMES_CHANNEL_ID`
   - **Value:** One channel ID, or several comma‑separated (e.g. `C01234ABCD` or `C111,C222,C333`). In Slack: right‑click the channel → **View channel details** → copy the **Channel ID**.

5. Save. Railway will **redeploy** the service when you change variables.

---

## Step 4: Deploy and check logs

1. If a deploy didn’t start automatically, open the **“Deployments”** tab and click **“Deploy”** or the **three dots** on the latest deployment → **Redeploy**.

2. Wait for the build to finish (status “Success” or “Active”).

3. Open the **“Deployments”** tab, click the **latest deployment**, then open **“View Logs”** (or the **logs** icon). You should see something like:
   ```text
   Daily Games Slack bot is running.
   ```

4. If you see errors about tokens or “invalid_auth”, double-check the three variables (no extra spaces, full token values).

---

## Step 5: Test the bot in Slack

1. In your Slack workspace, invite the bot to a channel: type `/invite @YourBotName` in the channel (the name you gave the Slack app).

2. In that channel, send: `@YourBotName help`  
   You should get a reply with the help message (or an ephemeral message only you see).

3. If it responds, the bot is running on Railway and will stay on 24/7. Your computer can be off.

---

## Optional: Use the Dockerfile

The repo includes a **Dockerfile**. Railway can use it automatically. If you want to force using it:

- In the service → **Settings** → **Build**, you can set **Dockerfile path** to `Dockerfile` (or leave defaults; Railway often detects it).

No need to open a port or set a “web” command — the bot uses Socket Mode and doesn’t listen on HTTP.

---

## Troubleshooting

| Problem | What to do |
|--------|-------------|
| Build fails | Check the **Deployments** tab and build logs. Ensure `package.json` and `src/app.js` are in the repo and that the root is the repo root. |
| “Invalid token” or “not_authed” in logs | Re-copy each token from the Slack app (OAuth & Permissions for bot token, Basic Information for signing secret, Socket Mode for app token). No quotes in Variables. |
| Bot doesn’t respond in Slack | Confirm the bot is **invited to the channel** (`/invite @BotName`). Check Railway logs for errors. |
| Redeploy to pick up code changes | Push to the same branch (e.g. `main`); Railway will redeploy. Or trigger a manual redeploy from the Deployments tab. |

---

## Summary

1. Push the project to GitHub.  
2. Railway → New Project → Deploy from GitHub repo → choose the repo.  
3. Service → Variables → add `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_APP_TOKEN`.  
4. Wait for deploy, check logs for “Daily Games Slack bot is running.”  
5. In Slack, invite the bot to a channel and run `@BotName help`.

After that, the bot runs on Railway 24/7; you don’t need your computer on.
