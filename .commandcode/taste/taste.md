# Taste

## Workflow

- Wants the agent to act as an orchestrator: explore and plan in the current session, then delegate to subagents (exploration, tests/regressions, security/quality reviewers) while keeping edits and integration sequential. Confidence: 0.75
- Wants to be notified whenever a work phase is completed so he can run whatever manual tests he deems appropriate; pushing to GitHub/submitting changes requires his explicit go-ahead after those tests. Confidence: 0.8
- Wants the agent to keep going autonomously through the sub-steps inside a phase and only pause for his go-ahead when moving to the next milestone/phase (e.g. 7.6 → 7.7); do not stop to ask between sub-steps of the same phase. Confidence: 0.7

## Design

- Prefers new graphic assets (sprites, illustrations, decorative elements) to be recolored to match the page's existing color palette (grays-blues, mint greens, gold and coral accents, dark background) instead of using their own independent colors. Confidence: 0.7

## Versioning

- Expects the extension's version to be bumped and kept in sync everywhere (manifest.json version shown next to the extension name in Chromium, page footer, docs and tests) whenever work reaches a new milestone; leaving it at an old number like 6.9 after reloading is treated as a defect; the manifest should declare the version of the milestone he is actually using. Confidence: 0.75
