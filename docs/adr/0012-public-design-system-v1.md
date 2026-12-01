# ADR-0012: Lock public design system v1 (paper + deep teal)

- **Status:** Accepted
- **Date:** 2026-12-01

## Context
The home page went through several rounds of redesign:
1. Dark navy.
2. Light paper with navy bands.
3. Paper with navy and teal bands.
4. Paper and teal only.
5. A trial of the logo red as a text accent, which was reverted.
6. A graph-paper grid, first behind everything and then in the side margins only.

The owner approved the final result and asked for it to become the palette for every public page. Without a written, enforced spec, each page redesign would re-open these choices and the pages would drift apart.

## Decision
Lock **public design system v1** as specified in [06-design.md → Public design system v1](../06-design.md#public-design-system-v1-locked):
- Three surfaces only: paper (`.theme-light`), light grey (`bg-muted`) and deep teal (`.theme-teal`). The navbar and footer are teal.
- Teal is the only brand colour. Red is for errors only.
- `bg-grid` appears only in the side margins.
- Bricolage Grotesque headings, Inter body text and JetBrains Mono details.
- Every public page is built from `components/site/`: `PublicPage`, `Section tone`, `SectionHeading`, `Reveal` and `Wordmark`.
- The tokens in `app/globals.css` carry a LOCKED banner.

Changing a value, adding a surface or reintroducing a rejected option needs the owner's approval and a new ADR that supersedes this one.

## Consequences
- ✅ Public pages look consistent, and redesigning one is a matter of composing existing blocks.
- ✅ Rejected options (navy bands, red text accent) are recorded, so they aren't proposed again.
- ⚠️ Legacy public pages stay dark until each one is moved onto the system. The teal navbar and footer already apply everywhere.
- ⚠️ The dashboards are out of scope; they keep their own area rules.

## Alternatives considered
- **Leave it as guidance only:** too easy to drift, as the redesign history shows.
- **Navy bands or a red text accent:** both tried and rejected by the owner.
