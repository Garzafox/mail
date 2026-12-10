# Runbook: ARCO requests

Status: DRAFT FOR COUNSEL. A lawyer must review this text before use. This file is not legal advice.

ARCO means access, rectification, cancellation and opposition. These are the rights of a person over their personal data under Mexican data protection law. Counsel must confirm the current law, the deadlines and the authority.

## Before the first request

1. List each kind of personal data the project holds. Keep the list in this repo.
2. Name the person who receives requests. Put the contact in the privacy notice.
3. Build an export function and an erasure function. Add tests for both.

## Steps for a request

1. Record the date the request arrived. Open an issue with the label `arco`. Do not put personal data in the issue.
2. Verify the identity of the requester. Use a method that counsel approves.
3. Find the data of the person. Use the inventory.
4. Do the request.
   1. Access: export the data in a readable format and send it by a safe channel.
   2. Rectification: correct the data and keep an audit row without personal data.
   3. Cancellation: erase the data. Keep only what the law requires. Write down what you kept and why.
   4. Opposition: stop the processing the person objects to.
5. Answer the requester within the deadline that counsel gives. Record the date of the answer.
6. Close the issue.

## Open questions for counsel

1. What is the legal deadline to answer and to act?
2. Which identity checks are enough?
3. Which data must the project keep after a cancellation?
4. Who is the authority now in charge, and how does the project report to it?
