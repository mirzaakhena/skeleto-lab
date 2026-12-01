# skeleto-lab

Experimental sandbox for the plan recorded in `skeleto/TEMUAN.md` section 21: the code is the single source, and a viewer reads markers from it.

A deliberately small library-loan app (3 entities, a few use cases) carries the planned markers. A prototype viewer is built here one view at a time, then moves into `skeleto/explorer`.

- `src/entity`: `Book`, `Member`, `Loan` with `@Entity`, `@State`, `@Ref`.
- `src/usecase`: one use case per actor, with `@UseCase {"actor", "transitions"}`.
- `src/gateway`: `@Gateway {"system"}`.

The display title of anything is the first line of its JSDoc.
