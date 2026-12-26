---
name: vercel-git-author-guard
description: Mandatory Git commit author configuration for all WilliamChai1 GitHub repositories deployed on Vercel Hobby (private repos). Prevents Vercel 'web-flow attempted to deploy a commit ... not a member of the team' deployment blocks by setting git user.name and user.email to WilliamChai1 before every git commit and push.
---
# Vercel Hobby Private-Repo Git Author Guard (`WilliamChai1`)

## Why This Rule Is Mandatory
Fresh cloud VMs default to:
- `user.name = Antigravity`
- `user.email = noreply@github.com`

On GitHub, `noreply@github.com` resolves to GitHub's internal `@web-flow` bot account. Because Vercel Hobby teams only auto-deploy commits authored by the team owner on private repositories, any commit with `noreply@github.com` triggers:
> `web-flow attempted to deploy a commit to William Pharmacist on Vercel through GitHub, but they're not a member of the team.`

## Required Step Before EVERY `git commit` / `git push`
Before creating any commit in any `WilliamChai1/*` repository, ALWAYS run:

```bash
git config user.name "WilliamChai1"
git config user.email "56224026+WilliamChai1@users.noreply.github.com"
```

## Verification Check
After committing and before pushing, verify the author/committer email is NOT `noreply@github.com`:

```bash
git log -1 --format=fuller
```

Expected output MUST show:
- `Author: WilliamChai1 <56224026+WilliamChai1@users.noreply.github.com>`
- `Commit: WilliamChai1 <56224026+WilliamChai1@users.noreply.github.com>`

If a commit was accidentally created with `noreply@github.com` before pushing, fix it immediately with:
```bash
git commit --amend --reset-author --no-edit
```
