# Security Audit — Nexora Backend

Findings and recommended actions.

1) Secrets in repository
- Check: `backend/.env` currently exists in the workspace. If it contains provider API keys (Resend / OpenAI / Google), treat them as exposed.
- Action: rotate any exposed keys immediately.

2) Remove secrets from Git history
- If secrets were committed, remove them from history using one of:

```powershell
# remove file and stop tracking
git rm --cached backend/.env
git commit -m "Remove backend .env from repository"

# To scrub history (use with care, backup first):
# Install and use git-filter-repo (preferred) or BFG repo cleaner
python -m pip install git-filter-repo
git filter-repo --path backend/.env --invert-paths
```

3) Rotate keys
- Rotate Resend, OpenRouter/OpenAI, Google Maps keys if they existed in `backend/.env`.

4) Prevent future leaks
- Add strong `.gitignore` (ensure `.env` is included).
- Add a `pre-commit` hook to block commits containing `API_KEY`, `SECRET`, `RESEND`, `OPENAI` patterns.
- Add automated secret scanning in CI (e.g., `git-secrets`, TruffleHog`, or GitHub secret scanning).

5) Resend key specific
- If `RESEND_API_KEY` or `Email_Api_key` appear in your files, rotate immediately and remove them from repo and deploy envs that may be compromised.

6) Operational
- Store secrets in a secure secret manager and inject into runtime via the host (Azure Key Vault, AWS Secrets Manager, or platform env variables) — do NOT store in `.env` in source control.

If you want, I can create a `pre-commit` hook and a small repo scanner script to locate likely secrets.
