# Postmortem: <short title>

Date: YYYY-MM-DD
Status: draft | reviewed
Issue: #<n>

## Summary

Write two or three sentences. Say what failed, for how long, and how it ended.

## Impact

| Item           | Value |
| -------------- | ----- |
| Users affected |       |
| Data affected  |       |
| Duration (UTC) |       |
| Detected by    |       |

## Timeline

All times are UTC.

| Time (UTC) | Event |
| ---------- | ----- |
|            |       |

## Root cause

Describe the cause in plain words. Name the system, not a person.

```mermaid
flowchart LR
  A[Change] --> B[Condition]
  B --> C[Failure]
  C --> D[Impact]
```

## Why we did not find it before production

1. Which check should have caught it?
2. Why did that check not run, or why did it pass?
3. Which environment differed from production?

## Recovery

1. Write each step that restored service. Use command form.
2. Add the commands. Do not print secrets.

## What went well

1. Write the things that helped.

## Action items

Each item has one issue.

| Action | Type (prevent, detect, recover) | Issue | Owner |
| ------ | ------------------------------- | ----- | ----- |
|        |                                 | #     |       |
