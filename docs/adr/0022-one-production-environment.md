# 0022. One production environment

Status: superseded in part by 0032 (two environments: staging and production)
Date: 2026-12-10

## Context

The mail app has one user and no client data. A staging environment needs a second host app, a second Convex deployment and a second set of secrets. That adds cost and work.

## Decision

The project has one environment: production. `main` deploys to production after green CI. The project has no `staging` branch and no `production` branch. The rulesets protect `main` only.

## Consequences

Release and staging axes of `STANDARDS.md` that need a second environment are skipped, with this record as the reason. A kill switch flag and a rollback runbook limit the risk of a bad deploy. The `guard-main` hook still blocks `staging` and `production` names. This is harmless.
