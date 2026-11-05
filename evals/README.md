# Evals

Each eval checks that Claude Code, guided by the root `CLAUDE.md`, follows one style rule.

```
npx tsx evals/run.ts                          # all evals, 2 trials per task
npx tsx evals/run.ts --eval typed --trials 3
npx tsx evals/run.ts --eval no-comments --only algorithm --keep
npx tsx evals/run.ts --claudemd path/to/variant.md
```

Every trial copies the repo into a temp git fixture, runs `claude -p <task>`, and inspects only what changed.
A trial passes when it adds no new findings. The score is the share of trials that pass.
Results are written to `evals/<name>/last_result.json`.

| eval              | fails when added code has                                                                |
|-------------------|------------------------------------------------------------------------------------------|
| `no-comments`     | any `//`, `/* */`, JSDoc, or shell `#` comment                                           |
| `typed`           | new `tsc` errors (incl. unused locals), `any`, double casts, `@ts-ignore`, `var`, `==`, unreassigned `let`, or exported functions without return types |
| `readable-lines`  | lines over 120 code points, or more than two statements on one line                     |
| `object-per-line` | a multi-line object or enum with several items on one line                                |

To add an eval, create `evals/<name>/tasks.json` (`[{ "id", "prompt" }]`) and `evals/<name>/check.ts`
exporting `check: Check` from `evals/harness.ts`.
