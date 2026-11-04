# Oneboard

Keyboard layout generator plus Oracle, a shape-based CJK input method.

## Layout

- `src/cjk/` — Oracle: `index.ts` (CLI, e.g. `npx tsx index.ts gen-dict`), helpers in `src/cjk/src/`
- `scripts/cjk/` — analysis scripts, run with `npx tsx scripts/cjk/<name>.ts`
- `tests/` — TypeScript tests and page generators, run with `npx tsx tests/<name>.ts`
- `src/web/` — Vite + React site (`npm run dev`)
- `src/generate/` — layout generator (`npm run generate`)
- `outputs/` — generated files; only `outputs/dicts/` is tracked

Type-check the CJK tooling with `npx tsc -p tsconfig.scripts.json`.

## Code style

- Do not write comments in code.
