# 0012. One wide event for each unit of work

Status: accepted
Date: 2026-12-02

## Context

Many log lines for one request are hard to search and join. One event with all fields answers more questions.

Two sources describe the pattern:

- "Logging Sucks - Your Logs Are Lying To You" by Boris Tane: https://loggingsucks.com
- "Fast and flexible observability with canonical log lines" by Brandur Leach, Stripe: https://stripe.com/blog/canonical-log-lines

A Convex query runs again on every data change. One event for each run is noise and cost.

## Decision

Each Convex mutation and each action emits exactly one wide event (`convex/lib/wideEvent.ts`). A query does not emit one. The event holds all fields of the unit of work. The scrubber hides sensitive keys and emails.

## Consequences

One event answers a question about one unit of work. A new mutation or action must emit its event. A project can enforce this with a test scan and an allow-list that only gets shorter. Skip dashboards and tracing until a project needs them.
