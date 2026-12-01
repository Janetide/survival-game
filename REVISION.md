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
