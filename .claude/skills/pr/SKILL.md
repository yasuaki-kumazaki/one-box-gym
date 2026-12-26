---
name: pr
description: Prepare a pull request for the current branch. Use when I ask to open or describe a PR.
---

# Pull request

1. Make sure the branch is pushed and checks pass locally (lint, typecheck, test).
2. Write a PR title in Conventional Commits style and a description with:
   - **What**: 2–4 bullet points of what changed
   - **Why**: one or two sentences
   - **How I tested it**: commands run, manual checks in the LINE app
   - **Notes**: follow-ups or known limitations, if any
3. Show it to me first. Create the PR with `gh pr create` only after my OK.
