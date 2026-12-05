# Engineering proof

The cards visualise local automated checks, not footage of the deployed app. `verification/tests.json` is the actual successful Vitest JSON run: **67 passing tests across eight files**. Model/API failure cases are simulated locally.

- `model-router.test.ts`: private task cloud responses are discarded if on-device inference cannot be verified.
- `evidence-gate.test.ts`: a quotation absent from its source is rejected.
- The suite covers privacy, evidence and scoring, including missing evidence.

The family is a dramatised intended outcome using the opening's character drawings.
