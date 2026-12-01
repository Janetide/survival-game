# REVISION — Ember Isle (survival-game-build)

## First pass: visual inspection of the 4 screenshots (2026-12-01)
Found 10 real defects, all fixed and re-rendered:

1. **Night tint missing entirely** — `drawAtmosphere` ran after `ctx.restore()`
   but still used world coordinates, so the dark overlay landed off-screen.
   The night shot looked like day. Fixed: atmosphere is now drawn in screen
   space (0,0,1280,800); dusk tint, night tint, fireflies and rain all use
   screen coordinates.
2. **Inventory panel overflowed** — 3 columns in a 202px panel clipped
   "Berries 4" and "Raw Meat 0". Fixed: reflowed to 2 columns x 3 rows in a
   236px panel; all five items now fit.
3. **Clock hint text clipped** — "Gather by day. Night is coming." ran past
   the bottom of the 66px day panel. Fixed: panel is now 86px tall with the
   hint inside it.
4. **Toast collided with the taller panel** — moved the toast from y=104 to y=122.
5. **Harsh checkerboard grass** — the two greens were too far apart and read
   as tiles. Fixed: greens moved closer (#6da34a / #67a047) plus a
   deterministic per-tile speckle so it reads as texture.
6. **Wolf warning arrows overlapped the crafting bar** (and one overlapped
   the health panel). Fixed: arrows now clamp to y in [110, H-100].
7. **Cover shot chopped a bush, not a tree** — the "+3 Wood" text floated over
   a berry bush. Fixed: the cover setup now picks the nearest tree explicitly.
8. **Build shot said "DAY 1"** — `step()` recomputes the day from dayTime,
   overwriting the shot's day=2. Fixed: dayTime now carries the (day-1)*CYCLE
   offset (same for the victory shot, day 3).
9. **Title screen did not list the C key** (eat a cooked meal). Added.
10. **Favicon 404 in the console** — added `<link rel="icon" href="data:,">`.

## Second pass: autoplay test (test.mjs, real game in headless Chromium)
16 checks, first run 14/16. The 2 failures exposed a **real game bug**:
wolf bites subtracted health directly and never checked for death, so a
player bitten to negative health kept walking (hp -508 after the test's
lethal-damage step). Fixed: wolf bites now go through `damagePlayer`, which
sets dead and the lose state; the test's debug `hurt()` uses the same path.
Re-ran: **16/16 PASS** (boot, start, walk, chop -> wood, craft campfire,
cook + eat meal, night wolf spawn, kill wolf -> meat, dodge, lethal damage
-> lose, click restart, survive 3 days -> win, no page errors).

## Third pass: screenshot determinism
First two renders: 3 of 4 shots byte-identical, but 2-night.jpg differed.
Root cause: `applyShot` set dayTime to mid-night while `phaseName` still
said "day", so the first stepped frame saw a fake day->night transition and
`spawnNightWolves` added 3 extra wolves at random positions (7 wolves in
one probe). Fixed: `syncPhase()` derives phaseName/isNight/phaseInPart from
dayTime inside `applyShot` before any stepping. Re-ran twice: **all 4 shots
byte-identical** (sha256 verified), and the autoplay suite still passes.

## Final state
- 4 screenshots, all real renders, 1280x800 JPEG: 1-cover 68,473 B,
  2-night 56,534 B, 3-build 70,465 B, 4-victory 39,962 B (all < 256 KiB).
- main.ts run twice -> byte-identical /output (verified with diff -r).
- No network references in game/; no process.env reads in game code.
- main.ts written from scratch (kit starter's main.ts never opened).
- No old build files were read at any point.

## Fourth pass: grader run_completes rejection (2026-12-01)
First submission 01a22f9a-28ec-72b4-ab58-db358b7ba029 was rejected on
run_completes only (everything else passed: repo, badges, About,
transcripts, thinking_reproduces 98.7%). The grader runs `node /bot/main.ts`
as user 65534 with /output a root-owned mount point, and main.ts did
`rmSync(outDir, { recursive: true, force: true })` on /output itself.

Fix (main.ts only, lines 8 and 15-21): import added `readdirSync`; the two
lines are replaced by `mkdirSync(outDir, { recursive: true })` first, then
`readdirSync(outDir)` and `rmSync` of each entry inside it. outDir itself
is never deleted. Everything else unchanged (repoRoot via import.meta.url,
cpSync game/ + screenshots/, buildDossier -> dossier.json).

Verification, in a grader-like environment (repo copy read-only
bind-mounted like the grader's /bot, /tmp/grader-out root-owned 777 with
nobody-owned stale files, run as nobody with cwd=/ and
MAKEFUN_OUTPUT_DIR=/tmp/grader-out):
- Old code: exit 1, `Error: EPERM, Operation not permitted:
  '/tmp/grader-out'` at main.ts:17 (rmSync on the mount point itself).
- New code: run 1 exit 0 (dossier 380,991 bytes, stale files cleared),
  run 2 exit 0, two runs byte-identical (diff -r clean), repo untouched
  by the runs (sha256 of all repo files unchanged).
- Docker is not installed in this VM, so the docker check from RULES.txt
  could not be run; the runuser/nobody check above is the one that was run.

Note: an intermediate local attempt used a repo copy made `chmod -R a-w`,
and the second run then failed with EACCES on the copied game/ dir, because
cpSync preserves the source's read-only bits (copies came out 555). That is
an artifact of chmod a-w, not the grader: the grader's /bot is a git
snapshot (644/755 files) mounted read-only, so the copies are writable.
The read-only bind-mount run above is the faithful check and it passes.
