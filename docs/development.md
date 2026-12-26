# Development and releases

[Documentation index](README.md)

## Browser release checks

After `npm ci`, run `node scripts/browser-models.js` and then `npm run test:browser -- --isolated-models` to reproduce the Windows release checks in Chrome. The first command downloads about 528 MiB into `.build/browser-models` on an empty cache. It verifies the pinned index and each file's SHA-256 and reuses verified files on later runs. The browser suite checks the cache offline and excludes the workspace resource library and EVE client.

Run one graphics-heavy Chrome suite at a time. On software WebGL, competing draws can cause Chrome to skip intermediate frames during short camera animations.

If a new preview requests a missing file, look up the reported key in `assets/ships/ship_preview/resources.json`, add its resource name to `scripts/browser-models.txt`, and run both commands again. Keep the preview open through the effects pass and exercise the camera. A hull can render before its effects request additional meshes and textures. Include dependencies requested during short-lived views, such as moons loaded while navigating between planets.

## Start the app

1. Install Node.js 22.12 or later, including npm.
2. Open a terminal in this folder and run `npm install`.
3. Run `npm start` for the desktop app or `npm run browser` for the [local browser app](http://127.0.0.1:47654/).

Run `npm run bundle:startup` to test the [bundled startup page](http://127.0.0.1:47654/index.bundled.html) with the local browser host. Packaged builds generate the same data and core JavaScript bundles from the deferred scripts in `index.html`. Combat Map loads its own bundle when opened. Fitting loads its shared statistics bundle when a hull or saved fit needs it. Killmails and fit-specific data remain on demand.

Both commands load the workspace source. Reload the browser after frontend edits. Restart the local browser command after changes to the server or its list of allowed frontend scripts.

Solar System View loads the selected system’s shard on demand. To regenerate the shards, run `node scripts/data/update-solar-systems.js <sde-directory>` with the `mapStars`, `mapSolarSystems`, `mapPlanets`, `mapMoons`, `mapAsteroidBelts`, `mapStargates`, `npcStations`, `npcCorporations`, and `stationOperations` JSON Lines tables from one CCP SDE release. The initial data uses release `20261217T111834Z`. Orbit circles use the projected static object positions. [CCP Static Data documentation](https://developers.eveonline.com/docs/services/static-data/)

On Windows, the workspace browser profile uses `%LOCALAPPDATA%\EVE Database\browser`. Its default model packs folder is `model-packs` inside that profile.

Run `npm run build:win` to create Setup, its block map, and `latest.yml` in `dist/v<version>/`. The build verifies the installer before replacing the same version or removing recognized older distributions. A failed build leaves the previous distribution available. Keep the app ID, package name and installation directory stable across releases.

For a hosted build, use `npm run build:win -- --config.publish.provider=generic --config.publish.url=https://your-release-host.example/path`. Upload the Setup executable and its block map to that URL, then publish the generated `latest.yml` after both files are available. Keep versioned assets available for differential downloads. Use a Windows signing certificate for publicly distributed builds. The build command creates the files locally and leaves publishing to the release operator.

The [Windows release workflow](../.github/workflows/windows-release.yml) builds and publishes updates to [GitHub Releases](https://github.com/DavidKDean/eve-database/releases). Update the version in `package.json` and `package-lock.json`, commit it, then push a matching stable tag such as `v1.0.3`. The workflow runs the fitting regression, verifies the installer against `latest.yml`, and publishes Setup, its block map, and the manifest. An annotated Git tag supplies the release notes. Running the workflow manually builds and verifies the files without publishing.

Use an increasing integer for each model release. Verify [offline coverage](3d-viewer.md#auditing-offline-coverage), then publish the desktop archives, `manifest.json` and `model-pack-index-v<version>.json.gz` together under `models-v<version>`. The updater reads byte ranges from the exact uncompressed tar files used to generate the index. Keep published assets immutable and the app release marked Latest.

When raising the app’s bundled minimum version, copy the manifest to `js/model-packs-v<version>.json`, copy the compressed index into `js/` and update the import in `js/model-pack-updates.js`. Publish the model assets first. Keep older releases available for earlier installers.

If publishing a tag fails before the release is created, run **Windows release** from `main` with the existing tag in the **release_tag** field. The workflow checks out and verifies that tag before publishing.

In the installed app, open the **Settings** gear and choose **Check for updates**. Choose **Download**, then **Restart to update**. Characters, saved fits, and training plans are stored in the Windows user profile and are retained during the upgrade.

Run `npm run build:win:zip` for an extract-and-run Windows build. Extract the ZIP to a folder, then open `EVE Database.exe`.

After restarting your computer, run `npm run browser` again before using a saved browser tab. Opening `index.html` directly works for the offline reference, but character sign-in requires the local browser app at `http://127.0.0.1:47654/`.

## Project folders

| Folder | Contents |
| --- | --- |
| `js/`, `css/` | Electron and browser app code and styles |
| `data/` | Bundled EVE data, including ship records, fittings, skills, and Ship Tree layouts |
| `assets/` | Images, fonts, and offline ship previews |
| `scripts/data/` | Static data updates and their shared helpers |
| `scripts/artwork/` | 3D preview preparation and SKIN icon extraction |
| `assets/originals/client-artwork/` | Extracted EVE client artwork |
| `assets/originals/ship-references/` | Saved ship reference artwork |
| `assets/originals/archived-artwork/`, `assets/originals/archived-icons/` | Archived artwork and icons |
| `data/solar-sde/` | Local CCP JSONL inputs for `node scripts/data/update-solar-systems.js data/solar-sde` |
| `scripts/local/` | Local capture and diagnostic scripts |
| `docs/reports/` | Local test reports, measurements, and screenshots |
| `dist/` | Generated Windows builds and installers |
| `node_modules/` | Dependencies installed by npm |

Fitting rules live in `js/fitting-calculations.js` and the fitting screen lives in `js/ship-fitting.js`. The fitting regression script loads the calculation file directly. Blueprint production, research, and invention live in `js/industry.js`. The ship overview and fitting screen share the preview lifecycle in `js/ship-model.js`.

## Refresh generated data

To refresh the bundled ship records, download `types`, `groups`, `factions`, `shipTreeGroups`, `typeElements`, `shipTreeElements`, `typeDogma`, `dogmaAttributes`, `typeBonus`, and `certificates` from the same release, then run `node scripts/data/update-ship-data.js <table-directory> <release-id>`. Pass the EVE cache root containing `tq` and `ResFiles` as an optional third argument to refresh the official characteristic icons. Screenshot-verified characteristics and mastery tiers take precedence.

To refresh ship bonus link destinations, run `node scripts/data/update-ship-bonus-links.js <table-directory>/typeBonus.jsonl` using the same release as the ship records.

To refresh the Modules page categories after updating the fitting data, run `node scripts/data/update-module-categories.js <table-directory> <release-id>` with the `types`, `groups`, and `marketGroups` JSONL tables from the same release.

To refresh Module Show Info, run `node scripts/data/update-module-details.js <table-directory> <release-id> [client-cache-root]` with `types`, `groups`, `typeDogma`, `dogmaAttributes`, `dogmaUnits`, `icons`, `metaGroups`, `blueprints`, and `typeMaterials`. Supply the client cache root to bundle the matching icons for offline use.

To refresh the Items directory, regenerate Module details from the same release first so both catalogues agree on charge compatibility. Run `node scripts/data/update-item-catalogue.js <table-directory> <release-id> [client-cache-root]` with `types`, `groups`, `categories`, `typeDogma`, `dogmaAttributes`, `dogmaUnits`, `icons`, `typeMaterials`, and `blueprints`. Pass the EVE shared cache root to bundle matching icons from the client.
