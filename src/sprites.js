// Copyright (c) 2026 Toca Foco / DevXande. All rights reserved.
// Visual/audio/copy assets in this file are governed by ASSET-LICENSE.md (not MIT).

/**
 * Handcrafted pixel-map sprites for Toca Foco Phase 0.
 * All coordinates are integer-aligned; sprites use palette tokens for dynamic lighting.
 */

export function drawSprite(ctx, x, y, rows, colorMap, flipX = false) {
  const startX = Math.round(x);
  const startY = Math.round(y);
  const height = rows.length;
  const width = rows[0].length;

  for (let row = 0; row < height; row++) {
    const line = rows[row];
    for (let col = 0; col < width; col++) {
      const ch = line[col];
      if (ch === '.' || ch === ' ') continue;
      const color = colorMap[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      const px = flipX ? startX + (width - 1 - col) : startX + col;
      ctx.fillRect(px, startY + row, 1, 1);
    }
  }
}

/**
 * Seated Avatar (~26x48) seen in 3/4 view facing right toward the laptop & desk.
 * Split into upper body (drawn above desk) and lower legs (drawn under desk).
 * Tokens:
 *   O = outline, H = hairMid, D = hairDark, L = hairHi
 *   S = skin, s = skinShade
 *   P = headphone, p = headphoneDark
 *   1 = hoodieLight, 2 = hoodieMid, 3 = hoodieDark
 *   4 = pants, 5 = pantsDark
 */
const AVATAR_HEAD_TORSO = [
  '.......OOOOOO.............',
  '......OPPPPPPOO...........',
  '.....OPHHHHHHHPO..........',
  '....OHHLLHHHHHHHO.........',
  '...OHHHHHHHDHHHHHO........',
  '...OHHHPPPDDSSSSO.........',
  '...OHHPPpPPSSSSSSO........',
  '....OHPPpPPSSsSSO.........',
  '.....OOHPPpSSSSO..........',
  '.......OSSSSSSOO..........',
  '........OOsSSO............',
  '.....OOO11112OOO..........',
  '....O11111112222O.........',
  '...O1122222222222O........',
  '...O1222222222322O........',
  '...O1222222223322O........',
  '...O2222222233222O........',
  '...O2222222332222O........',
];

const AVATAR_ARMS_0 = [
  '...O2222223221112OO.......',
  '....O222233221122SSOO.....',
  '....O222333222222SSsO.....',
  '.....O3333333333OOOO......',
];

const AVATAR_ARMS_1 = [
  '...O2222223221112OO.......',
  '....O2222332211222SSOO....',
  '....O222333222222SSsO.....',
  '.....O3333333333OOOO......',
];

const AVATAR_ARMS_2 = [
  '...O2222223221112O........',
  '....O222233221122SSSO.....',
  '....O222333222222SSsO.....',
  '.....O3333333333OOOO......',
];

const AVATAR_LEGS_LOWER = [
  '.....O4444444444444OO.....',
  '.....O444444444444444O....',
  '.....O444455544444444O....',
  '......OOOO55555444444O....',
  '..........OOOOO555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555444O....',
  '..............O555555O....',
  '..............O333333OO...',
  '..............OOOOOOOOO...',
];

export function getAvatarUpperRows(frameIndex, audioPlaying) {
  const armFrames = [AVATAR_ARMS_0, AVATAR_ARMS_1, AVATAR_ARMS_2];
  const armIdx = Math.floor(frameIndex / 3) % armFrames.length;
  const bob = audioPlaying && (frameIndex % 12 >= 6);
  const head = bob
    ? [AVATAR_HEAD_TORSO[0], ...AVATAR_HEAD_TORSO.slice(0, AVATAR_HEAD_TORSO.length - 1)]
    : AVATAR_HEAD_TORSO;
  return [...head, ...armFrames[armIdx]];
}

export function getAvatarLegsRows() {
  return AVATAR_LEGS_LOWER;
}

/**
 * Curled-up sleeping tabby cat (~24x14) with breathing & tail animation.
 * Tokens:
 *   O = outline, L = catLight, M = catMid, D = catDark, C = catCream, E = catEar
 */
const CAT_FRAMES = [
  [
    '........................',
    '......OO....OO..........',
    '.....OLMO..OMLO.........',
    '.....OLEOOOOELO.........',
    '....OLLMMMMMMLLO........',
    '...OLMDMMMDMMMDMO.......',
    '...OLMMCCCMCCCMMOO......',
    '..OLMMMMLMMMMMLLLMO.....',
    '..OLMMMDMMMDMMMLLMO.OO..',
    '..OMMMMMMMMMMMMMMMOOMO..',
    '..ODMMMMMMMMMMMMMMMLO...',
    '...OCCCCMMMMMMCCCCOO....',
    '....OOOOOOOOOOOOOO......',
    '........................',
  ],
  [
    '........................',
    '......OO....OO..........',
    '.....OLMO..OMLO.........',
    '.....OLEOOOOELO.........',
    '....OLLMMMMMMLLO........',
    '...OLMDMMMDMMMDMOO......',
    '..OOLMMCCCMCCCMMLMO.....',
    '..OLMMMMLMMMMMLLLMO.....',
    '..OLMMMDMMMDMMMLLMO..OO.',
    '..OMMMMMMMMMMMMMMMOOOMO.',
    '..ODMMMMMMMMMMMMMMMLOO..',
    '...OCCCCMMMMMMCCCCOO....',
    '....OOOOOOOOOOOOOO......',
    '........................',
  ],
  [
    '........................',
    '.....OO.....OO..........',
    '.....OLMO..OMLO.........',
    '.....OLEOOOOELO.........',
    '....OLLMMMMMMLLO........',
    '...OLMDMMMDMMMDMO.......',
    '...OLMMCCCMCCCMMOO......',
    '..OLMMMMLMMMMMLLLMO.....',
    '..OLMMMDMMMDMMMLLMO.OO..',
    '..OMMMMMMMMMMMMMMMOOMO..',
    '..ODMMMMMMMMMMMMMMMLO...',
    '...OCCCCMMMMMMCCCCOO....',
    '....OOOOOOOOOOOOOO......',
    '........................',
  ],
  [
    '........................',
    '......OO....OO..........',
    '.....OLMO..OMLO.........',
    '.....OLEOOOOELO.........',
    '....OLLMMMMMMLLO........',
    '...OLMDMMMDMMMDMO.......',
    '...OLMMCCCMCCCMMOO......',
    '..OLMMMMLMMMMMLLLMO.....',
    '..OLMMMDMMMDMMMLLMO.....',
    '..OMMMMMMMMMMMMMMMOOO...',
    '..ODMMMMMMMMMMMMMMMLMO..',
    '...OCCCCMMMMMMCCCCOOO...',
    '....OOOOOOOOOOOOOO......',
    '........................',
  ],
];

export function getCatRows(frameIndex) {
  const slow = Math.floor(frameIndex / 6);
  if (slow % 12 === 5) return CAT_FRAMES[2];
  return CAT_FRAMES[slow % 4 === 2 ? 3 : slow % 4];
}

/**
 * Tiny 16x16 cat face for the Mini-bar canvas.
 */
export const MINI_CAT_IDLE = [
  '................',
  '..OO........OO..',
  '.OLMO......OMLO.',
  '.OLEOOOOOOOOELO.',
  '.OLLLLLLLLLLLLO.',
  '.OLLDDLLLLDDLLO.',
  '.OLLLLLLLLLLLLO.',
  '.OLOOLLLLLLOOLO.',
  '.OLLLLLLLLLLLLO.',
  '.OLLLLPEEPPPPPO.',
  '..OLLCCCCCCLLO..',
  '..OLLCCCCCCLLO..',
  '...OLLLLLLLLO...',
  '....OOOOOOOO....',
  '................',
  '................',
];

export const MINI_CAT_BLINK = [
  '................',
  '..OO........OO..',
  '.OLMO......OMLO.',
  '.OLEOOOOOOOOELO.',
  '.OLLLLLLLLLLLLO.',
  '.OLLDDLLLLDDLLO.',
  '.OLLLLLLLLLLLLO.',
  '.OLLLLLLLLLLLLO.',
  '.OLOOLLLLLLOOLO.',
  '.OLLLLPEEPPPPPO.',
  '..OLLCCCCCCLLO..',
  '..OLLCCCCCCLLO..',
  '...OLLLLLLLLO...',
  '....OOOOOOOO....',
  '................',
  '................',
];

/**
 * Potted plant on windowsill (18x21) with gentle 2-frame sway.
 */
const PLANT_FRAMES = [
  [
    '......OOO.........',
    '.....O112O..OOO...',
    '....O1222O.O112O..',
    '...O1232O..O223O..',
    '....O232O.O233O...',
    '.OOO.O33OO233O....',
    'O112O.O33233O.OOO.',
    'O2232O.O333O.O112O',
    '.O2332OO33O.O2232O',
    '..OO33333O.O2333O.',
    '....OO333OO333OO..',
    '.....O3333333O....',
    '....OAAAAAAAAAO...',
    '...OAAABBBBBBBCO..',
    '...OOOOOOOOOOOOO..',
    '....OABBBBBBBCO...',
    '....OABBBBBBBCO...',
    '.....OABBBBBCO....',
    '.....OABBBBBCO....',
    '......OABBBCO.....',
    '......OOOOOOO.....',
  ],
  [
    '.......OOO........',
    '......O112O..OOO..',
    '.....O1222O.O112O.',
    '....O1232O..O223O.',
    '.....O232O.O233O..',
    '..OOO.O33OO233O...',
    '.O112O.O33233O.OOO',
    '.O2232O.O333O.O112',
    '..O2332OO33O.O223O',
    '...OO33333O.O233O.',
    '....OO333OO333OO..',
    '.....O3333333O....',
    '....OAAAAAAAAAO...',
    '...OAAABBBBBBBCO..',
    '...OOOOOOOOOOOOO..',
    '....OABBBBBBBCO...',
    '....OABBBBBBBCO...',
    '.....OABBBBBCO....',
    '.....OABBBBBCO....',
    '......OABBBCO.....',
    '......OOOOOOO.....',
  ],
];

export function getPlantRows(frameIndex) {
  return PLANT_FRAMES[Math.floor(frameIndex / 14) % 2];
}

export const MUG_SPRITE = [
  'OOOOOOOO.',
  'OMMMMMMOO',
  'OMMMMMMSO',
  'OMMMMMMSO',
  'OMMMMMMOO',
  'OSSSSSSO.',
  '.OOOOOO..',
];

export const LAMP_SPRITE = [
  '.......OOOOO......',
  '......OHHHBBO.....',
  '.....OHBBBBBBO....',
  '....OOOBBBOOBBO...',
  '...OBBO..OBBO.O...',
  '..OBBBO...OBO.....',
  '.OBBBBBBO..OBO....',
  '.OLLLLLLO...OBO...',
  '..OOOOOO.....OBO..',
  '.............OBO..',
  '............OBO...',
  '...........OBO....',
  '..........OBO.....',
  '..........OBO.....',
  '..........OBO.....',
  '.........OBBBO....',
  '........OBBBBBO...',
  '.......OHHHBBBBO..',
  '.......OOOOOOOOO..',
];

export const LAPTOP_SPRITE = [
  '........OOOOOOOOOO..',
  '.......OCCCCCCCCCCO.',
  '......OCGGGGGGGGCCO.',
  '......OCGGCCCCGGCCO.',
  '.....OCGGCCCCCCGCCO.',
  '.....OCGGGGGGGGGCCO.',
  '....OCCCCCCCCCCCCCO.',
  '....OSSSSSSSSSSSSSO.',
  '...OSSSSSSSSSSSSSO..',
  '..OSSSSSSSSSSSSSO...',
  '.OSSSSSSSSSSSSSO....',
  '.OOOOOOOOOOOOOOO....',
];
