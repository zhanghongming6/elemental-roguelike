import { createFrame, clearFrame, createFx, hex } from "pixelfx";
import { DCSS_ATLAS_MAP, ATLAS_TILE } from "./dcss-atlas-map.js";
import { NB_SPRITE_MAP, NB_TILE } from "./nb-sprites-map.js";
import { AnimationBank } from "./elemental-animation-adapter.js";
import * as crSlime from "pixelfx/fx/critters/slime";
import * as crBat from "pixelfx/fx/critters/bat";
import * as crGhost from "pixelfx/fx/critters/ghost";
import * as crEyeball from "pixelfx/fx/critters/eyeball";
import * as crSkull from "pixelfx/fx/critters/flying-skull";
import * as crSnake from "pixelfx/fx/critters/snake";
import * as crWisp from "pixelfx/fx/critters/wisp";
import * as crFrog from "pixelfx/fx/critters/frog";
import * as crJellyfish from "pixelfx/fx/critters/jellyfish";

// ---- Floor & Palette colors ----
const FLOOR_A = hex("#181424");
const FLOOR_B = hex("#1f1a2e");
const FLOOR_C = hex("#13101d");
const MORTAR = hex("#0f0c17");
const RUNE_GLOW = hex("#382c5c");
const RUNE_BRIGHT = hex("#584591");
const SHADOW_COL = hex("#090710");

const WHITE = hex("#ffffff");
const HURT_RED = hex("#ff5268");
const BURN_TINT = hex("#ff8844");
const FREEZE_TINT = hex("#7ceeff");
const SHOCK_TINT = hex("#ffe866");
const POISON_TINT = hex("#7cff6b");
const WARN_RED = hex("#ff3355");
const WARN_FILL = hex("#5c1024");
const ATK_GLINT = hex("#ff4d6d");

function tileHash(tx, ty) {
  let h = (tx * 374761393 + ty * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// Pre-baked 4 seamless 320x320 elemental biome floor patterns for O(H) memcpy scrolling (~20x faster!)
const TILE_PAT_SIZE = 320;
const BIOME_PALETTES = [
  // 0: Shadow Arcane Sanctuary (Wave 1-2)
  { a: hex("#1a1526"), b: hex("#201a30"), c: hex("#151120"), m: hex("#0f0c17"), g: hex("#3b2d5c"), br: hex("#63489e") },
  // 1: Eternal Frost Sanctum (Wave 3-4)
  { a: hex("#121f2e"), b: hex("#182a3e"), c: hex("#0e1824"), m: hex("#09111c"), g: hex("#265278"), br: hex("#54a8d9") },
  // 2: Scorched Magma Rift (Wave 5-6)
  { a: hex("#241517"), b: hex("#2d1a1c"), c: hex("#1a0f11"), m: hex("#451812"), g: hex("#702618"), br: hex("#d95326") },
  // 3: Void Astral Abyss (Wave 7+)
  { a: hex("#121024"), b: hex("#1a1536"), c: hex("#0c0a1a"), m: hex("#070612"), g: hex("#46247a"), br: hex("#9a5cff") },
];
const FLOOR_BIOMES = [];

function ensureFloorPatterns() {
  if (FLOOR_BIOMES.length > 0) return;
  for (let bi = 0; bi < BIOME_PALETTES.length; bi++) {
    const pal = BIOME_PALETTES[bi];
    const buf = new Uint32Array(TILE_PAT_SIZE * TILE_PAT_SIZE);
    for (let y = 0; y < TILE_PAT_SIZE; y++) {
      const ty = Math.floor(y / 20);
      const ly = y % 20;
      const rowOff = y * TILE_PAT_SIZE;
      for (let x = 0; x < TILE_PAT_SIZE; x++) {
        const tx = Math.floor(x / 20);
        const lx = x % 20;
        let c = pal.a;
        if (lx === 0 || ly === 0) {
          c = pal.m;
        } else {
          const hsh = tileHash(tx + bi * 13, ty + bi * 29);
          const variant = hsh & 7;
          if (variant <= 1) c = pal.b;
          else if (variant === 2) c = pal.c;
          if (ly === 1 && lx > 1 && lx < 19) c = pal.b;
          if ((hsh & 31) === 7 && lx >= 6 && lx <= 14 && ly >= 6 && ly <= 14) {
            const dx = Math.abs(lx - 10);
            const dy = Math.abs(ly - 10);
            if (dx + dy === 4 || (dx === 0 && dy <= 2) || (dy === 0 && dx <= 2)) {
              c = dx + dy === 0 ? pal.br : pal.g;
            }
          }
        }
        buf[rowOff + x] = c;
      }
    }
    FLOOR_BIOMES.push(buf);
  }
}

export function renderFloor(bg, w, h, ox, oy, biomeIndex = 0) {
  if (animationBank?.fillFloor(bg, w, h, ox, oy, biomeIndex)) return;
  ensureFloorPatterns();
  const pat = FLOOR_BIOMES[Math.max(0, Math.min(FLOOR_BIOMES.length - 1, biomeIndex))];
  const sx0 = ((Math.floor(ox) % TILE_PAT_SIZE) + TILE_PAT_SIZE) % TILE_PAT_SIZE;
  const sy0 = ((Math.floor(oy) % TILE_PAT_SIZE) + TILE_PAT_SIZE) % TILE_PAT_SIZE;
  const firstW = Math.min(w, TILE_PAT_SIZE - sx0);
  const remW = w - firstW;

  for (let y = 0; y < h; y++) {
    const py = (sy0 + y) % TILE_PAT_SIZE;
    const srcRow = py * TILE_PAT_SIZE;
    const dstRow = y * w;
    bg.set(pat.subarray(srcRow + sx0, srcRow + sx0 + firstW), dstRow);
    if (remW > 0) {
      let written = firstW;
      while (written < w) {
        const chunk = Math.min(TILE_PAT_SIZE, w - written);
        bg.set(pat.subarray(srcRow, srcRow + chunk), dstRow + written);
        written += chunk;
      }
    }
  }
}

// ---- Pre-baked pixelfx Animated Critter Bank (10 regular + 3 epic Bosses) ----
const CRITTER_SPECS = {
  slime: { mod: crSlime, frames: 14, opts: { hop: 16 } },
  lavaSlime: {
    mod: crSlime,
    frames: 14,
    opts: {
      hop: 18,
      palette: ["#1a0808", "#4a1210", "#8a2216", "#cf3c1b", "#ff7526", "#ffc84a", "#fff7c2"],
    },
  },
  bat: { mod: crBat, frames: 14, opts: {} },
  snake: { mod: crSnake, frames: 14, opts: {} },
  frog: { mod: crFrog, frames: 14, opts: {} },
  ghost: { mod: crGhost, frames: 14, opts: { hover: 10 } },
  jellyfish: { mod: crJellyfish, frames: 14, opts: {} },
  eyeball: { mod: crEyeball, frames: 14, opts: { hover: 18 } },
  skull: { mod: crSkull, frames: 14, opts: { hover: 18, floor: false } },
  wisp: { mod: crWisp, frames: 14, opts: { hover: 16 } },
  bossSkull: {
    mod: crSkull,
    frames: 14,
    opts: {
      hover: 22,
      floor: false,
      palette: ["#2b0820", "#6b1038", "#b81d4e", "#ff3b5c", "#ff8442", "#ffd24a", "#fff29c", "#ffffff"],
      bone: ["#140c18", "#34223b", "#5c4268", "#8f709c", "#c6add4", "#ece0f5", "#ffffff"],
    },
  },
  bossEye: {
    mod: crEyeball,
    frames: 14,
    opts: {
      hover: 22,
      flesh: ["#16081c", "#3a144a", "#67227d", "#9e3ab8", "#d674eb"],
      iris: ["#280814", "#7a1428", "#d92644", "#ff6678", "#ffd4d9"],
    },
  },
  bossWraith: {
    mod: crGhost,
    frames: 14,
    opts: {
      hover: 16,
      palette: ["#0b132b", "#1c2d5a", "#2b589c", "#4296d6", "#7ae5ff", "#d4f9ff", "#ffffff"],
    },
  },
};

const BAKED = {};

function bakeOne(spec) {
  const meta = spec.mod.meta;
  const [fw, fh] = meta.size;
  const [orgX, orgY] = meta.origin;
  const tmp = createFrame(fw, fh, 0, 0);
  const fx = createFx(spec.mod, { x: orgX, y: orgY, seed: 7, ...spec.opts });
  const dur = meta.duration || 2;
  const n = spec.frames || 12;
  const step = dur / n;

  fx.update(dur * 0.5);

  const frames = [];
  for (let i = 0; i < n; i++) {
    clearFrame(tmp);
    fx.draw(tmp, "back");
    fx.draw(tmp, "front");

    let minX = fw, minY = fh, maxX = -1, maxY = -1;
    const C = tmp.color;
    const L = tmp.light;
    for (let y = 0; y < fh; y++) {
      const row = y * fw;
      for (let x = 0; x < fw; x++) {
        const idx = row + x;
        if (C[idx] !== 0 || (L[idx] & 0xffffff) !== 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX) {
      frames.push({ w: 1, h: 1, dx: 0, dy: 0, color: new Uint32Array(1), light: new Uint32Array(1) });
    } else {
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const cc = new Uint32Array(cw * ch);
      const ll = new Uint32Array(cw * ch);
      for (let y = 0; y < ch; y++) {
        const srcRow = (minY + y) * fw + minX;
        const dstRow = y * cw;
        for (let x = 0; x < cw; x++) {
          cc[dstRow + x] = C[srcRow + x];
          ll[dstRow + x] = L[srcRow + x];
        }
      }
      frames.push({ w: cw, h: ch, dx: minX - orgX, dy: minY - orgY, color: cc, light: ll });
    }
    fx.update(step);
  }
  return { frames, duration: dur };
}

export function initCritterBank() {
  if (Object.keys(BAKED).length > 0) return;
  for (const [key, spec] of Object.entries(CRITTER_SPECS)) {
    BAKED[key] = bakeOne(spec);
  }
}

// Load single packed 38KB CC0 DCSS 32x32 hand-drawn sprite atlas into BAKED for 60fps zero-overhead blitting!
let dcssAtlasLoaded = false;
export function loadDcssAtlas(baseUrl = "./") {
  if (dcssAtlasLoaded) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const full = ctx.getImageData(0, 0, img.width, img.height);
    const u32 = new Uint32Array(full.data.buffer);
    const atlasW = img.width;

    for (const [key, [col, row]] of Object.entries(DCSS_ATLAS_MAP)) {
      const sx0 = col * ATLAS_TILE;
      const sy0 = row * ATLAS_TILE;
      let minX = ATLAS_TILE, maxX = -1, minY = ATLAS_TILE, maxY = -1;
      for (let y = 0; y < ATLAS_TILE; y++) {
        for (let x = 0; x < ATLAS_TILE; x++) {
          const px = u32[(sy0 + y) * atlasW + (sx0 + x)];
          if ((px >>> 24) > 32) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX) continue;
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const cc = new Uint32Array(cw * ch);
      const ll = new Uint32Array(cw * ch);
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const px = u32[(sy0 + minY + y) * atlasW + (sx0 + minX + x)];
          if ((px >>> 24) > 32) {
            cc[y * cw + x] = (px | 0xff000000) >>> 0;
          }
        }
      }
      // Anchor sprite feet at (0, 0) horizontally centered
      const dx = -Math.floor(cw / 2);
      const dy = -ch + 2;
      BAKED[key] = { frames: [{ w: cw, h: ch, dx, dy, color: cc, light: ll }], duration: 1, isDcss: true };
    }
    dcssAtlasLoaded = true;
  };
  img.src = `${baseUrl}art/dcss-atlas.png`;
}

function blitBaked(frame, bakedFrame, worldX, worldY, flip, scale, overrideColor = 0) {
  const fw = frame.w;
  const fh = frame.h;
  const ox = frame.ox | 0;
  const oy = frame.oy | 0;
  const dstC = frame.color;
  const dstL = frame.light;

  const sw = bakedFrame.w;
  const sh = bakedFrame.h;
  const srcC = bakedFrame.color;
  const srcL = bakedFrame.light;

  const baseX = Math.floor(worldX) - ox;
  const baseY = Math.floor(worldY) - oy;
  const s = scale | 0;

  // Fast off-screen bounding-box cull
  const maxExt = Math.max(sw, sh) * s + 16;
  if (baseX + maxExt < 0 || baseX - maxExt >= fw || baseY + maxExt < 0 || baseY - maxExt >= fh) return;

  for (let y = 0; y < sh; y++) {
    const rowOff = y * sw;
    const py0 = baseY + (bakedFrame.dy + y) * s;
    if (py0 + s <= 0 || py0 >= fh) continue;

    for (let x = 0; x < sw; x++) {
      const idx = rowOff + x;
      const c = srcC[idx];
      const l = srcL[idx] & 0xffffff;
      if (c === 0 && l === 0) continue;

      const lx = flip ? -(bakedFrame.dx + x + 1) : bakedFrame.dx + x;
      const px0 = baseX + lx * s;
      if (px0 + s <= 0 || px0 >= fw) continue;

      const drawC = c !== 0 ? (overrideColor || c) : 0;

      for (let dy = 0; dy < s; dy++) {
        const py = py0 + dy;
        if (py < 0 || py >= fh) continue;
        const dRow = py * fw;
        for (let dx = 0; dx < s; dx++) {
          const px = px0 + dx;
          if (px < 0 || px >= fw) continue;
          const di = dRow + px;
          if (drawC) dstC[di] = drawC;
          if (l && !overrideColor) {
            const dl = dstL[di];
            const r = Math.min(255, (dl & 255) + (l & 255));
            const g = Math.min(255, ((dl >>> 8) & 255) + ((l >>> 8) & 255));
            const b = Math.min(255, ((dl >>> 16) & 255) + ((l >>> 16) & 255));
            dstL[di] = (255 << 24) | (b << 16) | (g << 8) | r;
          }
        }
      }
    }
  }
}

// ---- High-Detail Multi-Shaded Archmage Hero (24x32 with curved wizard hat, layered cloak, gold trim & 4-state animation) ----
const ARCHMAGE_IDLE = [
  "...........kkkk.........",
  ".........kkPPPpk........",
  "........kPPPPPppk.......",
  ".......kPPpppppdk.......",
  ".......kPppppdddk.......",
  "......kPPppppdddk.......",
  ".....kPPppggggdddk......",
  "....kPPppgGggGgdddk.....",
  "..kkPPPPppppppppdddkk...",
  ".kPPPPppppppppppdddddk..",
  "..kkkkkkhhhhhhhhkkkkk...",
  "......khHssssssHhk......",
  ".....khHsSsssssSshk.....",
  ".....khssewsssEwssk.....",
  ".....khsswWssswWssk.....",
  "......kssSssssSssk......",
  "......kkrrgggggrkk......",
  ".....kRrrkbBBbkrrrk.....",
  "....kRRrrkbBGbkrrddk....",
  "...kRRrrkbbGGbbkrrddk...",
  "...kRrrkkbbBBbbkkrrdk...",
  "..kRRr.kbbbggbbbk.rrdk..",
  "..kRr..kbbBggBbbk..rdk..",
  "..kk...kbbBBBBbbk...kk..",
  ".......kbbbbbbbbk.......",
  ".......kdddggdddk.......",
  ".......kdddkkdddk.......",
  ".......kddk..kddk.......",
  "......kOook..kOook......",
  "......kookk..kkook......",
  "......kkkk....kkkk......",
];

const ARCHMAGE_WALK1 = [
  "..........kkkk..........",
  "........kkPPPpk.........",
  ".......kPPPPPppk........",
  "......kPPpppppdk........",
  "......kPppppdddk........",
  ".....kPPppppdddk........",
  "....kPPppggggdddk.......",
  "...kPPppgGggGgdddk......",
  ".kkPPPPppppppppdddkk....",
  "kPPPPppppppppppdddddk...",
  ".kkkkkkhhhhhhhhkkkkk....",
  ".....khHssssssHhk.......",
  "....khHsSsssssSshk......",
  "....khssewsssEwssk......",
  "....khsswWssswWssk......",
  ".....kssSssssSssk.......",
  ".....kkrrgggggrkk.......",
  "...kRRrrkbBBbkrrrk......",
  "..kRRRrrkbBGbkrrddk.....",
  ".kRRRrrkbbGGbbkrrddk....",
  ".kRRrrkkbbBBbbkkrrdk....",
  "kRRrr..kbbbggbbbk.rdk...",
  ".kRr...kbbBggBbbk..kk...",
  "..kk...kbbBBBBbbk.......",
  ".......kbbbbbbbbk.......",
  "......kddddggddddk......",
  ".....kddddk..kddddk.....",
  "....kOook......kOook....",
  "....kook........kook....",
  "....kkkk........kkkk....",
];

const ARCHMAGE_WALK2 = [
  "............kkkk........",
  "..........kkPPPpk.......",
  ".........kPPPPPppk......",
  "........kPPpppppdk......",
  "........kPppppdddk......",
  ".......kPPppppdddk......",
  "......kPPppggggdddk.....",
  ".....kPPppgGggGgdddk....",
  "...kkPPPPppppppppdddkk..",
  "..kPPPPppppppppppdddddk.",
  "...kkkkkkhhhhhhhhkkkkk..",
  ".......khHssssssHhk.....",
  "......khHsSsssssSshk....",
  "......khssewsssEwssk....",
  "......khsswWssswWssk....",
  ".......kssSssssSssk.....",
  ".......kkrrgggggrkk.....",
  "......kRrrkbBBbkrrRRk...",
  ".....kRRrrkbBGbkrrRRRk..",
  "....kRRrrkbbGGbbkrrRRRk.",
  "....kRrrkkbbBBbbkkrrRRk.",
  "...kRr.kbbbggbbbk..rrRRk",
  "...kk..kbbBggBbbk...rRk.",
  ".......kbbBBBBbbk...kk..",
  ".......kbbbbbbbbk.......",
  ".......kdddggdddk.......",
  "......kdddk..kdddk......",
  "......kOook..kOook......",
  "......kook....kook......",
  "......kkkk....kkkk......",
];

const ARCHMAGE_CAST = [
  "...........kkkk.........",
  ".........kkPPPpk........",
  "........kPPPPPppk.......",
  ".......kPPpppppdk.......",
  ".......kPppppdddk.......",
  "......kPPppppdddk.......",
  ".....kPPppggggdddk......",
  "....kPPppgGggGgdddk.....",
  "..kkPPPPppppppppdddkk...",
  ".kPPPPppppppppppdddddk..",
  "..kkkkkkhhhhhhhhkkkkk...",
  "......khHssssssHhk......",
  ".....khHsSsssssSshk.....",
  ".....khsswWssswWssk.....",
  ".....khssWWsssWWssk.....",
  "......kssSssssSssk......",
  ".....kkrrrgggggrrkk.....",
  "...kRRRrrkbBBbkrrRRk....",
  "..kRRRRrrkbBGbkrrRRRk...",
  ".kRRRRrrkbbGGbbkrrRRRk..",
  ".kRRRrrkkbbBBbbkkrrRRk..",
  "..kRRr.kbbbggbbbk.rrRk..",
  "...kk..kbbBggBbbk..kk...",
  ".......kbbBBBBbbk.......",
  ".......kbbbbbbbbk.......",
  "......kddddggddddk......",
  "......kdddk..kdddk......",
  ".....kOook....kOook.....",
  ".....kook......kook.....",
  ".....kkkk......kkkk.....",
];

const ARCHMAGE_DEAD = [
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "........................",
  "......kkkkk.............",
  "...kkkPPPPpkk...kkkkk...",
  "..kPPPpggggppkkkbbbbbkk.",
  ".kPPppppppppdkkbbBggBbbk",
  "..kkhhssssshhkkbbbbbbbbk",
  "....kkrrrrrkkkkddddddddk",
  "......kkkkkkkkkkkkkkkkkk",
];

const ARCHMAGE_PAL = {
  k: hex("#0e0918"), // deep ink outline
  p: hex("#4d32b8"), // royal indigo hat
  P: hex("#8566ff"), // bright violet highlight
  d: hex("#2c1d6b"), // deep shadow purple
  g: hex("#f2b63d"), // antique gold trim
  G: hex("#fff099"), // shining gold highlight
  h: hex("#6e4438"), // hair shadow
  H: hex("#a87058"), // hair highlight
  s: hex("#f7cfa8"), // skin
  S: hex("#d99f79"), // skin shade
  e: hex("#1a1230"), // eye dark
  E: hex("#1a1230"),
  w: hex("#5ef2ff"), // arcane cyan eye glow
  W: hex("#e0ffff"), // white-cyan sparkle
  r: hex("#c92e64"), // crimson cloak
  R: hex("#ff5989"), // crimson cloak highlight
  b: hex("#26204d"), // robe dark
  B: hex("#443c82"), // robe mid highlight
  o: hex("#543324"), // boot dark
  O: hex("#85553c"), // boot highlight
};

function drawGrid(p, grid, pal, cx, cy, flip = false, overrideColor = 0) {
  const rows = grid.length;
  const cols = grid[0].length;
  const halfW = Math.floor(cols / 2);
  const footY = Math.floor(cy);

  for (let r = 0; r < rows; r++) {
    const row = grid[r];
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (ch === ".") continue;
      const col = overrideColor || pal[ch];
      if (!col) continue;
      const lx = flip ? cols - 1 - c : c;
      p.put(Math.floor(cx) - halfW + lx, footY - (rows - r), col, 1);
    }
  }
}

function drawShadow(p, cx, cy, rx, ry) {
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
        p.put(x0 + dx, y0 + dy, SHADOW_COL, 0.55);
      }
    }
  }
}

const HERO_PAL_CACHE = new Map();

function getHeroPal(heroPalette) {
  if (!heroPalette) return ARCHMAGE_PAL;
  if (HERO_PAL_CACHE.has(heroPalette)) return HERO_PAL_CACHE.get(heroPalette);
  const pal = { ...ARCHMAGE_PAL };
  for (const k of ["p", "P", "d", "r", "R", "b", "B", "w", "W"]) {
    if (heroPalette[k]) pal[k] = hex(heroPalette[k]);
  }
  HERO_PAL_CACHE.set(heroPalette, pal);
  return pal;
}

export function drawHero(frame, p, player, time) {
  const pal = getHeroPal(player.heroPalette);
  if (player.hp <= 0) {
    drawShadow(p, player.x, player.y + 1, 9, 3);
    drawGrid(p, ARCHMAGE_DEAD, pal, player.x, player.y, player.flip, 0);
    return;
  }

  let grid = ARCHMAGE_IDLE;
  if (player.castAnim > 0) {
    grid = ARCHMAGE_CAST;
  } else if (player.moving) {
    const step = Math.floor(time * 11) % 4;
    grid = step === 1 ? ARCHMAGE_WALK1 : step === 3 ? ARCHMAGE_WALK2 : ARCHMAGE_IDLE;
  }

  const bob = player.moving ? Math.round(-Math.abs(Math.sin(time * 12)) * 2.5) : Math.round(Math.sin(time * 3.5) * 0.5);
  const hurtJitter = player.hurtAnim > 0 ? Math.round(Math.sin(time * 60) * 2) : 0;

  drawShadow(p, player.x, player.y + 1, 8, 3);

  let override = 0;
  if (player.hurtAnim > 0 && Math.floor(time * 30) % 2 === 0) override = HURT_RED;
  else if (player.invuln > 0 && Math.floor(time * 24) % 2 === 0) override = WHITE;

  const dcssHero = BAKED[`hero_${player.classId}`];
  if (dcssHero && frame) {
    blitBaked(frame, dcssHero.frames[0], player.x + hurtJitter, player.y + bob, player.flip, 1, override);
  } else {
    drawGrid(p, grid, pal, player.x + hurtJitter, player.y + bob, player.flip, override);
  }

  // Holy Shield pixel aura ring when player has shield > 0
  if (player.shield > 0) {
    const shieldCol = hex("#ffe885");
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2 + time * 2.2;
      const sx = Math.round(player.x + Math.cos(ang) * 13);
      const sy = Math.round(player.y - 13 + Math.sin(ang) * 15);
      p.put(sx, sy, shieldCol, 0.55);
      if (i % 4 === 0) p.add(sx, sy, shieldCol, 0.7);
    }
  }

  // Subtle footstep dust when running
  if (player.moving && Math.floor(time * 14) % 3 === 0) {
    const dx = Math.floor(player.x + (player.flip ? 4 : -4));
    const dy = Math.floor(player.y);
    p.put(dx, dy, hex("#594f78"), 0.7);
    p.put(dx + 1, dy - 1, hex("#7d72a1"), 0.5);
  }

  // Aim-tracking ornate crystal staff (thrusts forward on castAnim + orbiting arcane sparkles!)
  const thrust = player.castAnim > 0 ? 6 : 0;
  const cos = Math.cos(player.aimAngle);
  const sin = Math.sin(player.aimAngle);
  const handX = player.x + hurtJitter + cos * (7 + thrust);
  const handY = player.y - 12 + sin * (5 + thrust) + bob;
  const tipX = Math.floor(handX + cos * 12);
  const tipY = Math.floor(handY + sin * 12);

  const woodDark = hex("#5c3620");
  const woodLight = hex("#9c6540");
  const goldCol = hex("#ffd666");
  for (let i = 0; i <= 10; i++) {
    const sx = Math.floor(handX + cos * i);
    const sy = Math.floor(handY + sin * i);
    p.put(sx, sy, i === 9 || i === 10 ? goldCol : i % 2 === 0 ? woodLight : woodDark, 1);
  }

  // Ornate glowing crystal head tinted by hero class
  const baseOrb = player.heroPalette?.orb ? hex(player.heroPalette.orb) : hex("#5ef2ff");
  const baseOrbMid = player.heroPalette?.orbMid ? hex(player.heroPalette.orbMid) : hex("#3ca8ff");
  const orbCol = player.castAnim > 0 ? hex("#ffe066") : baseOrb;
  const orbMid = player.castAnim > 0 ? hex("#ff9b42") : baseOrbMid;
  p.put(tipX, tipY, WHITE, 1);
  p.put(tipX + 1, tipY, orbCol, 1);
  p.put(tipX - 1, tipY, orbCol, 1);
  p.put(tipX, tipY + 1, orbCol, 1);
  p.put(tipX, tipY - 1, orbCol, 1);
  p.put(tipX + 1, tipY + 1, orbMid, 0.85);
  p.put(tipX - 1, tipY - 1, orbMid, 0.85);

  // Orbiting pixel rune mote around crystal tip
  const moteX = Math.round(tipX + Math.cos(time * 6) * 4);
  const moteY = Math.round(tipY + Math.sin(time * 6) * 4);
  p.put(moteX, moteY, WHITE, 0.9);
  p.add(moteX, moteY, orbCol, 0.8);

  const glow = player.castAnim > 0 ? 1.5 : 1.05;
  p.add(tipX, tipY, orbCol, glow);
  p.add(tipX - 2, tipY, orbCol, glow * 0.45);
  p.add(tipX + 2, tipY, orbCol, glow * 0.45);
  p.add(tipX, tipY - 2, orbCol, glow * 0.45);
  p.add(tipX, tipY + 2, orbCol, glow * 0.45);
}

export function drawEnemy(frame, p, e, time) {
  const bankKey = e.spriteKey || e.type;
  const bank = BAKED[bankKey] || BAKED.slime;
  const scale = e.boss ? 2 : 1;

  // Speed up animation during attack lunge, slow down when frozen
  const animRate = e.freeze > 0 ? 0.3 : e.attackAnim > 0 ? 1.8 : 1;
  const idx = Math.floor((((time * animRate + e.phase) % bank.duration) / bank.duration) * bank.frames.length);
  const bf = bank.frames[Math.max(0, Math.min(bank.frames.length - 1, idx))];

  // Visible hurt knockback shake, bouncy walk bob for DCSS sprites & attack lunge offset
  const walkBob = bank.isDcss && e.freeze <= 0 ? Math.round(-Math.abs(Math.sin(time * 8.5 + e.phase)) * (e.boss ? 3.5 : 2.2)) : 0;
  const shakeX = e.flash > 0 ? Math.round(Math.sin(time * 75) * 2) : 0;
  const lungeX = e.attackAnim > 0 ? Math.round(Math.cos(e.lungeAngle || 0) * Math.sin(e.attackAnim * Math.PI * 3) * 5) : 0;
  const lungeY = e.attackAnim > 0 ? Math.round(Math.sin(e.lungeAngle || 0) * Math.sin(e.attackAnim * Math.PI * 3) * 5) : 0;

  if (bank.isDcss) drawShadow(p, e.x, e.y + 1, e.boss ? 16 : 9, e.boss ? 6 : 3);

  let override = 0;
  if (e.flash > 0.06) override = WHITE;
  else if (e.flash > 0) override = HURT_RED;
  else if (e.freeze > 0 && Math.floor(time * 8) % 2 === 0) override = FREEZE_TINT;

  blitBaked(frame, bf, e.x + shakeX + lungeX, e.y + lungeY + walkBob, e.flip, scale, override);

  // Attack windup/strike red glint above monster
  if (e.attackAnim > 0) {
    const ax = Math.floor(e.x + lungeX);
    const ay = Math.floor(e.y - e.radius - 6);
    p.put(ax, ay, WHITE, 1);
    p.put(ax - 2, ay, ATK_GLINT, 1);
    p.put(ax + 2, ay, ATK_GLINT, 1);
    p.put(ax, ay - 2, ATK_GLINT, 1);
    p.put(ax, ay + 2, ATK_GLINT, 1);
    p.add(ax, ay, ATK_GLINT, 1.1);
  }

  // Status auras
  const gx = Math.floor(e.x);
  const gy = Math.floor(e.y - e.radius);
  if (e.burn > 0) p.add(gx, gy, BURN_TINT, 0.85);
  if (e.freeze > 0) p.add(gx, gy, FREEZE_TINT, 0.9);
  if (e.shock > 0) p.add(gx + ((Math.floor(time * 30) % 3) - 1) * 2, gy - 3, SHOCK_TINT, 0.9);
  if (e.poison > 0) p.add(gx, gy + 2, POISON_TINT, 0.85);

  // Crisp HP bar with border (always shown when damaged so HP drop is crystal clear!)
  if (!e.boss && (e.hp < e.maxHp || e.elite)) {
    const bw = e.elite ? 24 : 16;
    const bx = Math.floor(e.x - bw / 2);
    const by = Math.floor(e.y - e.radius * 2 - 11);
    const fill = Math.max(0, Math.round((e.hp / e.maxHp) * bw));
    const fillCol = e.flash > 0 ? WHITE : e.elite ? hex("#ff9f43") : hex("#ff4769");
    for (let i = -1; i <= bw; i++) {
      p.put(bx + i, by - 1, hex("#0d0814"), 1);
      p.put(bx + i, by + 2, hex("#0d0814"), 1);
    }
    p.put(bx - 1, by, hex("#0d0814"), 1);
    p.put(bx - 1, by + 1, hex("#0d0814"), 1);
    p.put(bx + bw, by, hex("#0d0814"), 1);
    p.put(bx + bw, by + 1, hex("#0d0814"), 1);
    for (let i = 0; i < bw; i++) {
      const col = i < fill ? fillCol : hex("#261a36");
      p.put(bx + i, by, col, 1);
      p.put(bx + i, by + 1, col, 1);
    }
  }
}

export function drawEnemyBullet(p, b) {
  const x = Math.floor(b.x);
  const y = Math.floor(b.y);
  const col = b.color || hex("#ff4d6d");
  p.put(x, y, WHITE, 1);
  p.put(x - 1, y, col, 1);
  p.put(x + 1, y, col, 1);
  p.put(x, y - 1, col, 1);
  p.put(x, y + 1, col, 1);
  p.add(x, y, col, 1.0);
}

export function drawTelegraph(p, zone, time) {
  const cx = Math.floor(zone.x);
  const cy = Math.floor(zone.y);
  const r = Math.floor(zone.radius);
  const progress = 1 - zone.timer / zone.duration;
  const innerR = Math.max(2, Math.floor(r * progress));

  const steps = Math.max(24, r * 2);
  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI * 2 + time * 1.5;
    const ox = Math.round(cx + Math.cos(ang) * r);
    const oy = Math.round(cy + Math.sin(ang) * r * 0.72);
    p.put(ox, oy, WARN_RED, 0.9);
    p.add(ox, oy, WARN_RED, 0.5);

    const ix = Math.round(cx + Math.cos(ang) * innerR);
    const iy = Math.round(cy + Math.sin(ang) * innerR * 0.72);
    p.put(ix, iy, WARN_FILL, 0.65);
  }
}

export function drawPickup(p, item, time) {
  const bob = Math.round(Math.sin(time * 6 + item.phase) * 1.5);
  const x = Math.floor(item.x);
  const y = Math.floor(item.y + bob);

  if (item.kind === "chest") {
    const gold = hex("#ffd166");
    const wood = hex("#7a4424");
    const dark = hex("#1a0e0a");
    for (let dy = -4; dy <= 3; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const edge = Math.abs(dx) === 5 || dy === -4 || dy === 3;
        const band = dy === -1 || dx === 0;
        p.put(x + dx, y + dy, edge ? dark : band ? gold : wood, 1);
      }
    }
    p.add(x, y - 2, gold, 1.1);
    return;
  }

  if (item.kind === "magnet") {
    const red = hex("#ff4d6d");
    const blue = hex("#4cc9f0");
    const silver = hex("#e6eef8");
    for (let dy = -3; dy <= 2; dy++) {
      p.put(x - 3, y + dy, red, 1);
      p.put(x - 2, y + dy, red, 1);
      p.put(x + 2, y + dy, blue, 1);
      p.put(x + 3, y + dy, blue, 1);
    }
    for (let dx = -3; dx <= 3; dx++) {
      p.put(x + dx, y + 2, silver, 1);
      p.put(x + dx, y + 3, silver, 1);
    }
    p.add(x, y, blue, 1.0);
    return;
  }

  if (item.kind === "bomb") {
    const dark = hex("#261c36");
    const fire = hex("#ff8c42");
    const spark = hex("#fff07c");
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy <= 10) p.put(x + dx, y + dy, dark, 1);
      }
    }
    p.put(x - 1, y - 1, hex("#6a588a"), 1);
    p.put(x + 1, y - 4, fire, 1);
    p.put(x + 2, y - 5, spark, 1);
    p.add(x + 2, y - 5, fire, 1.3);
    return;
  }

  if (item.kind === "heart") {
    const red = hex("#ff4d6d");
    const hi = hex("#ffb3c1");
    p.put(x - 1, y - 1, red, 1);
    p.put(x + 1, y - 1, red, 1);
    p.put(x - 2, y, red, 1);
    p.put(x - 1, y, hi, 1);
    p.put(x, y, red, 1);
    p.put(x + 1, y, red, 1);
    p.put(x + 2, y, red, 1);
    p.put(x - 1, y + 1, red, 1);
    p.put(x, y + 1, red, 1);
    p.put(x + 1, y + 1, red, 1);
    p.put(x, y + 2, red, 1);
    p.add(x, y, red, 0.75);
    return;
  }

  const main = item.value >= 10 ? hex("#c77dff") : item.value >= 5 ? hex("#ffd166") : hex("#56ccf2");
  p.put(x, y - 2, main, 1);
  p.put(x - 1, y - 1, main, 1);
  p.put(x, y - 1, WHITE, 1);
  p.put(x + 1, y - 1, main, 1);
  p.put(x, y, main, 1);
  p.add(x, y - 1, main, 0.75);
}

export function drawCrosshair(p, wx, wy, manualMode) {
  if (!manualMode) return;
  const x = Math.floor(wx);
  const y = Math.floor(wy);
  const col = hex("#7ce6ff");
  for (let i = 3; i < 6; i++) {
    p.put(x + i, y, col, 1);
    p.put(x - i, y, col, 1);
    p.put(x, y + i, col, 1);
    p.put(x, y - i, col, 1);
  }
  p.put(x, y, WHITE, 1);
  p.add(x, y, col, 0.8);
}

// Breakable Mana Crystal on battlefield (drops magnet / bomb / heal / stardust!)
export function drawBreakableCrystal(p, obj, time) {
  const cx = Math.floor(obj.x);
  const cy = Math.floor(obj.y);
  const pulse = 0.85 + Math.sin(time * 5 + obj.phase) * 0.25;
  const main = obj.flash > 0 ? WHITE : hex("#5ef2ff");
  const mid = obj.flash > 0 ? WHITE : hex("#9d66ff");
  const dark = hex("#180d2e");

  drawShadow(p, cx, cy + 2, 8, 3);
  const pts = [
    [0, -13], [-1, -12], [0, -12], [1, -12],
    [-2, -11], [-1, -11], [0, -11], [1, -11], [2, -11],
    [-3, -10], [-2, -10], [-1, -10], [0, -10], [1, -10], [2, -10], [3, -10],
    [-4, -9], [-3, -9], [-2, -9], [-1, -9], [0, -9], [1, -9], [2, -9], [3, -9], [4, -9],
    [-4, -8], [-3, -8], [-2, -8], [-1, -8], [0, -8], [1, -8], [2, -8], [3, -8], [4, -8],
    [-3, -7], [-2, -7], [-1, -7], [0, -7], [1, -7], [2, -7], [3, -7],
    [-3, -6], [-2, -6], [-1, -6], [0, -6], [1, -6], [2, -6], [3, -6],
    [-2, -5], [-1, -5], [0, -5], [1, -5], [2, -5],
    [-2, -4], [-1, -4], [0, -4], [1, -4], [2, -4],
    [-1, -3], [0, -3], [1, -3],
    [-1, -2], [0, -2], [1, -2],
  ];
  for (const [dx, dy] of pts) {
    const col = dx <= -1 && dy < -7 ? WHITE : dx > 1 ? mid : main;
    p.put(cx + dx, cy + dy, col, 1);
  }
  p.put(cx - 5, cy - 8, dark, 0.8);
  p.put(cx + 5, cy - 8, dark, 0.8);
  p.add(cx, cy - 8, main, pulse);
}

// Draw Void Portal (timed elite event objective) with 3-frame hand-drawn DCSS Abyss gateway + HP bar
export function drawVoidPortal(frame, p, portal, time) {
  const cx = Math.floor(portal.x);
  const cy = Math.floor(portal.y);
  const outerCol = portal.flash > 0 ? WHITE : hex("#c466ff");

  drawShadow(p, cx, cy + 4, 16, 5);

  const fIdx = Math.floor(time * 5) % 3;
  const dcssPortal = BAKED[`portal_${fIdx}`];
  if (dcssPortal && frame) {
    const bob = Math.round(Math.sin(time * 4) * 2);
    blitBaked(frame, dcssPortal.frames[0], cx, cy + bob, false, 1, portal.flash > 0 ? WHITE : 0);
    p.add(cx, cy - 15, outerCol, 1.45);
  } else {
    const rx = 14;
    const ry = 20;
    const innerCol = hex("#45107a");
    const coreCol = hex("#ffe0ff");
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const nd = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (nd > 1) continue;
        if (nd > 0.72) {
          const ang = Math.atan2(dy, dx) + time * 5;
          if (Math.sin(ang * 4) > -0.2) p.put(cx + dx, cy - 16 + dy, outerCol, 0.95);
        } else if (nd > 0.25) {
          p.put(cx + dx, cy - 16 + dy, innerCol, 0.85);
        } else {
          p.put(cx + dx, cy - 16 + dy, coreCol, 0.9);
        }
      }
    }
    p.add(cx, cy - 16, outerCol, 1.4);
  }

  // HP bar above portal
  const barW = 30;
  const bx = cx - Math.floor(barW / 2);
  const by = cy - 41;
  const ratio = Math.max(0, Math.min(1, portal.hp / portal.maxHp));
  const fillW = Math.ceil(barW * ratio);
  for (let i = -1; i <= barW; i++) {
    p.put(bx + i, by - 1, hex("#0a0612"), 0.95);
    p.put(bx + i, by + 2, hex("#0a0612"), 0.95);
  }
  for (let i = 0; i < barW; i++) {
    const c = i < fillW ? hex("#d67aff") : hex("#26123b");
    p.put(bx + i, by, c, 1);
    p.put(bx + i, by + 1, c, 1);
  }
}

// Procedural 96x96 pixel-art portrait fallback for hero classes without generated .jpg yet
export function renderHeroPortraitDataUrl(heroClass) {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const pal = heroClass.palette || {};
  const accent = heroClass.color || "#8566ff";

  // Deep arcane radial background
  const grad = ctx.createRadialGradient(48, 44, 6, 48, 48, 54);
  grad.addColorStop(0, accent + "66");
  grad.addColorStop(0.55, (pal.d || "#1a1230") + "ee");
  grad.addColorStop(1, "#0b0716");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);

  // Pixel star sparkles
  ctx.fillStyle = "#ffffff";
  const stars = [
    [14, 16, 2],
    [80, 18, 2],
    [20, 74, 2],
    [78, 68, 2],
    [66, 28, 3],
    [28, 30, 2],
  ];
  for (const [sx, sy, sz] of stars) {
    ctx.globalAlpha = 0.7;
    ctx.fillRect(sx, sy, sz, sz);
  }
  ctx.globalAlpha = 1;

  // Draw crisp 3x upscaled bust of the class-colored Archmage
  const mergedPal = {
    k: "#0e0918",
    p: pal.p || "#4d32b8",
    P: pal.P || "#8566ff",
    d: pal.d || "#2c1d6b",
    g: "#f2b63d",
    G: "#fff099",
    h: "#6e4438",
    H: "#a87058",
    s: "#f7cfa8",
    S: "#d99f79",
    e: "#1a1230",
    E: "#1a1230",
    w: pal.w || "#5ef2ff",
    W: pal.W || "#ffffff",
    r: pal.r || "#c92e64",
    R: pal.R || "#ff5989",
    b: pal.b || "#26204d",
    B: pal.B || "#443c82",
    o: "#543324",
    O: "#85553c",
  };

  const scale = 3;
  const ox = 12;
  const oy = 10;
  for (let r = 0; r < 27; r++) {
    const row = ARCHMAGE_IDLE[r];
    if (!row) continue;
    for (let col = 0; col < row.length; col++) {
      const ch = row[col];
      if (ch === ".") continue;
      const fill = mergedPal[ch];
      if (!fill) continue;
      ctx.fillStyle = fill;
      ctx.fillRect(ox + col * scale, oy + r * scale, scale, scale);
    }
  }

  // Glowing elemental orb near staff side
  const orbGrad = ctx.createRadialGradient(74, 42, 2, 74, 42, 16);
  orbGrad.addColorStop(0, "#ffffff");
  orbGrad.addColorStop(0.35, pal.orb || accent);
  orbGrad.addColorStop(1, "transparent");
  ctx.fillStyle = orbGrad;
  ctx.fillRect(58, 26, 32, 32);

  return c.toDataURL("image/png");
}

// ---- Nano Banana 3 HD Transparent Sprite Renderer (rendered crisp on displayCanvas!) ----
let nbAtlasImg = null;
let nbAtlasWhite = null;

export function loadNbAtlas(baseUrl = "./") {
  if (nbAtlasImg) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    nbAtlasImg = img;
    // Pre-bake pure white silhouette sheet for zero-cost hit-flash!
    const wc = document.createElement("canvas");
    wc.width = img.width;
    wc.height = img.height;
    const wctx = wc.getContext("2d");
    wctx.drawImage(img, 0, 0);
    wctx.globalCompositeOperation = "source-in";
    wctx.fillStyle = "#ffffff";
    wctx.fillRect(0, 0, wc.width, wc.height);
    nbAtlasWhite = wc;
  };
  img.src = `${baseUrl}art/nb-sprites.png`;
}

export function hasNbSprite(key) {
  return !!(nbAtlasImg && NB_SPRITE_MAP[key]);
}

export function drawNbHero(dctx, player, frameOx, frameOy, scale, time) {
  const key = `hero_${player.classId}`;
  const coords = NB_SPRITE_MAP[key];
  if (!nbAtlasImg || !coords || player.hp <= 0) return false;

  const sx = (player.x - frameOx) * scale;
  const sy = (player.y - frameOy) * scale;
  const size = 56;
  const ultLift = player.ultAnim > 0 ? -12 * Math.sin(Math.min(1, player.ultAnim / 0.8) * Math.PI) : 0;
  const bob = player.moving ? -Math.abs(Math.sin(time * 13.5)) * 6 : Math.sin(time * 4.2) * 1.8;
  const tilt = player.dashAnim > 0 ? (player.flip ? -0.26 : 0.26) : player.moving ? Math.sin(time * 13.5) * 0.1 : 0;
  const castPulse = player.castAnim > 0 ? Math.sin((player.castAnim / 0.26) * Math.PI) : 0;
  const stretchX = player.dashAnim > 0 ? 1.24 : 1 + castPulse * 0.16 + (player.moving ? Math.sin(time * 27) * 0.06 : 0);
  const stretchY = player.dashAnim > 0 ? 0.84 : 1 - castPulse * 0.1 + (player.moving ? -Math.sin(time * 27) * 0.06 : 0);
  const hurtJitter = player.hurtAnim > 0 ? Math.sin(time * 65) * 4.5 : 0;

  dctx.save();
  // Ground shadow
  dctx.fillStyle = "rgba(8, 4, 18, 0.55)";
  dctx.beginPath();
  dctx.ellipse(sx, sy + 2, 16, 6, 0, 0, Math.PI * 2);
  dctx.fill();

  // Ultimate golden magic ascension circle
  if (player.ultAnim > 0) {
    dctx.save();
    dctx.strokeStyle = "rgba(255, 224, 102, 0.9)";
    dctx.lineWidth = 3;
    dctx.beginPath();
    dctx.ellipse(sx, sy, 32 + Math.sin(time * 22) * 6, 13, 0, 0, Math.PI * 2);
    dctx.stroke();
    dctx.restore();
  }

  // Orbiting elemental motes (live layered animation even when idle)
  const moteCol = getHeroPal(player.classId).orb || "#a78bfa";
  for (let m = 0; m < 2; m++) {
    const a = time * 3.4 + m * Math.PI;
    const mx = sx + Math.cos(a) * 20;
    const my = sy - 24 + Math.sin(a) * 7;
    dctx.fillStyle = moteCol;
    dctx.globalAlpha = 0.72;
    dctx.fillRect(mx - 2, my - 2, 4, 4);
  }
  dctx.globalAlpha = 1;

  // Holy Shield golden halo ring
  if (player.shield > 0) {
    dctx.strokeStyle = "rgba(255, 232, 133, 0.85)";
    dctx.lineWidth = 2.5;
    dctx.beginPath();
    dctx.ellipse(sx, sy - size * 0.45, 26, 30, 0, 0, Math.PI * 2);
    dctx.stroke();
  }

  // 3-frame translucent Dash afterimage ghosts
  if (player.dashAnim > 0) {
    const dir = player.flip ? 1 : -1;
    for (let g = 1; g <= 2; g++) {
      dctx.save();
      dctx.globalAlpha = 0.36 - g * 0.11;
      dctx.translate(sx + dir * g * 12, sy);
      dctx.scale(player.flip ? -1 : 1, 1);
      dctx.drawImage(nbAtlasImg, coords[0] * NB_TILE, coords[1] * NB_TILE, NB_TILE, NB_TILE, -size / 2, -size + 4, size, size);
      dctx.restore();
    }
  }

  dctx.translate(sx + hurtJitter, sy + bob + ultLift);
  dctx.rotate(tilt);
  dctx.scale((player.flip ? -1 : 1) * stretchX, stretchY);

  const flashWhite =
    (player.hurtAnim > 0 && Math.floor(time * 28) % 2 === 0) ||
    (player.invuln > 0 && Math.floor(time * 22) % 2 === 0);
  const sheet = flashWhite && nbAtlasWhite ? nbAtlasWhite : nbAtlasImg;
  dctx.imageSmoothingEnabled = true;
  dctx.drawImage(sheet, coords[0] * NB_TILE, coords[1] * NB_TILE, NB_TILE, NB_TILE, -size / 2, -size + 4, size, size);

  // Cast slash / elemental burst crescent at staff tip
  if (castPulse > 0.2) {
    dctx.strokeStyle = moteCol;
    dctx.globalAlpha = castPulse * 0.85;
    dctx.lineWidth = 3;
    dctx.beginPath();
    dctx.arc(18, -26, 12 + castPulse * 6, -0.9, 0.9);
    dctx.stroke();
  }
  dctx.restore();
  return true;
}

export function drawNbEnemy(dctx, e, frameOx, frameOy, scale, time) {
  const key = e.spriteKey || e.type;
  const coords = NB_SPRITE_MAP[key];
  const animated = animationBank?.frame(e, time);
  if (!animated && (!nbAtlasImg || !coords)) return false;

  const sx = (e.x - frameOx) * scale;
  const sy = (e.y - frameOy) * scale;
  const size = e.boss ? 114 : animated ? 56 : 50;
  if (sx + size < -24 || sx - size > dctx.canvas.width + 24 || sy + size < -24 || sy - size > dctx.canvas.height + 24) {
    return true;
  }

  const walkRate = e.freeze > 0 ? 2.5 : e.boss ? 6.5 : 10.5;
  const isWindup = e.chargeState === "windup";
  const isDash = e.chargeState === "dash";
  const bob = animated ? 0 : (isWindup ? 0 : -Math.abs(Math.sin(time * walkRate + e.phase)) * (e.boss ? 7 : 4.5));
  const tilt = animated
    ? (isWindup ? Math.sin(time * 50) * 0.08 : isDash ? (e.flip ? -0.14 : 0.14) : 0)
    : (isWindup
      ? Math.sin(time * 55) * 0.14
      : isDash
      ? (e.flip ? -0.22 : 0.22)
      : Math.sin(time * walkRate + e.phase) * (e.freeze > 0 ? 0.02 : 0.08));
  const shakeX = e.flash > 0 ? Math.sin(time * 75) * 4 : isWindup ? Math.sin(time * 65) * 2.5 : 0;
  const lungeX = e.attackAnim > 0 ? Math.cos(e.lungeAngle || 0) * Math.sin(e.attackAnim * Math.PI * 3) * (animated ? 6 : 11) : 0;
  const lungeY = e.attackAnim > 0 ? Math.sin(e.lungeAngle || 0) * Math.sin(e.attackAnim * Math.PI * 3) * (animated ? 6 : 11) : 0;
  const sqX = animated
    ? (isWindup ? 1.08 : isDash ? 1.12 : 1)
    : (isWindup ? 1.18 : isDash ? 1.26 : e.attackAnim > 0 ? 1.16 : 1 + Math.sin(time * walkRate * 2 + e.phase) * 0.05);
  const sqY = animated
    ? (isWindup ? 0.92 : isDash ? 0.92 : 1)
    : (isWindup ? 0.82 : isDash ? 0.82 : e.attackAnim > 0 ? 0.88 : 1 - Math.sin(time * walkRate * 2 + e.phase) * 0.05);

  dctx.save();
  // Boss rotating arcane boss ring (pulsing rage when < 40% HP)
  if (e.boss) {
    const rage = e.hp / e.maxHp < 0.4;
    dctx.save();
    dctx.strokeStyle = rage ? "rgba(255, 72, 96, 0.85)" : "rgba(216, 152, 255, 0.65)";
    dctx.lineWidth = rage ? 3 : 2;
    dctx.setLineDash([10, 6]);
    dctx.lineDashOffset = -time * 36;
    dctx.beginPath();
    dctx.ellipse(sx, sy + 2, 42, 16, 0, 0, Math.PI * 2);
    dctx.stroke();
    dctx.restore();
  }

  // Ground shadow
  dctx.fillStyle = "rgba(8, 4, 18, 0.55)";
  dctx.beginPath();
  dctx.ellipse(sx + lungeX, sy + lungeY + 2, e.boss ? 34 : 15, e.boss ? 11 : 5, 0, 0, Math.PI * 2);
  dctx.fill();

  // Charger dash speed afterimages
  if (isDash) {
    for (let g = 1; g <= 2; g++) {
      dctx.save();
      dctx.globalAlpha = 0.34 - g * 0.1;
      dctx.translate(sx - (e.chargeDirX || 0) * g * 12, sy - (e.chargeDirY || 0) * g * 12);
      dctx.scale(e.flip ? -1 : 1, 1);
      if (animated) {
        dctx.imageSmoothingEnabled = false;
        animationBank.blit(dctx, animated, size);
      } else {
        dctx.drawImage(nbAtlasImg, coords[0] * NB_TILE, coords[1] * NB_TILE, NB_TILE, NB_TILE, -size / 2, -size + 4, size, size);
      }
      dctx.restore();
    }
  }

  dctx.translate(sx + shakeX + lungeX, sy + lungeY + bob);
  dctx.rotate(tilt);
  dctx.scale((e.flip ? -1 : 1) * sqX, sqY);

  if (animated) {
    dctx.imageSmoothingEnabled = false;
    if (e.flash > 0.04 && "filter" in dctx) dctx.filter = "brightness(0) invert(1)";
    animationBank.blit(dctx, animated, size);
    if ("filter" in dctx) dctx.filter = "none";
  } else {
    const sheet = e.flash > 0.04 && nbAtlasWhite ? nbAtlasWhite : nbAtlasImg;
    dctx.imageSmoothingEnabled = true;
    dctx.drawImage(sheet, coords[0] * NB_TILE, coords[1] * NB_TILE, NB_TILE, NB_TILE, -size / 2, -size + 4, size, size);
  }
  dctx.restore();

  // Status aura ring on frozen / burning / poisoned enemies
  if (e.freeze > 0 || e.burn > 0 || e.poison > 0) {
    dctx.save();
    dctx.globalAlpha = 0.48;
    dctx.strokeStyle = e.freeze > 0 ? "#6ce5ff" : e.burn > 0 ? "#ff7b47" : "#6eff7a";
    dctx.lineWidth = e.boss ? 3 : 2;
    dctx.beginPath();
    dctx.arc(sx, sy - size * 0.45, e.boss ? 44 : 20, 0, Math.PI * 2);
    dctx.stroke();
    dctx.restore();
  }

  // Crisp HP bar above damaged non-boss enemies
  if (!e.boss && (e.hp < e.maxHp || e.elite)) {
    const bw = e.elite ? 44 : 32;
    const bx = Math.round(sx - bw / 2);
    const by = Math.round(sy - size - 4);
    const fillW = Math.max(0, Math.round((e.hp / e.maxHp) * bw));
    dctx.fillStyle = "#0d0814";
    dctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    dctx.fillStyle = "#261a36";
    dctx.fillRect(bx, by, bw, 4);
    dctx.fillStyle = e.flash > 0 ? "#ffffff" : e.elite ? "#ff9f43" : "#ff4769";
    dctx.fillRect(bx, by, fillW, 4);
  }
  return true;
}

// ---- 4x4 (16-Frame) & 6x6 (36-Frame) Animated Hero Sprite Sheet State Machine ----
// ---- Complete Art Pack + Expansion-03A AnimationBank (29 Monsters + 9 Bosses + 8 Seamless Floors + 8 Loop FX + 32 Props + 2 Burst FX) ----
let animationBank = null;
const mapLoopImages = new Map(); // id -> { img, cols, rows, frames, fps, size }
const spriteFxImages = new Map(); // id -> { img, frames, fps, size }
const activeSpriteFx = []; // { id, x, y, age, scale }
let propAtlasImg = null;
let propAtlas03aImg = null;

export function spawnSpriteFx(id, x, y, scale = 1) {
  if (!spriteFxImages.has(id) || activeSpriteFx.length >= 24) return;
  activeSpriteFx.push({ id, x, y, age: 0, scale });
}

export function drawSpriteFx(dctx, frameOx, frameOy, scale, dt = 0.016) {
  if (activeSpriteFx.length === 0) return;
  dctx.save();
  dctx.imageSmoothingEnabled = false;
  for (let i = activeSpriteFx.length - 1; i >= 0; i--) {
    const f = activeSpriteFx[i];
    const spec = spriteFxImages.get(f.id);
    if (!spec) { activeSpriteFx.splice(i, 1); continue; }
    f.age += dt;
    const idx = Math.floor(f.age * spec.fps);
    if (idx >= spec.frames) { activeSpriteFx.splice(i, 1); continue; }
    const sx = (f.x - frameOx) * scale;
    const sy = (f.y - frameOy) * scale;
    const sz = 78 * f.scale;
    dctx.drawImage(spec.img, idx * spec.size, 0, spec.size, spec.size, sx - sz / 2, sy - sz / 2, sz, sz);
  }
  dctx.restore();
}

export async function initAnimationPack(baseUrl = "./", isMobile = false) {
  try {
    const base = new URL(`${baseUrl}art/animation-pack/`, document.baseURI).href;
    const res = await fetch(new URL("animation-manifest.json?v=7.0", base));
    if (!res.ok) throw new Error("Animation manifest HTTP " + res.status);
    const manifest = await res.json();
    animationBank = new AnimationBank(base, manifest, { maxDecodedMB: isMobile ? 64 : 180 });
    await Promise.allSettled([0, 1, 2, 3, 4, 5, 6, 7].map((i) => animationBank.loadFloor(i)));
    animationBank.preload();

    const loops = [
      { id: "arcane_brazier", fps: 14 },
      { id: "ember_campfire", fps: 16 },
      { id: "magma_geyser", fps: 11 },
      { id: "rift_vortex", fps: 14 },
      { id: "venom_pool", fps: 14 },
      { id: "clockwork_orbit", fps: 16 },
      { id: "storm_beacon", fps: 11 },
      { id: "anemone_current", fps: 14 },
    ];
    for (const lp of loops) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        mapLoopImages.set(lp.id, { img, cols: 8, rows: 2, frames: 16, fps: lp.fps, size: 144 });
      };
      img.src = new URL(`maps/animated/${lp.id}.png?v=7.0`, base).href;
    }

    for (const fxId of ["fire_burst", "arcane_strike"]) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        spriteFxImages.set(fxId, { img, frames: 8, fps: 16, size: 96 });
      };
      img.src = new URL(`effects/${fxId}.png?v=7.0`, base).href;
    }

    const pImg = new Image();
    pImg.crossOrigin = "anonymous";
    pImg.onload = () => { propAtlasImg = pImg; };
    pImg.src = new URL("maps/props/prop-atlas.png?v=7.0", base).href;

    const pImg03 = new Image();
    pImg03.crossOrigin = "anonymous";
    pImg03.onload = () => { propAtlas03aImg = pImg03; };
    pImg03.src = new URL("maps/props/prop-atlas-03a.png?v=7.0", base).href;
  } catch (err) {
    console.warn("Animation pack fallback to legacy sprites:", err);
  }
}

export function hasAnimatedEnemy(key) {
  return !!animationBank?.has(key);
}

// Render deterministic, purely visual biome landmarks across all 8 chapters (prop-atlas.png + prop-atlas-03a.png)
export function drawBiomeProps(dctx, frameOx, frameOy, scale, biomeIndex = 0) {
  const bi = Math.max(0, Math.min(7, biomeIndex | 0));
  const atlas = bi >= 4 ? propAtlas03aImg : propAtlasImg;
  const row = bi % 4;
  if (!atlas) return;
  const cellW = 140;
  const viewW = dctx.canvas.width / scale;
  const viewH = dctx.canvas.height / scale;
  const minCx = Math.floor((frameOx - 40) / cellW);
  const maxCx = Math.floor((frameOx + viewW + 40) / cellW);
  const minCy = Math.floor((frameOy - 40) / cellW);
  const maxCy = Math.floor((frameOy + viewH + 40) / cellW);

  dctx.save();
  dctx.imageSmoothingEnabled = false;
  dctx.globalAlpha = 0.88;
  for (let cy = minCy; cy <= maxCy; cy++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      if (cx === 0 && cy === 0) continue;
      const h = tileHash(cx * 17 + bi * 101, cy * 31 + bi * 53);
      if ((h & 7) !== 1) continue;
      const col = (h >>> 3) % 3;
      const wx = cx * cellW + 24 + ((h >>> 6) % 92);
      const wy = cy * cellW + 24 + ((h >>> 14) % 92);
      const sx = (wx - frameOx) * scale;
      const sy = (wy - frameOy) * scale;
      const drawSize = 52 * (scale / 2.5);
      dctx.drawImage(atlas, col * 160, row * 160, 160, 160, sx - drawSize / 2, sy - drawSize * 0.92, drawSize, drawSize);
    }
  }
  dctx.restore();
}

// ---- 8x6 (48-Frame) & 12-Frame Sprint Animated Hero Sprite Sheet State Machine (13 Heroes!) ----
const HERO_ANIM_IDS = [
  "storm", "venom", "pyro", "frost", "arcane", "holy", "lunar",
  "alchemist", "astral", "gunsmith", "ironmonk", "ranger", "twinblade",
];
const HERO_SPRINT_IDS = new Set(["storm", "venom", "pyro", "frost", "arcane", "holy"]);
const HERO_ANIM_CELL = 64;
const heroAnimSheets = new Map(); // classId -> { img, white, cols, rows }
const heroSprintSheets = new Map(); // classId -> { img, white, frames }

function makeWhiteSheet(img) {
  const wc = document.createElement("canvas");
  wc.width = img.width;
  wc.height = img.height;
  const wctx = wc.getContext("2d");
  wctx.drawImage(img, 0, 0);
  wctx.globalCompositeOperation = "source-in";
  wctx.fillStyle = "#ffffff";
  wctx.fillRect(0, 0, wc.width, wc.height);
  return wc;
}

export function loadHeroAnimSheets(baseUrl = "./") {
  for (const id of HERO_ANIM_IDS) {
    if (!heroAnimSheets.has(id)) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const cols = Math.max(4, Math.round(img.width / HERO_ANIM_CELL));
        const rows = Math.max(4, Math.round(img.height / HERO_ANIM_CELL));
        heroAnimSheets.set(id, { img, white: makeWhiteSheet(img), cols, rows });
      };
      img.onerror = () => {};
      img.src = `${baseUrl}art/heroes/${id}-sheet.png?v=7.0`;
    }
    if (HERO_SPRINT_IDS.has(id) && !heroSprintSheets.has(id)) {
      const simg = new Image();
      simg.crossOrigin = "anonymous";
      simg.onload = () => {
        const frames = Math.max(4, Math.round(simg.width / HERO_ANIM_CELL));
        heroSprintSheets.set(id, { img: simg, white: makeWhiteSheet(simg), frames });
      };
      simg.onerror = () => {};
      simg.src = `${baseUrl}art/heroes/run12/${id}-sprint-64.png?v=7.0`;
    }
  }
}

export function hasHeroAnimSheet(classId) {
  return heroAnimSheets.has(classId);
}

export function drawAnimatedHero(dctx, player, frameOx, frameOy, scale, time) {
  const entry = heroAnimSheets.get(player.classId);
  if (!entry || player.hp <= 0) return false;

  const sx = (player.x - frameOx) * scale;
  const sy = (player.y - frameOy) * scale;
  const size = 60;
  const cols = entry.cols;
  const is6 = entry.rows >= 6;

  // Pick row & frame index from 6-state action state machine (uses dedicated 12-frame sprint strip when running!)
  let useSprint = false;
  let row = 0;
  let col = Math.floor(time * (is6 ? 8.5 : 5.5)) % cols;
  if (player.hurtAnim > 0) {
    row = is6 ? 4 : 3;
    col = is6 ? Math.min(cols - 1, Math.floor((1 - player.hurtAnim / 0.28) * cols)) : player.hurtAnim > 0.14 ? 0 : 1;
  } else if (player.ultAnim > 0) {
    row = is6 ? 3 : 2;
    col = Math.min(cols - 1, Math.floor((1 - player.ultAnim / 0.8) * cols));
  } else if (player.dashAnim > 0) {
    row = is6 ? 5 : 3;
    col = is6 ? Math.min(cols - 1, Math.floor((1 - player.dashAnim / 0.26) * cols)) : player.dashAnim > 0.13 ? 2 : 3;
  } else if (player.castAnim > 0) {
    row = 2;
    const p = 1 - Math.max(0, Math.min(1, player.castAnim / 0.26));
    col = Math.min(cols - 1, Math.floor(p * cols));
  } else if (player.moving) {
    const sp = heroSprintSheets.get(player.classId);
    if (sp) {
      useSprint = true;
      row = 0;
      col = Math.floor(time * 18) % sp.frames;
    } else {
      row = 1;
      col = Math.floor(time * (is6 ? 15 : 10.5)) % cols;
    }
  }

  const ultLift = player.ultAnim > 0 ? -12 * Math.sin(Math.min(1, player.ultAnim / 0.8) * Math.PI) : 0;
  const hurtJitter = player.hurtAnim > 0 ? Math.sin(time * 60) * 3.5 : 0;
  const flashWhite =
    (player.hurtAnim > 0 && Math.floor(time * 28) % 2 === 0) ||
    (player.invuln > 0 && Math.floor(time * 22) % 2 === 0);
  const srcEntry = useSprint ? heroSprintSheets.get(player.classId) : entry;
  const sheet = flashWhite ? srcEntry.white : srcEntry.img;
  const srcX = col * HERO_ANIM_CELL;
  const srcY = row * HERO_ANIM_CELL;

  dctx.save();
  // Ground shadow
  dctx.fillStyle = "rgba(8, 4, 18, 0.55)";
  dctx.beginPath();
  dctx.ellipse(sx, sy + 2, 16, 6, 0, 0, Math.PI * 2);
  dctx.fill();

  // Ultimate golden magic ascension circle
  if (player.ultAnim > 0) {
    dctx.strokeStyle = "rgba(255, 224, 102, 0.9)";
    dctx.lineWidth = 3;
    dctx.beginPath();
    dctx.ellipse(sx, sy, 34 + Math.sin(time * 22) * 6, 13, 0, 0, Math.PI * 2);
    dctx.stroke();
  }

  // Holy Shield golden halo ring
  if (player.shield > 0) {
    dctx.strokeStyle = "rgba(255, 232, 133, 0.85)";
    dctx.lineWidth = 2.5;
    dctx.beginPath();
    dctx.ellipse(sx, sy - size * 0.45, 27, 31, 0, 0, Math.PI * 2);
    dctx.stroke();
  }

  // 2-frame translucent dash afterimage trail
  if (player.dashAnim > 0) {
    const dir = player.flip ? 1 : -1;
    for (let g = 1; g <= 2; g++) {
      dctx.save();
      dctx.globalAlpha = 0.38 - g * 0.12;
      dctx.translate(sx + dir * g * 12, sy);
      dctx.scale(player.flip ? -1 : 1, 1);
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(entry.img, srcX, srcY, HERO_ANIM_CELL, HERO_ANIM_CELL, -size / 2, -size + 4, size, size);
      dctx.restore();
    }
  }

  dctx.translate(sx + hurtJitter, sy + ultLift);
  dctx.scale(player.flip ? -1 : 1, 1);
  dctx.imageSmoothingEnabled = false;
  dctx.drawImage(sheet, srcX, srcY, HERO_ANIM_CELL, HERO_ANIM_CELL, -size / 2, -size + 4, size, size);
  dctx.restore();
  return true;
}

// ---- 5.0 World Events & Biome Mechanics Renderer ----
export function drawWorldEvent(dctx, ev, frameOx, frameOy, scale, time) {
  const sx = (ev.x - frameOx) * scale;
  const sy = (ev.y - frameOy) * scale;
  const r = (ev.radius || 32) * scale;
  if (sx + r + 40 < 0 || sx - r - 40 > dctx.canvas.width || sy + r + 40 < 0 || sy - r - 40 > dctx.canvas.height) return;

  dctx.save();
  if (ev.kind === "merchant") {
    const bob = Math.sin(time * 4) * 3;
    dctx.fillStyle = "rgba(255, 206, 84, 0.16)";
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.strokeStyle = "rgba(255, 214, 102, 0.85)";
    dctx.lineWidth = 2;
    dctx.setLineDash([6, 4]);
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.stroke();
    dctx.setLineDash([]);
    dctx.font = '900 26px "Segoe UI Emoji", sans-serif';
    dctx.textAlign = "center";
    dctx.fillText("⛺", sx, sy + 6 + bob);
    dctx.font = '800 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    dctx.fillStyle = "#ffe89e";
    dctx.strokeStyle = "#140a1e";
    dctx.lineWidth = 3;
    dctx.strokeText("🛒 流浪商人（靠近交易）", sx, sy - 22 + bob);
    dctx.fillText("🛒 流浪商人（靠近交易）", sx, sy - 22 + bob);
  } else if (ev.kind === "shrine") {
    const bob = Math.sin(time * 5) * 3;
    dctx.fillStyle = "rgba(180, 96, 255, 0.18)";
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.strokeStyle = "rgba(216, 148, 255, 0.9)";
    dctx.lineWidth = 2;
    dctx.beginPath();
    dctx.arc(sx, sy, r + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    dctx.stroke();
    dctx.font = '900 24px "Segoe UI Emoji", sans-serif';
    dctx.textAlign = "center";
    dctx.fillText("⛩️", sx, sy + 6 + bob);
    dctx.font = '800 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    dctx.fillStyle = "#ecc4ff";
    dctx.strokeStyle = "#140a1e";
    dctx.lineWidth = 3;
    dctx.strokeText("✨ 元素祭坛（靠近祈愿）", sx, sy - 22 + bob);
    dctx.fillText("✨ 元素祭坛（靠近祈愿）", sx, sy - 22 + bob);
  } else if (ev.kind === "chestZone") {
    const pct = Math.max(0, Math.min(1, (ev.progress || 0) / (ev.need || 5)));
    dctx.fillStyle = "rgba(255, 210, 90, 0.12)";
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    dctx.lineWidth = 4;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.stroke();
    dctx.strokeStyle = "#ffd666";
    dctx.lineWidth = 5;
    dctx.beginPath();
    dctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
    dctx.stroke();
    dctx.font = '900 22px "Segoe UI Emoji", sans-serif';
    dctx.textAlign = "center";
    dctx.fillText("🎁", sx, sy + 6);
    dctx.font = '800 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    dctx.fillStyle = "#ffe89e";
    dctx.strokeStyle = "#140a1e";
    dctx.lineWidth = 3;
    const txt = `站圈解封宝箱 ${Math.round(pct * 100)}%`;
    dctx.strokeText(txt, sx, sy - 20);
    dctx.fillText(txt, sx, sy - 20);
  } else if (ev.kind === "runeCircle") {
    dctx.strokeStyle = "rgba(124, 230, 255, 0.72)";
    dctx.fillStyle = "rgba(104, 196, 255, 0.14)";
    dctx.lineWidth = 2.5;
    dctx.setLineDash([8, 5]);
    dctx.lineDashOffset = -time * 28;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.stroke();
    dctx.setLineDash([]);
    const lp = mapLoopImages.get(ev.loopId || "arcane_brazier");
    if (lp) {
      const idx = Math.floor(time * lp.fps) % lp.frames;
      const c = idx % lp.cols, rr = Math.floor(idx / lp.cols);
      const sz = 54;
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(lp.img, c * lp.size, rr * lp.size, lp.size, lp.size, sx - sz / 2, sy - sz * 0.85, sz, sz);
    }
    dctx.font = '800 10px "Segoe UI", "Microsoft YaHei", sans-serif';
    dctx.textAlign = "center";
    dctx.fillStyle = ev.tint || "#a8ecff";
    dctx.fillText(ev.label || "⚡ 奥术阵 (冷却-35%)", sx, sy - r - 6);
  } else if (ev.kind === "campfire") {
    dctx.fillStyle = "rgba(255, 148, 62, 0.18)";
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.strokeStyle = "rgba(255, 180, 90, 0.75)";
    dctx.lineWidth = 2;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.stroke();
    const lp = mapLoopImages.get("ember_campfire");
    if (lp) {
      const idx = Math.floor(time * lp.fps) % lp.frames;
      const c = idx % lp.cols, rr = Math.floor(idx / lp.cols);
      const sz = 58;
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(lp.img, c * lp.size, rr * lp.size, lp.size, lp.size, sx - sz / 2, sy - sz * 0.85, sz, sz);
    } else {
      dctx.font = '900 22px "Segoe UI Emoji", sans-serif';
      dctx.textAlign = "center";
      dctx.fillText("🔥", sx, sy + 6);
    }
    dctx.font = '800 10px "Segoe UI", "Microsoft YaHei", sans-serif';
    dctx.textAlign = "center";
    dctx.fillStyle = "#ffd18a";
    dctx.fillText("温暖篝火 (驱寒+增伤)", sx, sy - 24);
  } else if (ev.kind === "lavaFissure") {
    const active = ev.phase === "erupt";
    dctx.fillStyle = active ? "rgba(255, 76, 36, 0.45)" : "rgba(255, 92, 60, 0.16)";
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.strokeStyle = active ? "#ffaa44" : "rgba(255, 88, 68, 0.9)";
    dctx.lineWidth = active ? 3.5 : 2;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.stroke();
    const lp = mapLoopImages.get(ev.loopId || "magma_geyser");
    if (lp && active) {
      const idx = Math.floor(time * lp.fps) % lp.frames;
      const c = idx % lp.cols, rr = Math.floor(idx / lp.cols);
      const sz = Math.max(54, r * 1.4);
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(lp.img, c * lp.size, rr * lp.size, lp.size, lp.size, sx - sz / 2, sy - sz * 0.82, sz, sz);
    }
  } else if (ev.kind === "gravityWell") {
    dctx.fillStyle = "rgba(168, 85, 247, 0.2)";
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
    dctx.strokeStyle = ev.tint || "rgba(224, 138, 255, 0.85)";
    dctx.lineWidth = 2.5;
    dctx.setLineDash([12, 8]);
    dctx.lineDashOffset = time * 45;
    dctx.beginPath();
    dctx.arc(sx, sy, r * 0.75, 0, Math.PI * 2);
    dctx.stroke();
    dctx.setLineDash([]);
    const lp = mapLoopImages.get(ev.loopId || "rift_vortex");
    if (lp) {
      const idx = Math.floor(time * lp.fps) % lp.frames;
      const c = idx % lp.cols, rr = Math.floor(idx / lp.cols);
      const sz = Math.max(60, r * 1.3);
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(lp.img, c * lp.size, rr * lp.size, lp.size, lp.size, sx - sz / 2, sy - sz * 0.75, sz, sz);
    }
    dctx.font = '800 10px "Segoe UI", "Microsoft YaHei", sans-serif';
    dctx.textAlign = "center";
    dctx.fillStyle = ev.tint || "#e9c2ff";
    dctx.fillText(ev.label || "🌌 重力奇点 (反应+45%)", sx, sy - r - 6);
  }
  dctx.restore();
}

export function drawDeathGhost(dctx, g, frameOx, frameOy, scale, time = 0) {
  const pct = Math.max(0, Math.min(1, g.life / g.maxLife));
  if (g.spriteKey && animationBank?.has(g.spriteKey)) {
    const deadFrame = animationBank.frame({ ...g, hp: 0, dead: true }, time);
    if (deadFrame) {
      const sx = (g.x - frameOx) * scale;
      const sy = (g.y - frameOy) * scale;
      const size = g.boss ? 114 : 56;
      dctx.save();
      dctx.globalAlpha = Math.min(1, pct * 1.45);
      dctx.translate(sx, sy);
      dctx.scale(g.flip ? -1 : 1, 1);
      dctx.imageSmoothingEnabled = false;
      animationBank.blit(dctx, deadFrame, size);
      dctx.restore();
      return;
    }
  }
  const sx = (g.x - frameOx) * scale;
  const sy = (g.y - frameOy - (1 - pct) * 22) * scale;
  dctx.save();
  dctx.globalAlpha = pct * 0.85;
  dctx.fillStyle = g.color || "#e0b8ff";
  const rad = (g.boss ? 26 : 11) * (1.3 - pct * 0.5);
  dctx.beginPath();
  dctx.arc(sx, sy, rad, 0, Math.PI * 2);
  dctx.fill();
  dctx.strokeStyle = "#ffffff";
  dctx.lineWidth = 2;
  dctx.beginPath();
  dctx.arc(sx, sy, rad * 1.35, 0, Math.PI * 2);
  dctx.stroke();
  dctx.restore();
}
