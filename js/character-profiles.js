async function requestLocalBrowserApi(action, value = null, unavailableMessage) {
  const response = await fetch(`/api/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value)
  });
  if (!response.ok) throw new Error(unavailableMessage ?? `HTTP ${response.status}`);
  return response.json();
}

if (!window.eveCharacters && location.origin === 'http://127.0.0.1:47654') {
  const characterRequest = (action, value) => requestLocalBrowserApi(action, value, 'Character service unavailable');
  window.eveLocalFits = request => characterRequest('local-fits', request);
  window.eveCharacters = {
    load: () => characterRequest('load'),
    async connect(options) {
      const tab = window.open('', '_blank');
      if (!tab) return { error: 'Allow pop-ups for EVE Database to open CCP sign-in.' };
      let watchTab;
      try {
        tab.opener = null;
        tab.document.title = 'EVE Sign-In';
        tab.document.body.textContent = 'Opening EVE Online sign-in…';
        const start = await characterRequest('start-connect', options);
        if (start.error) {
          tab.close();
          return start;
        }
        tab.location.replace(start.data.authorizationUrl);
        watchTab = setInterval(() => {
          if (!tab.closed) return;
          clearInterval(watchTab);
          void characterRequest('cancel').catch(() => {});
        }, 750);
        return await characterRequest('finish-connect', start.data.id);
      } catch (error) {
        tab.close();
        throw error;
      } finally {
        clearInterval(watchTab);
      }
    },
    cancel: () => characterRequest('cancel'),
    refresh: id => characterRequest('refresh', id),
    disconnect: id => characterRequest('disconnect', id),
    listFittings: id => characterRequest('list-fittings', id),
    saveFitting: fit => characterRequest('save-fitting', fit),
    deleteFitting: fit => characterRequest('delete-fitting', fit),
    lookup: name => characterRequest('lookup', name)
  };
}

const activeProfileKey = 'eve-active-profile-v1';
const characterBridge = window.eveCharacters;
let authorizeEveFittings;
let authorizeEveFitWrite;
let activeProfileId = null;
let linkedProfiles = [];
let activeCharacterRanks = null;

try {
  activeProfileId = localStorage.getItem(activeProfileKey);
} catch {
  // The desktop app can select a cached pilot after loading profiles.
}

function activeLinkedProfile() {
  return linkedProfiles.find(profile => activeProfileId === `eve-${profile.id}`);
}

const emptyCharacterPortrait = 'assets/icons/ui/empty-profile.webp';

function characterPortraitUrl(id) {
  return /^\d+$/.test(id) ? `https://images.evetech.net/characters/${id}/portrait?size=64` : null;
}

function readLearnedSkillRank(name) {
  return activeCharacterRanks?.get(name.toLowerCase()) ?? 0;
}

function renderConnectCharacterButton() {
  return '<button class="quiet-button" type="button" data-open-profiles>Connect EVE Character</button>';
}

function characterSkillRanks(profile) {
  const ranks = new Map();
  for (const skill of profile.skills ?? []) {
    const canonicalName = trainingSkillsById.get(Number(skill.id))?.name;
    if (canonicalName) ranks.set(canonicalName.toLowerCase(), skill.activeRank);
    if (skill.name) ranks.set(skill.name.toLowerCase(), skill.activeRank);
  }
  return ranks;
}

function applyCharacterProfile(id) {
  const linked = linkedProfiles.find(profile => id === `eve-${profile.id}`) ?? linkedProfiles[0];
  const refreshViews = Boolean(linked) || activeCharacterRanks !== null;
  const previousId = activeProfileId;
  activeProfileId = linked ? `eve-${linked.id}` : null;
  activeCharacterRanks = linked ? characterSkillRanks(linked) : null;
  try {
    if (activeProfileId !== previousId) {
      if (activeProfileId) localStorage.setItem(activeProfileKey, activeProfileId);
      else localStorage.removeItem(activeProfileKey);
    }
  } catch {
    // The selected profile remains active for this session.
  }
  if (refreshViews) refreshProfileSkillViews();
  if (typeof syncFittingPilotFits === 'function') void syncFittingPilotFits(linked);
}

function startCharacterProfiles() {
  const byId = id => document.getElementById(id);
  const quickSwitch = byId('profile-quick-switch');
  const quickOptions = byId('profile-quick-switch-options');
  const dialog = byId('character-profiles');
  const activeControls = byId('active-character-controls');
  const selectLabel = byId('active-character-label');
  const pilotName = byId('active-character-name');
  const select = byId('active-character-profile');
  const summary = byId('character-profile-summary');
  const status = byId('character-profile-status');
  const refresh = byId('refresh-character-profile');
  const remove = byId('remove-character-profile');
  const connect = byId('connect-eve-character');
  const lookupButton = byId('open-character-lookup');
  const lookupDialog = byId('character-lookup-dialog');
  const lookupForm = byId('lookup-character-profile');
  const lookupStatus = byId('character-lookup-status');
  const updatePermissions = byId('update-character-permissions');
  const signInHint = byId('character-sign-in-hint');
  const cancel = byId('cancel-eve-sign-in');
  const numberFormat = new Intl.NumberFormat();
  let clientId;
  let pending = false;
  let fittingSignIn = false;
  let fittingWritePilotId;

  function renderSignIn() {
    const linked = Boolean(activeLinkedProfile());
    signInHint.hidden = linked && !fittingSignIn;
    signInHint.textContent = fittingSignIn === 'write'
      ? 'Sign in as the selected pilot to update their EVE permissions.'
      : 'Connect an EVE pilot to authorize skills, training queue, implants, and saved fittings in one sign-in.';
    connect.textContent = fittingSignIn ? 'Authorize EVE Character' :
      linked ? 'Connect Another Character' : 'Connect EVE Character';
    connect.className = linked && !fittingSignIn ? 'quiet-button' : 'primary-button';
  }

  function profileDetails(rows) {
    return `<dl class="profile-details">${rows.map(([label, value]) =>
      `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value ?? '—'))}</dd></div>`
    ).join('')}</dl>`;
  }

  function publicDetails(profile) {
    return [
      ['Corporation', profile.corporation],
      ['Alliance', profile.alliance],
      ['Security status', profile.securityStatus?.toFixed(2)]
    ];
  }

  function renderCloneBadge(pilot) {
    const state = inferCloneState(pilot);
    if (!state) return '';
    return `<span class="profile-clone-badge" data-clone-state="${state}" title="Inferred from ESI data"><span aria-hidden="true">${state === 'omega' ? 'Ω' : 'α'}</span> ${trainingRateNames[state]}</span>`;
  }

  function renderProfiles() {
    const linked = activeLinkedProfile();
    const canSwitch = linkedProfiles.length > 1;
    activeControls.hidden = !linked;
    select.hidden = selectLabel.hidden = !canSwitch;
    pilotName.hidden = !linked || canSwitch;
    pilotName.textContent = linked?.name ?? '';
    select.replaceChildren(...(canSwitch ? linkedProfiles.map(profile =>
      new Option(profile.name, `eve-${profile.id}`)) : []));
    select.value = activeProfileId;
    quickSwitch.hidden = !linkedProfiles.length;
    quickOptions.innerHTML = linkedProfiles.map(profile => {
      const id = `eve-${profile.id}`;
      const name = escapeHtml(profile.name);
      const url = characterPortraitUrl(profile.id) ?? emptyCharacterPortrait;
      const image = `<img src="${url}" width="24" height="24" loading="lazy" alt="" referrerpolicy="no-referrer">`;
      return `<button type="button" data-pilot-id="${escapeHtml(id)}" title="${name}"${id === activeProfileId ? ' aria-current="true"' : ''}>${image}<span class="profile-option-name">${name}</span>${renderCloneBadge(profile)}</button>`;
    }).join('');
    renderSignIn();
    refresh.hidden = !linked;
    updatePermissions.hidden = !linked || Boolean(linked.canReadImplants && linked.canReadFittings && linked.canWriteFittings);
    remove.hidden = !linked;
    if (!linked) {
      summary.replaceChildren();
      return;
    }

    const stats = [
      ...publicDetails(linked),
      ['Skill points', numberFormat.format(linked.totalSkillPoints)],
      ['Unallocated SP', numberFormat.format(linked.unallocatedSkillPoints)],
      ...Object.entries(linked.attributes).map(([name, value]) =>
        [name[0].toUpperCase() + name.slice(1), value])
    ];
    const profilePortrait = characterPortraitUrl(linked.id) ?? emptyCharacterPortrait;
    summary.innerHTML = `<div class="profile-summary-content">
      <div class="profile-summary-pilot">
        <img src="${profilePortrait}" width="64" height="64" alt="" referrerpolicy="no-referrer">
        ${renderCloneBadge(linked)}
      </div>
      ${profileDetails(stats)}
    </div>
      <p class="subhead">Last synced ${escapeHtml(new Date(linked.updatedAt).toLocaleString())}</p>`;
  }
  for (const container of [quickOptions, summary]) {
    container.addEventListener('error', ({ target }) => {
      if (target instanceof HTMLImageElement && target.getAttribute('src') !== emptyCharacterPortrait) {
        target.src = emptyCharacterPortrait;
      }
    }, true);
  }

  function setPending(value, signingIn = false) {
    pending = value;
    for (const control of [select, refresh, remove, connect, updatePermissions, lookupButton,
      lookupForm.querySelector('button')]) {
      control.disabled = value;
    }
    cancel.hidden = !signingIn;
    cancel.disabled = false;
    if (signingIn && dialog.open) cancel.focus();
  }

  async function request(operation, message, expectedPilotId, requestStatus = operation === 'lookup' ? lookupStatus : status) {
    if (pending) return;
    const importingFits = operation === 'connect' && fittingSignIn === true;
    const savingFit = operation === 'connect' && fittingSignIn === 'write';
    setPending(true, operation === 'connect');
    requestStatus.textContent = message;
    try {
      const result = await ({
        load: () => characterBridge.load(),
        connect: () => characterBridge.connect({
          clientId,
          expectedPilotId: savingFit ? fittingWritePilotId : expectedPilotId
        }),
        refresh: () => characterBridge.refresh(activeProfileId.slice(4)),
        disconnect: () => characterBridge.disconnect(activeProfileId.slice(4)),
        lookup: () => characterBridge.lookup(byId('eve-pilot-name').value)
      })[operation]();
      if (result.error) {
        requestStatus.textContent = result.error;
        if (operation === 'load') renderProfiles();
        return;
      }
      const { data } = result;
      if (operation === 'lookup') {
        byId('public-character-profile').innerHTML = `<h3>${escapeHtml(data.name)}</h3>${profileDetails(publicDetails(data))}`;
      } else {
        linkedProfiles = data.profiles;
        clientId = data.clientId;
        applyCharacterProfile(data.connectedId ? `eve-${data.connectedId}` : activeProfileId);
        renderProfiles();
      }
      requestStatus.textContent = { connect: 'Character connected.', refresh: 'Character refreshed.', disconnect: 'Character disconnected.' }[operation] ?? '';
      if ((importingFits || savingFit) && dialog.open) dialog.close();
      return true;
    } catch {
      requestStatus.textContent = 'Could not complete the profile request. Try again.';
    } finally {
      setPending(false);
      if (dialog.open && (operation === 'connect' || operation === 'disconnect')) focusProfileControl();
    }
  }

  function refreshIfStale() {
    const profile = activeLinkedProfile();
    if (profile && navigator.onLine && Date.now() - Date.parse(profile.updatedAt) > 15 * 60 * 1000) {
      void request('refresh', 'Refreshing character…');
    }
  }

  async function discoverLinkedProfiles() {
    if (!characterBridge || pending) return;
    const previous = linkedProfiles;
    try {
      const result = await characterBridge.load();
      if (result.error || pending || linkedProfiles !== previous) return;
      const { profiles, clientId: configuredId } = result.data;
      if (profiles.length === previous.length && profiles.every((profile, index) =>
        profile.id === previous[index].id && profile.updatedAt === previous[index].updatedAt)) return;
      linkedProfiles = profiles;
      clientId = configuredId;
      applyCharacterProfile(activeProfileId);
      renderProfiles();
    } catch {
      // Cached pilot data remains available.
    }
  }

  function focusProfileControl() {
    if (pending) return;
    const target = fittingSignIn && characterBridge ? connect :
      !select.hidden ? select : !refresh.hidden ? refresh : characterBridge ? connect : null;
    target?.focus();
  }

  function showProfiles(withFittings = false) {
    if (dialog.open) return;
    fittingSignIn = withFittings;
    renderSignIn();
    dialog.showModal();
    focusProfileControl();
    void discoverLinkedProfiles();
  }
  quickOptions.addEventListener('click', event => {
    const choice = event.target.closest('[data-pilot-id]');
    if (!choice) return;
    if (choice.dataset.pilotId === activeProfileId) return;
    switchPilot(choice.dataset.pilotId);
    quickOptions.querySelector('[aria-current]')?.focus({ preventScroll: true });
  });
  document.addEventListener('click', event => {
    if (event.target.closest('[data-open-profiles]')) showProfiles();
  });
  authorizeEveFittings = () => {
    if (dialog.open) return Promise.resolve(null);
    return new Promise(resolve => {
      dialog.addEventListener('close', () => {
        const pilot = activeLinkedProfile();
        resolve(pilot?.canReadFittings ? pilot : null);
      }, { once: true });
      showProfiles(true);
    });
  };
  authorizeEveFitWrite = id => {
    if (dialog.open || activeLinkedProfile()?.id !== id) return Promise.resolve(false);
    fittingWritePilotId = id;
    return new Promise(resolve => {
      dialog.addEventListener('close', () => {
        const pilot = activeLinkedProfile();
        fittingWritePilotId = undefined;
        resolve(pilot?.id === id && Boolean(pilot.canWriteFittings));
      }, { once: true });
      showProfiles('write');
    });
  };
  function switchPilot(id) {
    status.textContent = '';
    applyCharacterProfile(id);
    renderProfiles();
    refreshIfStale();
  }
  select.addEventListener('change', () => {
    switchPilot(select.value);
    if (!select.disabled) select.focus();
  });
  remove.addEventListener('click', () => {
    const pilot = activeLinkedProfile();
    if (pilot && confirm(`Disconnect ${pilot.name} from EVE Database?`)) {
      void request('disconnect', 'Disconnecting character…');
    }
  });
  connect.addEventListener('click', () => {
    if (!clientId) {
      void request('load', 'Loading saved profiles…');
      return;
    }
    void request('connect', 'Complete sign-in in your browser, then return here.');
  });
  cancel.addEventListener('click', () => {
    cancel.disabled = true;
    void characterBridge.cancel().catch(() => { cancel.disabled = false; });
  });
  refresh.addEventListener('click', () => void request('refresh', 'Refreshing character…'));
  document.addEventListener('click', async event => {
    const button = event.target.closest('#refresh-training-queue');
    if (!button || !characterBridge || pending) return;
    const profileId = activeProfileId;
    const queueStatus = byId('training-queue-refresh-status');
    button.disabled = true;
    try {
      const refreshed = await request('refresh', 'Refreshing queue…', undefined, queueStatus);
      // A successful profile refresh replaces the Training page.
      if (activeProfileId === profileId) {
        const currentStatus = byId('training-queue-refresh-status');
        if (currentStatus) {
          const unconfirmed = document.querySelectorAll('.training-queue-unconfirmed').length;
          currentStatus.textContent = !refreshed ? queueStatus.textContent : unconfirmed
            ? `Queue refreshed. EVE still hasn’t confirmed ${unconfirmed === 1 ? '1 level' : `${unconfirmed} levels`} past the projected finish.`
            : 'Queue refreshed.';
        }
      }
    } finally {
      button.disabled = false;
    }
  });
  updatePermissions.addEventListener('click', () => {
    const pilot = activeLinkedProfile();
    if (pilot) void request('connect', 'Sign in as this pilot and approve the updated EVE permissions.', pilot.id);
  });
  window.addEventListener('online', refreshIfStale);
  window.addEventListener('focus', discoverLinkedProfiles);
  lookupButton.addEventListener('click', () => lookupDialog.showModal());
  lookupForm.addEventListener('submit', event => {
    event.preventDefault();
    byId('public-character-profile').replaceChildren();
    void request('lookup', 'Looking up character…');
  });

  byId('linked-character-controls').hidden = !characterBridge;
  lookupButton.hidden = !characterBridge;
  byId('character-desktop-note').hidden = Boolean(characterBridge);
  if (characterBridge) {
    // Keep the saved selection until the desktop process returns its cached characters.
    renderProfiles();
    void request('load', 'Loading saved profiles…').then(refreshIfStale);
  } else {
    renderProfiles();
  }
}
