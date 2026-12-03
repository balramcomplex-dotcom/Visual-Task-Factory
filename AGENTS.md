# Visual Task Factory development rules

- Implement in small, gated steps. Do not start a dependent step until the current step's checks pass.
- Keep task generation deterministic from a recorded seed.
- Derive gold answers only from structured layout data, never from a model response.
- Keep the first release dependency-free and runnable locally.
- Run the requested tests and report their actual results; do not claim visual verification unless a browser was used.
