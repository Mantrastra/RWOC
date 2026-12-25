# Backend Git Workflow

Since your `backend` folder is part of a larger monorepo but also needs to sync with the separate `Rwoc_Backend` repository, use the following commands.

## 1. Pushing Changes
To push changes from your local `backend` directory to the `Rwoc_Backend` remote:

```bash
git subtree push --prefix backend rwoc_backend main
```

> **Note:** This command scans your git history to filter out commits related to the `backend` folder. It might take a moment.

## 2. Pulling Changes
If changes were made directly to the `Rwoc_Backend` repo and you need to bring them into your local workspace:

```bash
git subtree pull --prefix backend rwoc_backend main
```
```fghlsk
