# Inkubasi — job & client leads

English | [Bahasa Indonesia](README.id.md)

A daily report of freelance and remote job leads, **collected automatically**
(no AI) from public feeds: Remote OK, Remotive, The Muse, Arbeitnow,
We Work Remotely, Hacker News "Who is hiring", and Reddit r/forhire.
Each post gets a keyword score (skill match +3, remote +2, payment amount +2,
freelance terms +1); posts scoring 4 or more are kept, top 20 shown.

- **Schedule**: GitHub Actions on GitHub-hosted runners only, once a day at
  07:00 WIB (00:00 UTC; GitHub may delay it by a few minutes). No AI requests.
- **Latest report**: [`reports/LATEST.md`](reports/LATEST.md). Each commit is
  one run; git keeps the history, so files do not pile up.
- **Source status**: always listed at the bottom of the report, so a feed that
  keeps failing is easy to spot.

Built once, runs on its own. Upkeep: check the source status weekly; if a feed
changes, fix [`bin/incubate.mjs`](bin/incubate.mjs).

Run it locally (Node.js 20+, no dependencies):

```bash
node bin/incubate.mjs --out reports/LATEST.md
```

Security: see [SECURITY.md](SECURITY.md).
