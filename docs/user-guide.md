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

### Pilot location

Under Map search, choose **Enable location** and authorize the active pilot with EVE (`esi-location.read_location.v1`). Map opens centered on the active pilot’s system when location is available. A gold pin marks the pilot independently of the selected system. Click the pin or its offscreen arrow to return to the pilot. Check **Follow pilot** to center on the pilot now and after each system jump. After a jump, the Map pans smoothly to your new system while keeping your zoom, rotation, and tilt. Drag or zoom to interrupt the pan. If you prefer reduced motion in your system settings, the Map recenters immediately. The Map remembers the setting. While you stay in the same system, you can browse freely without refreshes moving the camera. The panel shows the station name when docked at an NPC station, a docking status in a player structure, or **In space**. The Map refreshes the location every 15 seconds while visible. Use **Refresh** to check again.

Choose **Options → Set route end** to plan from your pilot’s current system. The start follows the pilot as they jump. Choose **Set route start** first for a fixed departure, or to plan without location access. Use **Clear route** to start over.

### Send a route to EVE

Add any waypoints in travel order. With your pilot logged in to the EVE client, choose **Send route to EVE** next to **Clear route**. The first time you send, approve waypoint access for that character. The EVE developer application must have the `esi-ui.write_waypoint.v1` scope enabled.

Check the character and ordered stops. The review skips the starting system by default when you’re already there. **Replace current route** clears the in-game waypoints on the first request. **Append to current route** adds the stops after your existing ones. Confirm with **Send route to EVE**. EVE calculates the jumps between stops using its own route settings.

If sending stops partway through, check the in-game route before trying again. **Clear route** clears only the plan in EVE Database.

### Activity

Combat Map plots zKillboard reports by solar system. It supports 1h, 6h, 12h, 24h, and 7-day windows, with system search, stargates, and links to individual killmails. The map itself uses bundled CCP static data and remains browsable offline.

The app caches the recent zKillboard sample and downloads available completed UTC archives as needed. The coverage bar measures time backed by completed archives. The recent sample is shown separately with its observed time range, and unavailable sources are indicated in the view. Refresh checks the local cache and respects the source’s cache intervals. [zKillboard API](https://zkillboard.com/api/docs/) · [CCP Static Data](https://developers.eveonline.com/docs/services/static-data/)
