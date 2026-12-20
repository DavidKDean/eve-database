// Fitting simulation and Dogma rules shared by the UI and regression checks.

function onlineFittingModules(usage) {
  return usage.rows.slice(0, 5).flat().filter(item =>
    item.module && Number.isSafeInteger(item.count) && item.count > 0 && !/ \/offline$/i.test(item.fittedText));
}

// Direct ship modifiers verified for the capacitor batch.
const fittingSubsystemCapacitorEffects = new Set([4158, 4159, 4264, 4265, 6930, 6931, 6932, 6933]);
const fittingCapacitorEffects = new Set([25, 51, 58, 445, 485, 2432, 3811, 3853, 6487, 13001, ...fittingSubsystemCapacitorEffects]);
const fittingCapacitorPreviewBoosters = [28680, 15463, 15464, 15465, 36912];
const fittingDisruptionResistanceBoosters = [98420, 98421, 98422, 98444, 98445, 98446, 60701];
const fittingRepairPreviewBoosters = [28670, 9950, 10155, 10156, 28676, 15479, 15480, 25349];
const fittingResistanceBoosterEffects = new Set([2296, 2297, 12822, 12823, 12824, 12825]);
let fittingResistanceBoosterIds;
function fittingResistancePreviewBoosters() {
  fittingResistanceBoosterIds ??= Object.entries(fittingDogma.boosterChoices)
    .filter(([, [, effects]]) => effects?.some(effect => fittingResistanceBoosterEffects.has(effect)))
    .map(([id]) => Number(id));
  return fittingResistanceBoosterIds;
}
const fittingSubsystemDefenseEffects = new Set([3976, 3979, 3980, 3982]);
const fittingDefenseEffects = new Set([21, 50, 57, 60, 63, 271, 392, 446, 486, 2712, 2718, 2837, 3047,
  3771, 3831, 4911, 5461, 6920, ...fittingSubsystemDefenseEffects]);
const fittingSubsystemTargetingEffects = new Set([3893, 3895, 3897, 3900, 4269, 4270, 4271, 4272, 4342, 4343]);
const fittingBastionEffect = 6658;
const fittingTargetingEffects = new Set([507, 699, 3807, 5180, 5181, 5182, 5183, fittingBastionEffect,
  ...fittingSubsystemTargetingEffects]);
const fittingSensorBoosterEffect = 2670;
const fittingPassiveTargetingEffects = new Set([699, 854, 2232, 2645, 2646, 3657, 3659, 5081]);
const fittingSensorStrengthAttributes = { radar: 208, ladar: 209, magnetometric: 210, gravimetric: 211 };
const fittingReactiveHardenerEffect = 4928;
const fittingHullEnergizerEffect = 6484;
const fittingHullResonance = {
  Shield: { em: 271, thermal: 274, kinetic: 273, explosive: 272 },
  Armor: { em: 267, thermal: 270, kinetic: 269, explosive: 268 },
  Structure: { em: 113, thermal: 110, kinetic: 109, explosive: 111 }
};
const fittingDogmaHullStats = {
  'shield capacity': [263, 1, 'HP'],
  'shield recharge time': [479, 1000, 's'],
  'armor hitpoints': [265, 1, 'HP'],
  'structure hitpoints': [9, 1, 'HP'],
  'maximum target range': [76, 1000, 'km'],
  'maximum targeting range': [76, 1000, 'km'],
  'scan resolution': [564, 1, 'mm'],
  'maximum velocity': [37, 1, 'm/s']
};
const fittingDroneBandwidthEffects = new Set([3797, 8123]);
const fittingDroneBayEffects = new Set([3799]);
const fittingRequiredSkills = type => [182, 183, 184, 1285, 1289, 1290].map(id => type?.attributes[id]);

function fittingDogmaType(name) {
  return fittingDogma.types[fittingDogmaTypeId(name?.toLowerCase())];
}

// These modules have a recorded cycle even when the effect is optional or omits one attribute ID.
const fittingCycleAttributeOverrides = new Map([
  [2152, {}], [3674, {}], // Jump portals
  [5264, { durationAttributeID: 73, dischargeAttributeID: 6 }], // Legacy mining links
  [8364, { dischargeAttributeID: 6 }] // Compressors
]);

function fittingDogmaCycle(name) {
  const type = fittingDogmaType(name);
  for (const [id, isDefault] of type?.effects ?? []) {
    const override = fittingCycleAttributeOverrides.get(id);
    if (!isDefault && !override) continue;
    const effect = fittingDogma.effects[id];
    const durationAttributeID = override?.durationAttributeID ?? effect.durationAttributeID;
    const dischargeAttributeID = override?.dischargeAttributeID ?? effect.dischargeAttributeID;
    const duration = type.attributes[durationAttributeID];
    const energy = type.attributes[dischargeAttributeID];
    if (duration > 0 && Number.isFinite(energy)) return { duration: duration / 1000, energy, durationAttributeID, dischargeAttributeID };
  }
  return null;
}

function applyFittingDogmaModifiers(base, modifiers) {
  let value = base;
  for (const { operation, amount, count } of modifiers.sort((a, b) => a.operation - b.operation)) {
    if (operation === 0 || operation === 7) value = amount;
    if (operation === 2) value += amount * count;
    if (operation === 3) value -= amount * count;
    if (operation === 4) value *= amount ** count;
    if (operation === 6) value *= (1 + amount / 100) ** count;
  }
  return value;
}

function fittingStackingFactor(index) {
  return Math.exp(-((index / 2.67) ** 2));
}

function fittingPenalizedBonuses(bonuses) {
  return bonuses.sort((a, b) => Math.abs(b) - Math.abs(a))
    .map((amount, index) => amount * fittingStackingFactor(index));
}

function fittingStackedPercentModifiers(bonuses) {
  return fittingPenalizedBonuses(bonuses).map(amount => ({ operation: 6, amount, count: 1 }));
}

function fittedDogmaShipAttributes(hullId, modules, skillRank, attributeIds, skillIds, effectIds, implantIds = []) {
  const hull = fittingDogma.types[hullId];
  if (!hull) return new Map();
  const hullBufferRules = hull.effects.flatMap(([id]) => {
    if (id !== 8377 && id !== 12278 && id !== 12279) return [];
    const level = id === 8377 ? 1 : (skillRank?.(12096) ?? 0);
    return (fittingDogma.effects[id].modifierInfo ?? []).map(rule => ({ ...rule,
      amount: hull.attributes[rule.modifyingAttributeID] * level, count: 1
    }));
  });
  const sources = modules.map(module => ({
    type: fittingDogmaType(module.name),
    count: module.count,
    rank: 1
  }));
  for (const id of new Set(implantIds)) {
    const type = fittingDogma.types[id];
    if (type?.group === 1228 || type?.group === 741 || fittingCapacitorPreviewBoosters.includes(id)) {
      sources.push({ type, count: 1, rank: 1 });
    }
  }
  for (const id of skillIds) {
    const rank = skillRank(id);
    if (rank > 0) sources.push({ type: fittingDogma.types[id], count: 1, rank });
  }
  const result = new Map();
  for (const attribute of attributeIds) {
    const base = hull.attributes[attribute] ?? (attribute === 2045 ? 1 : undefined);
    if (!Number.isFinite(base)) continue;
    const modifiers = [];
    const batteryResistance = [];
    for (const { type, count, rank } of sources) {
      for (const [effectId] of type?.effects ?? []) {
        if (!effectIds.has(effectId)) continue;
        const subsystemBonus = fittingSubsystemTargetingEffects.has(effectId) || fittingSubsystemCapacitorEffects.has(effectId) ||
          fittingSubsystemDefenseEffects.has(effectId);
        if (type.category === 32 && type.attributes[1380] !== hullId) continue;
        for (const modifier of fittingDogma.effects[effectId].modifierInfo ?? []) {
          const { domain, func, modifiedAttributeID, modifyingAttributeID, operation } = modifier;
          if (domain !== 'shipID' || func !== 'ItemModifier' || modifiedAttributeID !== attribute) continue;
          let amount = type.attributes[modifyingAttributeID];
          if (hullBufferRules.length) amount = applyFittingDogmaModifiers(amount, hullBufferRules.filter(rule =>
            rule.groupID === type.group && rule.modifiedAttributeID === modifyingAttributeID));
          if (effectId === 2712 && fittingDogma.effects[6698].modifierInfo.some(rule => rule.groupID === type.group)) {
            amount *= 1 - skillRank(26254) / 10;
          }
          if (effectId === 2718) {
            const reduction = fittingDogma.effects[6700].modifierInfo.find(rule => rule.groupID === type.group);
            if (reduction) amount *= 1 - skillRank(26256) / 10;
          }
          const effectRank = subsystemBonus ? skillRank(type.attributes[182]) : rank;
          if (!Number.isFinite(amount)) continue;
          if (effectId === 6487) batteryResistance.push(...Array(count).fill(amount));
          else modifiers.push({ operation, amount: amount * effectRank, count });
        }
      }
    }
    batteryResistance.sort((a, b) => a - b).forEach((amount, index) =>
      modifiers.push({ operation: 6, amount: amount * fittingStackingFactor(index), count: 1 }));
    result.set(attribute, applyFittingDogmaModifiers(base, modifiers));
  }
  return result;
}

function fittedDogmaCapacitor(hullId, modules, skillRank, implantIds) {
  const result = fittedDogmaShipAttributes(hullId, modules, skillRank, [482, 55, 2045], [3417, 3418], fittingCapacitorEffects, implantIds);
  const capacity = result.get(482);
  const recharge = result.get(55) / 1000;
  return capacity > 0 && recharge > 0 ? { capacity, recharge, warfareResistance: 1 - result.get(2045) } : null;
}

const fittingTacticalModes = new Map([
  [34317, [34319, 34323, 34321]], [34562, [34564, 34566, 34570]],
  [34828, [35676, 35677, 35678]], [35683, [35686, 35687, 35688]],
  [89808, [90060, 90062, 90064]]
]);

function fittingTacticalMultiplier(mode, attribute, requiredSkills, charge = false) {
  const rules = (mode?.effects ?? []).flatMap(([id]) => fittingDogma.effects[id].modifierInfo ?? []);
  const rule = rules.find(rule => rule.modifiedAttributeID === attribute && rule.operation === 5 &&
    (charge ? rule.domain === 'charID' && rule.func === 'OwnerRequiredSkillModifier' && requiredSkills.includes(rule.skillTypeID)
      : rule.domain === 'shipID' && (requiredSkills
        ? rule.func === 'LocationRequiredSkillModifier' && requiredSkills.includes(rule.skillTypeID)
        : rule.func === 'ItemModifier')));
  return 1 / (mode?.attributes[rule?.modifyingAttributeID] || 1);
}

function fittingDisruptionSusceptibility(attribute, targetModules, targetHullId, targetRank, targetBoosterId, tacticalMode) {
  const booster = fittingDisruptionResistanceBoosters.includes(targetBoosterId) && fittingDogma.types[targetBoosterId];
  const resistanceSources = targetModules.map(module => ({
    ...module, type: fittingDogmaType(module.name)
  }));
  if (booster) resistanceSources.push({ type: booster, count: 1 });
  return applyFittingDogmaModifiers(fittingDogma.types[targetHullId]?.attributes[attribute] ?? 1,
    resistanceSources.flatMap(({ type, count, activeCount }) => (type?.effects ?? []).flatMap(([id]) => {
      const subsystem = id === 13054 || id === 13055;
      const ranks = subsystem && type.attributes[1380] === targetHullId
        ? targetRank(trainingSkillsById.get(type.attributes[182])?.name.toLowerCase()) : 0;
      const copies = subsystem ? count : [8267, 12821].includes(id) ? count
        : [4575, 6581, 6582, fittingBastionEffect, 8119].includes(id) ? activeCount : 0;
      if (!copies || (subsystem && !ranks)) return [];
      return (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.domain === 'shipID' &&
        rule.func === 'ItemModifier' && rule.modifiedAttributeID === attribute &&
        (rule.operation !== 7 || Number.isFinite(type.attributes[rule.modifyingAttributeID])))
        .map(rule => ({ ...rule, amount: (type.attributes[rule.modifyingAttributeID] ??
          fittingDogma.attributes[rule.modifyingAttributeID]?.defaultValue ?? 0) * (subsystem ? ranks : 1), count: copies }));
    }))) * fittingTacticalMultiplier(tacticalMode, attribute);
}

function fittingProjectedRangeFactor(distance, optimal, falloff) {
  const excess = Math.max(0, (distance ?? 0) - optimal);
  if (excess === 0) return 1;
  return falloff > 0 && excess <= 3 * falloff ? .5 ** ((excess / falloff) ** 2) : 0;
}

function fittingProjectedDampening(modules, hullId, rank, distance, targetModules, targetHullId, targetRank = () => 0, targetBoosterId, tacticalMode) {
  const hull = fittingDogma.types[hullId];
  const level = rank(hull?.name === 'Raiju' ? 'caldari frigate'
    : hull?.attributes[182] === 3332 ? 'gallente cruiser' : 'gallente frigate');
  const hullModifiers = (hull?.effects ?? []).flatMap(([id]) =>
    (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.groupID === 208 &&
      [309, 566, 54, 2044].includes(rule.modifiedAttributeID)).map(rule =>
      ({ ...rule, amount: hull.attributes[rule.modifyingAttributeID] * (hull.name === 'Velator' ? 1 : level), count: 1 })));
  const rigBonuses = modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    return type?.effects.some(([id]) => id === 2663) && type.effects.some(([id]) => id === 3586) &&
      Number.isFinite(type.attributes[828]) ? Array(count).fill(type.attributes[828]) : [];
  }).sort((a, b) => b - a);
  const susceptibility = fittingDisruptionSusceptibility(2112, targetModules, targetHullId, targetRank, targetBoosterId, tacticalMode);
  return modules.flatMap(module => {
    const type = fittingDogmaType(module.name);
    if (!module.activeCount || !type?.effects.some(([id]) => id === 6422)) return [];
    const script = fittingLoadedScript(type, module.charge);
    const adjusted = (attribute, skillId, skillAttribute, skill, heated) => {
      const modifiers = hullModifiers.filter(rule => rule.modifiedAttributeID === attribute);
      modifiers.push({ operation: 6, amount: fittingDogma.types[skillId].attributes[skillAttribute] * rank(skill), count: 1 });
      modifiers.push(...fittingChargeModifiers(script, attribute));
      if (attribute === 309 || attribute === 566) {
        rigBonuses.forEach((bonus, index) => modifiers.push({ operation: 6, count: 1,
          amount: bonus * (fittingDogma.attributes[attribute].stackable ? 1 : fittingStackingFactor(index)) }));
      }
      if (heated) modifiers.push({ operation: 6, amount: type.attributes[1936] ?? 0, count: 1 });
      return applyFittingDogmaModifiers(type.attributes[attribute] ?? 0, modifiers);
    };
    const optimal = adjusted(54, 19759, 294, 'long distance jamming');
    const falloff = adjusted(2044, 19760, 349, 'frequency modulation');
    const application = fittingProjectedRangeFactor(distance, optimal, falloff);
    return fittingSplitHeat(module, module.activeCount).map(({ count, heated }) => ({
      count,
      76: adjusted(309, 19766, 828, 'signal suppression', heated) * application * susceptibility,
      564: adjusted(566, 19766, 828, 'signal suppression', heated) * application * susceptibility
    }));
  });
}

const fittingEcmEffect = 6470;
const fittingEcmStrengthAttributes = { 208: 241, 209: 239, 210: 240, 211: 238 };
const fittingEcmSkills = [19761, 19759, 19760]; // Signal Dispersion, Long Distance Jamming, Frequency Modulation
const fittingEcmAdvancedHullSkills = new Map([
  [1911, 'recon ships'], [1912, 'recon ships'], [1913, 'recon ships'], [1914, 'recon ships'],
  [3369, 'electronic attack ships'], [4648, 'black ops']
]);
const fittingEcmModuleEffects = new Set([1318, 1452, 4358, 4809, 4810, 4811, 4812]);

function fittingActiveEcmModules(modules) {
  return modules.filter(({ name, activeCount }) =>
    activeCount > 0 && fittingDogmaType(name)?.effects.some(([id]) => id === fittingEcmEffect));
}

function fittingProjectedEcm(modules, hullId, rank, distance, target) {
  const jammers = fittingActiveEcmModules(modules);
  if (!jammers.length) return null;
  const sensor = Object.keys(fittingEcmStrengthAttributes).map(Number)
    .sort((a, b) => (target.attributes.get(b) ?? 0) - (target.attributes.get(a) ?? 0))[0];
  const sensorStrength = target.attributes.get(sensor);
  if (!(sensorStrength > 0)) return null;
  const strengthAttribute = fittingEcmStrengthAttributes[sensor];
  const susceptibility = fittingDisruptionSusceptibility(2253, target.modules, target.hullId, target.rank,
    target.boosterId, target.mode);
  const hull = fittingDogma.types[hullId];
  const hullSkill = fittingDogma.types[hull?.attributes[182]]?.name.toLowerCase();
  const skillSources = fittingEcmSkills.map(id => {
    const type = fittingDogma.types[id];
    return { type, level: rank(type.name.toLowerCase()) };
  });
  const bonuses = (type, level, effects = type?.effects ?? []) => effects.flatMap(([id]) =>
    (fittingDogma.effects[id].modifierInfo ?? []).filter(rule =>
      rule.domain === 'shipID' && [strengthAttribute, 54, 2044, 1225].includes(rule.modifiedAttributeID) &&
      (rule.groupID === 201 || rule.skillTypeID === 3427))
      .map(rule => ({ ...rule, count: 1, amount: type.attributes[rule.modifyingAttributeID] * level }))
      .filter(rule => Number.isFinite(rule.amount) && rule.amount !== 0));
  const hullBonuses = (hull?.effects ?? []).flatMap(([id]) => bonuses(hull,
    id === 5028 ? 1 : rank(fittingEcmAdvancedHullSkills.get(id) ?? hullSkill), [[id]]));
  const independent = [
    ...hullBonuses,
    ...[...skillSources, ...fittingSubsystemSources(modules, hullId, rank)].flatMap(({ type, level }) => bonuses(type, level))
  ];
  const fittingBonuses = modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    const effects = type?.effects.filter(([id]) => fittingEcmModuleEffects.has(id));
    if (!effects?.length) return [];
    const attributes = fittingSynchronizerAttributes(type, modules);
    return bonuses({ ...type, attributes }, 1, effects).flatMap(rule => Array(count).fill(rule));
  });
  const adjusted = (type, attribute) => {
    const stackingBonuses = fittingBonuses.filter(rule => rule.modifiedAttributeID === attribute).sort((a, b) => b.amount - a.amount);
    return applyFittingDogmaModifiers(type.attributes[attribute] ?? 0, [
      ...independent.filter(rule => rule.modifiedAttributeID === attribute),
      ...stackingBonuses.map((rule, index) => ({ ...rule, amount: rule.amount * fittingStackingFactor(index) }))
    ]);
  };
  let retainLockChance = 1;
  for (const jammer of jammers) {
    const type = fittingDogmaType(jammer.name);
    const rangeFactor = fittingProjectedRangeFactor(distance, adjusted(type, 54), adjusted(type, 2044));
    const strength = adjusted(type, strengthAttribute) * rangeFactor * susceptibility;
    const heatMultiplier = 1 + adjusted(type, 1225) / 100;
    for (const { count, heated } of fittingSplitHeat(jammer, jammer.activeCount)) {
      retainLockChance *= (1 - Math.min(1, strength * (heated ? heatMultiplier : 1) / sensorStrength)) ** count;
    }
  }
  return 1 - retainLockChance;
}

function fittedDogmaHullAttributes(hullId, modules, skillRank, implantIds, projectedDampening = [], tacticalMode) {
  const targetingAttributes = [76, 564, ...Object.values(fittingSensorStrengthAttributes)];
  const subsystems = modules.filter(({ name }) =>
    fittingDogmaType(name)?.category === 32);
  const nullifierSubsystem = subsystems.map(({ name }) => fittingDogmaType(name))
    .find(type => type.attributes[1380] === hullId && type.effects.some(([id]) => id === 8120));
  const activeBastion = modules.filter(({ name, activeCount }) =>
    activeCount > 0 && fittingDogmaType(name)?.effects.some(([id]) => id === fittingBastionEffect))
    .map(({ name, activeCount }) => ({ name, count: activeCount }));
  const targeting = fittedDogmaShipAttributes(hullId, [...subsystems, ...activeBastion], skillRank, targetingAttributes,
    [3428, 3431, 32999, 33000, 33001, 33002], fittingTargetingEffects, implantIds);
  const targetingModules = modules.flatMap(module => {
    const type = fittingDogmaType(module.name);
    const passiveEffects = type?.effects.filter(([id]) => fittingPassiveTargetingEffects.has(id));
    const sources = passiveEffects?.length ? [{ type, count: module.count, effects: passiveEffects }] : [];
    if (!module.activeCount || !type?.effects.some(([id]) => id === fittingSensorBoosterEffect)) return sources;
    const script = fittingLoadedScript(type, module.charge);
    return sources.concat(fittingSplitHeat(module, module.activeCount).map(({ count, heated }) =>
      ({ type, script, count, heated, effects: [[fittingSensorBoosterEffect]] })));
  });
  for (const { modifiedAttributeID, modifyingAttributeID, operation } of fittingDogma.effects[fittingSensorBoosterEffect].modifierInfo) {
    if (!targeting.has(modifiedAttributeID) || (!targetingModules.length && !projectedDampening.length)) continue;
    const bonuses = targetingModules.flatMap(({ type, script, count, heated, effects }) => {
      const rule = effects.flatMap(([id]) => fittingDogma.effects[id].modifierInfo ?? [])
        .find(rule => rule.domain === 'shipID' && rule.func === 'ItemModifier' &&
          rule.modifiedAttributeID === modifiedAttributeID && [4, 6].includes(rule.operation));
      if (!rule) return [];
      const modifiers = fittingChargeModifiers(script, modifyingAttributeID);
      if (heated) modifiers.push({ operation: 6, amount: type.attributes[1936] ?? 0, count: 1 });
      if (nullifierSubsystem && type.group === 4117) {
        const reduction = fittingDogma.effects[8120].modifierInfo.find(modifier =>
          modifier.groupID === type.group && modifier.modifiedAttributeID === rule.modifyingAttributeID);
        const amount = nullifierSubsystem.attributes[reduction?.modifyingAttributeID];
        if (Number.isFinite(amount)) modifiers.push({ operation: reduction.operation, amount, count: 1 });
      }
      const amount = applyFittingDogmaModifiers(type.attributes[rule.modifyingAttributeID] ?? 0, modifiers);
      return Array(count).fill(rule.operation === 4 ? (amount - 1) * 100 : amount);
    });
    bonuses.push(...projectedDampening.flatMap(damp => Array(damp.count).fill(damp[modifiedAttributeID] ?? 0)));
    const modifierGroups = [bonuses.filter(amount => amount > 0).sort((a, b) => b - a),
      bonuses.filter(amount => amount < 0).sort((a, b) => a - b)];
    targeting.set(modifiedAttributeID, applyFittingDogmaModifiers(targeting.get(modifiedAttributeID),
      modifierGroups.flatMap(group => group.map((amount, index) =>
        ({ operation, amount: amount * fittingStackingFactor(index), count: 1 })))));
  }
  for (const [id, value] of targeting) targeting.set(id, value * fittingTacticalMultiplier(tacticalMode, id));
  const triage = fittingActiveTriage(modules);
  if (triage && targeting.has(564)) targeting.set(564, targeting.get(564) * triage.attributes[565]);
  const defense = fittedDogmaShipAttributes(hullId, modules, skillRank, [9, 263, 265, 479],
    [3392, 3394, 3416, 3419], fittingDefenseEffects);
  if (defense.has(479)) defense.set(479, defense.get(479) * fittingTacticalMultiplier(tacticalMode, 479));
  const velocity = fittedDogmaShipAttributes(hullId, [], skillRank, [37], [3449], fittingNavigationEffects);
  return new Map([...defense, ...targeting, ...velocity]);
}

function fittingBaseHullResources(hullId) {
  const hull = fittingDogma.types[hullId];
  if (hull) return [hull.attributes[48] ?? 0, hull.attributes[11] ?? 0];
}

function calculateFittingResources(usage, pilotRanks, implantIds = []) {
  const baseLimits = fittingBaseHullResources(usage.hull.id);
  const resourceEffects = fittingDogma.resourceEffects;
  const online = onlineFittingModules(usage).map(item => ({ key: item.module.name.toLowerCase(), count: item.count }));
  const subsystems = fittingSubsystemSources(online.map(({ key: name }) => ({ name })), usage.hull.id, () => 1);
  const rank = id => pilotRanks?.get(trainingSkillsById.get(id)?.name.toLowerCase()) ?? 0;
  const sources = [];
  if (pilotRanks) {
    sources.push({ key: usage.hull.id, count: 1, multiplier: 1 });
    for (const id of [3426, 3413, 3318, 11207, 3424, 3425, 3432]) {
      const level = rank(id);
      if (level) sources.push({ key: id, count: 1, multiplier: level });
    }
    const implants = [...new Set(implantIds)].map(id => fittingImplantEffects[id]).filter(Boolean);
    const setMultiplier = implants.reduce((product, [factor]) => product * factor, 1);
    for (const [factor, effects] of implants) {
      sources.push({ count: 1, multiplier: factor === 1 ? 1 : setMultiplier, effects });
    }
  }
  sources.push(...online.map(item => ({ ...item, multiplier: 1 })));
  const apply = (value, attribute, target) => {
    const [group, requirements = []] = resourceEffects[target] ?? [];
    const modifiers = [];
    if (attribute === 30 || attribute === 50) {
      const module = fittingDogmaType(target);
      if (module?.effects.some(([id]) => id === fittingMediumRemoteRepairFittingEffect)) {
        const subsystemModifiers = fittingSubsystemModuleModifiers(subsystems, module, fittingMediumRemoteRepairSubsystemEffects);
        const multiplier = applyFittingDogmaModifiers(module.attributes[2691] ?? 1, subsystemModifiers);
        const rule = fittingDogma.effects[fittingMediumRemoteRepairFittingEffect].modifierInfo
          .find(rule => rule.modifiedAttributeID === attribute);
        modifiers.push({ operation: rule.operation, amount: multiplier, count: 1 });
      }
      if (attribute === 50 && module?.effects.some(([id]) => id === fittingCovertCpuEffect)) {
        const [rule] = fittingDogma.effects[fittingCovertCpuEffect].modifierInfo;
        const penalty = applyFittingDogmaModifiers(module.attributes[rule.modifyingAttributeID] ?? 0,
          fittingSubsystemModuleModifiers(subsystems, module, fittingCovertSubsystemPenaltyEffects));
        modifiers.push({ operation: rule.operation, amount: penalty, count: 1 });
      }
    }
    const localEffects = new Set();
    for (const source of sources) {
      const [, required = [], defaultEffects = []] = resourceEffects[source.key] ?? [];
      const effects = source.effects ?? defaultEffects;
      const seen = new Set();
      for (const [attr, operation, amount, targetGroup, skill, self, drawback] of effects) {
        if (attr !== attribute || (self && target !== source.key) ||
            (targetGroup && targetGroup !== group) || (skill && !requirements.includes(skill))) continue;
        const key = `${operation}/${amount}/${drawback}`;
        if (self && localEffects.has(key)) continue;
        if (self) localEffects.add(key);
        if (seen.has(key)) continue;
        seen.add(key);
        const droneRiggingRank = drawback && fittingDogma.effects[6699].modifierInfo.some(rule => rule.groupID === resourceEffects[source.key]?.[0])
          ? rank(26255) : 0;
        const riggingRank = drawback ? Math.max(droneRiggingRank, ...required.map(id => {
          const name = trainingSkillsById.get(id)?.name;
          return name?.endsWith('Rigging') ? rank(id) : 0;
        })) : 0;
        const flexHardenerReduction = operation === 0 && targetGroup === 1700 &&
          fittingDogma.types[source.key]?.effects.some(([id]) => id === 12071);
        modifiers.push({ operation: flexHardenerReduction ? 4 : operation, amount: amount * source.multiplier * (1 - .1 * riggingRank),
          count: self ? 1 : source.count });
      }
    }
    return Math.max(0, applyFittingDogmaModifiers(value, modifiers));
  };
  const limits = baseLimits?.map((value, index) => apply(value, index === 0 ? 48 : 11, usage.hull.id));
  // Identical online modules have the same per-unit cost within a fit.
  const costs = new Map();
  const totals = [0, 0];
  for (const { key, count } of online) {
    let unitCost = costs.get(key);
    if (!unitCost) {
      const attributes = fittingDogmaType(key)?.attributes;
      unitCost = [apply(attributes?.[50] ?? 0, 50, key), apply(attributes?.[30] ?? 0, 30, key)];
      costs.set(key, unitCost);
    }
    totals[0] += unitCost[0] * count;
    totals[1] += unitCost[1] * count;
  }
  return { limits, totals };
}

function fittingStatNumber(value) {
  return Number.parseFloat(String(value ?? '').replaceAll(',', ''));
}

function fittingStatSeconds(value) {
  return [...String(value ?? '').matchAll(/([\d,.]+)\s*(h|m|s)\b/g)].reduce((sum, [, amount, unit]) =>
    sum + fittingStatNumber(amount) * ({ h: 3600, m: 60, s: 1 })[unit], 0);
}

function fittingLoadedCharge(type, charge) {
  const item = fittingDogmaType(charge);
  if (!item || ![604, 605, 606, 609, 610].some(id => type?.attributes[id] === item.group)) return null;
  const size = type.attributes[128];
  return size > 0 && item.attributes[128] > 0 && size !== item.attributes[128] ? null : item;
}

function fittingLoadedScript(type, name) {
  const charge = fittingLoadedCharge(type, name);
  return charge && charge.attributes[137] === type.group ? charge : null;
}

function fittingChargeModifiers(charge, attribute) {
  return (charge?.effects ?? []).flatMap(([id]) =>
    (fittingDogma.effects[id].modifierInfo ?? [])
      .filter(rule => rule.domain === 'otherID' && rule.func === 'ItemModifier' && rule.modifiedAttributeID === attribute)
      .map(rule => ({ operation: rule.operation, amount: charge.attributes[rule.modifyingAttributeID], count: 1 }))
      .filter(rule => Number.isFinite(rule.amount)));
}

function fittingChargeMagazine(type, { charge, chargeVolume, attributes }) {
  const item = fittingLoadedCharge(type, charge);
  if (!item) return null;
  const chargeRate = type.attributes[56] ?? 1;
  const cycles = Math.floor(fittingStatNumber(attributes.get('Capacity')) / chargeVolume / chargeRate);
  const reload = type.attributes[1795] / 1000;
  return Number.isSafeInteger(cycles) && cycles > 0 && reload >= 0 ? { item, chargeRate, cycles, reload } : null;
}

const fittingRepairHullSkills = new Map([
  [5090, 'minmatar frigate'], [999, 'assault frigates'], [5351, 'minmatar battlecruiser'],
  [4950, 'minmatar battleship'], [4974, 'marauders'],
  [4934, 'gallente frigate'], [5342, 'gallente battlecruiser'],
  [5367, 'gallente battleship'], [11702, 'marauders'],
  [5124, 'amarr cruiser'], [5125, 'gallente cruiser'], [5126, 'caldari cruiser'], [5127, 'minmatar cruiser'],
  [5110, 'amarr frigate'], [5104, 'caldari frigate'], [5108, 'gallente frigate'], [5106, 'minmatar frigate'],
  [6377, 'logistics frigates'], [6378, 'logistics frigates'],
  [5123, 'amarr cruiser'], [1969, 'gallente cruiser'], [1964, 'caldari cruiser'], [5122, 'minmatar cruiser'],
  [5109, 'amarr frigate'], [5107, 'gallente frigate'], [5103, 'caldari frigate'], [5105, 'minmatar frigate'],
  [5725, null], [5738, null], [6526, 'amarr carrier'], [6545, 'caldari carrier'],
  [6548, 'gallente carrier'], [6549, 'gallente carrier'], [6551, 'minmatar carrier'], [6552, 'minmatar carrier']
]);

function fittingHullRepairAmount(amount, attributeId, hull, requiredSkills, rank) {
  const modifiers = [];
  for (const [effectId] of hull?.effects ?? []) {
    const skill = fittingRepairHullSkills.get(effectId);
    if (skill === undefined) continue;
    for (const rule of fittingDogma.effects[effectId].modifierInfo ?? []) {
      if (rule.domain !== 'shipID' || rule.func !== 'LocationRequiredSkillModifier' ||
        rule.modifiedAttributeID !== attributeId || !requiredSkills.includes(rule.skillTypeID)) continue;
      const bonus = hull.attributes[rule.modifyingAttributeID];
      if (Number.isFinite(bonus)) modifiers.push({ operation: rule.operation, amount: bonus * (skill ? rank(skill) : 1), count: 1 });
    }
  }
  return applyFittingDogmaModifiers(amount, modifiers);
}

function fittingActiveTriage(modules) {
  return modules.flatMap(({ name, activeCount }) => {
    if (!(activeCount > 0)) return [];
    const type = fittingDogmaType(name);
    return type?.effects.some(([id]) => id === 6581) ? [type] : [];
  })[0];
}

function fittingTriageFuel(triage, rank, fuelUnits) {
  const perRank = fittingDogma.types[27906].attributes[885];
  const perCycle = Math.max(0, triage.attributes[714] - perRank * rank('tactical logistics reconfiguration'));
  const secondsPerCycle = triage.attributes[73] / 1000;
  return { perCycle, secondsPerCycle, cycles: perCycle > 0 ? Math.floor(fuelUnits / perCycle) : 0 };
}

function fittingTriageRepairModifiers(triage, requirements, attribute) {
  if (!triage) return [];
  return fittingDogma.effects[6581].modifierInfo.filter(rule => rule.domain === 'shipID' &&
    rule.func === 'LocationRequiredSkillModifier' && rule.modifiedAttributeID === attribute && requirements.includes(rule.skillTypeID))
    .map(rule => ({ operation: rule.operation, amount: triage.attributes[rule.modifyingAttributeID], count: 1 }));
}
const fittingRepairRates = new Map([
  [26, ['hullRepair', 83]],
  [6185, ['remoteHullRepair', 83]],
  [6186, ['remoteShieldRepair', 68]],
  [6188, ['remoteArmorRepair', 84]],
  [6651, ['remoteArmorRepair', 84]],
  [6652, ['remoteShieldRepair', 68]]
]);
const fittingProjectedRepairEffects = [...fittingRepairRates.keys()].filter(id => id !== 26);
const fittingHeatableRepairEffects = new Set([4, 27, 4936, 5275, ...fittingRepairRates.keys()]);

function fittingRepairRangeFactor(type, hull, distance, rank, triage, subsystems) {
  if (distance === null) return 1;
  const subsystemRange = fittingSubsystemModuleModifiers(
    subsystems.map(({ type }) => ({ type, level: 1 })), type, fittingRepairSubsystemRangeEffects);
  const ranges = [54, 2044].map(attribute => {
    const modifiers = (hull?.effects ?? []).flatMap(([id]) => {
      if (![2134, 2135, 6368, 6373].includes(id)) return [];
      return (fittingDogma.effects[id].modifierInfo ?? [])
        .filter(rule => rule.domain === 'shipID' && rule.func === 'LocationGroupModifier' &&
          rule.groupID === type.group && rule.modifiedAttributeID === attribute)
        .map(rule => ({ operation: rule.operation, amount: hull.attributes[rule.modifyingAttributeID], count: 1 }))
        .filter(rule => Number.isFinite(rule.amount));
    });
    const requirements = fittingRequiredSkills(type);
    const ranged = applyFittingDogmaModifiers(type.attributes[attribute] ?? 0,
      [...modifiers, ...subsystemRange.filter(rule => rule.modifiedAttributeID === attribute),
        ...fittingTriageRepairModifiers(triage, requirements, attribute)]);
    return fittingHullRepairAmount(ranged, attribute, hull, requirements, rank);
  });
  const [optimal, falloff] = ranges;
  return fittingProjectedRangeFactor(distance, optimal, falloff);
}

function fittingIncomingRepair(sourceHullId, sourceModules, rank, distance = null, targetHullId, targetModules = []) {
  if (fittingDogma.types[targetHullId]?.attributes[854]) return [];
  const { remoteShieldRepair, remoteArmorRepair, remoteHullRepair } =
    fittingOperationalStats(new Map(), sourceModules, rank, sourceHullId, distance);
  const multiplier = 1 + (fittingActiveTriage(targetModules)?.attributes[2342] ?? 0) / 100;
  return [['shield', remoteShieldRepair], ['armor', remoteArmorRepair], ['hull', remoteHullRepair]]
    .map(([layer, rate]) => [layer, rate * multiplier])
    .filter(([, rate]) => rate > 0);
}

const fittingProjectedCapacitorHullEffects = new Map([
  [1182, 'amarr cruiser'], [1184, 'caldari cruiser'], [2133, null], [5121, null],
  [2305, 'recon ships'], [6020, 'recon ships'], [6230, 'recon ships'], [6232, 'recon ships'], [6233, 'recon ships'],
  [6241, 'amarr destroyer'], [6242, 'amarr destroyer'], [6253, 'amarr battleship'], [6256, 'amarr battleship'],
  [3297, 'amarr battleship'], [3298, 'amarr cruiser'], [3299, 'amarr frigate'], [4775, 'amarr frigate'],
  [6267, 'electronic attack ships'], [6272, 'electronic attack ships'], [6281, 'amarr frigate'], [6285, 'amarr frigate'],
  [6294, 'amarr cruiser'], [6299, 'amarr cruiser'], [12739, 'amarr cruiser'], [6727, 'covert ops'],
  [5208, null], [6853, 'amarr titan'], [6855, 'amarr dreadnought'],
  [8152, 'black ops'], [11408, 'amarr destroyer'],
  [12950, 'amarr battlecruiser'], [12951, 'amarr battlecruiser'], [12952, 'amarr battlecruiser'],
  [7167, null], [12072, null]
]);
const fittingProjectedCapacitorEffects = new Set([6184, 6187]);
const fittingNosferatuEffect = 6197;
const fittingNosferatuHullEffects = new Map([
  [1215, 'amarr frigate'], [1219, 'amarr battleship'], [1220, 'amarr cruiser'], [1910, 'recon ships'],
  [5185, 'amarr frigate'], [5207, null], [6021, 'recon ships'], [6234, 'recon ships'],
  [6237, 'recon ships'], [6238, 'recon ships'], [6245, 'amarr destroyer'], [6246, 'amarr destroyer'],
  [6257, 'amarr battleship'], [6260, 'amarr battleship'], [6273, 'electronic attack ships'], [6278, 'electronic attack ships'],
  [6287, 'amarr frigate'], [6291, 'amarr frigate'], [6300, 'amarr cruiser'], [6301, 'amarr cruiser'],
  [6305, 'amarr cruiser'], [6857, 'amarr carrier'], [6858, 'amarr carrier'], [11374, 'amarr dreadnought'],
  [12740, 'amarr cruiser']
]);
const fittingEnergySubsystemEffects = new Set([4216, 4217, 6935]);
const fittingEnergyWarfareRigEffects = new Set([12996, 12997, 12998, 12999]);
const fittingSynchronizerSetEffects = new Map([[13000, 12989], [13012, 12991]]);

function fittingSynchronizerAttributes(type, modules) {
  const set = type?.effects.find(([id]) => fittingSynchronizerSetEffects.has(id));
  if (!set) return type?.attributes;
  const [effect] = set;
  const contributionEffect = fittingSynchronizerSetEffects.get(effect);
  const [contributionRule] = fittingDogma.effects[contributionEffect].modifierInfo;
  const amount = modules.reduce((total, { name, count }) => {
    const source = fittingDogmaType(name);
    return total + (source?.effects.some(([id]) => id === contributionEffect)
      ? (source.attributes[contributionRule.modifyingAttributeID] ?? 0) * count : 0);
  }, type.attributes[contributionRule.modifiedAttributeID] ?? 0);
  if (!amount) return type.attributes;
  const attributes = { ...type.attributes };
  for (const rule of fittingDogma.effects[effect].modifierInfo) {
    const attribute = rule.modifiedAttributeID;
    attributes[attribute] = applyFittingDogmaModifiers(attributes[attribute] ?? 0, [{ ...rule, amount, count: 1 }]);
  }
  return attributes;
}

function fittingEnergyWarfareRigModifiers(modules) {
  return modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    const effects = type?.effects.filter(([id]) => fittingEnergyWarfareRigEffects.has(id));
    if (!effects?.length) return [];
    const attributes = fittingSynchronizerAttributes(type, modules);
    return effects
      .flatMap(([id]) => fittingDogma.effects[id].modifierInfo.map(rule => ({
        ...rule, count, amount: attributes[rule.modifyingAttributeID]
      }))).filter(rule => Number.isFinite(rule.amount));
  });
}

function fittingProjectedCapacitorEffect(module) {
  return module.activeCount > 0
    ? fittingDogmaType(module.name)?.effects.find(([id]) => fittingProjectedCapacitorEffects.has(id))?.[0] : undefined;
}

function fittingTalismanDurationModifiers(requirements, implantIds) {
  const [cycleRule] = fittingDogma.effects[1256].modifierInfo;
  if (!requirements.includes(cycleRule.skillTypeID)) return [];
  const [{ modifyingAttributeID: setAttribute }] = fittingDogma.effects[1255].modifierInfo;
  const talismans = [...new Set(implantIds)].map(id => fittingDogma.types[id])
    .filter(type => type?.effects.some(([id]) => id === 1255));
  const setMultiplier = talismans.reduce((product, type) => product * type.attributes[setAttribute], 1);
  return talismans.filter(type => type.effects.some(([id]) => id === 1256))
    .map(type => ({ ...cycleRule, amount: type.attributes[cycleRule.modifyingAttributeID] * setMultiplier, count: 1 }));
}

function fittingEnergyWarfareSource(modules, hullId, rank, implantIds, nosferatu = false) {
  const hull = fittingDogma.types[hullId];
  const rigModifiers = fittingEnergyWarfareRigModifiers(modules);
  const hullModifiers = (hull?.effects ?? []).flatMap(([id]) => {
    const skill = nosferatu && fittingNosferatuHullEffects.has(id)
      ? fittingNosferatuHullEffects.get(id) : fittingProjectedCapacitorHullEffects.get(id);
    if (skill === undefined) return [];
    return (fittingDogma.effects[id].modifierInfo ?? []).map(rule => ({
      ...rule, amount: hull.attributes[rule.modifyingAttributeID] * (skill ? rank(skill) : 1), count: 1
    }));
  });
  const subsystems = fittingSubsystemSources(modules, hullId, rank);
  return (module, amountAttribute, hasFalloff) => {
    const type = fittingDogmaType(module.name);
    const subsystemModifiers = fittingSubsystemModuleModifiers(subsystems, type, fittingEnergySubsystemEffects);
    const adjusted = attribute => {
      const applies = rule => rule.domain === 'shipID' && rule.func === 'LocationGroupModifier' &&
        rule.groupID === type.group && rule.modifiedAttributeID === attribute && Number.isFinite(rule.amount);
      const rigs = rigModifiers.filter(applies);
      const rigBonuses = fittingDogma.attributes[attribute].stackable ? rigs : rigs
        .flatMap(rule => Array(rule.count).fill(rule.amount)).sort((a, b) => b - a)
        .map((amount, index) => ({ operation: 6, amount: amount * fittingStackingFactor(index), count: 1 }));
      return applyFittingDogmaModifiers(type.attributes[attribute] ?? 0,
        [...hullModifiers.filter(applies), ...subsystemModifiers.filter(applies), ...rigBonuses]);
    };
    const heatModifiers = [...rigModifiers, ...subsystemModifiers, ...hullModifiers.filter(rule => rule.modifiedAttributeID === 1206)];
    const duration = applyFittingDogmaModifiers(type.attributes[73] / 1000,
      fittingTalismanDurationModifiers(fittingRequiredSkills(type), implantIds));
    return {
      optimal: adjusted(54), falloff: hasFalloff ? adjusted(2044) : 0, amount: adjusted(amountAttribute), duration,
      heatedDuration: () => applyFittingDogmaModifiers(duration, fittingHeatModifiers(module.name, 73, heatModifiers))
    };
  };
}

function fittingProjectedCapacitor(modules, distance, warfareResistance, hullId, rank = () => 0, targetSignature, targetModules = [], sourceImplants = []) {
  const transferMultiplier = 1 + (fittingActiveTriage(targetModules)?.attributes[6464] ?? 0) / 100;
  const source = fittingEnergyWarfareSource(modules, hullId, rank, sourceImplants);
  return modules.flatMap(module => {
    const effect = fittingProjectedCapacitorEffect(module);
    if (!effect) return [];
    const neutralizer = effect === 6187;
    const { optimal, falloff, amount, duration, heatedDuration } = source(module, neutralizer ? 97 : 90, neutralizer);
    const strength = fittingProjectedRangeFactor(distance, optimal, falloff);
    if (!(strength > 0 && amount > 0 && duration > 0)) return [];
    const resolution = fittingDogmaType(module.name).attributes[2451];
    const application = neutralizer && resolution > 0 && Number.isFinite(targetSignature)
      ? Math.min(1, targetSignature / resolution) : 1;
    const energy = amount * strength * application * (neutralizer ? 1 - warfareResistance : -transferMultiplier);
    return fittingSplitHeat(module, module.activeCount).map(({ count, heated }) => ({
      energy: energy * count,
      duration: heated ? heatedDuration() : duration
    }));
  });
}

function fittingNosferatuStats(modules, hullId, rank, implantIds = []) {
  const fitted = modules.filter(({ name }) =>
    fittingDogmaType(name)?.effects.some(([id]) => id === fittingNosferatuEffect));
  if (!fitted.length) return [];
  const source = fittingEnergyWarfareSource(modules, hullId, rank, implantIds, true);
  return fitted.flatMap(module => {
    const { optimal, falloff, amount, duration, heatedDuration } = source(module, 90, true);
    const active = module.activeCount ?? 0;
    const states = active > 0 ? fittingSplitHeat(module, active) : [];
    if (module.count > active) states.push({ count: module.count - active, inactive: true });
    return states.map(({ count, heated, inactive }) => ({
      name: module.name, count, heated, inactive, optimal, falloff, amount, duration: heated ? heatedDuration() : duration
    }));
  });
}

function fittingHeatModifiers(name, attribute, bonusModifiers = []) {
  const rules = fittingHeatRules(name).filter(rule => rule.modifiedAttributeID === attribute);
  if (!bonusModifiers.length) return rules;
  const group = fittingDogmaType(name)?.group;
  return rules.map(rule => ({
    ...rule,
    amount: applyFittingDogmaModifiers(rule.amount, bonusModifiers.filter(modifier =>
      (modifier.groupID === undefined || modifier.groupID === group) && modifier.modifiedAttributeID === rule.modifyingAttributeID))
  }));
}

function fittingSplitHeat(module, count) {
  const heated = Math.min(module.overheatedCount ?? 0, count);
  if (!heated) return [{ ...module, count }];
  const entries = [{ ...module, count: heated, heated: true }];
  if (heated < count) entries.push({ ...module, count: count - heated });
  return entries;
}

const fittingNavigationEffects = new Set([59, 394, 395, 657, 856, 2644, 2716, 2717, 2796, 2865, 3046, 3726, 3727, 5951]);
const fittingSubsystemNavigationEffects = new Set([3857, 3859, 3860, 3865, 3866, 3867, 3868, 4275, 4278, 6962, 6963, 6964]);
const fittingFlatSubsystemShipEffects = new Set([61, 3808, 3810, 6934]);
const fittingNavigationHullSkills = new Map([
  [527, 'minmatar hauler'], [529, 'amarr hauler'], [726, 'gallente hauler'], [727, 'caldari hauler'],
  [728, 'minmatar hauler'], [729, 'gallente hauler'], [730, 'caldari hauler'], [732, 'amarr hauler'],
  [5468, 'caldari hauler'], [5469, 'minmatar hauler'], [5470, 'gallente hauler'], [5471, 'amarr hauler'],
  [5869, 'transport ships'], [6865, 'covert ops'], [6873, 'recon ships'], [6877, 'black ops']
]);
const fittingAfterburnerHullSkills = new Map([[5802, 'caldari battleship'], [5813, 'caldari frigate'], [5820, 'caldari cruiser']]);

function fittingNavigationHullMultiplier(hull, attribute, rank) {
  return applyFittingDogmaModifiers(1, (hull?.effects ?? []).flatMap(([id]) => {
    const skill = fittingNavigationHullSkills.get(id);
    if (id !== 7117 && !skill) return [];
    return (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.modifiedAttributeID === attribute).map(rule =>
      ({ operation: rule.operation, amount: (hull.attributes[rule.modifyingAttributeID] ?? 0) * (skill ? rank(skill) : 1), count: 1 }));
  }));
}

function fittingSubsystemSources(modules, hullId, rank) {
  return modules.flatMap(({ name }) => {
    const type = fittingDogmaType(name);
    if (type?.category !== 32 || type.attributes[1380] !== hullId) return [];
    const skill = fittingDogma.types[type.attributes[182]]?.name;
    return [{ type, level: skill ? rank(skill.toLowerCase()) : 0 }];
  });
}

function fittingSubsystemModuleModifiers(subsystems, target, effects) {
  if (!target) return [];
  const required = fittingRequiredSkills(target);
  return subsystems.flatMap(({ type, level }) => type.effects.flatMap(([id]) => {
    if (!effects.has(id) || !level) return [];
    return (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.domain === 'shipID' &&
      (rule.func === 'LocationRequiredSkillModifier' && required.includes(rule.skillTypeID) ||
        rule.func === 'LocationGroupModifier' && rule.groupID === target.group))
      .map(rule => ({ ...rule, amount: type.attributes[rule.modifyingAttributeID] * level, count: 1 }));
  }));
}

const fittingPropulsionSubsystemEffects = new Set([3861, 3863, 3864, 3869, 3872, 3875, 6928, 6929]);
const fittingRepairSubsystemHeatEffects = new Set([6943, 6944, 6945, 6946, 6958, 6959, 6960, 6961]);
const fittingRepairSubsystemRangeEffects = new Set([6955, 6956, 6957]);
const fittingRepairSubsystemCapEffects = new Set([4286, 4288, 4290, 4292]);
const fittingMediumRemoteRepairFittingEffect = 6953;
const fittingMediumRemoteRepairSubsystemEffects = new Set([6898, 6899]);
const fittingCovertCpuEffect = 5261;
const fittingCovertSubsystemPenaltyEffects = new Set([5262, 5263]);
const fittingCloakReactivationEffects = new Set([2252]);
const fittingHardenerSubsystemHeatEffects = new Set([6939, 6940, 6941, 6942]);
const fittingTackleSubsystemEffects = new Set([4273, 4274, 6936, 6937]);

function fittingSubsystemTackleStats(modules, hullId, rank) {
  const subsystems = fittingSubsystemSources(modules, hullId, rank)
    .filter(({ type }) => type.effects.some(([id]) => fittingTackleSubsystemEffects.has(id)));
  if (!subsystems.length) return [];
  return modules.flatMap(module => {
    const type = fittingDogmaType(module.name);
    if (![52, 65].includes(type?.group) || !(type.attributes[54] > 0)) return [];
    const modifiers = fittingSubsystemModuleModifiers(subsystems, type, fittingTackleSubsystemEffects);
    const range = modifiers.filter(rule => rule.modifiedAttributeID === 54);
    const inactive = module.count - (module.activeCount ?? 0);
    const states = fittingSplitHeat(module, module.activeCount ?? 0).filter(({ count }) => count > 0);
    if (inactive > 0) states.push({ count: inactive, inactive: true });
    return states.map(({ count, heated, inactive }) => ({
      name: module.name, count, heated, inactive,
      optimal: applyFittingDogmaModifiers(type.attributes[54], heated
        ? [...range, ...fittingHeatModifiers(module.name, 54, modifiers)] : range),
      falloff: type.attributes[2044] ?? 0,
      velocity: type.group === 65 ? type.attributes[20] : undefined,
      warpStrength: type.attributes[105]
    }));
  });
}

function fittingSubsystemCloakStats(modules, hullId) {
  if (fittingDogma.types[hullId]?.group !== 963) return [];
  const subsystems = fittingSubsystemSources(modules, hullId, () => 1);
  return modules.flatMap(({ name }) => {
    const type = fittingDogmaType(name);
    if (type?.group !== 330 || !(type.attributes[669] > 0)) return [];
    const modifiers = fittingSubsystemModuleModifiers(subsystems, type, fittingCloakReactivationEffects);
    return [{ name, reactivation: applyFittingDogmaModifiers(type.attributes[669], modifiers) / 1000 }];
  });
}

function fittingNavigationMultiplier(modules, attribute, rank = () => 0, activeBonus = 0) {
  const modifiers = modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    return (type?.effects ?? []).flatMap(([id]) => {
      if (!fittingNavigationEffects.has(id)) return [];
      return (fittingDogma.effects[id].modifierInfo ?? []).flatMap(rule => {
        if (rule.domain !== 'shipID' || rule.func !== 'ItemModifier' || rule.modifiedAttributeID !== attribute) return [];
        const amount = type.attributes[rule.modifyingAttributeID];
        if (!Number.isFinite(amount)) return [];
        const riggingSkill = id === 2716 && type.group === 774 ? 'shield rigging'
          : id === 2716 || id === 5951 ? 'astronautics rigging' : id === 2717 ? 'armor rigging' : undefined;
        return [{ operation: rule.operation, amount: riggingSkill ? amount * (1 - rank(riggingSkill) / 10) : amount, count }];
      });
    });
  });
  if (activeBonus) modifiers.push({ operation: 6, amount: activeBonus, count: 1 });
  if (fittingDogma.attributes[attribute]?.stackable !== false || attribute === 38) return applyFittingDogmaModifiers(1, modifiers);
  const percentages = modifiers.filter(rule => rule.operation === 4 || rule.operation === 6)
    .flatMap(({ amount, count, operation }) => Array(count).fill(operation === 4 ? (amount - 1) * 100 : amount));
  const stacked = [percentages.filter(amount => amount > 0), percentages.filter(amount => amount < 0)]
    .flatMap(fittingStackedPercentModifiers);
  return applyFittingDogmaModifiers(1, [...modifiers.filter(rule => rule.operation !== 4 && rule.operation !== 6), ...stacked]);
}

function fittingOperationalStats(hullGroups, modules, rank, hullId, projectedDistance = null, implantIds = [], boosterId = 0, tacticalMode) {
  const hull = fittingDogma.types[hullId];
  const triage = fittingActiveTriage(modules);
  const triageRepair = (base, attribute, requirements) =>
    applyFittingDogmaModifiers(base, fittingTriageRepairModifiers(triage, requirements, attribute));
  const extenderSignature = modules.reduce((sum, { name, count }) => {
    const type = fittingDogmaType(name);
    if (!type?.effects.some(([id]) => id === 2029)) return sum;
    const { modifyingAttributeID } = fittingDogma.effects[2029].modifierInfo[0];
    return sum + count * (type.attributes[modifyingAttributeID] ?? 0);
  }, 0);
  const attribute = (group, label) => hullGroups.get(group)?.find(([name]) => name.toLowerCase() === label)?.[1];
  const moduleLockedTargets = modules.reduce((sum, { name, attributes, count }) =>
    sum + (fittingDogmaType(name)?.category === 32 ? 0 :
      (fittingStatNumber(attributes.get('Maximum Locked Targets Bonus')) || 0) * count), 0);
  const propulsion = modules.find(({ group, name, activeCount }) =>
    activeCount > 0 && group === 'Propulsion Module' && /afterburner|microwarpdrive/i.test(name));
  const implants = [...new Set(implantIds)].map(id => fittingDogma.types[id]).filter(Boolean);
  const hardwirings = implants.filter(type => type.group === 747);
  const setImplantMultiplier = (setEffect, setAttribute, bonusAttribute) => {
    const set = implants.filter(type => type.effects.some(([id]) => id === setEffect));
    const setBonus = set.reduce((value, type) => value * (type.attributes[setAttribute] ?? 1), 1);
    return set.reduce((value, type) => value * (1 + (type.attributes[bonusAttribute] ?? 0) * setBonus / 100), 1);
  };
  const navigationImplant = attribute => applyFittingDogmaModifiers(1, hardwirings.flatMap(type =>
    type.effects.filter(([id]) => [395, 856, 2422].includes(id)).flatMap(([id]) =>
      (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.modifiedAttributeID === attribute)
        .map(rule => ({ operation: rule.operation, amount: type.attributes[rule.modifyingAttributeID], count: 1 })))));
  const subsystems = fittingSubsystemSources(modules, hullId, rank);
  const previewBooster = fittingRepairPreviewBoosters.includes(boosterId) ? fittingDogma.types[boosterId] : undefined;
  const repairBooster = (base, attribute, requiredSkills) => {
    const effect = attribute === 84 ? 5364 : 4951;
    if (!previewBooster?.effects.some(([id]) => id === effect)) return base;
    const rule = fittingDogma.effects[effect].modifierInfo.find(rule =>
      rule.modifiedAttributeID === attribute && requiredSkills.includes(rule.skillTypeID));
    return rule ? applyFittingDogmaModifiers(base, [{
      operation: rule.operation, amount: previewBooster.attributes[rule.modifyingAttributeID], count: 1
    }]) : base;
  };
  const subsystemRepair = (base, attribute, requiredSkills) => applyFittingDogmaModifiers(base,
    subsystems.flatMap(({ type, level }) => type.effects.flatMap(([id]) => {
      if (![3959, 3961, 3962, 3964].includes(id)) return [];
      return (fittingDogma.effects[id].modifierInfo ?? []).filter(rule =>
        rule.modifiedAttributeID === attribute && requiredSkills.includes(rule.skillTypeID))
        .map(rule => ({ operation: rule.operation, amount: type.attributes[rule.modifyingAttributeID] * level, count: 1 }));
    })));
  const subsystemNavigation = (base, attribute) => applyFittingDogmaModifiers(base, subsystems.flatMap(({ type, level }) =>
    type.effects.flatMap(([id]) => {
      const flat = fittingFlatSubsystemShipEffects.has(id);
      if (!flat && !fittingSubsystemNavigationEffects.has(id)) return [];
      return (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.modifiedAttributeID === attribute)
        .map(rule => ({ operation: rule.operation, amount: type.attributes[rule.modifyingAttributeID] * (flat ? 1 : level), count: 1 }));
    })));
  const plateMass = modules.reduce((total, { name, count }) => {
    const type = fittingDogmaType(name);
    const rule = type?.effects.some(([id]) => id === 1959) && fittingDogma.effects[1959].modifierInfo[0];
    if (!rule) return total;
    const reduction = fittingDogma.effects[5201].modifierInfo.find(rule => rule.groupID === type.group);
    const layering = reduction ? fittingDogma.types[33078].attributes[reduction.modifyingAttributeID] : 0;
    return total + count * type.attributes[rule.modifyingAttributeID] * (1 + layering / 100 * rank('armor layering'));
  }, 0);
  const mass = (fittingStatNumber(attribute('Navigation', 'mass')) + plateMass +
    (fittingStatNumber(propulsion?.attributes.get('Mass Addition')) || 0)) * fittingNavigationMultiplier(modules, 4) *
    (triage?.attributes[1471] ?? 1);
  const inertia = subsystemNavigation(fittingStatNumber(attribute('Navigation', 'inertia modifier')), 70) *
    (1 - .02 * rank('spaceship command')) * (1 - .05 * rank('evasive maneuvering')) *
    (hull?.effects.some(([id]) => id === 1615) ? 1 + fittingDogma.types[20342].attributes[151] / 100 * rank('advanced spaceship command') : 1) *
    (hull?.effects.some(([id]) => id === 1617) ? 1 + fittingDogma.types[20533].attributes[151] / 100 * rank('capital ships') : 1) *
    fittingNavigationMultiplier(modules, 70, rank) * navigationImplant(70) * setImplantMultiplier(3496, 1282, 151) *
    fittingNavigationHullMultiplier(hull, 70, rank) * fittingTacticalMultiplier(tacticalMode, 70);
  const thrust = fittingStatNumber(propulsion?.attributes.get('Thrust'));
  const driveType = propulsion && fittingDogmaType(propulsion.name);
  const driveRequirements = fittingRequiredSkills(driveType);
  const driveSubsystemModifiers = fittingSubsystemModuleModifiers(subsystems, driveType, fittingPropulsionSubsystemEffects);
  const hullDriveModifiers = (attribute) => (hull?.effects ?? []).flatMap(([id]) => {
    const skill = fittingAfterburnerHullSkills.get(id);
    if (id !== 4902 && !skill) return [];
    return (fittingDogma.effects[id].modifierInfo ?? []).filter(rule =>
      rule.modifiedAttributeID === attribute && driveRequirements.includes(rule.skillTypeID)).map(rule => ({
      operation: rule.operation, amount: (hull.attributes[rule.modifyingAttributeID] ?? 0) * (skill ? rank(skill) : 1), count: 1
    }));
  });
  const baseSpeedBonus = fittingStatNumber(propulsion?.attributes.get('Maximum Velocity Bonus'));
  const speedBonus = applyFittingDogmaModifiers(baseSpeedBonus, [
    ...hullDriveModifiers(20), ...driveSubsystemModifiers.filter(rule => rule.modifiedAttributeID === 20),
    ...(propulsion?.overheatedCount ? fittingHeatModifiers(propulsion.name, 20, driveSubsystemModifiers) : [])
  ]);
  const warpSpeedAddition = modules.reduce((sum, { name, count }) => {
    const type = fittingDogmaType(name);
    if (!type?.effects.some(([id]) => id === 5900)) return sum;
    const { modifyingAttributeID } = fittingDogma.effects[5900].modifierInfo[0];
    return sum + count * (type.attributes[modifyingAttributeID] ?? 0);
  }, 0);
  const propulsionSpeed = thrust > 0 && mass > 0 ? 1 + speedBonus / 100 * fittingTacticalMultiplier(tacticalMode, 20, driveRequirements) * (1 + .05 * rank('acceleration control')) * thrust / mass : 1;
  const armorRepairRigBonuses = modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    return (type?.effects ?? []).filter(([id]) => id === 1281 || id === 2868)
      .flatMap(([id]) => fittingDogma.effects[id].modifierInfo.map(rule =>
        ({ skill: rule.skillTypeID, bonus: type.attributes[rule.modifyingAttributeID], count: Math.min(count, 12) })));
  });
  const armorReloads = [];
  const activeRepairs = modules.flatMap(module => fittingSplitHeat(module, module.activeCount ?? 0));
  const armorRepair = activeRepairs.reduce((sum, module) => {
    const { name, count: activeCount, heated } = module;
    const type = fittingDogmaType(name);
    if (!activeCount || !type?.effects.some(([id]) => id === 27 || id === 5275)) return sum;
    const baseAmount = type.attributes[84];
    const { duration } = fittingDogmaCycleModifiers(name, fittingDogmaCycle(name), modules, rank, { typeId: hullId }, heated, [], tacticalMode) ?? {};
    if (!(baseAmount > 0 && duration > 0)) return sum;
    const heatModifiers = heated ? fittingSubsystemModuleModifiers(subsystems, type, fittingRepairSubsystemHeatEffects) : [];
    const amount = heated ? applyFittingDogmaModifiers(baseAmount, fittingHeatModifiers(name, 84, heatModifiers)) : baseAmount;
    const magazine = type.effects.some(([id]) => id === 5275) ? fittingChargeMagazine(type, module) : null;
    if (magazine) armorReloads.push({ name, cycles: magazine.cycles, reload: magazine.reload, cycleSeconds: duration });
    const requiredSkills = fittingRequiredSkills(type);
    const repairBonuses = armorRepairRigBonuses.filter(({ skill, bonus }) => requiredSkills.includes(skill) && bonus > 0)
      .flatMap(({ count, bonus }) => Array(count).fill(bonus)).sort((a, b) => b - a);
    const repairMultiplier = repairBonuses.reduce((factor, bonus, index) =>
      factor * (1 + bonus / 100 * fittingStackingFactor(index)), 1);
    const hullAmount = fittingHullRepairAmount(triageRepair(amount, 84, requiredSkills), 84, hull, requiredSkills, rank);
    const fittedAmount = repairBooster(subsystemRepair(hullAmount, 84, requiredSkills), 84, requiredSkills);
    return sum + activeCount * fittedAmount * repairMultiplier * (magazine ? type.attributes[1886] ?? 1 : 1) / duration;
  }, 0);
  let shieldBoost = 0;
  let sustainedShieldBoost = 0;
  const repairRates = { hullRepair: 0, remoteHullRepair: 0, remoteShieldRepair: 0, remoteArmorRepair: 0 };
  const shieldReloads = [];
  for (const booster of activeRepairs) {
    const { name, count: activeCount, heated } = booster;
    const type = fittingDogmaType(name);
    if (!activeCount || !type) continue;
    for (const [id] of type.effects) {
      const repair = fittingRepairRates.get(id);
      if (!repair) continue;
      const [stat, attribute] = repair;
      const cycle = fittingDogmaCycleModifiers(name, fittingDogmaCycle(name), modules, rank, { typeId: hullId }, heated, [], tacticalMode);
      if (cycle?.duration > 0) {
        const chargeMultiplier = id === 6651 && fittingLoadedCharge(type, booster.charge) ? (type.attributes[1886] ?? 1) : 1;
        const baseAmount = (type.attributes[attribute] ?? 0) * chargeMultiplier;
        const heatModifiers = heated ? fittingSubsystemModuleModifiers(subsystems, type, fittingRepairSubsystemHeatEffects) : [];
        const heatAmount = heated ? applyFittingDogmaModifiers(baseAmount, fittingHeatModifiers(name, attribute, heatModifiers)) : baseAmount;
        const requiredSkills = fittingRequiredSkills(type);
        const amount = fittingHullRepairAmount(triageRepair(heatAmount, attribute, requiredSkills), attribute, hull, requiredSkills, rank) *
          fittingTacticalMultiplier(tacticalMode, attribute, requiredSkills);
        const rangeFactor = id === 26 ? 1 : fittingRepairRangeFactor(type, hull, projectedDistance, rank, triage, subsystems);
        repairRates[stat] += activeCount * amount * rangeFactor / cycle.duration;
      }
    }
    if (!type.effects.some(([id]) => id === 4 || id === 4936)) continue;
    const { 68: amount, 73: duration } = type.attributes;
    const requiredSkills = fittingRequiredSkills(type);
    const heatModifiers = heated ? fittingSubsystemModuleModifiers(subsystems, type, fittingRepairSubsystemHeatEffects) : [];
    const bonuses = modules.flatMap(module => {
      const source = fittingDogmaType(module.name);
      if (!source?.effects.some(([id]) => id === 1720)) return [];
      const modifier = fittingDogma.effects[1720].modifierInfo.find(rule => requiredSkills.includes(rule.skillTypeID));
      const bonus = source.attributes[modifier?.modifyingAttributeID];
      return Number.isFinite(bonus) && bonus !== 0 ? Array(Math.min(module.count, 12)).fill(bonus) : [];
    });
    if (heated) {
      for (const rule of fittingHeatModifiers(name, 68, heatModifiers)) {
        if (rule.operation === 6) bonuses.push(rule.amount);
      }
    }
    bonuses.sort((a, b) => b - a);
    const increases = bonuses.filter(bonus => bonus > 0);
    const reductions = bonuses.filter(bonus => bonus < 0).reverse();
    const moduleMultiplier = [increases, reductions].reduce((total, family) => family.reduce(
      (factor, bonus, index) => factor * (1 + bonus / 100 * fittingStackingFactor(index)), total), 1);
    const hullAmount = fittingHullRepairAmount(triageRepair(amount, 68, requiredSkills), 68, hull, requiredSkills, rank);
    const fittedAmount = repairBooster(subsystemRepair(hullAmount, 68, requiredSkills), 68, requiredSkills) * moduleMultiplier;
    if (!(amount > 0 && duration > 0)) continue;
    const cycleSeconds = applyFittingDogmaModifiers(triageRepair(duration / 1000, 73, requiredSkills),
      heated ? fittingHeatModifiers(name, 73, heatModifiers) : []);
    const rate = activeCount * fittedAmount / cycleSeconds;
    shieldBoost += rate;
    const magazine = type.effects.some(([id]) => id === 4936) ? fittingChargeMagazine(type, booster) : null;
    sustainedShieldBoost += magazine ? rate * (magazine.cycles * cycleSeconds) /
      (magazine.cycles * cycleSeconds + magazine.reload) : rate;
    if (magazine) shieldReloads.push({ name, cycles: magazine.cycles, reload: magazine.reload, cycleSeconds });
  }
  return {
    mass,
    inertia,
    align: Math.log(4) * mass * inertia / 1e6,
    speedMultiplier: fittingNavigationMultiplier(modules, 37) * propulsionSpeed * navigationImplant(37) *
      setImplantMultiplier(1261, 802, 315) *
      subsystemNavigation(1, 37) * fittingNavigationHullMultiplier(hull, 37, rank) * (1 + (triage?.attributes[20] ?? 0) / 100),
    cargoMultiplier: fittingNavigationMultiplier(modules, 38) * fittingNavigationHullMultiplier(hull, 38, rank),
    cargoAddition: subsystemNavigation(0, 38),
    signatureBase: subsystemNavigation(fittingStatNumber(attribute('Targeting', 'signature radius')), 552) + extenderSignature,
    signatureMultiplier: fittingNavigationMultiplier(modules, 552, rank,
      applyFittingDogmaModifiers(fittingStatNumber(propulsion?.attributes.get('Signature Radius Modifier')) || 0,
        [...hullDriveModifiers(554), ...driveSubsystemModifiers.filter(rule => rule.modifiedAttributeID === 554)]) *
        fittingTacticalMultiplier(tacticalMode, 554, driveRequirements)) * setImplantMultiplier(1577, 863, 554),
    warpSpeedAddition,
    warpSpeedMultiplier: fittingNavigationMultiplier(modules, 600, rank) * navigationImplant(600) * setImplantMultiplier(5717, 1932, 624) *
      subsystemNavigation(1, 600) * fittingNavigationHullMultiplier(hull, 600, rank),
    armorRepair,
    armorReloads,
    ...repairRates,
    shieldBoost,
    sustainedShieldBoost,
    shieldReloads,
    lockedTargets: subsystemNavigation(hull?.group === 963 ? hull.attributes[192] :
      fittingStatNumber(attribute('Targeting', 'max locked targets') ?? attribute('Targeting', 'maximum locked targets')), 192) +
      moduleLockedTargets + (triage?.attributes[235] ?? 0),
    droneRange: fittingDroneControlRange(hull, modules, rank)
  };
}

const fittingWeaponDamageEffects = new Set([91, 92, 93, 763, 2798, 2802, 2803, 2851, 7077, 8057]);
const fittingWeaponRateEffects = new Set([89, 95, 96, 889, 2797, 2799, 2801, 2804, 7078, 8057]);
const fittingWeaponFiringEffects = new Set([10, 34, 101, 6995, 8037]);
const fittingWeaponRateSkillIds = [3300, 3310, 3319, 21071, 55033];
const fittingWeaponRateSkillEffects = new Set([414, 582, 1763, 6577, 6578, 8042]);

function fittingWeaponHardwirings(implantIds, requirements, attribute) {
  return [...new Set(implantIds)].flatMap(id => {
    const type = fittingDogma.types[id];
    if (type?.group !== 742) return [];
    return type.effects.flatMap(([effect]) => (fittingDogma.effects[effect].modifierInfo ?? []).flatMap(rule => {
      if (rule.domain !== 'shipID' || rule.func !== 'LocationRequiredSkillModifier' ||
          rule.modifiedAttributeID !== attribute || !requirements.includes(rule.skillTypeID)) return [];
      const amount = type.attributes[rule.modifyingAttributeID];
      return Number.isFinite(amount) ? [{ operation: rule.operation, amount, count: 1 }] : [];
    }));
  });
}

const fittingSalvagerCycleSkills = new Map([
  [4667, 'ore hauler'], [5036, 'amarr frigate'], [5045, 'caldari frigate'],
  [5048, 'gallente frigate'], [5051, 'minmatar frigate']
]);
const fittingHullActivationSkills = new Map([
  [1033, 'logistics cruisers'], [1034, 'logistics cruisers'], [1035, 'logistics cruisers'], [1036, 'logistics cruisers'],
  [1181, 'logistics cruisers'], [1183, 'logistics cruisers'],
  [1443, 'caldari cruiser'], [1996, 'caldari frigate'],
  [3366, 'gallente frigate'], [3371, 'electronic attack ships'], [3495, null],
  [4826, null], [4827, null], [5332, 'amarr battlecruiser'], [5354, 'amarr battlecruiser'],
  [5410, 'amarr battlecruiser'], [6007, 'amarr destroyer'], [6353, null],
  [7091, null], [7092, null], [7112, null], [7170, 'precursor cruiser'], [7172, 'logistics cruisers'],
  [8303, null], [8304, null], [11057, 'caldari battlecruiser'], [11406, 'amarr destroyer'],
  [11407, 'amarr destroyer'], [12071, null], [12296, 'amarr battlecruiser']
]);
const fittingCycleModifierEffects = new Set([230, 244, 272, 279, 287, 506, 590, 1030,
  1360, 1361, 1370, 1372, 1410, 1500, 1634, 1635, 2354, 2355, 4976, 5162, 5293, 5607,
  ...fittingSalvagerCycleSkills.keys()]);

function fittingDogmaCycleModifiers(name, cycle, onlineModules, rank, ship, heated = false, implantIds = [], tacticalMode) {
  const target = fittingDogmaType(name);
  if (!target || !cycle) return cycle;
  const skills = [3300, 3316, 3393, 3421, 3422, 3423, 3427, 3433, 3434, 3435, 3450, 3451, 3454, 16069,
    19921, 21059, 21802, 21803, 24568, 24571, 32797]
    .map(id => fittingDogma.types[id]);
  const sources = skills.map(type => ({ type, rank: rank(type.name.toLowerCase()), count: 1 }));
  for (const id of new Set(implantIds)) {
    const type = fittingDogma.types[id];
    if (type?.group === 741 && type.effects.some(([effect]) => effect === 5607)) {
      sources.push({ type, rank: 1, count: 1 });
    }
  }
  if (ship?.typeId === 16236) {
    sources.push({ type: fittingDogma.types[ship.typeId], rank: rank('amarr destroyer'), count: 1 });
  }
  const hull = fittingDogma.types[ship?.typeId];
  for (const [id] of hull?.effects ?? []) {
    const skill = fittingSalvagerCycleSkills.get(id) ?? fittingHullActivationSkills.get(id);
    if (skill !== undefined) sources.push({ type: hull, effects: [[id]], rank: skill ? rank(skill) : 1, count: 1 });
  }
  for (const { name, count } of onlineModules) {
    const type = fittingDogmaType(name);
    if (type?.category !== 32) sources.push({ type, rank: 1, count });
  }
  const required = fittingRequiredSkills(target);
  const triage = fittingActiveTriage(onlineModules);
  const talismanDuration = cycle.durationAttributeID === 73 ? fittingTalismanDurationModifiers(required, implantIds) : [];
  const subsystems = fittingSubsystemSources(onlineModules, ship?.typeId, rank);
  const heatBonuses = heated ? fittingSubsystemModuleModifiers(subsystems, target, fittingRepairSubsystemHeatEffects) : [];
  if (heated) {
    heatBonuses.push(...fittingSubsystemModuleModifiers(subsystems, target, fittingEnergySubsystemEffects));
    if (target.effects.some(([id]) => fittingProjectedCapacitorEffects.has(id) || id === fittingNosferatuEffect)) {
      heatBonuses.push(...fittingEnergyWarfareRigModifiers(onlineModules));
      if (hull?.effects.some(([id]) => id === 12072)) {
        heatBonuses.push(...fittingDogma.effects[12072].modifierInfo.map(rule =>
          ({ ...rule, amount: hull.attributes[rule.modifyingAttributeID], count: 1 })));
      }
    }
  }
  const weapon = cycle.durationAttributeID === 51 &&
    target.effects.some(([id, isDefault]) => isDefault && fittingWeaponFiringEffects.has(id));
  const weaponModifiers = weapon || target.group === 72
    ? fittingWeaponFitModifiers(target, onlineModules, rank, ship?.typeId) : [];
  const subsystemModifiers = target.group === 46
    ? fittingSubsystemModuleModifiers(subsystems, target, fittingPropulsionSubsystemEffects)
    : fittingSubsystemModuleModifiers(subsystems, target, fittingRepairSubsystemCapEffects);
  const apply = (base, attribute) => {
    const modifiers = [...weaponModifiers, ...subsystemModifiers].filter(rule => rule.modifiedAttributeID === attribute);
    if (heated) modifiers.push(...fittingHeatModifiers(name, attribute, heatBonuses));
    if (attribute === 73) modifiers.push(...fittingTriageRepairModifiers(triage, required, attribute), ...talismanDuration);
    for (const { type, effects = type?.effects, rank: level, count } of sources) {
      if (!level) continue;
      for (const [effect] of effects ?? []) {
        if (!fittingCycleModifierEffects.has(effect) && !fittingHullActivationSkills.has(effect)) continue;
        for (const rule of fittingDogma.effects[effect].modifierInfo ?? []) {
          if (rule.modifiedAttributeID !== attribute || rule.domain !== 'shipID') continue;
          // The group rule covers Reactive Armor Hardeners. Capital flex hardeners use the skill rule.
          if ((effect === 4976 || effect === 5162) &&
              (target.group === 1150) !== (rule.func === 'LocationGroupModifier')) continue;
          if (rule.func === 'LocationRequiredSkillModifier' && !required.includes(rule.skillTypeID)) continue;
          if (rule.func === 'LocationGroupModifier' && rule.groupID !== target.group) continue;
          const amount = type.attributes[rule.modifyingAttributeID];
          if (!Number.isFinite(amount)) continue;
          // Pyfa applies these role values as cost multipliers.
          const operation = effect === 4826 || effect === 4827 || effect === 12071 ? 4 : rule.operation;
          modifiers.push({ operation, amount: amount * level, count });
        }
      }
    }
    const fitted = applyFittingDogmaModifiers(base, modifiers) * fittingTacticalMultiplier(tacticalMode, attribute, required);
    return fittingHullRepairAmount(fitted, attribute, fittingDogma.types[ship?.typeId], required, rank);
  };
  const duration = weapon
    ? fittingWeaponDuration(target, cycle.duration, onlineModules, rank, implantIds, weaponModifiers, heated)
    : apply(cycle.duration, cycle.durationAttributeID);
  return { energy: apply(cycle.energy, cycle.dischargeAttributeID), duration };
}

function fittingCapacitor(capacity, recharge, modules, rank, ship, onlineModules = modules, projected = [], implantIds = [], tacticalMode) {
  if (!(capacity > 0 && recharge > 0)) return null;
  const cycles = projected.map(cycle => ({ ...cycle, next: 0 }));
  const activations = [];
  let capacitor = capacity;
  const hull = fittingDogma.types[ship?.typeId];
  const injectionModifiers = (hull?.effects ?? []).flatMap(([id]) => {
    const skill = id === 8091 ? 'gallente carrier' : id === 12837 ? 'minmatar carrier' : undefined;
    if (!skill) return [];
    return (fittingDogma.effects[id].modifierInfo ?? []).map(rule => ({ ...rule,
      amount: hull.attributes[rule.modifyingAttributeID] * rank(skill), count: 1
    }));
  });
  for (const { name, attributes, count, charge, chargeVolume, heated } of modules.flatMap(module =>
    fittingSplitHeat(module, module.count))) {
    const type = fittingDogmaType(name);
    if (type?.effects.some(([id]) => id === 48)) {
      const magazine = fittingChargeMagazine(type, { charge, chargeVolume, attributes });
      if (!magazine) continue;
      const duration = type.attributes[73] / 1000;
      const { item, chargeRate, cycles: charges, reload } = magazine;
      const energyPerCharge = applyFittingDogmaModifiers(item.attributes[67], injectionModifiers.filter(rule =>
        rule.groupID === item.group && rule.modifiedAttributeID === 67));
      const energy = energyPerCharge * count * chargeRate;
      if (duration > 0 && reload >= 0 && charges > 0 && energy > 0) {
        // The two empty-cargo Coercer benchmarks imply different offsets for
        // single-cycle and multi-cycle magazines. EVE's scheduling is unconfirmed.
        cycles.push({ energy: -energy, duration, next: charges === 1 ? reload : 0, charges, reload, remaining: charges });
      }
      continue;
    }
    const cycle = fittingDogmaCycleModifiers(name, fittingDogmaCycle(name), onlineModules, rank, ship, heated, implantIds, tacticalMode);
    if (!cycle) continue;
    let { energy, duration } = cycle;
    if (charge) energy = applyFittingDogmaModifiers(energy, fittingChargeModifiers(fittingLoadedCharge(type, charge), 6));
    if (type?.effects.some(([id]) => id === 7012)) duration += (type.attributes[669] ?? 0) / 1000;
    if (!(energy > 0 && duration > 0)) continue;
    energy *= count;
    if (type.attributes[1014] && type.effects.some(([id]) => id === fittingHullEnergizerEffect)) {
      const canActivate = capacitor >= energy;
      if (canActivate) capacitor -= energy;
      activations.push({ name, energy, duration, canActivate });
    } else {
      cycles.push({ energy, duration, next: 0 });
    }
  }
  const drain = cycles.reduce((sum, cycle) => sum +
    cycle.energy / (cycle.duration + (cycle.reload ?? 0) / (cycle.charges ?? 1)), 0);
  const peak = 2.5 * capacity / recharge;
  const stable = drain <= peak ? ((1 + Math.sqrt(1 - Math.max(0, drain) / peak)) / 2) ** 2 : null;
  let repeatPeriodMs = 0;
  if (projected.length && cycles.every(cycle => !cycle.charges)) {
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const durations = cycles.map(cycle => Math.round(cycle.duration * 1000));
    if (durations.every((duration, index) => duration > 0 && Math.abs(duration / 1000 - cycles[index].duration) < 1e-9)) {
      repeatPeriodMs = durations.reduce((period, duration) => period > 3600000 ? period :
        period / gcd(period, duration) * duration, 1);
    }
  }
  let repeatCap = capacity;
  let nextRepeat = repeatPeriodMs / 1000;
  let cycleLow = capacitor;
  let beforeCycleLow = capacitor;
  let previous = 0;
  for (let step = 0; cycles.length && step < 12000; step++) {
    const time = Math.min(...cycles.map(cycle => cycle.next));
    if (time > Math.max(3600, recharge * 10)) break;
    capacitor = capacity * (1 - (1 - Math.sqrt(capacitor / capacity)) * Math.exp(-5 * (time - previous) / recharge)) ** 2;
    const ready = cycles.filter(cycle => cycle.next - time < .00001);
    if (projected.length) {
      beforeCycleLow = Math.min(beforeCycleLow, capacitor);
      if (repeatPeriodMs && Math.abs(time - nextRepeat) < .00001) {
        if (capacitor >= repeatCap) break;
        repeatCap = Math.round(capacitor * 10) / 10;
        nextRepeat += repeatPeriodMs / 1000;
      }
      ready.sort((a, b) => a.duration - b.duration || a.energy - b.energy);
    }
    for (const cycle of ready) {
      capacitor = Math.min(capacity, capacitor - cycle.energy);
      if (projected.length) cycleLow = Math.min(cycleLow, capacitor);
      if (cycle.charges && --cycle.remaining === 0) cycle.next = Infinity;
      else cycle.next += cycle.duration;
    }
    if (capacitor < 0) return { drain, peak, activations, seconds: time };
    previous = time;
  }
  return { drain, peak, activations, stable, projectedStability: projected.length ? (cycleLow + beforeCycleLow) / (2 * capacity) : null };
}

const fittingDamageAttributes = [114, 116, 117, 118];

function fittingDamage(type, multiplier = () => 1) {
  return fittingDamageAttributes.reduce((total, attribute) =>
    total + (type?.attributes[attribute] ?? 0) * multiplier(attribute), 0);
}

const fittingWeaponHullEffects = new Map([
  [511, 'amarr frigate'], [512, 'gallente frigate'], [514, 'amarr frigate'], [4941, 'caldari frigate'], [7248, 'minmatar frigate'],
  [5131, 'caldari cruiser'], [5234, 'caldari frigate'], [5237, 'caldari frigate'],
  [5240, 'caldari frigate'], [5243, 'caldari frigate'], [5339, 'caldari battlecruiser'], [5340, 'caldari battlecruiser'],
  [1862, 'caldari frigate'], [1863, 'caldari frigate'], [1864, 'caldari frigate'], [5079, 'caldari frigate'],
  [899, 'caldari cruiser'], [5383, 'caldari cruiser'], [5384, 'caldari cruiser'], [5385, 'caldari cruiser'],
  [1885, 'caldari battleship'], [1886, 'caldari battleship'], [5618, 'caldari battleship'],
  [5862, 'caldari battleship'], [5863, 'caldari battleship'], [5864, 'caldari battleship'], [5865, 'caldari battleship'],
  [4393, 'covert ops'], [4394, 'covert ops'], [4395, 'covert ops'], [4396, 'covert ops'],
  [6504, 'caldari dreadnought'], [6620, 'caldari dreadnought'], [6501, 'amarr dreadnought'], [6503, 'amarr dreadnought'],
  [6506, 'gallente dreadnought'], [6507, 'gallente dreadnought'], [11376, 'gallente dreadnought'], [11446, 'gallente dreadnought'],
  [6509, 'minmatar dreadnought'], [6510, 'minmatar dreadnought'],
  [5317, 'minmatar destroyer'], [7079, 'precursor battleship'], [7080, 'precursor battleship'],
  [7085, 'precursor cruiser'], [7088, 'precursor frigate'],
  [7238, 'precursor dreadnought'], [7240, 'precursor dreadnought'],
  [8048, 'edencom frigate'], [8054, 'edencom battleship'], [8056, 'edencom battleship'],
  [989, 'assault frigates'], [996, 'assault frigates'], [2561, 'assault frigates'], [13024, 'assault frigates'],
  [1058, 'heavy assault cruisers'], [1060, 'heavy assault cruisers'], [1080, 'heavy assault cruisers'],
  [5552, 'heavy assault cruisers'], [5553, 'heavy assault cruisers'], [11413, 'heavy assault cruisers'],
  [11415, 'heavy assault cruisers'], [3424, 'marauders'], [3425, 'marauders'], [3649, 'marauders'], [12288, 'marauders']
]);
const fittingWeaponSubsystemEffects = new Set([
  4093, 4104, 4106, 4114, 4115, 4122, 4215, 4248, 4251, 4256, 4282, 4283, 4330, 4331, 4347, 4351,
  4360, 4362, 6923, 6924
]);
const fittingShipDomainMissileEffects = new Set([4362, 6504, 6582, 6923, 6924]);

const fittingWeaponApplicationGroups = new Set([211, 213, 1395, 1396]);
const fittingWeaponApplicationActiveGroups = new Set([213, 1396]);

function fittingWeaponApplicationBonus(type, module, attribute, heated) {
  const scriptMods = fittingChargeModifiers(fittingLoadedCharge(type, module.charge), attribute);
  if (heated) scriptMods.push(...fittingHeatModifiers(module.name, attribute));
  return applyFittingDogmaModifiers(type.attributes[attribute] ?? 0, scriptMods);
}

function fittingProjectedWeaponDisruption(modules, hullId, rank, distance, susceptibility) {
  const hull = fittingDogma.types[hullId];
  const skill = fittingDogma.types[hull?.attributes[182]];
  const rigStrength = modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    return type?.effects.some(([id]) => id === 2663) && type.effects.some(([id]) => id === 6386)
      ? Array(count).fill(type.attributes[828]) : [];
  }).sort((a, b) => b - a);
  const skillStrength = 1 + fittingDogma.types[19767].attributes[828] / 100 * rank('weapon destabilization');
  return modules.flatMap(module => {
    const type = fittingDogmaType(module.name);
    const effect = type?.effects.find(([id]) => id === 6423 || id === 6424)?.[0];
    if (!module.activeCount || !effect) return [];
    const hullMultiplier = attribute => applyFittingDogmaModifiers(1, (hull?.effects ?? []).flatMap(([id]) =>
      (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.skillTypeID === 3434 &&
        rule.modifiedAttributeID === attribute && rule.operation === 6).map(rule => ({
        ...rule, count: 1, amount: hull.attributes[rule.modifyingAttributeID] * (hull.group === 237 ? 1 : rank(skill?.name.toLowerCase()))
      }))));
    const optimal = type.attributes[54] * (1 + .1 * rank('long distance jamming')) * hullMultiplier(54);
    const falloff = type.attributes[2044] * (1 + .1 * rank('frequency modulation')) * hullMultiplier(2044);
    const application = fittingProjectedRangeFactor(distance, optimal, falloff) * susceptibility;
    const attributes = effect === 6424 ? [[54, 351], [158, 349], [160, 767]]
      : [[37, 547], [281, 596], [653, 847], [654, 848]];
    return fittingSplitHeat(module, module.activeCount).flatMap(({ count, heated }) =>
      attributes.map(([attribute, source]) => ({
        attribute, count, amount: fittingWeaponApplicationBonus(type, module, source, heated) *
          hullMultiplier(source) * skillStrength * application * rigStrength.reduce((factor, amount, index) =>
            factor * (1 + amount / 100 * (fittingDogma.attributes[source].stackable ? 1 : fittingStackingFactor(index))), 1)
      })));
  });
}

const fittingWeaponRoleEffects = new Set([
  1218, 1230, 2130, 2131, 2132, 2215, 3415, 3416, 3417, 3487, 4635, 5733, 5734, 5735, 5736, 5867, 6083, 6175, 7093
]);
const fittingWeaponPrimaryEffects = new Set([
  516, 521, 549, 550, 604, 882, 891, 892, 907, 1024, 1412, 2504, 2805, 2809, 3447, 3677, 3706,
  4377, 4378, 4379, 4380, 4413, 4415, 4416, 4417, 4472, 4636, 4637, 5080, 5133, 5294, 5303, 5304,
  5307, 5308, 5309, 5310, 5318, 5610, 5611, 5644, 5779, 6006, 6037, 6038, 6085, 6098, 6149, 6150, 8053, 8074, 8106, 8107,
  11424, 12286, 12287, 12573
]);
function fittingWeaponBonusSources(hullId, modules, rank) {
  const hull = fittingDogma.types[hullId];
  const primarySkill = fittingDogma.types[hull?.attributes[182]]?.name.toLowerCase();
  const hullSources = (hull?.effects ?? []).flatMap(([id]) => {
    const skill = fittingWeaponHullEffects.get(id) ?? (fittingWeaponPrimaryEffects.has(id) ? primarySkill : undefined);
    const level = fittingWeaponRoleEffects.has(id) ? 1 : skill ? rank(skill) : 0;
    return level > 0 ? [{ type: hull, id, level }] : [];
  });
  const subsystemSources = fittingSubsystemSources(modules, Number(hullId), rank).flatMap(({ type, level }) =>
    type.effects.filter(([id]) => fittingWeaponSubsystemEffects.has(id))
      .map(([id]) => ({ type, id, level })));
  return [...hullSources, ...subsystemSources];
}

function fittingWeaponModeModifiers(modules) {
  return modules.flatMap(({ name, activeCount }) => {
    if (!activeCount) return [];
    const type = fittingDogmaType(name);
    return (type?.effects ?? []).flatMap(([id]) => id === 6582 || id === fittingBastionEffect
      ? fittingDogma.effects[id].modifierInfo.map(rule => ({
        ...rule, effect: id, amount: type.attributes[rule.modifyingAttributeID], count: 1
      })) : []);
  });
}

function fittingBombPayload(charge, multiplier) {
  return {
    damage: fittingDamage(charge, multiplier), travel: charge.attributes[37] * charge.attributes[281] / 1000,
    blastRadius: charge.attributes[99], explosionRadius: charge.attributes[654]
  };
}

function fittingBombStats(hull, launcher, charge, rank) {
  if (launcher?.group !== 862 || charge?.group !== 90) return null;
  const hullEffects = (hull?.effects ?? []).filter(([id]) => [3024, 3026, 3027, 3028].includes(id));
  const payload = fittingBombPayload(charge, attribute => {
    const rule = hullEffects.flatMap(([id]) => fittingDogma.effects[id].modifierInfo)
      .find(rule => rule.modifiedAttributeID === attribute);
    return rule ? 1 + hull.attributes[rule.modifyingAttributeID] / 100 * rank('covert ops') : 1;
  });
  const cycle = (launcher.attributes[51] + launcher.attributes[669] * (1 + fittingDogma.types[28073].attributes[2807] / 100 * rank('bomb deployment'))) / 1000;
  return { ...payload, cycle };
}

function fittingWeaponStats(modules, hullId, rank, mode, implants = [], projected = []) {
  const hull = fittingDogma.types[hullId];
  const applicationSources = fittingWeaponBonusSources(hullId, modules, rank);
  const weaponModes = fittingWeaponModeModifiers(modules);
  const hullApplication = (attribute, skills, missile) => applyFittingDogmaModifiers(1, applicationSources.flatMap(({ type, id, level }) =>
    (fittingDogma.effects[id].modifierInfo ?? []).filter(rule =>
      rule.modifiedAttributeID === attribute && skills.includes(rule.skillTypeID) &&
      (missile && rule.domain === 'charID' && rule.func === 'OwnerRequiredSkillModifier' ||
        (!missile || fittingShipDomainMissileEffects.has(id)) &&
          rule.domain === 'shipID' && rule.func === 'LocationRequiredSkillModifier'))
      .map(rule => ({ ...rule, count: 1, amount: (type.attributes[rule.modifyingAttributeID] ?? 0) * level }))));
  const requirements = type => fittingRequiredSkills(type).filter(Boolean);
  const applicationModules = modules.flatMap(module => {
    const type = fittingDogmaType(module.name);
    if (!fittingWeaponApplicationGroups.has(type?.group) && !type?.effects.some(([id]) => id === 2663)) return [];
    const count = fittingWeaponApplicationActiveGroups.has(type.group) ? module.activeCount : module.count;
    return count > 0 ? fittingSplitHeat(module, count).map(entry => ({ ...entry, type })) : [];
  });
  const hardwirings = [...new Set(implants)].map(id => fittingDogma.types[id])
    .filter(type => [742, 746].includes(type?.group));
  const application = (attribute, group, skills, missile) => {
    const rules = type => type.effects.flatMap(([id]) => fittingDogma.effects[id].modifierInfo ?? [])
      .filter(rule => rule.operation === 6 && rule.modifiedAttributeID === attribute &&
        (rule.func === 'LocationGroupModifier' ? rule.groupID === group && !missile
          : ['LocationRequiredSkillModifier', 'OwnerRequiredSkillModifier'].includes(rule.func) && skills.includes(rule.skillTypeID)));
    const bonuses = applicationModules.flatMap(module => rules(module.type).flatMap(rule =>
      Array(module.count).fill(fittingWeaponApplicationBonus(module.type, module, rule.modifyingAttributeID, module.heated))));
    for (const rule of weaponModes) {
      if (rule.modifiedAttributeID === attribute && rule.func === 'LocationRequiredSkillModifier' && skills.includes(rule.skillTypeID)) {
        bonuses.push(rule.amount);
      }
    }
    for (const effect of projected) {
      if (effect.attribute === attribute) bonuses.push(...Array(effect.count).fill(effect.amount));
    }
    const stacked = [bonuses.filter(x => x > 0).sort((a, b) => b - a), bonuses.filter(x => x < 0).sort((a, b) => a - b)]
      .reduce((factor, group) => group.reduce((total, amount, i) => total * (1 + amount / 100 * fittingStackingFactor(i)), factor), 1);
    return hardwirings.reduce((factor, type) => rules(type).reduce((total, rule) =>
      total * (1 + (type.attributes[rule.modifyingAttributeID] ?? 0) / 100), factor), stacked);
  };
  const fittedTurretAttribute = (type, skills, attribute, skillName, skillId, bonusAttribute) => {
    const bonus = fittingDogma.types[skillId].attributes[bonusAttribute] * rank(skillName);
    return type.attributes[attribute] * (1 + bonus / 100) * hullApplication(attribute, skills, false) *
      fittingTacticalMultiplier(mode, attribute, skills) *
      application(attribute, type.group, skills, false);
  };
  return modules.flatMap(({ name, hardpoint, charge, count }) => {
    const type = fittingDogmaType(name);
    const ammo = fittingLoadedCharge(type, charge);
    const bomb = fittingBombStats(hull, type, ammo, rank);
    if (bomb) return [{ name, charge: ammo.name, count, bomb }];
    if (type?.group === 72) return [{ name, count, area: { damage: fittingDamage(type), radius: type.attributes[99] } }];
    if (!hardpoint) return [];
    const skills = requirements(type);
    if (type?.effects.some(([id]) => id === 8037)) {
      const optimal = fittedTurretAttribute(type, skills, 54, 'vorton arc extension',
        55511, 294) * (ammo?.attributes[120] ?? 1);
      const guidance = rank('vorton arc guidance');
      return [{ name, charge: ammo?.name, count, optimal, chainTargets: type.attributes[3037],
        arcRange: type.attributes[3036], explosionRadius: type.attributes[654] * (1 - .05 * guidance),
        explosionVelocity: type.attributes[653] * (1 + .1 * guidance) }];
    }
    if (skills.includes(3300) && type.attributes[54] > 0) {
      const optimal = fittedTurretAttribute(type, skills, 54, 'sharpshooter', 3311, 294) * (ammo?.attributes[120] ?? 1);
      const falloff = type.attributes[158] === undefined ? 0 : fittedTurretAttribute(type, skills, 158, 'trajectory analysis', 3317, 349) * (ammo?.attributes[517] ?? 1);
      const tracking = fittedTurretAttribute(type, skills, 160, 'motion prediction', 3312, 767) * (ammo?.attributes[244] ?? 1);
      return [{ name, charge: ammo?.name, count, optimal, falloff, tracking }];
    }
    if (!(ammo?.attributes[37] > 0 && ammo.attributes[281] > 0)) return [];
    const chargeSkills = requirements(ammo);
    if (!chargeSkills.includes(3319)) return [];
    const velocity = ammo.attributes[37] * (1 + fittingDogma.types[12442].attributes[20] / 100 * rank('missile projection')) *
      fittingTacticalMultiplier(mode, 37, chargeSkills, true) * hullApplication(37, chargeSkills, true) * application(37, type.group, chargeSkills, true);
    const flightTime = ammo.attributes[281] / 1000 *
      (1 + fittingDogma.types[12441].attributes[557] / 100 * rank('missile bombardment')) * hullApplication(281, chargeSkills, true) * application(281, type.group, chargeSkills, true);
    const explosionRadius = ammo.attributes[654] * (1 - .05 * rank('guided missile precision')) *
      hullApplication(654, chargeSkills, true) * application(654, type.group, chargeSkills, true);
    const explosionVelocity = ammo.attributes[653] * (1 + .1 * rank('target navigation prediction')) *
      hullApplication(653, chargeSkills, true) * application(653, type.group, chargeSkills, true);
    return [{ name, charge: ammo.name, count, velocity, flightTime, explosionRadius, explosionVelocity }];
  });
}

function fittingStackedWeaponMultiplier(target, modules, effects, attribute) {
  const missile = target.effects.some(([id]) => id === 101);
  const bonuses = modules.flatMap(({ name, count }) => {
    const type = fittingDogmaType(name);
    const rule = (type?.effects ?? []).filter(([id]) => effects.has(id)).flatMap(([id]) =>
      fittingDogma.effects[id].modifierInfo ?? []).find(rule => rule.modifiedAttributeID === attribute &&
      (rule.groupID === target.group || (missile && (rule.skillTypeID === 3319 || rule.domain === 'charID'))));
    const amount = rule && type.attributes[rule.modifyingAttributeID];
    return Number.isFinite(amount) && amount !== 1 ? Array(count).fill(amount - 1) : [];
  });
  return fittingPenalizedBonuses(bonuses).reduce((factor, bonus) => factor * (1 + bonus), 1);
}

function fittingWeaponFitModifiers(target, modules, rank, hullId, charge) {
  const required = fittingRequiredSkills(target).filter(Boolean);
  const chargeRequirements = fittingRequiredSkills(charge).filter(Boolean);
  const missile = target.effects.some(([id]) => id === 101);
  const eligible = (rule, id) =>
    (rule.domain === 'shipID' && (
      rule.func === 'LocationRequiredSkillModifier' &&
        (required.includes(rule.skillTypeID) || (missile && fittingShipDomainMissileEffects.has(id) &&
          fittingDamageAttributes.includes(rule.modifiedAttributeID) && chargeRequirements.includes(rule.skillTypeID))) ||
      rule.func === 'LocationGroupModifier' && rule.groupID === target.group)) ||
    (missile && rule.domain === 'charID' && rule.func === 'OwnerRequiredSkillModifier' &&
      chargeRequirements.includes(rule.skillTypeID));
  const bonuses = fittingWeaponBonusSources(hullId, modules, rank).flatMap(({ type, id, level }) =>
    (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => eligible(rule, id))
      .map(rule => ({ ...rule, amount: type.attributes[rule.modifyingAttributeID] * level, count: 1 })));
  return [...bonuses, ...fittingWeaponModeModifiers(modules).filter(rule => eligible(rule, rule.effect))];
}

function fittingWeaponDuration(type, base, modules, rank, implantIds, fitModifiers, heated = false) {
  const required = fittingRequiredSkills(type).filter(Boolean);
  const skillModifiers = [...new Set([...fittingWeaponRateSkillIds, ...required])].flatMap(id => {
    const skill = fittingDogma.types[id];
    if (!skill) return [];
    const level = rank(skill.name.toLowerCase());
    return skill.effects.flatMap(([effect]) => {
      // Subcapital missile specialization uses a shared effect with no modifier record.
      if (effect === 1851 && required.includes(id)) return [{ operation: 6, amount: skill.attributes[293] * level, count: 1 }];
      if (!fittingWeaponRateSkillEffects.has(effect)) return [];
      return fittingDogma.effects[effect].modifierInfo.filter(rule =>
        rule.modifiedAttributeID === 51 && required.includes(rule.skillTypeID))
        .map(rule => ({ operation: rule.operation, amount: skill.attributes[rule.modifyingAttributeID] * level, count: 1 }));
    });
  });
  const cycleModifiers = fitModifiers.filter(rule => rule.modifiedAttributeID === 51);
  // Heat and active bastion rate bonuses share a stacking penalty.
  const sharesHeatPenalty = rule => rule.effect === fittingBastionEffect;
  const stacked = cycleModifiers.filter(sharesHeatPenalty);
  if (heated) stacked.push(...fittingHeatModifiers(type.name, 51));
  const heatAndModes = stacked.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .reduce((value, { amount }, index) => value * (1 + amount / 100 * fittingStackingFactor(index)), 1);
  return applyFittingDogmaModifiers(base, [
    ...skillModifiers, ...cycleModifiers.filter(rule => !sharesHeatPenalty(rule)),
    ...fittingWeaponHardwirings(implantIds, required, 51)
  ]) * fittingStackedWeaponMultiplier(type, modules, fittingWeaponRateEffects, 51) * heatAndModes;
}

function fittingDroneBandwidth(hullId, modules) {
  return fittedDogmaShipAttributes(hullId, modules, null, [1271], [], fittingDroneBandwidthEffects).get(1271) ?? 0;
}

const fittingFighterHangarEffects = new Set([6570]);

function fittingHasFighterBay(hullId) {
  return fittingDogma.types[hullId]?.attributes[2055] > 0;
}

function fittingBayUsage(usage, items, rank, modules = []) {
  const hullId = usage.hull.id;
  const fighterBay = fittingHasFighterBay(hullId);
  const capacity = fighterBay
    ? fittedDogmaShipAttributes(hullId, [], () => rank('fighter hangar management'),
      [2055], [24613], fittingFighterHangarEffects).get(2055) ?? fittingBayCapacities[hullId]?.[2]
    : fittedDogmaShipAttributes(hullId, modules, null, [283], [], fittingDroneBayEffects).get(283)
      ?? fittingBayCapacities[hullId]?.[1];
  const used = (usage.rows[5] ?? []).reduce((sum, { name, count }) =>
    sum + items?.get(name.toLowerCase())?.[3] * count, 0);
  return { capacity, used, overLimit: used - capacity > 1e-8 };
}

// Hull effects carry the bonus amount. The skill determines how many times it applies.
const fittingDroneHullSkills = new Map([
  [918, 3332], [1084, 16591], [2187, 3336], [2188, 3332], [2189, 3335], [4619, 3328],
  [5295, 33091], [5311, 33093], [5326, 33095], [5343, 33097], [5417, 3339],
  [6045, 3332], [6051, 3332], [6052, 3332], [6053, 3332], [6720, 3333],
  [8261, 29637], [8470, 28374], [11426, 3339], [12249, 33097], [12250, 33097],
  [12554, 89241], [13045, 3335],
  [5111, 3328], [5427, 3336], [5428, 3336], [5555, 3332], [5556, 3332], [5557, 16591], [5558, 16591],
  [7230, 3332], [8071, 23950], [8154, 28656], [11419, 3336], [12252, 23950], [12253, 23950],
  [12565, 33097], [13026, 3328],
  [2179, 3332], [2181, 3335], [2186, 3336], [4896, 3328], [4897, 3328], [4898, 3328], [5087, 3328],
  [5300, 33091], [5316, 33093], [5331, 33095], [5348, 33097], [5418, 3339], [5419, 3339], [5420, 3339],
  [6046, 3332], [6047, 3332], [6048, 3332], [6054, 3332], [6055, 3332], [6056, 3332], [6057, 3332],
  [6058, 3332], [6059, 3332], [6060, 3332], [6061, 3332], [6062, 3332], [8309, 28374], [8311, 29637],
  [11060, 33097], [11425, 3339], [12251, 33097], [12810, 33093], [12908, 33093],
  [8294, 29637], [8295, 29637], [8296, 28374], [8297, 28374]
]);
const fittingDroneDamageEffects = new Set([2867, 6556, 13010]);
const fittingDroneRangeEffects = new Set([2014, 6557, 6559]);
const fittingDroneSpeedEffects = new Set([2013, 6555]);
const fittingDroneApplicationSkills = [12305, 23606];
const fittingDroneDurabilityEffects = new Set([2015, 2016, 2017, 6669]);
const fittingMiningDroneSkills = [3438, 3442, 22541, 43702, 43703];
const fittingMiningDroneRigEffects = new Set([623, 6763]);
const fittingDroneCoreEffects = new Set([4575, 8119]);
const fittingDroneSubsystemEffects = new Set([4250, 4327, 6925]);
const fittingDroneSkillLevelAttributes = [277, 278, 279, 1286, 1287, 1288];

function fittingDroneModifiers(type, attribute, matches, levelForEffect = () => 1) {
  return (type?.effects ?? []).flatMap(([id]) => {
    const level = levelForEffect(id);
    if (!level) return [];
    return (fittingDogma.effects[id].modifierInfo ?? []).flatMap(rule => {
      if (rule.domain !== 'charID' || rule.modifiedAttributeID !== attribute || !matches(rule, id)) return [];
      const amount = type.attributes[rule.modifyingAttributeID];
      return Number.isFinite(amount)
        ? [{ operation: rule.operation, amount: amount * level, count: 1, sourceAttribute: rule.modifyingAttributeID }] : [];
    });
  });
}

function fittingDroneHullRank(effect, rank) {
  const skill = fittingDogma.types[fittingDroneHullSkills.get(effect)];
  return skill ? rank(skill.name.toLowerCase()) : 1;
}

function fittingBayStacks(usage) {
  const stacks = new Map();
  for (const { name, count } of usage.rows[5] ?? []) stacks.set(name, (stacks.get(name) ?? 0) + count);
  return stacks;
}

function fittingStackedFlightModifiers(modules, attribute, matches, effects, extra = []) {
  const bonuses = modules.flatMap(module => {
    const type = fittingDogmaType(module.name);
    const charge = fittingLoadedCharge(type, module.charge);
    const count = type?.effects.some(([id]) => id === 6557) ? module.activeCount : module.count;
    if (!(count > 0)) return [];
    return fittingDroneModifiers(type, attribute, (rule, id) => effects.has(id) && matches(rule))
      .flatMap(({ amount, operation, sourceAttribute }) => {
        const value = applyFittingDogmaModifiers(amount, fittingChargeModifiers(charge, sourceAttribute));
        return Array(Math.min(count, 12)).fill(operation === 4 ? (value - 1) * 100 : value);
      });
  });
  return fittingStackedPercentModifiers([...bonuses, ...extra]);
}

function fittingFlightStatCalculator(unit, hull, modules, skillIds, rank, eligible, hullRank, extraModifiers = () => []) {
  const skills = [...new Set(skillIds)].map(id => fittingDogma.types[id]).filter(Boolean);
  return (attribute, effects, extra) => {
    if (!attribute) return 0;
    const skillBonuses = skills.flatMap(skill =>
      fittingDroneModifiers(skill, attribute, eligible, () => rank(skill.name.toLowerCase())));
    const hullBonuses = fittingDroneModifiers(hull, attribute, eligible, hullRank);
    const fitted = effects ? fittingStackedFlightModifiers(modules, attribute, eligible, effects, extra) : [];
    return applyFittingDogmaModifiers(unit.attributes[attribute] ?? fittingDogma.attributes[attribute]?.defaultValue ?? 0,
      [...skillBonuses, ...hullBonuses, ...fitted, ...extraModifiers(attribute)]);
  };
}

function fittingUnstackedFlightModifiers(modules, attribute, eligible, effects) {
  return modules.flatMap(({ name, count }) => fittingDroneModifiers(fittingDogmaType(name), attribute,
    (rule, effect) => effects.has(effect) && eligible(rule)).map(rule => ({ ...rule, count })));
}

const fittingFighterHullSkills = new Map([
  [6601, 'gallente carrier'], [6602, 'minmatar carrier'],
  [6603, 'amarr carrier'], [6604, 'caldari carrier'], [6605, 'gallente carrier'], [6606, 'minmatar carrier'],
  [6623, 'gallente carrier'], [6624, 'minmatar carrier'], [6625, 'amarr carrier'], [6626, 'caldari carrier'],
  [6627, 'gallente carrier'], [6628, 'minmatar carrier'], [6661, 'minmatar carrier'], [6662, 'gallente carrier'],
  [12592, 'amarr carrier'], [12593, 'caldari carrier'], [12594, 'gallente carrier'], [12595, 'minmatar carrier'],
  [12872, 'amarr carrier'], [12880, 'caldari carrier'], [12882, 'gallente carrier'], [12884, 'minmatar carrier'],
  [12890, 'minmatar carrier']
]);
const fittingFighterDamageEffects = new Set([6556]);
const fittingFighterSupportEffects = new Set([6566]);
const fittingFighterRangeEffects = new Set([6557, 6559, 6670]);
const fittingFighterSpeedEffects = new Set([6555, 6671]);
const fittingFighterAttacks = [
  [2130, 2131, 2182, 2149, null, 'Ordnance'],
  [2178, 2171, 2177, 2175, 2176, 'Turret attack'],
  [2226, 2227, 2233, 2236, 2237, 'Missile attack']
];
const fittingFighterPropulsion = [
  [6441, 2152, 2157, 'Microwarpdrive'], [6440, 2151, 2158, 'Afterburner'], [6439, 2224, 2123, 'Evasive maneuvers']
];
const fittingFighterElectronicWarfare = [
  [6434, 'Energy neutralizer', 2209, 2210, 2208, [['GJ drain', 2211]]],
  [6435, 'Stasis webifier', 2186, 2187, 2183, [['% speed', 2184]]],
  [6436, 'Warp disruptor', 2204, null, 2203, [['point strength', 2205]]],
  [6437, 'ECM', 2221, 2222, 2220, [['gravimetric', 2246], ['ladar', 2247], ['magnetometric', 2248], ['radar', 2249]]],
  [6464, 'Tackle', 2239, null, 2238, [['% speed', 2242], ['point strength', 2425]]]
];
// Pyfa's magazines and rearm rates are keyed by fighter squadron role.
const fittingFighterMagazines = new Map([[2, [12, 4]], [4, [6, 6]], [5, [3, 20]]]);
const fittingFighterDurabilityEffects = new Set([6566, 6669]);

function fittingFlightDurability(stat, modules, eligible, effects) {
  const fitted = attribute => applyFittingDogmaModifiers(stat(attribute),
    fittingUnstackedFlightModifiers(modules, attribute, eligible, effects));
  const shield = fitted(263);
  const armor = fitted(265);
  const hull = fitted(9);
  const recharge = fitted(479) / 1000;
  const signature = stat(552);
  const layers = [shield, armor, hull];
  const resonances = Object.values(fittingHullResonance).map(attributes => Object.values(attributes).map(attribute => stat(attribute)));
  const effective = resonances.map((values, index) => {
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    return layers[index] > 0 && average > 0 ? layers[index] / average : 0;
  });
  const effectiveHp = effective.reduce((sum, hp) => sum + hp, 0);
  return { shield, armor, hull, effectiveHp, shieldEhp: effective[0], shieldResonances: resonances[0],
    recharge, peakRecharge: recharge > 0 ? 2.5 * shield / recharge : 0, signature };
}

function fittingFighterDurability(stat, modules, eligible, hasEffect) {
  const durability = fittingFlightDurability(stat, modules, eligible, fittingFighterDurabilityEffects);
  const { shield, effectiveHp, shieldEhp, shieldResonances, signature } = durability;
  const evasiveResonance = hasEffect(6439) ? shieldResonances.reduce((sum, resonance, index) =>
    sum + resonance * stat(2118 + index), 0) : 0;
  const evasive = hasEffect(6439) ? {
    signature: signature * (1 + stat(2225) / 100),
    effectiveHp: evasiveResonance > 0 ? effectiveHp - shieldEhp + 4 * shield / evasiveResonance : effectiveHp
  } : null;
  return { ...durability, evasive, microwarpSignature: hasEffect(6441) ? signature * (1 + stat(2153) / 100) : null };
}

function fittingFighterDamageRates(attacks, refuel) {
  let dps = 0, volley = 0, unlimitedDps = 0, sortie = Infinity;
  for (const attack of attacks) {
    const rate = attack.volley / attack.cycle;
    dps += rate;
    volley += attack.volley;
    if (attack.magazine) sortie = Math.min(sortie, attack.cycle * attack.magazine.charges);
    else unlimitedDps += rate;
  }
  if (!Number.isFinite(sortie)) return { dps, volley, sustainedDps: dps };

  // Pyfa compares flying without limited ordnance against recalling to rearm the whole squadron.
  let sortieDamage = 0, rearm = refuel;
  for (const attack of attacks) {
    const shots = Math.ceil(sortie / attack.cycle - 1e-9);
    sortieDamage += shots * attack.volley;
    if (attack.magazine) {
      rearm = Math.max(rearm, refuel + Math.max(shots, attack.magazine.charges) * attack.magazine.perCharge);
    }
  }
  return { dps, volley, sustainedDps: Math.max(unlimitedDps, sortieDamage / (sortie + rearm)) };
}

function fittingFighterStats(usage, modules, hullId, rank, enabledBombs = new Set()) {
  const hull = fittingDogma.types[hullId];
  const tubes = hull?.attributes[2216] ?? 0;
  if (!tubes) return null;
  const classes = [[2212, 2217, 'Light'], [2213, 2218, 'Support'], [2214, 2219, 'Heavy']];
  const inventory = [...fittingBayStacks(usage)].map(([name, count]) => ({ name, count, fighter: fittingDogmaType(name) }))
    .filter(({ fighter }) => fighter?.category === 87);
  const squadrons = inventory.flatMap(({ name, count, fighter }) => {
    const role = classes.find(([attribute]) => fighter.attributes[attribute] > 0);
    if (!role || !(hull.attributes[role[1]] > 0)) return [];
    const size = Math.min(count, fighter.attributes[2215]);
    if (!(size > 0)) return [];
    const required = fittingRequiredSkills(fighter);
    const eligible = rule => rule.func === 'OwnerRequiredSkillModifier' && required.includes(rule.skillTypeID);
    const bonusRank = effect => {
      const skill = fittingFighterHullSkills.get(effect);
      return skill ? rank(skill) : 1;
    };
    const stat = fittingFlightStatCalculator(fighter, hull, modules,
      [3442, 23618, ...fittingDroneApplicationSkills, ...required], rank, eligible, bonusRank);
    const hasEffect = id => fighter.effects.some(([effect]) => effect === id);
    const refuel = stat(2426) / 1000;
    const [charges, perCharge] = fittingFighterMagazines.get(stat(2270)) ?? [0, 0];
    const magazine = charges ? { charges, perCharge, fullRearm: refuel + charges * perCharge } : null;
    const speed = extra => stat(37, fittingFighterSpeedEffects, extra) *
      applyFittingDogmaModifiers(1, fittingStackedFlightModifiers(modules, 37, eligible, fittingFighterSupportEffects));
    const propulsion = fittingFighterPropulsion.filter(([id]) => hasEffect(id))
      .map(([, bonus, duration, label]) => ({ label, speed: speed([stat(bonus)]), cycle: stat(duration) / 1000 }));
    const support = fittingFighterElectronicWarfare.filter(([id]) => hasEffect(id))
      .map(([, label, optimal, falloff, duration, strengths]) => ({
        label, optimal: stat(optimal), falloff: stat(falloff), cycle: stat(duration) / 1000,
        strengths: strengths.map(([unit, attribute]) => ({ unit, amount: stat(attribute) }))
      }));
    const attacks = fittingFighterAttacks.flatMap(([multiplier, firstDamage, duration, optimal, falloff, label]) => {
      const damage = [0, 1, 2, 3].reduce((sum, offset) => sum + (fighter.attributes[firstDamage + offset] ?? 0), 0);
      if (!(damage > 0 && fighter.attributes[duration] > 0)) return [];
      const volley = size * damage * stat(multiplier, fittingFighterDamageEffects);
      const cycle = stat(duration, fittingFighterSupportEffects) / 1000;
      return [{ label, volley, cycle, magazine: multiplier === 2130 ? magazine : null,
        optimal: stat(optimal, fittingFighterRangeEffects),
        falloff: stat(falloff, fittingFighterRangeEffects) }];
    });
    const bombType = hasEffect(6485) ? fittingDogma.types[stat(2324)] : null;
    const bomb = bombType ? { ...fittingBombPayload(bombType), name: bombType.name,
      cycle: stat(2349) / 1000, magazine, enabled: enabledBombs.has(name) } : null;
    const activeAttacks = bomb?.enabled && bomb.cycle > 0
      ? [...attacks, { ...bomb, volley: size * bomb.damage }] : attacks;
    const kamikaze = hasEffect(6554) ? {
      damage: [2325, 2326, 2327, 2328].map(attribute => stat(attribute)),
      range: stat(2330), signature: stat(2329)
    } : null;
    return [{ name, size, available: count, role: role[2], maxSize: fighter.attributes[2215],
      speed: speed(), orbit: stat(2223), lockRange: stat(76), propulsion, support, attacks, refuel, bomb, kamikaze,
      durability: fittingFighterDurability(stat, modules, eligible, hasEffect),
      jump: hasEffect(6442) ? { distance: stat(2154), cycle: stat(2155) / 1000 } : null,
      ...fittingFighterDamageRates(activeAttacks, refuel) }];
  });
  const limits = new Map(classes.map(([, attribute, role]) => [role, hull.attributes[attribute] ?? 0]));
  return { tubes, limits, squadrons, onboard: inventory.reduce((sum, item) => sum + item.count, 0) };
}

function fittingFighterSelectionLimit(squadron, tubesAvailable, roleSlotsAvailable) {
  return Math.min(Math.ceil(squadron.available / squadron.maxSize), tubesAvailable, roleSlotsAvailable);
}

function fittingMixedFighterFlight({ tubes, limits, squadrons }, quantities) {
  const selected = new Map();
  const usedByRole = new Map();
  let active = 0, selectedFighters = 0, dps = 0, volley = 0, sustainedDps = 0;
  for (const squadron of squadrons) {
    const { name, available, role, size, maxSize } = squadron;
    const used = usedByRole.get(role) ?? 0;
    const count = Math.min(Math.max(0, Math.floor(quantities.get(name) || 0)),
      fittingFighterSelectionLimit(squadron, tubes - active, limits.get(role) - used));
    const fighters = Math.min(available, count * maxSize);
    selected.set(name, count);
    usedByRole.set(role, used + count);
    active += count;
    selectedFighters += fighters;
    const fraction = fighters / size;
    dps += squadron.dps * fraction;
    sustainedDps += squadron.sustainedDps * fraction;
    volley += squadron.volley * fraction;
  }
  return { selected, usedByRole, active, selectedFighters, dps, volley, sustainedDps };
}

function fittingDroneControlRange(hull, modules, rank) {
  const itemModifier = rule => rule.func === 'ItemModifier';
  const skills = [3437, 23566].flatMap(id => {
    const skill = fittingDogma.types[id];
    return fittingDroneModifiers(skill, 458, itemModifier, () => rank(skill.name.toLowerCase()));
  });
  const fitted = modules.flatMap(({ name, count }) =>
    fittingDroneModifiers(fittingDogmaType(name), 458, itemModifier).map(rule => ({ ...rule, count })));
  const bonuses = fittingDroneModifiers(hull, 458, itemModifier, effect => fittingDroneHullRank(effect, rank));
  return applyFittingDogmaModifiers(fittingDogma.attributes[458].defaultValue, [...skills, ...fitted, ...bonuses]) / 1000;
}

const fittingDroneUtilityEffects = new Map([
  [6690, [[20, 'Velocity']]],
  [6691, [[97, 'Capacitor drained', ' GJ']]],
  [6692, [[554, 'Signature radius']]],
  [6693, [[309, 'Targeting range'], [566, 'Scan resolution']]],
  [6694, [[351, 'Turret optimal'], [349, 'Turret falloff'], [767, 'Turret tracking']]]
]);

function fittingDroneFlights(usage, modules, hullId, rank, hasPilot) {
  const hull = fittingDogma.types[hullId];
  const hullRank = effect => fittingDroneHullRank(effect, rank);
  const droneLimit = applyFittingDogmaModifiers(hasPilot ? rank('drones') : 5,
    fittingDroneModifiers(hull, 352, rule => rule.func === 'ItemModifier', hullRank));
  const bandwidth = fittingDroneBandwidth(hullId, modules);
  const activeCores = modules.filter(({ name, activeCount }) => activeCount > 0 &&
    fittingDogmaType(name)?.effects.some(([id]) => fittingDroneCoreEffects.has(id)))
    .map(module => ({ ...module, count: module.activeCount }));
  const subsystems = fittingSubsystemSources(modules, hullId, rank)
    .filter(({ type, level }) => level > 0 && type.effects.some(([id]) => fittingDroneSubsystemEffects.has(id)));
  const flights = [...fittingBayStacks(usage)].flatMap(([name, count]) => {
    const drone = fittingDogmaType(name);
    const cost = drone?.attributes[1272];
    if (!(cost > 0) || drone.category !== 18) return [];
    const required = fittingRequiredSkills(drone);
    if (hasPilot && required.some((id, index) => id && rank(fittingDogma.types[id]?.name.toLowerCase()) <
      drone.attributes[fittingDroneSkillLevelAttributes[index]])) return [];
    const active = Math.min(count, droneLimit, Math.floor(bandwidth / cost));
    if (!(active > 0)) return [];

    const ownerModifier = rule => rule.func === 'OwnerRequiredSkillModifier' && required.includes(rule.skillTypeID);
    const miningDrone = drone.effects.some(([id]) => id === 17);
    const repair = drone.group === 640 && [[68, 'Shield'], [84, 'Armor'], [83, 'Hull']]
      .find(([attribute]) => drone.attributes[attribute] > 0);
    const skills = [23618, ...fittingDroneApplicationSkills];
    if (miningDrone) skills.push(...fittingMiningDroneSkills);
    if (repair) skills.push(3439);
    const stat = fittingFlightStatCalculator(drone, hull, modules,
      skills, rank, ownerModifier, hullRank, attribute => [
        ...subsystems.flatMap(({ type, level }) => fittingDroneModifiers(type, attribute,
          (rule, id) => fittingDroneSubsystemEffects.has(id) && ownerModifier(rule),
          () => level)),
        ...fittingUnstackedFlightModifiers(activeCores, attribute, ownerModifier, fittingDroneCoreEffects)
      ]);
    const flight = () => ({ name, active, dps: 0, bandwidth: cost, speed: stat(37, fittingDroneSpeedEffects),
      durability: fittingFlightDurability(stat, modules, ownerModifier, fittingDroneDurabilityEffects) });
    if (miningDrone) {
      const miningStat = attribute => applyFittingDogmaModifiers(stat(attribute),
        fittingUnstackedFlightModifiers(modules, attribute, ownerModifier, fittingMiningDroneRigEffects));
      const cycle = miningStat(73) / 1000;
      const yieldPerCycle = miningStat(77);
      if (!(cycle > 0 && yieldPerCycle > 0)) return [];
      const resource = required.includes(43702) ? 'Ice' : 'Ore';
      return [{ ...flight(),
        mining: { resource, yieldPerCycle, cycle, rate: active * yieldPerCycle * 60 / cycle } }];
    }
    if (repair) {
      const [attribute, layer] = repair;
      const rate = stat(attribute) * active / (stat(73) / 1000);
      return [{ ...flight(), repairs: { [layer]: rate }, optimal: stat(54, fittingDroneRangeEffects) }];
    }

    const utilityEffect = drone.effects.find(([id]) => fittingDroneUtilityEffects.has(id))?.[0];
    const neutralizer = utilityEffect === 6691;
    const utility = utilityEffect ? {
      cycle: stat(neutralizer ? 942 : 73) / 1000,
      optimal: neutralizer ? stat(98, fittingDroneRangeEffects) : undefined,
      effects: fittingDroneUtilityEffects.get(utilityEffect).map(([attribute, label, unit = '%']) =>
        ({ label, value: stat(attribute), unit }))
    } : undefined;
    if (!drone.effects.some(([id, isDefault]) => id === 10 && isDefault)) {
      if (!utility) return [];
      return [{ ...flight(), optimal: utility.optimal ?? stat(54, fittingDroneRangeEffects), utility }];
    }
    const cycle = drone.attributes[51] / 1000;
    const damage = fittingDamageAttributes.reduce((total, attribute) => total +
      applyFittingDogmaModifiers(drone.attributes[attribute] ?? 0, fittingDroneModifiers(hull, attribute, ownerModifier, hullRank)), 0);
    if (!(cycle > 0 && damage > 0)) return [];

    const damageSkills = required.map(id => fittingDogma.types[id]).flatMap(skill =>
      skill?.effects.some(([id]) => id === 1730)
        ? [{ operation: 6, amount: skill.attributes[292] * rank(skill.name.toLowerCase()), count: 1 }] : []);
    // Preserve the light-drone damage scaling for the civilian Hobgoblin.
    if (name.toLowerCase() === 'civilian hobgoblin') {
      const skill = fittingDogma.types[24241];
      damageSkills.push({ operation: 6, amount: skill.attributes[292] * rank(skill.name.toLowerCase()), count: 1 });
    }
    const interfacing = fittingDroneModifiers(fittingDogma.types[3442], 64, ownerModifier, () => rank('drone interfacing'));
    const hybrid = drone.group === 5239
      ? fittingDroneModifiers(fittingDogma.types[97263], 64, ownerModifier, () => rank('hybrid drone specialization')) : [];
    const amplifiers = fittingStackedFlightModifiers(modules, 64, ownerModifier, fittingDroneDamageEffects);
    const multiplier = applyFittingDogmaModifiers(stat(64),
      [...damageSkills, ...interfacing, ...hybrid, ...amplifiers]);
    const volley = active * damage * multiplier;
    return [{ ...flight(), dps: volley / cycle, volley, utility, optimal: stat(54, fittingDroneRangeEffects),
      falloff: stat(158, fittingDroneRangeEffects), tracking: stat(160, fittingDroneRangeEffects) }];
  }).sort((a, b) => b.dps - a.dps);
  return { flights, bandwidth, droneLimit };
}

function fittingDps(usage, modules, inventory, ship, rank, hasPilot, implantIds = [], tacticalMode) {
  let weapon = 0, maxSpooledWeapon = 0, longestSpool = 0, sustainedWeapon = 0, volley = 0, incomplete = false;
  const hull = fittingDogma.types[ship?.typeId];
  const recordDamage = (damage, duration, reloadPerCycle = 0, spoolCap = 0, spoolStep = 0) => {
    volley += damage;
    weapon += damage / duration;
    sustainedWeapon += damage / (duration + reloadPerCycle);
    maxSpooledWeapon += damage * (1 + spoolCap) / duration;
    if (spoolStep > 0) longestSpool = Math.max(longestSpool, Math.ceil(spoolCap / spoolStep) * duration);
  };
  for (const module of modules) {
    const { name, attributes, hardpoint, charge, activeCount } = module;
    if (!activeCount) continue;
    const type = fittingDogmaType(name);
    const chargeType = fittingLoadedCharge(type, charge);
    const bomb = fittingBombStats(hull, type, chargeType, rank);
    if (bomb) {
      recordDamage(bomb.damage * activeCount, bomb.cycle);
      continue;
    }
    if (type?.group === 72) {
      const cycle = fittingDogmaCycle(name);
      const damage = fittingDamage(type);
      for (const { count, heated } of fittingSplitHeat(module, activeCount)) {
        const { duration } = fittingDogmaCycleModifiers(name, cycle, modules, rank, ship, heated, implantIds, tacticalMode);
        recordDamage(damage * count, duration);
      }
      continue;
    }
    if (!hardpoint) continue;
    const cycle = type?.attributes[51] / 1000;
    const damageSource = chargeType ?? type;
    const baseDamage = fittingDamage(damageSource);
    const multiplier = type?.attributes[64] ?? 1;
    if (!(cycle > 0 && baseDamage > 0)) { incomplete ||= Boolean(charge); continue; }
    const vorton = type.effects.some(([id]) => id === 8037);
    const turret = !type.effects.some(([id]) => id === 101);
    const chargeRequirements = fittingRequiredSkills(chargeType).filter(Boolean);
    const primarySkill = turret ? fittingDogma.types[type?.attributes[182]] : chargeRequirements
      .map(id => fittingDogma.types[id]).find(skill => skill?.effects.some(([id]) => id === 152));
    const primaryDamage = primarySkill?.effects.some(([id]) => id === 152)
      ? 1 + (primarySkill.attributes[292] ?? 0) / 100 * rank(primarySkill.name.toLowerCase()) : 1;
    const requirements = fittingRequiredSkills(type).filter(Boolean);
    const specialization = turret ? requirements.reduce((factor, id) => {
      const skill = fittingDogma.types[id];
      const modifier = skill?.effects.flatMap(([effect]) => fittingDogma.effects[effect].modifierInfo ?? [])
        .find(rule => rule.domain === 'shipID' && rule.func === 'LocationRequiredSkillModifier' &&
          rule.modifiedAttributeID === 64 && rule.operation === 6 && rule.skillTypeID === id);
      return modifier && skill !== primarySkill
        ? factor * (1 + skill.attributes[modifier.modifyingAttributeID] / 100 * rank(skill.name.toLowerCase())) : factor;
    }, 1) : 1;
    const modifiers = fittingWeaponFitModifiers(type, modules, rank, ship?.typeId, chargeType);
    const hullMultiplier = attribute => applyFittingDogmaModifiers(1,
      modifiers.filter(rule => rule.modifiedAttributeID === attribute));
    const modifiedDamage = turret ? baseDamage : fittingDamage(damageSource, attribute =>
      hullMultiplier(attribute) * fittingTacticalMultiplier(tacticalMode, attribute, chargeRequirements));
    const damageSkill = vorton ? 1 + .03 * rank('vorton power amplification') : turret ? 1 + .03 * rank('surgical strike') : 1 + .02 * rank('warhead upgrades');
    const shot = modifiedDamage * multiplier * damageSkill * primaryDamage * specialization * hullMultiplier(64) *
      fittingStackedWeaponMultiplier(type, modules, fittingWeaponDamageEffects, turret ? 64 : 212) * fittingTacticalMultiplier(tacticalMode, 64, requirements) *
      applyFittingDogmaModifiers(1, fittingWeaponHardwirings(implantIds, requirements, 64));
    const magazine = chargeType?.attributes[786] === undefined
      ? fittingChargeMagazine(type, { charge, chargeVolume: inventory.get(charge)?.[3], attributes }) : null;
    const reloadPerCycle = magazine ? magazine.reload * hullMultiplier(1795) / magazine.cycles : 0;
    const spooling = type.effects.some(([id]) => id === 6995);
    const spoolCap = spooling ? type.attributes[2734] * hullMultiplier(2734) : 0;
    const spoolStep = spooling ? type.attributes[2733] : 0;
    for (const { count, heated } of fittingSplitHeat(module, activeCount)) {
      const combinedShot = count * (heated ? applyFittingDogmaModifiers(shot, fittingHeatModifiers(name, 64)) : shot);
      const duration = fittingWeaponDuration(type, cycle, modules, rank, implantIds, modifiers, heated);
      recordDamage(combinedShot, duration, reloadPerCycle, spoolCap, spoolStep);
    }
  }
  return { weapon, maxSpooledWeapon, longestSpool, sustainedWeapon, volley, incomplete,
    ...fittingDroneFlights(usage, modules, ship?.typeId, rank, hasPilot) };
}

function fittingMixedDroneFlight({ flights, bandwidth, droneLimit }, quantities) {
  const selected = new Map();
  const repairs = {};
  const miningRates = {};
  let active = 0;
  let used = 0;
  let dps = 0;
  let volley = 0;
  for (const flight of flights) {
    const count = Math.min(quantities.get(flight.name) ?? 0, flight.active,
      droneLimit - active, Math.floor((bandwidth - used) / flight.bandwidth));
    selected.set(flight.name, count);
    active += count;
    used += count * flight.bandwidth;
    dps += count * flight.dps / flight.active;
    volley += count * (flight.volley ?? 0) / flight.active;
    for (const [layer, rate] of Object.entries(flight.repairs ?? {})) repairs[layer] = (repairs[layer] ?? 0) + count * rate / flight.active;
    if (count > 0 && flight.mining) {
      const { resource, rate } = flight.mining;
      miningRates[resource] = (miningRates[resource] ?? 0) + count * rate / flight.active;
    }
  }
  return { active, used, dps, volley, selected, repairs, miningRates };
}

const fittingResistanceEffects = new Set([2041, 2052, 2792, 2795, 5230, 5231]);
const fittingDamageControlEffect = 2302;
let fittingControlResonanceAttributes;
const fittingCompensationSkills = {
  Shield: { em: 12365, thermal: 11566, kinetic: 12366, explosive: 12367 },
  Armor: { em: 22806, thermal: 22809, kinetic: 22808, explosive: 22807 }
};
const fittingHullResistanceSkills = new Map([
  ['amarr cruiser', 958, 959, 960, 961, 4640],
  ['amarr frigate', 1804, 1805, 1806, 1807, 5650],
  ['caldari cruiser', 1812, 1813, 1814, 1815, 12176],
  ['caldari frigate', 1816, 1817, 1819, 1820, 12179],
  ['amarr battleship', 2465],
  ['caldari battleship', 2602, 2603, 2604, 2605, 12184],
  ['assault frigates', 3241, 3242, 3243, 3244],
  ['minmatar cruiser', 3335, 3336, 3339, 3340, 11412],
  [null, 4994, 4995, 4996, 4997, 5008, 5009, 5011, 5012], // Hull role bonuses have no skill rank.
  ['amarr battlecruiser', 5322, 5323, 5324, 5325, 12529],
  ['caldari battlecruiser', 5335, 5336, 5337, 5338, 11745, 11746, 11747, 11748],
  ['interceptors', 5657], ['interdictors', 5695], ['transport ships', 5881, 5888],
  ['expedition frigates', 6195],
  ['minmatar destroyer', 6318, 6319, 6320, 6321],
  ['caldari destroyer', 6330, 6331, 6332, 6333, 11938, 11939, 11940, 11941],
  ['amarr destroyer', 6335, 6336, 6337, 6338], ['gallente destroyer', 6340, 6341, 6342, 6343],
  ['amarr dreadnought', 6502], ['caldari dreadnought', 6505], ['gallente dreadnought', 11707],
  ['amarr carrier', 6527, 6599, 6621], ['caldari carrier', 6546, 6600, 6622], ['caldari titan', 6983],
  ['flag cruisers', 7046],
  ['precursor battlecruiser', 7158, 7159, 7160, 7161], ['precursor frigate', 7204, 7205, 7206, 7207],
  ['precursor dreadnought', 7239],
  ['edencom frigate', 8047], ['edencom cruiser', 8052],
  ['minmatar battlecruiser', 8068], ['gallente battlecruiser', 8072],
  ['black ops', 8157], ['exhumers', 8253], ['mining destroyer', 12555]
].flatMap(([skill, ...effects]) => effects.map(id => [id, skill])));

function fittingHullResistanceMultipliers(ship, pilotRanks) {
  const hull = fittingDogma.types[ship?.typeId];
  const modifiers = (hull?.effects ?? []).flatMap(([id]) => {
    const skill = fittingHullResistanceSkills.get(id);
    if (skill === undefined) return [];
    const rank = skill === null ? 1 : pilotRanks?.get(skill) ?? pilotRanks?.get(skill.replace(/s$/, '')) ?? 0;
    if (!rank) return [];
    return (fittingDogma.effects[id].modifierInfo ?? [])
      .map(rule => ({ ...rule, amount: hull.attributes[rule.modifyingAttributeID] * rank, count: 1 }))
      .filter(rule => rule.domain === 'shipID' && rule.func === 'ItemModifier' && Number.isFinite(rule.amount));
  });
  // Hull effects grant the same multiplier to all four damage types within each layer.
  return Object.fromEntries(Object.entries(fittingHullResonance).map(([layer, { em }]) =>
    [layer, applyFittingDogmaModifiers(1, modifiers.filter(rule => rule.modifiedAttributeID === em))]));
}

function fittingHeatRules(name) {
  const type = fittingDogmaType(name);
  const attributes = type?.effects.some(([id]) =>
    fittingHeatableRepairEffects.has(id) || fittingProjectedCapacitorEffects.has(id) ||
    id === fittingNosferatuEffect || id === fittingReactiveHardenerEffect || id === 38)
    ? [68, 73, 83, 84] : [20, 51, 54, 64, 984, 985, 986, 987, 349, 351, 767, 547, 596, 847, 848];
  return (type?.effects ?? []).flatMap(([id]) => {
    const effect = fittingDogma.effects[id];
    if (effect.effectCategoryID !== 5) return [];
    return (effect.modifierInfo ?? []).filter(rule => rule.domain === 'itemID' &&
      rule.func === 'ItemModifier' && attributes.includes(rule.modifiedAttributeID))
      .map(rule => ({ ...rule, amount: type.attributes[rule.modifyingAttributeID], count: 1 }))
      .filter(rule => Number.isFinite(rule.amount));
  });
}

function fittedDamageResistance(layer, label, baseText, modules, pilotRanks, hullMultiplier, format, tacticalMode, boosterId, hullId) {
  const match = /^(EM|Thermal|Kinetic|Explosive) resistance$/i.exec(label.trim());
  if (!match) return baseText;

  const type = match[1].toLowerCase();
  const resonanceAttribute = fittingHullResonance[layer]?.[type];
  const resistance = Number.parseFloat(baseText);
  if (!Number.isFinite(resistance) || !resonanceAttribute) return baseText;
  const displayResistance = value => `${Math.ceil(value - 1e-9)}%`;
  const renderResistance = value => {
    format(value);
    const baseNote = value === resistance ? '' : ` (base ${displayResistance(resistance)})`;
    return `${displayResistance(value)}${baseNote}`;
  };
  if (modules.some(module => /^polarized /i.test(module.name))) {
    return renderResistance(0);
  }

  fittingControlResonanceAttributes ??= new Map(fittingDogma.effects[fittingDamageControlEffect].modifierInfo
    .map(({ modifiedAttributeID, modifyingAttributeID }) => [modifiedAttributeID, modifyingAttributeID]));
  const controlAttribute = fittingControlResonanceAttributes.get(resonanceAttribute);
  const compensationSkill = fittingDogma.types[fittingCompensationSkills[layer]?.[type]];
  const compensationRank = pilotRanks?.get(compensationSkill?.name.toLowerCase())
    ?? (layer === 'Armor' && type === 'thermal' ? pilotRanks?.get('thermic armor compensation') : undefined) ?? 0;
  const compensationRules = compensationRank ? compensationSkill.effects.flatMap(([id]) =>
    (fittingDogma.effects[id].modifierInfo ?? []).filter(rule => rule.func === 'LocationGroupModifier')
      .map(rule => ({ ...rule, count: 1, amount: compensationSkill.attributes[rule.modifyingAttributeID] * compensationRank }))) : [];
  const controlBonuses = [];
  const bonuses = [];
  const subsystems = fittingSubsystemSources(modules, hullId, skill => pilotRanks?.get(skill) ?? 0);
  for (const module of modules) {
    const dogma = fittingDogmaType(module.name);
    for (const [id] of dogma?.effects ?? []) {
      if (id === fittingDamageControlEffect || (id === fittingBastionEffect && module.activeCount > 0)) {
        const assaultActive = module.activeCount > 0 && dogma.effects.some(([effect]) => effect === 7012);
        const multiplier = dogma.attributes[assaultActive ? 2746 : controlAttribute];
        if (Number.isFinite(multiplier)) controlBonuses.push(1 - multiplier);
      } else if (id === fittingReactiveHardenerEffect && layer === 'Armor' && module.activeCount > 0) {
        controlBonuses.push(1 - (dogma.attributes[resonanceAttribute] ?? 1));
      } else if (id === fittingHullEnergizerEffect && layer === 'Structure' && module.activeCount > 0) {
        const multiplier = dogma.attributes[controlAttribute];
        if (Number.isFinite(multiplier)) bonuses.push(1 - multiplier);
      }
      if (!fittingResistanceEffects.has(id)) continue;
      const effect = fittingDogma.effects[id];
      const active = effect.effectCategoryID === 1;
      const count = Math.min(active ? module.activeCount : module.count, 12);
      if (!(count > 0)) continue;
      const rule = effect.modifierInfo.find(rule => rule.modifiedAttributeID === resonanceAttribute);
      if (!rule) continue;
      const attribute = rule.modifyingAttributeID;
      const base = fittingSynchronizerAttributes(dogma, modules)[attribute];
      if (!(base < 0)) continue;
      const script = active && fittingLoadedScript(dogma, module.charge);
      const adjusted = applyFittingDogmaModifiers(base, [
        ...fittingChargeModifiers(script, attribute),
        ...compensationRules.filter(rule => rule.groupID === dogma.group && rule.modifiedAttributeID === attribute)
      ]);
      const heatStates = active ? fittingSplitHeat(module, count) : [{ count }];
      const heatModifiers = module.overheatedCount
        ? fittingSubsystemModuleModifiers(subsystems, dogma, fittingHardenerSubsystemHeatEffects) : [];
      for (const { count, heated } of heatStates) {
        const bonus = heated ? applyFittingDogmaModifiers(adjusted, fittingHeatModifiers(module.name, attribute, heatModifiers)) : adjusted;
        bonuses.push(...Array(count).fill(-bonus / 100));
      }
    }
  }
  const booster = fittingDogma.types[boosterId];
  const boosterModifiers = booster?.group === 303 ? booster.effects.filter(([id]) => fittingResistanceBoosterEffects.has(id))
    .flatMap(([id]) => fittingDogma.effects[id].modifierInfo.filter(rule => rule.modifiedAttributeID === resonanceAttribute)
      .map(rule => ({ ...rule, amount: booster.attributes[rule.modifyingAttributeID], count: 1 }))) : [];
  let remaining = applyFittingDogmaModifiers(
    (100 - resistance) * hullMultiplier * fittingTacticalMultiplier(tacticalMode, resonanceAttribute), boosterModifiers);
  for (const group of [controlBonuses, bonuses]) {
    group.sort((a, b) => b - a);
    for (const [index, bonus] of group.entries()) remaining *= 1 - bonus * fittingStackingFactor(index);
  }
  const fitted = 100 - remaining;
  return renderResistance(fitted);
}
