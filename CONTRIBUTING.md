# Contributing to stavka

The fleet contributor guide lives in the standards repo and applies here
unchanged:
[standards/templates/CONTRIBUTING.md](https://github.com/leftcoastgames/standards/blob/main/templates/CONTRIBUTING.md).

Short version: read `docs/instructions.md` first (human-directed,
AI-implemented), ride a feature branch, keep `npm run check` green, use
conventional commits, no secrets.

Repo specifics:

- **Stack**: TypeScript on Node 24+ (`type: module`, erasable syntax only,
  caret-pinned devDependencies). Node runs the sources directly — there is
  no build step; `tsc --noEmit` is the type court.
- **The gate**: `npm run check` — typecheck, the 235-test battery, and the
  gate announcements (`docs/instructions.md` declares the manifest).
- **Determinism law**: the simulation is integer-only and wall-clock-free;
  `tests/discipline.test.ts` audits the sources. Never introduce floats,
  `Math.random`, `Date.now`, or hash-map iteration in the resolution path.
- **Core purity**: `src/core/`, `src/data/` and `src/scenarios/` never
  import Node builtins — only `src/run/` (the harness layer) touches the
  host, so the engine stays portable to any future presentation.
