const trainingSkillsById = new Map(evePlanningData.skills.map(
  ([id, name, rank, primary, secondary, requirements]) => [id, { id, name, rank, primary, secondary, requirements }]
));
const trainingSkillsByName = new Map([...trainingSkillsById.values()].map(skill => [skill.name.toLowerCase(), skill]));
const alphaSkillLimits = new Map(evePlanningData.alphaSkillLimits);
const trainingRateModes = ['auto', 'alpha', 'omega'];
const trainingRateNames = { auto: 'Auto', alpha: 'Alpha', omega: 'Omega' };

function inferQueuedTrainingRate(pilot, now = Date.now()) {
  const active = pilot.queue?.find(entry =>
    Date.parse(entry.startDate) <= now && Date.parse(entry.finishDate) > now);
  if (!active) return null;
  if (pilot.totalSkillPoints > 5_000_000) return 'omega';
  const skill = trainingSkillsById.get(active.id);
  const primary = pilot.attributes?.[skill?.primary];
  const secondary = pilot.attributes?.[skill?.secondary];
  const seconds = (Date.parse(active.finishDate) - Date.parse(active.startDate)) / 1000;
  const points = active.levelEndSp - active.trainingStartSp;
  if (!(seconds > 8 && points > 0 && primary > 0 && secondary > 0)) return null;
  const relativeRate = (points * 60 / seconds) / (primary + secondary / 2);
  if (relativeRate >= .8 && relativeRate <= 1.2) return 'omega';
  if (relativeRate >= .4 && relativeRate <= .6) return 'alpha';
  return null;
}

function inferCloneState(pilot) {
  let alpha = false;
  let omega = false;
  for (const { id, activeRank, trainedRank } of pilot.skills) {
    if (!trainingSkillsById.has(id) || !Number.isInteger(activeRank) || !Number.isInteger(trainedRank)) continue;
    const limit = alphaSkillLimits.get(id) ?? 0;
    if (activeRank > limit) omega = true;
    if (trainedRank > limit && activeRank <= limit) alpha = true;
  }
  return omega ? 'omega' : alpha ? 'alpha' : inferQueuedTrainingRate(pilot);
}

function resolveTrainingRate(mode, pilot) {
  if (mode !== 'auto') return { rate: mode, label: trainingRateNames[mode] };
  const inferred = inferCloneState(pilot);
  if (inferred) return { rate: inferred, label: `Auto · ${trainingRateNames[inferred]} inferred` };
  return { rate: 'omega', label: 'Auto · Omega assumed' };
}

function trainingPlanKey(profileId = activeProfileId) {
  return `eve-training-plan-v1:${profileId}`;
}

function loadTrainingPlan(profileId = activeProfileId) {
  try {
    const data = JSON.parse(localStorage.getItem(trainingPlanKey(profileId)));
    if (Array.isArray(data?.goals)) {
      return {
        goals: data.goals.filter(goal => trainingSkillsById.has(goal?.id) &&
          Number.isInteger(goal.level) && goal.level >= 1 && goal.level <= 5),
        rate: trainingRateModes.includes(data.rate) ? data.rate : 'auto'
      };
    }
  } catch {
    // A missing or unreadable plan starts empty.
  }
  return { goals: [], rate: 'auto' };
}

function saveTrainingPlan(plan, profileId = activeProfileId) {
  if (profileId !== activeProfileId || !activeLinkedProfile()) return false;
  try {
    localStorage.setItem(trainingPlanKey(profileId), JSON.stringify(plan));
    return true;
  } catch {
    showToast('Could not save the training plan.');
    return false;
  }
}

function addTrainingGoals(plan, goals) {
  const next = [...plan.goals];
  const bySkill = new Map();
  next.forEach(({ id, level }, index) => {
    const previous = bySkill.get(id);
    bySkill.set(id, previous ? { index: previous.index, count: previous.count + 1, level: Math.max(level, previous.level) }
      : { index, count: 1, level });
  });
  for (const goal of goals) {
    const previous = bySkill.get(goal.id);
    if (previous?.level >= goal.level) continue;
    if (previous?.count === 1) {
      next[previous.index] = goal;
      previous.level = goal.level;
    } else {
      bySkill.set(goal.id, { index: previous?.index ?? next.length, count: (previous?.count ?? 0) + 1, level: goal.level });
      next.push(goal);
    }
  }
  return { ...plan, goals: next };
}

function sameTrainingGoals(first, second) {
  return first.length === second.length && first.every((goal, index) => goal === second[index]);
}

function requiredTrainingPoints(rank, level) {
  return level > 0 ? Math.ceil(rank * 250 * 2 ** (2.5 * (level - 1))) : 0;
}

function estimateSkillLevelTimes(skill, pilot, rate) {
  const primary = pilot.attributes?.[skill.primary];
  const secondary = pilot.attributes?.[skill.secondary];
  if (!(skill.rank > 0) || !(primary > 0) || !(secondary > 0)) return null;
  const trained = pilot.skills.find(entry => entry.id === skill.id);
  const currentPoints = Math.max(trained?.skillPoints ?? 0, requiredTrainingPoints(skill.rank, trained?.trainedRank ?? 0));
  const pointsPerMinute = (primary + secondary / 2) * (rate === 'alpha' ? 0.5 : 1);
  return [1, 2, 3, 4, 5].map(level =>
    Math.max(0, requiredTrainingPoints(skill.rank, level) - currentPoints) / pointsPerMinute
  );
}

function renderSkillLevelTimes(skillName) {
  const pilot = activeLinkedProfile();
  if (!pilot) return '<p class="subhead">Connect a character to see estimated training times.</p>';
  const skill = trainingSkillsByName.get(skillName.toLowerCase());
  const { rate, label } = resolveTrainingRate(loadTrainingPlan().rate, pilot);
  const times = skill && estimateSkillLevelTimes(skill, pilot, rate);
  if (!times) return '<p class="subhead">Training data or character attributes are unavailable.</p>';
  return `<p class="skill-time-heading">Remaining time <span>${label}</span></p>
    <dl class="skill-detail-attributes skill-level-times">${times.map((minutes, index) =>
      `<div><dt>Level ${masteryLevels[index]}</dt><dd>${minutes === 0 ? 'Trained' : formatTrainingDuration(minutes)}</dd></div>`
    ).join('')}</dl>
    <p class="skill-time-note">Excludes prerequisites and clone limits.</p>`;
}

function calculateTrainingPlan(plan, pilot, trainedSkills = new Map(pilot.skills.map(skill => [skill.id, skill])),
  { includeOrderRows = true } = {}) {
  const { rate, label: rateLabel } = resolveTrainingRate(plan.rate, pilot);
  const trainedLevel = skill => trainedSkills.get(skill.id)?.trainedRank ?? 0;
  const targetLevels = new Map();
  const steps = [];
  const orderRows = [];
  const visiting = new Set();
  const unknown = new Set();

  function addStep(id, level) {
    const skill = trainingSkillsById.get(id);
    if (!skill) {
      unknown.add(id);
      return;
    }
    const current = trainedLevel(skill);
    const previous = targetLevels.get(id) ?? current;
    if (level <= previous || visiting.has(id)) return;
    visiting.add(id);
    for (const [requiredId, requiredLevel] of skill.requirements) addStep(requiredId, requiredLevel);
    visiting.delete(id);
    targetLevels.set(id, level);
    const basePoints = requiredTrainingPoints(skill.rank, previous);
    const existingPoints = trainedSkills.get(id)?.skillPoints ?? 0;
    const remainingPoints = Math.max(0, requiredTrainingPoints(skill.rank, level) - Math.max(basePoints, existingPoints));
    const attributes = pilot.attributes;
    const primary = attributes?.[skill.primary] ?? 20;
    const secondary = attributes?.[skill.secondary] ?? 20;
    const pointsPerMinute = (primary + secondary / 2) * (rate === 'alpha' ? .5 : 1);
    const minutes = skill.rank && skill.primary && skill.secondary && pointsPerMinute > 0
      ? remainingPoints / pointsPerMinute
      : null;
    steps.push({ skill, previous, level, minutes });
  }

  for (const [goalIndex, { id, level }] of plan.goals.entries()) {
    const start = steps.length;
    addStep(id, level);
    if (!includeOrderRows) continue;
    if (steps.length > start) {
      const last = steps.length - 1;
      for (let index = start; index < last; index++) orderRows.push(steps[index]);
      orderRows.push({ ...steps[last], goalIndex });
    } else {
      const skill = trainingSkillsById.get(id);
      if (skill) {
        const previous = trainedLevel(skill);
        orderRows.push({ skill, previous, level, minutes: 0, goalIndex,
          status: previous >= level ? 'Already trained' : 'Covered earlier in this order' });
      }
    }
  }
  return {
    steps,
    orderRows,
    rate,
    rateLabel,
    trainedLevel,
    minutes: steps.reduce((sum, step) => sum + (step.minutes ?? 0), 0),
    incompleteEstimate: unknown.size > 0 || steps.some(step => step.minutes === null)
  };
}

function formatTrainingDuration(minutes) {
  if (!minutes) return '0 min';
  const total = Math.ceil(minutes);
  return [
    [Math.floor(total / 1440), 'd'],
    [Math.floor(total % 1440 / 60), 'h'],
    [total % 60, 'min']
  ].filter(([amount]) => amount).map(([amount, unit]) => `${amount} ${unit}`).join(' ');
}

function addSkillToTrainingPlan(name, level) {
  const skill = trainingSkillsByName.get(name.toLowerCase());
  const pilot = activeLinkedProfile();
  if (!skill || !pilot || !Number.isInteger(level) || level < 1 || level > 5) return;
  const trained = pilot.skills.find(entry => entry.id === skill.id)?.trainedRank ?? 0;
  if (level <= trained) return;
  const plan = loadTrainingPlan();
  const next = addTrainingGoals(plan, [{ id: skill.id, level }]);
  if (sameTrainingGoals(next.goals, plan.goals)) {
    showToast('This level is already in your training order.');
    return;
  }
  if (!saveTrainingPlan(next)) return;
  if (currentRoute?.view === 'skill-training' && trainingReady) renderSkillTraining();
  showToast(`${skill.name} ${masteryLevels[level - 1]} added to Training Order.`);
}

function planShipRequirements(ship) {
  planMissingSkillRequirements(ship.page?.requiredSkills ?? [], 'There are no untrained flight skills to add.');
}

function resolveTrainingGoals(requirements) {
  let hasUnknown = false;
  const goals = [];
  for (const requirement of requirements) {
    const { name, rank } = parseSkillRequirement(typeof requirement === 'string' ? requirement : requirement.name);
    const skill = trainingSkillsByName.get(name.toLowerCase());
    if (!skill && rank) hasUnknown = true;
    if (skill && rank) goals.push({ id: skill.id, level: rank });
  }
  return { goals, hasUnknown };
}

function missingTrainingGoals(requirements, trainedSkills) {
  const { goals, hasUnknown } = resolveTrainingGoals(requirements);
  return { goals: goals.filter(({ id, level }) => (trainedSkills.get(id)?.trainedRank ?? 0) < level), hasUnknown };
}

function estimateMissingSkillRequirements(requirements) {
  const pilot = activeLinkedProfile();
  if (!pilot) return '';
  const trainedSkills = new Map(pilot.skills.map(skill => [skill.id, skill]));
  const { goals, hasUnknown } = missingTrainingGoals(requirements, trainedSkills);
  const { rate } = loadTrainingPlan();
  const estimate = calculateTrainingPlan(addTrainingGoals({ goals: [], rate }, goals), pilot, trainedSkills,
    { includeOrderRows: false });
  if (!estimate.steps.some(step => step.minutes !== null)) return 'Estimate unavailable';
  const duration = formatTrainingDuration(estimate.minutes);
  return hasUnknown || estimate.incompleteEstimate ? `Partial estimate ${duration}` : duration;
}

function planMissingSkillRequirements(requirements, completeMessage) {
  const pilot = activeLinkedProfile();
  if (!pilot) return;
  const plan = loadTrainingPlan();
  const { goals } = missingTrainingGoals(requirements, new Map(pilot.skills.map(skill => [skill.id, skill])));
  if (!goals.length) {
    showToast(completeMessage);
    return;
  }
  if (saveTrainingPlan(addTrainingGoals(plan, goals))) showDatabase('skill-training');
}
