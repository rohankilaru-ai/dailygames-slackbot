# Push this project to GitHub

Your project is committed locally. One more step to get it on GitHub:

## 1. Create the repo on GitHub

A browser tab should have opened to **GitHub → New repository** with the name `dailygames-slackbot` pre-filled.

- Choose **Public** (or Private if you prefer).
- **Do not** check "Add a README" or ".gitignore" (this project already has them).
- Click **Create repository**.

## 2. Run these commands in your terminal

In the project folder, run (replace `YOUR_GITHUB_USERNAME` with your actual GitHub username):

```bash
cd "/Users/rohankilaru/dailygames slackbot"
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/dailygames-slackbot.git
git push -u origin main
```

If you used a different repo name, use it instead of `dailygames-slackbot` in the URL.

Example: if your username is `rohankilaru`:

```bash
git remote add origin https://github.com/rohankilaru/dailygames-slackbot.git
git push -u origin main
```

After the push succeeds, you can continue with **RAILWAY.md** (Step 2: Deploy from GitHub repo).
