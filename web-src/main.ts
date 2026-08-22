// ============================================================
// MIST web port — entry point.
// Wires the DOM to the real zustand store from src/lib/mist:
// game loop, keyboard + touch input, screen routing, audio bleeps.
// No React, no server, no fetch — persistence is localStorage only
// (handled inside src/lib/mist/save.ts, key 'mist_save_data').
// ============================================================

import { useMistStore } from '../src/lib/mist/engine';
import { Direction, GameScreen } from '../src/lib/mist/types';
import { saveSave } from '../src/lib/mist/save';
import { playSound } from '../src/lib/game/audio';
import {
  renderTitle, renderLevelSelect, renderLevelComplete, renderSkillTree,
  renderCollection, renderDaily, renderSettings, renderFarm, setCollectionTab,
} from './screens';
import { renderTeachings } from './teachings';
import { GameView } from './gameview';
import { SandboxView } from './sandbox';

const app = document.getElementById('app')!;

// ------------------------------------------------------------
// Routing — 'teachings' is a UI-only screen layered on top of the
// store's GameScreen union.
// ------------------------------------------------------------
type UiScreen = GameScreen | 'teachings';
let uiScreen: UiScreen = 'title';
let returnScreen: GameScreen = 'title';
let gameView: GameView | null = null;
let sandboxView: SandboxView | null = null;
let mobileDir: Direction = 'none';
let lastMobileDir: Direction = 'none';

function sfxAllowed(): boolean {
  return useMistStore.getState().saveData.sfxVolume > 0;
}
function sfx(name: Parameters<typeof playSound>[0]): void {
  if (!sfxAllowed()) return;
  try { playSound(name); } catch { /* audio unavailable — ignore */ }
}

function render(): void {
  if (uiScreen !== 'game' && gameView) gameView = null;
  if (uiScreen !== 'sandbox' && sandboxView) { sandboxView.destroy(); sandboxView = null; }

  switch (uiScreen) {
    case 'title': renderTitle(app); break;
    case 'level_select': renderLevelSelect(app); break;
    case 'game': gameView = new GameView(app); gameView.update(); break;
    case 'level_complete': renderLevelComplete(app); break;
    case 'skill_tree': renderSkillTree(app); break;
    case 'collection_book': renderCollection(app); break;
    case 'daily_challenge': renderDaily(app); break;
    case 'sandbox': sandboxView = new SandboxView(app); break;
    case 'settings': renderSettings(app); break;
    case 'farm': renderFarm(app); break;
    case 'teachings': renderTeachings(app); break;
    default: renderTitle(app);
  }
}

function goTo(screen: GameScreen): void {
  uiScreen = screen;
  useMistStore.getState().setScreen(screen);
  render();
}

// ------------------------------------------------------------
// Store subscription — re-render static screens when the store's
// screen or save data changes; the game screen renders per frame.
// ------------------------------------------------------------
useMistStore.subscribe((state, prev) => {
  if (uiScreen === 'teachings') return; // stay until user backs out

  if (state.screen !== prev.screen) {
    uiScreen = state.screen;
    render();
    if (state.screen === 'level_complete') sfx('complete');
    return;
  }
  if (state.screen === 'game') return; // per-frame updates handle it
  if (suppressScreenRender) { suppressScreenRender = false; return; }
  if (state.saveData !== prev.saveData || state.currentDialog !== prev.currentDialog) {
    render();
  }
});

// Set when a control updates the store but manages its own DOM (settings
// sliders mid-drag), so the subscription doesn't rebuild the screen.
let suppressScreenRender = false;

// ------------------------------------------------------------
// Action dispatch (event delegation — survives re-renders)
// ------------------------------------------------------------
app.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
  if (!target) return;
  const action = target.dataset.action!;
  const arg = target.dataset.arg ?? '';
  const store = useMistStore.getState();

  switch (action) {
    case 'nav': goTo(arg as GameScreen); break;
    case 'new-game':
      if (confirm('Start a new game? Your current progress will be erased.')) {
        store.resetSave(); // sets screen to 'title'
        uiScreen = 'title';
        render();
      }
      break;
    case 'start-level': sfx('quest'); store.startLevel(arg); break;
    case 'daily-start': store.startDailyChallenge(); break;
    case 'unlock-skill': store.unlockSkillAction(arg); sfx('levelup'); break;
    case 'collection-tab':
      setCollectionTab(arg as 'stickers' | 'discoveries' | 'breeds');
      render();
      break;
    case 'teachings-open':
      returnScreen = uiScreen === 'teachings' ? 'title' : (uiScreen as GameScreen);
      uiScreen = 'teachings';
      render();
      break;
    case 'teachings-back': goTo(returnScreen); break;
    case 'reset-save':
      if (confirm('Reset all progress? This cannot be undone!')) {
        store.resetSave();
        uiScreen = 'title';
        render();
      }
      break;
    case 'dialog-advance': store.advanceDialog(); break;
    case 'dialog-choice': e.stopPropagation(); store.advanceDialog(arg); break;
    case 'pause-resume': useMistStore.setState({ isPaused: false }); break;
    case 'bark': store.bark(); break;
    case 'ability': store.useAbility(); break;
    case 'sandbox-start': sandboxView?.start(); break;
  }
});

// Settings sliders/toggles + sandbox sliders (input events, not clicks)
app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset.setting) {
    const store = useMistStore.getState();
    const key = el.dataset.setting;
    const value = el.type === 'checkbox' ? el.checked : parseFloat(el.value);
    const newSave = { ...store.saveData, [key]: value };
    saveSave(newSave);
    suppressScreenRender = true; // keep slider focus; update the label inline
    useMistStore.setState({ saveData: newSave });
    if (el.type !== 'checkbox') {
      const label = el.closest('label');
      if (label) {
        label.childNodes[0].textContent = label.childNodes[0].textContent!.replace(/\d+%/, `${Math.round((value as number) * 100)}%`);
      }
    }
  } else if (el.dataset.sandbox && sandboxView) {
    sandboxView.onParamInput(el.dataset.sandbox, parseFloat(el.value));
  }
});
app.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.dataset.sandboxWeather !== undefined && sandboxView) {
    sandboxView.onWeatherChange(el.value);
  }
});

// ------------------------------------------------------------
// Keyboard input (mirrors page.tsx: WASD/arrows, Space bark,
// E advance/interact, Q ability, Esc pause)
// ------------------------------------------------------------
const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', ' ', 'Escape', 'e', 'E', 'q', 'Q',
]);
window.addEventListener('keydown', (e) => {
  if (GAME_KEYS.has(e.key)) e.preventDefault();
  const st = useMistStore.getState();
  // Space/Enter also advances dialog (engine's Space handler only barks)
  if (st.screen === 'game' && st.currentDialog && (e.key === ' ' || e.key === 'Enter')) {
    if (!st.currentDialog.choices?.length) st.advanceDialog();
    return;
  }
  st.handleKeyDown(e.key);
});
window.addEventListener('keyup', (e) => {
  useMistStore.getState().handleKeyUp(e.key);
});

// ------------------------------------------------------------
// Mobile D-pad (touch + mouse so it also works in desktop browsers)
// ------------------------------------------------------------
function setMobileDir(dir: Direction): void {
  mobileDir = dir;
}
app.addEventListener('touchstart', (e) => {
  const btn = (e.target as HTMLElement).closest('[data-dir]') as HTMLElement | null;
  if (btn) { e.preventDefault(); setMobileDir(btn.dataset.dir as Direction); }
}, { passive: false });
app.addEventListener('touchend', () => setMobileDir('none'));
app.addEventListener('touchcancel', () => setMobileDir('none'));
app.addEventListener('mousedown', (e) => {
  const btn = (e.target as HTMLElement).closest('[data-dir]') as HTMLElement | null;
  if (btn) setMobileDir(btn.dataset.dir as Direction);
});
window.addEventListener('mouseup', () => setMobileDir('none'));

window.addEventListener('resize', () => gameView?.rescale());

// ------------------------------------------------------------
// Game loop — requestAnimationFrame → store.updateGame(dt),
// then push the latest state into the DOM game view.
// ------------------------------------------------------------
let lastTime = 0;
function loop(time: number): void {
  requestAnimationFrame(loop);
  if (!lastTime) { lastTime = time; return; }
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;

  const st = useMistStore.getState();
  if (st.screen !== 'game' || !gameView) return;

  // Merge mobile D-pad direction with keyboard input (from page.tsx):
  // touch release clears only a touch-set direction, never the keyboard's.
  if (mobileDir !== 'none') {
    if (st.input.direction !== mobileDir) {
      useMistStore.setState({ input: { ...st.input, direction: mobileDir } });
    }
    lastMobileDir = mobileDir;
  } else if (lastMobileDir !== 'none') {
    if (st.input.direction === lastMobileDir) {
      useMistStore.setState({ input: { ...st.input, direction: 'none' } });
    }
    lastMobileDir = 'none';
  }

  const prevBarks = st.barksUsed;
  const prevDisc = st.discoveriesThisLevel.length;

  st.updateGame(dt);

  const after = useMistStore.getState();
  if (after.barksUsed > prevBarks) sfx('bark');
  if (after.discoveriesThisLevel.length > prevDisc) sfx('discover');

  gameView.update();
}

// ------------------------------------------------------------
// Boot
// ------------------------------------------------------------
useMistStore.getState().init(); // loads localStorage save
uiScreen = useMistStore.getState().screen;
render();
requestAnimationFrame(loop);
