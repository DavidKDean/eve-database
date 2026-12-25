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

function formatEveTrainingOrder(steps) {
  return steps.flatMap(({ skill, previous, level }) =>
    Array.from({ length: level - previous }, (_, index) => `${skill.name} ${previous + index + 1}`)
  ).join('\n');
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

function trainingRowDuration(step) {
  return step.minutes === null ? 'Estimate unavailable' : formatTrainingDuration(step.minutes);
}

function sameTrainingRow(a, b) {
  return a.skill === b.skill && a.previous === b.previous && a.level === b.level &&
    a.goalIndex === b.goalIndex && a.status === b.status && a.minutes === b.minutes;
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
    <span class="training-duration">${trainingRowDuration(step)}</span>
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
          <div id="training-goal-list">${renderTrainingSteps(renderTrainingRows(plan, estimate.orderRows), estimate.incompleteEstimate)}</div>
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
  }
  databaseContent.querySelector('#training-rate').addEventListener('click', event => {
    const index = trainingRateModes.indexOf(plan.rate);
    const next = { ...plan, rate: trainingRateModes[(index + 1) % trainingRateModes.length] };
    if (!savePlan(next)) return;
    refreshPlanEstimate(next);
    const button = event.currentTarget;
    const name = trainingRateNames[plan.rate];
    button.textContent = `Estimate: ${name}`;
    button.setAttribute('aria-label', `Training estimate mode: ${name}. Click to cycle.`);
    databaseContent.querySelectorAll('.training-steps .training-duration').forEach((duration, index) => {
      const value = trainingRowDuration(estimate.orderRows[index]);
      if (duration.textContent !== value) duration.textContent = value;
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
    const previousRows = estimate.orderRows;
    refreshPlanEstimate(next);
    const nextRows = estimate.orderRows;
    const list = goalList.firstElementChild;
    // Keep the common prefix and suffix mounted when a move changes only part of the order.
    let start = 0;
    let oldEnd = previousRows.length;
    let newEnd = nextRows.length;
    while (start < oldEnd && start < newEnd && sameTrainingRow(previousRows[start], nextRows[start])) start++;
    while (oldEnd > start && newEnd > start && sameTrainingRow(previousRows[oldEnd - 1], nextRows[newEnd - 1])) {
      oldEnd--;
      newEnd--;
    }
    const replaced = [...list.children].slice(start, oldEnd);
    const markup = renderTrainingRows(plan, nextRows.slice(start, newEnd)).join('');
    const following = list.children[oldEnd];
    if (following) following.insertAdjacentHTML('beforebegin', markup);
    else list.insertAdjacentHTML('beforeend', markup);
    for (const row of replaced) row.remove();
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
    // Read current positions so page scrolling and wrapped rows stay accurate during a drag.
    let low = 0;
    let high = rows.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const { top, height } = rows[mid].getBoundingClientRect();
      if (y < top + height / 2) high = mid;
      else low = mid + 1;
    }
    return low;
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
    const index = insertionIndex(event.clientY);
    const from = Number(draggedRow.dataset.trainingGoal);
    if (index === from || index === from + 1) return clearDropIndicator();
    const target = rows[index] ?? rows.at(-1);
    const indicator = index === rows.length ? 'drop-after' : 'drop-before';
    if (target === dropRow && target.classList.contains(indicator)) return;
    clearDropIndicator();
    dropRow = target;
    dropRow.classList.add(indicator);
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
