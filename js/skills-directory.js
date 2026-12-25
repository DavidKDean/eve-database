let selectedSkillCategory;

function renderSkillBrowser() {
  const { categories } = getSkillCatalogue();
  databaseContent.innerHTML = `
    <div class="skill-browser">
      <div class="skill-browser-heading">
        <h2 id="skill-browser-title" tabindex="-1">Skills</h2>
        ${activeCharacterRanks ? '' : renderConnectCharacterButton()}
      </div>
      <div class="skill-category-scroll">
        <div class="skill-category-grid" role="group" aria-label="Skill categories">
          ${[...categories.values()].map(({ id, name, icon, skills }) => `
            <button type="button" class="skill-category" data-skill-category="${escapeHtml(id)}"
              aria-controls="skill-category-results" aria-pressed="false">
              ${icon ? `<span class="skill-category-icon" aria-hidden="true"><img src="${escapeHtml(localArtwork(icon))}" alt=""></span>` : ''}
              <span class="skill-category-name">${escapeHtml(name)}</span>
              <span class="skill-category-count">${skills.length}</span>
            </button>`).join('')}
        </div>
      </div>
      <section class="skill-browser-section" aria-labelledby="skill-results-heading">
        <h3 id="skill-results-heading" aria-live="polite"></h3>
        <div class="skill-browser-results" id="skill-category-results"></div>
      </section>
    </div>`;
  databaseContent.querySelector('.skill-category-grid').addEventListener('click', event => {
    const category = event.target.closest('[data-skill-category]')?.dataset.skillCategory;
    if (category) selectSkillCategory(category);
  });
  if (activeCharacterRanks) refreshSkillCategoryProgress();
  selectSkillCategory(selectedSkillCategory ?? categories.keys().next().value);
}

function refreshSkillCategoryProgress() {
  const { categories } = getSkillCatalogue();
  for (const button of databaseContent.querySelectorAll('[data-skill-category]')) {
    const { skills } = categories.get(button.dataset.skillCategory);
    const totalLevels = skills.length * masteryLevels.length;
    const learnedLevels = skills.reduce((total, { name }) => {
      const rank = readLearnedSkillRank(name);
      return Number.isInteger(rank) && rank > 0 && rank <= masteryLevels.length ? total + rank : total;
    }, 0);
    const progress = totalLevels ? learnedLevels / totalLevels * 100 : 0;
    const description = `${learnedLevels} of ${totalLevels} levels learned`;
    button.style.setProperty('--skill-category-progress', `${progress}%`);
    button.classList.toggle('is-complete', totalLevels > 0 && learnedLevels === totalLevels);
    button.setAttribute('aria-description', description);
    button.title = description;
  }
}

function selectSkillCategory(id) {
  const category = getSkillCatalogue().categories.get(id);
  if (!category) return;

  if (id !== selectedSkillCategory) closeSkillDetails();
  selectedSkillCategory = id;
  for (const button of databaseContent.querySelectorAll('[data-skill-category]')) {
    button.setAttribute('aria-pressed', String(button.dataset.skillCategory === id));
  }
  databaseContent.querySelector('#skill-results-heading').textContent = category.name;
  const results = databaseContent.querySelector('#skill-category-results');
  const skillDetailsTrigger = skillDetailsTriggers.get(skillDetails);
  const opener = skillDetailsTrigger && results.contains(skillDetailsTrigger) ? skillDetailsTrigger.dataset.skillReference : undefined;
  const { skills } = category;
  results.innerHTML = skills.length ? `<ul class="database-skill-list" role="list">${skills.map(skill => {
    const skillId = escapeHtml(skill.id);
    const name = escapeHtml(skill.name);
    const learnedRank = readLearnedSkillRank(skill.name);
    return `<li class="skill-catalogue-entry">
      <button type="button" class="skill-catalogue-row${activeCharacterRanks ? '' : ' is-reference-only'}" data-skill-reference="${name}"
        ${skillDetailsTriggerAttributes}
        aria-labelledby="skill-name-${skillId}"${activeCharacterRanks ? ` aria-describedby="skill-level-${skillId}"` : ''}>
        ${activeCharacterRanks ? renderSkillDiodes(masteryLevels.length, learnedRank) : ''}
        <span class="skill-catalogue-name" id="skill-name-${skillId}">${name}</span>
        ${activeCharacterRanks ? `<span class="skill-catalogue-level${learnedRank ? '' : ' sr-only'}" id="skill-level-${skillId}">${skillCatalogueLevel(learnedRank)}</span>` : ''}
      </button>
    </li>`;
  }).join('')}</ul>` : '<p class="subhead">No skills have been added in this category yet.</p>';
  if (opener) setSkillDetailsTrigger(skillDetails, [...results.querySelectorAll('[data-skill-reference]')]
    .find(button => button.dataset.skillReference === opener));
  results.scrollTop = 0;
}
