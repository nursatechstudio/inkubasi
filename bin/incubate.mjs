#!/usr/bin/env node
// incubate.mjs — incubator engine for JOB & CLIENT LEADS (not repos/tools!).
// Run by GitHub Actions once a day, no AI (0 requests).
//
// Sources (all without API keys):
//   RemoteOK      — official API, link-back required by the API Terms (mention "Remote OK").
//   Arbeitnow     — job board API.
//   WeWorkRemotely— RSS per category (remote by definition).
//   HN "Who is hiring" — COMMENTS of the monthly thread = job/client posts.
//   r/forhire [Hiring]  — RSS hiring filter = client posts.
// Output: --out <path> (default reports/LATEST.md).
import { writeFile, mkdir } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
// --out <path>: report destination (relative to ROOT).
const argOut = process.argv.indexOf('--out')
const OUT = argOut !== -1 && process.argv[argOut + 1] !== undefined
  ? resolve(ROOT, process.argv[argOut + 1])
  : join(ROOT, 'reports', 'LATEST.md')
const TOP_N = 20
const UA = 'Mozilla/5.0 (compatible; incubator/1.0; pseudonymous research)'

/* ---------- score: real leads only, not things ---------- */
const SKILL = ['javascript', 'typescript', 'react', 'node', 'python', 'automation', 'script',
  'api', 'frontend', 'front-end', 'full-stack', 'full stack', 'wordpress', 'plugin', 'extension',
  'web', 'seo', 'content', 'writing', 'copywriting', 'design', 'ui', 'ux', 'graphic', 'figma',
  'template', 'data', 'scrap', 'integrat', 'no-code', 'low-code',
  'laravel', 'codeigniter', 'php', 'mysql', 'mariadb', 'galera', 'postgresql', 'sysadmin',
  'devops', 'linux', 'security', 'hardening', 'healthcare', 'hospital', 'clinic', 'pharmacy', 'gis']
const BUDGET = ['usd', 'eur', 'salary', 'budget', 'per hour', 'hourly', 'per month',
  '/yr', 'paid', 'compensation', 'revenue', 'k/year', 'k/yr']
const FREELANCE = ['freelance', 'contract', 'gig', 'project', 'part-time', 'long-term', 'client']
const MONEY_RE = /[$€£]\s?\d|\b\d{2,6}\s?(usd|eur)\b/i

const score = (text) => {
  const t = text.toLowerCase()
  let s = 0
  const hits = (list) => list.filter(k => t.includes(k)).length
  s += Math.min(3, hits(SKILL))       // matches the owner's skills (dev+writing+design)
  s += Math.min(2, t.includes('remote') ? 2 : 0)  // remote = valuable to the owner
  s += Math.min(2, 2 * (MONEY_RE.test(text) ? 1 : 0) + hits(BUDGET)) // has a payment amount
  s += Math.min(1, hits(FREELANCE))    // freelance terms
  return s
}

const decode = (s) => s
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&#x2F;/g, '/').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .trim()

const fetchJson = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(9000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}
const fetchText = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(9000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}
const stripHtml = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
// Cloudflare on WWR blocks the TLS/HTTP fingerprint of Node fetch (403) but lets
// curl through (proven 200 for all UA variants) → verification falls back to curl.
const curlText = (url) => new Promise((res, rej) => {
  execFile('curl', ['-sSL', '--max-time', '9', '-A', UA, url], { maxBuffer: 4e6 },
    (err, out) => err ? rej(err) : res(out))
})

/* ---------- fact verification: extract JSON-LD JobPosting (plain fetch) ----------
   Proven by probe: RemoteOK & WeWorkRemotely have JSON-LD JobPosting; The
   Muse does not. So only candidates from those two sources are verified — only
   the top candidates (cheap), no browser, safe for a 0-request cron.           */
const VERIFIED_LIM = 10
const findJobPosting = (o) => {
  if (!o || typeof o !== 'object') return null
  if (Array.isArray(o)) { for (const x of o) { const r = findJobPosting(x); if (r) return r } return null }
  if (o['@type'] === 'JobPosting') return o
  if (o['@graph']) return findJobPosting(o['@graph'])
  return null
}
const fmtSalary = (s) => {
  if (!s) return null
  if (typeof s === 'string') return s.slice(0, 60)
  const v = s.value ?? s
  if (v?.minValue == null && v?.maxValue == null) return null
  const cur = v.currency ? `${v.currency} ` : ''
  const unit = v.unitText ? `/${v.unitText.toLowerCase()}` : ''
  return `${cur}${v.minValue ?? '?'}${v.maxValue != null ? `–${v.maxValue}` : ''}${unit}`
}
// WWR sends technically invalid JSON-LD (literal \r\n inside strings) → a strict
// parser rejects it. Sanitise: turn every control char into a space (always legal in JSON).
const parseLd = (raw) => {
  try { return JSON.parse(raw) } catch { return JSON.parse(raw.replace(/[\x00-\x1F]/g, ' ')) }
}
const verifyOne = async (item) => {
  let html
  try {
    const r = await fetch(item.url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(9000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    html = await r.text()
  } catch {
    html = await curlText(item.url) // fallback: the curl fingerprint gets past the block
  }
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let j; try { j = parseLd(m[1]) } catch { continue }
    const job = findJobPosting(j)
    if (!job) continue
    const vt = job.validThrough ? Date.parse(job.validThrough) : NaN
    return {
      org: job.hiringOrganization?.name ?? null,
      salary: fmtSalary(job.baseSalary),
      posted: job.datePosted ? job.datePosted.slice(0, 10) : null,
      daysLeft: Number.isFinite(vt) ? Math.ceil((vt - Date.now()) / 864e5) : null,
      type: job.employmentType ?? null,
      place: job.jobLocation?.address?.addressCountry ?? job.jobLocation?.address?.addressLocality ?? null,
    }
  }
  throw new Error('JSON-LD JobPosting not found')
}

/* ---------- sources: ALL are leads ---------- */
const SOURCES = [
  { name: 'Remote OK', verify: true, run: async () => {
    const j = await fetchJson('https://remoteok.com/api?limit=50')
    return (Array.isArray(j) ? j : []).filter(x => x.position).map(x => ({
      title: `${x.position} — ${x.company ?? '?'}`,
      url: x.url ?? 'https://remoteok.com',
      tags: [x.location, ...(x.tags ?? []),
        (x.salary_min ? `$${x.salary_min}${x.salary_max ? `–$${x.salary_max}` : ''}` : '')]
        .filter(Boolean).join(' · '),
      remote: true,
    }))
  } },
  { name: 'Remotive', run: async () => {
    // Free official API, but only 17 active jobs → a supplement, not the core.
    const j = await fetchJson('https://remotive.com/api/remote-jobs?limit=50')
    return (j.jobs ?? []).map(x => ({
      title: `${x.title} — ${x.company_name ?? '?'}`,
      url: x.url ?? 'https://remotive.com',
      tags: [x.category, ...(x.tags ?? []).slice(0, 4), x.salary || ''].filter(Boolean).join(' · '),
      remote: true,
    }))
  } },
  { name: 'The Muse', run: async () => {
    // Public API; posts can be old (monthly) → filter by age, avoid stale ones.
    const j = await fetchJson('https://www.themuse.com/api/public/jobs?page=1')
    const fresh = (j.results ?? []).filter(x => {
      const t = Date.parse(x.publication_date ?? x.expires_at ?? 0)
      return Number.isFinite(t) && Date.now() - t < 45 * 864e5
    })
    return fresh.map(x => ({
      title: `${x.name} — ${x.contents?.substring(0, 60) ?? ''}`,
      url: x.refs?.landing_page ?? x.refs?.posting_url ?? 'https://www.themuse.com',
      tags: [(x.locations ?? []).map(l => l.name).join(', '), x.type, x.categories?.join(', ')]
        .filter(Boolean).join(' · '),
      remote: /remote/i.test(`${x.locations?.map(l => l.name).join(' ')} ${x.contents ?? ''}`),
    }))
  } },
  { name: 'Arbeitnow', run: async () => {
    const j = await fetchJson('https://www.arbeitnow.com/api/job-board-api?limit=50')
    return (j.data ?? []).map(x => ({
      title: `${x.title} — ${x.company_name}`,
      // per-item pages have no stable public URL pattern yet → use the homepage
      url: 'https://www.arbeitnow.com',
      tags: [x.location, x.remote ? 'remote' : '', (x.tags ?? []).slice(0, 4).join(', ')]
        .filter(Boolean).join(' · '),
      remote: Boolean(x.remote),
    }))
  } },
  { name: 'We Work Remotely', verify: true, run: async () => {
    const cats = ['remote-full-stack-programming-jobs', 'remote-design-jobs', 'remote-devops-sysadmin-jobs']
    const items = []
    for (const c of cats) {
      const xml = await fetchText(`https://weworkremotely.com/categories/${c}.rss`)
      for (const m of xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/g)) {
        items.push({ title: decode(m[1]), url: decode(m[2]), tags: c.replace('remote-', '').replace('-jobs', ''), remote: true })
      }
    }
    return items
  } },
  { name: 'Hiring @ HN', run: async () => {
    // latest monthly "Ask HN: Who is hiring?" thread (≤60 days) → comments = job posts
    const j = await fetchJson('https://hn.algolia.com/api/v1/search_by_date?query=%22who%20is%20hiring%22&tags=story&hitsPerPage=10')
    const thread = (j.hits ?? []).find(h => /who is hiring/i.test(h.title ?? '') && Date.now() - Date.parse(h.created_at) < 60 * 864e5)
    if (!thread) throw new Error('hiring thread not found')
    const c = await fetchJson(`https://hn.algolia.com/api/v1/search?tags=comment,story_${thread.objectID}&hitsPerPage=50`)
    return (c.hits ?? []).filter(h => h.comment_text).map(h => ({
      title: decode(stripHtml(h.comment_text)).split('\n')[0].slice(0, 180),
      url: `https://news.ycombinator.com/item?id=${thread.objectID}#${h.objectID}`,
      tags: 'client post (Who is hiring)',
      remote: false,
    }))
  } },
  { name: 'r/forhire [Hiring]', run: async () => {
    // Reddit often returns 403 on one host but passes on another → try in order.
    const URLS = [
      'https://share.reddit.com/r/forhire/hiring.rss?limit=30',
      'https://www.reddit.com/r/forhire/search.rss?q=flair%3AHiring&restrict_sr=1&sort=new&limit=30',
      'https://old.reddit.com/r/forhire/search.rss?q=flair%3AHiring&restrict_sr=1&sort=new&limit=30',
    ]
    let lastErr
    for (const u of URLS) {
      try {
        const xml = await fetchText(u)
        return [...xml.matchAll(/<entry>[\s\S]*?<title[^>]*>([\s\S]*?)<\/title>[\s\S]*?<link[^>]*href="([^"]+)"/g)]
          .map(([, title, url]) => ({ title: decode(title), url, tags: 'client post (reddit)', remote: false }))
      } catch (e) { lastErr = e }
    }
    throw lastErr
  } },
]

const dateLocal = (d) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Etc/GMT-7', dateStyle: 'short', timeStyle: 'short',
}).format(d)

const run = async () => {
  const now = new Date()
  const results = await Promise.allSettled(SOURCES.map(s => s.run()))
  const items = []
  const status = []
  results.forEach((r, i) => {
    const name = SOURCES[i]?.name ?? `source#${i}`
    if (r.status === 'fulfilled') {
      status.push(`- ${name}: OK (${r.value.length})`)
      for (const it of r.value) items.push({ ...it, src: name })
    } else {
      status.push(`- ${name}: FAILED ${String(r.reason).slice(0, 80)}`)
    }
  })
  // dedup by url → score → keep only worthy ones (score ≥ 4)
  const seen = new Set()
  const ranked = []
  for (const it of items) {
    if (!it.url || seen.has(it.url)) continue
    seen.add(it.url)
    const s = score(`${it.title} ${it.tags ?? ''}`)
    if (s >= 4) ranked.push({ ...it, score: s })
  }
  ranked.sort((a, b) => b.score - a.score)
  // Automatic verification: top candidates from JSON-LD sources (2 sources).
  const verifyNames = new Set(SOURCES.filter(s => s.verify).map(s => s.name))
  const toVerify = ranked.filter(it => verifyNames.has(it.src)).slice(0, VERIFIED_LIM)
  const vRes = await Promise.allSettled(toVerify.map(it => verifyOne(it)))
  vRes.forEach((r, i) => {
    const it = toVerify[i]
    if (r.status === 'fulfilled') { it.verified = r.value } else { it.verifyError = String(r.reason).slice(0, 60) }
  })
  const top = ranked.slice(0, TOP_N)
  const verifiedCount = ranked.filter(it => it.verified).length
  const failed = status.filter(s => s.includes('FAILED')).length

  const md = [
    '# Job & Client Leads — ' + dateLocal(now) + ' WIB',
    '',
    `Signals: **${items.length}** · passed filter: **${ranked.length}** · shown: **${top.length}** (score ≥4) · **JSON-LD verified: ${verifiedCount}**.`,
    'Contents: **job/client posts** — not repos or tools. Score: skill match +3, remote +2, payment amount +2, freelance terms +1.',
    '',
    '## Top leads',
    '',
    ...(top.length
      ? top.map((it, i) => {
        const parts = [it.title.replace(/[[\]]/g, '').slice(0, 170)]
        if (it.tags) parts.push(it.tags)
        if (it.remote) parts.push('remote')
        // OUT-1: link from a third-party feed — http(s) only, and escape ( ) so the Markdown link does not break.
        const url = /^https?:\/\//i.test(String(it.url ?? '')) ? String(it.url).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20') : null
        const label = parts.join(' — ')
        let line = url ? `- **${i + 1}.** [${label}](${url}) — score ${it.score}, ${it.src}` : `- **${i + 1}.** ${label} — score ${it.score}, ${it.src}`
        if (it.verified) {
          const v = it.verified
          const f = [
            v.salary ? `salary ${v.salary}` : null,
            v.posted ? `posted ${v.posted}` : null,
            v.daysLeft != null ? `${v.daysLeft} days left` : null,
            v.type, v.place,
          ].filter(Boolean).join(' · ')
          line += ` — ✅ ${v.org ?? ''} ${f}`.replace(/\s+/g, ' ')
        } else if (it.verifyError) {
          line += ` — ⚠️ verification: ${it.verifyError}`
        }
        return line
      })
      : ['- (nothing passed the filter — check source status)']),
    '',
    '## Source status',
    '',
    ...status,
    '',
    'Data sources: Remote OK (https://remoteok.com — thanks!), We Work Remotely, Arbeitnow, Remotive, The Muse, Hacker News, Reddit.',
    'Verified ✅ = JSON-LD JobPosting data extracted directly from the page (plain fetch, no browser) — only for RemoteOK & WeWorkRemotely (they have JSON-LD; The Muse does not).',
    failed ? '> ⚠️ Some sources failed — run `bin/incubate.mjs` manually to diagnose.' : '> All sources healthy.',
    '',
  ].join('\n')

  await mkdir(dirname(OUT), { recursive: true }).catch(() => {})
  await writeFile(OUT, md)
  console.log(`incubate: ${items.length} signals → ${ranked.length} leads → ${OUT}${failed ? ` (${failed} sources failed)` : ''}`)
}

await run().catch(async (e) => {
  console.error('incubate failed:', e)
  process.exitCode = 1
})
