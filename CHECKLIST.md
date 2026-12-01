# CHECKLIST — best-survival-game-20261130-2200 "Ember Isle"

Judge: superbot (z-ai/glm-5.3-flash), pairwise screenshots + source outline, win-rate.
Deadline: 2026-12-02 06:00 CST. Blind rounds (4), final = 3 Swiss + top-40 playoff.
Top 200 dev board go to final heat; top 50 share $100 (1st $20).

## Judge criteria (most important first) -> build requirement

### 1. Complete survival game, shown in screenshots
- [ ] Character visible on a world: player "Ash", a castaway, top-down island
- [ ] Day AND night visible: day/night cycle with sun/moon clock; night shot shows dark world + fire glow
- [ ] Health readout (hearts) AND hunger readout (bar) in HUD
- [ ] Small inventory (Wood / Stone / Berries / Raw Meat / Cooked Meal counts)
- [ ] Something gathered: chop trees -> Wood, mine rocks -> Stone, pick bushes -> Berries
- [ ] Something built: Campfire, Torch, Spike Wall placed in world
- [ ] Threat on screen: Shade Wolves spawn at night and hunt the player
- [ ] Playable game (title -> play -> win/lose -> restart), not a mockup

### 2. Fun and depth
- [ ] Gathering leads to crafting that answers a danger: wood+stone -> campfire (light repels wolves);
      wolf kill -> Raw Meat -> cook at campfire -> Cooked Meal (best food)
- [ ] Day-night rhythm changes what is safe: wolves only at night; campfire light is the safe zone
- [ ] Choices spend one resource to save another: wood for fire vs walls; berries raw (small food)
      vs cooked (big food); meat needs a fire and a fight
- [ ] Win condition: survive 3 full days -> victory screen; death -> game-over screen

### 3. Feel and polish
- [ ] Responsive input: WASD/arrows move, mouse click axe/gather/attack, E interact, 1-4 craft, Space dodge roll
- [ ] Hits and pickups read instantly: floating "+1 Wood" text, particles, hit flash, screen shake on hurt
- [ ] Camera shows danger before it arrives: camera leads movement slightly; off-screen wolves get
      red edge arrows + growl warning before they reach the player

### 4. Look and originality
- [ ] Weather: drifting clouds, occasional rain (particles + darker sky)
- [ ] Light and mood: day / golden dusk / blue night with campfire glow, fireflies at night
- [ ] Creatures tell apart: player (orange cloak) vs wolves (dark, glowing eyes) vs birds
- [ ] HUD in same art as world: wood/parchment panels, same palette
- [ ] Original names/art/music: "Ember Isle", "Ash", "Shade Wolf"; all art hand-drawn canvas;
      all sound WebAudio synth (no copied assets)

### 5. Structure
- [ ] Source split by job, named for what it does: config / random / world / input / entities /
      craft / audio / render / shots / main (one job each, under game/src/)

## Gate / deliverables
- [ ] game/ static files only, no network refs (all relative or data: URIs); index.html <= 1 MiB
- [ ] 3-4 real screenshots (1280x800 JPEG, each < 256 KiB), first by name = cover, real renders
- [ ] main.ts (root, written from scratch, NEVER the kit starter's main.ts) copies game/ +
      screenshots/ to /output and writes dossier.json via vendor/makefun-game.ts (unchanged)
- [ ] vendor/makefun-game.ts copied from kit unchanged
- [ ] LICENSE = MIT at root
- [ ] README with 3 LIVE badges, URLs carry slug best-survival-game-20261130-2200 and
      owner/repo Janetide/survival-game
- [ ] Determinism: main.ts twice -> byte-identical /output; screenshots reproducible (seeded)
- [ ] Revision pass with real play-test (autoplay) recorded in REVISION.md
- [ ] No commit/push/submit (parent agent does that)

## Game tuning (balance)
- Day 75s, dusk 10s, night 45s, dawn 10s (one full day ~140s; 3 days ~7 min)
- Hunger 100, drains ~1/s day, ~1.4/s night; starving (hunger 0) drains health 2/s
- Berries +12 hunger raw; Cooked Meal +45 hunger +8 health; Raw Meat inedible raw
- Wolf: HP 3 axe hits, damage 12 per bite, speed slightly below player run speed
- Campfire: light radius 170px repels wolves (they circle outside); standing near it +1 health/s
- Axe: range 46px, cooldown 0.35s, damage 1 (wolf HP 3, tree 3 hits, rock 4 hits)
- Dodge roll: 0.25s dash, 1.2s cooldown, brief invulnerability
