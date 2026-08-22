// ============================================================
// MIST web port — Sandbox Lab: live flocking playground.
// Mirrors the sandbox in src/app/page.tsx: spawns real sheep via
// the shared procedural module and runs the real boids update.
// ============================================================

import { useMistStore } from '../src/lib/mist/engine';
import { LEVELS } from '../src/lib/mist/levels';
import { SeededRNG, SheepBreed, SheepEntity, Weather } from '../src/lib/mist/types';
import { generateTerrain, spawnSheep } from '../src/lib/mist/procedural';
import { DEFAULT_FLOCKING, updateFlocking } from '../src/lib/mist/flocking';
import { TileType, TileVariant } from '../src/lib/mist/types';
import { esc } from './util';

const GRID_W = 16;
const GRID_H = 12;

export class SandboxView {
  private root: HTMLElement;
  private sheep: SheepEntity[] = [];
  private sheepEls: HTMLElement[] = [];
  private canvasEl: HTMLElement | null = null;
  private rafId = 0;
  private lastT = 0;
  running = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.render();
  }

  private render(): void {
    const { sandboxParams } = useMistStore.getState();
    const weatherOptions = Object.values(Weather).map(w =>
      `<option value="${w}" ${sandboxParams.weather === w ? 'selected' : ''}>${w}</option>`).join('');

    this.root.innerHTML = `
    <div class="screen screen-menu screen-sandbox">
      <div class="panel panel-wide">
        <div class="panel-header">
          <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
          <h2>Sandbox Lab</h2>
        </div>
        <p class="panel-blurb">Experiment with flocking parameters! Adjust the sliders and watch how the sheep behavior changes. This is how AI researchers explore emergent behavior.</p>
        <div class="sandbox-controls">
          ${([
            ['separation', 'Separation', 0, 5, 0.1, 'How much sheep avoid each other'],
            ['alignment', 'Alignment', 0, 5, 0.1, "How much sheep match their neighbors' direction"],
            ['cohesion', 'Cohesion', 0, 5, 0.1, 'How much sheep move toward the group center'],
            ['sheepCount', 'Sheep Count', 2, 30, 1, 'More sheep = more complex emergence'],
          ] as const).map(([key, label, min, max, step, hint]) => `
          <div class="card sandbox-slider">
            <label>${label}: <b data-sandbox-label="${key}">${sandboxParams[key]}</b></label>
            <input type="range" min="${min}" max="${max}" step="${step}" value="${sandboxParams[key]}" data-sandbox="${key}">
            <p class="sandbox-hint">${esc(hint)}</p>
          </div>`).join('')}
          <div class="card sandbox-slider">
            <label>Weather</label>
            <select data-sandbox-weather>${weatherOptions}</select>
            <p class="sandbox-hint">Applies on (re)start</p>
          </div>
        </div>
        <button class="btn btn-primary btn-big" data-action="sandbox-start">${this.running ? 'Restart Simulation' : 'Start Simulation'}</button>
        <div class="sandbox-canvas" data-ref="canvas" ${this.sheep.length ? '' : 'hidden'}></div>
      </div>
    </div>`;
    this.canvasEl = this.root.querySelector('[data-ref="canvas"]');
    if (this.sheep.length) this.rebuildSheepEls();
  }

  start(): void {
    const { sandboxParams } = useMistStore.getState();
    const rng = new SeededRNG(999);
    const grid = generateTerrain(GRID_W, GRID_H, 999, sandboxParams.weather);
    this.sheep = spawnSheep({
      ...LEVELS[1],
      sheepCount: sandboxParams.sheepCount,
      sheepBreeds: Object.values(SheepBreed),
      terrainSeed: 999,
      weather: sandboxParams.weather,
      gridSize: { x: GRID_W, y: GRID_H },
      obstacles: [],
      discoveries: [],
      objective: { type: 'herd_all', description: '' },
      dialogIntro: { id: 's', speaker: 'narrator', text: '' },
      dialogOutro: { id: 's', speaker: 'narrator', text: '' },
      parentLayerContent: { title: '', conceptName: '', whatHappened: '', aiConnection: '', tryAtHome: '', ageAppropriate: '' },
    }, grid, rng);

    this.running = true;
    // Refresh button label + reveal canvas without losing slider focus state
    const btn = this.root.querySelector('[data-action="sandbox-start"]');
    if (btn) btn.textContent = 'Restart Simulation';
    if (this.canvasEl) {
      this.canvasEl.hidden = false;
      this.rebuildSheepEls();
    }

    if (!this.rafId) {
      this.lastT = performance.now();
      const loop = (time: number) => {
        this.rafId = requestAnimationFrame(loop);
        const dt = Math.min((time - this.lastT) / 1000, 0.05);
        this.lastT = time;
        this.tick(dt);
      };
      this.rafId = requestAnimationFrame(loop);
    }
  }

  private rebuildSheepEls(): void {
    if (!this.canvasEl) return;
    this.canvasEl.innerHTML = '';
    this.sheepEls = this.sheep.map(s => {
      const el = document.createElement('div');
      el.className = 'sandbox-sheep';
      el.style.backgroundColor = s.color;
      this.canvasEl!.appendChild(el);
      return el;
    });
  }

  private tick(dt: number): void {
    if (!this.running || !this.sheep.length) return;
    const { separation, alignment, cohesion } = useMistStore.getState().sandboxParams;
    const flockParams = { ...DEFAULT_FLOCKING, separation, alignment, cohesion };
    const fakeGrid = Array.from({ length: GRID_H }, () =>
      Array.from({ length: GRID_W }, () => ({
        type: TileType.Grass, variant: TileVariant.A, walkable: true, swimable: false, elevation: 0,
      })));
    updateFlocking(this.sheep, null, fakeGrid, GRID_W, GRID_H, flockParams, dt);
    for (let i = 0; i < this.sheep.length; i++) {
      const s = this.sheep[i];
      s.pos.x = Math.max(0.5, Math.min(GRID_W - 0.5, s.pos.x + s.vel.x * dt));
      s.pos.y = Math.max(0.5, Math.min(GRID_H - 0.5, s.pos.y + s.vel.y * dt));
      const el = this.sheepEls[i];
      if (el) {
        el.style.left = `${(s.pos.x / GRID_W) * 100}%`;
        el.style.top = `${(s.pos.y / GRID_H) * 100}%`;
      }
    }
  }

  /** Slider moved: update the store param and its label live. */
  onParamInput(key: string, value: number): void {
    useMistStore.getState().setSandboxParam(key, key === 'sheepCount' ? Math.round(value) : value);
    const label = this.root.querySelector(`[data-sandbox-label="${key}"]`);
    if (label) label.textContent = String(key === 'sheepCount' ? Math.round(value) : value);
  }

  onWeatherChange(value: string): void {
    useMistStore.getState().setSandboxParam('weather', value);
  }

  destroy(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.sheep = [];
    this.sheepEls = [];
  }
}
