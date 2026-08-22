// ============================================================
// MIST web port — the live game screen.
// Tiles are built once per level; entities/HUD update per frame
// from the zustand store (called from main.ts rAF loop).
// ============================================================

import { useMistStore } from '../src/lib/mist/engine';
import { Tile, TileType, Weather, TILE_SIZE } from '../src/lib/mist/types';
import { esc } from './util';
import { dialogHtml } from './screens';

// Tile palette — copied from src/app/page.tsx
const TILE_COLORS: Record<string, Record<string, string>> = {
  grass:       { a: '#7CB342', b: '#8BC34A', c: '#6DA832', d: '#9CCC65' },
  tall_grass:  { a: '#558B2F', b: '#689F38', c: '#4A7D28', d: '#7CB342' },
  dirt:        { a: '#A1887F', b: '#BCAAA4', c: '#8D6E63', d: '#D7CCC8' },
  stone:       { a: '#9E9E9E', b: '#BDBDBD', c: '#757575', d: '#E0E0E0' },
  water:       { a: '#42A5F5', b: '#64B5F6', c: '#1E88E5', d: '#90CAF9' },
  flowers:     { a: '#7CB342', b: '#8BC34A', c: '#F06292', d: '#FFD54F' },
  mud:         { a: '#795548', b: '#8D6E63', c: '#6D4C41', d: '#A1887F' },
  fence:       { a: '#8D6E63', b: '#A1887F', c: '#6D4C41', d: '#795548' },
  gate:        { a: '#A1887F', b: '#BCAAA4', c: '#8D6E63', d: '#D7CCC8' },
  pen_floor:   { a: '#D7CCC8', b: '#BCAAA4', c: '#A1887F', d: '#EFEBE9' },
  bush:        { a: '#388E3C', b: '#4CAF50', c: '#2E7D32', d: '#66BB6A' },
  tree:        { a: '#2E7D32', b: '#388E3C', c: '#1B5E20', d: '#4CAF50' },
  rock:        { a: '#616161', b: '#757575', c: '#424242', d: '#9E9E9E' },
  fog:         { a: '#CFD8DC', b: '#B0BEC5', c: '#ECEFF1', d: '#90A4AE' },
  ice:         { a: '#B3E5FC', b: '#E1F5FE', c: '#81D4FA', d: '#E0F7FA' },
  sand:        { a: '#FFE0B2', b: '#FFCC80', c: '#FFB74D', d: '#FFF3E0' },
  clover:      { a: '#66BB6A', b: '#81C784', c: '#4CAF50', d: '#A5D6A7' },
  path:        { a: '#BCAAA4', b: '#D7CCC8', c: '#A1887F', d: '#EFEBE9' },
};

function tileInnerHtml(tile: Tile): string {
  switch (tile.type) {
    case TileType.Tree: return '<div class="tile-deco">🌲</div>';
    case TileType.Bush: return '<div class="tile-deco tile-deco-sm">🌿</div>';
    case TileType.Rock: return '<div class="tile-deco tile-deco-sm">🪨</div>';
    case TileType.Water: return '<div class="tile-deco tile-deco-xs water-wave">〰</div>';
    case TileType.Flowers:
      return tile.variant === 'c' ? '<div class="tile-deco tile-deco-xs">🌸</div>' : '';
    case TileType.Fence: return '<div class="tile-fence"></div>';
    case TileType.Gate: return '<div class="tile-gate">GATE</div>';
    case TileType.Fog: return '<div class="tile-fog"></div>';
    case TileType.Ice: return '<div class="tile-ice"></div>';
    default: return '';
  }
}

function collectibleIcon(type: string): string {
  switch (type) {
    case 'concept_page': return '📜';
    case 'sticker': return '⭐';
    case 'sheep_catalog': return '📋';
    case 'lore_page': return '📖';
    case 'farm_upgrade': return '🏠';
    default: return '🔮';
  }
}

export class GameView {
  private root: HTMLElement;
  private worldEl!: HTMLElement;
  private entitiesEl!: HTMLElement;
  private particlesEl!: HTMLElement;
  private weatherEl!: HTMLElement;
  private overlayEl!: HTMLElement; // dialog / tutorial / discovery toast
  private pauseEl!: HTMLElement;
  private dogEl: HTMLElement | null = null;
  private sheepEls = new Map<string, HTMLElement>();
  private collectibleEls = new Map<string, HTMLElement>();
  private gridRef: unknown = null;
  private lastDialog: unknown = undefined;
  private lastPaused: boolean | null = null;
  private lastTutorial: unknown = undefined;
  private lastDiscCount = -1;
  private hud = new Map<string, HTMLElement>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = `
    <div class="screen screen-game">
      <div class="hud hud-top">
        <div class="hud-left">
          <button class="btn btn-ghost hud-quit" data-action="nav" data-arg="level_select">✕</button>
          <span class="hud-level-name" data-hud="name"></span>
        </div>
        <div class="hud-right">
          <span data-hud="sheep"></span>
          <span data-hud="timer"></span>
          <span data-hud="barks"></span>
          <span data-hud="lost"></span>
          <span data-hud="discoveries"></span>
        </div>
      </div>
      <div class="hud hud-stamina">
        <span class="hud-zap">⚡</span>
        <div class="stamina-track"><div class="stamina-fill" data-hud="stamina"></div></div>
        <p class="hud-ability" data-hud="ability"></p>
      </div>
      <div class="hud hud-ability-box" data-hud-box="ability">
        <p class="hud-ability-hint">Q: Switch ability</p>
        <p class="hud-ability-name" data-hud="abilityName"></p>
      </div>
      <div class="game-canvas">
        <div class="world" data-ref="world">
          <div class="tiles" data-ref="tiles"></div>
          <div class="entities" data-ref="entities"></div>
          <div class="particles" data-ref="particles"></div>
          <div class="weather-overlay" data-ref="weather"></div>
        </div>
      </div>
      <div class="overlay-layer" data-ref="overlay"></div>
      <div class="pause-layer" data-ref="pause" hidden>
        <div class="card pause-card">
          <h3>Paused</h3>
          <button class="btn btn-primary" data-action="pause-resume">Resume</button>
          <button class="btn btn-outline" data-action="nav" data-arg="level_select">Quit Level</button>
        </div>
      </div>
      <div class="mobile-controls">
        <div class="dpad">
          <span></span>
          <button class="dpad-btn" data-dir="up">↑</button>
          <span></span>
          <button class="dpad-btn" data-dir="left">←</button>
          <button class="dpad-btn" data-dir="down">↓</button>
          <button class="dpad-btn" data-dir="right">→</button>
        </div>
        <div class="mobile-actions">
          <button class="btn btn-small btn-ability" data-action="ability" data-ref="mobileAbility">Q: Ability</button>
          <button class="btn btn-bark" data-action="bark">BARK!</button>
        </div>
      </div>
    </div>`;
    this.worldEl = this.root.querySelector('[data-ref="world"]')!;
    this.entitiesEl = this.root.querySelector('[data-ref="entities"]')!;
    this.particlesEl = this.root.querySelector('[data-ref="particles"]')!;
    this.weatherEl = this.root.querySelector('[data-ref="weather"]')!;
    this.overlayEl = this.root.querySelector('[data-ref="overlay"]')!;
    this.pauseEl = this.root.querySelector('[data-ref="pause"]')!;
    this.root.querySelectorAll('[data-hud]').forEach(el => {
      this.hud.set((el as HTMLElement).dataset.hud!, el as HTMLElement);
    });
  }

  rescale(): void {
    if (!this.gridRef) return;
    const st = useMistStore.getState();
    const scale = Math.min(
      1,
      window.innerWidth / (st.gridWidth * TILE_SIZE + 40),
      window.innerHeight / (st.gridHeight * TILE_SIZE + 120),
    );
    this.worldEl.style.transform = `scale(${scale})`;
  }

  /** Full per-frame update from the latest store state. */
  update(): void {
    const st = useMistStore.getState();
    if (!st.grid.length || !st.dog || !st.currentLevel) return;

    if (st.grid !== this.gridRef) this.buildWorld();

    this.updateHud();
    this.updateDog();
    this.updateSheep();
    this.updateCollectibles();
    this.updateParticles();
    this.updateWeather();
    this.updateOverlay();
    this.updatePause();
  }

  // ----------------------------------------------------------
  private buildWorld(): void {
    const st = useMistStore.getState();
    this.gridRef = st.grid;
    this.worldEl.style.width = `${st.gridWidth * TILE_SIZE}px`;
    this.worldEl.style.height = `${st.gridHeight * TILE_SIZE}px`;

    const tilesEl = this.root.querySelector('[data-ref="tiles"]') as HTMLElement;
    let html = '';
    for (let y = 0; y < st.grid.length; y++) {
      for (let x = 0; x < st.grid[y].length; x++) {
        const tile = st.grid[y][x];
        const colors = TILE_COLORS[tile.type] ?? TILE_COLORS.grass;
        const color = colors[tile.variant] ?? colors.a;
        html += `<div class="tile" style="left:${x * TILE_SIZE}px;top:${y * TILE_SIZE}px;width:${TILE_SIZE}px;height:${TILE_SIZE}px;background-color:${color};transform:translateY(${-tile.elevation * 2}px);z-index:${tile.elevation}">${tileInnerHtml(tile)}</div>`;
      }
    }
    tilesEl.innerHTML = html;

    // Reset entity layers
    this.entitiesEl.innerHTML = '';
    this.sheepEls.clear();
    this.collectibleEls.clear();
    this.dogEl = document.createElement('div');
    this.dogEl.className = 'entity dog';
    this.dogEl.innerHTML = `<div class="dog-body"><span class="dog-emoji">🐕</span><div class="bark-ring"></div></div>`;
    this.entitiesEl.appendChild(this.dogEl);

    this.lastDiscCount = -1;
    this.lastTutorial = undefined;
    this.lastDialog = undefined;
    this.rescale();
  }

  private setHud(key: string, html: string): void {
    const el = this.hud.get(key);
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }

  private updateHud(): void {
    const st = useMistStore.getState();
    const level = st.currentLevel!;
    const dog = st.dog!;
    const timeLimit = level.objective.timeLimit;
    const maxBarks = level.constraints.maxBarks;

    this.setHud('name', esc(level.name));
    this.setHud('sheep', `🐑 ${st.sheepInPen}/${st.totalSheep}`);
    if (timeLimit) {
      const remaining = Math.max(0, timeLimit - st.timer);
      this.setHud('timer', `<span class="${remaining < timeLimit * 0.2 ? 'hud-urgent' : ''}">⏱ ${remaining.toFixed(0)}s</span>`);
    } else {
      this.setHud('timer', `⏱ ${st.timer.toFixed(1)}s`);
    }
    this.setHud('barks', maxBarks
      ? `<span class="${st.barksUsed > maxBarks * 0.8 ? 'hud-warn' : ''}">📢 ${st.barksUsed}/${maxBarks}</span>`
      : (dog.barkCooldown > 0 ? '<span class="hud-warn">📢 …</span>' : '📢 ready'));
    this.setHud('lost', st.sheepLost > 0 ? `<span class="hud-urgent">💔 ${st.sheepLost}</span>` : '');
    this.setHud('discoveries', st.discoveriesThisLevel.length > 0
      ? `<span class="hud-gold">✨ ${st.discoveriesThisLevel.length}/${level.discoveries.length}</span>` : '');

    const staminaEl = this.hud.get('stamina');
    if (staminaEl) staminaEl.style.width = `${(dog.stamina / dog.staminaMax) * 100}%`;
    this.setHud('ability', dog.activeAbility ? esc(dog.activeAbility.replace(/_/g, ' ')) : '');

    const abilityBox = this.root.querySelector('[data-hud-box="ability"]') as HTMLElement;
    if (abilityBox) abilityBox.style.display = dog.abilities.length ? '' : 'none';
    this.setHud('abilityName', esc(dog.activeAbility?.replace(/_/g, ' ') ?? 'none'));
    const mobileAbility = this.root.querySelector('[data-ref="mobileAbility"]') as HTMLElement;
    if (mobileAbility) {
      mobileAbility.style.display = dog.abilities.length ? '' : 'none';
      mobileAbility.textContent = `Q: ${dog.activeAbility?.replace(/_/g, ' ') ?? 'Ability'}`;
    }
  }

  private updateDog(): void {
    const dog = useMistStore.getState().dog!;
    if (!this.dogEl) return;
    this.dogEl.style.transform = `translate(${dog.pos.x * TILE_SIZE}px, ${dog.pos.y * TILE_SIZE}px)`;
    const emoji = this.dogEl.querySelector('.dog-emoji') as HTMLElement;
    emoji.style.transform = `scaleX(${dog.facing === 'left' ? -1 : 1})`;
    this.dogEl.classList.toggle('barking', dog.isBarking);
    const body = this.dogEl.querySelector('.dog-body') as HTMLElement;
    const size = dog.barkRadius * TILE_SIZE * 2;
    const ring = this.dogEl.querySelector('.bark-ring') as HTMLElement;
    ring.style.width = `${size}px`;
    ring.style.height = `${size}px`;
    body.classList.toggle('moving', dog.isMoving);
  }

  private updateSheep(): void {
    const st = useMistStore.getState();
    const seen = new Set<string>();
    for (const s of st.sheep) {
      if (s.isInPen || s.isLost) continue;
      seen.add(s.id);
      let el = this.sheepEls.get(s.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'entity sheep';
        el.innerHTML = `<div class="sheep-body" style="background:${esc(s.color)}">
          <span class="sheep-eye">👁</span>
          <span class="sheep-mood sheep-sad">😟</span>
          <span class="sheep-mood sheep-stubborn">😤</span>
        </div>`;
        this.sheepEls.set(s.id, el);
        this.entitiesEl.appendChild(el);
      }
      el.style.transform = `translate(${s.pos.x * TILE_SIZE + 4}px, ${s.pos.y * TILE_SIZE + 4}px)`;
      const eye = el.querySelector('.sheep-eye') as HTMLElement;
      eye.className = `sheep-eye eye-${s.facing}`;
      (el.querySelector('.sheep-sad') as HTMLElement).style.display = s.happiness < 30 ? '' : 'none';
      (el.querySelector('.sheep-stubborn') as HTMLElement).style.display = s.personality === 'stubborn' ? '' : 'none';
    }
    for (const [id, el] of this.sheepEls) {
      if (!seen.has(id)) {
        el.remove();
        this.sheepEls.delete(id);
      }
    }
  }

  private updateCollectibles(): void {
    const st = useMistStore.getState();
    const seen = new Set<string>();
    for (const c of st.collectibles) {
      if (c.discovered) continue;
      seen.add(c.id);
      let el = this.collectibleEls.get(c.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'entity collectible';
        el.innerHTML = `<div class="collectible-bob">${collectibleIcon(c.collectibleType)}<span class="collectible-sparkle">✦</span></div>`;
        el.style.left = `${c.pos.x * TILE_SIZE}px`;
        el.style.top = `${c.pos.y * TILE_SIZE}px`;
        this.collectibleEls.set(c.id, el);
        this.entitiesEl.appendChild(el);
      }
    }
    for (const [id, el] of this.collectibleEls) {
      if (!seen.has(id)) {
        el.remove();
        this.collectibleEls.delete(id);
      }
    }
  }

  private updateParticles(): void {
    const particles = useMistStore.getState().particles;
    // Few dozen at most — rebuild per frame is fine.
    let html = '';
    for (const p of particles) {
      html += `<div class="particle" style="left:${p.pos.x * TILE_SIZE}px;top:${p.pos.y * TILE_SIZE}px;width:${p.size}px;height:${p.size}px;background:${p.color};opacity:${(p.life / p.maxLife).toFixed(2)}"></div>`;
    }
    if (this.particlesEl.innerHTML !== html) this.particlesEl.innerHTML = html;
  }

  private updateWeather(): void {
    const w = useMistStore.getState().weather.current;
    const cls = `weather-overlay weather-${w}`;
    if (this.weatherEl.className !== cls) {
      let inner = '';
      if (w === Weather.Rainy) {
        inner = Array.from({ length: 30 }).map((_, i) =>
          `<div class="rain-drop" style="left:${(i * 7 + 3) % 100}%;animation-delay:${i * 0.1}s"></div>`).join('');
      } else if (w === Weather.Snowy) {
        inner = Array.from({ length: 20 }).map((_, i) =>
          `<div class="snow-flake" style="left:${(i * 11 + 5) % 100}%;animation-delay:${i * 0.3}s"></div>`).join('');
      }
      this.weatherEl.innerHTML = inner;
      this.weatherEl.className = cls;
    }
  }

  private updateOverlay(): void {
    const st = useMistStore.getState();
    const dialog = st.currentDialog;
    const tutorial = st.activeTutorial;
    const discCount = st.discoveriesThisLevel.length;

    if (dialog !== this.lastDialog || tutorial !== this.lastTutorial || discCount !== this.lastDiscCount) {
      this.lastDialog = dialog;
      this.lastTutorial = tutorial;
      this.lastDiscCount = discCount;
      let html = '';
      if (dialog) {
        html += dialogHtml(dialog);
      } else {
        if (tutorial && useMistStore.getState().saveData.showTutorials) {
          html += `<div class="tutorial-toast"><div class="card tutorial-card">${esc(tutorial.text)}</div></div>`;
        }
        if (discCount > 0) {
          html += `<div class="discovery-toast">✨ ${discCount} discover${discCount > 1 ? 'ies' : 'y'} found!</div>`;
        }
      }
      this.overlayEl.innerHTML = html;
    }
  }

  private updatePause(): void {
    const paused = useMistStore.getState().isPaused;
    if (paused !== this.lastPaused) {
      this.lastPaused = paused;
      this.pauseEl.hidden = !paused;
    }
  }
}
