# Pixel Forge Arena — Release v1 Plan

Status: **Release candidate packaged and locally verified; platform-draft verification pending**  
Purpose: **Source of truth for the Release v1 pass**

## Scope rules

- Implement only the tasks in this document.
- Do not add a new system unless a listed task cannot be completed safely without it.
- Reuse the existing progression, boss, material, UI, audio, and VFX systems.
- Preserve save compatibility wherever practical.
- Do not perform architectural refactors as part of this release pass.
- Desktop and landscape play are supported. Portrait play must not expose a tiny playable canvas.
- Potions, daily tasks, daily login rewards, daily arenas, fighter naming, build presets, and build slots remain out of Release v1.
- Release v1 uses sequential boss progression. Player level must not gate the campaign.
- Every completed task must satisfy its acceptance criteria and manual checklist before it is marked complete.

## Release v1 definition of done

Release v1 is ready only when:

- All 15 tasks below are complete.
- The first-run, win, loss, purchase, rematch, reload, campaign-completion, advertisement, pause, RU, and EN paths pass end-to-end testing.
- `npm test`, `npm run build`, and the Yandex release checker pass.
- The final ZIP is produced from the exact source state that passed QA.
- The store listing and release documentation describe only supported behavior and platforms.

---

## V1-01 — Preserve the tested build after combat

Priority: **P0**
Status: **Completed — 2026-08-20**

### Goal

Restore the intended build → test → diagnose → revise loop by returning the exact tested fighter to the forge.

### Current behavior

When the player returns from battle, `ForgeScene` replaces the tested grid with the default wooden fighter whenever `battleReturn` is present. This discards the experiment even though the draft was saved before combat.

### Target behavior

- Returning from victory or defeat restores the exact pre-battle grid, cosmetics, and supported loadout state.
- The primary return action means “improve/rebuild this fighter,” not “start over.”
- Starting from the default fighter remains possible only through an explicit secondary reset/new-fighter action if an existing safe action is available. Do not add a new reset system solely for this task.
- Returning from battle must not erase the persisted draft.

### Files likely affected

- `src/scenes/ForgeScene.ts`
- `src/scenes/BattleScene.ts`
- `src/core/fighterDraft.ts`
- Scene transition data and related tests

### Acceptance criteria

- A uniquely painted fighter returns with every material cell unchanged after a win.
- The same fighter returns unchanged after a loss.
- Cosmetics remain unchanged after both outcomes.
- Reloading the page after returning restores the same fighter.
- Existing saves with a valid draft continue to load.

### Manual test checklist

- [x] Paint an unmistakable asymmetric material pattern.
- [x] Win a fight and return to the forge.
- [x] Confirm every painted and empty cell matches the pre-battle build.
- [x] Lose a fight and repeat the comparison.
- [x] Reload the browser after returning and confirm persistence.
- [x] Verify the result-screen CTA describes revising/improving the fighter.

### Implementation note

Completed with a minimal scene-level change: battle returns now use the persisted, sanitized fighter draft instead of substituting the default Wood grid, and both result outcomes reuse the existing localized “Improve fighter” CTA. Verified with the full unit suite, production build, and a deterministic browser smoke covering win return, loss return, persistence, reload, cosmetics, name, loadout, CTA text, and application console output.

---

## V1-02 — Repair the first material lesson

Priority: **P0**
Status: **Completed — 2026-08-20**

### Goal

Teach one truthful positional material choice without creating an apparent contradiction with the next boss.

### Current behavior

- The spotlight highlights the whole Wood material card, but only its small swatch is interactive.
- The post-battle lesson buys Slate, paints torso cells, and announces an attack increase.
- This contradicts the visible “arms → attack, torso → armor” rule.
- Slate is brittle, while the next boss warns against brittle materials.

### Target behavior

- The entire highlighted material row is clickable during onboarding and normal play.
- Replace the guided Slate purchase with the existing **Copper** material.
- The guided target is a four-cell patch on one arm, not the torso.
- The lesson shows the real before/after attack value.
- The tutorial copy explains that stronger arms improve striking power.
- The shop tutorial remains resumable from each persisted step.

### Files likely affected

- `src/scenes/ForgeScene.ts`
- `src/core/progression.ts`
- `src/ui/onboardingSpotlight.ts`
- `src/ui/shopOverlay.ts`
- `src/i18n.ts`
- Onboarding and progression tests

### Acceptance criteria

- Clicking anywhere inside the highlighted Wood row completes tutorial step 1.
- The first guided shop purchase is Copper at its existing price.
- The highlighted cells belong to the arms.
- Painting the target cells increases the displayed attack value.
- Tutorial copy never claims that a torso patch is an attack upgrade.
- Closing/reloading during each tutorial step resumes at the correct step.
- The player can afford the guided purchase from the first-battle reward.

### Manual test checklist

- [x] Start from empty local storage.
- [x] Click the Wood label rather than the swatch and confirm progression.
- [x] Complete the first battle.
- [x] Confirm the shop highlights Copper.
- [x] Buy Copper and confirm the shop closes into the arm-painting step.
- [x] Paint all highlighted arm cells and verify attack increases.
- [x] Reload during every tutorial step and confirm safe resumption.

### Implementation note

Completed by making each palette row fully interactive, guiding the existing Copper material into a four-cell left-arm patch, showing the real attack delta with truthful arm-focused copy, and restoring Copper selection when the painting step resumes. The guided shop scrolls Copper into view. Copper keeps its existing 55-coin price; the one-time first-shop bonus is 45 coins so the 10-coin loss reward can still fund the required purchase. Verified with unit tests, production build, and a browser smoke from empty storage through every persisted tutorial step in RU.

---

## V1-03 — Keep currency displays synchronized

Priority: **P0**
Status: **Completed — 2026-08-20**

### Goal

Ensure the visible coin balance always matches saved progression.

### Current behavior

The shop updates its own balance after a purchase, but the forge header retains the value created when the scene first opened. It can show 115 coins after the saved balance has fallen to 80.

### Target behavior

- All visible coin labels refresh immediately after purchases and rewarded grants.
- Scene transitions and reloads show the same value.
- No duplicate reward or duplicate purchase callback is introduced.

### Files likely affected

- `src/scenes/ForgeScene.ts`
- `src/ui/shopOverlay.ts`
- `src/render/coinLabel.ts`
- `src/core/progression.ts`
- Reward and purchase callbacks

### Acceptance criteria

- Buying any material or cosmetic updates both shop and forge balances immediately.
- A rewarded-video grant updates the next visible balance exactly once.
- Reloading preserves the same value.
- Insufficient-funds buttons cannot create a negative balance.

### Manual test checklist

- [x] Record the forge balance before opening the shop.
- [x] Buy Copper and compare shop, forge, and saved balances.
- [x] Buy a cosmetic and repeat the comparison.
- [x] Trigger a rewarded grant through the platform test path.
- [x] Reload and confirm the balance remains exact.

### Implementation note

Completed by retaining the forge’s existing mutable coin-label handle and refreshing it whenever forge-visible progression changes. Shop purchases now update the shop header, forge header, and persisted balance in the same callback; daily and dormant retention rewards use the same refresh. Reward logic was unchanged. Verified with unit tests, production build, and a browser smoke covering Copper and cosmetic purchases, insufficient funds, a duplicate rewarded callback, result transition, reload persistence, and console output.

---

## V1-04 — Enforce supported orientation and platform scope

Priority: **P0**
Status: **Completed — 2026-08-20**

### Goal

Prevent portrait users from receiving a tiny but apparently playable game.

### Current behavior

In portrait, the 1280×720 canvas scales to a narrow horizontal strip centered on the page. Controls and cells become impractically small, with no orientation guidance.

### Target behavior

- Portrait view displays a localized “Rotate your device” presentation and blocks game input.
- Returning to landscape restores the game without resetting the current scene or save.
- Desktop behavior remains unchanged.
- Release metadata claims mobile support only after the landscape checks in this plan pass. Otherwise v1 is published as Desktop-only.

### Files likely affected

- `index.html`
- `src/main.ts`
- `src/config/gameConfig.ts`
- Orientation/input pause integration
- `YANDEX_STORE_LISTING.md`
- `YANDEX_RELEASE_CHECKLIST.md`

### Acceptance criteria

- Portrait cannot interact with the game canvas.
- The orientation message is readable in RU and EN.
- Rotating landscape restores input without reloading or resetting progress.
- Desktop 1280×720 and common landscape phone sizes retain correct layout.
- Store metadata matches the final supported-platform decision.

### Manual test checklist

- [x] Open at 390×844 portrait.
- [x] Confirm the rotate message covers the playable UI.
- [x] Confirm canvas clicks do not paint or activate buttons.
- [x] Rotate to 844×390 and verify the same scene resumes.
- [x] Test desktop 1280×720 after the change.
- [x] Repeat in RU and EN.

### Implementation note

Completed with a localized DOM orientation overlay, explicit portrait canvas blocking, and an orientation flag in the existing shared pause coordinator. Phaser simulation, sound, and global input remain paused until landscape returns and all other pause reasons are clear, preserving the current scene and save. Release v1 metadata is now explicitly Desktop-only; Android/iOS remain deferred until a real-device pass. Verified at 390×844, 844×390, and 1280×720 in RU and EN, plus unit tests, production build, Yandex release checker, and browser console inspection.

---

## V1-05 — Make defeat advice conditional and actionable

Priority: **P1**
Status: **Completed — 2026-08-21**

### Goal

Turn every defeat into one trustworthy next experiment.

### Session-loop analysis

- **Transition improved:** defeat result → next build decision. The build, fight,
  reward, and next-fight transitions are deliberately unchanged.
- **Motivation before:** a generic boss warning could blame a mechanic that never
  activated, leaving the next attempt as guesswork.
- **Motivation after:** every loss produces exactly one truthful, concrete edit to
  test immediately in the preserved build.
- **Variation source:** the submitted material fractions, current boss rule,
  remaining enemy hull, relative combat mobility, and construction rating.
- **Dominant-strategy protection:** four later bosses test different existing
  material weaknesses, while fallback advice targets different positional roles;
  no recommendation grants a universal bonus or introduces new progression.
- **Cost/risk:** low–medium. The implementation is a pure diagnosis function plus
  result-copy routing. Explicit thresholds and controlled round sequences protect
  against misleading priority changes.

### Current behavior

The result screen prefers the boss’s generic counter hint even when the player’s build did not cross the counter threshold. Advice can therefore blame a material that did not materially cause the loss.

### Target behavior

- Record which boss counter, if any, actually activated for the player build.
- Show a counter warning only when its configured threshold was crossed.
- Otherwise diagnose the largest useful cause available from existing data: low remaining damage dealt, substantially lower tempo, weak construction rating, or a close fight.
- Advice names a body part and an owned or currently purchasable material category where possible.
- Never claim that a mechanic activated when it did not.

### Files likely affected

- `src/scenes/BattleScene.ts`
- `src/core/battle/mobilityCombat.ts`
- `src/data/battleRoster.ts`
- `src/i18n.ts`
- Battle-analysis tests

### Acceptance criteria

- A below-threshold brittle fraction does not produce the brittle-counter diagnosis.
- An above-threshold fraction does produce the correct diagnosis.
- Slow builds receive tempo advice only when their combat mobility is materially below the enemy’s.
- Close fights receive the close-fight advice.
- Every defeat result contains exactly one primary recommendation.

### Manual test checklist

- [x] Lose with no boss counter threshold crossed.
- [x] Lose with a configured threshold clearly crossed.
- [x] Lose with a very heavy/slow build.
- [x] Lose a close fight with the enemy near defeat.
- [x] Confirm each message recommends a plausible next edit.
- [x] Repeat representative cases in RU and EN.

### Implementation note

The result flow now evaluates the boss counter only when the submitted build
actually crosses its configured threshold. Otherwise it selects one primary
diagnosis from enemy hull remaining, a material mobility gap, construction
rating, or a close result. Each localized recommendation names a concrete body
area and material direction where applicable. A controlled five-round sequence
locks distinct counter, damage, tempo, construction, and close-fight outcomes,
preventing the advice loop from repeating immediately. Verified with 87 unit
tests and the production TypeScript/Vite build; combat, rewards, saves, boss
balance, and progression were not changed.

---

## V1-06 — Show the next boss before battle

Priority: **P1**
Status: **Completed — 2026-08-21**

### Session-loop analysis

- Transition improved: **build / next decision → fight**.
- Motivation before: launch an unknown opponent, then discover its rule only after leaving the forge.
- Motivation after: adapt the current fighter to a visible boss rule and play one more round to test that specific hypothesis.
- Session variation: the existing five-boss sequence combines one neutral baseline with brittle, porous, conductive, and flammable material checks.
- Dominant-strategy pressure: the four counter properties require different material mixes, so repeatedly submitting one monolithic build is not universally safe.
- Cost/risk: low; the change is a read-only brief plus one shared selected-boss index. The main risk was UI crowding from localized hints, controlled with a bounded wrapped panel in the unused lower-right area.

### Goal

Let the player make an informed build decision before committing to combat.

### Current behavior

The forge’s battle button automatically selects the next boss. The player first sees the boss and counter hint during the battle intro, after leaving the editor.

### Target behavior

- The forge shows the next boss’s localized name and one concise mechanical warning near the battle action.
- The warning uses the same source data as combat.
- The UI does not reveal hidden numerical multipliers.
- During first-fight onboarding, retain the simpler automatic-combat explanation.
- Selecting a rematch through the campaign surface updates the forge brief to that boss.

### Files likely affected

- `src/scenes/ForgeScene.ts`
- `src/data/battleRoster.ts`
- `src/i18n.ts`
- Selected-boss scene state

### Acceptance criteria

- Every non-onboarding battle has a visible boss name before launch.
- Every boss has one concise, truthful build warning.
- The displayed boss is the boss that actually spawns.
- The brief updates after selecting a rematch.
- The addition does not obscure the grid, palette, stats, or battle button at 1280×720.

### Manual test checklist

- [x] Complete onboarding and inspect the next-boss brief.
- [x] Start the battle and confirm name/rule consistency.
- [x] Advance through all five bosses and compare each brief.
- [x] Select a rematch and confirm the brief changes.
- [x] Verify RU and EN text fits.

### Implementation note

The forge now resolves one sanitized selected-boss index from an explicit campaign/rematch choice or the existing sequential progression. That same index drives both the localized pre-battle brief and the battle transition, preventing preview/spawn mismatches. Counter warnings reuse each boss's existing `countersPlayer.hint`; Wooden Joe receives a neutral baseline warning, and hidden thresholds and multipliers remain undisclosed. First-fight onboarding keeps its simpler automatic-combat explanation. A controlled five-round test verifies the baseline, brittle, porous, conductive, and flammable sequence without immediate repetition. Verified with 90 unit tests, the production build, and RU/EN 1280×720 browser screenshots; the panel does not overlap the grid, palette, stats, or battle CTA.

---

## V1-07 — Make battle rewards transparent

Priority: **P1**
Status: **Completed — 2026-08-21**

### Session-loop analysis

- Transition improved: **result → reward → next decision**.
- Motivation before: collect an unexplained total and return to the forge without knowing which performance goal is worth pursuing next.
- Motivation after: see the achieved star criteria, the saved best result, each newly granted bonus, and a concrete opportunity to improve the next round.
- Session variation: existing win/loss, perfect-fight, no-potion, first-shop, new-best-star, and rematch outcomes produce different reward combinations without adding content.
- Dominant-strategy pressure: mastery rewards recognize multiple existing performance qualities rather than only raw victory; combat formulas and balance remain unchanged.
- Cost/risk: medium; the UI and persisted award path now share a coin breakdown. Tests guard against display/grant drift, repeated first-time bonuses, duplicate rewarded callbacks, and hidden campaign level gates.

### Goal

Explain why the player earned a reward and what can be improved on a rematch.

### Current behavior

The result modal displays a single coin total. That total may silently contain base coins, perfect bonus, first-shop bonus, first-time star bonuses, and arena-compatible fields. Stars are awarded internally but not shown in the active flow.

### Target behavior

- The result modal lists only non-zero components: battle reward, perfect bonus, first-clear/shop bonus, and newly earned star bonus.
- Show stars earned this fight and the stored best result for the boss.
- Show the existing three criteria in concise form: win, perfect fight, win without potions.
- Because potions remain out of v1, the no-potion criterion is automatically satisfied on a perfect win but remains accurately described for save compatibility.
- Do not expose XP or player level in v1; they must not gate campaign access or appear as an unexplained reward.
- Rewarded video doubles the eligible coin reward exactly once and clearly states what was doubled.

### Files likely affected

- `src/scenes/BattleScene.ts`
- `src/core/progression.ts`
- `src/core/bossStars.ts`
- `src/i18n.ts`
- Reward and advertisement tests

### Acceptance criteria

- The sum of visible reward rows equals the granted coin total.
- Previously earned stars do not grant their first-time bonus again.
- A loss shows its base consolation reward without star rewards.
- Rewarded video grants the advertised amount exactly once.
- Campaign access does not depend on hidden player level.

### Manual test checklist

- [x] Complete the first fight and add every visible reward component.
- [x] Win imperfectly and inspect earned stars and bonuses.
- [x] Earn a better star result on a rematch.
- [x] Repeat the same result and confirm no duplicate first-time bonus.
- [x] Lose and inspect the consolation reward.
- [x] Test rewarded video success, failure, and close-without-reward callbacks.

### Implementation note

Battle results now carry an ordered coin breakdown for the base battle payout, perfect-fight bonus, first-fight/shop bonus, and newly earned star bonus. The result modal renders only non-zero rows, their exact total, stars earned this fight, the stored best result, and the three existing mastery criteria; XP and player level are not displayed. Sequential campaign selection no longer checks player level. The rewarded-video CTA explicitly doubles the shown total, and both the scene and Yandex bridge reject duplicate reward callbacks while close-without-reward and error paths grant nothing. A controlled four-round sequence verifies an imperfect first win, an improved perfect rematch, a repeated perfect result with no duplicate star bonus, and a loss with only its consolation reward. Verified with 94 unit tests, the production build, and RU/EN result screens at 1280×720.

#### Victory/defeat presentation refinement — 2026-08-22

Outcome logic and rewards are unchanged. Victory now confirms immediately with
the existing winner/loser poses, cheer, and a brief warm camera flash, then reaches
the result modal after 800 ms. Defeat keeps its quieter slump/sad audio language
and reaches actionable analysis after 650 ms for faster recovery.

The result screen now enters in a short hierarchy instead of displaying every
element on one frame: panel and outcome title, explanation/mastery state, reward
breakdown, then buttons. Existing win/lose and coin audio hooks follow those beats;
buttons become interactive as their entrance starts, avoiding both accidental
early clicks and a slow lockout. Victory uses a bounded 40-particle one-shot
confetti burst and delayed coin travel to create payoff and reward anticipation.
Defeat adds no celebratory particles and keeps the preserved-build CTA prominent.

Perpetual result-title, star, and aura animation was replaced with one-shot
overshoot/settle motion. The centered modal scaling, small 10 px copy/reward rise,
and existing button juice provide emphasis without shake spam, text growth, or
visual overlap. Confetti reuses one texture across repeated victories. Verified
through a loss-to-win retry, six consecutive campaign victories, all 8 browser
release-flow scenarios, 104 unit tests, and the production build with no browser
errors or changes to combat timing, balance, win/loss conditions, rewards, or
scene destinations.

---

## V1-08 — Replace vague material labels with mechanical tags

Priority: **P1**
Status: **Completed — 2026-08-21**

### Session-loop analysis

- Transition improved: **reward → next decision → build**.
- Motivation before: choose newly available materials by color, rarity, or vague flavor wording without a clear experiment for the next fight.
- Motivation after: choose a material for a visible strength, account for its boss-relevant trade-off, and replay to test that combination.
- Session variation: existing density, strength, hardness, elasticity, porosity, brittleness, flammability, and conductivity produce different tag combinations across the 23 materials.
- Dominant-strategy pressure: visible weight and counter-property trade-offs make all-heavy, all-brittle, all-porous, all-conductive, or all-flammable builds legibly risky against different bosses.
- Cost/risk: medium; one derived tag function feeds both palette and shop. Property tests prevent misleading tags, while a two-column full-palette layout controls late-game text crowding.

### Goal

Make shop and palette choices understandable without requiring external documentation.

### Current behavior

Some material labels communicate mechanics, but others use appearance or rarity words such as “blue,” “white,” “rare,” “premium,” and “slate.” Important weaknesses such as brittle or flammable are hidden.

### Target behavior

- Every paintable material has a concise primary strength tag.
- Materials with an important boss-relevant weakness show one concise weakness tag.
- Tags are derived from existing material properties and remain consistent between shop and forge.
- Do not expose raw simulation coefficients.
- Do not add new material properties for this task.

### Files likely affected

- `data/materials.json`
- `src/core/forgeMaterials.ts`
- `src/scenes/ForgeScene.ts`
- `src/ui/shopOverlay.ts`
- `src/i18n.ts`

### Acceptance criteria

- All 23 paintable materials have an informative gameplay tag in RU and EN.
- Brittle, flammable, elastic, heavy, and durable properties are communicated consistently.
- No tag contradicts the actual registry behavior.
- Text remains readable in the populated late-game palette and shop.

### Manual test checklist

- [x] Inspect every material in the RU shop.
- [x] Inspect every material in the EN shop.
- [x] Compare brittle and flammable tags with boss warnings.
- [x] Unlock a full palette and verify labels do not overlap.
- [x] Confirm purchased material labels match their shop labels.

### Implementation note

Palette and shop labels now use one gameplay-tag derivation path backed by the live material registry. Every paintable material receives a primary strength from its elasticity, hardness, strike strength, or density and, when applicable, one concise trade-off selected from the four existing boss-counter properties. No simulation coefficient or material property changed. The fully unlocked palette now uses two columns and 12 compact rows instead of three undersized columns, preserving readable RU/EN names and tags inside the existing panel. Five consecutive boss unlock sets provide 3, 3, 3, 2, and 4 distinct strength/weakness combinations, so new choices do not immediately collapse into repetitions. Verified across all 23 materials with 98 unit tests, the production build, and RU/EN forge and shop screens at 1280×720.

---

## V1-09 — Align stats with positional rules

Priority: **P1**
Status: **Completed — 2026-08-21**

### Goal

Make the displayed “arms → attack, torso/head → defense, legs → tempo” rule true enough for players to predict outcomes.

### Current behavior

Structural synergy uses body-part roles, but base melee damage also uses whole-build average strength and mass. Torso changes can therefore increase attack significantly. Qualitative bands are calibrated so poorly that typical builds cluster into the same labels.

### Target behavior

- Arms are the dominant material contribution to displayed and combat attack.
- Torso and head are the dominant material contribution to displayed and combat durability.
- Legs are the dominant positional contribution to tempo.
- Whole-build mass may still influence attack and tempo, but it must not overpower the body-part roles.
- Recalibrate qualitative tiers using the actual legal build range under the weight cap.
- Preserve the weight cap and the prohibition on a dominant all-steel build.

### Files likely affected

- `src/core/characterStats.ts`
- `src/core/buildSynergy.ts`
- `src/scenes/ForgeScene.ts`
- `src/scenes/BattleScene.ts`
- `src/core/battle/mobilityCombat.ts`
- Character, synergy, weight, and combat tests

### Acceptance criteria

- Upgrading arms from Wood to Copper increases attack more than applying the same patch to the torso.
- Upgrading torso/head durability improves survival more than applying the same patch to the legs.
- Rubber or comparably light legs improve tempo relative to heavy metal legs.
- Legal representative builds occupy at least two meaningful qualitative tiers for each displayed stat.
- Displayed ordering and simulated combat ordering agree for controlled archetype comparisons.
- Full steel remains above the weight limit.

### Manual test checklist

- [x] Compare Wood, striker, tank, fast, and balanced builds.
- [x] Move the same Copper patch between arms and torso and compare attack.
- [x] Move a durable patch between torso and legs and compare defense.
- [x] Compare Rubber and Steel legs for tempo.
- [x] Fight controlled rematches and confirm the direction of the displayed changes.
- [x] Test weight-limit behavior after formula changes.

### Implementation note

The existing combat formulas already made arms the dominant attack placement, torso/head the dominant defensive placement, and light or elastic legs the dominant pace placement. The release blocker was the forge's qualitative calibration: legal builds were compared against unrealistic maxima and therefore clustered into nearly identical labels. V1-09 recalibrates only those visible tier boundaries against the actual legal build range; combat damage, durability, mobility, material properties, boss rules, and the weight cap are unchanged. Representative build and placement tests now lock the displayed ordering to the existing simulation ordering.

---

## V1-10 — Give each boss a distinct build problem

Priority: **P1**
Status: **Completed — 2026-08-21**

### Goal

Prevent one rubber-and-metal build from solving most of the campaign.

### Current behavior

Bone Guard, Iron Fist, and Crystal Lord largely repeat brittle punishment and elastic bonuses. The Golem’s configured favorable rule does not match its hint.

### Target behavior

Use existing material properties and the existing scalar counter mechanism:

- Wooden Joe: onboarding baseline; no counter during the first fight.
- Bone Guard: punishes excessive brittle material.
- Iron Fist: punishes excessive porous material.
- Crystal Lord: punishes excessive conductive material.
- Golem: punishes excessive flammable material.

Additional `favorsPlayer` rules should be removed unless they are necessary for balance and can be explained in one line. No new boss AI or signature attacks are part of this task.

### Files likely affected

- `src/data/battleRoster.ts`
- `src/core/battle/mobilityCombat.ts`
- `src/scenes/BattleScene.ts`
- `src/core/MaterialRegistry.ts`
- `src/i18n.ts`
- Boss-counter tests

### Acceptance criteria

- Each non-onboarding boss tests a different existing material property.
- Conductive material fraction is supported by the same generic counter evaluation path.
- Boss hints match the configured property and threshold.
- Each boss has at least two practical counter-build options among reasonably priced materials.
- No single legal build avoids every boss rule while remaining top-tier in attack, defense, and tempo.
- The five-boss campaign remains completable without grinding or consumables.

### Manual test checklist

- [x] Trigger and avoid Bone Guard’s rule with controlled builds.
- [x] Trigger and avoid Iron Fist’s rule.
- [x] Trigger and avoid Crystal Lord’s rule.
- [x] Trigger and avoid Golem’s rule.
- [x] Confirm each pre-battle and defeat hint describes the actual rule.
- [x] Complete the campaign with at least two materially different builds.

### Implementation note

Wooden Joe is now a neutral onboarding baseline. The four later bosses use the existing mass-weighted scalar counter path for distinct brittle, porous, conductive, and flammable checks; redundant favorable-material bonuses were removed. Counter strength scales gradually above the threshold and is fixed from the submitted build so it cannot activate silently as unrelated pixels break. The battle intro shows a localized active-warning line only when the current build triggers the rule. Controlled weak, mixed, and counter builds verified maximum/mild/baseline damage curves for every boss, with multiple inexpensive alternatives available for each campaign step and no consumable requirement.

---

## V1-11 — Activate a coherent boss campaign surface

Priority: **P1**
Status: **Completed — 2026-08-22**

### Session-loop analysis

- **Transition improved:** **result / reward → next decision → next fight**. A
  loss keeps the attempted boss selected, a win advances the forge brief to the
  next unbeaten boss, and campaign completion opens the rematch surface.
- **Motivation before:** battles advanced automatically, rematches and stored
  mastery stars were hidden, and defeating the Golem silently made it the only
  apparent next fight.
- **Motivation after:** each result exposes a specific next target: revise for the
  same boss, face the newly unlocked boss, or improve a visible star result.
- **Variation source:** the existing five bosses, their distinct material
  counters, preserved build choices, and three existing mastery criteria combine
  into different next-round goals without adding content or random progression.
- **Dominant-strategy protection:** sequential first clears rotate through the
  brittle, porous, conductive, and flammable checks; the selected boss brief
  exposes the relevant trade-off before each new fight or rematch.
- **Cost/risk:** medium. The existing map, stars, progression, and boss data were
  activated through one sanitized selection path. Tests protect unlock order,
  rematch progress, selection/spawn consistency, final-boss routing, and save
  persistence; combat balance and economy were not changed.

### Goal

Provide a visible short-term goal, campaign destination, rematch path, and completion state using the existing boss map and star systems.

### Current behavior

The boss map and star campaign exist but are not reachable from the forge. Battles automatically advance. Player-level requirements are defined but not enforced by that path, and the game silently repeats the Golem after completion.

### Target behavior

- Add a clear route from the forge to the existing boss map.
- Bosses unlock sequentially: boss 1 is available, and each next boss unlocks after the previous boss is defeated.
- Remove player level as a campaign gate for v1.
- Previously defeated bosses remain selectable for rematches.
- Display stored best stars for every boss.
- After defeating the Golem, show a localized campaign-complete message and return to the boss map rather than silently treating the Golem as the only next fight.
- Do not enable daily arenas, tasks, presets, slots, or potions through this surface.

### Files likely affected

- `src/ui/bossMapOverlay.ts`
- `src/core/bossStars.ts`
- `src/core/progression.ts`
- `src/scenes/ForgeScene.ts`
- `src/scenes/BattleScene.ts`
- `src/i18n.ts`

### Acceptance criteria

- Only the first unbeaten boss and all defeated bosses are selectable.
- No boss requires hidden XP or player level.
- Selecting a boss updates the forge brief and launches that boss.
- Rematches update stars without regressing campaign progress.
- Defeating the Golem produces a clear completion state.
- Reloading preserves unlock and star state.

### Manual test checklist

- [x] Open a new save and inspect the boss map.
- [x] Defeat each boss and inspect the next unlock.
- [x] Attempt to select a boss beyond the next unbeaten boss.
- [x] Rematch an earlier boss and improve its star result.
- [x] Defeat the Golem and verify the completion message and navigation.
- [x] Reload and confirm campaign state persists.

### Implementation note

The forge now has a clear route to the existing boss map. It shows all stored
best stars, permits every defeated boss plus only the first unbeaten boss, and
uses the same sanitized selection for the visible forge brief and spawned fight.
Losses preserve the current experiment; wins advance to the next unbeaten boss.
Defeating the Golem changes the result CTA to the campaign route and opens a
localized completion state where every boss remains available for star
rematches. Dormant daily arenas, tasks, presets, slots, and potions remain out of
the release flow. A controlled seven-round sequence covered a loss, an improved
rematch, all five distinct boss rules, sequential unlocks, completion, and
persisted stars without immediate repetition. Verified with 101 unit tests, the
production TypeScript/Vite build, and RU/EN 1280×720 browser smokes with no page
errors.

---

## V1-12 — Reduce first-battle loading cost

Priority: **P1**
Status: **Completed — 2026-08-22**

### Session-loop analysis

- **Transition improved:** **build / next decision → fight**. The battle choice,
  result, reward, and campaign transitions are deliberately unchanged.
- **Motivation before:** testing another build could block on every boss arena and
  a six-minute music file before the selected opponent appeared.
- **Motivation after:** the chosen round loads only what it needs, shows a clear
  arena-preparation state on a slow connection, and reaches the experiment with
  substantially less download friction.
- **Variation source:** unchanged combinations of the five existing bosses,
  distinct material counters, positional builds, rewards, and rematches.
- **Dominant-strategy protection:** unchanged brittle, porous, conductive, and
  flammable boss checks plus attack, defense, tempo, and weight trade-offs.
- **Cost/risk:** medium. Selection must be available before Phaser preload, media
  quality must survive compression, optional-image failure must remain safe, and
  browser audio duration/loop behavior must remain truthful.

### Goal

Reduce abandonment between pressing Battle and seeing the arena.

### Current behavior

Battle preload requests all five boss backgrounds even though only one boss is used. The production output is approximately 22.51 MB, including a large battle-music file and multiple full-resolution PNG backgrounds. Loading has no explicit progress presentation.

### Target behavior

- Load only the selected boss background for the current battle.
- Preserve the procedural fallback if the selected image is unavailable.
- Optimize existing background and battle-music assets without visibly or audibly unacceptable degradation.
- Do not block arena creation on unrelated boss assets.
- Show a minimal existing-style loading indication if transition time is long enough to expose a blank frame.
- Do not introduce a general asset-management framework.

### Files likely affected

- `src/scenes/BattleScene.ts`
- `src/render/battleBackground.ts`
- `src/render/musicManager.ts`
- `public/assets/backgrounds/*`
- `public/assets/audio/clash-defiant.mp3`
- Asset licenses and release documentation

### Acceptance criteria

- A battle requests only its selected boss background.
- Missing selected background falls back without a crash.
- No blank or frozen-looking transition appears during a throttled load.
- Production output is materially smaller than the audited 22.51 MB baseline.
- Music attribution and licensing remain intact.
- All boss backgrounds remain visually acceptable at 1280×720.

### Manual test checklist

- [x] Inspect network requests for the first battle.
- [x] Confirm unrelated boss backgrounds are not requested.
- [x] Test under a throttled connection.
- [x] Temporarily simulate a missing selected background and verify fallback.
- [x] Inspect every arena at 1280×720.
- [x] Confirm battle music starts or recovers after browser audio permission.

### Implementation note

`BattleScene` now resolves its selected boss during `init()` and queues only that
boss's optional arena in `preload()`. Wooden Joe reuses the byte-identical forge
texture already in memory, so the first campaign battle makes no additional
background request. A localized DOM loading panel remains renderable while the
Phaser loader is blocked, and the existing procedural arena still handles a
failed selected-image request.

The five unique 1280×720 backgrounds are visually checked quality-84 WebPs
(about 867 KB total). Battle music is a frame-aligned 65.02-second excerpt at
the source 256 kbps with stale full-track timing metadata removed; this exceeds
the 45-second combat limit plus normal intro/result time while reducing the file
from about 11 MB to 2.0 MB. Full sources remain outside the release bundle and
attribution is unchanged. The reproducible media pass is available through
`npm run assets:optimize-release`.

Five consecutive selected-boss launches verified zero unrelated backgrounds,
distinct arena presentation, and successful music playback without immediate
visual repetition. A throttled 3G-style run showed the loading panel, and an
aborted Golem image request reached the procedural fallback without a page
error. Verified with 103 unit tests, the production build, and the Yandex release
checker. `dist/` is 5.27 MiB versus the audited 22.51 MB baseline.

---

## V1-13 — Add end-to-end release flow coverage

Priority: **P1**
Status: **Completed — 2026-08-22**

### Goal

Protect the real player journey that the current unit tests do not exercise.

### Current behavior

Core unit tests pass, but there is no automated scene-level coverage for onboarding, purchasing, build return, campaign selection, responsive behavior, advertisements, or save/reload.

### Target behavior

Add stable browser tests for the approved v1 flow. Tests may use controlled save fixtures and platform stubs but must interact with the rendered game for critical actions.

Required scenarios:

1. Fresh launch → onboarding → first battle → first reward.
2. Guided Copper purchase → arm patch → tutorial completion.
3. Loss → actionable advice → same-build return.
4. Win → same-build return.
5. Purchase → synchronized currency → reload.
6. Boss map progression → rematch → campaign completion.
7. Rewarded/fullscreen callbacks, pause/resume, and mute.
8. RU and EN smoke paths.
9. Desktop landscape, supported mobile landscape, and portrait guard.

### Files likely affected

- Browser/end-to-end test configuration and test files
- Platform/Yandex test stub
- Release scripts or CI commands
- Existing unit fixtures where reusable

### Acceptance criteria

- Every required scenario runs non-interactively.
- Failures capture a screenshot and useful console output.
- Tests do not depend on real advertisements or external network services.
- The suite catches a deliberate build-return reset or stale-coin regression.
- Existing 72 unit tests remain green.

### Manual test checklist

- [x] Run the complete end-to-end suite from a clean checkout/state.
- [x] Confirm fresh-save tests do not inherit local progress.
- [x] Confirm RU and EN fixtures select the intended locale.
- [x] Force one assertion failure and verify diagnostics are usable.
- [x] Run unit tests and production build after the new suite.

### Implementation note

Completed with an isolated Playwright suite and a development-only Phaser scene
bridge. The tests use controlled local-save fixtures and a local Yandex SDK stub,
while critical choices still click the rendered canvas. Failures retain a
screenshot, trace, and collected browser errors. Vitest explicitly excludes the
browser suite so unit and end-to-end discovery remain independent.

This task protects the full session loop, with its replayability emphasis on the
**result/reward → next build or campaign decision → next fight** transition. Before
coverage, a regression could silently discard the tested fighter, desynchronize a
reward, or advance the wrong opponent, removing the player's reason to try the
next round. After coverage, both loss and win preserve an asymmetric build, rewards
survive reload, and the next decision reflects the intended boss and campaign state.

Variation is verified through the existing content combinations: first-run and
guided Copper choices, loss advice, purchases, imperfect and perfect star results,
a same-boss mastery rematch, and all five bosses. Strategy remains constrained by
distinct boss counter briefs and changing star goals; the task adds no progression
system or dominant reward path. A six-round campaign sequence did not immediately
repeat its next-fight decision and completed with persisted stars `[3, 1, 1, 1, 3]`.

Implementation cost/risk was medium: canvas coordinates, scene timing, SDK
callbacks, reloads, and responsive layouts can make browser tests flaky. Exact
rendered-text targeting, isolated browser contexts, deterministic battle outcomes,
and bounded test-only timer acceleration keep the suite stable without changing
production gameplay. Verified with all 8 end-to-end scenarios, 103 unit tests, the
production build, and the Yandex release checker.

---

## V1-14 — Shorten repeat intros and show a skip affordance

Priority: **P2**
Status: **Completed — 2026-08-22**

### Goal

Keep the first boss introduction dramatic while making repeat experiments faster.

### Current behavior

Battle intros can be skipped after 0.9 seconds, but the player is not told this. The same long presentation repeats on rematches.

### Target behavior

- Preserve the full intro the first time each boss is encountered.
- After skip becomes available, show a localized “Tap to skip” prompt.
- Use a shorter intro timing for previously encountered bosses.
- Skipping must safely start combat once and must not duplicate timers, audio, fighters, or gameplay API events.

### Files likely affected

- `src/render/battleIntro.ts`
- `src/scenes/BattleScene.ts`
- Boss encounter/progress lookup
- `src/i18n.ts`

### Acceptance criteria

- First encounter retains the full presentation.
- The skip prompt appears only when skipping is enabled.
- A rematch reaches active combat faster than a first encounter.
- Rapid repeated taps cannot complete the intro twice.
- ×1/×2/×3 speed controls remain correct after intro completion.

### Manual test checklist

- [x] Meet a boss for the first time without skipping.
- [x] Meet the same boss again and compare intro duration.
- [x] Tap before skipping is enabled.
- [x] Tap repeatedly after the prompt appears.
- [x] Confirm exactly one combat starts and audio remains correct.
- [x] Verify RU and EN prompt fit.

### Implementation note

The first encounter with each boss preserves the original panel, portrait, VS,
hint, shake, and hold cadence. A save-compatible per-boss presentation marker
makes later attempts use the same visual hierarchy with shorter entrance, hold,
and exit timings. This reduces the core intro sequence from about 3.1 seconds to
about 1.3 seconds without changing combat startup, balance, controls, or the
×1/×2/×3 battle-speed path.

Once skipping becomes valid, one localized bottom-corner prompt fades in and
gently pulses. An accepted skip cancels all pending intro timers and child tweens,
then uses a 100 ms container fade before starting combat. A completion guard makes
rapid taps idempotent and prevents delayed callbacks, duplicate audio, duplicate
fighters, or duplicate gameplay API events.

No particles, sound layer, or additional camera shake was added. The existing VS
shake remains the dominant accent; the prompt is deliberately subordinate and
does not overlap the centered counter hint. Cleanup removes its only repeating
tween before gameplay, avoiding persistent visual noise or performance cost.
Verified with a focused first-intro/rapid-skip/rematch browser path, all 8 release
flow scenarios, 104 unit tests, and the production build.

---

## V1-15 — Produce and verify the final release artifact

Priority: **P0; execute last**
Status: **Locally completed — 2026-08-22; Yandex Console draft verification pending**

### Goal

Ensure the uploaded game is exactly the build that completed the Release v1 QA pass.

### Current behavior

The existing release ZIP predates the latest audited production build. Release documentation also contains obsolete size claims.

### Target behavior

- Run all required automated and manual release checks against the final source state.
- Update release documentation with the actual artifact size and supported platforms.
- Generate a new Yandex release ZIP only after every preceding v1 task is accepted.
- Verify ZIP structure, asset attribution, SDK integration, and absence of development-only controls.
- Record the exact source revision or immutable source-state identifier used for the package.

### Files likely affected

- `release/pixel-forge-arena-yandex.zip`
- `RELEASE_AUDIT_YANDEX_GAMES.md`
- `YANDEX_RELEASE_CHECKLIST.md`
- `YANDEX_STORE_LISTING.md`
- `ASSET_LICENSES.md`
- `scripts/check-yandex-release.mjs`
- `scripts/package-yandex-release.mjs`

### Acceptance criteria

- All unit and end-to-end tests pass.
- TypeScript and production build pass.
- Yandex release checker passes.
- The ZIP contains the tested `index.html` at its root and no source-only or development files.
- The artifact’s actual size is recorded accurately.
- RU/EN, pause/resume, audio, fullscreen ad, rewarded ad, save/reload, orientation, and campaign completion have passed final smoke testing.
- The uploaded candidate is byte-for-byte the artifact that passed the final check.

### Manual test checklist

- [x] Run `npm test`.
- [x] Run the complete end-to-end suite.
- [x] Run the production build and Yandex release checker.
- [x] Complete the final desktop RU and EN smoke passes.
- [x] Complete the supported landscape-device pass or confirm Desktop-only metadata.
- [ ] Test Yandex SDK events and advertisement callbacks in the platform draft.
- [x] Generate the final ZIP.
- [x] Inspect ZIP structure and asset credits.
- [x] Record artifact size, checksum, and source revision.

### Local release-candidate record — 2026-08-23

- Unit QA: 28 files / 107 tests passed.
- Browser QA: all 8 release-flow scenarios passed, including RU/EN, landscape,
  portrait input blocking, pause/resume, ads, reload, and campaign completion.
- Production build and Yandex release checker passed; unpacked build size is
  5.27 MiB.
- Final archive: `release/pixel-forge-arena-yandex.zip`, 3,940,999 bytes
  (3.76 MiB).
- Archive SHA-256:
  `fb7439f7b61624ee8e1712ba1946e0b8d4c4552f1398144448f6b988b4b4989d`.
- Release-input SHA-256:
  `0d470efd6741b4af8dd63071d8bba459ad75342223a11a1951faf2cd41c539ba`.
  Git metadata is unavailable in this workspace, so this deterministic hash of
  `src/`, `public/`, `data/`, `scripts/`, `e2e/`, and the build/test configuration
  files is the immutable local source-state identifier.
- ZIP integrity passed, `index.html` is at the root, all 37 archived files match
  `dist/` byte-for-byte, credits are present, and development-only browser-test
  bridge markers are absent.
- Following the moderation feedback, the final `index.html` now creates one
  shared dynamic `/sdk.js` loader promise; the platform bridge awaits that exact
  promise before locale selection and Phaser startup. A focused unit test locks
  single initialization, and all release-flow scenarios passed with this path.
- A live-draft diagnosis found that the previous absolute `/assets/index-…js`
  resolved outside Yandex's `/app-id/revision/` archive directory and returned
  404. Vite now emits `./assets/index-…js`; a nested-path smoke with `lang=en`
  confirmed a resolved SDK locale, `html[lang=en]`, a created canvas, and zero
  failed resource requests. The release checker rejects future root asset paths.
- A smoke launched the extracted ZIP in RU and EN, entered the forge and battle,
  and verified portrait blocking/restoration with the platform SDK route stubbed.
- Remaining external gate: upload this exact checksum to the Yandex Console draft
  and verify real SDK pause/resume plus fullscreen and rewarded callbacks. Do not
  rebuild after that check; a rebuild requires a new checksum and repeat smoke.

---

## Deferred until after Release v1

The following are explicitly not part of this release pass:

- Daily arena modifiers
- Daily tasks and login streaks
- Potions
- Build presets
- Build save slots
- Fighter naming and expanded pet behavior
- Unique boss attacks or new boss AI
- Additional bosses or materials
- Roguelike offers, randomized traits, or procedural campaigns
- Large responsive/mobile UI redesign
- Architectural refactoring of scenes or destruction systems

Deferred items may be reconsidered only after Release v1 playtesting confirms that players understand material placement, revise the same fighter after a loss, and voluntarily complete or replay the five-boss campaign.
