import { PALETTES, bayer, resolveAutoMood } from './palettes.js';
import {
  drawSprite,
  getAvatarUpperRows,
  getAvatarLegsRows,
  getCatRows,
  getPlantRows,
  MINI_CAT_IDLE,
  MINI_CAT_BLINK,
  MUG_SPRITE,
  LAMP_SPRITE,
  LAPTOP_SPRITE,
} from './sprites.js';

export const LOGICAL_WIDTH = 320;
export const LOGICAL_HEIGHT = 180;

const STARS = [
  [31, 24], [43, 31], [58, 22], [72, 29], [86, 23],
  [104, 27], [116, 22], [38, 42], [65, 38], [94, 41], [112, 36],
];

const CITY_FAR = [
  { x: 24, w: 12, h: 24 },
  { x: 36, w: 14, h: 32 },
  { x: 50, w: 10, h: 20 },
  { x: 60, w: 16, h: 36 },
  { x: 76, w: 12, h: 27 },
  { x: 88, w: 15, h: 33 },
  { x: 103, w: 12, h: 25 },
  { x: 115, w: 12, h: 30 },
];

const CITY_NEAR = [
  { x: 24, w: 16, h: 18 },
  { x: 40, w: 13, h: 26 },
  { x: 53, w: 17, h: 21 },
  { x: 70, w: 14, h: 28 },
  { x: 84, w: 18, h: 19 },
  { x: 102, w: 13, h: 25 },
  { x: 115, w: 12, h: 17 },
];

const DUST_MOTES = [
  { x: 52, y: 68, speed: 0.35, phase: 0 },
  { x: 68, y: 88, speed: 0.25, phase: 1.7 },
  { x: 84, y: 112, speed: 0.3, phase: 3.1 },
  { x: 98, y: 128, speed: 0.2, phase: 4.5 },
  { x: 114, y: 105, speed: 0.28, phase: 2.3 },
  { x: 130, y: 142, speed: 0.22, phase: 5.1 },
];

export class RoomScene {
  constructor() {
    this.moodSetting = 'auto';
    this.audioPlaying = false;
    this.frameIndex = 0;
  }

  setMood(mood) {
    this.moodSetting = mood;
  }

  setAudioPlaying(playing) {
    this.audioPlaying = Boolean(playing);
  }

  getActiveMoodKey() {
    if (this.moodSetting === 'auto') {
      return resolveAutoMood(new Date());
    }
    return PALETTES[this.moodSetting] ? this.moodSetting : 'night';
  }

  update(frameIndex) {
    this.frameIndex = frameIndex;
  }

  render(ctx) {
    const moodKey = this.getActiveMoodKey();
    const p = PALETTES[moodKey];
    const f = this.frameIndex;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 1. Window vista (drawn behind the wall cutout)
    this.drawWindowVista(ctx, p, f, moodKey);

    // 2. Room walls, wainscoting & wooden floor
    this.drawRoomShell(ctx, p);

    // 3. Cozy woven rug
    this.drawRug(ctx, p);

    // 4. Window frame, curtains, sill & windowsill plant
    this.drawWindowArchitecture(ctx, p, f);

    // 5. Wall decor: fairy lights, framed poster, bookshelf, analog clock
    this.drawWallDecor(ctx, p, f);

    // 6. Left cozy nook: puff, folded blanket, sleeping tabby cat + Zzz
    this.drawCatNook(ctx, p, f);

    // 7. Study workstation: chair, desk, avatar, laptop, notebook, mug, lamp
    this.drawStudyArea(ctx, p, f);

    // 8. Atmospheric lighting pass: sun shafts, lamp cone, laptop glow, fairy halos
    this.drawAtmosphericLighting(ctx, p, f);
  }

  drawWindowVista(ctx, p, f, moodKey) {
    const wx = 24;
    const wy = 20;
    const ww = 102;
    const wh = 75;

    // Bayer-dithered sky bands with wide smooth transitions
    for (let y = 0; y < wh; y++) {
      const t = y / wh;
      for (let x = 0; x < ww; x++) {
        const d = bayer(x, y);
        let col = p.skyMid;
        if (t < 0.5) {
          const blend = (t / 0.5) * 1.35 - 0.175;
          col = blend < d ? p.skyTop : p.skyMid;
        } else {
          const blend = ((t - 0.5) / 0.5) * 1.35 - 0.175;
          col = blend < d ? p.skyMid : p.skyBot;
        }
        ctx.fillStyle = col;
        ctx.fillRect(wx + x, wy + y, 1, 1);
      }
    }

    // Stars (sunset / night)
    if (p.hasStars) {
      STARS.forEach(([sx, sy], idx) => {
        const twinkle = (Math.floor(f / 8) + idx * 3) % 7 === 0;
        ctx.fillStyle = twinkle ? p.celestial : '#d2dcff';
        ctx.fillRect(sx, sy, 1, 1);
      });
    }

    // Sun or crescent moon
    if (moodKey === 'morning') {
      ctx.fillStyle = p.celestialHalo;
      ctx.fillRect(42, 26, 12, 12);
      ctx.fillStyle = p.celestial;
      ctx.fillRect(44, 28, 8, 8);
    } else if (moodKey === 'sunset') {
      ctx.fillStyle = p.celestialHalo;
      ctx.fillRect(44, 52, 14, 14);
      ctx.fillStyle = p.celestial;
      ctx.fillRect(46, 54, 10, 10);
    } else if (moodKey === 'night') {
      // Crisp crescent moon above the clouds
      ctx.fillStyle = p.celestial;
      ctx.fillRect(46, 23, 6, 8);
      ctx.fillRect(45, 25, 8, 4);
      ctx.fillStyle = p.skyTop;
      ctx.fillRect(49, 24, 5, 6);
    }

    // Slow-drifting pixel clouds
    const cloudOffset = Math.floor(f / 10) % 120;
    this.drawCloud(ctx, wx + ((18 + cloudOffset) % 92) - 10, 34, p);
    this.drawCloud(ctx, wx + ((68 + Math.floor(cloudOffset * 0.7)) % 92) - 10, 46, p);

    // Distant city skyline
    const baseLine = wy + wh;
    CITY_FAR.forEach((b) => {
      ctx.fillStyle = p.cityFar;
      ctx.fillRect(b.x, baseLine - b.h, b.w, b.h);
    });

    CITY_NEAR.forEach((b, bIdx) => {
      ctx.fillStyle = p.cityNear;
      ctx.fillRect(b.x, baseLine - b.h, b.w, b.h);

      // Tiny lit apartment windows at night/sunset/rainy
      if (p.isDark || moodKey === 'sunset') {
        for (let wy2 = baseLine - b.h + 3; wy2 < baseLine - 4; wy2 += 4) {
          for (let wx2 = b.x + 2; wx2 < b.x + b.w - 3; wx2 += 4) {
            const hash = (wx2 * 13 + wy2 * 7 + bIdx * 19) % 11;
            if (hash < 4) {
              const blink = hash === 0 && Math.floor(f / 40) % 5 === 0;
              if (!blink) {
                ctx.fillStyle = p.cityWindow;
                ctx.fillRect(wx2, wy2, 2, 2);
              }
            }
          }
        }
      }
    });

    // Diagonal rain outside window
    if (p.hasRain) {
      for (let i = 0; i < 28; i++) {
        const rx = wx + ((i * 19 + f * 2) % (ww - 4));
        const ry = wy + ((i * 13 + f * 5) % (wh - 6));
        ctx.fillStyle = i % 2 === 0 ? '#9cc2e6' : '#6f96bd';
        ctx.fillRect(rx, ry, 1, 3);
        ctx.fillRect(rx - 1, ry + 3, 1, 2);
      }
    }
  }

  drawCloud(ctx, x, y, p) {
    const cx = Math.round(x);
    if (cx < 20 || cx > 118) return;
    ctx.fillStyle = p.cloudShade;
    ctx.fillRect(cx + 1, y + 4, 16, 3);
    ctx.fillStyle = p.cloudLight;
    ctx.fillRect(cx + 3, y + 1, 10, 4);
    ctx.fillRect(cx, y + 3, 16, 3);
    ctx.fillRect(cx + 5, y, 6, 2);
  }

  drawRoomShell(ctx, p) {
    // Upper wall bands (avoiding window opening x=24..126, y=20..95)
    for (let y = 0; y < 98; y++) {
      let col = p.wallMid;
      if (y < 14) col = p.wallShadow;
      else if (y < 32) col = p.wallTop;
      else if (y > 88) col = p.wallShadow;

      if (y >= 20 && y < 95) {
        ctx.fillStyle = col;
        ctx.fillRect(0, y, 24, 1);
        ctx.fillRect(126, y, LOGICAL_WIDTH - 126, 1);
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(0, y, LOGICAL_WIDTH, 1);
      }
    }

    // Subtle vertical wallpaper stripes on upper wall
    ctx.fillStyle = p.wallShadow;
    for (let x = 8; x < LOGICAL_WIDTH; x += 16) {
      if (x >= 22 && x <= 128) continue;
      ctx.fillRect(x, 0, 1, 98);
    }

    // Lower wooden wainscoting (y=98..134)
    ctx.fillStyle = p.trim;
    ctx.fillRect(0, 97, LOGICAL_WIDTH, 2);
    ctx.fillStyle = p.wainscotLight;
    ctx.fillRect(0, 99, LOGICAL_WIDTH, 2);
    ctx.fillStyle = p.wainscotMid;
    ctx.fillRect(0, 101, LOGICAL_WIDTH, 31);
    ctx.fillStyle = p.wainscotDark;
    ctx.fillRect(0, 132, LOGICAL_WIDTH, 3);
    ctx.fillStyle = p.trim;
    ctx.fillRect(0, 134, LOGICAL_WIDTH, 1);

    // Wainscoting vertical panel grooves
    for (let x = 10; x < LOGICAL_WIDTH; x += 24) {
      ctx.fillStyle = p.wainscotDark;
      ctx.fillRect(x, 102, 1, 29);
      ctx.fillStyle = p.wainscotLight;
      ctx.fillRect(x + 1, 102, 1, 29);
    }

    // Wooden plank floor (y=135..180)
    const plankHeight = 9;
    for (let row = 0; row < 5; row++) {
      const py = 135 + row * plankHeight;
      ctx.fillStyle = row % 2 === 0 ? p.floorLight : p.floorMid;
      ctx.fillRect(0, py, LOGICAL_WIDTH, plankHeight - 1);
      ctx.fillStyle = p.floorDark;
      ctx.fillRect(0, py + plankHeight - 2, LOGICAL_WIDTH, 1);
      ctx.fillStyle = p.floorGroove;
      ctx.fillRect(0, py + plankHeight - 1, LOGICAL_WIDTH, 1);

      const offset = (row * 29) % 48;
      for (let px = offset; px < LOGICAL_WIDTH; px += 48) {
        ctx.fillStyle = p.floorGroove;
        ctx.fillRect(px, py, 1, plankHeight);
      }
    }
  }

  drawRug(ctx, p) {
    const rx = 74;
    const ry = 144;
    const rw = 204;
    const rh = 30;

    // Subtle floor shadow under rug
    ctx.fillStyle = p.floorGroove;
    ctx.fillRect(rx - 1, ry + rh, rw + 2, 1);

    // Fringes left & right
    ctx.fillStyle = p.rugFringe;
    for (let y = ry + 1; y < ry + rh; y += 2) {
      ctx.fillRect(rx - 3, y, 3, 1);
      ctx.fillRect(rx + rw, y, 3, 1);
    }

    // Base + border
    ctx.fillStyle = p.rugDark;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = p.rugBase;
    ctx.fillRect(rx + 3, ry + 2, rw - 6, rh - 4);

    // Inner decorative border
    ctx.fillStyle = p.rugPattern;
    ctx.fillRect(rx + 6, ry + 4, rw - 12, 1);
    ctx.fillRect(rx + 6, ry + rh - 5, rw - 12, 1);
    ctx.fillRect(rx + 6, ry + 4, 2, rh - 8);
    ctx.fillRect(rx + rw - 8, ry + 4, 2, rh - 8);

    // Cozy geometric diamond motifs across center
    for (let dx = rx + 26; dx < rx + rw - 24; dx += 36) {
      const cy = ry + Math.floor(rh / 2);
      ctx.fillStyle = p.rugPattern;
      ctx.fillRect(dx, cy - 4, 2, 8);
      ctx.fillRect(dx - 3, cy - 2, 8, 4);
      ctx.fillRect(dx - 5, cy - 1, 12, 2);
      ctx.fillStyle = p.rugDark;
      ctx.fillRect(dx - 1, cy - 1, 4, 2);
    }
  }

  drawWindowArchitecture(ctx, p, f) {
    const wx = 24;
    const wy = 20;
    const ww = 102;
    const wh = 75;

    // Glass subtle reflection diagonal
    ctx.fillStyle = p.windowGlassTint;
    for (let i = 0; i < 16; i++) {
      if ((i + 2) % 3 === 0) continue;
      ctx.fillRect(wx + 18 + i, wy + 10 + i, 2, 1);
      ctx.fillRect(wx + 66 + i, wy + 16 + i, 1, 1);
    }

    // Rain droplets sliding down glass when rainy
    if (p.hasRain) {
      ctx.fillStyle = '#cbe6ff';
      for (let d = 0; d < 8; d++) {
        const dx = wx + 10 + d * 12;
        const dy = wy + 6 + ((f + d * 11) % (wh - 12));
        ctx.fillRect(dx, dy, 1, 2);
      }
    }

    // Sheer curtains framing left & right of window
    this.drawCurtain(ctx, wx, wy, 13, wh, p, false);
    this.drawCurtain(ctx, wx + ww - 13, wy, 13, wh, p, true);

    // Wooden window mullions (crossbar)
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(wx + Math.floor(ww / 2) - 2, wy, 4, wh);
    ctx.fillRect(wx, wy + 34, ww, 3);
    ctx.fillStyle = p.windowFrame;
    ctx.fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
    ctx.fillRect(wx, wy + 35, ww, 1);

    // Outer wooden frame
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(wx - 4, wy - 4, ww + 8, 4);
    ctx.fillRect(wx - 4, wy, 4, wh);
    ctx.fillRect(wx + ww, wy, 4, wh);
    ctx.fillStyle = p.windowFrame;
    ctx.fillRect(wx - 3, wy - 3, ww + 6, 2);
    ctx.fillRect(wx - 3, wy - 1, 2, wh + 1);
    ctx.fillRect(wx + ww + 1, wy - 1, 2, wh + 1);

    // Curtain rod above window
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(wx - 8, wy - 7, ww + 16, 3);
    ctx.fillStyle = p.brass;
    ctx.fillRect(wx - 9, wy - 7, 2, 3);
    ctx.fillRect(wx + ww + 7, wy - 7, 2, 3);
    ctx.fillStyle = p.woodLight;
    ctx.fillRect(wx - 7, wy - 6, ww + 14, 1);

    // Thick wooden windowsill + drop shadow
    ctx.fillStyle = p.wallShadow;
    ctx.fillRect(wx - 5, wy + wh + 5, ww + 10, 3);
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(wx - 7, wy + wh, ww + 14, 6);
    ctx.fillStyle = p.woodLight;
    ctx.fillRect(wx - 6, wy + wh + 1, ww + 12, 2);
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(wx - 6, wy + wh + 3, ww + 12, 2);

    // Potted monstera plant on windowsill (right)
    drawSprite(ctx, wx + ww - 22, wy + wh - 20, getPlantRows(f), {
      O: p.outline,
      '1': p.leafHi,
      '2': p.leafMid,
      '3': p.leafDark,
      A: p.potLight,
      B: p.potMid,
      C: p.potDark,
    });

    // Small candle/teacup on left sill
    ctx.fillStyle = p.outline;
    ctx.fillRect(wx + 12, wy + wh - 6, 7, 6);
    ctx.fillStyle = p.mug;
    ctx.fillRect(wx + 13, wy + wh - 5, 5, 4);
    if (p.isDark) {
      const flicker = (Math.floor(f / 4) % 2 === 0);
      ctx.fillStyle = '#ffbb47';
      ctx.fillRect(wx + 15, wy + wh - 8, 1, 2);
      ctx.fillStyle = '#fff5bd';
      ctx.fillRect(wx + 15, flicker ? wy + wh - 9 : wy + wh - 8, 1, 1);
    }
  }

  drawCurtain(ctx, x, y, w, h, p, rightSide) {
    for (let row = 0; row < h; row++) {
      // Gentle gathered waist near middle
      const pinch = Math.sin((row / h) * Math.PI) * 2.5;
      const drawW = Math.max(6, Math.round(w - pinch));
      const startX = rightSide ? x + (w - drawW) : x;
      ctx.fillStyle = p.curtainLight;
      ctx.fillRect(startX, y + row, drawW, 1);
      // Vertical cloth folds
      ctx.fillStyle = p.curtainShade;
      for (let fx = 2; fx < drawW; fx += 4) {
        ctx.fillRect(startX + fx, y + row, 1, 1);
      }
      ctx.fillStyle = p.outline;
      ctx.fillRect(rightSide ? startX : startX + drawW - 1, y + row, 1, 1);
    }
  }

  drawWallDecor(ctx, p, f) {
    // 1. Fairy lights catenary draped across upper wall
    const sagPoints = [
      [10, 8], [38, 13], [68, 16], [98, 15], [128, 11],
      [158, 7], [190, 12], [222, 16], [254, 15], [286, 11], [312, 7],
    ];
    ctx.fillStyle = p.outline;
    for (let i = 0; i < sagPoints.length - 1; i++) {
      const [x1, y1] = sagPoints[i];
      const [x2, y2] = sagPoints[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
      for (let s = 0; s <= steps; s++) {
        const lx = Math.round(x1 + ((x2 - x1) * s) / steps);
        const ly = Math.round(y1 + ((y2 - y1) * s) / steps);
        ctx.fillRect(lx, ly, 1, 1);
      }
    }
    sagPoints.forEach(([bx, by], idx) => {
      if (idx === 0 || idx === sagPoints.length - 1) return;
      const lit = p.hasFairyLights;
      const twinkle = lit && ((Math.floor(f / 9) + idx) % 4 !== 0);
      ctx.fillStyle = lit ? (twinkle ? p.fairyGlow : '#e89d48') : p.fairyOff;
      ctx.fillRect(bx - 1, by + 1, 2, 2);
    });

    // 2. Framed pixel mountain/sunset poster (x=148, y=24)
    const px = 148;
    const py = 24;
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(px, py, 28, 22);
    ctx.fillStyle = p.woodMid;
    ctx.fillRect(px + 1, py + 1, 26, 20);
    ctx.fillStyle = p.paper;
    ctx.fillRect(px + 3, py + 3, 22, 16);
    // Poster art inside
    ctx.fillStyle = '#e88b72';
    ctx.fillRect(px + 4, py + 4, 20, 7);
    ctx.fillStyle = '#f5cb86';
    ctx.fillRect(px + 11, py + 6, 4, 4);
    ctx.fillStyle = '#584369';
    ctx.fillRect(px + 4, py + 11, 20, 7);
    ctx.fillStyle = '#7b5b82';
    ctx.fillRect(px + 6, py + 9, 7, 3);
    ctx.fillRect(px + 14, py + 10, 8, 2);

    // 3. Floating wooden bookshelf (x=192, y=54)
    const sx = 192;
    const sy = 54;
    const sw = 72;
    // Shelf shadow & plank
    ctx.fillStyle = p.wallShadow;
    ctx.fillRect(sx + 2, sy + 4, sw - 4, 2);
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(sx, sy, sw, 4);
    ctx.fillStyle = p.woodLight;
    ctx.fillRect(sx + 1, sy + 1, sw - 2, 1);
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(sx + 1, sy + 2, sw - 2, 1);

    // Books on shelf
    const books = [
      { x: sx + 4, w: 4, h: 14, c: '#c95c5c' },
      { x: sx + 8, w: 5, h: 16, c: '#5b8291' },
      { x: sx + 13, w: 4, h: 13, c: '#d9a45b' },
      { x: sx + 17, w: 5, h: 15, c: '#6e8c68' },
      { x: sx + 22, w: 4, h: 12, c: '#8f698a' },
    ];
    books.forEach((bk) => {
      ctx.fillStyle = p.outline;
      ctx.fillRect(bk.x, sy - bk.h, bk.w, bk.h);
      ctx.fillStyle = bk.c;
      ctx.fillRect(bk.x + 1, sy - bk.h + 1, bk.w - 2, bk.h - 1);
      ctx.fillStyle = '#f2e8d5';
      ctx.fillRect(bk.x + 1, sy - bk.h + 3, bk.w - 2, 1);
    });

    // Leaning vinyl record sleeve
    ctx.fillStyle = p.outline;
    ctx.fillRect(sx + 32, sy - 15, 14, 15);
    ctx.fillStyle = '#d48255';
    ctx.fillRect(sx + 33, sy - 14, 12, 14);
    ctx.fillStyle = '#31263d';
    ctx.fillRect(sx + 35, sy - 12, 8, 8);
    ctx.fillStyle = '#f2cfa0';
    ctx.fillRect(sx + 38, sy - 9, 2, 2);

    // Tiny potted succulent on right end of shelf
    ctx.fillStyle = p.outline;
    ctx.fillRect(sx + 56, sy - 6, 8, 6);
    ctx.fillStyle = p.potMid;
    ctx.fillRect(sx + 57, sy - 5, 6, 5);
    ctx.fillStyle = p.leafMid;
    ctx.fillRect(sx + 57, sy - 10, 6, 5);
    ctx.fillStyle = p.leafHi;
    ctx.fillRect(sx + 59, sy - 12, 2, 4);

    // 4. Real-time analog wall clock (rounded wooden bezel, x=282, y=28)
    const cx = 282;
    const cy = 28;
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(cx - 6, cy - 9, 12, 18);
    ctx.fillRect(cx - 8, cy - 8, 16, 16);
    ctx.fillRect(cx - 9, cy - 6, 18, 12);
    ctx.fillStyle = p.woodMid;
    ctx.fillRect(cx - 5, cy - 8, 10, 16);
    ctx.fillRect(cx - 7, cy - 7, 14, 14);
    ctx.fillRect(cx - 8, cy - 5, 16, 10);
    ctx.fillStyle = p.paper;
    ctx.fillRect(cx - 4, cy - 6, 8, 12);
    ctx.fillRect(cx - 6, cy - 4, 12, 8);
    ctx.fillRect(cx - 5, cy - 5, 10, 10);
    // Cardinal hour ticks
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(cx, cy - 5, 1, 1);
    ctx.fillRect(cx, cy + 5, 1, 1);
    ctx.fillRect(cx - 5, cy, 1, 1);
    ctx.fillRect(cx + 5, cy, 1, 1);
    // Clock hands from real system time
    const now = new Date();
    const minAngle = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
    const hrAngle = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = p.outline;
    ctx.fillRect(cx, cy, 1, 1);
    for (let r = 1; r <= 3; r++) {
      ctx.fillRect(cx + Math.round(Math.cos(hrAngle) * r), cy + Math.round(Math.sin(hrAngle) * r), 1, 1);
    }
    for (let r = 1; r <= 4; r++) {
      ctx.fillRect(cx + Math.round(Math.cos(minAngle) * r), cy + Math.round(Math.sin(minAngle) * r), 1, 1);
    }
  }

  drawCatNook(ctx, p, f) {
    // Cozy round floor puff (x=26..80, y=132..152)
    const px = 28;
    const py = 136;
    ctx.fillStyle = p.floorGroove;
    ctx.fillRect(px + 2, py + 14, 48, 3);

    // Puff silhouette
    ctx.fillStyle = p.outline;
    ctx.fillRect(px + 4, py, 44, 15);
    ctx.fillRect(px + 1, py + 3, 50, 10);
    ctx.fillStyle = p.puffDark;
    ctx.fillRect(px + 2, py + 4, 48, 10);
    ctx.fillStyle = p.puffBase;
    ctx.fillRect(px + 3, py + 2, 46, 9);
    ctx.fillStyle = p.puffLight;
    ctx.fillRect(px + 6, py + 1, 40, 5);

    // Knitted ribbing highlights
    ctx.fillStyle = p.puffDark;
    for (let kx = px + 10; kx < px + 44; kx += 8) {
      ctx.fillRect(kx, py + 3, 1, 9);
    }

    // Folded cozy throw blanket draped softly over left corner of puff
    ctx.fillStyle = p.outline;
    ctx.fillRect(px - 1, py + 4, 13, 10);
    ctx.fillRect(px - 2, py + 6, 14, 9);
    ctx.fillStyle = p.blanketDark;
    ctx.fillRect(px, py + 5, 11, 8);
    ctx.fillRect(px - 1, py + 7, 12, 7);
    ctx.fillStyle = p.blanket;
    ctx.fillRect(px, py + 5, 10, 4);
    ctx.fillRect(px - 1, py + 7, 11, 3);
    ctx.fillStyle = p.puffLight;
    ctx.fillRect(px + 2, py + 12, 7, 1);

    // Sleeping tabby cat curled on the puff
    drawSprite(ctx, px + 14, py - 8, getCatRows(f), {
      O: p.outline,
      L: p.catLight,
      M: p.catMid,
      D: p.catDark,
      C: p.catCream,
      E: p.catEar,
    });

    // Subtle floating pixel Zzz animation
    const zCycle = Math.floor(f / 8) % 16;
    if (zCycle < 11) {
      const zx = px + 31 + Math.floor(zCycle / 4);
      const zy = py - 10 - Math.floor(zCycle / 2);
      ctx.fillStyle = p.isDark ? '#d9ccf2' : '#5e4c6b';
      // Tiny 3x3 'z'
      ctx.fillRect(zx, zy, 3, 1);
      ctx.fillRect(zx + 1, zy + 1, 1, 1);
      ctx.fillRect(zx, zy + 2, 3, 1);
    }
  }

  drawStudyArea(ctx, p, f) {
    const deskX = 186;
    const deskY = 107;
    const deskW = 104;
    const deskH = 40;

    // Floor shadow beneath desk & chair
    ctx.fillStyle = p.floorGroove;
    ctx.fillRect(158, deskY + deskH - 1, 134, 3);

    // 1. Study chair (x=162..188, y=96..147)
    const chX = 162;
    const chY = 96;
    // Chair back & post
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(chX, chY, 8, 22);
    ctx.fillRect(chX + 8, chY + 20, 16, 6);
    ctx.fillRect(chX + 10, chY + 26, 4, 23);
    ctx.fillRect(chX + 4, chY + 47, 16, 4);
    ctx.fillStyle = p.woodMid;
    ctx.fillRect(chX + 1, chY + 1, 6, 20);
    ctx.fillStyle = p.puffBase;
    ctx.fillRect(chX + 2, chY + 2, 4, 17);
    ctx.fillRect(chX + 8, chY + 21, 15, 4);
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(chX + 11, chY + 26, 2, 21);
    ctx.fillRect(chX + 5, chY + 48, 14, 2);

    const avatarPalette = {
      O: p.outline,
      H: p.hairMid,
      D: p.hairDark,
      L: p.hairHi,
      S: p.skin,
      s: p.skinShade,
      P: p.headphone,
      p: p.headphoneDark,
      '1': p.hoodieLight,
      '2': p.hoodieMid,
      '3': p.hoodieDark,
      '4': p.pants,
      '5': p.pantsDark,
    };

    // 2a. Seated Avatar lower legs (drawn under the desk, feet resting on floor y=144)
    drawSprite(ctx, 164, 113, getAvatarLegsRows(), avatarPalette);

    // 2b. Seated Avatar upper body & arms (hands resting cleanly at desk top y=107..110)
    drawSprite(ctx, 164, 91, getAvatarUpperRows(f, this.audioPlaying), avatarPalette);

    // 3. Sturdy Oak Desk
    // Left desk leg
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(deskX + 3, deskY + 6, 5, deskH - 6);
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(deskX + 4, deskY + 7, 3, deskH - 8);

    // Right drawer pedestal (x=deskX+70 .. deskX+101)
    const pedX = deskX + 68;
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(pedX, deskY + 5, 33, deskH - 5);
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(pedX + 1, deskY + 6, 31, deskH - 7);
    for (let d = 0; d < 3; d++) {
      const dy = deskY + 8 + d * 10;
      ctx.fillStyle = p.woodMid;
      ctx.fillRect(pedX + 3, dy, 27, 8);
      ctx.fillStyle = p.woodLight;
      ctx.fillRect(pedX + 3, dy, 27, 1);
      ctx.fillStyle = p.brass;
      ctx.fillRect(pedX + 14, dy + 3, 5, 2);
    }

    // Desk top plank
    ctx.fillStyle = p.woodOutline;
    ctx.fillRect(deskX, deskY, deskW, 7);
    ctx.fillStyle = p.woodLight;
    ctx.fillRect(deskX + 1, deskY + 1, deskW - 2, 2);
    ctx.fillStyle = p.woodMid;
    ctx.fillRect(deskX + 1, deskY + 3, deskW - 2, 3);

    // 4. Desk Props: Laptop, Open Notebook, Steaming Mug, Desk Lamp
    // Laptop (facing left toward avatar)
    drawSprite(ctx, deskX + 16, deskY - 11, LAPTOP_SPRITE, {
      O: p.outline,
      S: p.laptopShell,
      C: p.laptopScreen,
      G: p.laptopGlow,
    });
    // Animated subtle cursor/code bar inside laptop screen
    const screenBlink = Math.floor(f / 6) % 2 === 0;
    ctx.fillStyle = screenBlink ? '#ffffff' : p.laptopScreen;
    ctx.fillRect(deskX + 24, deskY - 7, 3, 1);

    // Open notebook + pen
    ctx.fillStyle = p.outline;
    ctx.fillRect(deskX + 40, deskY - 2, 16, 4);
    ctx.fillStyle = p.paper;
    ctx.fillRect(deskX + 41, deskY - 1, 14, 2);
    ctx.fillStyle = p.brass;
    ctx.fillRect(deskX + 56, deskY - 1, 4, 1);

    // Steaming mug
    drawSprite(ctx, deskX + 63, deskY - 6, MUG_SPRITE, {
      O: p.outline,
      M: p.mug,
      S: p.mugShade,
    });
    // Rising pixel steam
    const sStep = Math.floor(f / 5) % 4;
    ctx.fillStyle = p.steam;
    ctx.fillRect(deskX + 66 + (sStep % 2), deskY - 9 - sStep, 1, 2);
    ctx.fillRect(deskX + 68 - (sStep % 2), deskY - 11 - ((sStep + 2) % 4), 1, 1);

    // Articulated desk lamp
    drawSprite(ctx, deskX + 80, deskY - 18, LAMP_SPRITE, {
      O: p.outline,
      B: p.lampBody,
      H: p.lampHi,
      L: p.lampBulb,
    });
  }

  drawAtmosphericLighting(ctx, p, f) {
    // Sunlit diagonal window shafts & floating dust motes (morning / sunset)
    if (p.hasSunShafts) {
      ctx.fillStyle = p.shaftColor;
      for (let i = 0; i < 65; i++) {
        const y = 32 + i;
        const x = 34 + Math.floor(i * 0.85);
        const w = 68 - Math.floor(i * 0.25);
        if (y < LOGICAL_HEIGHT && w > 0) {
          ctx.fillRect(x, y, w, 1);
        }
      }

      ctx.fillStyle = p.moteColor;
      DUST_MOTES.forEach((m) => {
        const mx = Math.round(m.x + Math.sin(f * 0.08 + m.phase) * 3);
        const my = Math.round(m.y - ((f * m.speed + m.phase * 4) % 18));
        ctx.fillRect(mx, my, 1, 1);
      });
    }

    // Warm dithered desk lamp cone angled down-left over mug, notebook & desk
    if (p.hasLampGlow) {
      const bulbX = 270;
      const bulbY = 96;
      const [r, g, b] = p.lampConeRGB;
      for (let y = bulbY; y < 154; y++) {
        const dy = y - bulbY;
        const halfW = 7 + dy * 0.92;
        const centerX = bulbX - dy * 0.48;
        const xStart = Math.max(180, Math.floor(centerX - halfW));
        const xEnd = Math.min(308, Math.ceil(centerX + halfW));
        for (let x = xStart; x < xEnd; x++) {
          const distNorm = Math.abs(x - centerX) / halfW;
          const vertFade = 1 - dy / 62;
          const intensity = Math.max(0, (1 - distNorm * distNorm) * vertFade);
          if (intensity > bayer(x, y) * 0.6) {
            const alpha = Math.min(0.26, intensity * 0.28);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }

      // Soft dithered cyan radial glow from laptop screen toward avatar
      const lapX = 205;
      const lapY = 100;
      for (let y = lapY - 12; y <= lapY + 6; y++) {
        for (let x = lapX - 24; x <= lapX; x++) {
          const dx = (x - lapX) / 24;
          const dy = (y - lapY) / 12;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            const intensity = (1 - d2) * 0.85;
            if (intensity > bayer(x, y) * 0.72) {
              ctx.fillStyle = `rgba(115, 232, 255, ${(intensity * 0.2).toFixed(3)})`;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      }
    }

    // Warm halos around fairy lights
    if (p.hasFairyLights) {
      const bulbs = [
        [38, 14], [68, 17], [98, 16], [128, 12],
        [158, 8], [190, 13], [222, 17], [254, 16], [286, 12],
      ];
      bulbs.forEach(([bx, by], idx) => {
        const pulse = (Math.floor(f / 9) + idx) % 4 !== 0;
        ctx.fillStyle = pulse ? 'rgba(255, 212, 115, 0.22)' : 'rgba(255, 180, 90, 0.12)';
        ctx.fillRect(bx - 3, by - 1, 6, 6);
        ctx.fillRect(bx - 2, by - 2, 4, 8);
      });
    }

    // Subtle dark-warm edge vignette in dark moods
    if (p.isDark) {
      ctx.fillStyle = 'rgba(10, 8, 20, 0.22)';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, 4);
      ctx.fillRect(0, LOGICAL_HEIGHT - 4, LOGICAL_WIDTH, 4);
      ctx.fillRect(0, 4, 4, LOGICAL_HEIGHT - 8);
      ctx.fillRect(LOGICAL_WIDTH - 4, 4, 4, LOGICAL_HEIGHT - 8);
    }
  }
}

/**
 * Animated 16x16 cat avatar for the 256x48 Mini-bar mode.
 */
export function renderMiniCat(ctx, frameIndex, moodKey = 'night') {
  const p = PALETTES[moodKey] || PALETTES.night;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 16, 16);
  const blink = frameIndex % 40 >= 37;
  drawSprite(ctx, 0, 0, blink ? MINI_CAT_BLINK : MINI_CAT_IDLE, {
    O: p.outline,
    L: p.catLight,
    M: p.catMid,
    D: p.catDark,
    C: p.catCream,
    E: p.catEar,
    P: '#2b1b29',
  });
}
