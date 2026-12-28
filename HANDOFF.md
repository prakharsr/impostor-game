# Handoff — Impostor pass-and-play game

> **This is a lossy projection, not the source of truth.** The code is the
> authority on what exists; this doc is only the authority on decisions and
> why. Line numbers below are indicative — locate everything by symbol name.
> Rediscover before you act: re-read the file and re-run the harness first.
> Verified first-hand when written: 2026-12-28, by running `node verify_game.js`
> against the shipped file (69 passed, 0 failed) and `md5sum` / `grep` on it.

## Load-bearing claims to verify BEFORE acting

1. The shipped file is `/srv/workspace/outbox/UZWXzvBoC_mK/impostor-game.html`,
   **1,537 lines, md5 `2732f5f1713a7982b0b52c9138b97989`** as of 2026-12-28.
   If the md5 differs, something changed after this handoff — find out what.
2. There is **no git repo** in this folder and nothing is committed. The only
   record is these files plus the session transcripts.
3. `node` is **not on the bridge PATH** for delegated runs (see
   `tooling-and-machines`); use the nvm path. Chromium cannot run inside the
   bubblewrap sandbox (`socket()` EPERM) — browser passes must run outside it.
4. `verify_game.js` passes 69/69 against the shipped file (re-run it before
   believing any claim below). Its only INFO line is a programmatic
   double-press of the vote button appending a second history item — the
   button is `display:none` after the first press, so unreachable by clicking.

## Done

- Single self-contained `impostor-game.html` (no deps, offline): setup with
  player/impostor counts, optional names, impostor-hint toggle, role toggles
  with descriptions, starter pick, pass-and-play reveals, done/vote screen.
- Secret is lazy-DOM: word/hint inserted only on a completed hold
  (`revealWord` / hint `Show`), cleared on hide/pass (`hideNext` calls
  `cancelHold`, `hideWordDom`, `clearHintDom`, `clearRoleDom`). No `aria-live`
  on word/hint containers; `#srAnnounce` announces role + category only.
- Starter rotates every round (`pickRound`); first round keeps the chosen
  starter; `starterIdx === null` guard falls back to 0.
- Cover + hold + confirm reveal, keyboard-accessible (cover is a focusable
  button with keydown/keyup/blur handlers), 450 ms hold from `CONFIG`.
- Roles: Impostor (always), Undercover and Seer (optional switches, default
  off, described on the setup screen). Seer knows the word, no extra powers.
- Word bank: 17 categories × 8 entries = 136 words; each entry is
  `[word, vagueHint, undercoverWord, undercoverHint]`. Hints are vague,
  loosely related, unique, and contain no bank word as a whole word.
- Min-civilians invariant enforced across all toggle combinations; names
  survive +/- player-count changes without truncation.
- Adversarial review of the previous version is in `REVIEW.md` (203 lines;
  2 Critical, 3 High, Mediums/Nits) — all addressed in the rewrite.
- App-like UI: themed cards, role-specific colours/icons, progress dots,
  animated cover, safe-area padding, 44 px+ targets, reduced-motion support.
- Verification done: stub-DOM harness `verify_game.js` (69/69) and a
  Playwright pass at 390×844 (146/146 checks, screenshots in `shots/`).
  One bug was found and fixed in that pass: role-type residue (label/icon/
  classes/announcement) in the hidden DOM after "Hide & pass" — fixed by
  `clearRoleDom()`, re-verified.

## Left

- **Nothing open.** The last verification job reported all done. Future work
  is only what the user asks for next (e.g. the cosmetic items in "Known
  observations" below).
- Do not re-run the full browser pass unless the file changes — the harness
  is the fast gate (`node verify_game.js`); the browser pass is for changes
  to reveal/DOM/role behaviour.
- `REVIEW.md` and `HANDOFF.md` are scaffolding. When the next feature closes,
  name them and delete them on the user's OK — keep only decisions, traps and
  invariants (in code comments / a durable note), not status.

## Waiting on the user

- Nothing blocking. The user is continuing development in another session.
- If they ask for the cosmetic fixes, decide from the observations below —
  none needs a decision from them unless a new feature is involved.

## Decisions (in the user's own words, oldest first)

- "help 7 of us to play impostor game. hide the reveal words and then select
  the player to start the game." — 7 players, hidden words, starter selection.
- "also give hint to the impostor." — impostor gets a hint.
- "pls dont reveal the impostore the last guy in the end pls, it ruins the
  game for the last guy" — impostor hidden until after the vote.
- "pls dont reveal the words to the impostor even hiddsn out. just give a
  simple hint, something related but not too close, dont hide letter out" —
  hint is a plain related sentence, no letter masking.
- "also the hint is too obvious, its too simple, make it more vague and
  ambgous and loosely related to the word as a clue" — current hint style.
- "also expand the categories and words and make the game more detaield and
  rich" and "make it prettier so that i can make it like a pretty app" —
  17 categories, app-like UI.
- Starter: **rotate**; reveal: **cover + hold + confirm**; roles: **add
  Undercover + Seer, selectable from the start menu with descriptions**;
  clues: **free**; Seer: **knows the word only** (no private vote / flag).

## Invariants and traps (do not regress)

- **Never put the word or hint in the DOM before a completed hold.** This was
  the Critical finding twice over (plaintext DOM + `aria-live`). Any reveal
  change must preserve lazy insertion + cleanup on `hideNext`.
- **No `aria-live` on word/hint containers.** Role+category only, via
  `#srAnnounce`.
- **Every word's hint must contain no bank word as a whole word** (tokenized
  check), and hints must stay vague. The harness enforces this — a new
  category must pass it.
- **Undercover word is in the same category, related but distinct**, and
  `undercoverHint` is stored but never rendered (only the entry's `hint`
  reaches players) — harmless bank data, not a bug.
- **Min-civilians rule** (`CONFIG.minCivilians`) gates impostors, undercover
  and seer together. Clamping must never hang or allow a 1-civilian round.
- Names must never be injected as `innerHTML` — DOM APIs / `textContent`
  only (hostile names are tested in the browser pass).
- Tunables live only in `CONFIG` (`holdRevealDelayMs: 450`, counts, caps).

## Known observations (cosmetic, verified not to break play)

- Switches can still show `aria-checked="true"` after the player count drops
  below a role's cost; the round itself clamps correctly.
- The starter screen has no "Back to setup" button (only reload or
  done → Back to setup).
- Round history numbering restarts after "Back to setup" (possible duplicate
  "Round 1" entries).
- `round`/`names` remain readable from devtools (global lexical bindings) —
  inherent to any client-side pass-and-play game; below the DOM-text/AT
  exposure standard the review set.
- One intermediate browser run logged a single unreproduced 404 console
  message; the final run was completely clean.

## How to verify

```bash
cd /srv/workspace/outbox/UZWXzvBoC_mK
node verify_game.js        # fast gate — expect "69 passed, 0 failed"
md5sum impostor-game.html  # expect 2732f5f1713a7982b0b52c9138b97989
```

For browser work: serve the folder over a temp localhost HTTP server
(`file://` is blocked by Playwright), 390×844, play a full round with all
roles on, assert word/hint absent before hold / present after / absent after
pass, done-screen leak check pre-vote, starter rotation. Kill the server
afterwards.

## Files

- `impostor-game.html` — the shipped game (the only deliverable).
- `verify_game.js` — stub-DOM harness (583 lines).
- `REVIEW.md` — adversarial review of the pre-overhaul version.
- `shots/` — 8 screenshots from the final browser pass.
- `HANDOFF.md` — this file.
