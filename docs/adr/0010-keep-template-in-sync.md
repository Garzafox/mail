# 0010. Keep the template in sync

Status: accepted
Date: 2026-12-01

## Context

Project repos improve their standards over time. A template that does not follow them becomes stale, and the next project starts behind.

## Decision

When a project repo improves a standard, the agent that makes the change also opens a pull request in `Garzafox/project-template`. The pull request closes an issue there. The agent links the two pull requests.

## Consequences

The template changes at the same pace as the best project repo. The owner reviews each template change. Template changes do not flow back to project repos on their own.
