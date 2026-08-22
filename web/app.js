"use strict";
(() => {
  // ---- Quilt View (live sheet hosted by the mist-quilt worker) ----
  const QUILT_VIEW_URL = "https://mist-quilt.casey-digennaro.workers.dev/view";
  function openQuilt() {
    closeQuilt();
    const wrap = document.createElement("div");
    wrap.id = "quilt-overlay";
    wrap.innerHTML = `
      <style>
        #quilt-overlay { position:fixed; inset:0; z-index:9999; background:rgba(2,6,23,.86); display:flex; flex-direction:column; }
        #quilt-overlay .qbar { display:flex; align-items:center; gap:10px; padding:10px 16px; color:#fcd34d; font-weight:700; background:#0f172a; border-bottom:1px solid #1e293b; }
        #quilt-overlay .qbar small { color:#94a3b8; font-weight:400; }
        #quilt-overlay .qclose { margin-left:auto; background:#1e293b; color:#e2e8f0; border:none; border-radius:8px; padding:6px 12px; cursor:pointer; font-weight:700; }
        #quilt-overlay iframe { flex:1; width:100%; border:none; background:#020617; }
      </style>
      <div class="qbar">🪡 QUILT VIEW <small>the game IS the lesson — watch the cells talk</small><button class="qclose">✕ Close</button></div>
      <iframe src="${QUILT_VIEW_URL}" title="Quilt View"></iframe>`;
    document.body.appendChild(wrap);
    wrap.querySelector(".qclose").addEventListener("click", closeQuilt);
    const esc = (e) => { if (e.key === "Escape") { closeQuilt(); window.removeEventListener("keydown", esc); } };
    window.addEventListener("keydown", esc);
  }
  function closeQuilt() { document.getElementById("quilt-overlay")?.remove(); }
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-action='quilt-open']");
    if (t) openQuilt();
  });
  // ---- Quilt ticker: feed the live sheet at 2 Hz while a level runs ----
  const QUILT_URL = "https://mist-quilt.casey-digennaro.workers.dev";
  const headingFrom = (facing, vx, vy) => {
    if (Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01)
      return { up: 0, right: 90, down: 180, left: 270 }[facing] ?? 0;
    let deg = (Math.atan2(vx, -vy) * 180) / Math.PI;
    return Math.round(((deg % 360) + 360) % 360);
  };
  let lastAudioEvent = "\u2014", lastInPen = -1, lastDisc = -1, lastBarks = -1;
  const quiltTick = async () => {
    try {
      const st = useMistStore.getState();
      if (st.screen !== "game" || st.isComplete) return;
      const d = st.dog, px = [], py = [];
      for (const sh of st.sheep || []) { px.push(+sh.pos.x.toFixed(1)); py.push(+sh.pos.y.toFixed(1)); }
      if (d?.isBarking) lastAudioEvent = "bark";
      else if (st.sheepInPen !== lastInPen) { if (lastInPen >= 0) lastAudioEvent = "pen_success"; lastInPen = st.sheepInPen; }
      else if (st.discoveriesThisLevel.length !== lastDisc) { if (lastDisc >= 0) lastAudioEvent = "discover"; lastDisc = st.discoveriesThisLevel.length; }
      else if (st.barksUsed !== lastBarks) { if (lastBarks >= 0) lastAudioEvent = "bark"; lastBarks = st.barksUsed; }
      else if (Math.hypot(d?.vel?.x || 0, d?.vel?.y || 0) > 0.05) lastAudioEvent = "step_grass";
      const cells = {
        "dog.x": +(d?.pos?.x ?? 0).toFixed(2), "dog.y": +(d?.pos?.y ?? 0).toFixed(2),
        "dog.heading": headingFrom(d?.facing ?? "down", d?.vel?.x ?? 0, d?.vel?.y ?? 0),
        "dog.vx": +(d?.vel?.x ?? 0).toFixed(2), "dog.vy": +(d?.vel?.y ?? 0).toFixed(2),
        "dog.stamina": Math.round(d?.stamina ?? 0), "dog.isBarking": !!d?.isBarking, "dog.barksUsed": st.barksUsed,
        "flock.count": px.length, "flock.inPen": st.sheepInPen, "flock.lost": st.sheepLost,
        "flock.px": px, "flock.py": py,
        "weather.current": st.weather?.current ?? "clear", "weather.intensity": +(st.weather?.intensity ?? 0).toFixed(2),
        "weather.windX": +(st.weather?.windDir?.x ?? 0).toFixed(2), "weather.windY": +(st.weather?.windDir?.y ?? 0).toFixed(2),
        "level.name": st.currentLevel?.name ?? "\u2014", "level.timer": +(st.timer ?? 0).toFixed(1),
        "quest.discoveries": st.discoveriesThisLevel?.length ?? 0,
        "tts.state": st.currentDialog ? "speaking" : "idle",
        "tts.speaker": st.currentDialog?.speaker ?? "\u2014", "tts.text": st.currentDialog?.text ?? "",
        "audio.lastEvent": lastAudioEvent, "audio.events": lastAudioEvent === "\u2014" ? 0 : 1,
        "teach.unlocked": st.saveData?.unlockedSkills?.length ?? 0,
      };
      await fetch(QUILT_URL + "/tick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cells }) });
    } catch { /* offline: the game never waits on the sheet */ }
  };
  setInterval(quiltTick, 500);
  // node_modules/zustand/esm/vanilla.mjs
  var createStoreImpl = (createState) => {
    let state;
    const listeners = /* @__PURE__ */ new Set();
    const setState = (partial, replace) => {
      const nextState = typeof partial === "function" ? partial(state) : partial;
      if (!Object.is(nextState, state)) {
        const previousState = state;
        state = (replace != null ? replace : typeof nextState !== "object" || nextState === null) ? nextState : Object.assign({}, state, nextState);
        listeners.forEach((listener) => listener(state, previousState));
      }
    };
    const getState = () => state;
    const getInitialState = () => initialState;
    const subscribe = (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const api = { setState, getState, getInitialState, subscribe };
    const initialState = state = createState(setState, getState, api);
    return api;
  };
  var createStore = ((createState) => createState ? createStoreImpl(createState) : createStoreImpl);

  // src/lib/mist/types.ts
  var SheepBreed = /* @__PURE__ */ ((SheepBreed2) => {
    SheepBreed2["Wooly"] = "wooly";
    SheepBreed2["Merino"] = "merino";
    SheepBreed2["Highland"] = "highland";
    SheepBreed2["Suffolk"] = "suffolk";
    SheepBreed2["Dorper"] = "dorper";
    SheepBreed2["Jacob"] = "jacob";
    SheepBreed2["Soay"] = "soay";
    SheepBreed2["Valais"] = "valais";
    SheepBreed2["Navajo"] = "navajo";
    SheepBreed2["Katahdin"] = "katahdin";
    SheepBreed2["Cheviot"] = "cheviot";
    SheepBreed2["Romanov"] = "romanov";
    return SheepBreed2;
  })(SheepBreed || {});
  var SheepPersonality = /* @__PURE__ */ ((SheepPersonality2) => {
    SheepPersonality2["Follower"] = "follower";
    SheepPersonality2["Wanderer"] = "wanderer";
    SheepPersonality2["Leader"] = "leader";
    SheepPersonality2["Stubborn"] = "stubborn";
    SheepPersonality2["Curious"] = "curious";
    SheepPersonality2["Nervous"] = "nervous";
    SheepPersonality2["Brave"] = "brave";
    SheepPersonality2["Lazy"] = "lazy";
    return SheepPersonality2;
  })(SheepPersonality || {});
  var Weather = /* @__PURE__ */ ((Weather2) => {
    Weather2["Clear"] = "clear";
    Weather2["Cloudy"] = "cloudy";
    Weather2["Rainy"] = "rainy";
    Weather2["Foggy"] = "foggy";
    Weather2["Snowy"] = "snowy";
    Weather2["Windy"] = "windy";
    Weather2["Golden"] = "golden";
    Weather2["Starry"] = "starry";
    return Weather2;
  })(Weather || {});
  var RANK_ORDER = ["apprentice" /* Apprentice */, "journeyman" /* Journeyman */, "master" /* Master */, "elder" /* Elder */];
  var RANK_COLORS = {
    ["apprentice" /* Apprentice */]: "#8B9467",
    // Muted green
    ["journeyman" /* Journeyman */]: "#C4956A",
    // Warm bronze
    ["master" /* Master */]: "#7B8FA8",
    // Steel blue
    ["elder" /* Elder */]: "#D4A843"
    // Gold
  };
  var RANK_LABELS = {
    ["apprentice" /* Apprentice */]: "Apprentice Pup",
    ["journeyman" /* Journeyman */]: "Journeyman Dog",
    ["master" /* Master */]: "Master Shepherd",
    ["elder" /* Elder */]: "Elder Guardian"
  };
  var SeededRNG = class {
    constructor(seed) {
      this.seed = seed;
    }
    next() {
      this.seed = (this.seed * 16807 + 0) % 2147483647;
      return this.seed / 2147483647;
    }
    nextInt(min, max) {
      return Math.floor(this.next() * (max - min + 1)) + min;
    }
    nextBool(probability = 0.5) {
      return this.next() < probability;
    }
    shuffle(array) {
      const result = [...array];
      for (let i = result.length - 1; i > 0; i--) {
        const j = this.nextInt(0, i);
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    }
    pick(array) {
      return array[this.nextInt(0, array.length - 1)];
    }
  };
  var TILE_SIZE = 48;
  var DOG_SPEED = 3.5;
  var SHEEP_BASE_SPEED = 2;
  var BARK_BASE_RADIUS = 3.5;
  var BARK_COOLDOWN = 0.4;
  var STAMINA_MAX = 100;
  var STAMINA_DRAIN_RATE = 8;
  var STAMINA_REGEN_RATE = 15;
  var FLOCK_DETECT_RADIUS = 5;
  var SEPARATION_RADIUS = 1.2;

  // src/lib/mist/flocking.ts
  var DEFAULT_FLOCKING = {
    separation: 1.5,
    alignment: 1,
    cohesion: 1,
    barkInfluence: 3,
    dogFear: 2,
    penAttraction: 0.5,
    speed: SHEEP_BASE_SPEED,
    personalityMod: 0.5
  };
  var RANK_FLOCKING_PRESETS = {
    apprentice: {
      ...DEFAULT_FLOCKING,
      separation: 1,
      // Sheep clump together more (easy to herd)
      alignment: 0.5,
      // They don't coordinate well
      cohesion: 2,
      // Strong pull together (easy herding)
      dogFear: 3,
      // Very responsive to dog (forgiving)
      penAttraction: 0.2
    },
    journeyman: {
      ...DEFAULT_FLOCKING,
      separation: 1.5,
      alignment: 1,
      // Start forming proper flocks
      cohesion: 1.2,
      dogFear: 2,
      penAttraction: 0.5
    },
    master: {
      ...DEFAULT_FLOCKING,
      separation: 2,
      // More independent sheep (harder)
      alignment: 1.5,
      // Better coordinated flocks
      cohesion: 0.8,
      // Less clumping
      dogFear: 1.5,
      // Less responsive to dog
      penAttraction: 0.3
    },
    elder: {
      ...DEFAULT_FLOCKING,
      separation: 2.5,
      // Very spread out
      alignment: 2,
      // Highly coordinated — emergence visible
      cohesion: 0.5,
      // Minimal clumping
      dogFear: 1,
      // Barely responsive to dog
      penAttraction: 0.1,
      personalityMod: 1
      // Personalities fully expressed
    }
  };
  var PERSONALITY_MODS = {
    follower: { cohesion: 1.5, alignment: 1.3, separation: 0.8 },
    wanderer: { cohesion: 0.5, alignment: 0.3, separation: 1.8 },
    leader: { alignment: 1.5, dogFear: 0.7 },
    stubborn: { barkInfluence: 0.3, dogFear: 0.5, cohesion: 0.4 },
    curious: { barkInfluence: 1.5, dogFear: 0.8 },
    nervous: { dogFear: 3, separation: 2, speed: SHEEP_BASE_SPEED * 1.3 },
    brave: { dogFear: 0.5, barkInfluence: 0.8, speed: SHEEP_BASE_SPEED * 1.1 },
    lazy: { speed: SHEEP_BASE_SPEED * 0.6, cohesion: 1.5 }
  };
  function vec2Add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
  }
  function vec2Sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  }
  function vec2Scale(v, s) {
    return { x: v.x * s, y: v.y * s };
  }
  function vec2Len(v) {
    return Math.sqrt(v.x * v.x + v.y * v.y);
  }
  function vec2Norm(v) {
    const l = vec2Len(v) || 1;
    return { x: v.x / l, y: v.y / l };
  }
  function vec2Dist(a, b) {
    return vec2Len(vec2Sub(a, b));
  }
  function clampVec(v, maxLen) {
    const l = vec2Len(v);
    if (l > maxLen) return vec2Scale(vec2Norm(v), maxLen);
    return v;
  }
  function updateFlocking(sheep, dog, grid, gridWidth, gridHeight, params, dt) {
    const penPos = { x: gridWidth - 4, y: gridHeight - 3 };
    for (const s of sheep) {
      if (s.isInPen || s.isLost) continue;
      s.neighbors = sheep.filter((other) => other.id !== s.id && !other.isInPen && !other.isLost && vec2Dist(s.pos, other.pos) < FLOCK_DETECT_RADIUS).map((other) => other.id);
    }
    for (const s of sheep) {
      if (s.isInPen || s.isLost) continue;
      const neighbors = sheep.filter((n) => s.neighbors.includes(n.id));
      const pMod = PERSONALITY_MODS[s.personality] || {};
      const sep = (params.separation + (pMod.separation ?? 0)) * params.personalityMod + params.separation * (1 - params.personalityMod);
      const ali = (params.alignment + (pMod.alignment ?? 0)) * params.personalityMod + params.alignment * (1 - params.personalityMod);
      const coh = (params.cohesion + (pMod.cohesion ?? 0)) * params.personalityMod + params.cohesion * (1 - params.personalityMod);
      const bark = params.barkInfluence + (pMod.barkInfluence ?? 0);
      const fear = params.dogFear + (pMod.dogFear ?? 0);
      const speed = pMod.speed ?? params.speed;
      let force = { x: 0, y: 0 };
      if (neighbors.length > 0) {
        let sepForce = { x: 0, y: 0 };
        let count = 0;
        for (const n of neighbors) {
          const d = vec2Dist(s.pos, n.pos);
          if (d < SEPARATION_RADIUS && d > 0) {
            const diff = vec2Scale(vec2Norm(vec2Sub(s.pos, n.pos)), 1 / d);
            sepForce = vec2Add(sepForce, diff);
            count++;
          }
        }
        if (count > 0) {
          sepForce = vec2Scale(sepForce, sep / count);
          force = vec2Add(force, sepForce);
        }
      }
      if (neighbors.length > 0) {
        let avgVel = { x: 0, y: 0 };
        for (const n of neighbors) {
          avgVel = vec2Add(avgVel, n.vel);
        }
        avgVel = vec2Scale(avgVel, 1 / neighbors.length);
        const aliForce = vec2Scale(avgVel, ali * 0.1);
        force = vec2Add(force, aliForce);
      }
      if (neighbors.length > 0) {
        let avgPos = { x: 0, y: 0 };
        for (const n of neighbors) {
          avgPos = vec2Add(avgPos, n.pos);
        }
        avgPos = vec2Scale(avgPos, 1 / neighbors.length);
        const toCenter = vec2Sub(avgPos, s.pos);
        const cohForce = vec2Scale(vec2Norm(toCenter), coh * 0.05);
        force = vec2Add(force, cohForce);
      }
      if (dog) {
        const dogDist = vec2Dist(s.pos, dog.pos);
        if (dogDist < BARK_BASE_RADIUS * 2 && dogDist > 0) {
          const awayFromDog = vec2Norm(vec2Sub(s.pos, dog.pos));
          const fearStrength = fear * (1 - dogDist / (BARK_BASE_RADIUS * 2));
          force = vec2Add(force, vec2Scale(awayFromDog, fearStrength));
        }
      }
      if (dog && dog.isBarking) {
        const barkDist = vec2Dist(s.pos, dog.pos);
        if (barkDist < BARK_BASE_RADIUS && barkDist > 0) {
          let barkDir;
          if (!dog.activeAbility || dog.activeAbility === "guide_bark" /* GuideBark */) {
            const facingDir = {
              up: { x: 0, y: -1 },
              down: { x: 0, y: 1 },
              left: { x: -1, y: 0 },
              right: { x: 1, y: 0 }
            };
            barkDir = facingDir[dog.facing] || { x: 0, y: -1 };
          } else {
            barkDir = vec2Norm(vec2Sub(s.pos, dog.pos));
          }
          const barkForce = vec2Scale(barkDir, bark * (1 - barkDist / BARK_BASE_RADIUS));
          force = vec2Add(force, barkForce);
        }
        if (dog.activeAbility === "scatter_bark" /* ScatterBark */) {
          const away = vec2Norm(vec2Sub(s.pos, dog.pos));
          force = vec2Add(force, vec2Scale(away, bark * 2));
        }
        if (dog.activeAbility === "calm_bark" /* CalmBark */) {
          s.happiness = Math.min(100, s.happiness + 15);
        }
        if (dog.activeAbility === "howl" /* Howl */) {
          const toward = vec2Norm(vec2Sub(dog.pos, s.pos));
          force = vec2Add(force, vec2Scale(toward, bark * 1.5));
        }
      }
      const distToPen = vec2Dist(s.pos, penPos);
      if (distToPen < 8 && distToPen > 0.5) {
        const towardPen = vec2Norm(vec2Sub(penPos, s.pos));
        const penForce = vec2Scale(towardPen, params.penAttraction * (1 - distToPen / 8));
        force = vec2Add(force, penForce);
      }
      const lookAhead = [
        { x: s.pos.x + 1, y: s.pos.y },
        { x: s.pos.x - 1, y: s.pos.y },
        { x: s.pos.x, y: s.pos.y + 1 },
        { x: s.pos.x, y: s.pos.y - 1 }
      ];
      for (const look of lookAhead) {
        const lx = Math.round(look.x);
        const ly = Math.round(look.y);
        const tile = grid[ly]?.[lx];
        if (tile && !tile.walkable) {
          const awayFromWall = vec2Norm(vec2Sub(s.pos, look));
          force = vec2Add(force, vec2Scale(awayFromWall, 2));
        }
      }
      const margin = 1.5;
      if (s.pos.x < margin) force.x += (margin - s.pos.x) * 2;
      if (s.pos.x > gridWidth - 1 - margin) force.x -= (s.pos.x - (gridWidth - 1 - margin)) * 2;
      if (s.pos.y < margin) force.y += (margin - s.pos.y) * 2;
      if (s.pos.y > gridHeight - 1 - margin) force.y -= (s.pos.y - (gridHeight - 1 - margin)) * 2;
      const damping = 0.92;
      s.vel = {
        x: s.vel.x * damping + force.x * dt,
        y: s.vel.y * damping + force.y * dt
      };
      const maxSpeed = speed * dt;
      s.vel = clampVec(s.vel, maxSpeed);
      const newPos = vec2Add(s.pos, s.vel);
      const newTileX = Math.round(newPos.x);
      const newTileY = Math.round(newPos.y);
      const targetTile = grid[newTileY]?.[newTileX];
      if (targetTile?.walkable) {
        s.pos = newPos;
      } else if (targetTile?.swimable) {
        s.vel = vec2Scale(s.vel, -0.5);
      } else {
        const slideX = { ...newPos, y: s.pos.y };
        const slideY = { ...newPos, x: s.pos.x };
        const tileXCheck = grid[Math.round(slideX.y)]?.[Math.round(slideX.x)];
        const tileYCheck = grid[Math.round(slideY.y)]?.[Math.round(slideY.x)];
        if (tileXCheck?.walkable) {
          s.pos = slideX;
        } else if (tileYCheck?.walkable) {
          s.pos = slideY;
        } else {
          s.vel = vec2Scale(s.vel, -0.3);
        }
      }
      s.pos.x = Math.max(0.5, Math.min(gridWidth - 1.5, s.pos.x));
      s.pos.y = Math.max(0.5, Math.min(gridHeight - 1.5, s.pos.y));
      if (Math.abs(s.vel.x) > 0.01 || Math.abs(s.vel.y) > 0.01) {
        s.isMoving = true;
        if (Math.abs(s.vel.x) > Math.abs(s.vel.y)) {
          s.facing = s.vel.x > 0 ? "right" : "left";
        } else {
          s.facing = s.vel.y > 0 ? "down" : "up";
        }
        s.animFrame = (s.animFrame + dt * 6) % 4;
      } else {
        s.isMoving = false;
      }
      s.energy = Math.max(0, s.energy - 0.3 * dt);
      s.happiness = Math.max(0, s.happiness - 0.2 * dt);
    }
  }
  function checkPenEntries(sheep, gridWidth, gridHeight) {
    const penX = gridWidth - 6;
    const penY = gridHeight - 5;
    const newlyPenned = [];
    for (const s of sheep) {
      if (s.isInPen || s.isLost) continue;
      const inPen = s.pos.x >= penX + 1 && s.pos.x <= penX + 3 && s.pos.y >= penY + 1 && s.pos.y <= penY + 2;
      if (inPen) {
        s.isInPen = true;
        s.happiness = Math.min(100, s.happiness + 20);
        newlyPenned.push(s);
      }
    }
    return { newlyPenned, count: sheep.filter((s) => s.isInPen).length };
  }
  function checkLostSheep(sheep, gridWidth, gridHeight, dt) {
    const newlyLost = [];
    const margin = 1.5;
    for (const s of sheep) {
      if (s.isInPen || s.isLost) continue;
      const atEdge = s.pos.x < margin || s.pos.x > gridWidth - 1 - margin || s.pos.y < margin || s.pos.y > gridHeight - 1 - margin;
      if (atEdge) {
        s.energy = Math.max(0, s.energy - 30 * dt);
        if (s.energy <= 0) {
          s.isLost = true;
          newlyLost.push(s);
        }
      }
    }
    return newlyLost;
  }

  // src/lib/mist/procedural.ts
  function makeTile(type, walkable, swimable = false, elevation = 0, variant, rng) {
    const v = variant ?? ["a", "b", "c", "d"][rng ? rng.nextInt(0, 3) : Math.floor(Math.random() * 4)];
    return { type, variant: v, elevation, walkable, swimable };
  }
  function generateTerrain(width, height, seed, weather) {
    const rng = new SeededRNG(seed);
    const grid = [];
    const elevationMap = [];
    for (let y = 0; y < height; y++) {
      elevationMap[y] = [];
      for (let x = 0; x < width; x++) {
        const nx = x / width;
        const ny = y / height;
        const v1 = pseudoNoise(nx * 3, ny * 3, seed);
        const v2 = pseudoNoise(nx * 7, ny * 7, seed + 100) * 0.5;
        elevationMap[y][x] = (v1 + v2) / 1.5;
      }
    }
    for (let y = 0; y < height; y++) {
      grid[y] = [];
      for (let x = 0; x < width; x++) {
        const e = elevationMap[y][x];
        const isEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
        const isCorner = x <= 1 && y <= 1 || x >= width - 2 && y <= 1 || x <= 1 && y >= height - 2 || x >= width - 2 && y >= height - 2;
        if (isCorner) {
          grid[y][x] = makeTile(
            rng.nextBool(0.6) ? "tree" /* Tree */ : "rock" /* Rock */,
            false,
            false,
            Math.round(e * 3),
            void 0,
            rng
          );
        } else if (isEdge) {
          const roll = rng.next();
          if (roll < 0.35) {
            grid[y][x] = makeTile("tree" /* Tree */, false, false, Math.round(e * 3), void 0, rng);
          } else if (roll < 0.55) {
            grid[y][x] = makeTile("bush" /* Bush */, false, false, Math.round(e * 3), void 0, rng);
          } else if (roll < 0.65 && weather === "foggy" /* Foggy */) {
            grid[y][x] = makeTile("fog" /* Fog */, true, false, 0, void 0, rng);
          } else {
            grid[y][x] = makeTileFromElevation(e, rng, weather);
          }
        } else {
          grid[y][x] = makeTileFromElevation(e, rng, weather);
        }
      }
    }
    addWindingPath(grid, width, height, rng);
    addWaterFeatures(grid, elevationMap, width, height, rng);
    clearPenArea(grid, width, height);
    clearSpawnArea(grid, width, height);
    return grid;
  }
  function makeTileFromElevation(e, rng, weather) {
    if (e < 0.25) {
      if (weather === "snowy" /* Snowy */ && rng.nextBool(0.3)) {
        return makeTile("ice" /* Ice */, true, false, 0, void 0, rng);
      }
      if (weather === "rainy" /* Rainy */ && rng.nextBool(0.4)) {
        return makeTile("mud" /* Mud */, true, false, 0, void 0, rng);
      }
      const roll = rng.next();
      if (roll < 0.3) return makeTile("dirt" /* Dirt */, true, false, 0, void 0, rng);
      if (roll < 0.5) return makeTile("clover" /* Clover */, true, false, 0, void 0, rng);
      return makeTile("grass" /* Grass */, true, false, 0, void 0, rng);
    } else if (e < 0.5) {
      const roll = rng.next();
      if (roll < 0.15) return makeTile("flowers" /* Flowers */, true, false, 0, void 0, rng);
      if (roll < 0.3) return makeTile("tall_grass" /* TallGrass */, true, false, 1, void 0, rng);
      if (roll < 0.4) return makeTile("clover" /* Clover */, true, false, 0, void 0, rng);
      return makeTile("grass" /* Grass */, true, false, 0, void 0, rng);
    } else if (e < 0.75) {
      const roll = rng.next();
      if (roll < 0.1) return makeTile("path" /* Path */, true, false, 1, void 0, rng);
      if (roll < 0.2) return makeTile("tall_grass" /* TallGrass */, true, false, 1, void 0, rng);
      if (roll < 0.3 && rng.nextBool(0.3)) return makeTile("bush" /* Bush */, false, false, 2, void 0, rng);
      return makeTile("grass" /* Grass */, true, false, 1, void 0, rng);
    } else {
      const roll = rng.next();
      if (roll < 0.25) return makeTile("stone" /* Stone */, false, false, 2, void 0, rng);
      if (roll < 0.4) return makeTile("rock" /* Rock */, false, false, 3, void 0, rng);
      if (roll < 0.5) return makeTile("dirt" /* Dirt */, true, false, 2, void 0, rng);
      return makeTile("grass" /* Grass */, true, false, 1, void 0, rng);
    }
  }
  function addWindingPath(grid, width, height, rng) {
    let x = Math.floor(width * 0.3);
    let y = 1;
    while (y < height - 3) {
      if (y >= 0 && y < height && x >= 0 && x < width) {
        grid[y][x] = makeTile("path" /* Path */, true, false, 0, "a" /* A */, rng);
        if (rng.nextBool(0.4) && x + 1 < width) {
          grid[y][x + 1] = makeTile("path" /* Path */, true, false, 0, "b" /* B */, rng);
        }
      }
      y += 1;
      x += rng.nextInt(-1, 1);
      x = Math.max(2, Math.min(width - 3, x));
    }
  }
  function addWaterFeatures(grid, elevationMap, width, height, rng) {
    let lowestX = Math.floor(width / 2);
    let lowestY = Math.floor(height / 2);
    let lowestE = 1;
    for (let y = 3; y < height - 3; y++) {
      for (let x = 3; x < width - 3; x++) {
        if (elevationMap[y][x] < lowestE) {
          lowestE = elevationMap[y][x];
          lowestX = x;
          lowestY = y;
        }
      }
    }
    const pondSize = rng.nextInt(2, 3);
    for (let dy = -pondSize; dy <= pondSize; dy++) {
      for (let dx = -pondSize; dx <= pondSize; dx++) {
        const px = lowestX + dx;
        const py = lowestY + dy;
        if (px > 2 && px < width - 2 && py > 2 && py < height - 2) {
          if (Math.abs(dx) + Math.abs(dy) <= pondSize) {
            grid[py][px] = makeTile("water" /* Water */, false, true, 0, void 0, rng);
          } else if (Math.abs(dx) + Math.abs(dy) === pondSize + 1) {
            grid[py][px] = makeTile("dirt" /* Dirt */, true, false, 0, void 0, rng);
          }
        }
      }
    }
  }
  function clearPenArea(grid, width, height) {
    const penX = width - 6;
    const penY = height - 5;
    for (let dy = 0; dy < 4; dy++) {
      for (let dx = 0; dx < 5; dx++) {
        const x = penX + dx;
        const y = penY + dy;
        if (y < height && x < width) {
          if (dy === 0 || dy === 3 || dx === 0 || dx === 4) {
            grid[y][x] = makeTile("fence" /* Fence */, false, false, 0, "a" /* A */);
          } else {
            grid[y][x] = makeTile("pen_floor" /* PenFloor */, true, false, 0, "a" /* A */);
          }
        }
      }
    }
    if (penY + 1 < height) {
      grid[penY][penX + 2] = makeTile("gate" /* Gate */, true, false, 0, "a" /* A */);
    }
  }
  function clearSpawnArea(grid, width, height) {
    for (let y = 1; y < 4; y++) {
      for (let x = 1; x < 5; x++) {
        if (y < height && x < width) {
          grid[y][x] = makeTile("grass" /* Grass */, true, false, 0, "a" /* A */);
        }
      }
    }
  }
  function pseudoNoise(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 13.37) * 43758.5453123;
    return n - Math.floor(n);
  }
  var SHEEP_NAMES = [
    "Cotton",
    "Cloud",
    "Pebble",
    "Daisy",
    "Fern",
    "Maple",
    "Breeze",
    "Puddles",
    "Clover",
    "Bramble",
    "Sage",
    "Willow",
    "Hazel",
    "Frost",
    "Dusty",
    "Luna",
    "Biscuit",
    "Mossy",
    "Patches",
    "Woolly",
    "Snowball",
    "Thistle",
    "Poppy",
    "Ember",
    "Foggy",
    "Storm",
    "Cricket",
    "Honey"
  ];
  var BREED_COLORS = {
    ["wooly" /* Wooly */]: "#F5F5F0",
    ["merino" /* Merino */]: "#FFF8E7",
    ["highland" /* Highland */]: "#A0522D",
    ["suffolk" /* Suffolk */]: "#2D2D2D",
    ["dorper" /* Dorper */]: "#D2B48C",
    ["jacob" /* Jacob */]: "#F5F5F0",
    ["soay" /* Soay */]: "#8B7355",
    ["valais" /* Valais */]: "#2D2D2D",
    ["navajo" /* Navajo */]: "#DEB887",
    ["katahdin" /* Katahdin */]: "#FAEBD7",
    ["cheviot" /* Cheviot */]: "#FFF5EE",
    ["romanov" /* Romanov */]: "#696969"
  };
  function spawnSheep(level, grid, rng) {
    const sheep = [];
    const w = grid[0]?.length ?? 10;
    const h = grid.length;
    const personalities = Object.values(SheepPersonality);
    for (let i = 0; i < level.sheepCount; i++) {
      let pos;
      let attempts = 0;
      do {
        pos = {
          x: rng.nextInt(2, Math.floor(w * 0.6)),
          y: rng.nextInt(2, h - 4)
        };
        attempts++;
      } while (attempts < 100 && !grid[pos.y]?.[pos.x]?.walkable);
      const breed = level.sheepBreeds[i % level.sheepBreeds.length];
      const personality = personalities[rng.nextInt(0, personalities.length - 1)];
      const name = SHEEP_NAMES[i % SHEEP_NAMES.length];
      sheep.push({
        id: `sheep_${i}_${Date.now()}`,
        type: "sheep",
        pos,
        vel: { x: 0, y: 0 },
        targetPos: null,
        breed,
        personality,
        happiness: 70 + rng.nextInt(0, 30),
        energy: 80 + rng.nextInt(0, 20),
        isInPen: false,
        isLost: false,
        name,
        color: BREED_COLORS[breed],
        neighbors: [],
        flockId: `flock_${Math.floor(i / 4)}`,
        facing: rng.pick(["up", "down", "left", "right"]),
        animFrame: 0,
        isMoving: false
      });
    }
    return sheep;
  }
  function spawnCollectibles(level, grid, rng) {
    const collectibles = [];
    const w = grid[0]?.length ?? 10;
    const h = grid.length;
    for (const disc of level.discoveries) {
      let pos;
      let attempts = 0;
      do {
        switch (disc.posHint) {
          case "corner":
            pos = rng.nextBool() ? { x: rng.nextInt(3, 6), y: rng.nextInt(3, 6) } : { x: w - rng.nextInt(3, 6), y: h - rng.nextInt(3, 6) };
            break;
          case "center":
            pos = { x: Math.floor(w / 2) + rng.nextInt(-2, 2), y: Math.floor(h / 2) + rng.nextInt(-2, 2) };
            break;
          case "behind_obstacle":
            pos = { x: rng.nextInt(w * 0.3, w * 0.7) | 0, y: rng.nextInt(h * 0.3, h * 0.7) | 0 };
            break;
          default:
            pos = { x: rng.nextInt(2, w - 2), y: rng.nextInt(2, h - 2) };
        }
        attempts++;
      } while (attempts < 50 && (!grid[pos.y]?.[pos.x]?.walkable || collectibles.some((c) => Math.abs(c.pos.x - pos.x) < 2 && Math.abs(c.pos.y - pos.y) < 2)));
      collectibles.push({
        id: `collectible_${disc.conceptKey}_${Date.now()}`,
        type: "collectible",
        pos,
        collectibleType: disc.type,
        discovered: false,
        conceptKey: disc.conceptKey,
        sparkle: true
      });
    }
    return collectibles;
  }
  function spawnObstacles(level) {
    return level.obstacles.map((ob, i) => ({
      id: `obstacle_${i}`,
      type: "obstacle",
      pos: ob.pos,
      obstacleType: ob.type,
      destructible: ob.type !== "boulder",
      health: ob.type === "boulder" ? 999 : ob.type === "crumbling_wall" ? 1 : 3
    }));
  }

  // src/lib/mist/levels.ts
  var LEVELS = [
    // ========================================
    // APPRENTICE RANK — "Learning the Basics"
    // AI Concept Depth 1: Intuition
    // ========================================
    {
      id: "app-1",
      rank: "apprentice" /* Apprentice */,
      index: 1,
      name: "First Morning",
      subtitle: "The sheep need to find the pen",
      description: "Elder Bark shows you the basics of herding. Just get the sheep into the pen!",
      gridSize: { x: 14, y: 10 },
      aiConcept: {
        key: "input_output",
        name: "Input → Output",
        shortName: "Input/Output",
        rank: "apprentice" /* Apprentice */,
        depth: 1,
        metaphor: "You give directions (input), sheep move (output). Simple!",
        realExplanation: "Every AI system takes inputs and produces outputs. Your bark is like data going into a model, and the sheep movement is the prediction coming out.",
        parentExplanation: "Your child is learning the most fundamental AI concept: inputs and outputs. By barking (inputting a signal), they see the sheep react (output). This mirrors how any AI model receives data and produces a response.",
        keywords: ["input", "output", "signal", "response"],
        relatedConcepts: ["data", "prediction", "model"]
      },
      objective: { type: "herd_all", description: "Guide all 4 sheep into the pen" },
      constraints: {},
      terrainSeed: 1001,
      sheepCount: 4,
      sheepBreeds: ["wooly" /* Wooly */],
      obstacles: [],
      weather: "clear" /* Clear */,
      dialogIntro: {
        id: "app-1-intro",
        speaker: "elder_bark",
        text: "Welcome, little one! I am Elder Bark. Today you'll learn the first secret of shepherding: your bark is a signal. When you bark near the sheep, they move! Try guiding them into the pen — that fenced area down there.",
        emotion: "wise",
        choices: [
          { text: "I'll try my best!", nextId: "app-1-intro-2" },
          { text: "What if they don't listen?", nextId: "app-1-intro-alt" }
        ]
      },
      dialogOutro: {
        id: "app-1-outro",
        speaker: "elder_bark",
        text: "Wonderful! You see? Your bark (input) made the sheep move (output). This is the heart of how all thinking machines work — they take in signals and produce responses. Every AI, from voice assistants to self-driving cars, follows this same pattern!",
        emotion: "proud",
        unlockConcept: "input_output"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "what_is_ai", posHint: "corner" },
        { type: "sticker" /* Sticker */, conceptKey: "first_bark", posHint: "near_sheep" }
      ],
      parentLayerContent: {
        title: "Input → Output",
        conceptName: "Fundamentals of AI",
        whatHappened: "Your child used barks (inputs) to guide sheep (outputs) into the pen.",
        aiConnection: "This is the basic model of every AI system: data goes in, predictions come out. Think of it like asking a question and getting an answer.",
        tryAtHome: 'Play "robot chef" — give your child simple instructions (inputs) and have them perform actions (outputs). Then swap roles!',
        ageAppropriate: "Ages 5-8: Focus on the idea of cause and effect. Ages 9-12: Discuss how voice assistants work using this same principle."
      },
      tutorialSteps: [
        { id: "t1", text: "Use arrow keys or WASD to move your puppy!", highlight: "move", waitFor: "move" },
        { id: "t2", text: "Get close to the sheep and press SPACE to bark!", highlight: "bark", waitFor: "bark" },
        { id: "t3", text: "Guide the sheep toward the pen (the fenced area)", highlight: "pen", waitFor: "pen_reached" }
      ]
    },
    {
      id: "app-2",
      rank: "apprentice" /* Apprentice */,
      index: 2,
      name: "Flock Together",
      subtitle: "Sheep prefer to stay together",
      description: "The sheep follow each other! Use their natural tendency to stay close to move them as a group.",
      gridSize: { x: 16, y: 11 },
      aiConcept: {
        key: "patterns",
        name: "Patterns in Data",
        shortName: "Patterns",
        rank: "apprentice" /* Apprentice */,
        depth: 1,
        metaphor: "Sheep naturally group together — they follow patterns! AI finds patterns in data the same way.",
        realExplanation: "Machine learning is really about finding patterns. Just as sheep naturally cluster together, AI looks for groupings and trends in data that humans might miss.",
        parentExplanation: "Your child discovered that sheep stick together in groups — this is a pattern! AI systems do the same thing: they look for patterns in data to make predictions.",
        keywords: ["pattern", "grouping", "clustering", "trend"],
        relatedConcepts: ["input_output", "training"]
      },
      objective: { type: "herd_all", description: "Herd 6 sheep as a group — keep them close together!" },
      constraints: { maxBarks: 20 },
      terrainSeed: 1002,
      sheepCount: 6,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */],
      obstacles: [
        { type: "haybale" /* Haybale */, pos: { x: 8, y: 5 } }
      ],
      weather: "clear" /* Clear */,
      dialogIntro: {
        id: "app-2-intro",
        speaker: "elder_bark",
        text: "Notice how the sheep stick together? They follow simple rules: stay close to your neighbors, don't bump into each other, and go where the group goes. This is called FLOCKING — and it's a lot like how AI finds patterns!",
        emotion: "wise",
        choices: [
          { text: "Tell me more about flocking!", nextId: "app-2-intro-flock" },
          { text: "Let me try herding them!", nextId: "app-2-intro-go" }
        ]
      },
      dialogOutro: {
        id: "app-2-outro",
        speaker: "elder_bark",
        text: "You kept the flock together beautifully! That's exactly what AI does with data — it finds the natural groupings and patterns. When you see sheep clustering, think of AI clustering similar pictures or words together!",
        emotion: "proud",
        unlockConcept: "patterns"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "flocking_rules", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_merino", posHint: "behind_obstacle" }
      ],
      parentLayerContent: {
        title: "Finding Patterns",
        conceptName: "Pattern Recognition",
        whatHappened: "Your child herded sheep by using their natural tendency to flock together — a pattern of behavior.",
        aiConnection: "AI excels at finding patterns in data. Just as sheep naturally group together, AI groups similar images, words, or behaviors to make predictions.",
        tryAtHome: 'Sort a mixed bowl of fruit with your child. Ask: "What patterns do you see?" This is exactly what AI does with data!',
        ageAppropriate: "Ages 5-8: Focus on grouping and sorting. Ages 9-12: Discuss how Netflix recommends shows by finding viewing patterns."
      }
    },
    {
      id: "app-3",
      rank: "apprentice" /* Apprentice */,
      index: 3,
      name: "Rainy Day Herding",
      subtitle: "Weather changes everything",
      description: "A storm is coming! The sheep are nervous in the rain. Keep them calm and herd them quickly!",
      gridSize: { x: 16, y: 11 },
      aiConcept: {
        key: "noise",
        name: "Noise in Data",
        shortName: "Noise",
        rank: "apprentice" /* Apprentice */,
        depth: 1,
        metaphor: "Rain makes sheep behave unpredictably — just like noise in data makes AI less accurate!",
        realExplanation: 'Real-world data is messy, like rain. "Noise" means errors, confusion, or randomness in data that makes AI predictions less reliable. Good AI learns to handle noise.',
        parentExplanation: 'The rain represents "noise" in AI — messy, unpredictable data. Your child experienced how harder conditions make tasks more difficult, just like noisy data makes AI less accurate.',
        keywords: ["noise", "accuracy", "robustness", "cleaning"],
        relatedConcepts: ["patterns", "training"]
      },
      objective: { type: "timed_herd", description: "Herd all sheep before the storm gets worse!", timeLimit: 90 },
      constraints: { maxBarks: 15 },
      terrainSeed: 1003,
      sheepCount: 5,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "highland" /* Highland */],
      obstacles: [
        { type: "log" /* Log */, pos: { x: 7, y: 4 } },
        { type: "log" /* Log */, pos: { x: 9, y: 7 } }
      ],
      weather: "rainy" /* Rainy */,
      dialogIntro: {
        id: "app-3-intro",
        speaker: "elder_bark",
        text: "Oh dear, a storm is rolling in! The rain makes the ground slippery and the sheep nervous. In AI, we call this NOISE — unexpected things that make predictions harder. You'll need to work fast!",
        emotion: "concerned"
      },
      dialogOutro: {
        id: "app-3-outro",
        speaker: "elder_bark",
        text: "You did great despite the rain! In AI, noise is anything that messes up the data — like a smudged photo or a fuzzy voice recording. The best AI systems, like the best shepherds, learn to work through the noise!",
        emotion: "proud",
        unlockConcept: "noise"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "noise_in_data", posHint: "corner" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_highland", posHint: "behind_obstacle" },
        { type: "sticker" /* Sticker */, conceptKey: "rain_herder", posHint: "center" }
      ],
      parentLayerContent: {
        title: "Handling Noise",
        conceptName: "Data Quality",
        whatHappened: "Rain made herding harder — the sheep moved unpredictably, just like noisy data confuses AI.",
        aiConnection: "Noise in data (errors, missing values, fuzzy inputs) is a major challenge in AI. Robust AI systems are trained to handle imperfect data.",
        tryAtHome: 'Try giving instructions to your child while music is playing loudly. Discuss how "noise" makes communication harder — just like it makes AI harder!',
        ageAppropriate: "Ages 5-8: Focus on how hard things are when conditions aren't perfect. Ages 9-12: Discuss data cleaning and why AI needs good data."
      }
    },
    // ========================================
    // JOURNEYMAN RANK — "Understanding Rules"
    // AI Concept Depth 2: Mechanisms
    // ========================================
    {
      id: "jrn-1",
      rank: "journeyman" /* Journeyman */,
      index: 1,
      name: "Three Simple Rules",
      subtitle: "The secret behind flocking",
      description: "Elder Bark reveals the three rules that make flocks work: Separation, Alignment, and Cohesion.",
      gridSize: { x: 18, y: 12 },
      aiConcept: {
        key: "rules",
        name: "Simple Rules → Complex Behavior",
        shortName: "Emergence",
        rank: "journeyman" /* Journeyman */,
        depth: 2,
        metaphor: "Each sheep follows just 3 rules, but together they create beautiful flocking patterns. This is called EMERGENCE!",
        realExplanation: "Emergence is when simple rules create complex behavior. The Boids algorithm uses just 3 rules (separation, alignment, cohesion) to create realistic flocking. Neural networks work similarly — simple neurons create complex intelligence.",
        parentExplanation: "Your child learned about EMERGENCE: complex patterns arising from simple rules. This is a profound concept in AI and nature. Each sheep follows 3 simple rules, but the flock as a whole appears to have intelligence!",
        keywords: ["emergence", "boids", "rules", "complexity", "simple"],
        relatedConcepts: ["patterns", "neural_networks", "training"]
      },
      objective: { type: "herd_all", description: "Herd 8 sheep using their flocking rules to your advantage" },
      constraints: { maxBarks: 18 },
      terrainSeed: 2001,
      sheepCount: 8,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "suffolk" /* Suffolk */, "dorper" /* Dorper */],
      obstacles: [
        { type: "haybale" /* Haybale */, pos: { x: 8, y: 4 } },
        { type: "haybale" /* Haybale */, pos: { x: 10, y: 8 } },
        { type: "boulder" /* Boulder */, pos: { x: 5, y: 6 } }
      ],
      weather: "clear" /* Clear */,
      dialogIntro: {
        id: "jrn-1-intro",
        speaker: "elder_bark",
        text: "Ready for a big secret? Each sheep only follows THREE rules: 1) Don't crowd your neighbors (Separation), 2) Go the same direction as nearby sheep (Alignment), and 3) Move toward the center of your group (Cohesion). That's it! Yet look at the beautiful patterns they create together. This magic is called EMERGENCE!",
        emotion: "wise",
        choices: [
          { text: "That's amazing! Three rules?", nextId: "jrn-1-intro-explain" },
          { text: "Can I change these rules?", nextId: "jrn-1-intro-sandbox" }
        ]
      },
      dialogOutro: {
        id: "jrn-1-outro",
        speaker: "elder_bark",
        text: "You worked WITH the flock's rules instead of against them! In AI, emergence means simple building blocks (like neurons) create complex intelligence. A single neuron is simple — billions of them create minds!",
        emotion: "proud",
        unlockConcept: "rules"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "emergence_explained", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_suffolk", posHint: "corner" },
        { type: "lore_page" /* LorePage */, conceptKey: "elder_bark_origin", posHint: "behind_obstacle" }
      ],
      parentLayerContent: {
        title: "Emergence",
        conceptName: "Simple Rules, Complex Behavior",
        whatHappened: "Your child learned the three flocking rules and used them to herd sheep more effectively.",
        aiConnection: "Emergence is a cornerstone of AI. Neural networks use billions of simple neurons following basic rules to create complex intelligence. Each neuron alone is trivial — together, they're remarkable.",
        tryAtHome: 'Try the "boids game" — have 3+ family members each follow one rule (stay apart, match direction, move to center) and walk around. Watch the flocking emerge!',
        ageAppropriate: "Ages 5-8: Focus on the three rules and how they work together. Ages 9-12: Discuss neurons and how brains use emergence. Ages 13+: Explore cellular automata and Conway's Game of Life."
      }
    },
    {
      id: "jrn-2",
      rank: "journeyman" /* Journeyman */,
      index: 2,
      name: "Through the Fog",
      subtitle: "Herding blind",
      description: "Thick fog limits your vision! You can't see far, but the sheep can still sense each other. Trust the flock.",
      gridSize: { x: 18, y: 12 },
      aiConcept: {
        key: "local_information",
        name: "Local Information",
        shortName: "Local Info",
        rank: "journeyman" /* Journeyman */,
        depth: 2,
        metaphor: "In fog, each sheep can only see nearby friends. They use LOCAL information — no sheep sees the whole picture!",
        realExplanation: "Many AI systems (especially neural networks) only have local information — each neuron only connects to nearby neurons. Yet the whole network can solve complex problems. This is distributed intelligence.",
        parentExplanation: "Your child experienced LOCAL INFORMATION — making decisions with limited visibility. This is how most AI works: no single part sees the whole picture, but together they figure it out.",
        keywords: ["local", "distributed", "neighbors", "limited_view", "swarm"],
        relatedConcepts: ["rules", "neural_networks", "training"]
      },
      objective: { type: "herd_all", description: "Herd all sheep through the fog!" },
      constraints: { fogRadius: 3, maxBarks: 25 },
      terrainSeed: 2002,
      sheepCount: 7,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "suffolk" /* Suffolk */, "dorper" /* Dorper */, "jacob" /* Jacob */],
      obstacles: [
        { type: "thornbush" /* Thornbush */, pos: { x: 6, y: 5 } },
        { type: "thornbush" /* Thornbush */, pos: { x: 12, y: 7 } },
        { type: "log" /* Log */, pos: { x: 9, y: 3 } }
      ],
      weather: "foggy" /* Foggy */,
      unlockRequirement: { rank: "apprentice" /* Apprentice */, index: 3, stars: 2 },
      dialogIntro: {
        id: "jrn-2-intro",
        speaker: "elder_bark",
        text: "The fog is thick today. You can barely see! But here's the thing — sheep don't need to see the whole field. Each sheep only looks at its nearest neighbors and follows the three rules. They use LOCAL INFORMATION. Amazing, isn't it?",
        emotion: "mysterious"
      },
      dialogOutro: {
        id: "jrn-2-outro",
        speaker: "elder_bark",
        text: `You trusted the flock even when you couldn't see! In AI, each neuron only "sees" its neighbors — no single neuron knows the answer. But together, they solve problems no individual could. That's the power of local information!`,
        emotion: "proud",
        unlockConcept: "local_information"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "distributed_intelligence", posHint: "hidden_path" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_jacob", posHint: "corner" },
        { type: "sticker" /* Sticker */, conceptKey: "fog_navigator", posHint: "behind_obstacle" }
      ],
      parentLayerContent: {
        title: "Local Information",
        conceptName: "Distributed Intelligence",
        whatHappened: "Your child herded sheep in fog, experiencing how local information (seeing only neighbors) can still produce good group decisions.",
        aiConnection: "Most AI systems use local information. Each neuron in a neural network only connects to its neighbors, yet the network can recognize faces, translate languages, and play chess.",
        tryAtHome: 'Play "telephone" — each person only hears from their neighbor. The final message shows how local information transforms as it travels through a network!',
        ageAppropriate: 'Ages 5-8: Focus on "each sheep only sees nearby friends." Ages 9-12: Discuss how neurons connect locally. Ages 13+: Explore convolutional neural networks and receptive fields.'
      }
    },
    {
      id: "jrn-3",
      rank: "journeyman" /* Journeyman */,
      index: 3,
      name: "All Different, All Together",
      subtitle: "Every sheep is unique",
      description: "Different breeds and personalities! Some follow, some wander, some lead. Learn to work with diversity.",
      gridSize: { x: 18, y: 13 },
      aiConcept: {
        key: "diversity",
        name: "Diversity in Models",
        shortName: "Diversity",
        rank: "journeyman" /* Journeyman */,
        depth: 2,
        metaphor: "Different sheep personalities are like different AI models — each has strengths and weaknesses. Together, they're stronger!",
        realExplanation: "Ensemble methods in AI combine multiple different models to get better predictions than any single model. Each model has different strengths, just like different sheep breeds have different traits.",
        parentExplanation: 'Your child discovered that diverse sheep (different breeds/personalities) create a more interesting challenge. In AI, combining different models ("ensembles") often outperforms any single model!',
        keywords: ["ensemble", "diversity", "models", "combination", "voting"],
        relatedConcepts: ["local_information", "training", "generations"]
      },
      objective: { type: "herd_all", description: "Herd all 10 different sheep — each type needs a different approach!" },
      constraints: { maxBarks: 22 },
      terrainSeed: 2003,
      sheepCount: 10,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "highland" /* Highland */, "suffolk" /* Suffolk */, "dorper" /* Dorper */, "jacob" /* Jacob */, "soay" /* Soay */],
      obstacles: [
        { type: "haybale" /* Haybale */, pos: { x: 7, y: 5 } },
        { type: "boulder" /* Boulder */, pos: { x: 13, y: 4 } },
        { type: "crumbling_wall" /* CrumblingWall */, pos: { x: 10, y: 8 } }
      ],
      weather: "cloudy" /* Cloudy */,
      unlockRequirement: { rank: "journeyman" /* Journeyman */, index: 2, stars: 2 },
      dialogIntro: {
        id: "jrn-3-intro",
        speaker: "elder_bark",
        text: "Today's flock is special — look at all the different breeds! Wooly sheep are docile, Suffolk sheep are stubborn, Jacob sheep are curious... In AI, we call this DIVERSITY. Different models have different strengths. Together, they're much stronger than alone!",
        emotion: "playful"
      },
      dialogOutro: {
        id: "jrn-3-outro",
        speaker: "elder_bark",
        text: "You adapted to every sheep's personality! In AI, ENSEMBLE methods work the same way — they combine many different models. It's like asking 10 experts instead of 1. The group is smarter than any individual!",
        emotion: "proud",
        unlockConcept: "diversity"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "ensemble_methods", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_soay", posHint: "behind_obstacle" },
        { type: "farm_upgrade" /* FarmUpgrade */, conceptKey: "upgrade_barn", posHint: "corner" },
        { type: "sticker" /* Sticker */, conceptKey: "diversity_master", posHint: "near_sheep" }
      ],
      parentLayerContent: {
        title: "Diversity & Ensembles",
        conceptName: "Combining Multiple Models",
        whatHappened: "Your child herded sheep with different personalities, learning that each type needs a different approach.",
        aiConnection: "Ensemble AI methods combine multiple models (like Random Forests) to make better predictions. Each model has blind spots, but together they cover each other's weaknesses.",
        tryAtHome: 'Have each family member guess how many jellybeans are in a jar. Average all guesses — the group answer is usually more accurate than any individual! This is the "wisdom of crowds" principle behind ensembles.',
        ageAppropriate: "Ages 5-8: Focus on different sheep needing different approaches. Ages 9-12: Discuss how asking multiple people gives better answers. Ages 13+: Explore Random Forests and model ensembles."
      }
    },
    // ========================================
    // MASTER RANK — "Training & Optimization"
    // AI Concept Depth 3: Theory
    // ========================================
    {
      id: "mst-1",
      rank: "master" /* Master */,
      index: 1,
      name: "The Training Ground",
      subtitle: "Practice makes perfect",
      description: "A complex course with many obstacles. Your skills improve each time you try — just like AI training!",
      gridSize: { x: 20, y: 14 },
      aiConcept: {
        key: "training",
        name: "Training a Model",
        shortName: "Training",
        rank: "master" /* Master */,
        depth: 3,
        metaphor: 'Each time you herd, you get a little better. AI "trains" the same way — trying, seeing what went wrong, and adjusting!',
        realExplanation: "AI training is an optimization loop: make a prediction, compare to the correct answer (loss), calculate the gradient (direction of improvement), and adjust weights. Repeat thousands of times. Just like practice makes perfect for shepherding!",
        parentExplanation: "Your child experienced the training loop firsthand: try, observe results, adjust strategy, try again. This is EXACTLY how AI models learn — through iterative practice with feedback.",
        keywords: ["training", "optimization", "loss", "gradient", "iteration", "practice"],
        relatedConcepts: ["rules", "generations", "feedback"]
      },
      objective: { type: "timed_herd", description: "Herd all sheep fast — try to beat your best time!", timeLimit: 120 },
      constraints: { maxBarks: 20 },
      terrainSeed: 3001,
      sheepCount: 10,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "highland" /* Highland */, "suffolk" /* Suffolk */, "dorper" /* Dorper */, "jacob" /* Jacob */, "soay" /* Soay */, "valais" /* Valais */],
      obstacles: [
        { type: "boulder" /* Boulder */, pos: { x: 6, y: 4 } },
        { type: "log" /* Log */, pos: { x: 10, y: 6 } },
        { type: "thornbush" /* Thornbush */, pos: { x: 14, y: 5 } },
        { type: "crumbling_wall" /* CrumblingWall */, pos: { x: 8, y: 9 } }
      ],
      weather: "windy" /* Windy */,
      unlockRequirement: { rank: "journeyman" /* Journeyman */, index: 3, stars: 2 },
      dialogIntro: {
        id: "mst-1-intro",
        speaker: "elder_bark",
        text: "Welcome to the Training Ground! Here, repetition is key. Each time you try this course, you'll get a little faster and smarter. That's exactly how AI TRAINING works — the model tries many times, learns from mistakes, and gradually improves. Your stars are like the AI's loss function — getting closer to perfect!",
        emotion: "encouraging"
      },
      dialogOutro: {
        id: "mst-1-outro",
        speaker: "elder_bark",
        text: 'Did you notice yourself getting better? In AI, training means running the same task thousands of times. Each time, the model adjusts its internal "weights" (like your strategy) to reduce "loss" (like your mistakes). Your improvement IS machine learning in action!',
        emotion: "proud",
        unlockConcept: "training"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "loss_function", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_valais", posHint: "corner" },
        { type: "lore_page" /* LorePage */, conceptKey: "the_mist_secret", posHint: "behind_obstacle" },
        { type: "sticker" /* Sticker */, conceptKey: "training_grounds", posHint: "near_sheep" }
      ],
      parentLayerContent: {
        title: "AI Training",
        conceptName: "The Training Loop",
        whatHappened: "Your child practiced herding multiple times, improving with each attempt — experiencing the training loop.",
        aiConnection: "AI training works exactly like this: predict → measure error (loss) → adjust → repeat. The model gets better over time, just like your child got better at herding.",
        tryAtHome: 'Have your child practice throwing bean bags into a bucket. Track attempts and improvement. Explain: "An AI does this millions of times to learn!"',
        ageAppropriate: 'Ages 5-8: Focus on practice and improvement. Ages 9-12: Introduce the concept of "loss" as a score of how wrong the AI is. Ages 13+: Discuss gradient descent and learning rates.'
      }
    },
    {
      id: "mst-2",
      rank: "master" /* Master */,
      index: 2,
      name: "Generation Gap",
      subtitle: "Knowledge passed down",
      description: "Elder Bark teaches you a technique, and now you must teach a younger pup. Knowledge flows through generations!",
      gridSize: { x: 20, y: 14 },
      aiConcept: {
        key: "knowledge_distillation",
        name: "Knowledge Distillation",
        shortName: "Distillation",
        rank: "master" /* Master */,
        depth: 3,
        metaphor: "Elder Bark (big model) teaches you, and you (smaller model) teach a younger pup. Each generation keeps the important knowledge!",
        realExplanation: "Knowledge distillation is when a large, complex AI model (teacher) trains a smaller, simpler model (student) to reproduce its behavior. The student is faster and uses less memory but keeps most of the teacher's intelligence.",
        parentExplanation: "Your child experienced KNOWLEDGE DISTILLATION: Elder Bark (the expert/teacher model) passed knowledge to your pup (the student model), who can now teach an even younger pup. This is how AI companies make small, fast models that are still smart!",
        keywords: ["distillation", "teacher", "student", "compression", "transfer", "generations"],
        relatedConcepts: ["training", "diversity", "generations"]
      },
      objective: { type: "herd_all", description: "First herd perfectly, then guide the younger pup to repeat your path!" },
      constraints: { maxBarks: 25 },
      terrainSeed: 3002,
      sheepCount: 8,
      sheepBreeds: ["merino" /* Merino */, "suffolk" /* Suffolk */, "dorper" /* Dorper */, "jacob" /* Jacob */, "valais" /* Valais */, "navajo" /* Navajo */],
      obstacles: [
        { type: "ice_block" /* IceBlock */, pos: { x: 8, y: 4 } },
        { type: "boulder" /* Boulder */, pos: { x: 13, y: 7 } },
        { type: "crumbling_wall" /* CrumblingWall */, pos: { x: 5, y: 9 } }
      ],
      weather: "golden" /* Golden */,
      unlockRequirement: { rank: "master" /* Master */, index: 1, stars: 2 },
      dialogIntro: {
        id: "mst-2-intro",
        speaker: "elder_bark",
        text: "Today I'll teach you something special: how to pass knowledge to the next generation. I'm the ELDER model — big and wise but slow. You're the STUDENT model — smaller but faster. In AI, this is called KNOWLEDGE DISTILLATION. Watch my technique, then teach a younger pup!",
        emotion: "wise"
      },
      dialogOutro: {
        id: "mst-2-outro",
        speaker: "elder_bark",
        text: "You passed on what you learned! In AI, distillation lets us take a huge, slow model and teach a tiny, fast model to be almost as smart. Your phone's voice assistant? Probably a distilled model — small enough to run on your phone, smart enough to understand you!",
        emotion: "proud",
        unlockConcept: "knowledge_distillation"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "teacher_student", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_navajo", posHint: "corner" },
        { type: "lore_page" /* LorePage */, conceptKey: "bark_apprentice_story", posHint: "behind_obstacle" }
      ],
      parentLayerContent: {
        title: "Knowledge Distillation",
        conceptName: "Teacher-Student Learning",
        whatHappened: "Your child experienced knowledge being passed from Elder Bark (teacher) to pup (student) to a younger pup — a chain of learning.",
        aiConnection: "Knowledge distillation is how we make AI small enough for phones. A huge model (like GPT) teaches a small model its patterns. The small model is 10x faster but keeps 90% of the intelligence!",
        tryAtHome: 'Play "telephone with teaching" — teach your child a skill (like a magic trick), then have them teach it to a friend. Discuss how knowledge can be compressed and transferred.',
        ageAppropriate: "Ages 5-8: Focus on the teacher-student relationship. Ages 9-12: Discuss why smaller is sometimes better (speed, cost). Ages 13+: Explore model compression and quantization."
      }
    },
    {
      id: "mst-3",
      rank: "master" /* Master */,
      index: 3,
      name: "Winter's Challenge",
      subtitle: "Adapt or fail",
      description: "Snow and ice change the rules. Sheep slide on ice, get tired in snow. Adapt your strategy to the environment!",
      gridSize: { x: 20, y: 14 },
      aiConcept: {
        key: "adaptation",
        name: "Model Adaptation",
        shortName: "Adaptation",
        rank: "master" /* Master */,
        depth: 3,
        metaphor: "When the environment changes (snow), your old strategies don't work. You must ADAPT. AI models face the same challenge when conditions change!",
        realExplanation: 'AI models trained on one environment often struggle in new conditions. "Domain adaptation" and "transfer learning" help models adapt to new situations without retraining from scratch.',
        parentExplanation: "Your child had to change strategy when snow and ice appeared. In AI, this is called DOMAIN ADAPTATION — when the real world differs from training data, AI must adapt!",
        keywords: ["adaptation", "transfer_learning", "domain", "generalization", "robustness"],
        relatedConcepts: ["noise", "training", "generations"]
      },
      objective: { type: "herd_all", description: "Adapt your herding to the winter conditions!" },
      constraints: { maxBarks: 20, staminaDrain: 15 },
      terrainSeed: 3003,
      sheepCount: 9,
      sheepBreeds: ["highland" /* Highland */, "soay" /* Soay */, "cheviot" /* Cheviot */, "wooly" /* Wooly */, "merino" /* Merino */, "romanov" /* Romanov */],
      obstacles: [
        { type: "ice_block" /* IceBlock */, pos: { x: 7, y: 4 } },
        { type: "ice_block" /* IceBlock */, pos: { x: 12, y: 7 } },
        { type: "ice_block" /* IceBlock */, pos: { x: 9, y: 10 } },
        { type: "boulder" /* Boulder */, pos: { x: 15, y: 5 } }
      ],
      weather: "snowy" /* Snowy */,
      unlockRequirement: { rank: "master" /* Master */, index: 2, stars: 2 },
      dialogIntro: {
        id: "mst-3-intro",
        speaker: "elder_bark",
        text: "Brrr! Winter has come to the valley. The snow slows everyone down, and ice makes the sheep slide! Your usual strategies won't work here. In AI, we call this needing ADAPTATION — when the world changes, models must change too. Can you adapt?",
        emotion: "concerned"
      },
      dialogOutro: {
        id: "mst-3-outro",
        speaker: "elder_bark",
        text: "You adapted beautifully! AI models face the same challenge: they're trained in one environment but must work in many. TRANSFER LEARNING helps — using knowledge from one task to help with a new one. Just like you used your herding skills but adjusted for snow!",
        emotion: "proud",
        unlockConcept: "adaptation"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "transfer_learning", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_cheviot", posHint: "corner" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_romanov", posHint: "behind_obstacle" },
        { type: "sticker" /* Sticker */, conceptKey: "winter_herding", posHint: "near_sheep" },
        { type: "farm_upgrade" /* FarmUpgrade */, conceptKey: "upgrade_hot_spring", posHint: "hidden_path" }
      ],
      parentLayerContent: {
        title: "Adaptation & Transfer Learning",
        conceptName: "When Conditions Change",
        whatHappened: "Your child's herding strategies had to change when snow and ice appeared — the same approach didn't work in new conditions.",
        aiConnection: "AI models trained on summer data may fail in winter. Transfer learning and domain adaptation help AI adjust to new conditions, just like your child adapted their herding strategy.",
        tryAtHome: "Have your child try a familiar game with new rules (e.g., soccer with a smaller ball). Discuss how the skills transfer but need adjustment.",
        ageAppropriate: "Ages 5-8: Focus on changing strategies. Ages 9-12: Discuss why self-driving cars need to handle snow. Ages 13+: Explore fine-tuning and domain adaptation."
      }
    },
    // ========================================
    // ELDER RANK — "Deep Understanding"
    // AI Concept Depth 4: Meta-Cognition
    // ========================================
    {
      id: "eld-1",
      rank: "elder" /* Elder */,
      index: 1,
      name: "The Neural Meadow",
      subtitle: "See the invisible network",
      description: "The meadow itself is a neural network! Each tile is a neuron, connected to its neighbors. Watch signals propagate.",
      gridSize: { x: 22, y: 15 },
      aiConcept: {
        key: "neural_networks",
        name: "Neural Networks",
        shortName: "Neural Nets",
        rank: "elder" /* Elder */,
        depth: 4,
        metaphor: "The meadow is like a neural network: each patch of grass is a neuron, paths are connections, and your bark sends signals through the network!",
        realExplanation: "Neural networks are layers of interconnected nodes (neurons). Each neuron takes inputs, applies weights, and produces an output. Deep learning stacks many layers to extract increasingly abstract features — from edges to shapes to objects to scenes.",
        parentExplanation: "Your child explored the ultimate AI concept: NEURAL NETWORKS. The meadow metaphor shows how individual simple units (neurons/tiles) connected together can process information and make decisions.",
        keywords: ["neural_network", "layers", "weights", "activation", "deep_learning", "features"],
        relatedConcepts: ["rules", "local_information", "training", "knowledge_distillation"]
      },
      objective: { type: "herd_all", description: "Herd sheep through the neural meadow — watch signals flow!" },
      constraints: { maxBarks: 30 },
      terrainSeed: 4001,
      sheepCount: 12,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "highland" /* Highland */, "suffolk" /* Suffolk */, "dorper" /* Dorper */, "jacob" /* Jacob */, "soay" /* Soay */, "valais" /* Valais */, "navajo" /* Navajo */, "katahdin" /* Katahdin */, "cheviot" /* Cheviot */, "romanov" /* Romanov */],
      obstacles: [
        { type: "boulder" /* Boulder */, pos: { x: 6, y: 4 } },
        { type: "log" /* Log */, pos: { x: 11, y: 6 } },
        { type: "thornbush" /* Thornbush */, pos: { x: 16, y: 4 } },
        { type: "crumbling_wall" /* CrumblingWall */, pos: { x: 8, y: 9 } },
        { type: "haybale" /* Haybale */, pos: { x: 14, y: 10 } }
      ],
      weather: "clear" /* Clear */,
      unlockRequirement: { rank: "master" /* Master */, index: 3, stars: 3 },
      dialogIntro: {
        id: "eld-1-intro",
        speaker: "elder_bark",
        text: "You've come so far, young elder. Now I'll show you the deepest secret. Look at this meadow — each patch of grass is like a NEURON. The paths between them are CONNECTIONS. When you bark, a signal ripples through the network, just like data flows through a neural network. This is DEEP LEARNING made visible!",
        emotion: "mysterious"
      },
      dialogOutro: {
        id: "eld-1-outro",
        speaker: "elder_bark",
        text: "You've seen it with your own eyes — simple units connected together creating intelligence. That's all a neural network is! Billions of simple neurons, following simple rules, creating the most powerful AI systems in the world. From this meadow to GPT — it's the same principle!",
        emotion: "proud",
        unlockConcept: "neural_networks"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "deep_learning", posHint: "center" },
        { type: "concept_page" /* ConceptPage */, conceptKey: "backpropagation", posHint: "hidden_path" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_katahdin", posHint: "corner" },
        { type: "lore_page" /* LorePage */, conceptKey: "bark_final_teaching", posHint: "behind_obstacle" },
        { type: "secret" /* Secret */, conceptKey: "hidden_neural_pattern", posHint: "center" }
      ],
      parentLayerContent: {
        title: "Neural Networks & Deep Learning",
        conceptName: "The Architecture of AI",
        whatHappened: "Your child experienced how a network of simple, connected units (like tiles in a meadow) can process signals and create intelligent behavior.",
        aiConnection: 'Neural networks power everything from image recognition to language models. Each "neuron" is a simple math function, but billions of them connected together create intelligence that rivals human experts in many domains.',
        tryAtHome: `Build a simple "neural network" with family members: each person is a neuron, passing messages (weighted signals) to neighbors. See how a simple input ("what's for dinner?") propagates through the network!`,
        ageAppropriate: "Ages 5-8: Focus on the network metaphor. Ages 9-12: Discuss layers and how deeper networks learn more complex things. Ages 13+: Explore real neural network architectures and training."
      }
    },
    {
      id: "eld-2",
      rank: "elder" /* Elder */,
      index: 2,
      name: "Beyond the Mist",
      subtitle: "What lies in the unknown?",
      description: "Thick mist surrounds the valley. Beyond it... new discoveries. But you must herd perfectly to earn the right to explore.",
      gridSize: { x: 22, y: 15 },
      aiConcept: {
        key: "frontier",
        name: "The AI Frontier",
        shortName: "Frontier",
        rank: "elder" /* Elder */,
        depth: 4,
        metaphor: "The Mist is like the unknown in AI — there's so much we haven't discovered yet. Every answer leads to new questions!",
        realExplanation: "AI research constantly pushes into unknown territory. AGI (Artificial General Intelligence), consciousness, creativity, ethics — these are frontier questions. The best AI researchers, like the best shepherds, are humble about what they don't know.",
        parentExplanation: "Your child reached the frontier of our game's AI curriculum — a metaphor for the real AI frontier. Researchers are still exploring questions like: Can AI be creative? Can it understand emotions? Should it make decisions for us?",
        keywords: ["frontier", "AGI", "ethics", "consciousness", "creativity", "future"],
        relatedConcepts: ["neural_networks", "knowledge_distillation", "training"]
      },
      objective: { type: "herd_all", description: "Achieve a PERFECT herd — no lost sheep, all discoveries found!" },
      constraints: { fogRadius: 4, maxBarks: 20 },
      terrainSeed: 4002,
      sheepCount: 10,
      sheepBreeds: ["merino" /* Merino */, "suffolk" /* Suffolk */, "valais" /* Valais */, "soay" /* Soay */, "jacob" /* Jacob */, "dorper" /* Dorper */, "romanov" /* Romanov */, "highland" /* Highland */, "navajo" /* Navajo */, "cheviot" /* Cheviot */],
      obstacles: [
        { type: "boulder" /* Boulder */, pos: { x: 7, y: 5 } },
        { type: "thornbush" /* Thornbush */, pos: { x: 12, y: 4 } },
        { type: "crumbling_wall" /* CrumblingWall */, pos: { x: 9, y: 8 } },
        { type: "ice_block" /* IceBlock */, pos: { x: 15, y: 10 } }
      ],
      weather: "foggy" /* Foggy */,
      unlockRequirement: { rank: "elder" /* Elder */, index: 1, stars: 2 },
      dialogIntro: {
        id: "eld-2-intro",
        speaker: "elder_bark",
        text: "Beyond the mist lies... well, we don't entirely know. In AI research, this is called the FRONTIER — the edge of what we understand. Some questions are still mysteries even to the wisest elders. Today, you'll herd at the edge of knowledge itself.",
        emotion: "mysterious"
      },
      dialogOutro: {
        id: "eld-2-outro",
        speaker: "elder_bark",
        text: `You've reached the frontier, young elder. But remember — the most important thing in AI isn't having all the answers. It's asking the RIGHT questions. The mist will always be there, and that's what makes exploration beautiful. Keep asking "what if?" — that's what the best AI researchers do.`,
        emotion: "wise",
        unlockConcept: "frontier"
      },
      discoveries: [
        { type: "concept_page" /* ConceptPage */, conceptKey: "ai_ethics", posHint: "hidden_path" },
        { type: "concept_page" /* ConceptPage */, conceptKey: "agi_definition", posHint: "center" },
        { type: "lore_page" /* LorePage */, conceptKey: "bark_final_secret", posHint: "behind_obstacle" },
        { type: "secret" /* Secret */, conceptKey: "mist_origin", posHint: "corner" },
        { type: "sticker" /* Sticker */, conceptKey: "frontier_explorer", posHint: "near_sheep" }
      ],
      parentLayerContent: {
        title: "The AI Frontier",
        conceptName: "Open Questions in AI",
        whatHappened: "Your child reached the edge of known knowledge in the game — a metaphor for the real frontiers of AI research.",
        aiConnection: "AI research is full of open questions: Can machines be truly creative? How do we ensure AI is fair and safe? Will we achieve Artificial General Intelligence? These are questions YOUR child's generation may help answer.",
        tryAtHome: 'Ask your child: "If you could ask an AI any question, what would it be?" Their answers reveal deep thinking about the nature of intelligence.',
        ageAppropriate: "All ages: Discuss what questions are still unanswered in AI. Encourage curiosity and critical thinking about technology's future."
      }
    },
    {
      id: "eld-3",
      rank: "elder" /* Elder */,
      index: 3,
      name: "The Grand Gathering",
      subtitle: "Every sheep, every breed, one perfect herd",
      description: "The ultimate challenge: herd all 18 sheep from every breed into the pen. Limited barks — make each one count!",
      terrainSeed: 90073,
      gridSize: { x: 22, y: 14 },
      weather: "golden" /* Golden */,
      sheepCount: 18,
      sheepBreeds: ["wooly" /* Wooly */, "merino" /* Merino */, "highland" /* Highland */, "suffolk" /* Suffolk */, "dorper" /* Dorper */, "jacob" /* Jacob */, "soay" /* Soay */, "valais" /* Valais */, "navajo" /* Navajo */, "katahdin" /* Katahdin */, "cheviot" /* Cheviot */, "romanov" /* Romanov */],
      constraints: { maxBarks: 25, fogRadius: 0 },
      obstacles: [],
      objective: { type: "herd_all", timeLimit: 180, description: "Herd all 18 sheep representing all 12 breeds into the pen within 3 minutes. Limited barks — make each one count!" },
      discoveries: [
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_wooly", posHint: "center" },
        { type: "sheep_catalog" /* SheepCatalog */, conceptKey: "breed_dorper", posHint: "corner" }
      ],
      dialogIntro: { id: "eld-3-intro", speaker: "elder_bark", text: "This is it, pup. The Grand Gathering! Every breed, every personality, one perfect herd. This is what ensemble methods are all about — many different voices creating one beautiful harmony. Show me everything you have learned!", emotion: "proud" },
      dialogOutro: { id: "eld-3-outro", speaker: "elder_bark", text: "Magnificent! You have mastered the art of herding — and along the way, you have learned the fundamental patterns that power all of artificial intelligence. From data points to neural networks, from search to generative AI... you now understand them all. You are a true Elder Shepherd!", emotion: "proud" },
      aiConcept: { key: "ensemble_methods", name: "Ensemble Methods", shortName: "Ensemble", rank: "elder" /* Elder */, depth: 4, metaphor: "Different sheep breeds have different strengths — fluffy Merinos for warmth, sturdy Highlands for toughness. When you combine all breeds, the flock is stronger than any single type. AI models work the same way!", realExplanation: "Ensemble methods combine multiple AI models to produce better predictions than any single model alone.", parentExplanation: "Your child is learning that combining different AI approaches creates more robust systems.", keywords: ["ensemble", "voting", "bagging", "boosting"], relatedConcepts: ["neural_networks", "model_selection"] },
      parentLayerContent: { title: "Ensemble Methods", conceptName: "Combining AI Models", whatHappened: "Your pup herded sheep of all 12 breeds together", aiConnection: 'Data scientists often combine multiple AI models (an "ensemble") to get better results than any single model alone. This is how most real-world AI systems work — from Netflix recommendations to medical diagnosis.', tryAtHome: 'Ask your child: "If you had a team with different skills, how would you combine them to solve a big problem?"', ageAppropriate: "7+" }
    }
  ];
  var DIALOG_TREE = {
    "app-1-intro-2": {
      text: "That's the spirit! Remember: get near the sheep, face the pen, and bark. They'll move away from you — use that to guide them! The pen is the fenced area to the southeast.",
      emotion: "encouraging"
    },
    "app-1-intro-alt": {
      text: "A fair question! Sheep always move AWAY from your bark. So stand on the opposite side of the sheep from where you want them to go, then bark! It's like pushing them gently with sound.",
      emotion: "wise"
    },
    "app-2-intro-flock": {
      text: "Flocking has three rules each sheep follows: 1) SEPARATION — don't crowd neighbors, 2) ALIGNMENT — go the same direction as nearby sheep, and 3) COHESION — move toward the group's center. No sheep knows the whole plan — they just follow their neighbors!",
      emotion: "wise"
    },
    "app-2-intro-go": {
      text: "Go for it! Remember, the sheep want to stay together. Use that! Get behind the group and bark to push them toward the pen as a unit.",
      emotion: "encouraging"
    },
    "jrn-1-intro-explain": {
      text: `Exactly! Separation means "don't bump into friends." Alignment means "go the same way as nearby sheep." Cohesion means "move toward the center of your group." Three tiny rules, and look — beautiful flocking patterns emerge!`,
      emotion: "wise"
    },
    "jrn-1-intro-sandbox": {
      text: "Oh, you're thinking like an AI researcher! Yes, changing the rules changes the behavior. In the Sandbox mode (unlocked later!), you'll be able to adjust these parameters yourself and see what happens. For now, let's master the basics!",
      emotion: "playful"
    }
  };
  function getLevelById(id) {
    return LEVELS.find((l) => l.id === id);
  }
  function getLevelsForRank(rank) {
    return LEVELS.filter((l) => l.rank === rank);
  }
  function isLevelUnlocked(levelId, levelResults) {
    const level = getLevelById(levelId);
    if (!level) return false;
    if (level.rank === "apprentice" && level.index === 1) return true;
    if (!level.unlockRequirement) {
      const idx = LEVELS.findIndex((l) => l.id === levelId);
      if (idx > 0) {
        const prev = LEVELS[idx - 1];
        return (levelResults[prev.id]?.stars ?? 0) >= 1;
      }
      return true;
    }
    const req = level.unlockRequirement;
    const reqLevel = LEVELS.find((l) => l.rank === req.rank && l.index === req.index);
    if (!reqLevel) return false;
    return (levelResults[reqLevel.id]?.stars ?? 0) >= req.stars;
  }
  function calculateStars(level, time, sheepHerded, sheepTotal, barksUsed, discoveriesFound, totalDiscoveries) {
    if (sheepHerded < sheepTotal) return 0;
    let stars = 1;
    if (discoveriesFound >= 1) stars = 2;
    const timeLimit = level.objective.timeLimit ?? 120;
    const isFast = time < timeLimit * 0.6;
    const allDiscoveries2 = discoveriesFound >= totalDiscoveries;
    const efficientBarks = !level.constraints.maxBarks || barksUsed <= level.constraints.maxBarks * 0.7;
    if (isFast && allDiscoveries2 && efficientBarks) stars = 3;
    else if (isFast && allDiscoveries2 || allDiscoveries2 && efficientBarks) stars = Math.max(stars, 2);
    return stars;
  }

  // src/lib/mist/skills.ts
  var SKILL_TREE = [
    // ========================================
    // APPRENTICE SKILLS (Tier 1-2)
    // ========================================
    {
      id: "app_stamina_1",
      name: "Puppy Energy",
      description: "Increase max stamina by 20%. Running around is tiring work!",
      icon: "⚡",
      cost: 1,
      rank: "apprentice" /* Apprentice */,
      tier: 1,
      effect: { type: "stat_boost", stat: "stamina_max", value: 20, description: "+20% stamina" },
      unlocked: false
    },
    {
      id: "app_speed_1",
      name: "Quick Paws",
      description: "Move 15% faster. Every shepherd needs speed!",
      icon: "🐾",
      cost: 1,
      rank: "apprentice" /* Apprentice */,
      tier: 1,
      effect: { type: "stat_boost", stat: "speed", value: 15, description: "+15% speed" },
      unlocked: false
    },
    {
      id: "app_bark_radius",
      name: "Louder Bark",
      description: "Your bark reaches 25% further. More sheep hear you!",
      icon: "📢",
      cost: 2,
      rank: "apprentice" /* Apprentice */,
      tier: 2,
      requires: ["app_stamina_1"],
      effect: { type: "stat_boost", stat: "bark_radius", value: 25, description: "+25% bark radius" },
      unlocked: false
    },
    {
      id: "app_guide_bark",
      name: "Guide Bark",
      description: "Bark in a direction to PUSH sheep that way! The first real herding technique.",
      icon: "🧭",
      cost: 2,
      rank: "apprentice" /* Apprentice */,
      tier: 2,
      requires: ["app_bark_radius"],
      effect: { type: "unlock_ability", ability: "guide_bark" /* GuideBark */, description: "Unlock: Guide Bark" },
      unlocked: false
    },
    // ========================================
    // JOURNEYMAN SKILLS (Tier 1-2)
    // ========================================
    {
      id: "jrn_scatter_bark",
      name: "Scatter Bark",
      description: "A sharp bark that scatters sheep in all directions. Useful when they clump up!",
      icon: "💥",
      cost: 3,
      rank: "journeyman" /* Journeyman */,
      tier: 1,
      requires: ["app_guide_bark"],
      effect: { type: "unlock_ability", ability: "scatter_bark" /* ScatterBark */, description: "Unlock: Scatter Bark" },
      unlocked: false
    },
    {
      id: "jrn_calm_bark",
      name: "Soothing Bark",
      description: "A gentle, low bark that calms nervous sheep and restores their happiness.",
      icon: "💙",
      cost: 3,
      rank: "journeyman" /* Journeyman */,
      tier: 1,
      requires: ["app_guide_bark"],
      effect: { type: "unlock_ability", ability: "calm_bark" /* CalmBark */, description: "Unlock: Calm Bark" },
      unlocked: false
    },
    {
      id: "jrn_stamina_2",
      name: "Endurance Training",
      description: "Stamina regenerates 30% faster. Keep herding longer!",
      icon: "💪",
      cost: 2,
      rank: "journeyman" /* Journeyman */,
      tier: 1,
      requires: ["app_stamina_1"],
      effect: { type: "stat_boost", stat: "stamina_regen", value: 30, description: "+30% stamina regen" },
      unlocked: false
    },
    {
      id: "jrn_bark_cooldown",
      name: "Rapid Bark",
      description: "Bark cooldown reduced by 25%. Bark more often!",
      icon: "🔄",
      cost: 3,
      rank: "journeyman" /* Journeyman */,
      tier: 2,
      requires: ["jrn_scatter_bark", "jrn_calm_bark"],
      effect: { type: "stat_boost", stat: "bark_cooldown", value: 25, description: "-25% bark cooldown" },
      unlocked: false
    },
    // ========================================
    // MASTER SKILLS (Tier 1-3)
    // ========================================
    {
      id: "mst_howl",
      name: "Elder Howl",
      description: "Howl to ATTRACT all sheep toward you. The reverse of barking!",
      icon: "🐺",
      cost: 4,
      rank: "master" /* Master */,
      tier: 1,
      requires: ["jrn_calm_bark"],
      effect: { type: "unlock_ability", ability: "howl" /* Howl */, description: "Unlock: Howl" },
      unlocked: false
    },
    {
      id: "mst_dash",
      name: "Puppy Dash",
      description: "Quick dash in your facing direction. Great for getting to sheep fast!",
      icon: "💨",
      cost: 3,
      rank: "master" /* Master */,
      tier: 1,
      requires: ["jrn_stamina_2"],
      effect: { type: "unlock_ability", ability: "dash" /* Dash */, description: "Unlock: Dash" },
      unlocked: false
    },
    {
      id: "mst_super_sense",
      name: "Super Sense",
      description: "See through fog and find hidden discoveries. Nothing escapes your nose!",
      icon: "👁",
      cost: 4,
      rank: "master" /* Master */,
      tier: 2,
      requires: ["mst_howl", "mst_dash"],
      effect: { type: "unlock_ability", ability: "super_sense" /* SuperSense */, description: "Unlock: Super Sense" },
      unlocked: false
    },
    {
      id: "mst_rally",
      name: "Rally Cry",
      description: "Temporarily boost all sheep speed and happiness. Get them moving!",
      icon: "📯",
      cost: 4,
      rank: "master" /* Master */,
      tier: 2,
      requires: ["mst_howl"],
      effect: { type: "unlock_ability", ability: "rally" /* Rally */, description: "Unlock: Rally Cry" },
      unlocked: false
    },
    {
      id: "mst_sheep_calm",
      name: "Gentle Presence",
      description: "Sheep near you calm down 50% faster. Your calm energy soothes the flock.",
      icon: "🌿",
      cost: 3,
      rank: "master" /* Master */,
      tier: 2,
      requires: ["jrn_calm_bark"],
      effect: { type: "stat_boost", stat: "sheep_calm_rate", value: 50, description: "+50% sheep calm rate" },
      unlocked: false
    },
    // ========================================
    // ELDER SKILLS (Tier 1-3)
    // ========================================
    {
      id: "eld_tunnel",
      name: "Phase Dash",
      description: "Dash THROUGH one obstacle. Like a ghost pup!",
      icon: "👻",
      cost: 5,
      rank: "elder" /* Elder */,
      tier: 1,
      requires: ["mst_dash"],
      effect: { type: "unlock_ability", ability: "tunnel" /* Tunnel */, description: "Unlock: Phase Dash" },
      unlocked: false
    },
    {
      id: "eld_visibility",
      name: "Eagle Eye",
      description: "See the entire field regardless of fog. True elder vision.",
      icon: "🦅",
      cost: 5,
      rank: "elder" /* Elder */,
      tier: 1,
      requires: ["mst_super_sense"],
      effect: { type: "stat_boost", stat: "visibility", value: 100, description: "Full visibility" },
      unlocked: false
    },
    {
      id: "eld_master_bark",
      name: "Elder Bark",
      description: "All barks are 50% more powerful and affect more sheep. The legendary technique!",
      icon: "✨",
      cost: 5,
      rank: "elder" /* Elder */,
      tier: 2,
      requires: ["eld_tunnel", "eld_visibility"],
      effect: { type: "stat_boost", stat: "bark_radius", value: 50, description: "+50% bark power" },
      unlocked: false
    }
  ];
  function getSkillsForRank(rank) {
    return SKILL_TREE.filter((s) => s.rank === rank);
  }
  function canUnlockSkill(skillId, unlockedIds, skillPoints) {
    const skill = SKILL_TREE.find((s) => s.id === skillId);
    if (!skill) return false;
    if (unlockedIds.includes(skillId)) return false;
    if (skill.cost > skillPoints) return false;
    if (skill.requires) {
      if (!skill.requires.every((req) => unlockedIds.includes(req))) return false;
    }
    return true;
  }

  // src/lib/mist/collections.ts
  var ALL_STICKERS = [
    // --- Achievement Stickers (Common) ---
    { id: "first_steps", name: "First Steps", description: "Started your journey as a puppy!", icon: "🐾", category: "achievement" /* Achievement */, rarity: "common" /* Common */, unlocked: false },
    { id: "first_herd", name: "First Herd", description: "Completed your first herding level!", icon: "🐑", category: "achievement" /* Achievement */, rarity: "common" /* Common */, unlocked: false },
    { id: "rain_herder", name: "Rain Herder", description: "Herded sheep in the rain!", icon: "🌧", category: "achievement" /* Achievement */, rarity: "common" /* Common */, unlocked: false },
    { id: "fog_navigator", name: "Fog Navigator", description: "Found your way through thick fog!", icon: "🌫", category: "achievement" /* Achievement */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "winter_herding", name: "Winter Warrior", description: "Herded in the snow!", icon: "❄", category: "achievement" /* Achievement */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "training_grounds", name: "Training Master", description: "Completed the training ground!", icon: "🏋", category: "achievement" /* Achievement */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "fifty_club", name: "Fifty Club", description: "Herded 50 sheep total!", icon: "💯", category: "achievement" /* Achievement */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "perfect_five", name: "Perfect Five", description: "5 perfect herds (no sheep lost)!", icon: "⭐", category: "achievement" /* Achievement */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "speed_demon", name: "Speed Demon", description: "Completed a level in under 30 seconds!", icon: "⚡", category: "achievement" /* Achievement */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "frontier_explorer", name: "Frontier Explorer", description: "Reached the AI frontier!", icon: "🌌", category: "achievement" /* Achievement */, rarity: "rare" /* Rare */, unlocked: false },
    // --- Concept Stickers ---
    { id: "sticker_io", name: "Input/Output", description: "Learned about inputs and outputs!", icon: "⇄", category: "concept" /* Concept */, rarity: "common" /* Common */, unlocked: false },
    { id: "sticker_patterns", name: "Pattern Finder", description: "Discovered how AI finds patterns!", icon: "🔍", category: "concept" /* Concept */, rarity: "common" /* Common */, unlocked: false },
    { id: "sticker_noise", name: "Noise Handler", description: "Learned about noisy data!", icon: "📡", category: "concept" /* Concept */, rarity: "common" /* Common */, unlocked: false },
    { id: "sticker_emergence", name: "Emergence!", description: "Witnessed emergence in action!", icon: "🌀", category: "concept" /* Concept */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "sticker_local", name: "Local Thinker", description: "Experienced local information processing!", icon: "👥", category: "concept" /* Concept */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "sticker_ensemble", name: "Team Player", description: "Learned about ensemble methods!", icon: "🤝", category: "concept" /* Concept */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "sticker_training", name: "Trainer!", description: "Experienced the training loop!", icon: "🔄", category: "concept" /* Concept */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_distill", name: "Knowledge Keeper", description: "Learned knowledge distillation!", icon: "📚", category: "concept" /* Concept */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_adapt", name: "Adapt-A-Pup", description: "Mastered adaptation!", icon: "🦎", category: "concept" /* Concept */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_neural", name: "Neural Navigator", description: "Explored the neural meadow!", icon: "🧠", category: "concept" /* Concept */, rarity: "legendary" /* Legendary */, unlocked: false },
    // --- Weather Stickers ---
    { id: "sticker_clear_day", name: "Clear Day", description: "Herded on a perfect clear day!", icon: "☀", category: "weather" /* Weather */, rarity: "common" /* Common */, unlocked: false },
    { id: "sticker_rain_storm", name: "Storm Rider", description: "Herded through a rainstorm!", icon: "⛈", category: "weather" /* Weather */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "sticker_snow_day", name: "Snow Day", description: "Herded in falling snow!", icon: "🌨", category: "weather" /* Weather */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "sticker_golden_hour", name: "Golden Hour", description: "Herded in beautiful golden light!", icon: "🌅", category: "weather" /* Weather */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_starry_night", name: "Night Shepherd", description: "Herded under the stars!", icon: "🌙", category: "weather" /* Weather */, rarity: "legendary" /* Legendary */, unlocked: false },
    // --- Secret Stickers ---
    { id: "sticker_hidden_pattern", name: "Hidden Pattern", description: "Found a secret pattern in the meadow...", icon: "🔮", category: "secret" /* Secret */, rarity: "legendary" /* Legendary */, unlocked: false },
    { id: "sticker_barks_secret", name: "Bark's Secret", description: "Discovered Elder Bark's hidden story!", icon: "📖", category: "secret" /* Secret */, rarity: "legendary" /* Legendary */, unlocked: false },
    { id: "sticker_all_breeds", name: "Master Breeder", description: "Cataloged all 12 sheep breeds!", icon: "🏆", category: "secret" /* Secret */, rarity: "legendary" /* Legendary */, unlocked: false },
    { id: "sticker_all_concepts", name: "AI Scholar", description: "Discovered every AI concept!", icon: "🎓", category: "secret" /* Secret */, rarity: "legendary" /* Legendary */, unlocked: false },
    // --- Milestone Stickers ---
    { id: "sticker_level_3", name: "Triple Star", description: "Got 3 stars on any level!", icon: "🌟", category: "milestone" /* Milestone */, rarity: "uncommon" /* Uncommon */, unlocked: false },
    { id: "sticker_all_apprentice", name: "Graduate Puppy", description: "3-starred all Apprentice levels!", icon: "📜", category: "milestone" /* Milestone */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_all_journeyman", name: "Journey's End", description: "3-starred all Journeyman levels!", icon: "🗺", category: "milestone" /* Milestone */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_daily_7", name: "Week Warrior", description: "7-day daily challenge streak!", icon: "📅", category: "milestone" /* Milestone */, rarity: "rare" /* Rare */, unlocked: false },
    { id: "sticker_daily_30", name: "Monthly Master", description: "30-day daily challenge streak!", icon: "🏅", category: "milestone" /* Milestone */, rarity: "legendary" /* Legendary */, unlocked: false },
    { id: "sticker_diversity_master", name: "Diversity Master", description: "Herded all 12 breeds in one level!", icon: "🌈", category: "milestone" /* Milestone */, rarity: "rare" /* Rare */, unlocked: false }
  ];
  var ALL_DISCOVERIES = {
    // AI Concepts discovered in levels
    what_is_ai: { name: "What is AI?", description: "A gentle introduction to artificial intelligence.", type: "concept_page" /* ConceptPage */, icon: "💡" },
    first_bark: { name: "First Bark!", description: "A sticker commemorating your very first bark.", type: "sticker" /* Sticker */, icon: "📢" },
    flocking_rules: { name: "Flocking Rules", description: "The three rules: Separation, Alignment, Cohesion.", type: "concept_page" /* ConceptPage */, icon: "📋" },
    breed_merino: { name: "Merino Sheep", description: "Known for the finest, softest wool. Represents AI weights — the parameters that give each model its unique properties.", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    noise_in_data: { name: "Noisy Data", description: "When data is messy or corrupted, AI struggles — just like herding in rain!", type: "concept_page" /* ConceptPage */, icon: "📡" },
    breed_highland: { name: "Highland Sheep", description: "Tough and resilient, with impressive horns. Represents AI biases — the pre-existing tendencies that affect all decisions.", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    emergence_explained: { name: "Emergence Explained", description: "Complex behavior from simple rules. The magic of flocking AND neural networks!", type: "concept_page" /* ConceptPage */, icon: "🌀" },
    breed_suffolk: { name: "Suffolk Sheep", description: "Distinctive black face and legs. Represents activation functions — the on/off switches that let neural networks make decisions.", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    elder_bark_origin: { name: "Elder Bark's Origin", description: 'A torn journal page: "...when I was a pup, the meadow stretched forever. But the Mist came, and with it, change..."', type: "lore_page" /* LorePage */, icon: "📖" },
    distributed_intelligence: { name: "Distributed Intelligence", description: "When no single unit has the full picture, but the group is smart anyway.", type: "concept_page" /* ConceptPage */, icon: "🕸" },
    breed_jacob: { name: "Jacob Sheep", description: "Multi-colored with distinctive spots. Represents multi-class classification — sorting things into many categories!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    ensemble_methods: { name: "Ensemble Methods", description: "Combining multiple AI models for better results. Like having a council of advisors!", type: "concept_page" /* ConceptPage */, icon: "🤝" },
    breed_soay: { name: "Soay Sheep", description: "One of the oldest breeds — survivors from ancient times. Represents evolutionary algorithms — AI that improves through selection!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    upgrade_barn: { name: "Barn Upgrade", description: "A blueprint for upgrading the farm barn. Unlocks the barn decoration!", type: "farm_upgrade" /* FarmUpgrade */, icon: "🏠" },
    loss_function: { name: "Loss Functions", description: 'How AI measures "how wrong" it is — and uses that to get better!', type: "concept_page" /* ConceptPage */, icon: "📉" },
    breed_valais: { name: "Valais Blacknose", description: "The cutest sheep — fluffy with a black face. Represents face recognition and CNNs!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    the_mist_secret: { name: "The Mist's Secret", description: `A faded page: "...the Mist isn't hiding the world. It's hiding what the world COULD be..."`, type: "lore_page" /* LorePage */, icon: "📖" },
    teacher_student: { name: "Teacher-Student Learning", description: "How big AI models teach small ones to be almost as smart!", type: "concept_page" /* ConceptPage */, icon: "🎓" },
    breed_navajo: { name: "Navajo Churro", description: "Sacred to the Navajo people. Represents cultural knowledge and transfer learning — using what you know to learn faster!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    bark_apprentice_story: { name: "Bark's Apprenticeship", description: '"My teacher was called Willow. She could herd a hundred sheep with three barks. I was not so talented... but I was persistent."', type: "lore_page" /* LorePage */, icon: "📖" },
    transfer_learning: { name: "Transfer Learning", description: "Using knowledge from one task to help with another. Like using herding skills in snow!", type: "concept_page" /* ConceptPage */, icon: "🔄" },
    breed_cheviot: { name: "Cheviot Sheep", description: "Hill breed — sure-footed on steep terrain. Represents gradient ascent — finding the path uphill to better solutions!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    breed_romanov: { name: "Romanov Sheep", description: 'Russian breed that thrives in cold. Represents the "cold start" problem — when AI has no prior data!', type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    breed_wooly: { name: "Wooly Sheep", description: "The classic fluffy white sheep — the very first data points in your dataset!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    breed_dorper: { name: "Dorper Sheep", description: "Hardy hair sheep that shed their own wool. Represents regularization — keeping only what matters!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    upgrade_hot_spring: { name: "Hot Spring", description: "A natural hot spring blueprint. Sheep (and puppies) can warm up here!", type: "farm_upgrade" /* FarmUpgrade */, icon: "♨" },
    deep_learning: { name: "Deep Learning", description: "Stacking many layers of neurons to learn increasingly complex patterns!", type: "concept_page" /* ConceptPage */, icon: "🧠" },
    backpropagation: { name: "Backpropagation", description: "How neural networks learn: send a signal forward, measure the error, then propagate corrections backward!", type: "concept_page" /* ConceptPage */, icon: "↩" },
    breed_katahdin: { name: "Katahdin Sheep", description: "Hair sheep that don't need shearing. Represents lossless compression — keeping what matters, discarding what doesn't!", type: "sheep_catalog" /* SheepCatalog */, icon: "🐑" },
    bark_final_teaching: { name: "Bark's Final Teaching", description: `"The secret isn't in the barking, young one. It's in the listening. Watch the flock, and they'll tell you what they need."`, type: "lore_page" /* LorePage */, icon: "📖" },
    hidden_neural_pattern: { name: "Hidden Neural Pattern", description: "A strange pattern in the meadow that looks like... a neural network? SECRET discovery!", type: "secret" /* Secret */, icon: "🔮" },
    ai_ethics: { name: "AI Ethics", description: "With great power comes great responsibility. Who decides what AI should and shouldn't do?", type: "concept_page" /* ConceptPage */, icon: "⚖" },
    agi_definition: { name: "What is AGI?", description: "Artificial General Intelligence — AI that can do ANY intellectual task a human can. We're not there... yet.", type: "concept_page" /* ConceptPage */, icon: "🌟" },
    bark_final_secret: { name: "Bark's True Secret", description: `"I wasn't always an elder. Once, I was a lost puppy in the Mist. But I found my way by watching the sheep. They taught me everything."`, type: "lore_page" /* LorePage */, icon: "📖" },
    mist_origin: { name: "Origin of the Mist", description: `The deepest secret: "The Mist is the space between what we know and what we could discover. It's not an obstacle — it's an invitation."`, type: "secret" /* Secret */, icon: "🌫" }
  };
  var ALL_FARM_UPGRADES = [
    { id: "upgrade_barn", name: "Cozy Barn", description: "A warm barn for the sheep to rest.", icon: "🏠", cost: 3, unlocked: false, position: { x: 3, y: 5 } },
    { id: "upgrade_hot_spring", name: "Hot Spring", description: "A natural hot spring on the farm!", icon: "♨", cost: 5, unlocked: false, position: { x: 7, y: 3 } },
    { id: "upgrade_garden", name: "Flower Garden", description: "Beautiful flowers that attract butterflies.", icon: "🌸", cost: 2, unlocked: false, position: { x: 5, y: 7 } },
    { id: "upgrade_windmill", name: "Windmill", description: "An old windmill that creaks in the breeze.", icon: "🌀", cost: 4, unlocked: false, position: { x: 9, y: 2 } },
    { id: "upgrade_pond", name: "Duck Pond", description: "A peaceful pond with ducks!", icon: "🦆", cost: 3, unlocked: false, position: { x: 2, y: 8 } },
    { id: "upgrade_treehouse", name: "Treehouse", description: "A lookout treehouse with a great view!", icon: "🌳", cost: 6, unlocked: false, position: { x: 10, y: 6 } },
    { id: "upgrade_scarecrow", name: "Friendly Scarecrow", description: "Not scary at all — just friendly!", icon: "🧑‍🌾", cost: 2, unlocked: false, position: { x: 6, y: 9 } },
    { id: "upgrade_bench", name: "Contemplation Bench", description: "Sit and think about AI concepts...", icon: "🪑", cost: 1, unlocked: false, position: { x: 4, y: 4 } }
  ];
  var BREED_INFO = {
    ["wooly" /* Wooly */]: { name: "Wooly", description: "The classic fluffy white sheep. Gentle and predictable.", aiConcept: "Data Points — the basic units of information.", icon: "🐑", color: "#F5F5F0" },
    ["merino" /* Merino */]: { name: "Merino", description: "Premium wool sheep. Their fleece represents model weights — the parameters that make each model unique.", aiConcept: "Weights — the numbers that give a model its knowledge.", icon: "🐑", color: "#FFF8E7" },
    ["highland" /* Highland */]: { name: "Highland", description: "Tough Scottish sheep with impressive horns. They represent biases — built-in tendencies.", aiConcept: "Biases — the starting assumptions that shape all outputs.", icon: "🐑", color: "#A0522D" },
    ["suffolk" /* Suffolk */]: { name: "Suffolk", description: "Black-faced sheep known for meat production. They represent activation functions.", aiConcept: "Activation Functions — the on/off switches in neural networks.", icon: "🐑", color: "#2D2D2D" },
    ["dorper" /* Dorper */]: { name: "Dorper", description: "Hair sheep that don't need shearing. They represent regularization — simplifying models.", aiConcept: "Regularization — preventing models from memorizing instead of learning.", icon: "🐑", color: "#D2B48C" },
    ["jacob" /* Jacob */]: { name: "Jacob", description: "Multi-colored spotted sheep. They represent multi-class classification!", aiConcept: "Multi-class Classification — sorting into many categories.", icon: "🐑", color: "#F5F5F0" },
    ["soay" /* Soay */]: { name: "Soay", description: "Ancient breed from Scotland. Represents evolutionary algorithms.", aiConcept: "Evolutionary Algorithms — AI that improves through selection and mutation.", icon: "🐑", color: "#8B7355" },
    ["valais" /* Valais */]: { name: "Valais Blacknose", description: "The world's cutest sheep! Represents CNNs and face recognition.", aiConcept: "Convolutional Neural Networks — AI that sees and recognizes patterns.", icon: "🐑", color: "#2D2D2D" },
    ["navajo" /* Navajo */]: { name: "Navajo Churro", description: "Sacred to the Navajo people. Represents transfer learning.", aiConcept: "Transfer Learning — using knowledge from one task to help with another.", icon: "🐑", color: "#DEB887" },
    ["katahdin" /* Katahdin */]: { name: "Katahdin", description: "Smooth hair sheep. Represents lossless compression in AI.", aiConcept: "Compression — keeping what matters, discarding what doesn't.", icon: "🐑", color: "#FAEBD7" },
    ["cheviot" /* Cheviot */]: { name: "Cheviot", description: "Sure-footed hill breed. Represents gradient-based optimization.", aiConcept: "Gradient Descent — finding the path to better solutions step by step.", icon: "🐑", color: "#FFF5EE" },
    ["romanov" /* Romanov */]: { name: "Romanov", description: "Russian cold-weather breed. Represents the cold start problem in AI.", aiConcept: "Cold Start — when AI has no prior data to work with.", icon: "🐑", color: "#696969" }
  };
  function getCollectionProgress(stickers, discoveries, sheepCatalog) {
    return {
      stickers: { found: Object.values(stickers).filter(Boolean).length, total: ALL_STICKERS.length },
      discoveries: { found: Object.values(discoveries).filter(Boolean).length, total: Object.keys(ALL_DISCOVERIES).length },
      breeds: { found: Object.values(sheepCatalog).filter(Boolean).length, total: Object.keys(BREED_INFO).length }
    };
  }

  // src/lib/mist/daily.ts
  function getTodayString() {
    const d = /* @__PURE__ */ new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function dateSeed(dateStr) {
    let hash = 0;
    for (let i = 0; i < dateStr.length; i++) {
      const char = dateStr.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }
  var DAILY_NAMES = [
    "Morning Mist",
    "Golden Hour",
    "Storm Chase",
    "Frost Dawn",
    "Windy Ridge",
    "Clover Field",
    "Twilight Herd",
    "Dewdrop Meadow",
    "Thunder Pasture",
    "Calm Before Storm",
    "Midnight Run",
    "First Light",
    "Fog Valley",
    "Autumn Drift",
    "Spring Bloom",
    "Summer Haze"
  ];
  var DAILY_DESCRIPTIONS = [
    "A fresh start! The meadow awaits.",
    "The golden light makes everything beautiful — and tricky.",
    "Storm clouds gather. Can you herd before the rain?",
    "Frost covers the ground. Sheep slide and slip!",
    "Strong winds push the flock off course.",
    "Lucky clovers dot the field — and so do challenges.",
    "The fading light limits your time. Hurry!",
    "Morning dew makes the grass slippery.",
    "Thunder scares the sheep. They panic easily!",
    "Everything seems calm... but surprises lurk.",
    "A mysterious night challenge. Visibility is limited.",
    "The earliest herder gets the best pasture!",
    "Thick fog. Trust your instincts!",
    "Falling leaves obscure the path.",
    "New life springs up everywhere — including obstacles!",
    "Heat shimmers make distances hard to judge."
  ];
  var ALL_RULES = [
    { type: "low_stamina", value: 0.6, description: "Stamina drains 40% faster — manage your energy!" },
    { type: "fast_sheep", value: 1.4, description: "Sheep move 40% faster — harder to control!" },
    { type: "fog_always", description: "Permanent fog — limited visibility!" },
    { type: "tiny_pen", description: "The pen is smaller — precision herding required!" },
    { type: "many_sheep", value: 15, description: "15 sheep to herd — a bigger flock!" },
    { type: "mirrored", description: "Controls are mirrored — everything feels backwards!" },
    { type: "no_bark_limit", description: "Unlimited barks but sheep are stubborn!" }
  ];
  function generateDailyChallenge() {
    const today = getTodayString();
    const seed = dateSeed(today);
    const rng = new SeededRNG(seed);
    const name = DAILY_NAMES[rng.nextInt(0, DAILY_NAMES.length - 1)];
    const description = DAILY_DESCRIPTIONS[rng.nextInt(0, DAILY_DESCRIPTIONS.length - 1)];
    const ruleCount = rng.nextBool(0.3) ? 2 : 1;
    const shuffledRules = rng.shuffle([...ALL_RULES]);
    const specialRules = shuffledRules.slice(0, ruleCount);
    const difficulty = specialRules.reduce((sum, r) => {
      if (r.type === "many_sheep") return sum + 2;
      if (r.type === "fog_always" || r.type === "mirrored") return sum + 2;
      return sum + 1;
    }, 0);
    const reward = {
      stickers: 1 + Math.floor(difficulty / 2),
      skillPoints: difficulty + 1,
      bonusDescription: difficulty >= 3 ? "Bonus: Legendary sticker chance!" : "Complete for rewards!"
    };
    return {
      date: today,
      seed,
      levelName: name,
      description,
      specialRules,
      reward,
      completed: false,
      stars: 0,
      bestTime: 0
    };
  }
  function getDailyWeather(seed) {
    const weathers = ["clear" /* Clear */, "cloudy" /* Cloudy */, "rainy" /* Rainy */, "foggy" /* Foggy */, "windy" /* Windy */, "golden" /* Golden */];
    return weathers[seed % weathers.length];
  }
  function getDailyBreeds(seed, count) {
    const allBreeds = Object.values(SheepBreed);
    const rng = new SeededRNG(seed + 42);
    const shuffled = rng.shuffle(allBreeds);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  // src/lib/mist/save.ts
  var SAVE_KEY = "mist_save_data";
  var SAVE_VERSION = 1;
  function createNewSave() {
    return {
      version: SAVE_VERSION,
      lastPlayed: (/* @__PURE__ */ new Date()).toISOString(),
      totalPlayTime: 0,
      currentRank: "apprentice" /* Apprentice */,
      skillPoints: 2,
      // Start with 2 to unlock first skills immediately
      totalSkillPoints: 2,
      levelResults: {},
      highestUnlockedLevel: "app-1",
      unlockedSkills: [],
      stickers: { first_steps: true },
      // Starting sticker
      stickerCount: 1,
      discoveries: {},
      discoveryCount: 0,
      sheepCatalog: {
        ["wooly" /* Wooly */]: false,
        ["merino" /* Merino */]: false,
        ["highland" /* Highland */]: false,
        ["suffolk" /* Suffolk */]: false,
        ["dorper" /* Dorper */]: false,
        ["jacob" /* Jacob */]: false,
        ["soay" /* Soay */]: false,
        ["valais" /* Valais */]: false,
        ["navajo" /* Navajo */]: false,
        ["katahdin" /* Katahdin */]: false,
        ["cheviot" /* Cheviot */]: false,
        ["romanov" /* Romanov */]: false
      },
      farmUpgrades: [],
      dailyChallenges: {},
      dailyStreak: 0,
      lastDailyDate: "",
      totalSheepHerded: 0,
      totalBarks: 0,
      totalTimePlayed: 0,
      totalLevelsCompleted: 0,
      perfectHerds: 0,
      musicVolume: 0.7,
      sfxVolume: 0.8,
      parentLayerEnabled: true,
      showTutorials: true
    };
  }
  function loadSave() {
    if (typeof window === "undefined") return createNewSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createNewSave();
      const data = JSON.parse(raw);
      if (data.version < SAVE_VERSION) {
        return migrateSave(data);
      }
      return data;
    } catch {
      return createNewSave();
    }
  }
  function saveSave(data) {
    if (typeof window === "undefined") return;
    data.lastPlayed = (/* @__PURE__ */ new Date()).toISOString();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      console.warn("MIST: Save failed — storage may be full");
    }
  }
  function migrateSave(old) {
    const newData = createNewSave();
    newData.levelResults = old.levelResults || {};
    newData.unlockedSkills = old.unlockedSkills || [];
    newData.stickers = old.stickers || {};
    newData.discoveries = old.discoveries || {};
    newData.sheepCatalog = old.sheepCatalog || {};
    newData.totalSheepHerded = old.totalSheepHerded || 0;
    newData.totalBarks = old.totalBarks || 0;
    newData.totalLevelsCompleted = old.totalLevelsCompleted || 0;
    newData.skillPoints = (old.totalSkillPoints ?? 2) - (old.unlockedSkills?.length ?? 0);
    newData.totalSkillPoints = old.totalSkillPoints ?? 2;
    newData.currentRank = old.currentRank || "apprentice" /* Apprentice */;
    return newData;
  }
  function saveLevelResult(save, result) {
    const existing = save.levelResults[result.levelId];
    const isNew = !existing || result.stars > existing.stars;
    const isPersonalBest = !existing || result.time < existing.time;
    const updated = {
      ...save,
      levelResults: {
        ...save.levelResults,
        [result.levelId]: {
          ...result,
          personalBest: isPersonalBest,
          stars: Math.max(existing?.stars ?? 0, result.stars),
          time: Math.min(existing?.time ?? Infinity, result.time)
        }
      },
      // Only count stats delta on improvement (no inflation on replay)
      totalSheepHerded: save.totalSheepHerded + (isNew ? Math.max(0, result.sheepHerded - (existing?.sheepHerded ?? 0)) : 0),
      totalBarks: save.totalBarks + (isNew ? Math.max(0, result.barksUsed - (existing?.barksUsed ?? 0)) : 0),
      totalTimePlayed: save.totalTimePlayed + result.time,
      totalLevelsCompleted: save.totalLevelsCompleted + (existing ? 0 : 1)
    };
    if (isNew) {
      const newStars = result.stars - (existing?.stars ?? 0);
      const pointsEarned = newStars * 2;
      updated.skillPoints += pointsEarned;
      updated.totalSkillPoints += pointsEarned;
    }
    updated.currentRank = calculateRank(updated);
    const completedLevelIds = Object.keys(updated.levelResults).filter((id) => (updated.levelResults[id].stars ?? 0) >= 1);
    if (completedLevelIds.length > 0) {
      updated.highestUnlockedLevel = completedLevelIds[completedLevelIds.length - 1];
    }
    if (result.sheepHerded === result.sheepTotal) {
      updated.perfectHerds = (updated.perfectHerds || 0) + (existing?.wasPerfect ? 0 : 1);
      updated.levelResults[result.levelId] = { ...updated.levelResults[result.levelId], wasPerfect: true };
    }
    if (updated.totalLevelsCompleted >= 1 && !updated.stickers["first_herd"]) {
      updated.stickers["first_herd"] = true;
      updated.stickerCount++;
    }
    if (updated.totalSheepHerded >= 50 && !updated.stickers["fifty_club"]) {
      updated.stickers["fifty_club"] = true;
      updated.stickerCount++;
    }
    if (updated.perfectHerds >= 5 && !updated.stickers["perfect_five"]) {
      updated.stickers["perfect_five"] = true;
      updated.stickerCount++;
    }
    return updated;
  }
  function saveDiscovery(save, conceptKey) {
    if (save.discoveries[conceptKey]) return save;
    return {
      ...save,
      discoveries: { ...save.discoveries, [conceptKey]: true },
      discoveryCount: save.discoveryCount + 1
    };
  }
  function recordCollectible(save, collectible) {
    if (collectible.collectibleType === "sticker" /* Sticker */) {
      return unlockStickerCollectible(save, collectible.conceptKey);
    }
    let updated = saveDiscovery(save, collectible.conceptKey);
    if (collectible.conceptKey.startsWith("breed_")) {
      updated = saveBreedCatalog(updated, collectible.conceptKey.replace("breed_", ""));
    }
    if (collectible.collectibleType === "farm_upgrade" /* FarmUpgrade */ && !updated.farmUpgrades.includes(collectible.conceptKey)) {
      updated = { ...updated, farmUpgrades: [...updated.farmUpgrades, collectible.conceptKey] };
    }
    return updated;
  }
  function unlockStickerCollectible(save, conceptKey) {
    const candidates = [conceptKey, `sticker_${conceptKey}`];
    const stickerId = candidates.find((k) => ALL_STICKERS.some((s) => s.id === k));
    if (!stickerId || save.stickers[stickerId]) {
      return stickerId ? save : saveDiscovery(save, conceptKey);
    }
    return {
      ...save,
      stickers: { ...save.stickers, [stickerId]: true },
      stickerCount: save.stickerCount + 1
    };
  }
  function saveBreedCatalog(save, breed) {
    if (save.sheepCatalog[breed]) return save;
    return {
      ...save,
      sheepCatalog: { ...save.sheepCatalog, [breed]: true }
    };
  }
  function unlockSkill(save, skillId, cost) {
    if (save.unlockedSkills.includes(skillId)) return save;
    if (save.skillPoints < cost) return save;
    return {
      ...save,
      unlockedSkills: [...save.unlockedSkills, skillId],
      skillPoints: save.skillPoints - cost
    };
  }
  function saveDailyChallenge(save, challenge) {
    const today = getTodayString();
    let newStreak = save.dailyStreak;
    if (save.lastDailyDate !== today) {
      const yesterday = /* @__PURE__ */ new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split("T")[0];
      newStreak = save.lastDailyDate === yesterdayStr ? save.dailyStreak + 1 : 1;
    }
    return {
      ...save,
      dailyChallenges: { ...save.dailyChallenges, [today]: challenge },
      dailyStreak: newStreak,
      lastDailyDate: today,
      skillPoints: save.skillPoints + (challenge.completed ? challenge.reward.skillPoints : 0),
      totalSkillPoints: save.totalSkillPoints + (challenge.completed ? challenge.reward.skillPoints : 0)
    };
  }
  function calculateRank(save) {
    const totalStars = Object.values(save.levelResults).reduce((sum, r) => sum + (r.stars ?? 0), 0);
    const completedLevels = Object.values(save.levelResults).filter((r) => (r.stars ?? 0) >= 1).length;
    if (totalStars >= 20 && completedLevels >= 8) return "elder" /* Elder */;
    if (totalStars >= 12 && completedLevels >= 5) return "master" /* Master */;
    if (totalStars >= 5 && completedLevels >= 3) return "journeyman" /* Journeyman */;
    return "apprentice" /* Apprentice */;
  }
  function resetSave() {
    if (typeof window === "undefined") return createNewSave();
    localStorage.removeItem(SAVE_KEY);
    return createNewSave();
  }

  // src/lib/mist/engine.ts
  var DEFAULT_INPUT = {
    direction: "none",
    bark: false,
    ability: false,
    pause: false,
    interact: false,
    menu: false
  };
  var DEFAULT_WEATHER = "clear" /* Clear */;
  function createDogEntity(pos, unlockedAbilities) {
    const abilities = unlockedAbilities.map((id) => SKILL_TREE.find((s) => s.id === id)?.effect.ability).filter(Boolean);
    let barkRadius = BARK_BASE_RADIUS;
    let staminaMax = STAMINA_MAX;
    for (const id of unlockedAbilities) {
      const effect = SKILL_TREE.find((s) => s.id === id)?.effect;
      if (effect?.stat === "bark_radius" && effect.value) {
        barkRadius *= 1 + effect.value / 100;
      }
      if (effect?.stat === "stamina_max" && effect.value) {
        staminaMax *= 1 + effect.value / 100;
      }
    }
    return {
      id: "dog_player",
      type: "dog",
      pos: { ...pos },
      vel: { x: 0, y: 0 },
      facing: "down",
      stamina: staminaMax,
      staminaMax,
      barkRadius,
      barkCooldown: 0,
      isBarking: false,
      isMoving: false,
      animFrame: 0,
      abilities,
      activeAbility: abilities.includes("guide_bark" /* GuideBark */) ? "guide_bark" /* GuideBark */ : null,
      dashTimer: 0,
      tunnelTarget: null
    };
  }
  var useMistStore = createStore((set, get) => ({
    // Initial state
    screen: "title",
    currentLevel: null,
    grid: [],
    gridWidth: 0,
    gridHeight: 0,
    entities: [],
    dog: null,
    sheep: [],
    collectibles: [],
    obstacles: [],
    particles: [],
    timer: 0,
    barksUsed: 0,
    sheepInPen: 0,
    sheepLost: 0,
    totalSheep: 0,
    discoveriesThisLevel: [],
    isPaused: false,
    isComplete: false,
    weather: {
      current: DEFAULT_WEATHER,
      intensity: 0,
      windDir: { x: 0, y: 0 },
      particles: [],
      transitionTimer: 0
    },
    season: "spring" /* Spring */,
    currentDialog: null,
    dialogHistory: [],
    activeTutorial: null,
    tutorialIndex: 0,
    sandboxParams: {
      separation: 1.5,
      alignment: 1,
      cohesion: 1,
      sheepCount: 10,
      showVectors: false,
      showFlocks: true,
      placeObstacles: false,
      weather: "clear" /* Clear */,
      barkType: "guide_bark" /* GuideBark */
    },
    saveData: createNewSave(),
    input: DEFAULT_INPUT,
    flockingParams: RANK_FLOCKING_PRESETS.apprentice,
    cameraOffset: { x: 0, y: 0 },
    frameCount: 0,
    lastTime: 0,
    init: () => {
      const save = loadSave();
      set({ saveData: save });
    },
    setScreen: (screen) => set({ screen }),
    startLevel: (levelId) => {
      const level = getLevelById(levelId);
      if (!level) return;
      const save = get().saveData;
      const dayVariation = getTodayString().split("").reduce((a, ch) => a + ch.charCodeAt(0), 0) * 137 % 1e4;
      const seed = level.terrainSeed + (save.levelResults[levelId] ? dayVariation : 0);
      const grid = generateTerrain(level.gridSize.x, level.gridSize.y, seed, level.weather);
      const rng = new SeededRNG(seed);
      const sheep = spawnSheep(level, grid, rng);
      const collectibles = spawnCollectibles(level, grid, rng);
      const obstacles = spawnObstacles(level);
      const dog = createDogEntity({ x: 2, y: 2 }, save.unlockedSkills);
      const flockingParams = RANK_FLOCKING_PRESETS[level.rank] || RANK_FLOCKING_PRESETS.apprentice;
      const barkRadSkill = save.unlockedSkills.find((id) => SKILL_TREE.find((s) => s.id === id)?.effect.stat === "bark_radius");
      if (barkRadSkill) dog.barkRadius *= 1.25;
      set({
        screen: "game",
        currentLevel: level,
        grid,
        gridWidth: level.gridSize.x,
        gridHeight: level.gridSize.y,
        dog,
        sheep,
        collectibles,
        obstacles,
        particles: [],
        timer: 0,
        barksUsed: 0,
        sheepInPen: 0,
        sheepLost: 0,
        totalSheep: sheep.length,
        discoveriesThisLevel: [],
        isPaused: false,
        isComplete: false,
        weather: { current: level.weather, intensity: 0.5, windDir: { x: 0, y: 0 }, particles: [], transitionTimer: 0 },
        currentDialog: level.dialogIntro,
        dialogHistory: [],
        activeTutorial: level.tutorialSteps?.[0] ?? null,
        tutorialIndex: 0,
        flockingParams,
        entities: [dog, ...sheep, ...collectibles, ...obstacles]
      });
    },
    startDailyChallenge: () => {
      const challenge = generateDailyChallenge();
      const save = get().saveData;
      const existing = save.dailyChallenges[getTodayString()];
      if (existing?.completed) {
        set({ screen: "daily_challenge" });
        return;
      }
      let dailyWeather = getDailyWeather(challenge.seed);
      const gridSize = { x: 18, y: 12 };
      const sheepCount = challenge.specialRules.find((r) => r.type === "many_sheep")?.value ?? 8;
      const breeds = getDailyBreeds(challenge.seed, sheepCount);
      const grid = generateTerrain(gridSize.x, gridSize.y, challenge.seed, dailyWeather);
      const rng = new SeededRNG(challenge.seed);
      const sheep = spawnSheep({
        ...LEVELS[0],
        sheepCount,
        sheepBreeds: breeds,
        terrainSeed: challenge.seed,
        weather: dailyWeather,
        gridSize,
        obstacles: [],
        discoveries: [],
        objective: { type: "herd_all", description: challenge.description },
        dialogIntro: { id: "daily-intro", speaker: "elder_bark", text: challenge.description, emotion: "playful" },
        dialogOutro: { id: "daily-outro", speaker: "elder_bark", text: "Daily challenge complete! Come back tomorrow for a new one!", emotion: "proud" },
        parentLayerContent: { title: "Daily Challenge", conceptName: "Practice", whatHappened: "", aiConnection: "", tryAtHome: "", ageAppropriate: "" }
      }, grid, rng);
      const dog = createDogEntity({ x: 2, y: 2 }, save.unlockedSkills);
      const flockingParams = { ...RANK_FLOCKING_PRESETS.journeyman };
      const constraints = {};
      challenge.specialRules.forEach((rule) => {
        if (rule.type === "fast_sheep") flockingParams.speed *= rule.value ?? 1.4;
        if (rule.type === "low_stamina") constraints.staminaDrain = (rule.value ?? 0.6) * 16;
        if (rule.type === "fog_always") dailyWeather = "foggy" /* Foggy */;
        if (rule.type === "mirrored") dog._mirrored = true;
        if (rule.type === "no_bark_limit") constraints.maxBarks = 0;
      });
      set({
        screen: "game",
        currentLevel: {
          ...LEVELS[0],
          id: "daily",
          name: challenge.levelName,
          description: challenge.description,
          sheepCount,
          weather: dailyWeather,
          gridSize,
          objective: { type: "herd_all", description: challenge.description },
          constraints,
          discoveries: []
        },
        grid,
        gridWidth: gridSize.x,
        gridHeight: gridSize.y,
        dog,
        sheep,
        collectibles: [],
        obstacles: [],
        particles: [],
        timer: 0,
        barksUsed: 0,
        sheepInPen: 0,
        sheepLost: 0,
        totalSheep: sheep.length,
        discoveriesThisLevel: [],
        isPaused: false,
        isComplete: false,
        weather: { current: dailyWeather, intensity: 0.5, windDir: { x: 0, y: 0 }, particles: [], transitionTimer: 0 },
        currentDialog: { id: "daily-intro", speaker: "elder_bark", text: `Daily Challenge: ${challenge.levelName}! ${challenge.description}`, emotion: "playful" },
        dialogHistory: [],
        activeTutorial: null,
        tutorialIndex: 0,
        flockingParams,
        entities: [dog, ...sheep]
      });
    },
    updateGame: (dt) => {
      const state = get();
      if (state.isPaused || state.isComplete || !state.dog || !state.currentLevel || state.currentDialog) return;
      const dog = { ...state.dog };
      const input = state.input;
      const grid = state.grid;
      const gw = state.gridWidth;
      const gh = state.gridHeight;
      const newTimer = state.timer + dt;
      let speed = DOG_SPEED * dt;
      if (dog.abilities.includes("dash" /* Dash */) && dog.dashTimer > 0) {
        speed *= 2.5;
        dog.dashTimer -= dt;
      }
      const save = state.saveData;
      const speedSkill = save.unlockedSkills.find((id) => SKILL_TREE.find((s) => s.id === id)?.effect.stat === "speed");
      if (speedSkill) speed *= 1.15;
      const regenValue = get().saveData.unlockedSkills.map((id) => SKILL_TREE.find((s) => s.id === id)?.effect).find((e) => e?.stat === "stamina_regen")?.value;
      let dx = 0, dy = 0;
      const isMirrored = dog._mirrored === true;
      switch (input.direction) {
        case "up":
          dy = -speed;
          dog.facing = "up";
          break;
        case "down":
          dy = speed;
          dog.facing = "down";
          break;
        case "left":
          dx = isMirrored ? speed : -speed;
          dog.facing = isMirrored ? "right" : "left";
          break;
        case "right":
          dx = isMirrored ? -speed : speed;
          dog.facing = isMirrored ? "left" : "right";
          break;
      }
      dog.isMoving = dx !== 0 || dy !== 0;
      if (dog.isMoving) {
        dog.animFrame = (dog.animFrame + dt * 8) % 4;
        const drainMult = state.currentLevel.constraints.staminaDrain ? state.currentLevel.constraints.staminaDrain / 8 : 1;
        dog.stamina = Math.max(0, dog.stamina - STAMINA_DRAIN_RATE * drainMult * dt);
      } else {
        dog.animFrame = 0;
        const regenMult = regenValue ? 1 + regenValue / 100 : 1;
        dog.stamina = Math.min(dog.staminaMax, dog.stamina + STAMINA_REGEN_RATE * regenMult * dt);
      }
      if (dog.stamina > 0) {
        const newPosX = dog.pos.x + dx;
        const newPosY = dog.pos.y + dy;
        const tileX = Math.round(newPosX);
        const tileY = Math.round(newPosY);
        const targetTile = grid[tileY]?.[tileX];
        if (targetTile?.walkable) {
          dog.pos.x = Math.max(0.5, Math.min(gw - 1.5, newPosX));
          dog.pos.y = Math.max(0.5, Math.min(gh - 1.5, newPosY));
        } else {
          const slideX = grid[Math.round(dog.pos.y)]?.[Math.round(newPosX)];
          const slideY = grid[Math.round(newPosY)]?.[Math.round(dog.pos.x)];
          if (dx !== 0 && slideX?.walkable) dog.pos.x = Math.max(0.5, Math.min(gw - 1.5, newPosX));
          else if (dy !== 0 && slideY?.walkable) dog.pos.y = Math.max(0.5, Math.min(gh - 1.5, newPosY));
        }
      }
      if (dog.barkCooldown > 0) dog.barkCooldown -= dt;
      dog.isBarking = dog.barkCooldown > 0;
      const sheep = [...state.sheep];
      updateFlocking(sheep, dog, grid, gw, gh, state.flockingParams, dt);
      const { count: newSheepInPen } = checkPenEntries(sheep, gw, gh);
      checkLostSheep(sheep, gw, gh, dt);
      const collectibles = [...state.collectibles];
      const newDiscoveries = [...state.discoveriesThisLevel];
      const spawnedParticles = [];
      for (const c of collectibles) {
        if (c.discovered) continue;
        const dist = Math.sqrt((dog.pos.x - c.pos.x) ** 2 + (dog.pos.y - c.pos.y) ** 2);
        if (dist < 1.2) {
          c.discovered = true;
          newDiscoveries.push(c.conceptKey);
          const save2 = recordCollectible(get().saveData, c);
          set({ saveData: save2 });
          saveSave(save2);
          for (let i = 0; i < 8; i++) {
            const angle = i / 8 * Math.PI * 2;
            spawnedParticles.push({
              id: `p_${Date.now()}_${i}`,
              pos: { ...c.pos },
              vel: { x: Math.cos(angle) * 2, y: Math.sin(angle) * 2 },
              life: 1,
              maxLife: 1,
              color: "#FFD700",
              size: 4,
              particleType: "sparkle" /* Sparkle */
            });
          }
        }
      }
      const particles = state.particles.map((p) => ({
        ...p,
        pos: { x: p.pos.x + p.vel.x * dt, y: p.pos.y + p.vel.y * dt },
        life: p.life - dt,
        vel: { x: p.vel.x * 0.95, y: p.vel.y * 0.95 }
      })).filter((p) => p.life > 0);
      particles.push(...spawnedParticles);
      if (state.weather.current === "rainy" /* Rainy */ || state.weather.current === "snowy" /* Snowy */) {
        const isRain = state.weather.current === "rainy" /* Rainy */;
        if (Math.random() < 0.3) {
          particles.push({
            id: `wp_${Date.now()}`,
            pos: { x: Math.random() * gw, y: 0 },
            vel: { x: state.weather.windDir.x * 0.5, y: isRain ? 8 : 1.5 },
            life: 2,
            maxLife: 2,
            color: isRain ? "#7BA7CC" : "#FFFFFF",
            size: isRain ? 2 : 3,
            particleType: isRain ? "rain" /* Rain */ : "snow" /* Snow */
          });
        }
      }
      const level = state.currentLevel;
      const lostCount = sheep.filter((s) => s.isLost).length;
      const allResolved = newSheepInPen + lostCount >= state.totalSheep;
      const timeUp = level.objective.timeLimit ? newTimer >= level.objective.timeLimit : false;
      const tooManyLost = level.objective.maxLostSheep ? lostCount > level.objective.maxLostSheep : false;
      const isComplete = allResolved || timeUp || tooManyLost;
      set({
        dog,
        sheep,
        collectibles,
        particles,
        timer: newTimer,
        sheepInPen: newSheepInPen,
        sheepLost: sheep.filter((s) => s.isLost).length,
        discoveriesThisLevel: newDiscoveries,
        isComplete,
        frameCount: state.frameCount + 1
      });
      if (isComplete) {
        get().completeLevel();
      }
    },
    handleKeyDown: (key) => {
      const state = get();
      if (state.screen !== "game" || state.isComplete) return;
      let direction = "none";
      switch (key) {
        case "ArrowUp":
        case "w":
        case "W":
          direction = "up";
          break;
        case "ArrowDown":
        case "s":
        case "S":
          direction = "down";
          break;
        case "ArrowLeft":
        case "a":
        case "A":
          direction = "left";
          break;
        case "ArrowRight":
        case "d":
        case "D":
          direction = "right";
          break;
        case " ":
        case "Space":
          if (!state.currentDialog) get().bark();
          return;
        case "Escape":
          if (state.currentDialog) get().advanceDialog();
          else set({ isPaused: !state.isPaused });
          return;
        case "e":
        case "E":
          if (state.currentDialog) get().advanceDialog();
          return;
        case "q":
        case "Q":
          if (!state.currentDialog) get().useAbility();
          return;
      }
      set({ input: { ...state.input, direction } });
    },
    handleKeyUp: (key) => {
      const state = get();
      const currentDir = state.input.direction;
      let stillHeld = false;
      switch (key) {
        case "ArrowUp":
        case "w":
        case "W":
          stillHeld = currentDir !== "up";
          break;
        case "ArrowDown":
        case "s":
        case "S":
          stillHeld = currentDir !== "down";
          break;
        case "ArrowLeft":
        case "a":
        case "A":
          stillHeld = currentDir !== "left";
          break;
        case "ArrowRight":
        case "d":
        case "D":
          stillHeld = currentDir !== "right";
          break;
        default:
          return;
      }
      if (stillHeld) return;
      set({ input: { ...state.input, direction: "none" } });
    },
    bark: () => {
      const state = get();
      if (!state.dog || state.dog.barkCooldown > 0) return;
      const maxBarks = state.currentLevel?.constraints.maxBarks;
      if (maxBarks && state.barksUsed >= maxBarks) return;
      const dog = { ...state.dog };
      dog.isBarking = true;
      dog.barkCooldown = BARK_COOLDOWN;
      const save = state.saveData;
      for (const id of save.unlockedSkills) {
        const effect = SKILL_TREE.find((s) => s.id === id)?.effect;
        if (effect?.stat === "bark_cooldown" && effect.value) {
          dog.barkCooldown *= Math.max(0.1, 1 - effect.value / 100);
        }
      }
      const particles = [];
      const facingDirs = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 }
      };
      const dir = facingDirs[dog.facing];
      for (let i = 0; i < 6; i++) {
        const spread = (Math.random() - 0.5) * 0.8;
        particles.push({
          id: `bark_${Date.now()}_${i}`,
          pos: { ...dog.pos },
          vel: { x: dir.x * 3 + spread, y: dir.y * 3 + spread },
          life: 0.5,
          maxLife: 0.5,
          color: "#FFFFFF",
          size: 6,
          particleType: "bark" /* Bark */
        });
      }
      set({
        dog,
        barksUsed: state.barksUsed + 1,
        particles: [...state.particles, ...particles]
      });
    },
    useAbility: () => {
      const state = get();
      if (!state.dog || state.dog.abilities.length === 0) return;
      const dog = { ...state.dog };
      const currentIndex = dog.abilities.indexOf(dog.activeAbility ?? "dash" /* Dash */);
      const nextIndex = (currentIndex + 1) % dog.abilities.length;
      dog.activeAbility = dog.abilities[nextIndex];
      if (dog.activeAbility === "dash" /* Dash */) {
        dog.dashTimer = 0.3;
      }
      set({ dog });
    },
    advanceDialog: (choiceId) => {
      const state = get();
      if (!state.currentDialog) return;
      const nextId = choiceId ?? state.currentDialog.nextId;
      if (!nextId) {
        if (state.isComplete && state.currentLevel?.dialogOutro) {
        }
        set({ currentDialog: null });
        return;
      }
      const nextDialog = DIALOG_TREE[nextId];
      if (nextDialog) {
        set({
          currentDialog: {
            id: nextId,
            speaker: nextDialog.speaker ?? "elder_bark",
            text: nextDialog.text,
            emotion: nextDialog.emotion,
            choices: nextDialog.choices,
            unlockConcept: nextDialog.unlockConcept
          },
          dialogHistory: [...state.dialogHistory, state.currentDialog.id]
        });
      } else {
        set({ currentDialog: null });
      }
    },
    collectDiscovery: (entityId) => {
      const state = get();
      const collectible = state.collectibles.find((c) => c.id === entityId);
      if (!collectible || collectible.discovered) return;
      const updatedCollectibles = state.collectibles.map(
        (c) => c.id === entityId ? { ...c, discovered: true } : c
      );
      const newDiscoveries = [...state.discoveriesThisLevel, collectible.conceptKey];
      const save = recordCollectible(state.saveData, collectible);
      saveSave(save);
      set({
        collectibles: updatedCollectibles,
        discoveriesThisLevel: newDiscoveries,
        saveData: save
      });
    },
    completeLevel: () => {
      const state = get();
      if (!state.currentLevel) return;
      const level = state.currentLevel;
      const stars = calculateStars(
        level,
        state.timer,
        state.sheepInPen,
        state.totalSheep,
        state.barksUsed,
        state.discoveriesThisLevel.length,
        level.discoveries.length
      );
      const result = {
        levelId: level.id,
        stars,
        time: state.timer,
        sheepHerded: state.sheepInPen,
        sheepTotal: state.totalSheep,
        barksUsed: state.barksUsed,
        discoveriesFound: state.discoveriesThisLevel.length,
        personalBest: false,
        newDiscoveries: state.discoveriesThisLevel
      };
      let save = state.saveData;
      if (level.id === "daily") {
        const daily = generateDailyChallenge();
        const prevBest = save.dailyChallenges[daily.date]?.bestTime ?? Infinity;
        save = saveDailyChallenge(save, {
          ...daily,
          completed: stars >= 1 && state.sheepInPen >= state.totalSheep,
          stars,
          bestTime: Math.min(prevBest, state.timer)
        });
      } else {
        save = saveLevelResult(save, result);
      }
      saveSave(save);
      if (stars >= 1 && level.dialogOutro) {
        set({
          screen: "level_complete",
          isComplete: true,
          saveData: save,
          currentDialog: level.dialogOutro
        });
      } else {
        set({
          screen: "level_complete",
          isComplete: true,
          saveData: save
        });
      }
    },
    unlockSkillAction: (skillId) => {
      const state = get();
      const skill = SKILL_TREE.find((s) => s.id === skillId);
      if (!skill || !canUnlockSkill(skillId, state.saveData.unlockedSkills, state.saveData.skillPoints)) return;
      const save = unlockSkill(state.saveData, skillId, skill.cost);
      saveSave(save);
      set({ saveData: save });
    },
    resetSave: () => {
      const save = resetSave();
      saveSave(save);
      set({ saveData: save, screen: "title" });
    },
    setSandboxParam: (key, value) => {
      set((s) => ({
        sandboxParams: { ...s.sandboxParams, [key]: value }
      }));
    }
  }));

  // src/lib/game/audio.ts
  var ctx = null;
  var muted = false;
  function getCtx() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function tone(context, freq, startAt, duration, wave = "sine", volume = 0.15) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, startAt);
    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(1e-3, startAt + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.05);
    return gain;
  }
  function playSound(name) {
    if (muted) return;
    const c = getCtx();
    const now = c.currentTime;
    switch (name) {
      case "move":
        tone(c, 440, now, 0.08, "sine", 0.06);
        break;
      case "collect": {
        tone(c, 523, now, 0.1, "sine", 0.12);
        tone(c, 659, now + 0.1, 0.12, "sine", 0.12);
        break;
      }
      case "discover": {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const vibrato = c.createOscillator();
        const vibratoGain = c.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, now);
        vibrato.type = "sine";
        vibrato.frequency.setValueAtTime(6, now);
        vibratoGain.gain.setValueAtTime(20, now);
        vibrato.connect(vibratoGain);
        vibratoGain.connect(osc.frequency);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.3);
        osc.connect(gain);
        gain.connect(c.destination);
        vibrato.start(now);
        osc.start(now);
        vibrato.stop(now + 0.35);
        osc.stop(now + 0.35);
        break;
      }
      case "teach":
        tone(c, 660, now, 0.4, "triangle", 0.12);
        break;
      case "levelup": {
        [262, 330, 392, 523].forEach((freq, i) => tone(c, freq, now + i * 0.12, 0.2, "sine", 0.12));
        break;
      }
      case "error":
        tone(c, 220, now, 0.15, "sawtooth", 0.06);
        break;
      case "complete": {
        [262, 330, 392, 523, 659].forEach((freq, i) => tone(c, freq, now + i * 0.15, 0.25, "sine", 0.12));
        break;
      }
      case "bark": {
        tone(c, 180, now, 0.08, "square", 0.15);
        tone(c, 220, now + 0.06, 0.12, "square", 0.12);
        break;
      }
      case "quest":
        tone(c, 440, now, 0.1, "triangle", 0.1);
        tone(c, 550, now + 0.1, 0.15, "triangle", 0.1);
        break;
      case "quest_complete": {
        [392, 494, 587, 659, 784].forEach((freq, i) => tone(c, freq, now + i * 0.1, 0.2, "sine", 0.1));
        break;
      }
      case "splash": {
        const noise = c.createBufferSource();
        const buf = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        noise.buffer = buf;
        const g = c.createGain();
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(1e-3, now + 0.2);
        const filter = c.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 2e3;
        noise.connect(filter);
        filter.connect(g);
        g.connect(c.destination);
        noise.start(now);
        break;
      }
      case "step_grass":
        tone(c, 800 + Math.random() * 200, now, 0.03, "sine", 0.02);
        break;
      case "step_stone":
        tone(c, 200 + Math.random() * 100, now, 0.04, "triangle", 0.04);
        break;
      default:
        break;
    }
  }

  // web-src/util.ts
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function starsHtml(stars, size = "") {
    let out = "";
    for (let i = 1; i <= 3; i++) {
      out += `<span class="star ${size} ${i <= stars ? "lit" : ""}">★</span>`;
    }
    return out;
  }

  // web-src/screens.ts
  var collectionTab = "stickers";
  function setCollectionTab(tab) {
    collectionTab = tab;
  }
  var EMOTION_ICONS = {
    wise: "🧙",
    playful: "😊",
    concerned: "😟",
    proud: "🥰",
    mysterious: "🌙",
    encouraging: "💪"
  };
  var SPEAKERS = {
    elder_bark: { icon: "🐕", name: "Elder Bark" },
    narrator: { icon: "📖", name: "Narrator" },
    sheep: { icon: "🐑", name: "Sheep" },
    dog: { icon: "🐶", name: "You" }
  };
  function dialogHtml(dialog) {
    const speaker = SPEAKERS[dialog.speaker] ?? SPEAKERS.narrator;
    const choices = dialog.choices ?? [];
    return `
    <div class="dialog-backdrop" ${choices.length ? "" : 'data-action="dialog-advance"'}>
      <div class="dialog-box">
        <div class="dialog-speaker">
          <span class="dialog-speaker-icon">${speaker.icon}</span>
          <div>
            <p class="dialog-speaker-name">${esc(speaker.name)}</p>
            ${dialog.emotion ? `<span class="dialog-emotion">${EMOTION_ICONS[dialog.emotion] ?? ""} ${esc(dialog.emotion)}</span>` : ""}
          </div>
        </div>
        <p class="dialog-text">${esc(dialog.text)}</p>
        ${choices.length ? `<div class="dialog-choices">
          ${choices.map((c) => `<button class="btn btn-outline dialog-choice" data-action="dialog-choice" data-arg="${esc(c.nextId)}">${esc(c.text)}</button>`).join("")}
        </div>` : '<p class="dialog-hint">Press E or tap to continue…</p>'}
      </div>
    </div>`;
  }
  function renderTitle(app2) {
    const { saveData } = useMistStore.getState();
    const daily = generateDailyChallenge();
    const dailyDone = saveData.dailyChallenges[daily.date]?.completed;
    const hasProgress = Object.keys(saveData.levelResults).length > 0;
    app2.innerHTML = `
  <div class="screen screen-title">
    <div class="mist-particles">${Array.from({ length: 14 }).map((_, i) => `<div class="mist-puff" style="width:${60 + i * 15}px;height:${30 + i * 8}px;left:${i * 37 % 100}%;top:${20 + i * 23 % 60}%;animation-duration:${8 + i * 0.5}s"></div>`).join("")}
    </div>
    <div class="title-hero">
      <div class="title-dog">🐕</div>
      <h1 class="title-word">MIST</h1>
      <p class="title-sub">Tale of a Sheepdog Puppy</p>
    </div>
    <div class="rank-badge" style="background:${RANK_COLORS[saveData.currentRank]}">${RANK_LABELS[saveData.currentRank]}</div>
    <div class="menu">
      ${hasProgress ? `<button class="btn btn-primary btn-big" data-action="nav" data-arg="level_select">Continue Adventure</button>
           <button class="btn btn-outline" data-action="new-game">New Game</button>` : `<button class="btn btn-primary btn-big" data-action="nav" data-arg="level_select">New Game</button>`}
      <button class="btn ${dailyDone ? "btn-outline" : "btn-amber"}" data-action="daily-start">${dailyDone ? "Daily Challenge (Done ✓)" : `Daily: ${esc(daily.levelName)}`}</button>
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
  function renderLevelSelect(app2) {
    const { saveData } = useMistStore.getState();
    const sections = RANK_ORDER.map((rank) => {
      const levels = getLevelsForRank(rank);
      if (!levels.length) return "";
      const done = levels.filter((l) => (saveData.levelResults[l.id]?.stars ?? 0) >= 1).length;
      const cards = levels.map((level) => {
        const result = saveData.levelResults[level.id];
        const stars = result?.stars ?? 0;
        const unlocked = isLevelUnlocked(level.id, saveData.levelResults);
        return `
        <div class="card level-card ${unlocked ? "clickable" : "locked"}"
             ${unlocked ? `data-action="start-level" data-arg="${esc(level.id)}"` : ""}>
          <div class="level-card-top">
            <div>
              <p class="level-name">${esc(level.name)}</p>
              <p class="level-sub">${esc(level.subtitle)}</p>
            </div>
            ${unlocked ? "" : '<span class="level-lock">🔒</span>'}
          </div>
          <div class="level-card-bottom">
            <span>${starsHtml(stars)}</span>
            ${result ? `<span class="level-time">${result.time.toFixed(1)}s</span>` : ""}
          </div>
          ${result && result.discoveriesFound > 0 ? `<p class="level-disc">${result.discoveriesFound} discoveries</p>` : ""}
        </div>`;
      }).join("");
      return `
      <div class="rank-section">
        <div class="rank-header">
          <div class="rank-dot" style="background:${RANK_COLORS[rank]}"></div>
          <h3>${rank}</h3>
          <span class="rank-progress">${done}/${levels.length} completed</span>
        </div>
        <div class="level-grid">${cards}</div>
      </div>`;
    }).join("");
    app2.innerHTML = `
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
  function renderLevelComplete(app2) {
    const state = useMistStore.getState();
    const { currentLevel, timer, sheepInPen, totalSheep, discoveriesThisLevel, currentDialog, saveData } = state;
    if (!currentLevel) {
      renderLevelSelect(app2);
      return;
    }
    const isDaily = currentLevel.id === "daily";
    const result = isDaily ? saveData.dailyChallenges[generateDailyChallenge().date] : saveData.levelResults[currentLevel.id];
    const stars = result?.stars ?? 0;
    app2.innerHTML = `
  <div class="screen screen-complete">
    <div class="complete-wrap">
      ${currentDialog ? dialogHtml(currentDialog) : `
      <div class="card complete-card">
        <div class="complete-dog">🐕</div>
        <h2>${stars > 0 ? "Level Complete!" : "Try Again!"}</h2>
        <p class="complete-level-name">${esc(currentLevel.name)}</p>
        <div class="complete-stars">${starsHtml(stars, "big")}</div>
        <div class="complete-stats">
          <div class="stat-box"><p class="stat-val">${sheepInPen}/${totalSheep}</p><p class="stat-label">Sheep Herded</p></div>
          <div class="stat-box"><p class="stat-val">${timer.toFixed(1)}s</p><p class="stat-label">Time</p></div>
          <div class="stat-box"><p class="stat-val">${discoveriesThisLevel.length}</p><p class="stat-label">Discoveries</p></div>
        </div>
        ${stars >= 1 && currentLevel.aiConcept ? `
        <div class="concept-box">
          <p class="concept-title">AI Concept: ${esc(currentLevel.aiConcept.name)}</p>
          <p class="concept-text">${esc(currentLevel.aiConcept.metaphor)}</p>
        </div>` : ""}
        ${stars >= 1 && currentLevel.parentLayerContent && saveData.parentLayerEnabled ? `
        <p class="parent-hint">👨‍👩‍👧 Parent: ${esc(currentLevel.parentLayerContent.aiConnection.slice(0, 120))}${currentLevel.parentLayerContent.aiConnection.length > 120 ? "…" : ""}</p>` : ""}
        <div class="complete-actions">
          <button class="btn btn-outline" data-action="nav" data-arg="level_select">Levels</button>
          ${isDaily ? "" : `<button class="btn btn-primary" data-action="start-level" data-arg="${esc(currentLevel.id)}">${stars >= 3 ? "Perfect!" : stars > 0 ? "Replay" : "Retry"}</button>`}
        </div>
      </div>`}
    </div>
  </div>`;
  }
  function renderSkillTree(app2) {
    const { saveData } = useMistStore.getState();
    const sections = RANK_ORDER.map((rank) => {
      const skills = getSkillsForRank(rank);
      if (!skills.length) return "";
      const cards = skills.map((skill) => {
        const isUnlocked = saveData.unlockedSkills.includes(skill.id);
        const canUnlock = canUnlockSkill(skill.id, saveData.unlockedSkills, saveData.skillPoints);
        const cls = isUnlocked ? "unlocked" : canUnlock ? "available clickable" : "locked";
        return `
        <div class="card skill-card ${cls}" ${canUnlock ? `data-action="unlock-skill" data-arg="${esc(skill.id)}"` : ""}>
          <span class="skill-icon">${skill.icon}</span>
          <div class="skill-body">
            <p class="skill-name">${esc(skill.name)} ${isUnlocked ? '<span class="skill-check">✓</span>' : ""}</p>
            <p class="skill-desc">${esc(skill.description)}</p>
            ${isUnlocked ? `<p class="skill-effect">${esc(skill.effect.description)}</p>` : `<p class="skill-cost">Cost: ${skill.cost} pts${skill.requires?.length ? ` (requires ${skill.requires.length} skill${skill.requires.length > 1 ? "s" : ""})` : ""}</p>`}
          </div>
        </div>`;
      }).join("");
      return `
      <div class="rank-section">
        <div class="rank-header">
          <div class="rank-dot" style="background:${RANK_COLORS[rank]}"></div>
          <h3>${rank}</h3>
        </div>
        <div class="skill-grid">${cards}</div>
      </div>`;
    }).join("");
    app2.innerHTML = `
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
  function renderCollection(app2) {
    const { saveData } = useMistStore.getState();
    const progress = getCollectionProgress(saveData.stickers, saveData.discoveries, saveData.sheepCatalog);
    let content = "";
    if (collectionTab === "stickers") {
      content = `<div class="sticker-grid">${ALL_STICKERS.map((sticker) => {
        const found = !!saveData.stickers[sticker.id];
        const rarityCls = sticker.rarity === "legendary" /* Legendary */ ? "rarity-legendary" : sticker.rarity === "rare" /* Rare */ ? "rarity-rare" : sticker.rarity === "uncommon" /* Uncommon */ ? "rarity-uncommon" : "";
        return `
        <div class="card sticker-card ${found ? "found" : "missing"}">
          <span class="sticker-icon">${sticker.icon}</span>
          <p class="sticker-name">${esc(sticker.name)}</p>
          <span class="sticker-rarity ${rarityCls}">${sticker.rarity}</span>
        </div>`;
      }).join("")}</div>`;
    } else if (collectionTab === "discoveries") {
      content = `<div class="disc-grid">${Object.entries(ALL_DISCOVERIES).map(([key, disc]) => {
        const found = !!saveData.discoveries[key];
        return `
        <div class="card disc-card ${found ? "found" : "missing"}">
          <span class="disc-icon">${disc.icon}</span>
          <div>
            <p class="disc-name">${esc(disc.name)}</p>
            <p class="disc-desc">${found ? esc(disc.description) : "???"}</p>
          </div>
        </div>`;
      }).join("")}</div>`;
    } else {
      content = `<div class="disc-grid">${Object.entries(BREED_INFO).map(([breed, info]) => {
        const found = !!saveData.sheepCatalog[breed];
        return `
        <div class="card disc-card ${found ? "found" : "missing"}">
          <div class="breed-dot" style="background:${found ? info.color : "#333"}"></div>
          <div>
            <p class="disc-name">${esc(info.name)}</p>
            <p class="disc-desc">${found ? esc(info.description) : "???"}</p>
            ${found ? `<p class="breed-concept">AI Concept: ${esc(info.aiConcept)}</p>` : ""}
          </div>
        </div>`;
      }).join("")}</div>`;
    }
    const tabBtn = (t, label) => `<button class="btn btn-small ${collectionTab === t ? "btn-primary" : "btn-outline"}" data-action="collection-tab" data-arg="${t}">${label}</button>`;
    app2.innerHTML = `
  <div class="screen screen-menu screen-collection">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Collection Book</h2>
        <button class="btn btn-ghost" data-action="teachings-open">📚 Teachings</button>
      </div>
      <div class="collection-overview">
        ${[
      { label: "Stickers", ...progress.stickers },
      { label: "Discoveries", ...progress.discoveries },
      { label: "Breeds", ...progress.breeds }
    ].map((item) => `
          <div class="card overview-card">
            <p class="stat-val">${item.found}/${item.total}</p>
            <p class="stat-label">${item.label}</p>
            <div class="mini-progress"><div class="mini-progress-fill" style="width:${item.total ? item.found / item.total * 100 : 0}%"></div></div>
          </div>`).join("")}
      </div>
      <div class="tab-row">
        ${tabBtn("stickers", `Stickers (${progress.stickers.found})`)}
        ${tabBtn("discoveries", `Discoveries (${progress.discoveries.found})`)}
        ${tabBtn("breeds", `Breeds (${progress.breeds.found})`)}
      </div>
      ${content}
    </div>
  </div>`;
  }
  function renderDaily(app2) {
    const { saveData } = useMistStore.getState();
    const daily = generateDailyChallenge();
    const completed = saveData.dailyChallenges[daily.date]?.completed;
    app2.innerHTML = `
  <div class="screen screen-daily">
    <div class="card daily-card">
      <span class="daily-icon">🌅</span>
      <h2>Daily Challenge</h2>
      <p class="daily-name">${esc(daily.levelName)}</p>
      <p class="daily-desc">${esc(daily.description)}</p>
      ${daily.specialRules.length ? `<div class="daily-rules">
        ${daily.specialRules.map((r) => `<span class="daily-rule">${esc(r.description)}</span>`).join("")}
      </div>` : ""}
      <div class="daily-rewards">
        <p class="concept-title">Rewards</p>
        <p class="daily-desc">${daily.reward.stickers} sticker(s) + ${daily.reward.skillPoints} skill points</p>
      </div>
      ${completed ? `<p class="daily-done">Completed! ✓</p><p class="daily-desc">Come back tomorrow for a new challenge!</p>` : `<button class="btn btn-amber btn-big" data-action="daily-start">Start Challenge</button>`}
      <p class="daily-streak">Streak: <b>${saveData.dailyStreak} days</b> ${saveData.dailyStreak >= 7 ? "🔥" : ""}</p>
      <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
    </div>
  </div>`;
  }
  function renderSettings(app2) {
    const { saveData } = useMistStore.getState();
    app2.innerHTML = `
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
          <input type="checkbox" ${saveData.parentLayerEnabled ? "checked" : ""} data-setting="parentLayerEnabled">
        </label>
        <label class="check-row"><span>Show Tutorials</span>
          <input type="checkbox" ${saveData.showTutorials ? "checked" : ""} data-setting="showTutorials">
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
  function renderFarm(app2) {
    const { saveData } = useMistStore.getState();
    app2.innerHTML = `
  <div class="screen screen-menu screen-farm">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
        <h2>Your Farm</h2>
        <span class="rank-badge badge-amber">${saveData.farmUpgrades.length} Upgrades</span>
      </div>
      <p class="panel-blurb">As you complete levels and find discoveries, you unlock farm upgrades. Each one ties back to an AI concept you learned!</p>
      <div class="skill-grid">
        ${ALL_FARM_UPGRADES.map((upgrade) => {
      const owned = saveData.farmUpgrades.includes(upgrade.id);
      return `
          <div class="card farm-card ${owned ? "owned" : "missing"}">
            <span class="skill-icon">${upgrade.icon}</span>
            <div class="skill-body">
              <p class="skill-name">${esc(upgrade.name)} ${owned ? '<span class="skill-check">✓</span>' : ""}</p>
              <p class="skill-desc">${owned ? esc(upgrade.description) : "???"}</p>
              ${owned && upgrade.aiConcept ? `<p class="breed-concept">AI: ${esc(upgrade.aiConcept)}</p>` : ""}
            </div>
          </div>`;
    }).join("")}
      </div>
    </div>
  </div>`;
  }

  // src/lib/game/teachings.ts
  var farmTeachings = [
    {
      id: "farm-sheep-first",
      text: "Ah, you've found the sheep! Notice how they move together? In the world of machines, we call this a pattern. Machines learn by finding patterns too — they look at many examples and find what's the same.",
      insight: "pattern recognition",
      aiConcept: "Pattern Recognition",
      aiExplanation: "AI models learn to recognize patterns in data, just like your puppy learns to recognize sheep by seeing many of them.",
      subConcept: "visual-patterns"
    },
    {
      id: "farm-flock",
      text: "See how the sheep stay together? They follow each other without being told. Machines do something similar — when they see something that looks like what they know, they group it together.",
      insight: "clustering",
      aiConcept: "Clustering",
      aiExplanation: "Unsupervised learning groups similar data points together, like sheep naturally flocking.",
      subConcept: "unsupervised-grouping"
    },
    {
      id: "farm-pen",
      text: "This pen is where we gather the sheep. We sort them — the healthy ones here, the ones that need care there. Machines sort things too, by looking at their features.",
      insight: "classification",
      aiConcept: "Classification",
      aiExplanation: "Supervised learning categorizes data into classes, like sorting sheep into healthy and needs-care groups.",
      major: true,
      dialogSteps: [
        {
          text: "Come here, little one. Look at this pen — every sheep has its place.",
          speaker: "elder"
        },
        {
          text: "The farmer told me which sheep are healthy and which need extra care. I watched, and learned the difference.",
          speaker: "elder"
        },
        {
          text: "Machines learn the same way — someone shows them many examples with labels, and they figure out the rules for sorting.",
          speaker: "elder",
          action: "award_xp",
          actionParam: 15
        }
      ]
    },
    {
      id: "farm-elder",
      text: "This is my kennel. I've lived here many years. Everything I know, I learned from the dog before me, who learned from the dog before that. Knowledge passes down through generations.",
      insight: "knowledge transfer",
      aiConcept: "Knowledge Distillation",
      aiExplanation: "Large AI models transfer knowledge to smaller models, like a teacher passing wisdom to a student. Each generation stands on the last."
    },
    {
      id: "farm-grass",
      text: "Look at the grass — some patches are taller, some shorter, some have flowers. A machine looks at all these little differences to tell one thing from another. Every detail matters!",
      insight: "feature detection",
      aiConcept: "Feature Detection",
      aiExplanation: "AI systems detect distinguishing features in data to differentiate categories, like noticing grass height or flower presence to classify terrain.",
      subConcept: "feature-importance"
    },
    {
      id: "farm-haystack",
      text: "This haystack is made of many, many pieces of straw. Each one is small, but together they make something big and useful. Machines need lots of small pieces of information too — the more, the better they understand.",
      insight: "data volume",
      aiConcept: "Training Data Volume",
      aiExplanation: "More diverse training examples help AI models learn robust patterns, just as many straws make a strong haystack.",
      requiresDiscoveries: ["grass-pattern"]
    }
  ];
  var forestTeachings = [
    {
      id: "forest-path",
      text: "The forest has many paths. Some lead somewhere good, some don't. When you explore, you try one, and if it's wrong, you go back and try another. Machines do this too — it's called searching.",
      insight: "search",
      aiConcept: "Search Algorithms",
      aiExplanation: "BFS explores all options at each level (like checking every path from a fork), while DFS goes deep down one path before trying another.",
      major: true,
      dialogSteps: [
        {
          text: "Now this is a proper forest, isn't it? Full of twists and turns.",
          speaker: "elder"
        },
        {
          text: "When a sheep wanders off, I have to find them. I sniff down one trail, and if it goes cold, I backtrack and try another.",
          speaker: "elder"
        },
        {
          text: "Smart machines do the same thing — they search through possibilities, trying each one until they find the answer.",
          speaker: "elder",
          action: "award_xp",
          actionParam: 20
        }
      ]
    },
    {
      id: "forest-bridge",
      text: "This bridge connects two sides. Without it, you'd have to go all the way around! Machines look for shortcuts like this — ways to connect things efficiently.",
      insight: "optimization",
      aiConcept: "Graph Optimization",
      aiExplanation: "Finding shortest paths in graphs is fundamental to AI — from GPS navigation to neural network routing.",
      subConcept: "pathfinding"
    },
    {
      id: "forest-mushroom",
      text: "Look at these mushrooms — they grow in a pattern! Nature has rules, even if they're hidden. Finding the rules behind patterns is what smart machines do best.",
      insight: "features",
      aiConcept: "Feature Engineering",
      aiExplanation: "Identifying which features (like mushroom patterns) matter for a task is key to building effective AI models.",
      subConcept: "natural-features"
    },
    {
      id: "forest-deadend",
      text: "Sometimes a path just... ends. That's okay! In the world of machines, finding out what DOESN'T work is just as important as finding what does. Every dead end teaches you something.",
      insight: "backtracking",
      aiConcept: "Backtracking",
      aiExplanation: "Backtracking algorithms systematically try solutions and abandon them when they determine they cannot lead to a valid complete solution."
    },
    {
      id: "forest-cave",
      text: "This cave is dark and mysterious. You can't see what's inside from out here. Machines sometimes face things they can't fully see — they have to make their best guess with what they know.",
      insight: "uncertainty",
      aiConcept: "Handling Uncertainty",
      aiExplanation: "Probabilistic AI models handle uncertainty by computing likelihoods rather than certainties, making best guesses with incomplete information.",
      subConcept: "probability"
    },
    {
      id: "forest-fireflies",
      text: "Watch the fireflies — each one is a tiny signal in the dark. When they all glow together, they show you the way. Machines combine many tiny signals too, and together they point to the answer.",
      insight: "signal combination",
      aiConcept: "Ensemble Methods",
      aiExplanation: "Ensemble AI systems combine multiple weak signals or models into a strong prediction, like fireflies collectively illuminating a path.",
      requiresDiscoveries: ["firefly-glow", "cave-dark"]
    }
  ];
  var villageTeachings = [
    {
      id: "village-connections",
      text: "See how every house is connected by a path? In a machine's brain, we call these paths 'connections' or 'weights.' The more important a connection, the wider the path.",
      insight: "weights",
      aiConcept: "Neural Network Weights",
      aiExplanation: "Each connection in a neural network has a weight that determines how much signal passes through, like path width determining traffic flow."
    },
    {
      id: "village-center",
      text: "Everything leads to the fountain — the heart of the village. In a machine, information flows through layers, each one understanding something different, until it reaches an answer.",
      insight: "layers",
      aiConcept: "Network Layers",
      aiExplanation: "Deep neural networks process information through multiple layers, each extracting increasingly abstract features.",
      major: true,
      dialogSteps: [
        {
          text: "Listen to that water — it flows from the outer edges of the village, through the paths, and gathers here at the fountain.",
          speaker: "elder"
        },
        {
          text: "Each path adds a little to the flow. The outer paths notice small things — a leaf here, a pebble there. The inner paths notice bigger things — the shape of the land.",
          speaker: "elder"
        },
        {
          text: "Machines work in layers just like this. The first layer notices tiny details, the next layer combines them, and finally it all comes together as understanding.",
          speaker: "elder",
          action: "award_xp",
          actionParam: 20
        }
      ]
    },
    {
      id: "village-intersection",
      text: "See the sheep at the crossroads? They came from different directions but ended up at the same spot. Machines combine information from many sources to make decisions.",
      insight: "aggregation",
      aiConcept: "Feature Aggregation",
      aiExplanation: "Neural networks combine signals from multiple inputs at each node, weighted by their connection strengths.",
      subConcept: "sum-aggregation"
    },
    {
      id: "village-weights",
      text: "See how some paths are wider than others? The wider path means more people use it — it's more important. In a machine's brain, important connections have stronger 'weights' — they matter more.",
      insight: "connection strength",
      aiConcept: "Weight Magnitude",
      aiExplanation: "The magnitude of a neural network weight determines the strength of influence one neuron has on another, like a wider path handling more traffic.",
      subConcept: "weight-scale"
    },
    {
      id: "village-layers",
      text: "The village has layers — the outer houses, the inner paths, the center fountain. Each layer understands something different. Machines work in layers too — each one learns something deeper.",
      insight: "deep layers",
      aiConcept: "Deep Learning",
      aiExplanation: "Deep learning uses multiple hidden layers to build hierarchical representations, each layer capturing increasingly complex features."
    },
    {
      id: "village-bell",
      text: "Hear that bell? When it rings, the message spreads through the whole village — house by house, path by path. That's how signals travel through a machine's brain, activating each layer one after another.",
      insight: "activation",
      aiConcept: "Activation Functions",
      aiExplanation: 'Activation functions determine whether a neuron "fires" and passes its signal forward, like a bell ringing only when the message is strong enough.',
      requiresDiscoveries: ["bell-tower", "fountain-center"]
    }
  ];
  var mountainTeachings = [
    {
      id: "mountain-crystal",
      text: "These crystals hold something special — they store memories of this mountain. Machines store what they learn in something called 'weights' — numbers that hold everything they've seen.",
      insight: "model weights",
      aiConcept: "Model Weights",
      aiExplanation: "Neural network weights encode learned patterns from training data. In ternary systems, weights are just -1, 0, or +1.",
      subConcept: "ternary-weights"
    },
    {
      id: "mountain-campfire",
      text: "Sitting by the fire, you warm up. Training a machine is like building a fire — you feed it examples, and slowly it learns to glow with understanding.",
      insight: "training loop",
      aiConcept: "Training Loop",
      aiExplanation: "Training iterates over examples, adjusting weights to reduce errors, like adding fuel to a fire until it burns steady.",
      subConcept: "iterative-learning"
    },
    {
      id: "mountain-summit",
      text: "From up here, you can see everything — the farm, the forest, the village. A trained machine can see the whole picture too, not just pieces.",
      insight: "generalization",
      aiConcept: "Generalization",
      aiExplanation: "A well-trained model generalizes from training examples to new, unseen data — seeing the whole picture, not just memorizing.",
      major: true,
      dialogSteps: [
        {
          text: "We made it, little one. Look out there — every place we've been, all at once.",
          speaker: "elder"
        },
        {
          text: "When I was young, I only knew the farm. But as I learned more, I started to understand the forest, the village, all of it.",
          speaker: "elder"
        },
        {
          text: "A smart machine is the same. It practices on examples, but the real magic is when it understands things it has never seen before.",
          speaker: "narrator",
          action: "award_xp",
          actionParam: 30
        }
      ]
    },
    {
      id: "mountain-eagle",
      text: "The eagle flies above and sees patterns we can't see from the ground. That's what a machine does when it understands — it sees connections we might miss.",
      insight: "emergence",
      aiConcept: "Emergent Understanding",
      aiExplanation: "Large models develop emergent capabilities — abilities not explicitly trained for, like an eagle seeing patterns invisible from the ground.",
      subConcept: "emergent-abilities"
    },
    {
      id: "mountain-practice",
      text: "Every step up this mountain makes you stronger. Machines are the same — the more they practice, the better they get. But they need good examples to practice with, just like you need a good trail.",
      insight: "training data",
      aiConcept: "Training Data Quality",
      aiExplanation: "The quality and diversity of training data directly impacts model performance — practice makes perfect, but only with good examples."
    },
    {
      id: "mountain-snow",
      text: "No two snowflakes are alike, but they're all made of the same stuff. Machines learn from unique examples, but find the common thread that ties them together.",
      insight: "data diversity",
      aiConcept: "Data Diversity",
      aiExplanation: "Diverse training data helps models learn robust features rather than memorizing specific examples, like recognizing all snowflakes share a crystalline structure.",
      requiresDiscoveries: ["snow-flake", "crystal-glow"]
    }
  ];
  var meadowTeachings = [
    {
      id: "meadow-treat",
      text: "When you do something right and get a treat, you want to do it again, don't you? Machines learn the same way — they get a little reward when they make a good choice.",
      insight: "reward signal",
      aiConcept: "Reward Signals",
      aiExplanation: "In reinforcement learning, an agent receives numerical rewards for desirable actions, learning to maximize cumulative reward over time.",
      subConcept: "positive-reward"
    },
    {
      id: "meadow-paths",
      text: "Here in the meadow, you have a choice — follow the familiar trail, or explore a new one? The familiar trail is safe, but the new one might have something wonderful!",
      insight: "explore or exploit",
      aiConcept: "Exploration vs Exploitation",
      aiExplanation: "RL agents balance exploiting known rewarding strategies against exploring new options that might yield even greater rewards.",
      major: true,
      dialogSteps: [
        {
          text: "Ah, the meadow. This is where I learned one of the most important lessons.",
          speaker: "elder"
        },
        {
          text: "You see, there are two kinds of trails here — ones you know, and ones you don't. The known trail gives you flowers. But what about the unknown one?",
          speaker: "elder"
        },
        {
          text: "Sometimes you must wander into the unknown to find something even better. Machines face this same choice every day — stick with what works, or try something new.",
          speaker: "elder",
          action: "award_xp",
          actionParam: 20
        }
      ]
    },
    {
      id: "meadow-trick",
      text: "Watch me do this trick — spin, then bark, then sit. I learned it step by step. First just the spin got a treat, then spin-and-bark. Machines learn tricks this way too, building up complex actions from simple ones.",
      insight: "policy learning",
      aiConcept: "Policy Learning",
      aiExplanation: "A policy maps states to actions; policy gradient methods learn these mappings by trying actions and reinforcing the ones that lead to rewards.",
      subConcept: "policy-gradient"
    },
    {
      id: "meadow-flowers",
      text: "Each flower in this meadow has a different number of petals. Imagine you could guess which path leads to the most flowers — you'd learn by trying! That 'guess' is what machines call a value.",
      insight: "Q-values",
      aiConcept: "Q-Values",
      aiExplanation: "Q-values estimate the expected future reward for taking a specific action in a given state, forming the core of Q-learning algorithms.",
      subConcept: "value-estimation"
    },
    {
      id: "meadow-praise",
      text: "A treat is nice, but you know what's even better? Praise! When the farmer says 'Good dog!' that means something. Machines can be guided by the shape of their rewards — small nudges in the right direction.",
      insight: "reward shaping",
      aiConcept: "Reward Shaping",
      aiExplanation: "Reward shaping adds intermediate rewards to guide learning, making it easier for agents to discover good behaviors without waiting for rare final rewards."
    },
    {
      id: "meadow-butterfly",
      text: "See that butterfly? It doesn't know where the best flowers are, but it keeps landing and trying. Each landing teaches it something new. In time, it finds the most beautiful flowers in the whole meadow.",
      insight: "trial & error",
      aiConcept: "Trial-and-Error Learning",
      aiExplanation: "Reinforcement learning is fundamentally trial-and-error: agents try actions, observe outcomes, and update their strategy based on rewards received.",
      requiresDiscoveries: ["meadow-treat", "meadow-paths"]
    }
  ];
  var lakeTeachings = [
    {
      id: "lake-murky",
      text: "This water is a bit murky. Before you can see the fish, you have to clear the water. Machines get messy data too — they have to clean it up before they can learn from it.",
      insight: "data cleaning",
      aiConcept: "Data Cleaning",
      aiExplanation: "Data cleaning removes errors, inconsistencies, and missing values from datasets, ensuring models learn from accurate information.",
      subConcept: "noise-removal"
    },
    {
      id: "lake-stream",
      text: "Watch how the stream flows — from the spring, through the rocks, into the lake. Each step changes the water a little. Machines process data in steps too, passing it through a pipeline until it's ready.",
      insight: "pipelines",
      aiConcept: "Feature Pipelines",
      aiExplanation: "ML pipelines chain together data collection, cleaning, transformation, and feature extraction steps into an automated workflow.",
      major: true,
      dialogSteps: [
        {
          text: "Sit here by the stream with me. Watch the water carefully.",
          speaker: "elder"
        },
        {
          text: "It starts as rain, filters through the earth, picks up minerals, flows over rocks, and arrives here clean and clear. Each step matters.",
          speaker: "elder"
        },
        {
          text: "Machines prepare their data the same way — raw information flows through many steps, and at each one it gets a little more useful.",
          speaker: "narrator",
          action: "award_xp",
          actionParam: 20
        }
      ]
    },
    {
      id: "lake-boat",
      text: "See that boat? It carries many fish at once, not one at a time. That's much faster! Machines also work in batches — they look at many examples at once instead of one by one.",
      insight: "batch processing",
      aiConcept: "Batch Processing",
      aiExplanation: "Processing data in batches (rather than one at a time) is more efficient and helps neural networks learn more stable patterns.",
      subConcept: "mini-batch"
    },
    {
      id: "lake-reflection",
      text: "Look at the lake's reflection — it's like the world, but slightly different! Tilt your head and it changes. Machines can create new examples this way too, by making small changes to what they already have.",
      insight: "data augmentation",
      aiConcept: "Data Augmentation",
      aiExplanation: "Data augmentation creates variations of training examples (rotations, flips, color shifts) to increase dataset diversity and improve model robustness."
    },
    {
      id: "lake-calm",
      text: "On a calm day, the lake is perfectly still — the water is level everywhere. Machines like it when their data is balanced like that, not tilted too much in one direction.",
      insight: "normalization",
      aiConcept: "Normalization",
      aiExplanation: "Normalization scales input data to a consistent range (e.g., 0 to 1), helping neural networks learn faster and more stably.",
      subConcept: "feature-scaling"
    },
    {
      id: "lake-spring",
      text: "Deep below, there's a spring that feeds this whole lake. One pure source, flowing into many streams. A machine's most important data — the source — has to be trustworthy, or everything downstream goes wrong.",
      insight: "data source",
      aiConcept: "Data Source Integrity",
      aiExplanation: 'The quality of a machine learning system fundamentally depends on the integrity of its data sources — "garbage in, garbage out."',
      requiresDiscoveries: ["lake-murky", "lake-stream"]
    }
  ];
  var ruinsTeachings = [
    {
      id: "ruins-scroll",
      text: "This old scroll only holds a few words — just enough for right now. That's like a machine's short-term memory. It holds onto things just long enough to use them, then lets go.",
      insight: "short-term memory",
      aiConcept: "Short-Term Memory",
      aiExplanation: "Recurrent neural networks maintain a hidden state that acts as short-term memory, carrying information from one step to the next.",
      subConcept: "hidden-state"
    },
    {
      id: "ruins-statue",
      text: "This statue has stood here for a thousand years. No matter what happens day to day, it remembers the old stories forever. Machines have a long-term memory too — it's called the trained model.",
      insight: "long-term memory",
      aiConcept: "Long-Term Memory",
      aiExplanation: "A trained neural network's weights serve as long-term memory, encoding knowledge that persists across all future interactions.",
      major: true,
      dialogSteps: [
        {
          text: "This old statue... it was here before me, before the farmer, before the village itself.",
          speaker: "elder"
        },
        {
          text: "It remembers everything — the ancient stories carved into its stone. That's what we call long-term memory.",
          speaker: "elder"
        },
        {
          text: "Machines build their own kind of long-term memory. Everything they learn gets carved into their weights — numbers that last, like stone.",
          speaker: "narrator",
          action: "award_xp",
          actionParam: 25
        }
      ]
    },
    {
      id: "ruins-mosaic",
      text: "Look at this mosaic — hundreds of tiny tiles making one picture. When you look at it, your eyes don't see every tile. They focus on the important parts. Machines do this too, with something called 'attention.'",
      insight: "attention focus",
      aiConcept: "Attention Mechanism",
      aiExplanation: "Attention mechanisms allow models to focus on the most relevant parts of their input, like eyes focusing on key tiles in a mosaic.",
      subConcept: "self-attention"
    },
    {
      id: "ruins-gate",
      text: "This old gate — see how it opens and closes? In a machine, there are tiny gates that decide what to remember and what to forget. Open the gate for important things, close it for things that don't matter.",
      insight: "memory gates",
      aiConcept: "Memory Gates",
      aiExplanation: "LSTM networks use forget, input, and output gates to control information flow, deciding what to store, update, or discard from memory.",
      subConcept: "gating-mechanism"
    },
    {
      id: "ruins-pillar",
      text: "See these pillars? They hold up the roof. But there's only so many of them — they can only hold so much story. Machines have a limit too, on how much they can think about at once.",
      insight: "context window",
      aiConcept: "Context Window",
      aiExplanation: "Transformer models have a fixed context window limiting how many tokens they can process at once, like pillars supporting a limited span of roof."
    },
    {
      id: "ruins-bookshelf",
      text: "This bookshelf is full of old knowledge. But you can't read every book at the same time — you pick the one you need. Machines with attention do the same, pulling the right memories when they need them.",
      insight: "retrieval",
      aiConcept: "Retrieval-Augmented Memory",
      aiExplanation: "Retrieval-augmented generation (RAG) lets models search external knowledge stores for relevant information, extending their effective memory beyond training.",
      requiresDiscoveries: ["ruins-scroll", "ruins-statue"]
    }
  ];
  var skyTeachings = [
    {
      id: "sky-clouds",
      text: "Look at the clouds — that one looks like a sheep! Your mind combined two things: a cloud and a sheep. Generative machines do this too — they mix patterns together to make something new.",
      insight: "pattern combination",
      aiConcept: "Pattern Combination",
      aiExplanation: "Generative models learn to combine and recombine learned patterns in novel ways, creating new outputs that resemble but differ from training data.",
      subConcept: "latent-combination"
    },
    {
      id: "sky-wind",
      text: "The wind picks up leaves and drops them in new places. It doesn't plan — it samples! Each leaf lands somewhere a little random. Creative machines work like the wind, picking from many possibilities.",
      insight: "sampling",
      aiConcept: "Sampling",
      aiExplanation: "Generative models sample from a probability distribution to produce outputs, introducing controlled randomness that drives creativity and diversity.",
      major: true,
      dialogSteps: [
        {
          text: "Feel that wind? It carries seeds, leaves, petals — dropping them wherever it pleases.",
          speaker: "elder"
        },
        {
          text: "It doesn't drop every seed in the same spot. It scatters them — some here, some there. That's how new flowers grow in unexpected places.",
          speaker: "elder"
        },
        {
          text: "Creative machines sample like the wind — choosing from possibilities with a little randomness, so every creation is unique.",
          speaker: "narrator",
          action: "award_xp",
          actionParam: 25
        }
      ]
    },
    {
      id: "sky-sun",
      text: "Sometimes the day is warm and calm — not much changes. Other times, a storm rolls in and everything shifts! Machines that create things have a 'temperature' — low means calm and safe, high means wild and surprising.",
      insight: "temperature",
      aiConcept: "Temperature",
      aiExplanation: "Temperature controls randomness in generation: low temperature produces predictable outputs, high temperature produces more diverse but riskier outputs.",
      subConcept: "sampling-temperature"
    },
    {
      id: "sky-rainbow",
      text: "A rainbow starts as plain white light, then slowly separates into colors — each one clearer than the last. Diffusion machines create the same way, starting from noise and slowly making something beautiful.",
      insight: "diffusion",
      aiConcept: "Diffusion Models",
      aiExplanation: "Diffusion models start with random noise and gradually refine it into coherent outputs, like light separating into a rainbow through a prism.",
      subConcept: "denoising"
    },
    {
      id: "sky-star",
      text: "When I howl at the stars, I have to be very specific — the right pitch, the right moment, or no one answers! When you ask a creative machine to make something, how you ask changes everything.",
      insight: "prompt crafting",
      aiConcept: "Prompt Engineering",
      aiExplanation: "Prompt engineering is the art of crafting input text to guide generative AI toward desired outputs, like choosing the right howl to get a response."
    },
    {
      id: "sky-breeze",
      text: "Even a gentle breeze can rearrange every cloud in the sky. In a creative machine, the tiniest change at the start can lead to a completely different result at the end. Small choices have big effects!",
      insight: "sensitivity",
      aiConcept: "Seed Sensitivity",
      aiExplanation: "Generative models use random seeds to initialize output; changing even a single seed value produces entirely different results, amplifying small inputs into big differences.",
      requiresDiscoveries: ["sky-clouds", "sky-wind"]
    }
  ];
  var allTeachings = [
    ...farmTeachings,
    ...forestTeachings,
    ...villageTeachings,
    ...mountainTeachings,
    ...meadowTeachings,
    ...lakeTeachings,
    ...ruinsTeachings,
    ...skyTeachings
  ];

  // src/lib/game/discoveries.ts
  var allDiscoveries = [
    // ── Farm (Pattern Recognition & Classification) ──────────────────
    {
      id: "sheep-sight",
      name: "First Sheep Sighting",
      emoji: "🐑",
      aiConcept: "Pattern Recognition",
      xp: 10,
      world: "farm"
    },
    {
      id: "flock-mind",
      name: "Flock Mind",
      emoji: "🧠",
      aiConcept: "Clustering",
      xp: 15,
      world: "farm",
      hint: "Watch how the sheep stick together..."
    },
    {
      id: "pen-purpose",
      name: "The Gathering Place",
      emoji: "🏡",
      aiConcept: "Classification",
      xp: 10,
      world: "farm"
    },
    {
      id: "elder-home",
      name: "Elder's Kennel",
      emoji: "🏠",
      aiConcept: "Knowledge Distillation",
      xp: 10,
      world: "farm"
    },
    {
      id: "grass-pattern",
      name: "Grass Pattern",
      emoji: "🌿",
      aiConcept: "Feature Detection",
      xp: 5,
      world: "farm"
    },
    {
      id: "hay-bale-sort",
      name: "Hay Bale Sort",
      emoji: "📜",
      aiConcept: "Decision Boundaries",
      xp: 15,
      world: "farm",
      hint: "The hay bales seem to be sorted somehow..."
    },
    {
      id: "wool-color-match",
      name: "Wool Color Match",
      emoji: "🧳",
      aiConcept: "Supervised Classification",
      xp: 20,
      world: "farm",
      hidden: true
    },
    {
      id: "sheep-herd-instinct",
      name: "Herd Instinct",
      emoji: "🐕",
      aiConcept: "Unsupervised Clustering",
      xp: 20,
      world: "farm",
      hidden: true
    },
    // ── Forest (Search Algorithms & Optimization) ───────────────────
    {
      id: "forest-path",
      name: "Hidden Path",
      emoji: "🌲",
      aiConcept: "Search",
      xp: 15,
      world: "forest",
      hint: "Not every path is visible from the start."
    },
    {
      id: "stream-cross",
      name: "Bridge Crossed",
      emoji: "🌊",
      aiConcept: "Graph Optimization",
      xp: 10,
      world: "forest"
    },
    {
      id: "mushroom-ring",
      name: "Mushroom Ring",
      emoji: "🍄",
      aiConcept: "Pattern Recognition",
      xp: 15,
      world: "forest"
    },
    {
      id: "cave-dark",
      name: "Dark Cave",
      emoji: "🦇",
      aiConcept: "Exploration",
      xp: 20,
      world: "forest",
      hidden: true
    },
    {
      id: "firefly-glow",
      name: "Firefly Glow",
      emoji: "✨",
      aiConcept: "Signal Processing",
      xp: 10,
      world: "forest"
    },
    {
      id: "owl-direction",
      name: "Owl's Direction",
      emoji: "🦉",
      aiConcept: "Heuristic Guidance",
      xp: 15,
      world: "forest",
      hint: "The owl always seems to know the way..."
    },
    {
      id: "trail-marking",
      name: "Trail Marking",
      emoji: "📖",
      aiConcept: "Search Memoization",
      xp: 10,
      world: "forest"
    },
    {
      id: "ancient-oak",
      name: "Ancient Oak",
      emoji: "🌳",
      aiConcept: "Local Optima",
      xp: 25,
      world: "forest",
      hidden: true
    },
    // ── Village (Neural Networks & Weights) ─────────────────────────
    {
      id: "house-link",
      name: "Connected Houses",
      emoji: "🏘️",
      aiConcept: "Neural Connections",
      xp: 15,
      world: "village"
    },
    {
      id: "fountain-center",
      name: "Central Hub",
      emoji: "⛲",
      aiConcept: "Network Layers",
      xp: 15,
      world: "village",
      hint: "All paths lead to the fountain eventually."
    },
    {
      id: "crossroads",
      name: "Busy Intersection",
      emoji: "🛤️",
      aiConcept: "Feature Aggregation",
      xp: 10,
      world: "village"
    },
    {
      id: "market-square",
      name: "Market Square",
      emoji: "🎬",
      aiConcept: "Data Processing",
      xp: 10,
      world: "village"
    },
    {
      id: "bell-tower",
      name: "Bell Tower",
      emoji: "🔔",
      aiConcept: "Signal Propagation",
      xp: 20,
      world: "village"
    },
    {
      id: "rooftop-antenna",
      name: "Rooftop Antenna",
      emoji: "🛡️",
      aiConcept: "Weight Initialization",
      xp: 15,
      world: "village",
      hint: "The antenna catches signals from far away."
    },
    {
      id: "sewer-gate",
      name: "Sewer Gate",
      emoji: "💧",
      aiConcept: "Activation Function",
      xp: 20,
      world: "village",
      hidden: true
    },
    {
      id: "windmill-gears",
      name: "Windmill Gears",
      emoji: "🌲",
      aiConcept: "Backpropagation",
      xp: 25,
      world: "village",
      hidden: true
    },
    // ── Mountain (Model Training & Generalization) ──────────────────
    {
      id: "crystal-glow",
      name: "Data Crystal",
      emoji: "💎",
      aiConcept: "Model Weights",
      xp: 20,
      world: "mountain"
    },
    {
      id: "campfire-warm",
      name: "Training Fire",
      emoji: "🔥",
      aiConcept: "Training Loop",
      xp: 15,
      world: "mountain",
      hint: "The fire grows stronger with each log added."
    },
    {
      id: "summit-view",
      name: "Summit Reached",
      emoji: "🗻️",
      aiConcept: "Generalization",
      xp: 30,
      world: "mountain"
    },
    {
      id: "eagle-perspective",
      name: "Eagle's View",
      emoji: "🦅",
      aiConcept: "Emergent Understanding",
      xp: 25,
      world: "mountain"
    },
    {
      id: "snow-flake",
      name: "Unique Snowflake",
      emoji: "❄️",
      aiConcept: "Individual Data Points",
      xp: 10,
      world: "mountain"
    },
    {
      id: "avalanche-echo",
      name: "Avalanche Echo",
      emoji: "🌪️",
      aiConcept: "Gradient Descent",
      xp: 25,
      world: "mountain",
      hint: "The smallest pebble can start the biggest slide."
    },
    {
      id: "icicle-shape",
      name: "Icicle Shape",
      emoji: "🌨️",
      aiConcept: "Overfitting",
      xp: 20,
      world: "mountain",
      hidden: true
    },
    {
      id: "base-camp-journal",
      name: "Base Camp Journal",
      emoji: "📓",
      aiConcept: "Training History",
      xp: 15,
      world: "mountain"
    },
    // ── Meadow (Reinforcement Learning) ─────────────────────────────
    {
      id: "reward-signal",
      name: "Reward Signal",
      emoji: "🌟",
      aiConcept: "Reward Function",
      xp: 10,
      world: "meadow",
      hint: "Every good action earns a little sparkle."
    },
    {
      id: "explore-exploit",
      name: "Explore or Exploit",
      emoji: "🔍",
      aiConcept: "Exploration vs. Exploitation",
      xp: 20,
      world: "meadow"
    },
    {
      id: "policy-path",
      name: "Policy Path",
      emoji: "🚩",
      aiConcept: "Policy",
      xp: 15,
      world: "meadow",
      hint: "The wisest pup follows a plan, not just instinct."
    },
    {
      id: "q-value-crystal",
      name: "Q-Value Crystal",
      emoji: "💎",
      aiConcept: "Q-Learning",
      xp: 25,
      world: "meadow",
      hidden: true
    },
    {
      id: "reward-shape",
      name: "Reward Shaping",
      emoji: "🌸",
      aiConcept: "Reward Shaping",
      xp: 20,
      world: "meadow"
    },
    {
      id: "optimal-route",
      name: "Optimal Route",
      emoji: "📱",
      aiConcept: "Optimal Policy",
      xp: 25,
      world: "meadow"
    },
    {
      id: "delayed-reward",
      name: "Delayed Reward",
      emoji: "⏳",
      aiConcept: "Delayed Rewards",
      xp: 30,
      world: "meadow",
      hidden: true
    },
    // ── Lake (Data Processing & Pipelines) ──────────────────────────
    {
      id: "stream-source",
      name: "Stream Source",
      emoji: "💧",
      aiConcept: "Data Source",
      xp: 10,
      world: "lake",
      hint: "Every stream starts from somewhere small."
    },
    {
      id: "filter-net",
      name: "Filter Net",
      emoji: "🦣",
      aiConcept: "Data Filtering",
      xp: 15,
      world: "lake"
    },
    {
      id: "batch-stone",
      name: "Batch Stone",
      emoji: "🪨",
      aiConcept: "Batching",
      xp: 15,
      world: "lake",
      hint: "Skip stones work best in groups of three."
    },
    {
      id: "augment-flower",
      name: "Augment Flower",
      emoji: "🌼",
      aiConcept: "Data Augmentation",
      xp: 20,
      world: "lake"
    },
    {
      id: "normalize-pool",
      name: "Normalize Pool",
      emoji: "🏊",
      aiConcept: "Normalization",
      xp: 20,
      world: "lake",
      hidden: true
    },
    {
      id: "clean-water",
      name: "Clean Water",
      emoji: "💧",
      aiConcept: "Data Cleaning",
      xp: 15,
      world: "lake"
    },
    {
      id: "pipeline-end",
      name: "Pipeline End",
      emoji: "📦",
      aiConcept: "Data Pipeline",
      xp: 25,
      world: "lake",
      hidden: true
    },
    // ── Ruins (Memory & Attention Mechanisms) ───────────────────────
    {
      id: "memory-hall",
      name: "Hall of Memory",
      emoji: "🏛️",
      aiConcept: "Memory Cells",
      xp: 20,
      world: "ruins",
      hint: "The walls remember what the world has forgotten."
    },
    {
      id: "scroll-archive",
      name: "Scroll Archive",
      emoji: "📜",
      aiConcept: "Long-Term Memory",
      xp: 15,
      world: "ruins"
    },
    {
      id: "attention-pillar",
      name: "Attention Pillar",
      emoji: "🔲",
      aiConcept: "Attention Mechanism",
      xp: 25,
      world: "ruins",
      hint: "Some pillars glow brighter than others for a reason."
    },
    {
      id: "gate-mechanism",
      name: "Gate Mechanism",
      emoji: "🚪",
      aiConcept: "Gating",
      xp: 20,
      world: "ruins",
      hidden: true
    },
    {
      id: "context-window",
      name: "Context Window",
      emoji: "📕",
      aiConcept: "Context Window",
      xp: 25,
      world: "ruins"
    },
    {
      id: "forgetting-stone",
      name: "Forgetting Stone",
      emoji: "🪨",
      aiConcept: "Forgetting Curve",
      xp: 20,
      world: "ruins",
      hidden: true
    },
    {
      id: "recall-statue",
      name: "Recall Statue",
      emoji: "📛",
      aiConcept: "Recall & Precision",
      xp: 30,
      world: "ruins"
    },
    // ── Sky (Generative AI & Creativity) ────────────────────────────
    {
      id: "pattern-weave",
      name: "Pattern Weave",
      emoji: "🌴",
      aiConcept: "Pattern Generation",
      xp: 15,
      world: "sky",
      hint: "The clouds never repeat the same shape twice."
    },
    {
      id: "sampling-cloud",
      name: "Sampling Cloud",
      emoji: "☁️",
      aiConcept: "Sampling",
      xp: 15,
      world: "sky"
    },
    {
      id: "temperature-breeze",
      name: "Temperature Breeze",
      emoji: "🍃",
      aiConcept: "Temperature",
      xp: 20,
      world: "sky",
      hint: "A gentle breeze makes predictable shapes; a wild one makes art."
    },
    {
      id: "diffusion-mist",
      name: "Diffusion Mist",
      emoji: "🌫️",
      aiConcept: "Diffusion Models",
      xp: 25,
      world: "sky",
      hidden: true
    },
    {
      id: "prompt-crystal",
      name: "Prompt Crystal",
      emoji: "💎",
      aiConcept: "Prompt Engineering",
      xp: 20,
      world: "sky"
    },
    {
      id: "latent-space",
      name: "Latent Space",
      emoji: "🌌",
      aiConcept: "Latent Space",
      xp: 30,
      world: "sky",
      hidden: true
    },
    {
      id: "creative-peak",
      name: "Creative Peak",
      emoji: "🌟",
      aiConcept: "AI Creativity",
      xp: 30,
      world: "sky"
    }
  ];

  // web-src/teachings.ts
  var WORLD_GROUPS = [
    { key: "farm", label: "Farm — Pattern Recognition & Classification", icon: "🌾", teachings: farmTeachings },
    { key: "forest", label: "Forest — Search & Optimization", icon: "🌲", teachings: forestTeachings },
    { key: "village", label: "Village — Data & Society", icon: "🏘️", teachings: villageTeachings },
    { key: "mountain", label: "Mountain — Training & Improvement", icon: "⛰️", teachings: mountainTeachings },
    { key: "meadow", label: "Meadow — Emergence & Systems", icon: "🌼", teachings: meadowTeachings },
    { key: "lake", label: "Lake — Evaluation & Reflection", icon: "🏞️", teachings: lakeTeachings },
    { key: "ruins", label: "Ruins — History of AI", icon: "🏛️", teachings: ruinsTeachings },
    { key: "sky", label: "Sky — Frontiers & Futures", icon: "☁️", teachings: skyTeachings }
  ];
  function renderTeachings(app2) {
    const groups = WORLD_GROUPS.map((group) => {
      const entries = group.teachings.map((t) => `
      <details class="card teaching-card">
        <summary>
          <span class="teaching-insight">${esc(t.insight)}</span>
          <span class="teaching-concept">${esc(t.aiConcept)}</span>
          ${t.major ? '<span class="teaching-major">★ major</span>' : ""}
        </summary>
        <div class="teaching-body">
          <p class="teaching-text">${esc(t.text)}</p>
          <p class="teaching-ai"><b>AI Concept — ${esc(t.aiConcept)}:</b> ${esc(t.aiExplanation)}</p>
          ${t.dialogSteps?.length ? `<div class="teaching-steps">
            ${t.dialogSteps.map((s) => `<p class="teaching-step"><b>${esc(s.speaker)}:</b> ${esc(s.text)}</p>`).join("")}
          </div>` : ""}
        </div>
      </details>`).join("");
      const discoveries = allDiscoveries.filter((d) => d.world === group.key);
      const discHtml = discoveries.length ? `
      <div class="teaching-discoveries">
        ${discoveries.map((d) => `<span class="teaching-discovery" title="${esc(d.hint ?? "")}">${d.emoji} ${esc(d.name)} <i>(${esc(d.aiConcept)})</i></span>`).join("")}
      </div>` : "";
      return `
      <div class="rank-section">
        <div class="rank-header"><h3>${group.icon} ${esc(group.label)}</h3></div>
        ${entries}
        ${discHtml}
      </div>`;
    }).join("");
    app2.innerHTML = `
  <div class="screen screen-menu screen-teachings">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="teachings-back">← Back</button>
        <h2>Teachings Codex 📚</h2>
      </div>
      <p class="panel-blurb">Elder Bark's collected wisdom — every lesson connects the puppy's world to a real idea from machine learning. Tap a teaching to read it.</p>
      ${groups}
    </div>
  </div>`;
  }

  // web-src/gameview.ts
  var TILE_COLORS = {
    grass: { a: "#7CB342", b: "#8BC34A", c: "#6DA832", d: "#9CCC65" },
    tall_grass: { a: "#558B2F", b: "#689F38", c: "#4A7D28", d: "#7CB342" },
    dirt: { a: "#A1887F", b: "#BCAAA4", c: "#8D6E63", d: "#D7CCC8" },
    stone: { a: "#9E9E9E", b: "#BDBDBD", c: "#757575", d: "#E0E0E0" },
    water: { a: "#42A5F5", b: "#64B5F6", c: "#1E88E5", d: "#90CAF9" },
    flowers: { a: "#7CB342", b: "#8BC34A", c: "#F06292", d: "#FFD54F" },
    mud: { a: "#795548", b: "#8D6E63", c: "#6D4C41", d: "#A1887F" },
    fence: { a: "#8D6E63", b: "#A1887F", c: "#6D4C41", d: "#795548" },
    gate: { a: "#A1887F", b: "#BCAAA4", c: "#8D6E63", d: "#D7CCC8" },
    pen_floor: { a: "#D7CCC8", b: "#BCAAA4", c: "#A1887F", d: "#EFEBE9" },
    bush: { a: "#388E3C", b: "#4CAF50", c: "#2E7D32", d: "#66BB6A" },
    tree: { a: "#2E7D32", b: "#388E3C", c: "#1B5E20", d: "#4CAF50" },
    rock: { a: "#616161", b: "#757575", c: "#424242", d: "#9E9E9E" },
    fog: { a: "#CFD8DC", b: "#B0BEC5", c: "#ECEFF1", d: "#90A4AE" },
    ice: { a: "#B3E5FC", b: "#E1F5FE", c: "#81D4FA", d: "#E0F7FA" },
    sand: { a: "#FFE0B2", b: "#FFCC80", c: "#FFB74D", d: "#FFF3E0" },
    clover: { a: "#66BB6A", b: "#81C784", c: "#4CAF50", d: "#A5D6A7" },
    path: { a: "#BCAAA4", b: "#D7CCC8", c: "#A1887F", d: "#EFEBE9" }
  };
  function tileInnerHtml(tile) {
    switch (tile.type) {
      case "tree" /* Tree */:
        return '<div class="tile-deco">🌲</div>';
      case "bush" /* Bush */:
        return '<div class="tile-deco tile-deco-sm">🌿</div>';
      case "rock" /* Rock */:
        return '<div class="tile-deco tile-deco-sm">🪨</div>';
      case "water" /* Water */:
        return '<div class="tile-deco tile-deco-xs water-wave">〰</div>';
      case "flowers" /* Flowers */:
        return tile.variant === "c" ? '<div class="tile-deco tile-deco-xs">🌸</div>' : "";
      case "fence" /* Fence */:
        return '<div class="tile-fence"></div>';
      case "gate" /* Gate */:
        return '<div class="tile-gate">GATE</div>';
      case "fog" /* Fog */:
        return '<div class="tile-fog"></div>';
      case "ice" /* Ice */:
        return '<div class="tile-ice"></div>';
      default:
        return "";
    }
  }
  function collectibleIcon(type) {
    switch (type) {
      case "concept_page":
        return "📜";
      case "sticker":
        return "⭐";
      case "sheep_catalog":
        return "📋";
      case "lore_page":
        return "📖";
      case "farm_upgrade":
        return "🏠";
      default:
        return "🔮";
    }
  }
  var GameView = class {
    constructor(root) {
      this.dogEl = null;
      this.sheepEls = /* @__PURE__ */ new Map();
      this.collectibleEls = /* @__PURE__ */ new Map();
      this.gridRef = null;
      this.lastDialog = void 0;
      this.lastPaused = null;
      this.lastTutorial = void 0;
      this.lastDiscCount = -1;
      this.hud = /* @__PURE__ */ new Map();
      this.root = root;
      this.root.innerHTML = `
    <div class="screen screen-game">
      <div class="hud hud-top">
        <div class="hud-left">
          <button class="btn btn-ghost hud-quit" data-action="nav" data-arg="level_select">✕</button>
          <button class="btn btn-ghost hud-quit" data-action="quilt-open" title="Quilt View — the game as a live spreadsheet">🔮</button>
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
      this.worldEl = this.root.querySelector('[data-ref="world"]');
      this.entitiesEl = this.root.querySelector('[data-ref="entities"]');
      this.particlesEl = this.root.querySelector('[data-ref="particles"]');
      this.weatherEl = this.root.querySelector('[data-ref="weather"]');
      this.overlayEl = this.root.querySelector('[data-ref="overlay"]');
      this.pauseEl = this.root.querySelector('[data-ref="pause"]');
      this.root.querySelectorAll("[data-hud]").forEach((el) => {
        this.hud.set(el.dataset.hud, el);
      });
    }
    rescale() {
      if (!this.gridRef) return;
      const st = useMistStore.getState();
      const scale = Math.min(
        1,
        window.innerWidth / (st.gridWidth * TILE_SIZE + 40),
        window.innerHeight / (st.gridHeight * TILE_SIZE + 120)
      );
      this.worldEl.style.transform = `scale(${scale})`;
    }
    /** Full per-frame update from the latest store state. */
    update() {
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
    buildWorld() {
      const st = useMistStore.getState();
      this.gridRef = st.grid;
      this.worldEl.style.width = `${st.gridWidth * TILE_SIZE}px`;
      this.worldEl.style.height = `${st.gridHeight * TILE_SIZE}px`;
      const tilesEl = this.root.querySelector('[data-ref="tiles"]');
      let html = "";
      for (let y = 0; y < st.grid.length; y++) {
        for (let x = 0; x < st.grid[y].length; x++) {
          const tile = st.grid[y][x];
          const colors = TILE_COLORS[tile.type] ?? TILE_COLORS.grass;
          const color = colors[tile.variant] ?? colors.a;
          html += `<div class="tile" style="left:${x * TILE_SIZE}px;top:${y * TILE_SIZE}px;width:${TILE_SIZE}px;height:${TILE_SIZE}px;background-color:${color};transform:translateY(${-tile.elevation * 2}px);z-index:${tile.elevation}">${tileInnerHtml(tile)}</div>`;
        }
      }
      tilesEl.innerHTML = html;
      this.entitiesEl.innerHTML = "";
      this.sheepEls.clear();
      this.collectibleEls.clear();
      this.dogEl = document.createElement("div");
      this.dogEl.className = "entity dog";
      this.dogEl.innerHTML = `<div class="dog-body"><span class="dog-emoji">🐕</span><div class="bark-ring"></div></div>`;
      this.entitiesEl.appendChild(this.dogEl);
      this.lastDiscCount = -1;
      this.lastTutorial = void 0;
      this.lastDialog = void 0;
      this.rescale();
    }
    setHud(key, html) {
      const el = this.hud.get(key);
      if (el && el.innerHTML !== html) el.innerHTML = html;
    }
    updateHud() {
      const st = useMistStore.getState();
      const level = st.currentLevel;
      const dog = st.dog;
      const timeLimit = level.objective.timeLimit;
      const maxBarks = level.constraints.maxBarks;
      this.setHud("name", esc(level.name));
      this.setHud("sheep", `🐑 ${st.sheepInPen}/${st.totalSheep}`);
      if (timeLimit) {
        const remaining = Math.max(0, timeLimit - st.timer);
        this.setHud("timer", `<span class="${remaining < timeLimit * 0.2 ? "hud-urgent" : ""}">⏱ ${remaining.toFixed(0)}s</span>`);
      } else {
        this.setHud("timer", `⏱ ${st.timer.toFixed(1)}s`);
      }
      this.setHud("barks", maxBarks ? `<span class="${st.barksUsed > maxBarks * 0.8 ? "hud-warn" : ""}">📢 ${st.barksUsed}/${maxBarks}</span>` : dog.barkCooldown > 0 ? '<span class="hud-warn">📢 …</span>' : "📢 ready");
      this.setHud("lost", st.sheepLost > 0 ? `<span class="hud-urgent">💔 ${st.sheepLost}</span>` : "");
      this.setHud("discoveries", st.discoveriesThisLevel.length > 0 ? `<span class="hud-gold">✨ ${st.discoveriesThisLevel.length}/${level.discoveries.length}</span>` : "");
      const staminaEl = this.hud.get("stamina");
      if (staminaEl) staminaEl.style.width = `${dog.stamina / dog.staminaMax * 100}%`;
      this.setHud("ability", dog.activeAbility ? esc(dog.activeAbility.replace(/_/g, " ")) : "");
      const abilityBox = this.root.querySelector('[data-hud-box="ability"]');
      if (abilityBox) abilityBox.style.display = dog.abilities.length ? "" : "none";
      this.setHud("abilityName", esc(dog.activeAbility?.replace(/_/g, " ") ?? "none"));
      const mobileAbility = this.root.querySelector('[data-ref="mobileAbility"]');
      if (mobileAbility) {
        mobileAbility.style.display = dog.abilities.length ? "" : "none";
        mobileAbility.textContent = `Q: ${dog.activeAbility?.replace(/_/g, " ") ?? "Ability"}`;
      }
    }
    updateDog() {
      const dog = useMistStore.getState().dog;
      if (!this.dogEl) return;
      this.dogEl.style.transform = `translate(${dog.pos.x * TILE_SIZE}px, ${dog.pos.y * TILE_SIZE}px)`;
      const emoji = this.dogEl.querySelector(".dog-emoji");
      emoji.style.transform = `scaleX(${dog.facing === "left" ? -1 : 1})`;
      this.dogEl.classList.toggle("barking", dog.isBarking);
      const body = this.dogEl.querySelector(".dog-body");
      const size = dog.barkRadius * TILE_SIZE * 2;
      const ring = this.dogEl.querySelector(".bark-ring");
      ring.style.width = `${size}px`;
      ring.style.height = `${size}px`;
      body.classList.toggle("moving", dog.isMoving);
    }
    updateSheep() {
      const st = useMistStore.getState();
      const seen = /* @__PURE__ */ new Set();
      for (const s of st.sheep) {
        if (s.isInPen || s.isLost) continue;
        seen.add(s.id);
        let el = this.sheepEls.get(s.id);
        if (!el) {
          el = document.createElement("div");
          el.className = "entity sheep";
          el.innerHTML = `<div class="sheep-body" style="background:${esc(s.color)}">
          <span class="sheep-eye">👁</span>
          <span class="sheep-mood sheep-sad">😟</span>
          <span class="sheep-mood sheep-stubborn">😤</span>
        </div>`;
          this.sheepEls.set(s.id, el);
          this.entitiesEl.appendChild(el);
        }
        el.style.transform = `translate(${s.pos.x * TILE_SIZE + 4}px, ${s.pos.y * TILE_SIZE + 4}px)`;
        const eye = el.querySelector(".sheep-eye");
        eye.className = `sheep-eye eye-${s.facing}`;
        el.querySelector(".sheep-sad").style.display = s.happiness < 30 ? "" : "none";
        el.querySelector(".sheep-stubborn").style.display = s.personality === "stubborn" ? "" : "none";
      }
      for (const [id, el] of this.sheepEls) {
        if (!seen.has(id)) {
          el.remove();
          this.sheepEls.delete(id);
        }
      }
    }
    updateCollectibles() {
      const st = useMistStore.getState();
      const seen = /* @__PURE__ */ new Set();
      for (const c of st.collectibles) {
        if (c.discovered) continue;
        seen.add(c.id);
        let el = this.collectibleEls.get(c.id);
        if (!el) {
          el = document.createElement("div");
          el.className = "entity collectible";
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
    updateParticles() {
      const particles = useMistStore.getState().particles;
      let html = "";
      for (const p of particles) {
        html += `<div class="particle" style="left:${p.pos.x * TILE_SIZE}px;top:${p.pos.y * TILE_SIZE}px;width:${p.size}px;height:${p.size}px;background:${p.color};opacity:${(p.life / p.maxLife).toFixed(2)}"></div>`;
      }
      if (this.particlesEl.innerHTML !== html) this.particlesEl.innerHTML = html;
    }
    updateWeather() {
      const w = useMistStore.getState().weather.current;
      const cls = `weather-overlay weather-${w}`;
      if (this.weatherEl.className !== cls) {
        let inner = "";
        if (w === "rainy" /* Rainy */) {
          inner = Array.from({ length: 30 }).map((_, i) => `<div class="rain-drop" style="left:${(i * 7 + 3) % 100}%;animation-delay:${i * 0.1}s"></div>`).join("");
        } else if (w === "snowy" /* Snowy */) {
          inner = Array.from({ length: 20 }).map((_, i) => `<div class="snow-flake" style="left:${(i * 11 + 5) % 100}%;animation-delay:${i * 0.3}s"></div>`).join("");
        }
        this.weatherEl.innerHTML = inner;
        this.weatherEl.className = cls;
      }
    }
    updateOverlay() {
      const st = useMistStore.getState();
      const dialog = st.currentDialog;
      const tutorial = st.activeTutorial;
      const discCount = st.discoveriesThisLevel.length;
      if (dialog !== this.lastDialog || tutorial !== this.lastTutorial || discCount !== this.lastDiscCount) {
        this.lastDialog = dialog;
        this.lastTutorial = tutorial;
        this.lastDiscCount = discCount;
        let html = "";
        if (dialog) {
          html += dialogHtml(dialog);
        } else {
          if (tutorial && useMistStore.getState().saveData.showTutorials) {
            html += `<div class="tutorial-toast"><div class="card tutorial-card">${esc(tutorial.text)}</div></div>`;
          }
          if (discCount > 0) {
            html += `<div class="discovery-toast">✨ ${discCount} discover${discCount > 1 ? "ies" : "y"} found!</div>`;
          }
        }
        this.overlayEl.innerHTML = html;
      }
    }
    updatePause() {
      const paused = useMistStore.getState().isPaused;
      if (paused !== this.lastPaused) {
        this.lastPaused = paused;
        this.pauseEl.hidden = !paused;
      }
    }
  };

  // web-src/sandbox.ts
  var GRID_W = 16;
  var GRID_H = 12;
  var SandboxView = class {
    constructor(root) {
      this.sheep = [];
      this.sheepEls = [];
      this.canvasEl = null;
      this.rafId = 0;
      this.lastT = 0;
      this.running = false;
      this.root = root;
      this.render();
    }
    render() {
      const { sandboxParams } = useMistStore.getState();
      const weatherOptions = Object.values(Weather).map((w) => `<option value="${w}" ${sandboxParams.weather === w ? "selected" : ""}>${w}</option>`).join("");
      this.root.innerHTML = `
    <div class="screen screen-menu screen-sandbox">
      <div class="panel panel-wide">
        <div class="panel-header">
          <button class="btn btn-ghost" data-action="nav" data-arg="title">← Back</button>
          <h2>Sandbox Lab</h2>
        </div>
        <p class="panel-blurb">Experiment with flocking parameters! Adjust the sliders and watch how the sheep behavior changes. This is how AI researchers explore emergent behavior.</p>
        <div class="sandbox-controls">
          ${[
        ["separation", "Separation", 0, 5, 0.1, "How much sheep avoid each other"],
        ["alignment", "Alignment", 0, 5, 0.1, "How much sheep match their neighbors' direction"],
        ["cohesion", "Cohesion", 0, 5, 0.1, "How much sheep move toward the group center"],
        ["sheepCount", "Sheep Count", 2, 30, 1, "More sheep = more complex emergence"]
      ].map(([key, label, min, max, step, hint]) => `
          <div class="card sandbox-slider">
            <label>${label}: <b data-sandbox-label="${key}">${sandboxParams[key]}</b></label>
            <input type="range" min="${min}" max="${max}" step="${step}" value="${sandboxParams[key]}" data-sandbox="${key}">
            <p class="sandbox-hint">${esc(hint)}</p>
          </div>`).join("")}
          <div class="card sandbox-slider">
            <label>Weather</label>
            <select data-sandbox-weather>${weatherOptions}</select>
            <p class="sandbox-hint">Applies on (re)start</p>
          </div>
        </div>
        <button class="btn btn-primary btn-big" data-action="sandbox-start">${this.running ? "Restart Simulation" : "Start Simulation"}</button>
        <div class="sandbox-canvas" data-ref="canvas" ${this.sheep.length ? "" : "hidden"}></div>
      </div>
    </div>`;
      this.canvasEl = this.root.querySelector('[data-ref="canvas"]');
      if (this.sheep.length) this.rebuildSheepEls();
    }
    start() {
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
        objective: { type: "herd_all", description: "" },
        dialogIntro: { id: "s", speaker: "narrator", text: "" },
        dialogOutro: { id: "s", speaker: "narrator", text: "" },
        parentLayerContent: { title: "", conceptName: "", whatHappened: "", aiConnection: "", tryAtHome: "", ageAppropriate: "" }
      }, grid, rng);
      this.running = true;
      const btn = this.root.querySelector('[data-action="sandbox-start"]');
      if (btn) btn.textContent = "Restart Simulation";
      if (this.canvasEl) {
        this.canvasEl.hidden = false;
        this.rebuildSheepEls();
      }
      if (!this.rafId) {
        this.lastT = performance.now();
        const loop2 = (time) => {
          this.rafId = requestAnimationFrame(loop2);
          const dt = Math.min((time - this.lastT) / 1e3, 0.05);
          this.lastT = time;
          this.tick(dt);
        };
        this.rafId = requestAnimationFrame(loop2);
      }
    }
    rebuildSheepEls() {
      if (!this.canvasEl) return;
      this.canvasEl.innerHTML = "";
      this.sheepEls = this.sheep.map((s) => {
        const el = document.createElement("div");
        el.className = "sandbox-sheep";
        el.style.backgroundColor = s.color;
        this.canvasEl.appendChild(el);
        return el;
      });
    }
    tick(dt) {
      if (!this.running || !this.sheep.length) return;
      const { separation, alignment, cohesion } = useMistStore.getState().sandboxParams;
      const flockParams = { ...DEFAULT_FLOCKING, separation, alignment, cohesion };
      const fakeGrid = Array.from({ length: GRID_H }, () => Array.from({ length: GRID_W }, () => ({
        type: "grass" /* Grass */,
        variant: "a" /* A */,
        walkable: true,
        swimable: false,
        elevation: 0
      })));
      updateFlocking(this.sheep, null, fakeGrid, GRID_W, GRID_H, flockParams, dt);
      for (let i = 0; i < this.sheep.length; i++) {
        const s = this.sheep[i];
        s.pos.x = Math.max(0.5, Math.min(GRID_W - 0.5, s.pos.x + s.vel.x * dt));
        s.pos.y = Math.max(0.5, Math.min(GRID_H - 0.5, s.pos.y + s.vel.y * dt));
        const el = this.sheepEls[i];
        if (el) {
          el.style.left = `${s.pos.x / GRID_W * 100}%`;
          el.style.top = `${s.pos.y / GRID_H * 100}%`;
        }
      }
    }
    /** Slider moved: update the store param and its label live. */
    onParamInput(key, value) {
      useMistStore.getState().setSandboxParam(key, key === "sheepCount" ? Math.round(value) : value);
      const label = this.root.querySelector(`[data-sandbox-label="${key}"]`);
      if (label) label.textContent = String(key === "sheepCount" ? Math.round(value) : value);
    }
    onWeatherChange(value) {
      useMistStore.getState().setSandboxParam("weather", value);
    }
    destroy() {
      this.running = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.sheep = [];
      this.sheepEls = [];
    }
  };

  // web-src/main.ts
  var app = document.getElementById("app");
  var uiScreen = "title";
  var returnScreen = "title";
  var gameView = null;
  var sandboxView = null;
  var mobileDir = "none";
  var lastMobileDir = "none";
  function sfxAllowed() {
    return useMistStore.getState().saveData.sfxVolume > 0;
  }
  function sfx(name) {
    if (!sfxAllowed()) return;
    try {
      playSound(name);
    } catch {
    }
  }
  function render() {
    if (uiScreen !== "game" && gameView) gameView = null;
    if (uiScreen !== "sandbox" && sandboxView) {
      sandboxView.destroy();
      sandboxView = null;
    }
    switch (uiScreen) {
      case "title":
        renderTitle(app);
        break;
      case "level_select":
        renderLevelSelect(app);
        break;
      case "game":
        gameView = new GameView(app);
        gameView.update();
        break;
      case "level_complete":
        renderLevelComplete(app);
        break;
      case "skill_tree":
        renderSkillTree(app);
        break;
      case "collection_book":
        renderCollection(app);
        break;
      case "daily_challenge":
        renderDaily(app);
        break;
      case "sandbox":
        sandboxView = new SandboxView(app);
        break;
      case "settings":
        renderSettings(app);
        break;
      case "farm":
        renderFarm(app);
        break;
      case "teachings":
        renderTeachings(app);
        break;
      default:
        renderTitle(app);
    }
  }
  function goTo(screen) {
    uiScreen = screen;
    useMistStore.getState().setScreen(screen);
    render();
  }
  useMistStore.subscribe((state, prev) => {
    if (uiScreen === "teachings") return;
    if (state.screen !== prev.screen) {
      uiScreen = state.screen;
      render();
      if (state.screen === "level_complete") sfx("complete");
      return;
    }
    if (state.screen === "game") return;
    if (suppressScreenRender) {
      suppressScreenRender = false;
      return;
    }
    if (state.saveData !== prev.saveData || state.currentDialog !== prev.currentDialog) {
      render();
    }
  });
  var suppressScreenRender = false;
  app.addEventListener("click", (e) => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const arg = target.dataset.arg ?? "";
    const store = useMistStore.getState();
    switch (action) {
      case "nav":
        goTo(arg);
        break;
      case "new-game":
        if (confirm("Start a new game? Your current progress will be erased.")) {
          store.resetSave();
          uiScreen = "title";
          render();
        }
        break;
      case "start-level":
        sfx("quest");
        store.startLevel(arg);
        break;
      case "daily-start":
        store.startDailyChallenge();
        break;
      case "unlock-skill":
        store.unlockSkillAction(arg);
        sfx("levelup");
        break;
      case "collection-tab":
        setCollectionTab(arg);
        render();
        break;
      case "teachings-open":
        returnScreen = uiScreen === "teachings" ? "title" : uiScreen;
        uiScreen = "teachings";
        render();
        break;
      case "teachings-back":
        goTo(returnScreen);
        break;
      case "reset-save":
        if (confirm("Reset all progress? This cannot be undone!")) {
          store.resetSave();
          uiScreen = "title";
          render();
        }
        break;
      case "dialog-advance":
        store.advanceDialog();
        break;
      case "dialog-choice":
        e.stopPropagation();
        store.advanceDialog(arg);
        break;
      case "pause-resume":
        useMistStore.setState({ isPaused: false });
        break;
      case "bark":
        store.bark();
        break;
      case "ability":
        store.useAbility();
        break;
      case "sandbox-start":
        sandboxView?.start();
        break;
    }
  });
  app.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.setting) {
      const store = useMistStore.getState();
      const key = el.dataset.setting;
      const value = el.type === "checkbox" ? el.checked : parseFloat(el.value);
      const newSave = { ...store.saveData, [key]: value };
      saveSave(newSave);
      suppressScreenRender = true;
      useMistStore.setState({ saveData: newSave });
      if (el.type !== "checkbox") {
        const label = el.closest("label");
        if (label) {
          label.childNodes[0].textContent = label.childNodes[0].textContent.replace(/\d+%/, `${Math.round(value * 100)}%`);
        }
      }
    } else if (el.dataset.sandbox && sandboxView) {
      sandboxView.onParamInput(el.dataset.sandbox, parseFloat(el.value));
    }
  });
  app.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.sandboxWeather !== void 0 && sandboxView) {
      sandboxView.onWeatherChange(el.value);
    }
  });
  var GAME_KEYS = /* @__PURE__ */ new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "w",
    "a",
    "s",
    "d",
    "W",
    "A",
    "S",
    "D",
    " ",
    "Escape",
    "e",
    "E",
    "q",
    "Q"
  ]);
  window.addEventListener("keydown", (e) => {
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    const st = useMistStore.getState();
    if (st.screen === "game" && st.currentDialog && (e.key === " " || e.key === "Enter")) {
      if (!st.currentDialog.choices?.length) st.advanceDialog();
      return;
    }
    st.handleKeyDown(e.key);
  });
  window.addEventListener("keyup", (e) => {
    useMistStore.getState().handleKeyUp(e.key);
  });
  function setMobileDir(dir) {
    mobileDir = dir;
  }
  app.addEventListener("touchstart", (e) => {
    const btn = e.target.closest("[data-dir]");
    if (btn) {
      e.preventDefault();
      setMobileDir(btn.dataset.dir);
    }
  }, { passive: false });
  app.addEventListener("touchend", () => setMobileDir("none"));
  app.addEventListener("touchcancel", () => setMobileDir("none"));
  app.addEventListener("mousedown", (e) => {
    const btn = e.target.closest("[data-dir]");
    if (btn) setMobileDir(btn.dataset.dir);
  });
  window.addEventListener("mouseup", () => setMobileDir("none"));
  window.addEventListener("resize", () => gameView?.rescale());
  var lastTime = 0;
  function loop(time) {
    requestAnimationFrame(loop);
    if (!lastTime) {
      lastTime = time;
      return;
    }
    const dt = Math.min((time - lastTime) / 1e3, 0.05);
    lastTime = time;
    const st = useMistStore.getState();
    if (st.screen !== "game" || !gameView) return;
    if (mobileDir !== "none") {
      if (st.input.direction !== mobileDir) {
        useMistStore.setState({ input: { ...st.input, direction: mobileDir } });
      }
      lastMobileDir = mobileDir;
    } else if (lastMobileDir !== "none") {
      if (st.input.direction === lastMobileDir) {
        useMistStore.setState({ input: { ...st.input, direction: "none" } });
      }
      lastMobileDir = "none";
    }
    const prevBarks = st.barksUsed;
    const prevDisc = st.discoveriesThisLevel.length;
    st.updateGame(dt);
    const after = useMistStore.getState();
    if (after.barksUsed > prevBarks) sfx("bark");
    if (after.discoveriesThisLevel.length > prevDisc) sfx("discover");
    gameView.update();
  }
  useMistStore.getState().init();
  uiScreen = useMistStore.getState().screen;
  render();
  requestAnimationFrame(loop);
})();
