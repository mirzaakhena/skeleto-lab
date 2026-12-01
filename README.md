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
