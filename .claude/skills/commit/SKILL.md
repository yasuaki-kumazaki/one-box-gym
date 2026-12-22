---
name: commit
description: Create a commit for the staged changes in this repo, following the project's conventions. Use when I ask to commit or to write a commit message.
---

# Commit

1. Run `git status` and `git diff --staged`. If nothing is staged, ask what to stage.
2. Safety check: stop and warn me if `.env`, credentials, tokens or large generated
   files are staged.
3. Run `npm run lint`, `npm run typecheck` and `npm test`. If any fail, show the
   errors and stop; don't commit.
4. Write the message in Conventional Commits style:
   - Summary line: `type: what changed` (types: feat, fix, chore, docs, test, refactor),
     imperative mood, max ~70 characters, no period
   - Optional body: 1–3 short lines on why, if it's not obvious
   - Don't mention Claude or AI in the message
5. Show me the message and wait for my OK before running `git commit`.
6. Never push, amend or rebase unless I ask.
