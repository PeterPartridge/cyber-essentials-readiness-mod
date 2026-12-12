# Changelog

All notable changes to this project are written down here. Versions follow
[Semantic Versioning](https://semver.org/).

## [0.4.0] - 2026-12-12

### Added

- An **Answer this check** button on every check that fails or is unknown. It
  starts a short interview about that one check: what's recorded now, what has
  changed, then a save of that check alone. Recorded text is passed to Claude as
  data, in a block it cannot break out of.

### Changed

- The interview's ground rules live in one file, `prompts/session/ground-rules.md`,
  shared by the full check and the one-check interview.

## [0.3.0] - 2026-12-12

### Changed

- The pane uses traffic lights. The verdict is RED, AMBER or GREEN, says what
  that means in a sentence and names the one thing to do next. Each control has
  its own light.
- The control drop-downs say how to open and close them, list failing checks
  first, then unknown, then passing, show passing checks more briefly, and end
  with a **Hide** button.
- The auto-fail tiles are headed "Must-pass checks (auto-fails)".

## [0.2.0] - 2026-12-12

### Changed

- The check starts by asking which folder the answers should live in, and the
  mod remembers it for each project in its own store inside Claude's folder.
  Nothing is written to the project folder any more.
- The Word evidence pack and the Markdown report are rebuilt in that folder
  every time an answer is saved, so there's nothing to export. `/ce-export` now
  only writes them again, and no longer writes a copy of the state JSON.
- `/ce-reset` also forgets the folder.
- The interview never stages, commits or pushes anything, and no longer offers
  to edit `.gitignore`.

### Added

- Two tools for Claude: `set_folder` and `save_answers`. `save_answers` merges
  what changed, checks it against the schema and refuses text that looks like a
  secret before anything is written.

### Kept

- Answers already in `.ce-readiness/` in a project are still read until a folder
  is chosen. Attachment paths may be written `evidence/…` or the old
  `.ce-readiness/evidence/…`.

## [0.1.2] - 2026-12-12

### Fixed

- The pane's **Start the check** button did nothing. It now starts the readiness interview.

## [0.1.1] - 2026-12-12

### Fixed

- A command run on Claude's behalf (for example from the desktop app) now answers Claude too. Before, Claude read nothing back and reported that no answer came.

## [0.1.0] - 2026-12-12

### Added

- Rules for Requirements for IT Infrastructure v3.3 (Danzell question set):
  30 checks across the five controls, including the three auto-fails.
- An optional Cyber Essentials Plus overlay (`rules/plus-v3.3.json`), used when
  the state file's `organisation.target` is `ce-plus`.
- The "Cyber Essentials" panel: verdict, auto-fail tiles, controls with
  expandable checks, things worth checking, a renewal timeline and a scope summary.
- A status line, plus toasts when an auto-fail turns to FAIL and when renewal is
  60 or 30 days away.
- Commands: `/ce-check`, `/ce-status`, `/ce-prompts`, `/ce-validate`,
  `/ce-export` and `/ce-reset`.
- Read-only agent prompt templates for firewall rules, Entra MFA, admin roles,
  VM patching, Defender, Intune, IaC repositories and cloud service discovery.
- The Word evidence pack and Markdown report.
- JSON Schemas for the rules and the state file, and CI that runs the tests,
  schema validation and a no-network check.
