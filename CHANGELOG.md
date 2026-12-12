# Changelog

All notable changes to this project are written down here. Versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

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
