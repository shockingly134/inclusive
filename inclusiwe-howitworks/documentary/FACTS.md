# Claims and sources

- Hybrid routing, private on-device boundary and fail-closed source verification: `src/ai/model-router.ts` and its existing tests. Private tasks are not silently sent to cloud when local inference is unverified.
- Exact text quotes and valid media references: `src/core/evidence-gate.ts`. The diagrams explain this mechanism; they are not live result footage.
- Group scoring: `src/core/scoring.ts`. Base components venue55%, journey25%, budget10%, evidence10%. Need tiers critical5, must3, prefer1.2. Critical barriers reduce fit; evidence recency affects weight.
- Needs×sources matrix: illustrative cells, explicitly labelled; not a venue's actual evidence result.
- Local automated checks in final20seconds: actual67-pass report retained in `inclusiwe-ending/verification/tests.json`.
- Footage: real localhost recording documented in `../documentary-demo/capture-manifest.json`; member quick-add visibly changes displayed venue scores; vet pipeline advances; review composer exposes optional aspect/media controls. Cloud result did not finish during capture. No mocks, fabricated outcomes or submitted community reviews.
- Family photograph: original illustrated intended outcome, not a customer testimonial.
