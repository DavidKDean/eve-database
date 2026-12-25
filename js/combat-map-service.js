const { mkdir, readFile, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const hour = 3_600_000;
const day = 24 * hour;
const combatWindows = [1, 6, 12, 24, 168];
const longestWindow = Math.max(...combatWindows) * hour;
const cacheVersion = 4;
const dayKey = time => new Date(time).toISOString().slice(0, 10).replaceAll('-', '');
const recentSource = { key: 'recent', maxAge: hour, url: 'https://zkillboard.com/api/kills/' };
const liveFeed = 'https://r2z2.zkillboard.com/ephemeral/';
const validKillmailHash = hash => typeof hash === 'string' && /^[a-f0-9]{40}$/i.test(hash);
const killmailBody = row => row?.esi ?? row?.killmail ?? row;
const hasKillmailDetails = mail => Boolean(mail?.victim && Array.isArray(mail.attackers));
const killmailMetadata = row => row?.zkb ?? killmailBody(row)?.zkb;

function detailedKillmail(row) {
  const mail = killmailBody(row);
  const zkb = killmailMetadata(row);
  return zkb && !mail.zkb ? { ...mail, zkb } : mail;
}

async function killmailLocation(mail, id, get, resolveNames) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const named = resolveNames([id]).then(names => new Map(names).get(id)).catch(() => null);
  const origin = 'https://esi.evetech.net/latest/universe/';
  const system = await get(`${origin}systems/${mail.solar_system_id}/`).catch(() => null);
  const planets = system?.planets ?? [];
  const type = [
    ['stargates', system?.stargates?.includes(id)],
    ['stations', system?.stations?.includes(id)],
    ['stars', system?.star_id === id],
    ['planets', planets.some(planet => planet.planet_id === id)],
    ['moons', planets.some(planet => planet.moons?.includes(id))],
    ['asteroid_belts', planets.some(planet => planet.asteroid_belts?.includes(id))]
  ].find(([, matches]) => matches)?.[0];
  const object = type ? await get(`${origin}${type}/${id}/`).catch(() => null) : null;
  const position = mail.victim.position;
  const meters = Math.hypot(...['x', 'y', 'z'].map(axis => position?.[axis] - object?.position?.[axis]));
  const name = object?.name ?? await named;
  return name ? { name, meters: Number.isFinite(meters) ? meters : null } : null;
}

function combatArchiveSource(start) {
  const key = dayKey(start);
  return { key, maxAge: day, url: `https://r2z2.zkillboard.com/history/raw/${key}.json` };
}

function compactKillmails(payload, reports) {
  if (!payload || typeof payload !== 'object') throw new Error('Unexpected killmail response');
  const rows = Object.values(payload);
  const result = rows.map(row => {
    const mail = killmailBody(row);
    const time = Date.parse(mail?.killmail_time);
    if (!Number.isSafeInteger(mail?.killmail_id) || !Number.isSafeInteger(mail.solar_system_id) ||
        !Number.isFinite(time)) throw new Error('Invalid killmail record');
    const type = mail.victim?.ship_type_id;
    const metadata = row.zkb ?? mail.zkb;
    const value = metadata?.totalValue;
    const hash = [metadata?.hash, row.hash, row.killmail_hash, mail.killmail_hash].find(validKillmailHash);
    const position = ['x', 'y', 'z'].map(axis => mail.victim?.position?.[axis]);
    if (reports && hasKillmailDetails(mail)) reports.set(mail.killmail_id, detailedKillmail(row));
    return [mail.killmail_id, time, mail.solar_system_id, Number.isSafeInteger(type) ? type : null,
      Array.isArray(mail.attackers) ? mail.attackers.length : null, Number.isFinite(value) ? value : null,
      hash ?? null, ...(position.every(Number.isFinite) ? [position] : [])];
  });
  return result;
}

function createCombatActivitySources(directory, fetchSource, clock) {
  const cache = new Map();
  let loadQueue = Promise.resolve();
  let backoffUntil = 0;
  let oldestCachedDay;
  const live = { kills: new Map(), reports: new Map(), revision: 0, retryAt: 0 };
  const livePath = path.join(directory, 'live-ticker.json');
  let cursor;
  let cursorLoaded = false;

  async function fetchKillSource(url) {
    const response = await fetchSource(url, {
      headers: { 'User-Agent': 'EVE Database Combat Map (desktop app)', 'Accept-Encoding': 'gzip' },
      signal: AbortSignal.timeout(30_000)
    });
    if (response.status === 429 || (response.status === 403 && url.startsWith('https://r2z2.zkillboard.com/'))) {
      const header = response.headers.get('Retry-After') ?? '';
      const wait = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - clock();
      backoffUntil = clock() + Math.max(5 * 60_000, Number.isFinite(wait) ? wait : 0);
    }
    return response;
  }

  function needsRefresh(entry, maxAge) {
    return entry.data?.version !== cacheVersion || clock() - entry.data.fetchedAt >= maxAge;
  }

  async function download({ key, maxAge, url, systemId }, entry) {
    const filename = path.join(directory, key + '.json');
    if (!entry.data && systemId === undefined) {
      try {
        const saved = JSON.parse(await readFile(filename, 'utf8'));
        if (Array.isArray(saved.kills) && Number.isFinite(saved.fetchedAt)) entry.data = saved;
      } catch {}
    }
    if (!needsRefresh(entry, maxAge)) return;
    if (clock() < backoffUntil) {
      entry.error = true;
      entry.retryAt = backoffUntil;
      return;
    }
    try {
      const response = await fetchKillSource(url);
      if (!response.ok) throw new Error('Killmail source returned HTTP ' + response.status);
      const reports = key === recentSource.key || systemId !== undefined ? new Map() : undefined;
      const kills = compactKillmails(await response.json(), reports);
      entry.data = { version: cacheVersion, fetchedAt: clock(), kills,
        ...(reports?.size && { reports: Object.fromEntries(reports) }) };
      entry.error = false;
      if (systemId === undefined) {
        try {
          await mkdir(directory, { recursive: true });
          await writeFile(filename + '.tmp', JSON.stringify(entry.data));
          await rename(filename + '.tmp', filename);
        } catch {
          // The current session still has the response if the cache is unavailable.
        }
      }
    } catch {
      entry.error = true;
      entry.retryAt = Math.max(clock() + (systemId === undefined ? hour : 60_000), backoffUntil);
    }
  }

  async function advanceLive() {
    if (clock() < backoffUntil) return;
    if (!cursorLoaded) {
      cursorLoaded = true;
      try {
        const saved = JSON.parse(await readFile(livePath, 'utf8'));
        if (saved.version === cacheVersion && Number.isSafeInteger(saved.sequence) && saved.sequence > 0 &&
            clock() - saved.fetchedAt < day && Array.isArray(saved.kills)) {
          cursor = saved.sequence;
          live.fetchedAt = saved.fetchedAt;
          for (const row of saved.kills) if (row[1] >= clock() - hour) live.kills.set(row[0], row);
          for (const id of live.kills.keys()) {
            if (hasKillmailDetails(saved.reports?.[id])) live.reports.set(id, saved.reports[id]);
          }
          live.revision++;
        }
        if (Number.isFinite(saved.backoffUntil) && saved.backoffUntil > clock()) {
          backoffUntil = Math.max(backoffUntil, saved.backoffUntil);
          live.error = true;
          return;
        }
      } catch {}
    }
    let saveCursor = false;
    try {
      if (cursor === undefined || clock() - live.fetchedAt >= day) {
        const response = await fetchKillSource(liveFeed + 'sequence.json');
        if (!response.ok) throw new Error('Live sequence unavailable');
        const { sequence } = await response.json();
        if (!Number.isSafeInteger(sequence) || sequence < 1) throw new Error('Invalid live sequence');
        cursor = sequence;
        live.fetchedAt = clock();
        saveCursor = true;
      }
      for (let count = 0; count < 24; count++) {
        const response = await fetchKillSource(liveFeed + cursor + '.json');
        if (response.status === 404) break;
        if (!response.ok) throw new Error('Live killmail unavailable');
        const report = await response.json();
        if (report.sequence_id !== undefined && report.sequence_id !== cursor) throw new Error('Unexpected live sequence');
        const [row] = compactKillmails([report]);
        if (row[1] >= clock() - hour) {
          live.kills.set(row[0], row);
          const mail = killmailBody(report);
          if (hasKillmailDetails(mail)) live.reports.set(row[0], detailedKillmail(report));
          live.revision++;
        }
        cursor++;
        saveCursor = true;
        await delay(250);
      }
      live.error = false;
      live.fetchedAt = clock();
      live.retryAt = clock() + 12_000;
    } catch {
      live.error = true;
      live.retryAt = Math.max(clock() + 60_000, backoffUntil);
    }
    if (saveCursor || backoffUntil > clock()) {
      try {
        await mkdir(directory, { recursive: true });
        await writeFile(livePath + '.tmp', JSON.stringify({
          version: cacheVersion, sequence: cursor, fetchedAt: live.fetchedAt, backoffUntil,
          kills: [...live.kills.values()], reports: Object.fromEntries(live.reports)
        }));
        await rename(livePath + '.tmp', livePath);
      } catch {}
    }
  }

  function getLive() {
    for (const [id, row] of live.kills) {
      if (row[1] >= clock() - hour) continue;
      live.kills.delete(id);
      live.reports.delete(id);
    }
    if (!live.pending && clock() >= Math.max(live.retryAt, backoffUntil)) {
      live.pending = true;
      loadQueue = loadQueue.then(advanceLive).finally(() => { live.pending = false; });
    }
    return live;
  }

  function getEntry(source) {
    let entry = cache.get(source.key);
    if (!entry) {
      entry = { systemId: source.systemId };
      cache.set(source.key, entry);
    }
    entry.lastUsed = clock();
    if (!entry.pending && clock() >= (entry.retryAt ?? 0) &&
        needsRefresh(entry, source.maxAge)) {
      entry.pending = true;
      loadQueue = loadQueue.then(() => download(source, entry)).finally(() => { entry.pending = false; });
    }
    return entry;
  }

  function pruneArchives(now) {
    for (const [key, entry] of cache) {
      if (entry.systemId !== undefined && !entry.pending && now - entry.lastUsed > hour) cache.delete(key);
    }
    const oldestDay = dayKey(Math.floor((now - longestWindow) / day) * day);
    if (oldestDay === oldestCachedDay) return;
    oldestCachedDay = oldestDay;
    for (const key of cache.keys()) {
      if (key !== recentSource.key && key < oldestDay) cache.delete(key);
    }
  }

  function findReport(id) {
    const known = live.reports.get(id) ?? cache.get(recentSource.key)?.data?.reports?.[id];
    if (known) return known;
    for (const entry of cache.values()) {
      if (entry.systemId !== undefined && entry.data?.reports?.[id]) return entry.data.reports[id];
    }
  }
  return { getEntry, getLive, pruneArchives, findReport };
}

function summarizeCombatActivity(now, oldest, recent, archiveDays, entries) {
  const kills = new Map();
  const inWindow = row => row[1] >= oldest && row[1] <= now;
  for (const { data } of entries.toReversed()) {
    for (const row of data?.kills ?? []) {
      if (!inWindow(row)) continue;
      const previous = kills.get(row[0]);
      const preferred = !previous || row[3] ? row : previous;
      const hash = preferred[6] ?? previous?.[6] ?? row[6];
      kills.set(row[0], hash && !preferred[6] ? [...preferred.slice(0, 6), hash]
        : preferred.length > 7 ? preferred.slice(0, 7) : preferred);
    }
  }
  const archives = archiveDays.filter(({ entry }) => entry.data)
    .map(({ start }) => [Math.max(oldest, start), start + day]);
  let firstSample = Infinity;
  let lastSample = -Infinity;
  for (const row of recent.data?.kills ?? []) {
    if (!inWindow(row)) continue;
    firstSample = Math.min(firstSample, row[1]);
    lastSample = Math.max(lastSample, row[1]);
  }
  return {
    oldest, now, archives, sampled: firstSample <= lastSample ? [firstSample, lastSample] : null,
    incompleteSources: entries.filter(entry => entry.error && !entry.data).length,
    fetchedAt: recent.data?.fetchedAt ?? null, recentStale: Boolean(recent.error),
    kills: [...kills.values()].sort((a, b) => b[1] - a[1])
  };
}

function createCombatNameResolver(resolveNames, clock) {
  const names = new Map();
  const maximumNames = 4096;
  return async ids => {
    const now = clock();
    const result = new Map();
    const unknown = [];
    for (const id of new Set(ids)) {
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      const entry = names.get(id);
      if (entry?.expiresAt > now) result.set(id, entry.name);
      else unknown.push(id);
    }
    if (!unknown.length) return result;
    const resolved = await resolveNames(unknown).catch(() => []);
    const expiresAt = clock() + hour / 2;
    for (const [id, name] of resolved) {
      if (!name) continue;
      names.delete(id);
      names.set(id, { name, expiresAt });
      result.set(id, name);
    }
    while (names.size > maximumNames) names.delete(names.keys().next().value);
    return result;
  };
}

function createCombatMapService(directory, fetchSource, clock = Date.now, resolveNames = async () => []) {
  const { getEntry, getLive, pruneArchives, findReport } = createCombatActivitySources(directory, fetchSource, clock);
  const reports = new Map();
  const resolveCombatNames = createCombatNameResolver(resolveNames, clock);

  async function getReport({ id, hash, timestamp, deferLocation, locationOnly }) {
    if (!Number.isSafeInteger(id) || id <= 0 || (hash != null && !validKillmailHash(hash))) {
      return { error: 'Invalid killmail reference.' };
    }
    const key = `${id}:${hash ?? ''}`;
    let entry = reports.get(key);
    if (!entry) {
      entry = createReport(id, hash, timestamp);
      if (reports.size >= 50) reports.delete(reports.keys().next().value);
      reports.set(key, entry);
    }
    const result = await entry.pending;
    if (result.error) {
      if (reports.get(key) === entry) reports.delete(key);
      return result;
    }
    if (locationOnly) return { location: await entry.location };
    if (deferLocation && entry.location && !entry.locationSettled) return { ...result, locationPending: true };
    return { ...result, metadata: { ...result.metadata, location: await entry.location ?? null } };
  }

  function createReport(id, hash, timestamp) {
    const entry = {};
    const options = {
      headers: { 'User-Agent': 'EVE Database Combat Map (desktop app)', 'X-Compatibility-Date': '2026-11-19' }
    };
    const get = async url => {
      const response = await fetchSource(url, { ...options, signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error('Killmail request failed');
      return response.json();
    };
    entry.pending = (async () => {
      let mail = findReport(id);
      let zkb = mail?.zkb;
      const fetchMail = () => get(`https://esi.evetech.net/killmails/${id}/${hash}/`);
      const knownMail = !mail && validKillmailHash(hash) ? fetchMail().catch(() => null) : null;
      if (!zkb) {
        const rows = await get(`https://zkillboard.com/api/kills/killID/${id}/`).catch(() => []);
        const row = Array.isArray(rows) && rows.find(row => killmailBody(row)?.killmail_id === id);
        const body = killmailBody(row);
        if (!mail && hasKillmailDetails(body)) mail = body;
        zkb = killmailMetadata(row);
        hash ??= zkb?.hash ?? row?.hash ?? row?.killmail_hash;
        if (!mail && !validKillmailHash(hash) && Number.isFinite(timestamp) &&
            timestamp >= clock() - 8 * day && timestamp <= clock()) {
          const index = await get(`https://r2z2.zkillboard.com/history/${dayKey(timestamp)}.json`);
          hash = index?.[id];
        }
      }
      if (!mail && !validKillmailHash(hash)) return { error: 'The feed has no report reference for this kill.' };
      mail ??= await (knownMail ?? fetchMail());
      if (mail?.killmail_id !== id || !hasKillmailDetails(mail)) {
        throw new Error('Unexpected killmail response');
      }
      if (Number.isSafeInteger(zkb?.locationID) && zkb.locationID > 0) {
        entry.location = killmailLocation(mail, zkb.locationID, get, resolveCombatNames)
          .catch(() => null).finally(() => { entry.locationSettled = true; });
      }
      const ids = [mail.solar_system_id, ...[mail.victim, ...mail.attackers].flatMap(pilot =>
        [pilot.character_id, pilot.corporation_id, pilot.alliance_id, pilot.faction_id])];
      const types = new Set([mail.victim.ship_type_id, ...mail.attackers.flatMap(pilot =>
        [pilot.ship_type_id, pilot.weapon_type_id])]);
      function addItemTypes(items) {
        for (const item of items) {
          types.add(item.item_type_id);
          if (item.items?.length) addItemTypes(item.items);
        }
      }
      addItemTypes(mail.victim.items ?? []);
      const date = mail.killmail_time?.slice(0, 10);
      const [names, typeNames, hullPrices] = await Promise.all([
        resolveCombatNames(ids),
        resolveCombatNames(types),
        Number.isSafeInteger(mail.victim.ship_type_id) && Number.isFinite(zkb?.destroyedValue) && date
          ? get(`https://zkillboard.com/api/prices/${mail.victim.ship_type_id}/`).catch(() => null)
          : null
      ]);
      const hullPriceDate = Object.keys(hullPrices ?? {}).filter(day =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= date && Number.isFinite(hullPrices[day])
      ).sort().at(-1);
      const hullValue = hullPrices?.[hullPriceDate];
      const metadata = {
        verified: validKillmailHash(hash ?? zkb?.hash),
        ...Object.fromEntries(['points', 'destroyedValue', 'droppedValue', 'fittedValue', 'totalDroppableValue', 'totalValue']
          .filter(key => Number.isFinite(zkb?.[key])).map(key => [key, zkb[key]])),
        hullValue: Number.isFinite(hullValue) ? hullValue : null
      };
      return { mail, names: [...names], typeNames: [...typeNames], metadata };
    })().catch(() => ({ error: 'The full killmail is currently unavailable. Try opening it again later.' }));
    return entry;
  }

  return function combatActivity(request) {
    if (request?.report) return getReport(request.report);
    const { hours, revision } = request ?? {};
    const systemId = request?.systemId;
    if (!combatWindows.includes(hours)) throw new Error('Invalid combat map window');
    if (systemId !== undefined && (!Number.isSafeInteger(systemId) || systemId <= 0)) {
      throw new Error('Invalid solar system');
    }
    const now = clock();
    pruneArchives(now);
    const oldest = now - hours * hour;
    if (systemId !== undefined) {
      const entry = getEntry({
        systemId, key: `system-${systemId}-${hours}`, maxAge: 60_000,
        url: `https://zkillboard.com/api/kills/solarSystemID/${systemId}/pastSeconds/${hours * 3600}/`
      });
      const loading = Boolean(entry.pending);
      const version = JSON.stringify([hours, systemId, Math.floor(now / 60_000),
        entry.data?.fetchedAt, loading, Boolean(entry.error)]);
      if (revision === version) return { revision: version, unchanged: true, loading };
      const kills = (entry.data?.kills ?? []).filter(row => row[2] === systemId && row[1] >= oldest && row[1] <= now)
        .sort((a, b) => b[1] - a[1]);
      return { revision: version, loading, kills, incompleteSources: Number(Boolean(entry.error)) };
    }
    const midnight = Math.floor(now / day) * day;
    const recent = getEntry(recentSource);
    const archiveDays = [];
    for (let start = midnight - day; start + day > oldest; start -= day) {
      archiveDays.push({ start, entry: getEntry(combatArchiveSource(start)) });
    }
    const entries = [recent, ...archiveDays.map(({ entry }) => entry)];
    const live = hours === 1 && request.live === true ? getLive() : null;
    const ticker = Boolean(live && request.ticker === true);
    const loading = entries.some(entry => entry.pending) || Boolean(live?.pending);
    const version = JSON.stringify([hours, midnight, Math.floor(now / 60_000),
      ...entries.map(entry => [entry.data?.fetchedAt, Boolean(entry.pending), Boolean(entry.error)]),
      ...(live ? [[live.revision, ticker ? Boolean(live.fetchedAt) : live.fetchedAt, Boolean(live.error), ticker]] : [])]);
    if (revision === version) return { revision: version, unchanged: true, loading };

    const sources = live ? [{ data: { kills: live.kills.values() } }, ...entries] : entries;
    const result = summarizeCombatActivity(now, oldest, recent, archiveDays, sources);
    if (ticker) {
      result.killCount = result.kills.length;
      result.kills = result.kills.slice(0, 15);
    }
    return { revision: version, loading, ...result, ...(live && {
      liveUnavailable: Boolean(live.error), fetchedAt: Math.max(result.fetchedAt ?? 0, live.fetchedAt ?? 0) || null
    }) };
  };
}

module.exports = { createCombatMapService, combatWindows };
