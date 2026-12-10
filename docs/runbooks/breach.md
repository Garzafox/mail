# Runbook: data breach

Status: DRAFT FOR COUNSEL. A lawyer must review this text before use. This file is not legal advice.

A breach is any loss, theft, damage or unauthorized access of personal data. Counsel must confirm the duty to notify the people and the authority, and the deadlines.

## Steps

1. Contain.
   1. Turn off the affected feature with its kill switch.
   2. Rotate each secret that may be exposed. Rotate before you remove the secret from the history.
   3. Block the access path.
2. Record. Write the time you learned of the breach, what you saw, and who knows. Keep the notes outside the affected system.
3. Assess. Find which data, which people and how many are affected. Use the wide events and the access logs.
4. Call counsel. Ask whether the law requires a notice.
5. Notify the client, then the affected people and the authority if counsel says so. Use plain words. State what happened, which data, what the people can do, and who to call.
6. Fix the cause. Open an issue. Add a test that would have caught it.
7. Review. Write an ADR if the fix changes a standard. Update `STANDARDS.md` in this template when the lesson applies to all projects.

## Open questions for counsel

1. Which breaches need a notice, and to whom?
2. What is the deadline?
3. What must the notice contain?
