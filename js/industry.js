// Blueprint production, research, and invention calculations and controls.

function formatIndustryDuration(seconds) {
  const total = Math.round(seconds);
  const days = Math.floor(total / 86400);
  const hours = Math.floor(total / 3600) % 24;
  const minutes = Math.floor(total / 60) % 60;
  return [
    days && `${days.toLocaleString()} d`,
    (days || hours) && `${hours} h`,
    (days || hours || minutes) && `${minutes} min`,
    `${total % 60} s`
  ].filter(Boolean).join(' ');
}

const blueprintManufacturingSettings = new Map();
const blueprintManufacturingStoragePrefix = 'eve-blueprint-manufacturing-v1:';
const industryTradeHubs = new Set(['Amarr', 'Dodixie', 'Hek', 'Jita', 'Rens']);
let industrySystemIndex;

function indexIndustrySystems(systems) {
  if (industrySystemIndex?.systems === systems) return industrySystemIndex;
  const byName = new Map();
  const byInitial = new Map();
  for (const system of systems) {
    const name = system[1].toLowerCase();
    if (!byName.has(name)) byName.set(name, system);
    const initial = name[0];
    if (!byInitial.has(initial)) byInitial.set(initial, []);
    byInitial.get(initial).push([name, system[1]]);
  }
  return industrySystemIndex = { systems, byName, byInitial };
}

function readIndustryPreference(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function saveIndustryPreference(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the session cache when storage is unavailable.
  }
}

function readBlueprintManufacturingSettings(blueprintId) {
  if (blueprintManufacturingSettings.has(blueprintId)) return blueprintManufacturingSettings.get(blueprintId);
  const settings = blueprintId ? readIndustryPreference(blueprintManufacturingStoragePrefix + blueprintId) : null;
  const { runs, me, te, systemId, facilityTax, structureBonus, brokerFee } = settings ?? {};
  const percent = value => Number.isFinite(value) && value >= 0 && value <= 100 ? value : 0;
  return {
    runs: Number.isSafeInteger(runs) && runs > 0 ? runs : 1,
    me: Number.isInteger(me) && me >= 0 && me <= 10 ? me : 0,
    te: Number.isInteger(te) && te >= 0 && te <= 20 && te % 2 === 0 ? te : 0,
    systemId: Number.isSafeInteger(systemId) && systemId > 0 ? systemId : null,
    facilityTax: percent(facilityTax),
    structureBonus: percent(structureBonus),
    brokerFee: percent(brokerFee)
  };
}

function saveBlueprintManufacturingSettings(blueprintId, settings) {
  blueprintManufacturingSettings.set(blueprintId, settings);
  saveIndustryPreference(blueprintManufacturingStoragePrefix + blueprintId, settings);
}

function renderIndustryPanel(renderIndustry, hasRuns, research = '', blueprints = [], activity = 'manufacturing', resolveInvention) {
  const blueprintId = blueprints[0]?.[0];
  const settings = readBlueprintManufacturingSettings(blueprintId);
  const { runs, systemId, facilityTax, structureBonus, brokerFee } = settings;
  const invention = resolveInvention?.(blueprintId);
  const { me, te } = invention ?? settings;
  const system = (window.eveIndustrySystems ?? []).find(([id]) => id === systemId);
  const content = renderIndustry(runs, me, te, {
    systemId: system?.[0], exordium: system?.[2],
    facilityRate: facilityTax / 100, structureRate: structureBonus / 100, brokerRate: brokerFee / 100
  }, blueprintId);
  const hasEstimate = blueprints.length > 0;
  const activityName = activity[0].toUpperCase() + activity.slice(1);
  const efficiencySelect = (name, step, selected) => `<label class="field">Manufacturing ${name}
    <select data-manufacturing-${name.toLowerCase()}${invention ? ' disabled' : ''}>${Array.from({ length: 11 }, (_, level) =>
      `<option value="${level * step}"${level * step === selected ? ' selected' : ''}>${level * step}%</option>`).join('')}</select>
  </label>`;
  const controls = hasRuns ? `<div class="industry-job-controls" data-industry-controls data-manufacturing-blueprint="${blueprintId ?? ''}">
    ${blueprints.length > 1 ? `<label class="field">${activity === 'reaction' ? 'Reaction formula' : `${activityName} blueprint`}
      <select data-industry-blueprint>${blueprints.map(([id, name]) => `<option value="${id}">${escapeHtml(name)}</option>`).join('')}</select>
    </label>` : ''}
    <label class="field industry-runs">Runs
      <input type="number" min="1" step="1" value="${runs}" required data-industry-runs>
    </label>
    ${hasEstimate && activity === 'manufacturing' ? efficiencySelect('ME', 1, me) + efficiencySelect('TE', 2, te) : ''}
  </div>` : '';
  const settingsMenu = `<details class="industry-settings-menu">
      <summary class="quiet-button" aria-label="${activityName} actions" title="${activityName} actions">⋯</summary>
      <div class="industry-settings-actions">
      ${activity === 'invention' ? '' : '<button type="button" class="quiet-button" data-reset-manufacturing-prices>Reset to ESI Prices</button>'}
      <button type="button" class="quiet-button" data-reset-manufacturing-settings>Reset ${activityName} Settings</button>
      </div>
    </details>`;
  const structureBonusField = `<label class="field">Structure cost bonus (%)
    <input type="number" min="0" max="100" step="0.01" value="${structureBonus}" data-manufacturing-structure-bonus>
  </label>`;
  const feeControls = hasRuns && hasEstimate ? `<div class="industry-job-controls" data-industry-fee-controls>
    <label class="field">${activityName} system
      <input type="search" list="industry-system-options" placeholder="Search systems" autocomplete="off" value="${escapeHtml(system?.[1] ?? '')}" data-manufacturing-system>
      <datalist id="industry-system-options"></datalist>
    </label><label class="field">Facility tax (%)
      <input type="number" min="0" max="100" step="0.01" value="${facilityTax}" data-manufacturing-facility-tax>
    </label>
    ${activity === 'invention' ? '' : structureBonusField}
    <div class="industry-fee-actions">
      ${activity === 'invention' ? structureBonusField : `<label class="field">Broker fee (%)
        <input type="number" min="0" max="100" step="0.01" value="${brokerFee}" data-manufacturing-broker-fee>
      </label>`}
      ${settingsMenu}
    </div>
  </div>` : '';
  return `<div data-industry-totals>${renderCatalogueInfoTabs([
    ['overview', 'Overview', controls + renderIndustrySection('overview', content.overview, Boolean(controls || research)) + research],
    ['estimate', 'Manufacturing Estimate', feeControls + renderIndustrySection('estimate', content.estimate, Boolean(feeControls))],
    ['skills', 'Required Skills', renderIndustrySection('skills', content.skills)],
    ['reprocessed', 'Reprocessed Materials', renderIndustrySection('reprocessed', content.reprocessed)]
  ], 'industry', 'Industry')}</div>`;
}

function renderIndustrySection(section, content, hasOtherContent = false) {
  return `<div data-industry-section="${section}"${hasOtherContent ? ' data-has-other-content' : ''}>${industrySectionContent(content, hasOtherContent)}</div>`;
}

function industrySectionContent(content, hasOtherContent) {
  return content || (hasOtherContent ? '' : '<p class="subhead">No information is listed for this section.</p>');
}

function bindIndustryPanel(info, renderIndustry, resolveInvention) {
  info.addEventListener('input', filterIndustryRequiredFor);
  info.addEventListener('click', showMoreIndustryRequiredFor);
  info.addEventListener('scroll', showMoreIndustryRequiredFor, true);
  const input = info.querySelector('[data-industry-runs]');
  if (!input) return;
  const controls = info.querySelector('[data-industry-controls]');
  const blueprintSelect = controls.querySelector('[data-industry-blueprint]');
  const blueprintId = () => Number(blueprintSelect?.value ?? controls.dataset.manufacturingBlueprint);
  const me = controls.querySelector('[data-manufacturing-me]');
  const te = controls.querySelector('[data-manufacturing-te]');
  const totals = info.querySelector('[data-industry-totals]');
  const feeControls = totals.querySelector('[data-industry-fee-controls]');
  const settingsMenu = totals.querySelector('.industry-settings-menu');
  if (settingsMenu) {
    const trigger = settingsMenu.querySelector('summary');
    totals.addEventListener('click', event => {
      if (!settingsMenu.contains(event.target)) settingsMenu.open = false;
    });
    settingsMenu.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !settingsMenu.open) return;
      event.preventDefault();
      settingsMenu.open = false;
      trigger.focus();
    });
    settingsMenu.addEventListener('click', event => {
      if (!event.target.closest('[data-reset-manufacturing-prices], [data-reset-manufacturing-settings]')) return;
      settingsMenu.open = false;
      trigger.focus();
    });
  }
  const systemInput = feeControls?.querySelector('[data-manufacturing-system]');
  const facilityTax = feeControls?.querySelector('[data-manufacturing-facility-tax]');
  const structureBonus = feeControls?.querySelector('[data-manufacturing-structure-bonus]');
  const brokerFee = feeControls?.querySelector('[data-manufacturing-broker-fee]');
  const priceFields = () => [...totals.querySelectorAll('[data-manufacturing-unit-price]')];
  const systems = window.eveIndustrySystems ?? [];
  let suggestedHubs;
  const systemOptions = feeControls?.querySelector('datalist');
  const systemName = () => systemInput?.value.trim().toLowerCase() ?? '';
  const selectedSystem = () => {
    const query = systemName();
    return query ? indexIndustrySystems(systems).byName.get(query) : undefined;
  };
  const settingsFields = new Map([[input, 'runs'], [me, 'me'], [te, 'te'],
    [facilityTax, 'facilityTax'], [structureBonus, 'structureBonus'], [brokerFee, 'brokerFee']]);
  const refreshManufacturingTotals = () =>
    totals.querySelectorAll('[data-manufacturing-cost]').forEach(refreshManufacturingEstimate);
  function refreshInventionTotals(sourceId) {
    for (const estimate of totals.querySelectorAll('[data-invention-cost]')) {
      if (sourceId === undefined || estimate.dataset.inventionSource === sourceId) refreshInventionEstimate(estimate);
    }
  }
  function updateUnitPrice(field, id, kind, typeId) {
    const prices = readBlueprintPriceOverrides(id);
    const key = manufacturingPriceKey(typeId, kind);
    if (field.value === '') prices.delete(key);
    else if (Number.isFinite(field.valueAsNumber)) prices.set(key, field.valueAsNumber);
    saveBlueprintPriceOverrides(id, prices);
  }
  function updateSuggestions() {
    const query = systemName();
    let suggestions;
    if (query) {
      suggestions = [];
      const candidates = indexIndustrySystems(systems).byInitial.get(query[0]) ?? [];
      for (const [key, name] of candidates) {
        if (!key.startsWith(query)) continue;
        suggestions.push(name);
        if (suggestions.length === 30) break;
      }
    } else {
      suggestedHubs ??= systems.filter(([, name]) => industryTradeHubs.has(name)).map(([, name]) => name);
      suggestions = suggestedHubs;
    }
    systemOptions.replaceChildren(...suggestions.map(name => new Option(name, name)));
  }
  function updateTotals(preservePrices = true) {
    if (input.validity.valid && Number.isSafeInteger(input.valueAsNumber) &&
        ![facilityTax, structureBonus, brokerFee].some(field => field && !field.validity.valid)) {
      const [systemId, , exordium = false] = selectedSystem() ?? [];
      const prices = preservePrices ? priceFields().map(field => field.value) : [];
      const openInventionPrices = new Set([...totals.querySelectorAll('[data-invention-prices][open]')]
        .map(details => details.dataset.inventionPrices));
      const sections = renderIndustry(input.valueAsNumber, Number(me?.value ?? 0), Number(te?.value ?? 0),
        {
          systemId, exordium,
          facilityRate: Number(facilityTax?.value || 0) / 100,
          structureRate: Number(structureBonus?.value || 0) / 100,
          brokerRate: Number(brokerFee?.value || 0) / 100
        }, blueprintId());
      for (const section of totals.querySelectorAll('[data-industry-section]')) {
        const content = industrySectionContent(sections[section.dataset.industrySection], section.hasAttribute('data-has-other-content'));
        if (section.innerHTML !== content) section.innerHTML = content;
      }
      if (preservePrices) priceFields().forEach((field, index) => { field.value = prices[index] ?? field.value; });
      for (const details of totals.querySelectorAll('[data-invention-prices]')) {
        details.open = openInventionPrices.has(details.dataset.inventionPrices);
      }
      refreshManufacturingTotals();
      refreshInventionTotals();
    }
  }
  async function refreshSystemIndex() {
    if (!selectedSystem() && !totals.querySelector('[data-invention-linked]')) return;
    await loadIndustryCostIndices();
    if (controls.isConnected) updateTotals();
  }
  function applyEfficiency(settings) {
    const invention = resolveInvention?.(blueprintId());
    if (me) {
      me.disabled = Boolean(invention);
      me.value = String(invention?.me ?? settings.me);
    }
    if (te) {
      te.disabled = Boolean(invention);
      te.value = String(invention?.te ?? settings.te);
    }
  }
  function applySettings(settings) {
    input.value = String(settings.runs);
    applyEfficiency(settings);
    systemInput.value = systems.find(([id]) => id === settings.systemId)?.[1] ?? '';
    facilityTax.value = String(settings.facilityTax);
    structureBonus.value = String(settings.structureBonus);
    if (brokerFee) brokerFee.value = String(settings.brokerFee);
    updateSuggestions();
  }
  if (systemInput) updateSuggestions();
  async function updateIndustrySettings(event) {
    if (event.target === blueprintSelect) {
      applySettings(readBlueprintManufacturingSettings(blueprintId()));
      updateTotals(false);
      await refreshSystemIndex();
      return;
    }
    const setting = settingsFields.get(event.target);
    if (setting && blueprintId() && event.target.validity.valid &&
        (event.target !== input || Number.isSafeInteger(input.valueAsNumber))) {
      const settings = readBlueprintManufacturingSettings(blueprintId());
      saveBlueprintManufacturingSettings(blueprintId(), { ...settings, [setting]: Number(event.target.value) });
    }
    if (event.target === systemInput) {
      updateSuggestions();
      const system = selectedSystem();
      if (blueprintId() && (system || !systemName())) {
        const settings = readBlueprintManufacturingSettings(blueprintId());
        saveBlueprintManufacturingSettings(blueprintId(), { ...settings, systemId: system?.[0] ?? null });
      }
      updateTotals();
      await refreshSystemIndex();
      return;
    }
    updateTotals();
  }
  controls.addEventListener('input', updateIndustrySettings);
  feeControls?.addEventListener('input', updateIndustrySettings);
  function applyFinishedInvention(id, sourceId, decryptorId) {
    const previous = readInventionManufacturingChoice(id);
    saveInventionManufacturingChoice(id, { sourceId, decryptorId, fees: previous?.fees });
    applyEfficiency(readBlueprintManufacturingSettings(blueprintId()));
    updateTotals();
  }
  totals.addEventListener('input', event => {
    const field = event.target;
    if (field.matches('[data-decryptor-sort]')) {
      saveDecryptorComparisonSort(Number(field.dataset.decryptorSort), field.value);
      const estimate = field.closest('[data-manufacturing-cost]');
      refreshManufacturingEstimate(estimate);
      estimate.querySelector('[data-decryptor-sort]')?.focus();
      return;
    }
    if (field.matches('[data-invention-unit-price]')) {
      if (!field.validity.valid) return;
      const { inventionPriceSource: sourceId, inventionUnitPrice: typeId } = field.dataset;
      updateUnitPrice(field, sourceId, 'invention', typeId);
      refreshInventionTotals(sourceId);
      refreshManufacturingTotals();
      return;
    }
    if (!field.matches('[data-manufacturing-unit-price]')) return;
    const materials = field.closest('[data-manufacturing-materials]');
    const recipeBlueprintId = materials?.dataset.manufacturingMaterials ?? field.closest('[data-manufacturing-estimate]').dataset.manufacturingEstimate;
    if (recipeBlueprintId && field.validity.valid) {
      updateUnitPrice(field, recipeBlueprintId, field.dataset.priceKind, field.dataset.manufacturingUnitPrice);
    }
    refreshManufacturingTotals();
  });
  totals.addEventListener('click', event => {
    const comparisonRow = event.target.closest('[data-apply-finished-invention]');
    if (comparisonRow && !event.target.closest('[data-related-item]')) {
      const choice = comparisonRow.dataset.applyFinishedInvention;
      const [id, sourceId, decryptorId] = choice.split(':').map(Number);
      applyFinishedInvention(id, sourceId, decryptorId);
      totals.querySelector(`[data-apply-finished-invention="${choice}"] .decryptor-name-button`)?.focus();
      return;
    }
    const useInvention = event.target.closest('[data-use-invention]');
    if (useInvention && !event.target.closest('[data-related-item]')) {
      const estimate = useInvention.closest('[data-invention-cost]');
      const [output, , , , fees] = JSON.parse(estimate.dataset.inventionCost);
      const sourceId = Number(estimate.dataset.inventionSource);
      const decryptorId = Number(useInvention.dataset.useInvention);
      saveInventionManufacturingChoice(output[0], { sourceId, decryptorId, fees });
      applyEfficiency(readBlueprintManufacturingSettings(blueprintId()));
      updateTotals();
      const updatedEstimate = [...totals.querySelectorAll(`[data-invention-source="${sourceId}"]`)]
        .find(row => JSON.parse(row.dataset.inventionCost)[0][0] === output[0]);
      updatedEstimate?.querySelector(`[data-use-invention="${decryptorId}"] .decryptor-name-button`)?.focus();
      return;
    }
    const clearInvention = event.target.closest('[data-clear-invention]');
    if (clearInvention) {
      const id = Number(clearInvention.dataset.clearInvention);
      toggleInventionCost(id);
      applyEfficiency(readBlueprintManufacturingSettings(blueprintId()));
      updateTotals();
      totals.querySelector(`[data-clear-invention="${id}"]`)?.focus();
      return;
    }
    const reset = event.target.closest('[data-reset-invention-prices]');
    if (!reset) return;
    const sourceId = reset.closest('[data-invention-prices]').dataset.inventionPrices;
    const prices = readBlueprintPriceOverrides(sourceId);
    for (const key of prices.keys()) {
      if (key.startsWith('invention:')) prices.delete(key);
    }
    saveBlueprintPriceOverrides(sourceId, prices);
    for (const field of totals.querySelectorAll('[data-invention-unit-price]')) {
      if (field.dataset.inventionPriceSource === sourceId) {
        field.value = '';
        field.placeholder = inventionPricePlaceholder(field.dataset.inventionUnitPrice);
      }
    }
    refreshInventionTotals(sourceId);
    refreshManufacturingTotals();
  });
  totals.querySelector('[data-reset-manufacturing-prices]')?.addEventListener('click', () => {
    for (const recipe of totals.querySelectorAll('[data-manufacturing-estimate]')) {
      const blueprintId = recipe.dataset.manufacturingEstimate;
      if (!blueprintId) continue;
      const prices = readBlueprintPriceOverrides(blueprintId);
      for (const key of prices.keys()) {
        if (key.startsWith('material:') || key.startsWith('sale:')) prices.delete(key);
      }
      saveBlueprintPriceOverrides(blueprintId, prices);
    }
    for (const field of priceFields()) field.value = '';
    refreshManufacturingTotals();
  });
  totals.querySelector('[data-reset-manufacturing-settings]')?.addEventListener('click', () => {
    const defaults = readBlueprintManufacturingSettings();
    if (blueprintId()) saveBlueprintManufacturingSettings(blueprintId(), defaults);
    applySettings(defaults);
    updateTotals();
  });
  refreshManufacturingTotals();
  void refreshSystemIndex();
}

function scaleIndustryMaterials(materials, runs) {
  return materials.map(([id, quantity]) => [id, quantity * runs]);
}

const blueprintPriceOverrides = new Map();
const blueprintPriceStoragePrefix = 'eve-blueprint-prices-v1:';

function readBlueprintPriceOverrides(blueprintId) {
  if (!blueprintPriceOverrides.has(blueprintId)) {
    const stored = readIndustryPreference(blueprintPriceStoragePrefix + blueprintId);
    const prices = new Map(Object.entries(stored ?? {}).filter(([, value]) => Number.isFinite(value) && value >= 0));
    blueprintPriceOverrides.set(blueprintId, prices);
  }
  return blueprintPriceOverrides.get(blueprintId);
}

function saveBlueprintPriceOverrides(blueprintId, prices) {
  blueprintPriceOverrides.set(blueprintId, prices);
  saveIndustryPreference(blueprintPriceStoragePrefix + blueprintId, prices.size ? Object.fromEntries(prices) : null);
}

function manufacturingPriceKey(id, kind) {
  return `${kind}:${id}`;
}

function manufacturingQuantity(base, runs, me) {
  return me ? Math.max(runs, Math.ceil(base * (100 - me) / 100)) : base;
}

function renderManufacturingMaterials(blueprintId, materials, runs, me, relatedTypes) {
  if (!materials.length) return '';
  const quantities = manufacturingQuantities(materials, runs, me);
  const savedPrices = blueprintId ? readBlueprintPriceOverrides(String(blueprintId)) : new Map();
  return `<section class="module-related-section" data-manufacturing-materials="${blueprintId ?? ''}">
    <h3 class="panel-title">Manufacturing Materials</h3>
    <div class="manufacturing-materials-scroll" tabindex="0" role="region" aria-label="Manufacturing materials">
      <table class="manufacturing-materials-table" aria-label="Manufacturing materials">
        <thead><tr><th scope="col">Material</th><th scope="col">Base</th><th scope="col">With ME</th>
          <th scope="col">Saved</th><th scope="col">Unit price (ISK)</th><th scope="col"><span class="sr-only">Info</span></th></tr></thead>
        <tbody>${quantities.map(([id, base, adjusted]) => {
          const [name, file] = relatedTypes?.[id] ?? [String(id)];
          const src = file ? `assets/icons/modules/info/${escapeHtml(file)}` : `https://images.evetech.net/types/${id}/icon?size=32`;
          return `<tr><th scope="row"><span class="manufacturing-material-name"><span class="module-related-icon"><img src="${src}" alt="" loading="lazy"></span>${escapeHtml(name)}</span></th>
            <td>${base.toLocaleString()}</td><td>${adjusted.toLocaleString()}</td><td>${(base - adjusted).toLocaleString()}</td>
            <td><label class="field"><span class="sr-only">Unit price (ISK) for ${escapeHtml(name)}</span>${renderManufacturingPriceInput(id, 'material', savedPrices)}</label></td>
            <td>${renderRelatedItemInfoButton(id, name)}</td></tr>`;
        }).join('')}</tbody>
      </table>
    </div>
  </section>`;
}

function manufacturingQuantities(materials, runs, me) {
  return scaleIndustryMaterials(materials, runs).map(([id, base]) => [id, base, manufacturingQuantity(base, runs, me)]);
}

function renderIndustryEstimate(blueprintId, materials, products, runs, me, relatedTypes = window.eveItemRelatedTypes,
  fees = {}, activity = 'manufacturing') {
  const quantities = manufacturingQuantities(materials, runs, me);
  const outputs = scaleIndustryMaterials(products, runs);
  const savedPrices = blueprintId ? readBlueprintPriceOverrides(String(blueprintId)) : new Map();
  const costInputs = [quantities, outputs, { ...fees, activity }];
  const activityName = activity === 'reaction' ? 'Reaction' : 'Manufacturing';
  const saleFields = outputs.map(([id]) => {
    const label = outputs.length === 1 ? 'Sale price per unit (ISK)'
      : `Sale price per unit for ${relatedTypes?.[id]?.[0] ?? id} (ISK)`;
    return `<label class="field">${escapeHtml(label)}
      ${renderManufacturingPriceInput(id, 'sale', savedPrices)}
    </label>`;
  }).join('');
  const materialsMarkup = activity === 'reaction' && quantities.length
    ? renderModuleRelatedItems('Reaction Materials', quantities, relatedTypes, undefined,
    ([id, base]) => `<span class="manufacturing-material-quantity">${base.toLocaleString()} units</span>
      <label class="field manufacturing-material-price"><span>Unit price (ISK)<span class="sr-only"> for ${escapeHtml(relatedTypes?.[id]?.[0] ?? id)}</span></span>
        ${renderManufacturingPriceInput(id, 'material', savedPrices)}
      </label>`) : '';
  return `<div data-manufacturing-estimate="${blueprintId ?? ''}">${materialsMarkup}
    <section class="module-related-section">
      <h3 class="panel-title">${activityName} Estimate</h3>
      <div class="industry-job-controls">${saleFields}</div>
      <p class="subhead">Leave unit prices blank to use ESI averages.</p>
      <div data-manufacturing-cost="${escapeHtml(JSON.stringify(costInputs))}">${renderManufacturingCost(...costInputs)}</div>
      <p class="subhead">The structure cost bonus reduces the system-index portion of the job fee. Leave broker fee at 0% for an immediate sale.</p>
    </section></div>`;
}

function renderManufacturingPriceInput(id, kind, savedPrices) {
  const override = savedPrices.get(manufacturingPriceKey(id, kind));
  return `<input type="number" min="0" step="any" data-manufacturing-unit-price="${id}" data-price-kind="${kind}"
    value="${override ?? ''}"
    placeholder="${escapeHtml(manufacturingPricePlaceholder(id))}">`;
}

function manufacturingPricePlaceholder(id) {
  const price = getEsiAveragePrice(id);
  return price === null ? 'ESI average unavailable' : formatIskPrice(price);
}

function refreshManufacturingEstimate(estimate) {
  const salePrices = new Map();
  const materialPrices = new Map();
  const recipe = estimate.closest('[data-manufacturing-estimate]');
  const overviewMaterials = recipe.closest('[data-industry-totals]')?.querySelectorAll('[data-manufacturing-materials]') ?? [];
  const matchingMaterials = [...overviewMaterials].find(section => section.dataset.manufacturingMaterials === recipe.dataset.manufacturingEstimate);
  const fields = [...recipe.querySelectorAll('[data-manufacturing-unit-price]'),
    ...matchingMaterials?.querySelectorAll('[data-manufacturing-unit-price]') ?? []];
  for (const field of fields) {
    const id = Number(field.dataset.manufacturingUnitPrice);
    field.placeholder = manufacturingPricePlaceholder(id);
    if (!field.validity.valid) {
      estimate.innerHTML = '<p class="subhead">Enter a valid unit price of zero or more.</p>';
      return;
    }
    const overrides = field.dataset.priceKind === 'material' ? materialPrices : salePrices;
    if (Number.isFinite(field.valueAsNumber)) overrides.set(id, field.valueAsNumber);
  }
  estimate.innerHTML = renderManufacturingCost(...JSON.parse(estimate.dataset.manufacturingCost), salePrices, materialPrices);
}

function industryJobFeeParts(value, systemIndex, { exordium = false, facilityRate = 0, structureRate = 0, activity }) {
  const pilot = activeLinkedProfile();
  const systemCost = value * (systemIndex ?? 0);
  return {
    systemCost,
    structureSavings: systemCost * structureRate,
    facilityTax: value * facilityRate,
    sccSurcharge: value * 0.04,
    alphaSurcharge: pilot && inferCloneState(pilot) === 'alpha' ? value * 0.0025 : 0,
    exordiumSurcharge: exordium && activity !== 'reaction' ? value * 0.05 : 0
  };
}

function totalIndustryJobFee({ systemCost, structureSavings, facilityTax, sccSurcharge, alphaSurcharge, exordiumSurcharge }) {
  return systemCost - structureSavings + facilityTax + sccSurcharge + alphaSurcharge + exordiumSurcharge;
}

function calculateManufacturingCost(quantities, outputs, { systemId, exordium = false, facilityRate = 0, structureRate = 0,
  brokerRate = 0, activity = 'manufacturing' }, salePrices, materialPrices, inventionCost) {
  let baseCost = 0;
  let adjustedCost = 0;
  let savings = 0;
  let missing = 0;
  let estimatedItemValue = 0;
  let missingAdjustedPrices = 0;
  for (const [id, base, adjusted] of quantities) {
    const adjustedPrice = getEsiAdjustedPrice(id);
    if (adjustedPrice === null) missingAdjustedPrices++;
    else estimatedItemValue += base * adjustedPrice;
    const price = materialPrices.get(id) ?? getEsiAveragePrice(id);
    if (price === null) {
      missing++;
      continue;
    }
    baseCost += base * price;
    adjustedCost += adjusted * price;
    savings += (base - adjusted) * price;
  }
  let outputValue = 0;
  let unpricedOutputs = 0;
  const outputPrices = new Map();
  for (const [id, quantity] of outputs) {
    const price = salePrices.get(id) ?? getEsiAveragePrice(id);
    outputPrices.set(id, price);
    if (price === null) unpricedOutputs++;
    else outputValue += quantity * price;
  }
  const salesTaxRate = 0.075 * (1 - 0.11 * readLearnedSkillRank('Accounting'));
  const salesTax = outputValue * salesTaxRate;
  const brokerFee = outputValue * brokerRate;
  const systemIndex = getIndustryCostIndex(systemId, activity);
  const hasJobFee = systemIndex !== null && missingAdjustedPrices === 0;
  const feeParts = industryJobFeeParts(estimatedItemValue, systemIndex, { exordium, facilityRate, structureRate, activity });
  const jobFee = hasJobFee ? totalIndustryJobFee(feeParts) : null;
  const netProfit = missing || unpricedOutputs || jobFee === null || inventionCost === null ? null
    : outputValue - adjustedCost - jobFee - salesTax - brokerFee - inventionCost;
  const saleFraction = 1 - salesTaxRate - brokerRate;
  const breakEven = outputs.map(([id, quantity]) => {
    const otherOutputs = outputs.filter(([otherId]) => otherId !== id);
    if (missing || !hasJobFee || inventionCost === null || saleFraction <= 0 || quantity <= 0 ||
        otherOutputs.some(([otherId]) => outputPrices.get(otherId) === null)) return [id, null];
    const otherValue = otherOutputs.reduce((total, [otherId, count]) => total + count * outputPrices.get(otherId), 0);
    const price = Math.max(0, ((adjustedCost + jobFee + inventionCost) / saleFraction - otherValue) / quantity);
    const cents = price * 100;
    return [id, Math.ceil(cents - Number.EPSILON * cents) / 100];
  });
  return { baseCost, adjustedCost, savings, missing, missingAdjustedPrices, outputValue, unpricedOutputs, salesTaxRate,
    salesTax, brokerFee, systemIndex, hasJobFee, feeParts, jobFee, netProfit, breakEven };
}

function renderManufacturingCost(quantities, outputs, fees = {}, salePrices = new Map(), materialPrices = new Map()) {
  const { systemId, exordium = false, facilityRate = 0, structureRate = 0, brokerRate = 0,
    activity = 'manufacturing', invention, inventionRuns = 1 } = fees;
  const formatMoney = amount => `${formatIskPrice(amount)} ISK`;
  const inventionOption = invention ? getLinkedInventionOutcome(invention) : null;
  const inventionPerRun = inventionOption?.[7] ?? null;
  const inventionCost = invention ? inventionBatch(inventionRuns, inventionOption).cost : 0;
  const { baseCost, adjustedCost, savings, missing, missingAdjustedPrices, outputValue, unpricedOutputs, salesTaxRate,
    salesTax, brokerFee, systemIndex, hasJobFee, feeParts, jobFee, netProfit, breakEven } =
    calculateManufacturingCost(quantities, outputs, fees, salePrices, materialPrices, inventionCost);
  const { systemCost, structureSavings, facilityTax, sccSurcharge, alphaSurcharge, exordiumSurcharge } = feeParts;
  const isReaction = activity === 'reaction';
  const stats = missing ? [] : isReaction ? [['Material cost', formatMoney(baseCost)]] : [
    ['Before ME', formatMoney(baseCost)], ['With ME', formatMoney(adjustedCost)], ['ISK saved', formatMoney(savings)]
  ];
  stats.push(['Total output value', unpricedOutputs ? 'Unavailable' : formatMoney(outputValue)]);
  const formatFee = amount => hasJobFee ? formatMoney(amount) : 'Unavailable';
  const rateFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 3 });
  stats.push(
    ['Profit before fees', missing || unpricedOutputs ? 'Unavailable' : formatMoney(outputValue - adjustedCost)],
    [isReaction ? 'Reaction cost index' : 'Manufacturing cost index',
      systemIndex === null ? (systemId ? 'Unavailable' : 'Select a system') : rateFormat.format(systemIndex)],
    ['System cost before structure bonus', formatFee(systemCost)],
    [`Structure bonus savings (${rateFormat.format(structureRate)})`, formatFee(structureSavings)],
    [`Facility tax (${rateFormat.format(facilityRate)})`, formatFee(facilityTax)],
    ['SCC surcharge (4%)', formatFee(sccSurcharge)],
    ...(alphaSurcharge ? [['Alpha clone surcharge (0.25%)', formatFee(alphaSurcharge)]] : []),
    ...(exordium && !isReaction ? [['Exordium surcharge (5%)', formatFee(exordiumSurcharge)]] : []),
    [isReaction ? 'Total reaction job fee' : 'Total manufacturing job fee', formatFee(jobFee)],
    ...(invention ? [
      ['Expected invention cost per licensed run', inventionPerRun === null ? 'Unavailable' : formatMoney(inventionPerRun)],
      ['Expected invention cost for this job', inventionCost === null ? 'Unavailable' : formatMoney(inventionCost)]
    ] : []),
    [`Sales tax (${rateFormat.format(salesTaxRate)})`, unpricedOutputs ? 'Unavailable' : formatMoney(salesTax)],
    [`Broker fee (${rateFormat.format(brokerRate)})`, unpricedOutputs && brokerRate ? 'Unavailable' : formatMoney(brokerFee)],
    ['Estimated net profit', netProfit === null ? 'Unavailable' : formatMoney(netProfit)]
  );
  for (const [id, price] of breakEven) {
    const label = outputs.length === 1 ? 'Break-even sale price per unit'
      : `Break-even per unit · ${window.eveItemRelatedTypes?.[id]?.[0] ?? id}`;
    stats.push([label, price === null ? 'Unavailable' : formatMoney(price)]);
  }
  return renderModuleStats(stats) +
    (outputs.length > 1 ? '<p class="subhead">Break-even assumes the other outputs sell at the prices shown above.</p>' : '') +
    (missing ? `<p class="subhead">Enter unit prices for ${missing} of ${quantities.length} materials without an ESI average.</p>` : '') +
    (unpricedOutputs ? `<p class="subhead">Enter sale prices for ${unpricedOutputs} of ${outputs.length} outputs without an ESI average.</p>` : '') +
    (systemId && missingAdjustedPrices ? `<p class="subhead">ESI adjusted prices are missing for ${missingAdjustedPrices} of ${quantities.length} materials.</p>` : '') +
    renderFinishedDecryptorComparison(quantities, outputs, fees, salePrices, materialPrices);
}

// CCP's cumulative research progression for a rank-one blueprint, in seconds.
const researchLevelTimes = [0, 105, 250, 595, 1414, 3360, 8000, 19000, 45255, 107700, 256000];

function researchTimeStat(activity, firstLevelSeconds, start, target) {
  const seconds = firstLevelSeconds * (researchLevelTimes[target] - researchLevelTimes[start]) / researchLevelTimes[1];
  return ['Total research time', industryTimeStat(activity, seconds)[1]];
}

function renderIndustryResearch(activity, firstLevelSeconds) {
  if (!Number.isFinite(firstLevelSeconds)) return '';
  const title = `${activity} Research`;
  const options = first => Array.from({ length: 10 }, (_, index) => {
    const level = first + index;
    return `<option value="${level}">${level * (activity === 'TE' ? 2 : 1)}%</option>`;
  }).join('');
  return `<section class="module-related-section" data-industry-research="${activity}">
    <h3 class="panel-title">${title}</h3>
    <div class="industry-research-controls">
      <label class="field">Starting ${activity}<select data-research-start>${options(0)}</select></label>
      <label class="field">Target ${activity}<select data-research-target>${options(1)}</select></label>
    </div>
    <div data-research-time aria-live="polite">${renderModuleStats([researchTimeStat(`${activity} research`, firstLevelSeconds, 0, 1)])}</div>
  </section>`;
}

function bindIndustryResearch(info, baseTimes) {
  for (const section of info.querySelectorAll('[data-industry-research]')) {
    const activity = section.dataset.industryResearch;
    const seconds = baseTimes[activity === 'ME' ? 1 : 2];
    const start = section.querySelector('[data-research-start]');
    const target = section.querySelector('[data-research-target]');
    const time = section.querySelector('[data-research-time]');
    section.addEventListener('change', () => {
      const from = Number(start.value);
      target.value = String(Math.max(from + 1, Number(target.value)));
      for (const option of target.options) option.disabled = Number(option.value) <= from;
      time.innerHTML = renderModuleStats([researchTimeStat(`${activity} research`, seconds, from, Number(target.value))]);
    });
  }
}

function industryTimeStat(activity, seconds, requirements = [], runs = 1, te = 0) {
  const span = runs === 1 ? 'per run' : `for ${runs.toLocaleString()} runs`;
  const label = `${activity[0].toUpperCase()}${activity.slice(1)} time ${span}`;
  seconds *= runs;
  const researchedSeconds = seconds * (100 - te) / 100;
  const comparison = [`${formatIndustryDuration(seconds)} base`];
  if (te) comparison.push(`${formatIndustryDuration(researchedSeconds)} with TE`);
  if (activeCharacterRanks) {
    const adjusted = researchedSeconds * industrySkillTimeMultiplier(activity, requirements);
    comparison.push(`${formatIndustryDuration(adjusted)} ${te ? 'with TE and skills' : 'with skills'}`);
  }
  return [label, comparison.join(' · ')];
}

function industrySkillTimeMultiplier(activity, requirements = []) {
  if (!activeCharacterRanks) return 1;
  const skillMultiplier = (name, attribute) => {
    const value = getSkillCatalogue().byName.get(name)?.attributes?.find(([key]) => key === attribute)?.[1];
    const bonus = Number.parseFloat(value) || 0;
    return 1 + bonus * readLearnedSkillRank(name) / 100;
  };
  let multiplier;
  if (activity === 'reaction') {
    multiplier = skillMultiplier('Reactions', 'Reaction Time Bonus');
  } else {
    multiplier = skillMultiplier('Advanced Industry', 'Industry Job Length Bonus');
    if (activity === 'manufacturing') {
      multiplier *= skillMultiplier('Industry', 'Manufacturing Time Bonus');
      // SDE manufacturing bonuses on specialist skills apply only to recipes that require them.
      const specialists = new Set(requirements.map(([name]) => name));
      specialists.delete('Industry');
      specialists.delete('Advanced Industry');
      for (const name of specialists) multiplier *= skillMultiplier(name, 'Manufacturing Time Bonus');
    } else if (activity === 'copying') {
      multiplier *= skillMultiplier('Science', 'Copy Speed Bonus');
    } else if (activity === 'ME research') {
      multiplier *= skillMultiplier('Metallurgy', 'Mineral Need Research Bonus');
    } else if (activity === 'TE research') {
      multiplier *= skillMultiplier('Research', 'Blueprint Manufacture Time Bonus');
    }
  }
  return multiplier;
}

function blueprintListIcon(id) {
  return `https://images.evetech.net/types/${id}/bp?size=32`;
}

function renderManufacturingBlueprint(id, name, output, timing) {
  return `<section class="module-related-section">
    <h3 class="panel-title">Blueprint</h3>
    <div class="manufacturing-blueprint-row">
      <div class="manufacturing-blueprint-name">
        ${id ? `<span class="module-related-icon"><img src="${blueprintListIcon(id)}" alt="" loading="lazy"></span>` : ''}
        <span>${escapeHtml(name)}</span>
        ${id ? renderRelatedItemInfoButton(id, name, 'item-tab-industry') : ''}
      </div>
      <span class="manufacturing-blueprint-output">Output per run <strong>${output.toLocaleString()}</strong></span>
    </div>
    ${renderModuleStats([timing])}
  </section>`;
}

const industryMaterialUses = new Map();

const industryRecipeBatchSize = 100;
const industryRecipeLists = new WeakMap();

function industryRecipes(id, byId) {
  const [count, ids] = industryMaterialUses.get(id) ?? [0, []];
  return { count, recipes: ids.map(recipeId => byId.get(recipeId)) };
}

function renderIndustryRecipeRows(recipes) {
  const relatedTypes = window.eveItemRelatedTypes;
  const recipeTypes = Object.fromEntries(recipes.map(([id, name, , icon]) => [id, [name, icon ?? relatedTypes?.[id]?.[1]]]));
  const blueprintIds = new Set(recipes.filter(([, , category = blueprintCategoryId]) => category === blueprintCategoryId)
    .map(([id]) => id));
  return renderModuleRelatedRows(recipes.map(([id]) => [id]), recipeTypes, 'item-tab-industry',
    undefined, undefined, id => blueprintIds.has(id) ? blueprintListIcon(id) : undefined);
}

function getIndustryRecipeList(section) {
  let state = industryRecipeLists.get(section);
  if (!state) {
    const id = Number(section.dataset.requiredForMaterial);
    const { count, recipes } = industryRecipes(id, getItemCatalogueById());
    state = { id, count, recipes, matches: recipes, matchCount: count, revision: 0, loadingMore: false };
    industryRecipeLists.set(section, state);
  }
  return state;
}

async function requestIndustryRecipes(section, state, load) {
  const revision = state.revision;
  const status = section.querySelector('[data-required-for-status]');
  status.textContent = 'Loading recipes…';
  try {
    const recipes = await load();
    if (section.isConnected && state.revision === revision) return recipes;
  } catch {
    if (state.revision === revision) status.textContent = 'Recipes could not be loaded. Try again.';
  }
}

function filterIndustryRequiredFor(event) {
  const search = event.target.closest('[data-required-for-search]');
  if (search) void updateIndustryRecipeSearch(search);
}

async function restoreIndustryRecipePosition(panel, position) {
  if (!position) return;
  const section = panel.querySelector(`[data-required-for-material="${CSS.escape(position.id)}"]`);
  if (!section) return;
  const search = section.querySelector('[data-required-for-search]');
  const list = section.querySelector('.module-related-list');
  const more = section.querySelector('[data-required-for-more]');
  search.value = position.search;
  await updateIndustryRecipeSearch(search);
  while (section.isConnected && search.value === position.search && !more.hidden && list.childElementCount < position.rows) {
    const count = list.childElementCount;
    await showMoreIndustryRequiredFor({ target: more });
    if (list.childElementCount === count) break;
  }
  if (section.isConnected && search.value === position.search) section.scrollTop = position.scroll;
}

async function updateIndustryRecipeSearch(search) {
  const section = search.closest('[data-required-for-material]');
  const state = getIndustryRecipeList(section);
  state.revision++;
  const query = search.value.trim().toLowerCase();
  if (query && !state.searchRecipes && state.recipes.length < state.count) {
    const index = await requestIndustryRecipes(section, state, () => loadIndustryRecipeData(state.id, 'search'));
    if (!index) return;
    state.searchRecipes = state.recipes.slice(0, industryRecipeBatchSize).concat(index);
  }
  const recipes = state.searchQuery && query.startsWith(state.searchQuery)
    ? state.matches : query ? state.searchRecipes ?? state.recipes : state.recipes;
  state.matches = query ? recipes.filter(recipe => recipe[1].toLowerCase().includes(query)) : recipes;
  state.searchQuery = query;
  state.matchCount = query ? state.matches.length : state.count;
  section.querySelector('[data-required-for-status]').textContent = '';
  section.querySelector('.module-related-list').innerHTML = renderIndustryRecipeRows(state.matches.slice(0, industryRecipeBatchSize));
  section.querySelector('[data-required-for-empty]').hidden = state.matchCount > 0;
  section.querySelector('[data-required-for-more]').hidden = state.matchCount <= industryRecipeBatchSize;
  section.scrollTop = 0;
}

async function showMoreIndustryRequiredFor(event) {
  const button = event.type === 'scroll'
    ? event.target.matches?.('[data-required-for-material]') && event.target.querySelector('[data-required-for-more]')
    : event.target.closest('[data-required-for-more]');
  if (!button || button.hidden) return;
  const section = button.closest('[data-required-for-material]');
  if (event.type === 'scroll' && section.scrollHeight - section.scrollTop - section.clientHeight > 120) return;
  const state = getIndustryRecipeList(section);
  const search = section.querySelector('[data-required-for-search]');
  if (state.loadingMore) return;
  if (search.value.trim() && !state.searchRecipes && state.recipes.length < state.count) {
    if (event.type !== 'scroll') await updateIndustryRecipeSearch(search);
    return;
  }
  const list = section.querySelector('.module-related-list');
  const start = list.childElementCount;
  if (start >= state.matches.length && start < state.matchCount) {
    state.loadingMore = true;
    const page = Math.floor(start / industryRecipeBatchSize);
    const recipes = await requestIndustryRecipes(section, state, () => loadIndustryRecipeData(state.id, page));
    state.loadingMore = false;
    if (!recipes) return;
    state.recipes = state.recipes.concat(recipes);
    state.matches = state.recipes;
  }
  section.querySelector('[data-required-for-status]').textContent = '';
  list.insertAdjacentHTML('beforeend', renderIndustryRecipeRows(state.matches.slice(start, start + industryRecipeBatchSize)));
  if (document.activeElement === button) list.children[start]?.querySelector('button')?.focus();
  button.hidden = list.childElementCount >= state.matchCount;
}

function renderIndustryRequiredFor(id, byId = getItemCatalogueById()) {
  const { count, recipes } = industryRecipes(id, byId);
  return count ? `<div class="industry-required-for" data-required-for-material="${id}" tabindex="0" role="region" aria-label="Required For">
    <label class="field industry-required-for-search">
      <input type="search" data-required-for-search aria-label="Search Required For" placeholder="Search Required For" autocomplete="off">
    </label>
    <section class="module-related-section">
      <h3 class="panel-title">Required For</h3>
      <ul class="module-related-list">${renderIndustryRecipeRows(recipes)}</ul>
    </section>
    <button type="button" class="quiet-button" data-required-for-more${count <= industryRecipeBatchSize ? ' hidden' : ''}>Show more recipes</button>
    <p class="subhead" data-required-for-empty hidden>No recipes match your search.</p>
    <p class="subhead" data-required-for-status role="status"></p>
  </div>` : '';
}

function renderIndustrySkills(skills = [], activity, chanceSkills) {
  const [science, encryption] = chanceSkills ?? [[], null];
  const showSkillStatus = Boolean(activeCharacterRanks);
  if (!skills.length && !showSkillStatus) return '';
  const canStart = showSkillStatus && skills.every(([name, level]) => readLearnedSkillRank(name) >= level);
  const plan = showSkillStatus && !canStart
    ? renderPlanMissingMasteryButton(skills.map(([name, level]) => `${name} ${masteryLevels[level - 1]}`))
    : '';
  return `<section class="module-related-section">
    <h3 class="panel-title">Required Skills</h3>
    ${showSkillStatus ? `<div class="industry-skill-toolbar"><p class="industry-skill-status ${canStart ? 'is-ready' : 'is-missing'}">${canStart
      ? `Can start ${activity} · ${skills.length ? 'Skill requirements met' : 'No skills required'}`
      : `Cannot start ${activity} · Required skills missing`}</p>${plan}</div>` : ''}
    ${skills.length ? `<ul class="module-related-list industry-skill-list">${skills.map(([name, level]) => {
      const required = masteryLevels[level - 1];
      const activeRank = showSkillStatus ? readLearnedSkillRank(name) : null;
      const belowRequired = activeRank !== null && activeRank < level;
      const affectsChance = science.includes(name) || encryption === name;
      return `<li${belowRequired ? ' class="industry-skill-below-required"' : ''}>
        ${renderSkillDiodes(level, activeRank ?? 0)}
        <button type="button" class="ship-reference" data-skill-reference="${escapeHtml(name)}" ${skillDetailsTriggerAttributes}>${escapeHtml(`${name} ${required}`)}</button>
        ${affectsChance ? '<span class="module-related-quantity">Affects chance</span>' : ''}
        ${showSkillStatus && !belowRequired ? renderMasteryStatus(true) : ''}
      </li>`;
    }).join('')}</ul>` : ''}
  </section>`;
}

function renderInventionPrices(sourceId, ingredients, relatedTypes) {
  const prices = readBlueprintPriceOverrides(String(sourceId));
  const ids = new Set([...ingredients, ...(window.eveInventionDecryptors ?? [])].map(([id]) => id));
  return `<details class="module-related-section" data-invention-prices="${sourceId}">
    <summary class="panel-title">Invention Unit Prices</summary>
    <p class="subhead">Blank material and decryptor prices use ESI averages. For a blueprint copy, enter the cost of one licensed run. For a relic, enter the cost of one relic.</p>
    <div class="industry-job-controls">
    <label class="field">Source copy or relic per attempt (ISK)
      <input type="number" min="0" step="any" data-invention-unit-price="source" data-invention-price-source="${sourceId}"
        value="${prices.get(manufacturingPriceKey('source', 'invention')) ?? ''}" placeholder="0">
    </label>${[...ids].map(id => `<label class="field">
      ${escapeHtml(relatedTypes[id]?.[0] ?? id)} (ISK)
      <input type="number" min="0" step="any" data-invention-unit-price="${id}" data-invention-price-source="${sourceId}"
        value="${prices.get(manufacturingPriceKey(id, 'invention')) ?? ''}" placeholder="${escapeHtml(manufacturingPricePlaceholder(id))}">
    </label>`).join('')}
    <button type="button" class="quiet-button" data-reset-invention-prices>Reset Invention Prices</button></div>
  </details>`;
}

function inventionPricePlaceholder(id) {
  return id === 'source' ? '0' : manufacturingPricePlaceholder(Number(id));
}

function renderInventionEstimate(sourceId, output, chanceSkills, ingredients, outputMaterials, fees = {}) {
  const inputs = [output, chanceSkills ?? null, ingredients, outputMaterials ?? null, fees];
  return `<div data-invention-source="${sourceId}" data-invention-cost="${escapeHtml(JSON.stringify(inputs))}">
    ${renderInventionDecryptors(sourceId, ...inputs)}
  </div>`;
}

function refreshInventionEstimate(estimate) {
  estimate.innerHTML = renderInventionDecryptors(estimate.dataset.inventionSource, ...JSON.parse(estimate.dataset.inventionCost));
}

const inventionManufacturingChoices = new Map();
const inventionManufacturingChoicePrefix = 'eve-invention-manufacturing-v1:';

function readInventionManufacturingChoice(id) {
  if (!inventionManufacturingChoices.has(id)) {
    inventionManufacturingChoices.set(id, readIndustryPreference(inventionManufacturingChoicePrefix + id));
  }
  return inventionManufacturingChoices.get(id);
}

function saveInventionManufacturingChoice(id, choice) {
  inventionManufacturingChoices.set(id, choice);
  saveIndustryPreference(inventionManufacturingChoicePrefix + id, choice || null);
}

function toggleInventionCost(blueprintId) {
  const choice = readInventionManufacturingChoice(blueprintId);
  if (choice?.excluded) {
    const { excluded, ...previous } = choice;
    saveInventionManufacturingChoice(blueprintId, previous.sourceId ? previous : null);
  } else {
    // Older excluded choices discarded the selection. Restore the blueprint default.
    saveInventionManufacturingChoice(blueprintId, choice?.sourceId === 0 ? null : { ...choice, excluded: true });
  }
}

function inventionOutcome(sourceId, [, baseRuns, baseChance], chanceSkills, ingredients, outputMaterials,
  { systemId, exordium, facilityRate, structureRate } = {}) {
  const decryptors = window.eveInventionDecryptors ?? [];
  const [science, encryption] = chanceSkills ?? [[], null];
  const useCharacterSkills = Boolean(activeCharacterRanks && chanceSkills);
  const scienceRanks = useCharacterSkills ? science.reduce((total, name) => total + readLearnedSkillRank(name), 0) : 0;
  const encryptionRank = useCharacterSkills && encryption ? readLearnedSkillRank(encryption) : 0;
  const skillMultiplier = 1 + scienceRanks / 30 + encryptionRank / 40;
  const chanceLabel = useCharacterSkills ? 'Success chance' : 'Base chance';
  const materialValue = (materials, readPrice) => {
    if (!materials) return null;
    let total = 0;
    for (const [id, count] of materials) {
      const price = readPrice(id);
      if (price === null) return null;
      total += count * price;
    }
    return total;
  };
  const overrides = readBlueprintPriceOverrides(String(sourceId));
  const inventionPrice = id => overrides.get(manufacturingPriceKey(id, 'invention')) ?? getEsiAveragePrice(id);
  const sourceCost = overrides.get(manufacturingPriceKey('source', 'invention')) ?? 0;
  const inputCost = materialValue(ingredients, inventionPrice);
  const outputValue = materialValue(outputMaterials, getEsiAdjustedPrice);
  const systemIndex = getIndustryCostIndex(systemId, 'invention');
  const jobFee = systemIndex === null || outputValue === null ? null
    : totalIndustryJobFee(industryJobFeeParts(outputValue * 0.02, systemIndex,
      { exordium, facilityRate, structureRate, activity: 'invention' }));
  const options = [[null, 1, 0, 0, 0], ...decryptors].map(([id, multiplier, runs, me, te]) => {
    const chance = Math.min(1, baseChance * skillMultiplier * multiplier);
    const decryptorCost = id === null ? 0 : inventionPrice(id);
    const costPerAttempt = inputCost === null || jobFee === null || decryptorCost === null ? null
      : inputCost + sourceCost + jobFee + decryptorCost;
    const expectedCost = costPerAttempt === null || !chance ? null : costPerAttempt / chance;
    const licensedRuns = baseRuns + runs;
    const costPerRun = expectedCost === null || licensedRuns <= 0 ? null : expectedCost / licensedRuns;
    return [id, chance, licensedRuns, me, te, decryptorCost, expectedCost, costPerRun, costPerAttempt];
  });
  return { options, inputCost, sourceCost, systemIndex, jobFee, outputValue, chanceLabel };
}

function getLinkedInventionOutcome(invention) {
  const { sourceId, output, chanceSkills, ingredients, outputMaterials, fees, decryptorId } = invention;
  return inventionOutcome(sourceId, output, chanceSkills, ingredients, outputMaterials, fees)
    .options.find(([id]) => (id ?? 0) === decryptorId);
}

function inventionBatch(runs, option) {
  const [, chance, licensedRuns, , , , expectedCost] = option ?? [];
  const copiesNeeded = licensedRuns > 0 ? Math.ceil(runs / licensedRuns) : null;
  const attempts = copiesNeeded !== null && chance > 0 ? copiesNeeded / chance : null;
  const cost = copiesNeeded !== null && Number.isFinite(expectedCost) ? copiesNeeded * expectedCost : null;
  const leftoverRuns = copiesNeeded === null ? null : copiesNeeded * licensedRuns - runs;
  return { copiesNeeded, attempts, cost, leftoverRuns };
}

function resolveLinkedInvention(blueprintId, lookup = id => getItemCatalogueById()?.get(id)) {
  if (!blueprintId) return null;
  const blueprint = lookup(blueprintId);
  const choice = readInventionManufacturingChoice(blueprintId) ??
    { sourceId: blueprint?.[17]?.[0], decryptorId: 0 };
  if (choice.excluded || !choice.sourceId) return null;
  const source = lookup(choice.sourceId)?.[14];
  const output = source?.[0].find(([id]) => id === blueprintId);
  const outputMaterials = blueprint?.[13]?.[2];
  if (!output || !outputMaterials) return null;
  const decryptor = choice.decryptorId ? window.eveInventionDecryptors?.find(([id]) => id === choice.decryptorId) : null;
  if (choice.decryptorId && !decryptor) return null;
  return {
    me: 2 + (decryptor?.[3] ?? 0), te: 4 + (decryptor?.[4] ?? 0),
    costInputs: { ...choice, output, chanceSkills: source[4], ingredients: source[2], outputMaterials }
  };
}

const decryptorComparisonSort = new Map();
const decryptorComparisonSortPrefix = 'eve-decryptor-comparison-sort-v1:';
const decryptorComparisonSortModes = ['profit', 'break-even', 'profit-per-hour-with-copying'];

function readDecryptorComparisonSort(blueprintId) {
  if (!decryptorComparisonSort.has(blueprintId)) {
    let sort = 'profit';
    try {
      const stored = localStorage.getItem(decryptorComparisonSortPrefix + blueprintId);
      if (decryptorComparisonSortModes.includes(stored)) sort = stored;
    } catch {
      // Use the default when storage is unavailable.
    }
    decryptorComparisonSort.set(blueprintId, sort);
  }
  return decryptorComparisonSort.get(blueprintId);
}

function saveDecryptorComparisonSort(blueprintId, value) {
  const sort = decryptorComparisonSortModes.includes(value) ? value : 'profit';
  decryptorComparisonSort.set(blueprintId, sort);
  try {
    localStorage.setItem(decryptorComparisonSortPrefix + blueprintId, sort);
  } catch {
    // Keep the selection in memory when storage is unavailable.
  }
}

function renderExcludeInventionButton(blueprintId, excluded) {
  const label = excluded ? 'Include invention cost' : 'Exclude invention cost';
  return `<button type="button" class="quiet-button" data-clear-invention="${blueprintId}" aria-pressed="${excluded}">${label}</button>`;
}

function renderFinishedDecryptorComparison(quantities, outputs, fees, salePrices, materialPrices) {
  const comparison = fees.finishedInvention;
  if (!comparison?.sources.length) return '';
  const related = window.eveItemRelatedTypes;
  const money = value => value === null ? 'Unavailable' : `${formatIskPrice(value)} ISK`;
  const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
  const skillMultiplier = industrySkillTimeMultiplier('manufacturing', comparison.timing?.skills);
  const inventionTimeMultiplier = industrySkillTimeMultiplier('invention');
  const copyTimeMultiplier = industrySkillTimeMultiplier('copying');
  const results = comparison.sources.flatMap(({ sourceId, output, chanceSkills, ingredients, seconds, copySeconds }) => {
    const { options } = inventionOutcome(sourceId, output, chanceSkills, ingredients, comparison.outputMaterials,
      fees.invention?.fees ?? fees);
    return options.map(option => {
      const [id, chance, licensedRuns, me, te] = option;
      const { attempts, cost } = inventionBatch(comparison.runs, option);
      const adjusted = quantities.map(([typeId, base]) =>
        [typeId, base, manufacturingQuantity(base, comparison.runs, 2 + me)]);
      const { netProfit, breakEven } =
        calculateManufacturingCost(adjusted, outputs, fees, salePrices, materialPrices, cost);
      const hours = comparison.timing?.seconds * comparison.runs * (100 - (4 + te)) / 100 * skillMultiplier / 3600;
      const inventionHours = attempts !== null && Number.isFinite(seconds) ? seconds * inventionTimeMultiplier * attempts / 3600 : null;
      const copyHours = copySeconds === 0 ? 0
        : attempts !== null && Number.isFinite(copySeconds) ? copySeconds * copyTimeMultiplier * attempts / 3600 : null;
      const totalHours = Number.isFinite(hours) && hours > 0 && Number.isFinite(inventionHours) && inventionHours >= 0 &&
        Number.isFinite(copyHours) && copyHours >= 0 ? hours + inventionHours + copyHours : null;
      const fullProfitPerHour = netProfit !== null && totalHours !== null ? netProfit / totalHours : null;
      return [id, sourceId, { netProfit, breakEven, fullProfitPerHour,
        chance: Number.isFinite(chance) ? chance : null,
        licensedRuns: Number.isFinite(licensedRuns) && licensedRuns > 0 ? licensedRuns : null }];
    });
  });
  const sort = readDecryptorComparisonSort(comparison.blueprintId);
  const lowestBreakEven = sort === 'break-even';
  const sortByHourlyProfit = sort === 'profit-per-hour-with-copying';
  const sortValue = ([, , stats]) => lowestBreakEven ? stats.breakEven[0]?.[1] ?? null
    : sortByHourlyProfit ? stats.fullProfitPerHour : stats.netProfit;
  results.sort((left, right) => {
    // Keep the baseline visible at the top regardless of the chosen sort.
    const baselineOrder = Number(right[0] === null) - Number(left[0] === null);
    if (baselineOrder) return baselineOrder;
    const a = sortValue(left);
    const b = sortValue(right);
    if (a === b) return 0;
    if (!Number.isFinite(a)) return 1;
    if (!Number.isFinite(b)) return -1;
    return lowestBreakEven ? a - b : b - a;
  });
  const highestProfit = Math.max(...results.map(([, , stats]) => stats.netProfit ?? -Infinity));
  return `<div class="industry-job-controls"><label class="field">Sort decryptors
    <select data-decryptor-sort="${comparison.blueprintId}">
      <option value="profit"${sort === 'profit' ? ' selected' : ''}>Highest total net profit</option>
      <option value="break-even"${lowestBreakEven ? ' selected' : ''}>Lowest break-even price</option>
      <option value="profit-per-hour-with-copying"${sortByHourlyProfit ? ' selected' : ''}>Highest profit per hour with invention and copying</option>
    </select>
  </label>${renderExcludeInventionButton(comparison.blueprintId, !fees.invention)}</div>` + renderModuleRelatedItems('Decryptor Profit Comparison', results, related, undefined,
    ([id, sourceId, { chance, licensedRuns, netProfit, breakEven, fullProfitPerHour }]) => {
      const highlight = Number.isFinite(netProfit) && netProfit === highestProfit
        ? ' <strong class="invention-lowest-cost">Highest net profit</strong>' : '';
      const prices = breakEven.map(([typeId, price]) =>
        `${breakEven.length === 1 ? '' : escapeHtml(related[typeId]?.[0] ?? typeId) + ' '}${money(price)}`).join(' · ');
      const hourlyProfit = fullProfitPerHour === null ? 'Unavailable' : `${money(fullProfitPerHour)}/h`;
      return `${escapeHtml(related[sourceId]?.[0] ?? sourceId)}${id === null ? ' · Baseline' : ''}
        <br>Success chance ${chance === null ? 'Unavailable' : percent.format(chance)} · Licensed runs ${licensedRuns ?? 'Unavailable'}
        <br>Estimated net profit ${money(netProfit)}${highlight}
        <br>Break-even per unit ${prices}
        ${sortByHourlyProfit ? '<br>Profit per hour with invention and copying ' + hourlyProfit : ''}`;
    }, ([id, sourceId]) => ({
      value: `${comparison.blueprintId}:${sourceId}:${id ?? 0}`,
      selected: fees.invention?.sourceId === sourceId && fees.invention.decryptorId === (id ?? 0)
    }));
}

function renderManufacturingRecipeEstimate(blueprintId, materials, products, runs, me, relatedTypes, fees, invention, sources, timing) {
  if (sources?.length) {
    const catalogue = getItemCatalogueById();
    const outputMaterials = catalogue?.get(blueprintId)?.[13]?.[2];
    const recipes = sources.flatMap(sourceId => {
      const sourceItem = catalogue?.get(sourceId);
      const source = sourceItem?.[14];
      const output = source?.[0].find(([id]) => id === blueprintId);
      // Ancient relics are consumed directly during invention.
      const copySeconds = sourceItem?.[2] === 34 ? 0 : sourceItem?.[15]?.[0] ?? null;
      return output ? [{ sourceId, output, seconds: source[1], copySeconds, ingredients: source[2], chanceSkills: source[4] }] : [];
    });
    fees = { ...fees, finishedInvention: { blueprintId, runs, timing, outputMaterials: outputMaterials ?? null, sources: recipes } };
  }
  if (!invention) {
    const excluded = readInventionManufacturingChoice(blueprintId)?.excluded;
    const restoreButton = excluded && !fees.finishedInvention?.sources.length
      ? `<div class="industry-job-controls">${renderExcludeInventionButton(blueprintId, true)}</div>` : '';
    return restoreButton + renderIndustryEstimate(blueprintId, materials, products, runs, me, relatedTypes, fees);
  }
  const { decryptorId } = invention.costInputs;
  const inventionFees = invention.costInputs.fees ?? fees;
  const system = (window.eveIndustrySystems ?? []).find(([id]) => id === inventionFees?.systemId);
  const name = decryptorId ? window.eveItemRelatedTypes?.[decryptorId]?.[0] ?? String(decryptorId) : 'No Decryptor';
  return `<div class="industry-job-controls" data-invention-linked>
    <p class="subhead">Invention: ${escapeHtml(name)}${system ? ` in ${escapeHtml(system[1])}` : ''}. Cost covers the whole blueprint copies needed for this job.</p>
    ${fees.finishedInvention?.sources.length ? '' : renderExcludeInventionButton(blueprintId, false)}
  </div>` + renderIndustryEstimate(blueprintId, materials, products, runs, me, relatedTypes,
    { ...fees, invention: { ...invention.costInputs, fees: inventionFees }, inventionRuns: runs });
}

function renderInventionDecryptors(sourceId, output, chanceSkills, ingredients, outputMaterials, fees = {}) {
  const [outputId] = output;
  const relatedTypes = window.eveItemRelatedTypes;
  const outputName = relatedTypes[outputId][0];
  const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
  const money = value => value === null ? 'Unavailable' : `${formatIskPrice(value)} ISK`;
  const { options, inputCost, sourceCost, systemIndex, jobFee, outputValue, chanceLabel } =
    inventionOutcome(sourceId, output, chanceSkills, ingredients, outputMaterials, fees);
  const stats = renderModuleStats([
    ['Invention materials per attempt', money(inputCost)],
    ['Source copy or relic per attempt', money(sourceCost)],
    ['Invention cost index', systemIndex === null ? (fees.systemId ? 'Unavailable' : 'Select a system') : percent.format(systemIndex)],
    ['Invention job fee per attempt', money(jobFee)]
  ]);
  const [baseline, ...decryptors] = options;
  const costForSort = option => Number.isFinite(option[7]) ? option[7] : Infinity;
  decryptors.sort((left, right) => {
    const leftCost = costForSort(left);
    const rightCost = costForSort(right);
    return leftCost === rightCost ? 0 : leftCost - rightCost;
  });
  const lowestCostPerRun = Math.min(costForSort(baseline), ...decryptors.map(costForSort));
  const selection = readInventionManufacturingChoice(outputId) ?? {
    sourceId: getItemCatalogueById()?.get(outputId)?.[17]?.[0] ?? Number(sourceId),
    decryptorId: 0
  };
  return stats + renderModuleRelatedItems(`Decryptor Comparison for ${outputName}`, [baseline, ...decryptors], relatedTypes, undefined,
    ([id, chance, licensedRuns, me, te, , , costPerRun]) => {
      const highlight = Number.isFinite(costPerRun) && costPerRun === lowestCostPerRun
        ? ' <strong class="invention-lowest-cost">Lowest cost per run</strong>' : '';
      return `${id === null ? 'Baseline · ' : ''}${chanceLabel} ${percent.format(chance)} · Licensed runs ${licensedRuns} · ME ${2 + me}% · TE ${4 + te}%
        <br>Expected cost per licensed run ${money(costPerRun)}${highlight}`;
    }, ([id]) => ({
      invention: true,
      value: id ?? 0,
      selected: !selection.excluded && selection.sourceId === Number(sourceId) && selection.decryptorId === (id ?? 0)
    })) +
    (inputCost === null ? '<p class="subhead">Enter a unit price for any invention material without an ESI average.</p>' : '') +
    (outputValue === null ? '<p class="subhead">The output blueprint’s adjusted manufacturing value is unavailable.</p>' : '') +
    '<p class="subhead">Expected cost includes materials, the source copy run or relic, the chosen decryptor, and job fees for failed attempts.</p>';
}

