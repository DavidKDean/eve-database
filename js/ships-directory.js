const list = document.getElementById('ship-list');
const empty = document.getElementById('empty-state');

const otherCatalogFactions = ['CONCORD', 'EDENCOM', 'Society of Conscious Thought', 'Triglavian Collective', 'Upwell Consortium'];
const catalogTabList = document.getElementById('catalog-faction-tabs');
const catalogTabs = [...catalogTabList.querySelectorAll('[data-catalog-tab]')];
let selectedCatalogTab = 'empire';

function updateCatalogFilter(select, values) {
  if (select.options.length === values.length + 1 &&
      values.every((value, index) => select.options[index + 1].value === value)) return;
  const current = select.value;
  select.replaceChildren(select.options[0], ...values.map(value => new Option(value, value)));
  select.value = values.includes(current) ? current : '';
}

const catalogFrigateOrder = new Map([
  '', 'Navy Frigates', 'Interceptors', 'Assault Frigates', 'Covert Ops',
  'Electronic Attack Ships', 'Logistics Frigates', 'Stealth Bombers'
].map((name, index) => [name, index]));

function catalogShipFamily(ship) {
  return catalogGroupRecords.get(ship.typeId ?? eveShipTypeIds.get(ship.id))?.class || ship.class || 'Uncategorized';
}

function catalogShipSubgroup(ship) {
  const family = catalogShipFamily(ship);
  const hull = shipHullLabel(ship, family);
  if (hull === family) return '';
  return hull.endsWith(' Ops') ? hull : `${hull}s`;
}

function catalogTabForFaction(faction) {
  if (empireFactions.includes(faction)) return 'empire';
  if (pirateFactions.includes(faction)) return 'pirate';
  return 'other';
}

let catalogIndex;
let renderedCatalog;
function buildCatalogIndex() {
  const entries = ships.filter(ship => !ship.isCatalogHidden).map(ship => {
    const lazyPage = Object.getOwnPropertyDescriptor(ship, 'page')?.get;
    // Generated detail pages contribute only their object string to directory search.
    const fields = Object.keys(ship).map(key => key === 'page' && lazyPage ? '[object Object]' : ship[key]);
    return {
      ship,
      classes: [catalogShipFamily(ship), shipHullClass(ship), shipHullLabel(ship)],
      searchText: fields.join(' ').toLowerCase()
    };
  });
  return {
    entries,
    factions: [...new Set(entries.map(({ ship }) => ship.faction).filter(Boolean))].sort(),
    classes: [...new Set(entries.flatMap(entry => entry.classes))].sort(compareShipClasses)
  };
}

function captureShipsDirectoryPosition() {
  return {
    search: document.getElementById('search').value,
    faction: document.getElementById('faction-filter').value,
    shipClass: document.getElementById('class-filter').value,
    tab: selectedCatalogTab
  };
}

function renderCatalog(revealMatches = false, filters, position) {
  if (filters) document.getElementById('search').value = '';
  if (position) document.getElementById('search').value = position.search;
  const search = document.getElementById('search').value.trim().toLowerCase();
  const factionFilter = document.getElementById('faction-filter');
  const classFilter = document.getElementById('class-filter');
  catalogIndex ??= buildCatalogIndex();
  const { entries } = catalogIndex;
  updateCatalogFilter(factionFilter, catalogIndex.factions);
  updateCatalogFilter(classFilter, catalogIndex.classes);
  const selection = position ?? filters;
  if (selection) {
    factionFilter.value = selection.faction;
    classFilter.value = selection.shipClass;
  }
  if (position) selectedCatalogTab = position.tab;
  const faction = factionFilter.value;
  const shipClass = classFilter.value;
  const filtered = entries.filter(({ ship, classes, searchText }) =>
    (!faction || ship.faction === faction) &&
    (!shipClass || classes.includes(shipClass)) &&
    (!search || searchText.includes(search))
  ).map(({ ship }) => ship);
  const shipsByTab = Map.groupBy(filtered, ship => catalogTabForFaction(ship.faction));
  if (faction) selectedCatalogTab = catalogTabForFaction(faction);
  else if (revealMatches && !shipsByTab.has(selectedCatalogTab)) {
    selectedCatalogTab = catalogTabs.find(tab => shipsByTab.has(tab.dataset.catalogTab))?.dataset.catalogTab ?? selectedCatalogTab;
  }
  const visibleShips = shipsByTab.get(selectedCatalogTab) ?? [];
  let factions = faction ? [faction] : { empire: empireFactions, pirate: pirateFactions }[selectedCatalogTab];
  if (!factions) {
    const additional = [...new Set(visibleShips.map(ship => ship.faction).filter(name => name && !otherCatalogFactions.includes(name)))].sort();
    if (visibleShips.some(ship => !ship.faction)) additional.push('Unassigned');
    factions = [...otherCatalogFactions, ...additional];
  }
  if (revealMatches && !filters && renderedCatalog?.tab === selectedCatalogTab &&
      factions.length === renderedCatalog.factions.length &&
      factions.every((name, index) => name === renderedCatalog.factions[index]) &&
      visibleShips.length === renderedCatalog.ships.length &&
      visibleShips.every((ship, index) => ship === renderedCatalog.ships[index])) return;
  renderedCatalog = { tab: selectedCatalogTab, factions, ships: visibleShips };
  document.getElementById('ship-count').textContent = `${entries.length} ${entries.length === 1 ? 'ship' : 'ships'}`;
  function renderShipTable(factions, tableShips) {
    const factionHeaders = factions.map(name =>
      `<div class="directory-faction-heading" tabindex="0" data-faction-tooltip="${escapeHtml(name)}" aria-label="${escapeHtml(name)}">${catalogFactionEmblem(name) || `<span aria-hidden="true">${escapeHtml(name.slice(0, 1))}</span>`}</div>`
    ).join('');
    const classLabels = { Corvette: 'Corvettes', Frigate: 'Frigates', Destroyer: 'Destroyers', Cruiser: 'Cruisers', Battlecruiser: 'Battlecruisers', Battleship: 'Battleships', Shuttle: 'Shuttles' };
    const shipsByClass = Map.groupBy(tableShips, catalogShipFamily);
    const tableClasses = [...shipsByClass.keys()].sort(compareShipClasses);
    const classRows = tableClasses.map(shipClass => {
      const shipsBySubgroup = Map.groupBy(shipsByClass.get(shipClass), catalogShipSubgroup);
      const subgroups = [...shipsBySubgroup.keys()];
      if (shipClass === 'Frigate') {
        subgroups.sort((a, b) =>
          (catalogFrigateOrder.get(a) ?? catalogFrigateOrder.size) - (catalogFrigateOrder.get(b) ?? catalogFrigateOrder.size)
        );
      }
      const subgroupRows = subgroups.map(subgroup => {
        const shipsByFaction = Map.groupBy(shipsBySubgroup.get(subgroup), ship => ship.faction || 'Unassigned');
        const factionColumns = factions.map(factionName => {
          const entries = shipsByFaction.get(factionName) || [];
          entries.sort((a, b) => a.name.localeCompare(b.name));
          const shipsMarkup = entries.map(ship => {
            const id = escapeHtml(ship.id);
            const name = escapeHtml(ship.name);
            const initials = escapeHtml(ship.name.trim().split(/\s+/).slice(0, 3).map(word => word.charAt(0)).join(''));
            const snapshot = shipPreviewIds.has(ship.id) ? shipSnapshotPath(ship.id) : '';
            const icon = snapshot || ship.catalogIcon;
            const fallback = snapshot ? ` data-catalog-fallback="${escapeHtml(ship.catalogIcon || '')}" data-catalog-initials="${initials}"` : '';
            const emblem = icon ? `<img class="directory-ship-icon" src="${escapeHtml(icon)}"${fallback} loading="lazy" alt="">` : initials;
            return `<li class="directory-ship-entry${ship.isPlaceholder ? ' is-placeholder' : ''}">
              <button type="button" class="directory-ship-link" data-open="${id}" aria-label="${name}"><span class="directory-ship-icon-frame" aria-hidden="true">${emblem}</span></button>
            </li>`;
          }).join('');
          return `<div class="directory-class-faction"><ul class="directory-ship-grid">${shipsMarkup}</ul></div>`;
        }).join('');
        const heading = subgroup ? `<h5 class="directory-subgroup-title">${escapeHtml(subgroup)}</h5>` : '';
        return `<div class="directory-subgroup-row">${heading}<div class="directory-class-factions">${factionColumns}</div></div>`;
      }).join('');
      const classSlug = shipClass.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return `<section class="directory-class-row class-${escapeHtml(classSlug)}"><h4 class="directory-class-row-title">${escapeHtml(classLabels[shipClass] || shipClass)}</h4>${subgroupRows}</section>`;
    }).join('');
    return `<section class="directory-table">
      <div class="directory-table-frame"><div class="directory-table-layout">
        <div class="directory-faction-headings">${factionHeaders}</div>${classRows}
      </div></div>
    </section>`;
  }
  for (const tab of catalogTabs) {
    const selected = tab.dataset.catalogTab === selectedCatalogTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.hidden = !selected;
    if (selected) {
      panel.innerHTML = visibleShips.length ? renderShipTable(factions, visibleShips) : '';
      panel.append(empty);
    } else {
      panel.replaceChildren();
    }
  }
  empty.hidden = visibleShips.length > 0;
  if (visibleShips.length === 0 && entries.length > 0) {
    empty.querySelector('h3').textContent = 'No ships found'; empty.querySelector('p').textContent = 'Try another search or choose a different faction.';
  } else {
    empty.querySelector('h3').textContent = 'No ship records available'; empty.querySelector('p').textContent = 'No bundled ship records could be loaded.';
  }
}

list.addEventListener('error', event => {
  const image = event.target;
  if (!image.matches?.('.directory-ship-icon[data-catalog-fallback]')) return;
  const fallback = image.dataset.catalogFallback;
  if (fallback) {
    image.removeAttribute('data-catalog-fallback');
    image.src = fallback;
  } else {
    image.replaceWith(image.dataset.catalogInitials);
  }
}, true);
list.addEventListener('click', event => {
  const openId = event.target.closest('[data-open]')?.dataset.open;
  if (openId) openPage(openId);
});

catalogTabList.addEventListener('click', event => {
  const tab = event.target.closest('[data-catalog-tab]');
  if (!tab || tab.dataset.catalogTab === selectedCatalogTab) return;
  selectedCatalogTab = tab.dataset.catalogTab;
  const factionFilter = document.getElementById('faction-filter');
  if (factionFilter.value && catalogTabForFaction(factionFilter.value) !== selectedCatalogTab) factionFilter.value = '';
  hideShipHoverTooltip();
  renderCatalog();
});
catalogTabList.addEventListener('keydown', event => {
  const index = catalogTabs.indexOf(event.target);
  if (index < 0) return;
  const next = {
    ArrowLeft: (index + catalogTabs.length - 1) % catalogTabs.length,
    ArrowRight: (index + 1) % catalogTabs.length,
    Home: 0,
    End: catalogTabs.length - 1
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  catalogTabs[next].focus();
  catalogTabs[next].click();
});
document.getElementById('search').addEventListener('input', () => renderCatalog(true));
document.getElementById('faction-filter').addEventListener('change', () => renderCatalog(true));
document.getElementById('class-filter').addEventListener('change', () => renderCatalog(true));
