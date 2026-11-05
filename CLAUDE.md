# Oneboard

Keyboard layout generator plus Oracle, a shape-based CJK input method.

## Layout

- `src/cjk/` — Oracle: `index.ts` (CLI, e.g. `npx tsx index.ts gen-dict`), helpers alongside it
- `scripts/cjk/` — analysis scripts, run with `npx tsx scripts/cjk/<name>.ts`
- `tests/` — TypeScript tests and page generators, run with `npx tsx tests/<name>.ts`
- `src/web/` — Vite + React site (`npm run dev`)
- `src/generate/` — layout generator (`npm run generate`)
- `outputs/` — generated files; only `outputs/dicts/` is tracked

Type-check the CJK tooling with `npx tsc -p tsconfig.scripts.json`.

## Code style

- Never write comments in code (no `//`, `/* */`, JSDoc, or `#` in shell). Make code self-explanatory through naming instead.
- TypeScript must be well-typed and idiomatic:
  - No `any`, no `as unknown as` double casts, no `@ts-ignore`/`@ts-expect-error`. Use `unknown` plus narrowing, generics, or type guards.
  - Exported functions declare their return type.
  - `const` by default; `let` only when reassigned. Never `var`. Use `===`/`!==`.
- Keep lines short and readable: at most 120 characters, and at most two statements per line.
  - Break long template strings by building the message from named parts or several shorter strings.
  - Break long arrays, objects, argument lists and conditions across lines.
- One item per line in multi-line objects and enums. If an object or enum spans more than one line, every property
  or member goes on its own line; never pack several `key: value` pairs onto one line. Short objects may stay on a single
  line.
  - When editing an existing object that packs several items per line, reformat it to one item per line rather than
    matching the packed style.
