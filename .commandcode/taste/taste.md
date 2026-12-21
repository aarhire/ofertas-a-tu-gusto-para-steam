# Taste

## Workflow

- Wants the agent to act as an orchestrator: explore and plan in the current session, then delegate to subagents (exploration, tests/regressions, security/quality reviewers) while keeping edits and integration sequential. Confidence: 0.75
- Wants to be notified whenever a work phase is completed so he can run whatever manual tests he deems appropriate; pushing to GitHub/submitting changes requires his explicit go-ahead after those tests. Confidence: 0.8
- Wants the agent to keep going autonomously through the sub-steps inside a phase and only pause for his go-ahead when moving to the next milestone/phase (e.g. 7.6 → 7.7); do not stop to ask between sub-steps of the same phase. Confidence: 0.7
