# Contributing to MunimJi

Git is enough for the planning phase. The first implementation PR should add the chosen toolchain, setup steps, and a reproducible test command.

## Start a change

```sh
git clone https://github.com/ayushrathore1/MunimJi.git
cd MunimJi
git switch -c docs/offline-speech-options
```

For an existing clone, switch to `main` and run `git pull --ff-only` before creating your branch. Use a short branch name that describes your change.

1. Pick one item from the [roadmap](docs/ROADMAP.md). Describe what a shopkeeper should be able to do.
2. Keep the change small enough to review. For a design decision, list the options, the evidence and the trade-off.
3. Review the staged files with `git diff --cached` and run `git diff --cached --check`. For docs, open the Markdown preview and follow each changed link.
4. Push your branch and open a pull request against `main`. Describe what you verified and what remains untested.

## Safe examples

This is a public repository. Use invented names and balances. Keep real receipts, phone numbers, UPI IDs, voice recordings, database files and signing keys out of Git, screenshots, issues and pull requests.

## Reviewing future app changes

- For ledger changes, show the opening state, the command, and the closing state. Check cancel, duplicate confirmation, and restart.
- For speech changes, include the phone model, OS, language pack, network state, and the exact test phrases. Report recognition errors separately from incorrect saved entries.
- For payment changes, distinguish a recorded payment from verified settlement. Voice alone cannot mark a UPI payment as verified.
