# bin/ — incubator engine

- `incubate.mjs` collects public job feeds (Remote OK, Remotive, The Muse,
  Arbeitnow, We Work Remotely, Hiring @ HN, r/forhire) → dedup → keyword
  score → writes a Markdown report. Usage: `node bin/incubate.mjs --out <path>`.

Change `incubate.mjs` through a pull request; the report is rewritten by the `incubate` workflow.
