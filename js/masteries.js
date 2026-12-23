function renderMasteryTierRequirements(tiers, tier, showSectionToggle = true, options) {
  const variants = [...(tiers.get(tier)?.values() || [])];
  if (!variants.length) return '<span class="certificate-level-empty" aria-label="No ship data yet">—</span>';
  const renderRequirements = ({ skills }) => renderMasteryRequirements(skills, showSectionToggle, options);
  if (variants.length === 1) return renderRequirements(variants[0]);
  return `<strong>Needs Verification</strong>${variants.map(variant =>
    `<p>${escapeHtml([...variant.ships].sort().join(', '))}</p>${renderRequirements(variant)}`
  ).join('')}`;
}

function renderMasteryTierControls(tiers, tier) {
  const variants = [...(tiers.get(tier)?.values() || [])];
  if (!variants.length) return '';
  const plans = variants.map(({ skills, ships }) => renderPlanMissingMasteryButton(skills,
    variants.length > 1 ? `Plan Missing Skills · ${[...ships].sort().join(', ')}` : undefined
  )).join('');
  const hasBranches = variants.some(({ skills }) => skills.some(skill =>
    getSkillCatalogue().byName.get(parseSkillRequirement(skill).name)?.requirements?.length));
  const showMissingFilter = !activeCharacterRanks || Boolean(plans);
  if (!hasBranches && !showMissingFilter) return '<div class="certificate-tier-controls" aria-hidden="true"></div>';
  return `<div class="certificate-tier-controls">
    <div class="certificate-tier-leading">
    ${hasBranches ? renderRequirementSectionToggle(true) : ''}
    ${showMissingFilter ? `<label class="mastery-missing-toggle">
      <input type="checkbox" data-mastery-missing-only${activeCharacterRanks ? '' : ' disabled aria-describedby="mastery-missing-hint"'}>
      <span>Show Missing Skills</span>
    </label>` : ''}
    </div>
    ${plans ? `<div class="certificate-tier-plans">${plans}</div>` : ''}
  </div>`;
}

function renderMasteryDatabaseTable(name, tiers) {
  return `<div class="certificate-table-wrap"><table class="certificate-table" aria-label="${escapeHtml(name)} requirements">
    <thead><tr>${masteryLevels.map(tier => `<th scope="col" aria-label="Level ${tier}"><span class="mastery-level-heading">${renderCertificateBadge(tier)}</span></th>`).join('')}</tr></thead>
    <tbody><tr>${masteryLevels.map(tier => `<td><div class="certificate-compare-skills" tabindex="0" role="region" aria-label="Tier ${tier} skills">${renderMasteryTierRequirements(tiers, tier, true, { showRequiredLevel: true })}</div></td>`).join('')}</tr></tbody>
  </table></div>`;
}

function renderMasteryTierOption(tier, variants, selected, prefix) {
  const available = Boolean(variants?.size);
  const counts = activeCharacterRanks && available
    ? [...variants.values()].map(({ skills }) => countMissingMasterySkills(skills)) : [];
  const low = counts.length ? Math.min(...counts) : null;
  const high = counts.length ? Math.max(...counts) : null;
  const count = low === high ? low : `${low}–${high}`;
  const label = count === 0 ? `Level ${tier}, all required skills learned` :
    count === null ? `Level ${tier}` : `Level ${tier}, ${count} missing ${count === 1 ? 'skill' : 'skills'}`;
  return `<button class="quiet-button" type="button" data-mastery-tier="${tier}"
    aria-label="${label}" title="${label}" aria-pressed="${tier === selected}"
    aria-controls="${prefix}-${tier}"${available ? '' : ' disabled'}>${renderCertificateBadge(tier)}${count === null ? '' :
      `<span class="mastery-tier-count${count === 0 ? ' is-complete' : ''}" aria-hidden="true">${count === 0 ? '✓' : count}</span>`}</button>`;
}

function renderMasteryTierPanel(tiers, tier) {
  return `${renderMasteryTierControls(tiers, tier)}
    <div class="certificate-tier-requirements">${renderMasteryTierRequirements(tiers, tier, false)}</div>
    <p class="subhead certificate-tier-complete">All skills for this tier are trained.</p>`;
}

function renderMasteryCertificate(name, tiers, ships, index) {
  const description = skillCertificateDetails[name]?.description;
  const selected = masteryLevels.find(tier => tiers.get(tier)?.size);
  const prefix = `mastery-${index}`;
  return `<article class="mastery-detail" data-mastery-certificate aria-labelledby="${prefix}-heading">
    <h2 id="${prefix}-heading">${escapeHtml(name)}</h2>
    <p class="certificate-description"${description ? ' tabindex="0"' : ' aria-hidden="true"'}>${escapeHtml(description || '')}</p>
    <div class="certificate-tier-picker" role="group" aria-label="Mastery tier">
      ${masteryLevels.map(tier => renderMasteryTierOption(tier, tiers.get(tier), selected, prefix)).join('')}
    </div>
    ${masteryLevels.map(tier => `<div class="certificate-single-tier" id="${prefix}-${tier}" data-mastery-panel="${tier}"
      role="region" aria-label="Level ${tier} requirements"${tier === selected ? '' : ' hidden'}>
      ${tier === selected ? renderMasteryTierPanel(tiers, tier) : ''}
    </div>`).join('')}
    <button type="button" class="quiet-button certificate-compare-button" data-open-mastery-comparison aria-haspopup="dialog">Compare Tiers</button>
    <dialog class="certificate-compare" aria-labelledby="${prefix}-compare-heading" closedby="any">
      <header class="certificate-compare-heading">
        <h2 id="${prefix}-compare-heading">${escapeHtml(name)}</h2>
        <form class="certificate-compare-close" method="dialog">
          <button type="submit" class="quiet-button" autofocus aria-label="Close tier comparison">×</button>
        </form>
      </header>
    </dialog>
    ${renderMasteryShips(ships, selected)}
  </article>`;
}

function selectMasteryTier(button) {
  const certificate = button.closest('[data-mastery-certificate]');
  const selected = button.dataset.masteryTier;
  for (const option of certificate.querySelectorAll('[data-mastery-tier]')) {
    option.setAttribute('aria-pressed', String(option === button));
  }
  for (const panel of certificate.querySelectorAll('[data-mastery-panel]')) {
    panel.hidden = panel.dataset.masteryPanel !== selected;
    if (!panel.hidden) panel.dispatchEvent(new Event('mastery-tier-open'));
  }
  for (const row of certificate.querySelectorAll('[data-mastery-ship-tiers]')) {
    row.hidden = !row.dataset.masteryShipTiers.split(' ').includes(selected);
  }
  certificate.querySelector('.mastery-ship-scroll').scrollTop = 0;
}

let masteryDirectoryIndex;
function buildMasteryDirectoryIndex() {
  const certificates = [...collectMasteries()].sort(([a], [b]) => a.localeCompare(b));
  const shipOptions = new Map();
  const searchEntries = certificates.map(([name, { tiers, ships }]) => {
    for (const [id, ship] of ships) shipOptions.set(id, ship.name);
    const terms = new Set([name.toLowerCase()]);
    for (const variants of tiers.values()) {
      for (const { skills } of variants.values()) {
        for (const skill of skills) terms.add(parseSkillRequirement(skill).name.toLowerCase());
      }
    }
    return { terms: [...terms], ships };
  });
  const options = [...shipOptions].sort(([, a], [, b]) => a.localeCompare(b));
  return { certificates, searchEntries, options };
}

function renderMasteryDatabase() {
  masteryDirectoryIndex ??= buildMasteryDirectoryIndex();
  const { certificates, searchEntries, options } = masteryDirectoryIndex;
  if (!certificates.length) {
    databaseContent.innerHTML = '<p class="subhead">No ship mastery data yet.</p>';
    return;
  }
  databaseContent.innerHTML = `
    <div class="mastery-workspace">
      <nav class="mastery-directory" aria-label="Mastery certificates">
        <div class="mastery-filters" aria-label="Mastery filters">
          <label class="field">
            <input type="search" id="mastery-search" aria-label="Search Masteries" placeholder="Search Masteries" autocomplete="off">
          </label>
          <label class="field">
            <select id="mastery-ship-filter" aria-label="Filter by Ship"><option value="">All ships</option>${options.map(([id, name]) =>
              `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`
            ).join('')}</select>
          </label>
        </div>
        ${activeCharacterRanks ? '' : '<p class="subhead" id="mastery-missing-hint">Select a character to filter by training progress.</p>'}
        <p class="subhead" id="mastery-filter-status" role="status"></p>
        <div class="mastery-directory-list">${certificates.map(([name], index) =>
          `<button type="button" data-mastery-entry="${index}" aria-pressed="false">${escapeHtml(name)}</button>`
        ).join('')}</div>
      </nav>
      <div id="mastery-selection"></div>
    </div>`;

  const search = databaseContent.querySelector('#mastery-search');
  const shipFilter = databaseContent.querySelector('#mastery-ship-filter');
  const status = databaseContent.querySelector('#mastery-filter-status');
  const entries = [...databaseContent.querySelectorAll('[data-mastery-entry]')];
  const selection = databaseContent.querySelector('#mastery-selection');
  let selected = null;
  function selectCertificate(entry) {
    if (entry === selected) return;
    selected?.setAttribute('aria-pressed', 'false');
    selected = entry;
    if (!entry) {
      selection.innerHTML = '';
      return;
    }
    const index = Number(entry.dataset.masteryEntry);
    const [name, { tiers, ships }] = certificates[index];
    entry.setAttribute('aria-pressed', 'true');
    selection.innerHTML = renderMasteryCertificate(name, tiers, ships, index);
    for (const panel of selection.querySelectorAll('[data-mastery-panel][hidden]')) {
      panel.addEventListener('mastery-tier-open', () => {
        panel.innerHTML = renderMasteryTierPanel(tiers, panel.dataset.masteryPanel);
        setMasteryMissingOnly(selection.dataset.showMissingSkills === 'true');
      }, { once: true });
    }
    selection.querySelector('[data-open-mastery-comparison]').addEventListener('click', event => {
      event.currentTarget.nextElementSibling.insertAdjacentHTML('beforeend', renderMasteryDatabaseTable(name, tiers));
    }, { once: true });
    setMasteryMissingOnly(selection.dataset.showMissingSkills === 'true');
  }
  for (const entry of entries) entry.addEventListener('click', () => selectCertificate(entry));
  function filterCertificates() {
    const query = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const shipId = shipFilter.value;
    let matches = 0;
    entries.forEach((entry, index) => {
      const certificate = searchEntries[index];
      const match = (!shipId || certificate.ships.has(shipId)) &&
        (!query.length || certificate.terms.some(term => query.every(word => term.includes(word))));
      entry.hidden = !match;
      if (match) matches++;
    });
    status.textContent = matches ? `${matches} ${matches === 1 ? 'certificate' : 'certificates'}` : 'No certificates match these filters.';
    if (!selected || selected.hidden) selectCertificate(entries.find(entry => !entry.hidden) ?? null);
  }
  search.addEventListener('input', filterCertificates);
  shipFilter.addEventListener('change', filterCertificates);
  filterCertificates();
}

function setMasteryMissingOnly(checked) {
  const selection = databaseContent.querySelector('#mastery-selection');
  selection.dataset.showMissingSkills = String(checked);
  for (const toggle of selection.querySelectorAll('[data-mastery-missing-only]')) {
    toggle.checked = !toggle.disabled && checked;
  }
}

function renderMasteryShips(ships, selectedTier) {
  const rows = [...ships].sort(([, a], [, b]) => a.name.localeCompare(b.name));
  return `<section class="mastery-ship-list">
    <h3>Ships Using This Mastery</h3>
    <div class="mastery-ship-scroll" role="region" aria-label="Ships Using This Mastery" tabindex="0">
    <table class="mastery-ship-table" aria-label="Ships Using This Mastery">
    <thead><tr><th scope="col">Ship</th><th scope="col">Mastery levels</th></tr></thead>
    <tbody>${rows.map(([id, { name, levels }]) => {
      const tiers = masteryLevels.filter(tier => levels.has(tier));
      return `<tr data-mastery-ship-tiers="${tiers.join(' ')}"${tiers.includes(selectedTier) ? '' : ' hidden'}>
      <td><button type="button" class="ship-reference" data-database-ship="${escapeHtml(id)}">${escapeHtml(name)}</button></td>
      <td><span class="mastery-ship-badges">${tiers.map(tier =>
        `<span role="img" aria-label="Mastery level ${tier}">${renderCertificateBadge(tier)}</span>`
      ).join('')}</span></td>
    </tr>`;
    }).join('')}</tbody>
    </table></div>
  </section>`;
}
