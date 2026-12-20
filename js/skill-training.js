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

function isPendingTrainingEntry(entry, progress) {
  return !(entry.rank <= (progress.get(entry.id)?.trainedRank ?? 0));
}

function queueGoalsToCopy(plan, queue, trainedLevel) {
  const plannedLevels = new Set(plan.goals.map(({ id, level }) => `${id}:${level}`));
  return queue.flatMap(({ id, rank }) => {
    const skill = trainingSkillsById.get(id);
    const key = `${id}:${rank}`;
    if (!skill || !Number.isInteger(rank) || rank < 1 || rank > 5 || rank <= trainedLevel(skill) ||
        plannedLevels.has(key)) return [];
    plannedLevels.add(key);
    return [{ id, level: rank }];
  });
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

function formatEveTrainingOrder(steps) {
  return steps.flatMap(({ skill, previous, level }) =>
    Array.from({ length: level - previous }, (_, index) => `${skill.name} ${previous + index + 1}`)
  ).join('\n');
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

function trainingOrderSummary({ steps, minutes, incompleteEstimate, rate, rateLabel }) {
  const speed = `${rateLabel} · ${rate === 'alpha' ? 'Half speed' : 'Full speed'}`;
  if (incompleteEstimate && !steps.some(step => step.minutes !== null)) {
    return `${speed} · Estimate unavailable`;
  }
  if (!steps.length) return speed;
  const label = incompleteEstimate ? 'Partial estimate' : 'Estimated total';
  return `${speed} · ${label} ${formatTrainingDuration(minutes)}`;
}

function renderTrainingSkill(skill, level, learnedRank, status) {
  const name = escapeHtml(skill.name);
  return `${renderSkillDiodes(level, learnedRank)}
    <div class="training-skill">
      <button class="ship-reference" type="button" data-skill-reference="${name}" ${skillDetailsTriggerAttributes}>${name} ${masteryLevels[level - 1]}</button>
      <small>${status}</small>
    </div>`;
}

function renderTrainingRows(plan, orderRows) {
  return orderRows.map(step => {
    const { goalIndex } = step;
    const editable = goalIndex !== undefined;
    const moveable = plan.goals.length > 1;
    const startingLevel = step.previous ? `From level ${masteryLevels[step.previous - 1]}` : 'From untrained';
    return `<li${editable ? ` data-training-goal="${goalIndex}"` : ''}>
    ${renderTrainingSkill(step.skill, step.level, step.previous,
      step.status ?? (editable ? startingLevel : `Prerequisite · ${startingLevel}`))}
    <span class="training-duration">${step.minutes === null ? 'Estimate unavailable' : formatTrainingDuration(step.minutes)}</span>
    ${editable ? `<div class="training-goal-actions">
      ${moveable ? '<span class="training-goal-handle" draggable="true" title="Drag to reorder" aria-hidden="true">⠿</span>' : ''}
      <button class="quiet-button" type="button" data-goal-action="up" aria-label="Move goal up"${goalIndex === 0 ? ' disabled' : ''}>↑</button>
      <button class="quiet-button" type="button" data-goal-action="down" aria-label="Move goal down"${goalIndex === plan.goals.length - 1 ? ' disabled' : ''}>↓</button>
      <button class="text-button" type="button" data-goal-action="remove">Remove</button>
    </div>` : ''}
  </li>`;
  });
}

function renderTrainingSteps(rows, incompleteEstimate) {
  if (rows.length) return `<ol class="training-list training-steps" role="list">${rows.join('')}</ol>`;
  const message = incompleteEstimate ? 'Some prerequisites are unavailable.' :
    'Add skills from Skills or Mastery to build your training order.';
  return `<p class="subhead">${message}</p>`;
}

function renderTrainingQueue(queue, pending, progress, now, showActive = true) {
  if (!pending.length) return '<p class="subhead">No upcoming training in the last synced queue.</p>';
  const visible = new Set(pending);
  const [next] = pending;
  const active = showActive && Date.parse(next.finishDate) > now &&
    (!next.startDate || Date.parse(next.startDate) <= now) ? next : null;
  return `<ol class="training-list training-queue" role="list">${queue.map((skill, index) => {
    if (!visible.has(skill)) return '';
    const level = masteryLevels[skill.rank - 1] ?? skill.rank;
    const finish = new Date(skill.finishDate);
    const hasFinish = Boolean(skill.finishDate) && Number.isFinite(finish.valueOf());
    const training = skill === active;
    const learnedRank = progress.get(skill.id)?.trainedRank ?? 0;
    const start = training ? now : Date.parse(skill.startDate ?? queue[index - 1]?.finishDate);
    const duration = hasFinish && Number.isFinite(start) && start <= finish
      ? `${formatTrainingDuration((finish - start) / 60000)}${training ? ' left' : ''}`
      : '';
    const unconfirmed = hasFinish && finish <= now;
    const timing = hasFinish
      ? `${unconfirmed ? '<span class="training-queue-unconfirmed">Completion unconfirmed</span>' : ''}<span class="sr-only">${unconfirmed ? 'Last projected finish ' : 'Projected finish '}</span><time datetime="${finish.toISOString()}">${escapeHtml(finish.toLocaleString())}</time>`
      : 'Queued';
    return `<li${training ? ' aria-current="step"' : ''}>
      ${renderSkillDiodes(skill.rank, learnedRank)}
      <div class="training-skill training-queue-skill">
        <strong>${escapeHtml(`${skill.name ?? `Skill ${skill.id}`} ${level}`)}</strong>
        ${training ? '<span class="training-queue-active">Training</span>' : ''}
      </div>
      <span class="training-duration">${duration}</span>
      <div class="training-queue-finish">${timing}</div>
    </li>`;
  }).join('')}</ol>`;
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
  if (currentRoute?.view === 'skill-training') renderSkillTraining();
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

// EVE University lists these support skills.
const magic14Skills = [
  'CPU Management', 'Power Grid Management', 'Capacitor Management', 'Capacitor Systems Operation',
  'Mechanics', 'Hull Upgrades', 'Shield Management', 'Shield Operation', 'Long Range Targeting',
  'Signature Analysis', 'Navigation', 'Evasive Maneuvering', 'Warp Drive Operation', 'Spaceship Command'
];

const corePlanDescriptions = [
  [6, 'Starter frigates, Coercer, Algos, and fitting skills.'],
  [30, 'Frigates, cruisers, mining frigates, and core fitting skills.'],
  [60, 'Ferox, mining destroyers, medium weapons, drones, and armor tanking.'],
  [90, 'Drone and weapon support, shield skills, navigation, and ship handling.']
];

// Highest target levels from the EVE University corporation's in-game plans.
// Earlier reference: EVE University Wiki revision 230337 (CC BY-SA 4.0).
// https://kurultaysc.com/en/guide/eve/e-uni-core-skill-plans
const corePlanGoals = {
  6: [
    'Spaceship Command I',
    'Amarr Frigate III',
    'Small Energy Turret III',
    'Repair Systems II',
    'Amarr Destroyer I',
    'Caldari Frigate II',
    'Small Hybrid Turret II',
    'Science III',
    'Astrometric Rangefinding II',
    'Gallente Frigate III',
    'Gallente Destroyer I',
    'Power Grid Management III',
    'Capacitor Emission Systems I',
    'Light Drone Operation I',
    'Missile Launcher Operation II',
    'Light Missiles I',
    'Drones IV',
    'Controlled Bursts II',
    'Gunnery IV',
    'Trajectory Analysis II',
    'Surgical Strike I',
    'Evasive Maneuvering II',
    'Navigation III',
    'Afterburner III',
    'High Speed Maneuvering II',
    'Acceleration Control II',
    'Mechanics III',
    'Armor Layering I',
    'Shield Operation II',
    'Shield Management II'
  ],
  30: [
    'Spaceship Command II',
    'Amarr Frigate III',
    'Caldari Frigate III',
    'Minmatar Frigate III',
    'Gunnery III',
    'Small Energy Turret III',
    'Small Projectile Turret III',
    'Missile Launcher Operation III',
    'Rockets III',
    'Light Missiles III',
    'Drones III',
    'Light Drone Operation I',
    'Mechanics III',
    'Repair Systems III',
    'Power Grid Management IV',
    'Shield Operation II',
    'Science IV',
    'Capacitor Emission Systems II',
    'Missile Bombardment I',
    'CPU Management III',
    'Sensor Linking I',
    'Target Painting I',
    'Weapon Disruption I',
    'Mining III',
    'Mining Upgrades I',
    'Industry III',
    'Mining Frigate II',
    'Astrometric Rangefinding II',
    'Gallente Frigate III',
    'Gallente Destroyer III',
    'Medium Drone Operation I',
    'Remote Armor Repair Systems III',
    'Energy Pulse Weapons I',
    'Energy Grid Upgrades III',
    'Amarr Destroyer III',
    'Amarr Cruiser I',
    'Medium Energy Turret I',
    'Caldari Destroyer III',
    'Caldari Cruiser I',
    'Heavy Assault Missiles I',
    'Heavy Missiles I',
    'Small Hybrid Turret III',
    'Gallente Cruiser I',
    'Medium Hybrid Turret I',
    'Minmatar Destroyer III',
    'Minmatar Cruiser I',
    'Medium Projectile Turret I',
    'Shield Emission Systems III',
    'Infomorph Psychology I',
    'Cybernetics III',
    'Capacitor Management III',
    'Thermodynamics III',
    'Shield Upgrades IV',
    'Weapon Upgrades IV',
    'Advanced Weapon Upgrades III',
    'Hull Upgrades IV',
    'Navigation II',
    'Propulsion Jamming III',
    'Warp Drive Operation III',
    'Long Range Targeting III'
  ],
  60: [
    'Spaceship Command III',
    'Amarr Frigate III',
    'Caldari Frigate III',
    'Minmatar Frigate III',
    'Gunnery III',
    'Small Energy Turret III',
    'Small Projectile Turret III',
    'Missile Launcher Operation III',
    'Rockets III',
    'Light Missiles III',
    'Drones V',
    'Light Drone Operation III',
    'Mechanics III',
    'Repair Systems III',
    'Power Grid Management IV',
    'Shield Operation II',
    'Science IV',
    'Capacitor Emission Systems II',
    'Missile Bombardment II',
    'CPU Management III',
    'Sensor Linking I',
    'Target Painting I',
    'Weapon Disruption I',
    'Mining IV',
    'Mining Upgrades I',
    'Industry III',
    'Mining Frigate III',
    'Mining Destroyer II',
    'Astrometric Rangefinding II',
    'Gallente Frigate III',
    'Gallente Destroyer III',
    'Medium Drone Operation II',
    'Remote Armor Repair Systems III',
    'Energy Pulse Weapons I',
    'Energy Grid Upgrades III',
    'Amarr Destroyer III',
    'Amarr Cruiser III',
    'Medium Energy Turret II',
    'Caldari Destroyer III',
    'Caldari Cruiser III',
    'Heavy Assault Missiles II',
    'Heavy Missiles II',
    'Small Hybrid Turret III',
    'Gallente Cruiser III',
    'Medium Hybrid Turret III',
    'Minmatar Destroyer III',
    'Minmatar Cruiser III',
    'Medium Projectile Turret II',
    'Shield Emission Systems III',
    'Infomorph Psychology I',
    'Cybernetics III',
    'Capacitor Management III',
    'Thermodynamics III',
    'Shield Upgrades IV',
    'Weapon Upgrades IV',
    'Navigation I',
    'Warp Drive Operation III',
    'Target Management IV',
    'Long Range Targeting III',
    'Advanced Weapon Upgrades III',
    'Hull Upgrades IV',
    'Caldari Battlecruiser I',
    'Drone Avionics III',
    'Tactical Shield Manipulation IV',
    'Drone Durability II',
    'Drone Navigation II',
    'Rapid Launch II',
    'Missile Projection II',
    'Target Navigation Prediction II',
    'Explosive Armor Compensation II',
    'Kinetic Armor Compensation II',
    'Thermal Armor Compensation II',
    'EM Armor Compensation II'
  ],
  90: [
    'Spaceship Command IV',
    'Amarr Frigate III',
    'Caldari Frigate III',
    'Minmatar Frigate III',
    'Gunnery IV',
    'Small Energy Turret III',
    'Small Projectile Turret III',
    'Missile Launcher Operation III',
    'Rockets III',
    'Light Missiles III',
    'Drones V',
    'Light Drone Operation III',
    'Mechanics III',
    'Repair Systems III',
    'Power Grid Management IV',
    'Shield Operation III',
    'Science IV',
    'Capacitor Emission Systems II',
    'Missile Bombardment III',
    'CPU Management III',
    'Sensor Linking I',
    'Target Painting I',
    'Weapon Disruption I',
    'Mining III',
    'Mining Upgrades I',
    'Astrometric Rangefinding II',
    'Gallente Frigate III',
    'Gallente Destroyer III',
    'Medium Drone Operation III',
    'Remote Armor Repair Systems III',
    'Energy Pulse Weapons I',
    'Energy Grid Upgrades III',
    'Amarr Destroyer III',
    'Amarr Cruiser III',
    'Medium Energy Turret III',
    'Caldari Destroyer III',
    'Caldari Cruiser III',
    'Heavy Assault Missiles III',
    'Heavy Missiles III',
    'Small Hybrid Turret III',
    'Gallente Cruiser III',
    'Medium Hybrid Turret III',
    'Minmatar Destroyer III',
    'Minmatar Cruiser III',
    'Medium Projectile Turret III',
    'Shield Emission Systems III',
    'Cybernetics III',
    'Infomorph Psychology I',
    'Capacitor Management III',
    'Thermodynamics III',
    'Shield Upgrades IV',
    'Weapon Upgrades IV',
    'Navigation III',
    'Afterburner III',
    'High Speed Maneuvering II',
    'Acceleration Control III',
    'Warp Drive Operation III',
    'Advanced Weapon Upgrades III',
    'Hull Upgrades IV',
    'Caldari Battlecruiser I',
    'Drone Avionics III',
    'Tactical Shield Manipulation IV',
    'Drone Durability III',
    'Drone Navigation III',
    'Rapid Launch III',
    'Missile Projection II',
    'Target Navigation Prediction III',
    'Surgical Strike III',
    'Trajectory Analysis III',
    'Explosive Armor Compensation II',
    'Kinetic Armor Compensation II',
    'Thermal Armor Compensation II',
    'EM Armor Compensation II',
    'Drone Interfacing II',
    'Drone Sharpshooting II',
    'Motion Prediction III',
    'Rapid Firing III',
    'Controlled Bursts III',
    'Sharpshooter III',
    'Long Range Targeting III',
    'Signature Analysis III',
    'Target Management IV',
    'Evasive Maneuvering III',
    'Shield Management III',
    'Shield Compensation III'
  ]
};

let trainingQueueTimer;
function stopTrainingQueueUpdates() {
  clearTimeout(trainingQueueTimer);
  trainingQueueTimer = undefined;
}
let trainingPresetGoals;

function resolveTrainingPresets() {
  return new Map([
    ...['IV', 'V'].map(level => [level, resolveTrainingGoals(magic14Skills.map(name => `${name} ${level}`))]),
    ...Object.entries(corePlanGoals).map(([days, requirements]) => [days, resolveTrainingGoals(requirements)])
  ]);
}

function renderSkillTraining() {
  stopTrainingQueueUpdates();
  const pilot = activeLinkedProfile();
  if (!pilot) {
    databaseContent.innerHTML = `
      <section class="planning-page" aria-label="Skill Training" tabindex="-1">
        <div class="planning-panel">
          <p class="subhead">Connect a pilot to build a training plan using their skills and view their in-game queue.</p>
          <div>${renderConnectCharacterButton()}</div>
        </div>
      </section>`;
    return;
  }
  const profileId = activeProfileId;
  let plan = loadTrainingPlan(profileId);
  const savePlan = next => saveTrainingPlan(next, profileId);
  const progress = new Map(pilot.skills.map(skill => [skill.id, skill]));
  let estimate = calculateTrainingPlan(plan, pilot, progress);
  let goalMarkup = renderTrainingRows(plan, estimate.orderRows);
  trainingPresetGoals ??= resolveTrainingPresets();
  const needsLevel = ({ id, level }) => (progress.get(id)?.trainedRank ?? 0) < level;
  const presetComplete = key => {
    const { goals, hasUnknown } = trainingPresetGoals.get(key);
    return !hasUnknown && !goals.some(needsLevel);
  };
  const completedPreset = `<span class="training-preset-complete">${renderMasteryStatus(true)}</span>`;

  databaseContent.innerHTML = `
    <section class="planning-page" aria-label="Skill Training" tabindex="-1">
      <section class="planning-panel training-panel" aria-labelledby="training-sequence-title">
        <div class="training-panel-controls">
          <div class="planning-heading">
            <h3 id="training-sequence-title">Training Order</h3>
            <div class="training-header-actions">
              ${estimate.steps.length ? '<button type="button" class="quiet-button" id="copy-training-for-eve">Copy to EVE</button>' : ''}
              <button type="button" class="quiet-button" id="training-rate"
                title="Cycle estimate mode: Auto, Alpha, Omega"
                aria-label="Training estimate mode: ${trainingRateNames[plan.rate]}. Click to cycle.">Estimate: ${trainingRateNames[plan.rate]}</button>
            </div>
          </div>
          <div class="training-estimate-controls">
            ${plan.goals.length ? '<button type="button" class="quiet-button" id="clear-training-plan">Clear All</button>' : ''}
            <p class="subhead" id="training-estimate-summary" role="status">${trainingOrderSummary(estimate)}</p>
          </div>
        </div>
        <div class="training-list-wrap">
          <div id="training-goal-list">${renderTrainingSteps(goalMarkup, estimate.incompleteEstimate)}</div>
          ${estimate.steps.length ? `
            <p class="subhead" id="training-export-status" role="status"></p>
            <label class="field" id="training-export-field" hidden>Skill plan text
              <textarea id="training-export-text" readonly></textarea>
            </label>` : ''}
        </div>
      </section>
      <section class="planning-panel training-panel" aria-labelledby="training-queue-title">
        <div class="planning-heading training-queue-heading">
          <div class="training-queue-heading">
            <h3 id="training-queue-title">In-Game Queue</h3>
            <span class="training-queue-count" aria-live="polite"></span>
          </div>
          <div class="training-header-actions">
            ${characterBridge ? '<button class="quiet-button" type="button" id="refresh-training-queue">Refresh Queue</button>' : ''}
            <button class="quiet-button" type="button" id="copy-training-queue" hidden>Copy to Training Order</button>
          </div>
        </div>
        <p class="subhead" id="training-queue-refresh-status" role="status"></p>
        <details id="training-queue-unconfirmed" hidden>
          <summary></summary>
          <div></div>
        </details>
        <div id="training-queue-entries"></div>
        <p class="subhead training-queue-sync">Last synced ${escapeHtml(new Date(pilot.updatedAt).toLocaleString())}</p>
      </section>
      <section class="planning-panel training-panel training-presets" aria-labelledby="training-presets-title">
        <h3 id="training-presets-title">Popular Skill Plans</h3>
        <ul class="training-preset-list">
          ${['IV', 'V'].map(level => `<li class="training-preset-row">
            <span title="14 general-purpose skills that help across ship types.">Magic 14 ${level}</span>
            ${presetComplete(level) ? completedPreset : `<button class="quiet-button training-preset-button" type="button" data-magic-level="${level}" aria-label="Add missing Magic 14 levels through ${level}" aria-describedby="magic-14-description-${level}">Add
              <span class="training-preset-tooltip" id="magic-14-description-${level}" role="tooltip">Adds missing levels for 14 support skills through level ${level}.</span>
            </button>`}
          </li>`).join('')}
        </ul>
        <h4 title="EVE University’s staged plans for core piloting skills.">E-Uni CORE Skill Plans</h4>
        <ul class="training-preset-list">
          ${corePlanDescriptions.map(([days, description]) => `<li class="training-preset-row">
            <span title="${escapeHtml(description)}">${days}-day plan</span>
            ${presetComplete(String(days)) ? completedPreset : `<button class="quiet-button training-preset-button" type="button" data-core-plan="${days}" aria-label="Add missing ${days}-day CORE levels" aria-describedby="core-description-${days}">Add
              <span class="training-preset-tooltip" id="core-description-${days}" role="tooltip">${description}</span>
            </button>`}
          </li>`).join('')}
        </ul>
        <p class="subhead" id="training-presets-status" role="status"></p>
      </section>
    </section>`;

  const queueEntries = databaseContent.querySelector('#training-queue-entries');
  const unconfirmedQueue = databaseContent.querySelector('#training-queue-unconfirmed');
  const queueCount = databaseContent.querySelector('.training-queue-count');
  const copyQueueButton = databaseContent.querySelector('#copy-training-queue');
  const copyableQueueGoals = () => queueGoalsToCopy(plan, pilot.queue, estimate.trainedLevel);
  function refreshQueue() {
    if (!queueEntries.isConnected) return;
    const now = Date.now();
    const upcoming = [];
    const unconfirmed = [];
    let transition = Infinity;
    for (const entry of pilot.queue) {
      if (!isPendingTrainingEntry(entry, progress)) continue;
      const start = Date.parse(entry.startDate);
      const finish = Date.parse(entry.finishDate);
      (finish <= now ? unconfirmed : upcoming).push(entry);
      if (start > now) transition = Math.min(transition, start);
      if (finish > now) transition = Math.min(transition, finish);
    }
    queueCount.textContent = upcoming.length ? `${upcoming.length} upcoming` : '';
    queueEntries.innerHTML = renderTrainingQueue(pilot.queue, upcoming, progress, now, !unconfirmed.length);
    unconfirmedQueue.hidden = !unconfirmed.length;
    unconfirmedQueue.querySelector('summary').textContent = `${unconfirmed.length} past projected finish · completion unconfirmed`;
    unconfirmedQueue.querySelector('div').innerHTML = unconfirmed.length
      ? renderTrainingQueue(pilot.queue, unconfirmed, progress, now) : '';
    copyQueueButton.hidden = !copyableQueueGoals().length;
    if (Number.isFinite(transition)) {
      trainingQueueTimer = setTimeout(() => {
        trainingQueueTimer = undefined;
        refreshQueue();
      }, Math.min(transition - now, 2_147_483_647));
    }
  }
  refreshQueue();

  for (const button of databaseContent.querySelectorAll('[data-magic-level], [data-core-plan]')) {
    button.addEventListener('click', () => {
      const days = button.dataset.corePlan;
      const target = button.dataset.magicLevel;
      addPresetGoals(days ?? target,
        days ? `[data-core-plan="${days}"]` : `[data-magic-level="${target}"]`);
    });
  }

  function addPresetGoals(key, selector) {
    const goals = trainingPresetGoals.get(key).goals.filter(needsLevel);
    const status = databaseContent.querySelector('#training-presets-status');
    const next = addTrainingGoals(plan, goals);
    if (sameTrainingGoals(next.goals, plan.goals)) {
      status.textContent = 'These levels are already trained or planned.';
      return;
    }
    if (!savePlan(next)) return;
    renderSkillTraining();
    databaseContent.querySelector(selector)?.focus();
    databaseContent.querySelector('#training-presets-status').textContent = 'Missing levels added to Training Order.';
  }

  databaseContent.querySelector('#copy-training-for-eve')?.addEventListener('click', async () => {
    const text = formatEveTrainingOrder(estimate.steps);
    const status = databaseContent.querySelector('#training-export-status');
    const field = databaseContent.querySelector('#training-export-field');
    const output = databaseContent.querySelector('#training-export-text');
    if (!text) {
      field.hidden = true;
      status.textContent = 'There are no pending levels to export.';
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      field.hidden = true;
      status.textContent = 'Copied. In EVE, open a personal Skill Plan and choose Import from Clipboard.';
    } catch {
      output.value = text;
      field.hidden = false;
      output.focus();
      output.select();
      status.textContent = 'Copy the selected text, then choose Import from Clipboard in your EVE Skill Plan.';
    }
  });
  const estimateSummary = databaseContent.querySelector('#training-estimate-summary');
  function refreshPlanEstimate(next) {
    plan = next;
    estimate = calculateTrainingPlan(plan, pilot, progress);
    estimateSummary.textContent = trainingOrderSummary(estimate);
    return renderTrainingRows(plan, estimate.orderRows);
  }
  databaseContent.querySelector('#training-rate').addEventListener('click', event => {
    const index = trainingRateModes.indexOf(plan.rate);
    const next = { ...plan, rate: trainingRateModes[(index + 1) % trainingRateModes.length] };
    if (!savePlan(next)) return;
    goalMarkup = refreshPlanEstimate(next);
    const button = event.currentTarget;
    const name = trainingRateNames[plan.rate];
    button.textContent = `Estimate: ${name}`;
    button.setAttribute('aria-label', `Training estimate mode: ${name}. Click to cycle.`);
    databaseContent.querySelectorAll('.training-steps .training-duration').forEach((duration, index) => {
      const { minutes } = estimate.orderRows[index];
      duration.textContent = minutes === null ? 'Estimate unavailable' : formatTrainingDuration(minutes);
    });
  });
  copyQueueButton.addEventListener('click', () => {
    const queued = copyableQueueGoals();
    if (!queued.length) {
      showToast('There are no pending levels to copy.');
      return;
    }
    const firstNewGoal = plan.goals.length;
    if (!savePlan({ ...plan, goals: [...plan.goals, ...queued] })) return;
    renderSkillTraining();
    databaseContent.querySelector(`[data-training-goal="${firstNewGoal}"] [data-skill-reference]`)?.focus();
    showToast('Queue levels copied. Drag or use the arrows to reorder your plan.');
  });
  databaseContent.querySelector('#clear-training-plan')?.addEventListener('click', () => {
    if (!confirm(`Clear all training goals for ${pilot.name}?`)) return;
    if (!savePlan({ ...plan, goals: [] })) return;
    renderSkillTraining();
    databaseContent.querySelector('#training-rate').focus();
    showToast('Training plan cleared.');
  });

  function moveGoal(from, to) {
    if (from === to || to < 0 || to >= plan.goals.length) return false;
    const goals = [...plan.goals];
    const [goal] = goals.splice(from, 1);
    goals.splice(to, 0, goal);
    const next = { ...plan, goals };
    if (!savePlan(next)) return false;
    const nextMarkup = refreshPlanEstimate(next);
    const list = goalList.firstElementChild;
    // Keep the common prefix and suffix mounted when a move changes only part of the order.
    let start = 0;
    let oldEnd = goalMarkup.length;
    let newEnd = nextMarkup.length;
    while (start < oldEnd && start < newEnd && goalMarkup[start] === nextMarkup[start]) start++;
    while (oldEnd > start && newEnd > start && goalMarkup[oldEnd - 1] === nextMarkup[newEnd - 1]) {
      oldEnd--;
      newEnd--;
    }
    const replaced = [...list.children].slice(start, oldEnd);
    const markup = nextMarkup.slice(start, newEnd).join('');
    const following = list.children[oldEnd];
    if (following) following.insertAdjacentHTML('beforebegin', markup);
    else list.insertAdjacentHTML('beforeend', markup);
    for (const row of replaced) row.remove();
    goalMarkup = nextMarkup;
    const exportField = databaseContent.querySelector('#training-export-field');
    if (exportField) {
      exportField.hidden = true;
      databaseContent.querySelector('#training-export-status').textContent = '';
    }
    return true;
  }

  const goalList = databaseContent.querySelector('#training-goal-list');
  if (plan.goals.length > 1 && goalList.firstElementChild.matches('.training-steps')) {
    setupTrainingGoalDrag(goalList.firstElementChild, moveGoal);
  }
  goalList.addEventListener('click', event => {
    const button = event.target.closest('[data-goal-action]');
    if (!button) return;
    const { goalAction } = button.dataset;
    const index = Number(button.closest('[data-training-goal]').dataset.trainingGoal);
    if (goalAction === 'remove') {
      const goals = plan.goals.filter((_, goalIndex) => goalIndex !== index);
      if (savePlan({ ...plan, goals })) {
        renderSkillTraining();
        const nextRow = Math.min(index, goals.length - 1);
        const nextControl = databaseContent.querySelector(`[data-training-goal="${nextRow}"] [data-goal-action="remove"]`);
        (nextControl ?? databaseContent.querySelector('#training-rate')).focus();
      }
      return;
    }
    const next = goalAction === 'up' ? index - 1 : index + 1;
    if (!moveGoal(index, next)) return;
    const moved = databaseContent.querySelector(`[data-training-goal="${next}"] [data-goal-action="${goalAction}"]:enabled`);
    (moved ?? databaseContent.querySelector(`[data-training-goal="${next}"] [data-skill-reference]`)).focus();
  });
}

function setupTrainingGoalDrag(list, moveGoal) {
  let rows = [];
  let draggedRow;
  let dropRow;

  function clearDropIndicator() {
    dropRow?.classList.remove('drop-before', 'drop-after');
    dropRow = null;
  }

  function endDrag() {
    clearDropIndicator();
    draggedRow?.classList.remove('is-dragging');
    draggedRow = null;
    rows = [];
  }

  function insertionIndex(y) {
    const index = rows.findIndex(row => {
      const { top, height } = row.getBoundingClientRect();
      return y < top + height / 2;
    });
    return index < 0 ? rows.length : index;
  }

  list.addEventListener('dragstart', event => {
    const handle = event.target.closest('.training-goal-handle');
    if (!handle) return;
    rows = [...list.querySelectorAll('[data-training-goal]')];
    draggedRow = handle.closest('[data-training-goal]');
    const { left, top } = draggedRow.getBoundingClientRect();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-eve-training-goal', draggedRow.dataset.trainingGoal);
    event.dataTransfer.setDragImage(draggedRow, event.clientX - left, event.clientY - top);
    draggedRow.classList.add('is-dragging');
  });

  list.addEventListener('dragover', event => {
    if (!draggedRow) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    clearDropIndicator();
    const index = insertionIndex(event.clientY);
    const from = Number(draggedRow.dataset.trainingGoal);
    if (index === from || index === from + 1) return;
    dropRow = rows[index] ?? rows.at(-1);
    dropRow.classList.add(index === rows.length ? 'drop-after' : 'drop-before');
  });

  list.addEventListener('dragleave', event => {
    if (!list.contains(event.relatedTarget)) clearDropIndicator();
  });

  list.addEventListener('drop', event => {
    if (!draggedRow) return;
    event.preventDefault();
    const from = Number(draggedRow.dataset.trainingGoal);
    const index = insertionIndex(event.clientY);
    endDrag();
    moveGoal(from, index > from ? index - 1 : index);
  });
  list.addEventListener('dragend', endDrag);
}
