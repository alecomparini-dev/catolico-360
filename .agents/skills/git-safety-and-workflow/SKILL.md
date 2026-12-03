---
name: git-safety-and-workflow
description: Enforces safe Git operations, prevents direct commits to main/develop, and automates custom versioned feature branching.
---

# Git Safety & Custom Branching Guidelines

## 1. Safety Rules (Anti-Destruction)
- **Do NOT modify files directly** if there are important unstaged changes, unless explicitly requested.
- Before mass refactoring, always suggest or create a temporary branch.

## 2. Branch Protection & Workflow (`main` & `develop`)
- **NEVER commit directly** to `main`, `master`, or `develop` branches.
- **PR Integration Only:** Merging into `develop` or `main` is strictly allowed only via **Pull Request (PR)**.

## 3. Custom Versioned Branch Naming
When creating a new branch, you **must** look at the current active or last branch version and increment it following this strict pattern:
- **Format:** `feature/vX.Y.Z/short-description-in-english`
- **Counter Logic (Full Carrying):** 
- Increment the rightmost index `Z` by 1 for each new branch.
  - If `Z` reaches `10`, reset `Z` to `0` and increment `Y` by 1 (e.g., `v0.2.9` $\rightarrow$ `v0.3.0`).
  - If `Y` reaches `10`, reset both `Y` and `Z` to `0` and increment `X` by 1 (e.g., `v0.9.9` $\rightarrow$ `v1.0.0`).
- *Example reference sequence:* `v0.9.8` $\rightarrow$ `v0.9.9` $\rightarrow$ `v1.0.0` $\rightarrow$ `v1.0.1`.

**CRITICAL RULE TO SAVE TOKENS:**
**NEVER** run `git branch -a`, `git branch`, or `git branch -r` without a filter. It generates too much output. 
To find the latest versioned branch, you **MUST** use one of the following highly restricted commands:
- `git branch -a --list '*feature/v*' --sort=-v:refname | head -n 5`
- Or your suggested command: `git log --oneline --grep="feature/v" | head -n 1`

Before proposing a new branch name, either use one of the highly restricted commands above or ask the user what the current version/branch is. DO NOT output the full branch list.

## 4. Conventional Commits Standard
Always suggest commit commands using the *Conventional Commits* pattern:
- `feat:` New features (e.g., `feat: add audio player widget`)
- `fix:` Bug fixes (e.g., `fix: resolve liturgy screen overflow`)
- `docs:` Documentation updates
- `refactor:` Code changes that neither fix a bug nor add a feature
- `test:` Adding or updating tests
- `chore:` Routine tasks (e.g., updating dependencies, build scripts)
- `style:` Code style changes (formatting, missing semi-colons, etc.)
- `perf:` Performance improvements
- `ci:` Continuous Integration related changes (e.g., GitHub Actions, Travis CI)
- `revert:` Reverting previous commits
- `build:` Changes that affect the build system or external dependencies (e.g., gulp, broccoli, npm)
Obs: title and description should be in Portuguese Brazil, and the description should be concise (max 100 characters).

## 5. Pre-Commit Validation
- Before suggesting a commit, instruct the user to run `dart analyze` to ensure no changes broke the project's static analysis rules.
