# skeleto-lab

Experimental sandbox for the plan recorded in `skeleto/TEMUAN.md` section 21: the code is the single source, and a viewer reads markers from it.

A deliberately small library-loan app (3 entities, a few use cases) carries the planned markers. A prototype viewer is built here one view at a time, then moves into `skeleto/explorer`.

- `src/entity`: `Book`, `Member`, `Loan` with `@Entity`, `@State`, `@Ref`.
- `src/usecase`: one use case per actor, with `@UseCase {"actor", "transitions"}`.
- `src/gateway`: `@Gateway {"system"}`.

The display title of anything is the first line of its JSDoc.

## Viewer prototype

`npm run viewer` builds `viewer/out/index.html` and every view it links:

- state map per `@State` type (`state-map.mjs`)
- entities, fields, relations, invariants (`entity-view.mjs`; boxes fold)
- sequence per use case (`sequence-view.mjs`; calls on gateways in written order, branches not followed)
- queue waiting for the owner (`queue-view.mjs`; `// Assumption`, `// Recommendation`, `// TechDebt`, `// Decision`)

`read.mjs` is the only file that knows TypeScript (ts-morph); the views take plain data. Open the output through a local web server, not `file://`.

Diagrams (state map, entity relations) share `wires.mjs`, a port of scenario-explorer's circuit-board wiring. They (and every sequence diagram) fit the frame on load; drag to pan, `+`/`-` or ctrl/cmd + wheel to zoom, `pas` to fit again. A `@State` may declare `"phases": [{"title", "members"}]`; they become the column headers, and without them a column is the distance from the start.

A state can be derived from another: `"derivedFrom": {"state": "LoanStage", "map": {"Borrowed": "OnLoan", ...}}` in its `@State`. Its transitions are computed from the source's, so no use case writes them twice; the sequence page marks them "(turunan)". Entity boxes are ordered by searching for the fewest bridges (every order for a few boxes, neighbour swaps for many), once per set of entities, so folding a box never moves the others.

Inside a use case the sequence page follows the basic control flow read from the code: calls on dependencies, `if`/`else if`/`else` (alt, or opt without an else), `for`/`while` (loop), `throw` (an error arrow back to the actor), `continue`/`break`/early `return` (a small note), `try`/`catch` (a try frame with a failure branch; a try with only a finally is flattened), `switch` (one branch per case, fall-through cases share a branch, the `break` ending a case is not drawn). A comment `// Step: <words>` directly above a statement (other comments such as Decision may sit between, a blank line may not) gives it the words a business reader would use: the label of a frame, a call, or a throw, or a note on the use case's lifeline when the statement calls nothing. The structure always comes from the code, so it cannot go stale; unattached Step comments are reported.

Calls on domain functions (plain top-level functions such as `approve(loan, now)` in an entity file) appear as purple messages to a lifeline named after the entity of that file, ordered so that an inner call comes before the call it is an argument of; the function's JSDoc is the tooltip. A checkbox hides them (a second diagram per use case is rendered for that).

The Sequence entry in the top bar is a menu of every use case grouped by actor, and the page shows one use case at a time (previous/next, a picker, and the filters decide which ones can be picked), so nothing needs a long vertical scroll.

## Published viewer

Every push to `main` builds the viewer from `src/` and publishes it to GitHub Pages (`.github/workflows/pages.yml`): https://mirzaakhena.github.io/skeleto-lab/ . The pages are static and all links are relative, so they also work under a project path.
