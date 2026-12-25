const { app, ipcMain, safeStorage, shell } = require('electron');
const { createHash, createPublicKey, randomBytes, verify } = require('node:crypto');
const { createServer } = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const issuer = 'https://login.eveonline.com';
const esi = 'https://esi.evetech.net';
const bundledClientId = 'e745ac84d8dd4564b53daf0b25087706';
const redirect = new URL('http://127.0.0.1:47653/eve/callback');
const scopes = ['esi-skills.read_skills.v1', 'esi-skills.read_skillqueue.v1'];
const fittingReadScope = 'esi-fittings.read_fittings.v1';
const locationReadScope = 'esi-location.read_location.v1';
const waypointWriteScope = 'esi-ui.write_waypoint.v1';
const fittingWriteScope = 'esi-fittings.write_fittings.v1';
const implantReadScope = 'esi-clones.read_implants.v1';
const attributeNames = ['intelligence', 'memory', 'perception', 'willpower', 'charisma'];
const userAgent = `EVE-Database/${app.getVersion()}`;
let metadata;
let keys;

class CharacterError extends Error {}

async function requestJson(url, options = {}) {
  const { headers, ...request } = options;
  let response;
  try {
    response = await fetch(url, {
      ...request,
      headers: { 'User-Agent': userAgent, ...headers },
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    throw new CharacterError('Could not reach EVE Online. Check your connection and try again.');
  }
  if (response.status === 429 || response.status === 420) {
    throw new CharacterError('EVE Online is limiting requests. Try again in a few minutes.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new CharacterError('EVE Online denied access. Connect the character again and approve the requested permissions.');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    if (error?.error === 'invalid_grant') {
      throw new CharacterError('EVE sign-in has expired. Connect the character again.');
    }
    if (error?.error === 'invalid_client') {
      throw new CharacterError('EVE Online rejected the Client ID. Check your EVE application setup.');
    }
    throw new CharacterError(`EVE Online could not complete the request (HTTP ${response.status}).`);
  }
  return response.status === 204 ? undefined : response.json();
}

async function getSsoMetadata() {
  if (metadata) return metadata;
  const data = await requestJson(`${issuer}/.well-known/oauth-authorization-server`);
  for (const endpoint of ['authorization_endpoint', 'token_endpoint', 'jwks_uri']) {
    if (new URL(data[endpoint]).origin !== issuer) throw new Error('Unexpected SSO endpoint');
  }
  metadata = data;
  return data;
}

async function verifyCharacter(token, clientId, metadata) {
  const [header, payload, signature, extra] = token.split('.');
  if (!header || !payload || !signature || extra !== undefined) throw new Error('Invalid EVE token');
  const { kid, alg } = JSON.parse(Buffer.from(header, 'base64url'));
  if (!['RS256', 'ES256'].includes(alg) || !kid) throw new Error('Unexpected EVE signing algorithm');
  if (!keys?.some(key => key.kid === kid)) keys = (await requestJson(metadata.jwks_uri)).keys;
  const key = keys.find(key => key.kid === kid && (!key.alg || key.alg === alg) &&
    (alg === 'ES256' ? key.kty === 'EC' && key.crv === 'P-256' : key.kty === 'RSA'));
  if (!key || !verify('sha256', Buffer.from(`${header}.${payload}`), {
    key: createPublicKey({ key, format: 'jwk' }),
    ...(alg === 'ES256' ? { dsaEncoding: 'ieee-p1363' } : {})
  }, Buffer.from(signature, 'base64url'))) {
    throw new Error('Invalid EVE token signature');
  }
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  const audience = [claims.aud].flat();
  const granted = Array.isArray(claims.scp) ? claims.scp : String(claims.scp ?? '').split(' ');
  const id = /^CHARACTER:EVE:(\d+)$/.exec(claims.sub)?.[1];
  if (!id || ![issuer, 'logineveonline.com'].includes(claims.iss) ||
      !audience.includes(clientId) || !audience.includes('EVE Online') ||
      !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000 ||
      !scopes.every(scope => granted.includes(scope))) {
    throw new CharacterError('EVE sign-in could not be verified. Check the app setup and approve both skill permissions.');
  }
  return { id, canReadFittings: granted.includes(fittingReadScope), canWriteFittings: granted.includes(fittingWriteScope),
    canReadImplants: granted.includes(implantReadScope), canReadLocation: granted.includes(locationReadScope),
    canWriteWaypoints: granted.includes(waypointWriteScope) };
}

async function exchangeToken(clientId, parameters) {
  const metadata = await getSsoMetadata();
  const token = await requestJson(metadata.token_endpoint, {
    method: 'POST',
    body: new URLSearchParams({ client_id: clientId, ...parameters })
  });
  const identity = await verifyCharacter(token.access_token, clientId, metadata);
  return { ...identity, accessToken: token.access_token, refreshToken: token.refresh_token };
}

function waitForAuthorization(authorizationUrl, state, signal, launch) {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      response.setHeader('Connection', 'close');
      if (settled) {
        response.writeHead(410).end();
        return;
      }
      const callback = new URL(redirect);
      callback.search = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : '';
      const requestPath = request.url.split('?', 1)[0];
      if (request.method !== 'GET' || request.headers.host !== redirect.host || requestPath !== redirect.pathname) {
        response.writeHead(404).end();
        return;
      }
      const valid = callback.searchParams.get('state') === state;
      const code = callback.searchParams.get('code');
      const problem = callback.searchParams.get('error');
      const denied = Boolean(problem);
      response.writeHead(valid && (code || denied) ? 200 : 400, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer'
      });
      if (!valid || (!code && !denied)) {
        response.end('This sign-in link is invalid. Return to EVE Database and try again.');
        return;
      }
      response.end(denied ? 'Sign-in cancelled. You can return to EVE Database.' :
        'Sign-in received. Return to EVE Database to finish connecting your character.');
      const message = problem === 'invalid_scope'
        ? 'Check that the requested permissions are enabled in the EVE Developer Portal.'
        : 'EVE sign-in was cancelled.';
      finish(denied ? new CharacterError(message) : null, code);
    });
    const cancel = () => finish(new CharacterError('EVE sign-in was cancelled.'));
    const timer = setTimeout(() => finish(new CharacterError('EVE sign-in timed out. Try again.')), 5 * 60 * 1000);
    let settled = false;

    function finish(error, code) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      server.close();
      if (error) reject(error);
      else resolve(code);
    }

    if (signal.aborted) {
      cancel();
      return;
    }
    signal.addEventListener('abort', cancel, { once: true });
    server.on('error', error => finish(new CharacterError(error.code === 'EADDRINUSE' ?
      'The local EVE sign-in port is busy. Close any other EVE Database session and try again.' :
      'Could not open the local EVE sign-in window.')));
    server.listen(Number(redirect.port), redirect.hostname, () => {
      if (!settled) Promise.resolve().then(() => launch(authorizationUrl.href)).catch(() =>
        finish(new CharacterError('Could not open your browser for EVE sign-in.')));
    });
  });
}

function esiRequest(route, { accessToken, ids, names, body, method } = {}) {
  const headers = { 'X-Compatibility-Date': '2026-11-19' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const data = body ?? ids ?? names;
  if (!data) return requestJson(esi + route, { headers, method });
  return requestJson(esi + route, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

async function resolveNames(ids, previousNames = []) {
  const names = new Map(previousNames);
  const missing = [...new Set(ids)].filter(id => Number.isSafeInteger(id) && !names.has(id));
  for (let i = 0; i < missing.length; i += 1000) {
    const rows = await esiRequest('/universe/names', { ids: missing.slice(i, i + 1000) });
    for (const { id, name } of rows) names.set(id, name);
  }
  return names;
}

function publicProfile(id, details, names) {
  return {
    id,
    name: details.name,
    corporation: names.get(details.corporation_id) ?? `ID ${details.corporation_id}`,
    alliance: details.alliance_id ? names.get(details.alliance_id) ?? `ID ${details.alliance_id}` : null,
    securityStatus: details.security_status
  };
}

async function fetchCharacter(id, accessToken, previous, canReadImplants) {
  const route = `/characters/${id}`;
  const [details, trained, attributes, queue, implants] = await Promise.all([
    esiRequest(route),
    esiRequest(`${route}/skills`, { accessToken }),
    esiRequest(`${route}/attributes`, { accessToken }),
    esiRequest(`${route}/skillqueue`, { accessToken }),
    canReadImplants ? esiRequest(`${route}/implants`, { accessToken }).catch(() => undefined) : undefined
  ]);
  const previousNames = [...(previous?.skills ?? []), ...(previous?.queue ?? [])]
    .filter(skill => skill.name).map(skill => [skill.id, skill.name]);
  const names = await resolveNames([
    details.corporation_id, details.alliance_id,
    ...trained.skills.map(skill => skill.skill_id),
    ...queue.map(skill => skill.skill_id)
  ], previousNames);

  return {
    ...publicProfile(id, details, names),
    canReadImplants,
    implants: Array.isArray(implants) ? implants.filter(Number.isSafeInteger) : undefined,
    updatedAt: new Date().toISOString(),
    totalSkillPoints: trained.total_sp,
    unallocatedSkillPoints: trained.unallocated_sp ?? 0,
    attributes: Object.fromEntries(attributeNames.map(name => [name, attributes[name]])),
    skills: trained.skills.map(skill => ({
      id: skill.skill_id,
      name: names.get(skill.skill_id),
      activeRank: skill.active_skill_level,
      trainedRank: skill.trained_skill_level,
      skillPoints: skill.skillpoints_in_skill
    })),
    queue: queue.map(skill => ({
      id: skill.skill_id,
      name: names.get(skill.skill_id),
      rank: skill.finished_level,
      startDate: skill.start_date,
      finishDate: skill.finish_date,
      trainingStartSp: skill.training_start_sp,
      levelEndSp: skill.level_end_sp,
      position: skill.queue_position
    })).sort((a, b) => a.position - b.position)
  };
}

function registerCharacterProfiles(isAppFrame) {
  const storePath = path.join(app.getPath('userData'), 'character-profiles.json');
  let storePromise;
  let busy = false;
  let authorization;

  function load() {
    storePromise ??= fs.readFile(storePath, 'utf8').then(JSON.parse).catch(error => {
      if (error.code === 'ENOENT') return { clientId: '', characters: [] };
      storePromise = undefined;
      throw new CharacterError('Could not read the saved EVE character profiles.');
    });
    return storePromise;
  }

  async function save(next) {
    const temporary = `${storePath}.tmp`;
    await fs.mkdir(path.dirname(storePath), { recursive: true });
    await fs.writeFile(temporary, JSON.stringify(next), { mode: 0o600 });
    await fs.rename(temporary, storePath);
    storePromise = Promise.resolve(next);
  }

  function displayState(store) {
    return {
      clientId: store.clientId || process.env.EVE_SSO_CLIENT_ID || bundledClientId,
      profiles: store.characters.map(character => character.profile)
    };
  }

  async function encrypt(token) {
    if (!token) throw new CharacterError('EVE Online did not grant access to refresh this profile.');
    return (await safeStorage.encryptStringAsync(token)).toString('base64');
  }

  async function exclusive(operation) {
    if (busy) throw new CharacterError('Another character request is in progress.');
    busy = true;
    try {
      return await operation();
    } finally {
      busy = false;
    }
  }

  async function connect({ clientId, expectedPilotId, requestWaypoints, requestLocation }, launch) {
    if (typeof clientId !== 'string' || !/^[a-z\d]{32}$/i.test(clientId)) {
      throw new CharacterError('EVE sign-in is unavailable. The configured Client ID is invalid.');
    }
    if (!await safeStorage.isAsyncEncryptionAvailable() ||
        process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text') {
      throw new CharacterError('Secure storage is unavailable on this device.');
    }
    const store = await load();
    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(32).toString('base64url');
    const controller = new AbortController();
    authorization = controller;
    try {
      const metadata = await getSsoMetadata();
      const url = new URL(metadata.authorization_endpoint);
      const requestedScopes = [...scopes, implantReadScope, fittingReadScope, fittingWriteScope];
      const linked = store.characters.find(item => item.profile.id === expectedPilotId);
      if (requestWaypoints === true || linked?.profile.canWriteWaypoints) requestedScopes.push(waypointWriteScope);
      if (requestLocation === true || linked?.profile.canReadLocation) requestedScopes.push(locationReadScope);
      url.search = new URLSearchParams({
        response_type: 'code', client_id: clientId, redirect_uri: redirect.href, scope: requestedScopes.join(' '), state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'
      });
      const code = await waitForAuthorization(url, state, controller.signal, launch);
      authorization = undefined;
      const token = await exchangeToken(clientId, {
        grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect.href
      });
      if (expectedPilotId !== undefined && token.id !== expectedPilotId) {
        throw new CharacterError('Sign in as the selected pilot to update their EVE permissions.');
      }
      if (!token.canReadFittings || !token.canWriteFittings || !token.canReadImplants) {
        throw new CharacterError('Approve active implant access and read and write access to saved fittings in EVE.');
      }
      if (requestWaypoints === true && !token.canWriteWaypoints) {
        throw new CharacterError('Approve autopilot waypoint access for this pilot in EVE.');
      }
      if (requestLocation === true && !token.canReadLocation) {
        throw new CharacterError('Approve location access for this pilot in EVE.');
      }
      locationSession = undefined;
      const previous = store.characters.find(character => character.profile.id === token.id);
      const profile = await fetchCharacter(token.id, token.accessToken, previous?.profile, token.canReadImplants);
      const character = {
        clientId, refreshToken: await encrypt(token.refreshToken),
        profile: { ...profile, canReadFittings: token.canReadFittings, canWriteFittings: token.canWriteFittings, canWriteWaypoints: token.canWriteWaypoints, canReadLocation: token.canReadLocation }
      };
      const next = { clientId, characters: [
        ...store.characters.filter(item => item.profile.id !== token.id), character
      ] };
      await save(next);
      return { ...displayState(next), connectedId: token.id };
    } finally {
      authorization = undefined;
    }
  }

  async function renewCharacterSession(id) {
    let store = await load();
    let character = store.characters.find(item => item.profile.id === id);
    if (!character) throw new CharacterError('This character is no longer connected.');
    const decrypted = await safeStorage.decryptStringAsync(Buffer.from(character.refreshToken, 'base64')).catch(() => {
      throw new CharacterError('The saved sign-in could not be read. Connect the character again.');
    });
    const token = await exchangeToken(character.clientId, { grant_type: 'refresh_token', refresh_token: decrypted.result });
    if (token.id !== id) throw new Error('Character changed during refresh');
    if ((token.refreshToken && token.refreshToken !== decrypted.result) || decrypted.shouldReEncrypt) {
      const rotated = { ...character, refreshToken: await encrypt(token.refreshToken || decrypted.result) };
      store = { ...store, characters: store.characters.map(item => item === character ? rotated : item) };
      await save(store);
      character = rotated;
    }
    return { store, character, token };
  }

  // Read public station names locally, once, on the first docked location.
  let stationNames;
  async function stationLabel(id) {
    stationNames ??= fs.readFile(path.join(__dirname, '../data/station-names.json'), 'utf8')
      .then(JSON.parse).catch(() => ({}));
    return (await stationNames)[id] || 'Station ' + id;
  }

  // Keep credentials in the main process and never save the pilot’s location.
  let locationSession;
  async function pilotLocation(id) {
    if (typeof id !== 'string' || !/^\d+$/.test(id)) throw new CharacterError('Choose a linked pilot.');
    if (!locationSession || locationSession.id !== id || Date.now() >= locationSession.until) {
      await exclusive(async () => {
        const store = await load();
        if (!store.characters.some(item => item.profile.id === id && item.profile.canReadLocation)) {
          throw new CharacterError('Approve location access for this pilot in EVE.');
        }
        const { token } = await renewCharacterSession(id);
        if (!token.canReadLocation) throw new CharacterError('Reconnect this pilot to approve location access.');
        locationSession = { id, accessToken: token.accessToken, until: Date.now() + 180000 };
      });
    }
    const session = locationSession;
    const location = await esiRequest(`/characters/${id}/location`, { accessToken: session.accessToken });
    const stationId = location.station_id;
    return {
      systemId: location.solar_system_id,
      stationName: stationId ? await stationLabel(stationId) : null,
      inStructure: Boolean(location.structure_id)
    };
  }

  async function refresh(id) {
    const { store, character, token } = await renewCharacterSession(id);
    const snapshot = await fetchCharacter(id, token.accessToken, character.profile, token.canReadImplants);
    const profile = { ...snapshot, canReadFittings: token.canReadFittings, canWriteFittings: token.canWriteFittings, canWriteWaypoints: token.canWriteWaypoints, canReadLocation: token.canReadLocation };
    const next = { ...store, characters: store.characters.map(item => item === character ? { ...item, profile } : item) };
    await save(next);
    return displayState(next);
  }

  async function listFittings(id) {
    const { token } = await renewCharacterSession(id);
    if (!token.canReadFittings) {
      throw new CharacterError('Reconnect your pilot to approve read access to saved fittings.');
    }
    const fits = await esiRequest(`/characters/${token.id}/fittings`, { accessToken: token.accessToken });
    const names = await resolveNames(fits.flatMap(fit => [fit.ship_type_id, ...fit.items.map(item => item.type_id)]));
    return fits.map(fit => ({
      id: fit.fitting_id,
      name: fit.name,
      hullId: fit.ship_type_id,
      hull: names.get(fit.ship_type_id),
      items: fit.items.map(item => ({
        name: names.get(item.type_id), flag: item.flag, quantity: item.quantity
      }))
    }));
  }

  async function saveFitting({ id, name, hullId, items } = {}) {
    const validFlag = /^(?:(?:Hi|Lo|Med)Slot[0-7]|RigSlot[0-2]|SubSystemSlot[0-3]|Cargo|DroneBay)$/;
    if (typeof id !== 'string' || !/^\d+$/.test(id) || typeof name !== 'string' ||
        !name.trim() || [...name].length > 50 || !Number.isSafeInteger(hullId) || hullId < 1 ||
        !Array.isArray(items) || items.length < 1 || items.length > 512 || items.some(item =>
          !item || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160 ||
          !validFlag.test(item.flag) || !Number.isSafeInteger(item.quantity) || item.quantity < 1)) {
      throw new CharacterError('EVE requires a named fit with at least one valid item and at most 512 entries.');
    }
    const { token } = await renewCharacterSession(id);
    if (!token.canWriteFittings) throw new CharacterError('Authorize Save Fit to EVE for this pilot first.');
    const names = [...new Set(items.map(item => item.name.trim()))];
    const { inventory_types: types = [] } = await esiRequest('/universe/ids', { names });
    const typeIds = new Map(types.map(type => [type.name.toLowerCase(), type.id]));
    for (const item of items) {
      if (!typeIds.has(item.name.trim().toLowerCase())) {
        throw new CharacterError(`EVE could not find an item named “${item.name}”. Check the item name and try again.`);
      }
    }
    const droneIds = [...new Set(items.filter(item => item.flag === 'DroneBay')
      .map(item => typeIds.get(item.name.trim().toLowerCase())))];
    const fighterIds = new Set();
    if (droneIds.length) {
      const groups = new Map();
      for (const id of droneIds) {
        const details = await esiRequest(`/latest/universe/types/${id}/`);
        if (!groups.has(details.group_id)) {
          groups.set(details.group_id, await esiRequest(`/latest/universe/groups/${details.group_id}/`));
        }
        if (groups.get(details.group_id).category_id === 87) fighterIds.add(id);
      }
    }
    const body = { name: name.trim(), description: '', ship_type_id: hullId,
      items: items.map(({ name, flag, quantity }) => {
        const type_id = typeIds.get(name.trim().toLowerCase());
        return { type_id, flag: flag === 'DroneBay' && fighterIds.has(type_id) ? 'FighterBay' : flag, quantity };
      })
    };
    return esiRequest(`/characters/${id}/fittings`, { accessToken: token.accessToken, body });
  }

  async function deleteFitting({ id, fittingId } = {}) {
    if (typeof id !== 'string' || !/^\d+$/.test(id) || !Number.isSafeInteger(fittingId) || fittingId < 1) {
      throw new CharacterError('Choose a valid EVE fitting to delete.');
    }
    const { token } = await renewCharacterSession(id);
    if (!token.canWriteFittings) throw new CharacterError('Approve EVE fitting write access for this pilot first.');
    await esiRequest(`/characters/${token.id}/fittings/${fittingId}`, { accessToken: token.accessToken, method: 'DELETE' });
    return true;
  }

  async function sendRoute({ id, systemIds, mode } = {}) {
    if (typeof id !== 'string' || !/^\d+$/.test(id) || !['append', 'replace'].includes(mode) ||
        !Array.isArray(systemIds) || !systemIds.length || systemIds.length > 256 ||
        !Array.from(systemIds).every(value => Number.isInteger(value) && value >= 30000000 && value < 33000000)) {
      throw new CharacterError('Choose a pilot, a route mode and between 1 and 256 solar systems.');
    }
    const { token } = await renewCharacterSession(id);
    if (!token.canWriteWaypoints) throw new CharacterError('Reconnect this pilot to approve waypoint access.');
    // ESI accepts one stop per request. Preserve order and clear only on the first write.
    for (const [index, destination] of systemIds.entries()) {
      const query = new URLSearchParams({
        destination_id: String(destination), add_to_beginning: 'false',
        clear_other_waypoints: String(mode === 'replace' && index === 0)
      });
      try {
        await esiRequest(`/ui/autopilot/waypoint?${query}`, { accessToken: token.accessToken, method: 'POST' });
      } catch (error) {
        const reason = error instanceof CharacterError ? error.message : 'No confirmation from EVE.';
        throw new CharacterError(`EVE confirmed ${index} of ${systemIds.length} stops. ${reason} Check the in-game route before retrying.`);
      }
    }
    return { sent: systemIds.length };
  }

  const handlers = {
    load: async () => displayState(await load()),
    connect: (options, launch = link => shell.openExternal(link)) => exclusive(() => connect(options, launch)),
    cancel: () => authorization?.abort(),
    refresh: id => exclusive(() => refresh(id)),
    'pilot-location': pilotLocation,
    'send-route': route => exclusive(() => sendRoute(route)),
    'list-fittings': id => exclusive(() => listFittings(id)),
    'save-fitting': fit => exclusive(() => saveFitting(fit)),
    'delete-fitting': fit => exclusive(() => deleteFitting(fit)),
    disconnect: id => exclusive(async () => {
      if (locationSession?.id === id) locationSession = undefined;
      const store = await load();
      const next = { ...store, characters: store.characters.filter(item => item.profile.id !== id) };
      await save(next);
      return displayState(next);
    })
  };

  async function run(name, argument, launch) {
    if (!Object.hasOwn(handlers, name)) return { error: 'Request denied.' };
    try {
      return { data: await handlers[name](argument, launch) };
    } catch (error) {
      return { error: error instanceof CharacterError ? error.message : 'Could not complete the character request. Try again.' };
    }
  }

  for (const name of Object.keys(handlers)) {
    ipcMain.handle(`character-profiles:${name}`, (event, argument) =>
      isAppFrame(event) ? run(name, argument) : { error: 'Request denied.' });
  }
  return run;
}

module.exports = { registerCharacterProfiles, resolveNames };
