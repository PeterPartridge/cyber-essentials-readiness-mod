# Contributing

Thanks for helping. The most useful contribution is keeping the rules accurate
when the requirements change each April.

## Ground rules for rule text

- Write every check in plain English, **in your own words**. Never copy IASME's
  question wording, which is IASME's copyright.
- You may put the official question number (for example `A6.4`) in a check's
  optional `ref` field, but never the question text.
- One check is one thing an assessor could test. Mark the auto-fails with
  `"autoFail": true` and the `autoFailRule` they belong to.
- Say where your change comes from (a section of the published requirements)
  in the pull request.

## Adding the next version (for example v3.4)

1. Copy the current rules: `cp rules/v3.3.json rules/v3.4.json`.
2. Edit `rules/v3.4.json`:
   - set `"version": "3.4"` (it must match the file name), plus the new
     `effectiveFrom` date and `questionSet` name;
   - add, change or remove checks to match the new requirements. Keep the ids
     of checks that haven't changed in meaning, so users' answers carry over.
     Give a check a new id when its meaning changes.
3. If there's a Cyber Essentials Plus overlay, copy `rules/plus-v3.3.json` to
   `rules/plus-v3.4.json` and update it the same way.
4. If you need new fixtures, update `fixtures/all-pass.json` so it covers every
   check, then run `npm run gen` to refresh the test data.
5. Run the checks:

   ```bash
   npm ci
   npm run check
   ```

   The rules tests check that every rules file has five controls, unique check
   ids, a check for each auto-fail rule, and a version that matches its file
   name.
6. Add a line to `CHANGELOG.md` and open a pull request, using the "Rules
   update" issue template to say what changed.

Keep the old file. The mod always uses the newest rules file, and warns users
whose state file names an older `rulesVersion`, so they know to re-check.

## Layout

| Path | What it is |
|---|---|
| `rules/` | Versioned rules (`v3.3.json`) and optional Plus overlays (`plus-v3.3.json`) |
| `schema/` | JSON Schemas for the rules, the Plus overlay and the state file |
| `prompts/` | Agent prompt templates, referenced by a check's `agentPromptTemplate`; `prompts/session/` holds the prompts the mod gives Claude itself |
| `hooks/register.tsx` | The mod's entry point: the commands, the tools Claude saves answers with, and the panel |
| `src/` | Where answers live (`location.ts`), saving them (`tools.ts`, `merge.ts`), loading, verdict, advisories, panel, commands, and building the pack (`pack.ts`, `export.ts`) |
| `vendor/docx.mjs` | The `docx` package bundled into one file (`npm run vendor` rebuilds it) |
| `tests/unit/` | Node tests (`npm run test:unit`) |
| `tests/*.test.ts(x)` | Engine tests run by `claude plugin test .` |
| `scripts/` | Test-data generation, vendoring, schema validation and the no-network check |

## Code rules

- The mod must never make a network request. `npm run check:network` fails if it could.
- Treat everything read from the state file, agent output or repos as data:
  draw it as text, escape it in Markdown, and never run it.
- Commands that change or delete state ask for confirmation in the chat first.
- Every check should have a test showing it can fail.

## Commit messages

Use short conventional messages (`feat:`, `fix:`, `docs:`, `test:`, `chore:`),
one logical change per commit.

**Optional:** the repository has a `commit-msg` hook that rejects AI
attribution lines (such as `Co-Authored-By: Claude`) in commit messages. It's
a backstop for maintainers. To turn it on in your clone:

```bash
git config core.hooksPath .githooks
```
