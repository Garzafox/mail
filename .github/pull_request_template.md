## Summary

<!--
Show the change in the smallest useful view: a diff sketch, a tree or a Mermaid diagram.
A pull request that changes convex/ must show the changed flow in a mermaid block.
If the change alters no flow, write this line outside this comment:
no-flow-change: <reason>
-->

Closes #

## Evidence

<!--
A pull request that changes the UI must show an image here.
If the change has no visible effect, write this line outside this comment:
no-visual-change: <reason>
-->

- **Before:**
  **After:**

## Merge danger

**Door:** <!-- one-way or two-way -->

**Blast radius:** <!-- one word -->

## Class and guard

<!--
Bug fixes only. For other changes, delete this section.
Bug class: one name from docs/bug-classes.md, or a new one (add a row to the table).
Guard: the check that makes the class impossible, at the highest level that works:
architecture, types, a lint whose error names the fix, a test, docs.
Name the file of the guard. Show that it fails on this bug.
If no guard is possible, write: none, because <reason>.
-->

**Bug class:**

**Guard:**

## Checklist

- [ ] The pull request closes one issue.
- [ ] A change that adds an endpoint updates `docs/asvs.md`.
- [ ] I added no code comment. A decision goes in an ADR under `docs/adr/`.
- [ ] If a standard changed, I opened a pull request in `Garzafox/project-template` too.
