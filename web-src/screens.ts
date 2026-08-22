// ============================================================
// MIST web port — static (non-gameplay) screens
// Title, level select, level complete, skill tree, collection,
// daily challenge, settings, farm. Rendered as HTML strings into
// #app; interactions are wired in main.ts via data-action attrs.
// ============================================================

import { useMistStore } from '../src/lib/mist/engine';
import { isLevelUnlocked, getLevelsForRank } from '../src/lib/mist/levels';
import { canUnlockSkill, getSkillsForRank } from '../src/lib/mist/skills';
import {
  ALL_STICKERS, ALL_DISCOVERIES, BREED_INFO, ALL_FARM_UPGRADES, getCollectionProgress,
} from '../src/lib/mist/collections';
import { generateDailyChallenge } from '../src/lib/mist/daily';
import { RANK_ORDER, RANK_COLORS, RANK_LABELS, StickerRarity } from '../src/lib/mist/types';
import { esc, starsHtml } from './util';

// Local UI state (not part of the game store)
let collectionTab: 'stickers' | 'discoveries' | 'breeds' = 'stickers';
export function setCollectionTab(tab: typeof collectionTab): void {
  collectionTab = tab;
}

// ------------------------------------------------------------
// Shared dialog markup (also used by the game view + level complete)
// ------------------------------------------------------------
const EMOTION_ICONS: Record<string, string> = {
  wise: '🧙', playful: '😊', concerned: '😟', proud: '🥰',
  mysterious: '🌙', encouraging: '💪',
};

const SPEAKERS: Record<string, { icon: string; name: string }> = {
  elder_bark: { icon: '🐕', name: 'Elder Bark' },
  narrator: { icon: '📖', name: 'Narrator' },
  sheep: { icon: '🐑', name: 'Sheep' },
  dog: { icon: '🐶', name: 'You' },
};

export function dialogHtml(dialog: {
  speaker: string; text: string; emotion?: string;
  choices?: { text: string; nextId: string }[];
}): string {
  const speaker = SPEAKERS[dialog.speaker] ?? SPEAKERS.narrator;
  const choices = dialog.choices ?? [];
  return `
    <div class="dialog-backdrop" ${choices.length ? '' : 'data-action="dialog-advance"'}>
      <div class="dialog-box">
        <div class="dialog-speaker">
          <span class="dialog-speaker-icon">${speaker.icon}</span>
          <div>
            <p class="dialog-speaker-name">${esc(speaker.name)}</p>
            ${dialog.emotion ? `<span class="dialog-emotion">${EMOTION_ICONS[dialog.emotion] ?? ''} ${esc(dialog.emotion)}</span>` : ''}
          </div>
        </div>
        <p class="dialog-text">${esc(dialog.text)}</p>
        ${choices.length ? `<div class="dialog-choices">
          ${choices.map(c => `<button class="btn btn-outline dialog-choice" data-action="dialog-choice" data-arg="${esc(c.nextId)}">${esc(c.text)}</button>`).join('')}
        </div>` : '<p class="dialog-hint">Press E or tap to continue…</p>'}
      </div>
    </div>`;
}

// ------------------------------------------------------------
// TITLE
// ------------------------------------------------------------
export function renderTitle(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();
  const daily = generateDailyChallenge();
  const dailyDone = saveData.dailyChallenges[daily.date]?.completed;
  const hasProgress = Object.keys(saveData.levelResults).length > 0;

  app.innerHTML = `
  <div class="screen screen-title">
    <div class="mist-particles">${Array.from({ length: 14 }).map((_, i) =>
      `<div class="mist-puff" style="width:${60 + i * 15}px;height:${30 + i * 8}px;left:${(i * 37) % 100}%;top:${20 + (i * 23) % 60}%;animation-duration:${8 + i * 0.5}s"></div>`).join('')}
    </div>
    <div class="title-hero">
      <div class="title-dog">🐕</div>
      <h1 class="title-word">MIST</h1>
      <p class="title-sub">Tale of a Sheepdog Puppy</p>
    </div>
    <div class="rank-badge" style="background:${RANK_COLORS[saveData.currentRank]}">${RANK_LABELS[saveData.currentRank]}</div>
    <div class="menu">
      ${hasProgress
        ? `<button class="btn btn-primary btn-big" data-action="nav" data-arg="level_select">Continue Adventure</button>
           <button class="btn btn-outline" data-action="new-game">New Game</button>`
        : `<button class="btn btn-primary btn-big" data-action="nav" data-arg="level_select">New Game</button>`}
      <button class="btn ${dailyDone ? 'btn-outline' : 'btn-amber'}" data-action="daily-start">${dailyDone ? 'Daily Challenge (Done ✓)' : `Daily: ${esc(daily.levelName)}`}</button>
      <button class="btn btn-outline" data-action="nav" data-arg="skill_tree">Skill Tree (${saveData.skillPoints} pts)</button>
      <button class="btn btn-outline" data-action="nav" data-arg="collection_book">Collection Book</button>
      <button class="btn btn-outline" data-action="teachings-open">Teachings Codex 📚</button>
      <button class="btn btn-outline" data-action="nav" data-arg="sandbox">Sandbox Lab</button>
      <button class="btn btn-outline" data-action="nav" data-arg="farm">Your Farm</button>
      <button class="btn btn-outline btn-dim" data-action="nav" data-arg="settings">Settings</button>
    </div>
    <p class="title-stats">${saveData.totalSheepHerded} sheep herded | ${saveData.discoveryCount} discoveries | ${saveData.dailyStreak} day streak</p>
    <p class="title-credits">from the captain's other agents</p>
  </div>`;
}

// ------------------------------------------------------------
// LEVEL SELECT
// ------------------------------------------------------------
export function renderLevelSelect(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();

  const sections = RANK_ORDER.map(rank => {
    const levels = getLevelsForRank(rank);
    if (!levels.length) return '';
    const done = levels.filter(l => (saveData.levelResults[l.id]?.stars ?? 0) >= 1).length;
    const cards = levels.map(level => {
      const result = saveData.levelResults[level.id];
      const stars = result?.stars ?? 0;
      const unlocked = isLevelUnlocked(level.id, saveData.levelResults);
      return `
        <div class="card level-card ${unlocked ? 'clickable' : 'locked'}"
             ${unlocked ? `data-action="start-level" data-arg="${esc(level.id)}"` : ''}>
          <div class="level-card-top">
            <div>
              <p class="level-name">${esc(level.name)}</p>
              <p class="level-sub">${esc(level.subtitle)}</p>
            </div>
            ${unlocked ? '' : '<span class="level-lock">🔒</span>'}
          </div>
          <div class="level-card-bottom">
            <span>${starsHtml(stars)}</span>
            ${result ? `<span class="level-time">${result.time.toFixed(1)}s</span>` : ''}
          </div>
          ${result && result.discoveriesFound > 0 ? `<p class="level-disc">${result.discoveriesFound} discoveries</p>` : ''}
        </div>`;
    }).join('');
    return `
      <div class="rank-section">
        <div class="rank-header">
          <div class="rank-dot" style="background:${RANK_COLORS[rank]}"></div>
          <h3>${rank}</h3>
          <span class="rank-progress">${done}/${levels.length} completed</span>
        </div>
        <div class="level-grid">${cards}</div>
      </div>`;
  }).join('');

  app.innerHTML = `
  <div class="screen screen-menu screen-levels">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Select Level</h2>
        <span class="rank-badge" style="background:${RANK_COLORS[saveData.currentRank]}">${RANK_LABELS[saveData.currentRank]}</span>
      </div>
      ${sections}
    </div>
  </div>`;
}

// ------------------------------------------------------------
// LEVEL COMPLETE
// ------------------------------------------------------------
export function renderLevelComplete(app: HTMLElement): void {
  const state = useMistStore.getState();
  const { currentLevel, timer, sheepInPen, totalSheep, discoveriesThisLevel, currentDialog, saveData } = state;
  if (!currentLevel) { renderLevelSelect(app); return; }

  const isDaily = currentLevel.id === 'daily';
  const result = isDaily
    ? saveData.dailyChallenges[generateDailyChallenge().date]
    : saveData.levelResults[currentLevel.id];
  const stars = result?.stars ?? 0;

  app.innerHTML = `
  <div class="screen screen-complete">
    <div class="complete-wrap">
      ${currentDialog ? dialogHtml(currentDialog) : `
      <div class="card complete-card">
        <div class="complete-dog">🐕</div>
        <h2>${stars > 0 ? 'Level Complete!' : 'Try Again!'}</h2>
        <p class="complete-level-name">${esc(currentLevel.name)}</p>
        <div class="complete-stars">${starsHtml(stars, 'big')}</div>
        <div class="complete-stats">
          <div class="stat-box"><p class="stat-val">${sheepInPen}/${totalSheep}</p><p class="stat-label">Sheep Herded</p></div>
          <div class="stat-box"><p class="stat-val">${timer.toFixed(1)}s</p><p class="stat-label">Time</p></div>
          <div class="stat-box"><p class="stat-val">${discoveriesThisLevel.length}</p><p class="stat-label">Discoveries</p></div>
        </div>
        ${stars >= 1 && currentLevel.aiConcept ? `
        <div class="concept-box">
          <p class="concept-title">AI Concept: ${esc(currentLevel.aiConcept.name)}</p>
          <p class="concept-text">${esc(currentLevel.aiConcept.metaphor)}</p>
        </div>` : ''}
        ${stars >= 1 && currentLevel.parentLayerContent && saveData.parentLayerEnabled ? `
        <p class="parent-hint">👨‍👩‍👧 Parent: ${esc(currentLevel.parentLayerContent.aiConnection.slice(0, 120))}${currentLevel.parentLayerContent.aiConnection.length > 120 ? '…' : ''}</p>` : ''}
        <div class="complete-actions">
          <button class="btn btn-outline" data-action="nav" data-arg="level_select">Levels</button>
          ${isDaily ? '' : `<button class="btn btn-primary" data-action="start-level" data-arg="${esc(currentLevel.id)}">${stars >= 3 ? 'Perfect!' : stars > 0 ? 'Replay' : 'Retry'}</button>`}
        </div>
      </div>`}
    </div>
  </div>`;
}

// ------------------------------------------------------------
// SKILL TREE
// ------------------------------------------------------------
export function renderSkillTree(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();

  const sections = RANK_ORDER.map(rank => {
    const skills = getSkillsForRank(rank);
    if (!skills.length) return '';
    const cards = skills.map(skill => {
      const isUnlocked = saveData.unlockedSkills.includes(skill.id);
      const canUnlock = canUnlockSkill(skill.id, saveData.unlockedSkills, saveData.skillPoints);
      const cls = isUnlocked ? 'unlocked' : canUnlock ? 'available clickable' : 'locked';
      return `
        <div class="card skill-card ${cls}" ${canUnlock ? `data-action="unlock-skill" data-arg="${esc(skill.id)}"` : ''}>
          <span class="skill-icon">${skill.icon}</span>
          <div class="skill-body">
            <p class="skill-name">${esc(skill.name)} ${isUnlocked ? '<span class="skill-check">✓</span>' : ''}</p>
            <p class="skill-desc">${esc(skill.description)}</p>
            ${isUnlocked
              ? `<p class="skill-effect">${esc(skill.effect.description)}</p>`
              : `<p class="skill-cost">Cost: ${skill.cost} pts${skill.requires?.length ? ` (requires ${skill.requires.length} skill${skill.requires.length > 1 ? 's' : ''})` : ''}</p>`}
          </div>
        </div>`;
    }).join('');
    return `
      <div class="rank-section">
        <div class="rank-header">
          <div class="rank-dot" style="background:${RANK_COLORS[rank]}"></div>
          <h3>${rank}</h3>
        </div>
        <div class="skill-grid">${cards}</div>
      </div>`;
  }).join('');

  app.innerHTML = `
  <div class="screen screen-menu screen-skills">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Skill Tree</h2>
        <span class="rank-badge badge-gold">${saveData.skillPoints} Skill Points</span>
      </div>
      ${sections}
    </div>
  </div>`;
}

// ------------------------------------------------------------
// COLLECTION BOOK
// ------------------------------------------------------------
export function renderCollection(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();
  const progress = getCollectionProgress(saveData.stickers, saveData.discoveries, saveData.sheepCatalog);

  let content = '';
  if (collectionTab === 'stickers') {
    content = `<div class="sticker-grid">${ALL_STICKERS.map(sticker => {
      const found = !!saveData.stickers[sticker.id];
      const rarityCls =
        sticker.rarity === StickerRarity.Legendary ? 'rarity-legendary' :
        sticker.rarity === StickerRarity.Rare ? 'rarity-rare' :
        sticker.rarity === StickerRarity.Uncommon ? 'rarity-uncommon' : '';
      return `
        <div class="card sticker-card ${found ? 'found' : 'missing'}">
          <span class="sticker-icon">${sticker.icon}</span>
          <p class="sticker-name">${esc(sticker.name)}</p>
          <span class="sticker-rarity ${rarityCls}">${sticker.rarity}</span>
        </div>`;
    }).join('')}</div>`;
  } else if (collectionTab === 'discoveries') {
    content = `<div class="disc-grid">${Object.entries(ALL_DISCOVERIES).map(([key, disc]) => {
      const found = !!saveData.discoveries[key];
      return `
        <div class="card disc-card ${found ? 'found' : 'missing'}">
          <span class="disc-icon">${disc.icon}</span>
          <div>
            <p class="disc-name">${esc(disc.name)}</p>
            <p class="disc-desc">${found ? esc(disc.description) : '???'}</p>
          </div>
        </div>`;
    }).join('')}</div>`;
  } else {
    content = `<div class="disc-grid">${Object.entries(BREED_INFO).map(([breed, info]) => {
      const found = !!(saveData.sheepCatalog as Record<string, boolean>)[breed];
      return `
        <div class="card disc-card ${found ? 'found' : 'missing'}">
          <div class="breed-dot" style="background:${found ? info.color : '#333'}"></div>
          <div>
            <p class="disc-name">${esc(info.name)}</p>
            <p class="disc-desc">${found ? esc(info.description) : '???'}</p>
            ${found ? `<p class="breed-concept">AI Concept: ${esc(info.aiConcept)}</p>` : ''}
          </div>
        </div>`;
    }).join('')}</div>`;
  }

  const tabBtn = (t: typeof collectionTab, label: string) =>
    `<button class="btn btn-small ${collectionTab === t ? 'btn-primary' : 'btn-outline'}" data-action="collection-tab" data-arg="${t}">${label}</button>`;

  app.innerHTML = `
  <div class="screen screen-menu screen-collection">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Collection Book</h2>
        <button class="btn btn-ghost" data-action="teachings-open">📚 Teachings</button>
      </div>
      <div class="collection-overview">
        ${[
          { label: 'Stickers', ...progress.stickers },
          { label: 'Discoveries', ...progress.discoveries },
          { label: 'Breeds', ...progress.breeds },
        ].map(item => `
          <div class="card overview-card">
            <p class="stat-val">${item.found}/${item.total}</p>
            <p class="stat-label">${item.label}</p>
            <div class="mini-progress"><div class="mini-progress-fill" style="width:${item.total ? (item.found / item.total) * 100 : 0}%"></div></div>
          </div>`).join('')}
      </div>
      <div class="tab-row">
        ${tabBtn('stickers', `Stickers (${progress.stickers.found})`)}
        ${tabBtn('discoveries', `Discoveries (${progress.discoveries.found})`)}
        ${tabBtn('breeds', `Breeds (${progress.breeds.found})`)}
      </div>
      ${content}
    </div>
  </div>`;
}

// ------------------------------------------------------------
// DAILY CHALLENGE
// ------------------------------------------------------------
export function renderDaily(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();
  const daily = generateDailyChallenge();
  const completed = saveData.dailyChallenges[daily.date]?.completed;

  app.innerHTML = `
  <div class="screen screen-daily">
    <div class="card daily-card">
      <span class="daily-icon">🌅</span>
      <h2>Daily Challenge</h2>
      <p class="daily-name">${esc(daily.levelName)}</p>
      <p class="daily-desc">${esc(daily.description)}</p>
      ${daily.specialRules.length ? `<div class="daily-rules">
        ${daily.specialRules.map(r => `<span class="daily-rule">${esc(r.description)}</span>`).join('')}
      </div>` : ''}
      <div class="daily-rewards">
        <p class="concept-title">Rewards</p>
        <p class="daily-desc">${daily.reward.stickers} sticker(s) + ${daily.reward.skillPoints} skill points</p>
      </div>
      ${completed
        ? `<p class="daily-done">Completed! ✓</p><p class="daily-desc">Come back tomorrow for a new challenge!</p>`
        : `<button class="btn btn-amber btn-big" data-action="daily-start">Start Challenge</button>`}
      <p class="daily-streak">Streak: <b>${saveData.dailyStreak} days</b> ${saveData.dailyStreak >= 7 ? '🔥' : ''}</p>
      <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
    </div>
  </div>`;
}

// ------------------------------------------------------------
// SETTINGS
// ------------------------------------------------------------
export function renderSettings(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();

  app.innerHTML = `
  <div class="screen screen-menu screen-settings">
    <div class="panel panel-narrow">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Settings</h2>
      </div>
      <div class="card settings-card">
        <h3>Audio</h3>
        <label class="slider-row">Music Volume: ${Math.round(saveData.musicVolume * 100)}%
          <input type="range" min="0" max="1" step="0.1" value="${saveData.musicVolume}" data-setting="musicVolume">
        </label>
        <label class="slider-row">SFX Volume: ${Math.round(saveData.sfxVolume * 100)}%
          <input type="range" min="0" max="1" step="0.1" value="${saveData.sfxVolume}" data-setting="sfxVolume">
        </label>
      </div>
      <div class="card settings-card">
        <h3>Gameplay</h3>
        <label class="check-row"><span>Parent Layer (AI Explanations)</span>
          <input type="checkbox" ${saveData.parentLayerEnabled ? 'checked' : ''} data-setting="parentLayerEnabled">
        </label>
        <label class="check-row"><span>Show Tutorials</span>
          <input type="checkbox" ${saveData.showTutorials ? 'checked' : ''} data-setting="showTutorials">
        </label>
      </div>
      <div class="card settings-card">
        <h3>Your Stats</h3>
        <div class="stats-grid">
          <span>Sheep Herded</span><b>${saveData.totalSheepHerded}</b>
          <span>Total Barks</span><b>${saveData.totalBarks}</b>
          <span>Levels Done</span><b>${saveData.totalLevelsCompleted}</b>
          <span>Perfect Herds</span><b>${saveData.perfectHerds}</b>
          <span>Discoveries</span><b>${saveData.discoveryCount}</b>
          <span>Daily Streak</span><b>${saveData.dailyStreak} days</b>
        </div>
      </div>
      <button class="btn btn-danger" data-action="reset-save">Reset All Progress</button>
    </div>
  </div>`;
}

// ------------------------------------------------------------
// FARM
// ------------------------------------------------------------
export function renderFarm(app: HTMLElement): void {
  const { saveData } = useMistStore.getState();

  app.innerHTML = `
  <div class="screen screen-menu screen-farm">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Your Farm</h2>
        <span class="rank-badge badge-amber">${saveData.farmUpgrades.length} Upgrades</span>
      </div>
      <p class="panel-blurb">As you complete levels and find discoveries, you unlock farm upgrades. Each one ties back to an AI concept you learned!</p>
      <div class="skill-grid">
        ${ALL_FARM_UPGRADES.map(upgrade => {
          const owned = saveData.farmUpgrades.includes(upgrade.id);
          return `
          <div class="card farm-card ${owned ? 'owned' : 'missing'}">
            <span class="skill-icon">${upgrade.icon}</span>
            <div class="skill-body">
              <p class="skill-name">${esc(upgrade.name)} ${owned ? '<span class="skill-check">✓</span>' : ''}</p>
              <p class="skill-desc">${owned ? esc(upgrade.description) : '???'}</p>
              ${owned && upgrade.aiConcept ? `<p class="breed-concept">AI: ${esc(upgrade.aiConcept)}</p>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>
  </div>`;
}
