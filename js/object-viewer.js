const objectViewerStates = new Map();

const objectDirectories = new Map();
function objectDirectoryRecords(directory, structures) {
  const cached = objectDirectories.get(structures);
  if (cached?.directory === directory) return cached;
  const knownFactions = { Amarr: 'Amarr Empire', Caldari: 'Caldari State', Gallente: 'Gallente Federation', Minmatar: 'Minmatar Republic' };
  const records = structures ? directory.structures
    .map(([id, name, category, type]) => {
      return { id, name, type,
        faction: window.eveStructureFactions?.[id] ?? (category === 65 || type === 'Skyhook' || type === 'Sovereignty Hub'
          ? 'Upwell Consortium' : knownFactions[name.split(' ')[0]] ?? 'Unspecified') };
    })
    : [...window.eveCelestialTypes.map(([id, name, type, description]) => ({ id, name, type: type === 'Sun' ? 'Star' : name.startsWith('Gas Cloud ') ? 'Gas Cloud' : type, description })),
      ...directory.celestials.map(([id, name, type]) => ({ id, name, type }))];
  records.sort((a, b) => (a.faction ?? '').localeCompare(b.faction ?? '') || a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  for (const record of records) record.searchName = record.name.toLowerCase();
  const entry = { directory, records, fullMarkup: null };
  objectDirectories.set(structures, entry);
  return entry;
}

async function renderObjectViewer(container, structures, directoryRequest, requestedId) {
  const saved = requestedId == null ? objectViewerStates.get(structures) ?? {} : { selectedId: requestedId };
  const state = { ...saved };
  objectViewerStates.set(structures, state);
  const title = structures ? 'Structures' : 'Celestials';
  container.innerHTML = `<section class="object-viewer" aria-label="${title}">
    <nav aria-label="${title} directory"><h2>${title}</h2>
    ${structures ? '<label class="field">Faction<select data-object-faction></select></label>' : ''}
    <label class="field">Type<select data-object-type></select></label>
    <label class="field">Search<input type="search" data-object-search></label>
    <p role="status" data-object-status></p><ul data-object-results></ul></nav>
    <article data-object-detail aria-label="Object details"></article></section>`;
  const panel = container.firstElementChild;
  const status = panel.querySelector('[data-object-status]');
  status.textContent = "Loading directory…";
  const directory = await directoryRequest;
  if (!panel.isConnected) return;
  const directoryEntry = objectDirectoryRecords(directory, structures);
  const { records } = directoryEntry;
  const faction = panel.querySelector('[data-object-faction]');
  const type = panel.querySelector('[data-object-type]');
  const search = panel.querySelector('[data-object-search]');
  const list = panel.querySelector('[data-object-results]');
  const detail = panel.querySelector('[data-object-detail]');
  const supports3D = window.eveDesktop || location.protocol !== 'file:';
  const previewIds = new Set(supports3D ? window.eveObjectPreviewIds : []);
  const exampleIds = new Set(window.eveObjectExampleIds);
  const options = (select, label, values) => {
    select.replaceChildren(new Option(label, ''), ...[...new Set(values)].sort().map(value => new Option(value, value)));
  };
  if (faction) options(faction, 'All factions', records.map(record => record.faction));
  options(type, 'All types', records.map(record => record.type));
  if (faction) faction.value = saved.faction ?? '';
  type.value = saved.type ?? '';
  search.value = saved.search ?? '';
  let matches = [];
  let renderedResults = false;
  let selectedId;
  let selectedButton;
  let previewPending = false;
  let previewTimer;
  const show = record => {
    selectedButton?.setAttribute('aria-current', 'false');
    selectedButton = record && list.querySelector(`[data-object-id="${record.id}"]`);
    selectedButton?.setAttribute('aria-current', 'true');
    if (record?.id === selectedId) return;
    selectedId = record?.id;
    state.selectedId = selectedId;
    clearTimeout(previewTimer);
    const replacingPendingPreview = previewPending;
    previewPending = false;
    closeShipModel();
    if (!record) { detail.replaceChildren(); return; }
    rememberLastViewed({
      type: 'object', view: structures ? 'structure-viewer' : 'celestial-viewer', id: record.id,
      name: record.name, description: [structures ? 'Structures' : 'Celestials', record.type].join(' · ')
    });
    const canPreview = previewIds.has(record.id);
    const previewLabel = canPreview ? (exampleIds.has(record.id) ? 'Representative 3D model' : 'Object-specific 3D model') : 'Artwork preview';
    detail.innerHTML = `<h2>${escapeHtml(record.name)}</h2><p class="subhead">${escapeHtml([record.faction, record.type].filter(Boolean).join(' · '))}</p>
      <p class="subhead" data-object-preview-kind>${previewLabel}</p>
      <div class="object-viewer-art${canPreview ? ' object-viewer-interactive' : ''}">
        ${canPreview ? '<span class="ship-model-status" role="status">Loading 3D view…</span>' : ''}
        <p>Preview unavailable</p><img hidden alt="${escapeHtml(record.name)}">
      </div>
      <p class="object-viewer-description">${escapeHtml(record.description || 'No description available.')}</p>`;
    const art = detail.querySelector('.object-viewer-art');
    if (record.description === undefined) {
      const description = detail.querySelector('.object-viewer-description');
      void loadItemInfo(record.id).then(({ item }) => {
        if (description.isConnected && item?.[4]) description.textContent = item[4];
      }).catch(error => console.warn('Object description could not be loaded', error));
    }
    const showArtwork = () => {
      art.querySelector('.ship-model-status')?.remove();
      const kind = detail.querySelector('[data-object-preview-kind]');
      kind.textContent = 'Artwork preview';
      const image = art.querySelector('img');
      image.addEventListener('load', () => { image.hidden = false; art.querySelector('p').hidden = true; }, { once: true });
      image.addEventListener('error', () => {
        image.addEventListener('error', () => { kind.textContent = 'Preview unavailable'; }, { once: true });
        image.src = `https://images.evetech.net/types/${record.id}/icon?size=128`;
      }, { once: true });
      image.src = `https://images.evetech.net/types/${record.id}/render?size=512`;
    };
    if (canPreview) {
      const openedAt = performance.now();
      previewPending = true;
      const openPreview = async () => {
        if (!art.isConnected) return;
        await showDefaultShipModel(art, { ...record, id: `object-${record.id}`,
          objectPreview: structures ? 'structures' : 'celestials' }, openedAt);
        if (!art.isConnected) return;
        previewPending = false;
        if (!art.querySelector('iframe:not([inert])')) showArtwork();
      };
      // Let a burst of selections settle before starting another WebGL frame.
      if (replacingPendingPreview) previewTimer = setTimeout(openPreview, 60);
      else void openPreview();
    } else showArtwork();
  };
  const refresh = () => {
    const query = search.value.trim().toLowerCase();
    const selectedFaction = faction?.value;
    const selectedType = type.value;
    state.faction = selectedFaction;
    state.type = selectedType;
    state.search = search.value;
    const fullDirectory = !selectedFaction && !selectedType && !query;
    const nextMatches = fullDirectory ? records : records.filter(record => (!selectedFaction || record.faction === selectedFaction) &&
      (!selectedType || record.type === selectedType) && (!query || record.searchName.includes(query)));
    if (renderedResults && nextMatches.length === matches.length &&
        nextMatches.every((record, index) => record === matches[index])) return;
    matches = nextMatches;
    renderedResults = true;
    let group;
    const markup = (fullDirectory ? directoryEntry.fullMarkup : null) ?? matches.map(record => {
      const heading = [record.faction, record.type].filter(Boolean).join(' · ');
      const label = group === heading ? '' : `<li class="object-viewer-group">${escapeHtml(heading)}</li>`;
      group = heading;
      return `${label}<li><button type="button" class="ship-reference" data-object-id="${record.id}" aria-current="false">${escapeHtml(record.name)}</button></li>`;
    }).join('');
    if (fullDirectory) directoryEntry.fullMarkup = markup;
    list.innerHTML = markup;
    status.textContent = matches.length ? `${matches.length} results` : 'No matches.';
    const preferredId = selectedId ?? state.selectedId ?? (structures ? 35832 : 11);
    show(matches.find(record => record.id === preferredId) ?? matches[0]);
  };
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-object-id]');
    if (button) show(matches.find(record => record.id === Number(button.dataset.objectId)));
  });
  type.addEventListener('change', refresh);
  faction?.addEventListener('change', refresh);
  search.addEventListener('input', refresh);
  refresh();
  list.scrollTop = saved.scrollTop ?? 0;
}

function rememberObjectViewerScroll(container, structures) {
  const state = objectViewerStates.get(structures);
  const list = container.querySelector('[data-object-results]');
  if (state && list?.firstElementChild) state.scrollTop = list.scrollTop;
}
