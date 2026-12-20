# User guide

[Documentation index](README.md)

## Character profiles

In the desktop or local browser app, click **Profiles → Connect EVE Character**. Sign in with CCP, choose a pilot, and approve skills, training queue, active implants, and saved fittings access together. Repeat to connect more pilots. Choose **Update EVE Permissions** for a previously linked pilot with limited access.

Imported skill levels follow ESI's active levels for ship unlocks and mastery. **Refresh** loads the latest character data. The last successful sync remains available offline.

## Skill training

Connect a pilot and open **Skills → Skill Training** to set target levels. Each pilot has their own plan. The planner adds prerequisites in order and estimates training time using the last synced attributes and the selected Alpha or Omega rate. Use **Copy to Training Plan** to reorder pending in-game queue levels in your plan. Ship pages can add missing flight skills directly to the plan.

## Ship fitting

Open **Fitting** or choose **Fit Ship** on a hull's page. Save fits locally, check slot and hardpoint limits, and copy or paste English EFT fits using EVE's clipboard format. The builder also checks rig size, calibration, and subsystem slots.

**Import Saved Fits from EVE** loads fits saved by your linked pilot. The EVE Developer Portal configuration for character sign-in must enable `esi-skills.read_skills.v1`, `esi-skills.read_skillqueue.v1`, `esi-clones.read_implants.v1`, `esi-fittings.read_fittings.v1`, and `esi-fittings.write_fittings.v1`.

The offline skill and fitting reference uses [CCP's Static Data Export](https://developers.eveonline.com/docs/services/static-data/). To refresh it, download the `groups`, `types`, `typeDogma`, `dogmaAttributes`, `dogmaEffects`, and `cloneGrades` JSONL tables from the same release, then run `node scripts/data/update-planning-data.js <table-directory> <release-id>`.

## Combat Map

Combat Map plots zKillboard reports by solar system. It supports 1h, 6h, 12h, 24h, and 7-day windows, with system search, stargates, and links to individual killmails. The map itself uses bundled CCP static data and remains browsable offline.

The app caches the recent zKillboard sample and downloads available completed UTC archives as needed. The coverage bar measures time backed by completed archives. The recent sample is shown separately with its observed time range, and unavailable sources are indicated in the view. Refresh checks the local cache and respects the source’s cache intervals. [zKillboard API](https://zkillboard.com/api/docs/) · [CCP Static Data](https://developers.eveonline.com/docs/services/static-data/)
