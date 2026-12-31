import { ElementMod, EnemySpecies, HazardKind, TileKind } from './types';

export interface RegionMapData {
  width: number;
  height: number;
  tiles: TileKind[];
  coverHp: Float32Array;
  elevation: Float32Array; // 0.0 to 0.65 vertical floor elevation for steps/ramps
  hazards: HazardKind[];
  spawnX: number;
  spawnY: number;
  spawnAngle: number;
  relicX: number;
  relicY: number;
  gateTileX: number;
  gateTileY: number;
  enemySpawns: { x: number; y: number; species: EnemySpecies }[];
  caches: { x: number; y: number; label: string; modReward?: ElementMod; isLore?: boolean }[];
  pickups: { x: number; y: number; kind: 'medkit' | 'ammo' | 'credits' }[];
  pursuerSpawns: { x: number; y: number }[];
}

// Legend for ASCII layouts:
// '#' = wall primary (1)
// 'B' = wall secondary / pillar (2)
// 'A' = accent trim / ruin arch (3)
// 'C' = destructible cover barricade (5)
// 'G' = extraction / vault gate (4)
// 'E' = extraction beacon frame (6)
// '.' = open floor (0)
// 'W' = water hazard (Region 2)
// 'F' = ember hazard (Region 3)
// 'X' = acid hazard (Region 4)
// 'Z' = shock tile hazard (Region 5)
// '^' = raised floor elevation (+0.28)
// '~' = ramp elevation (+0.14)
// 'S' = player start
// 'R' = relic / Aether Crown pedestal

const RAW_MAPS: {
  grid: string[];
  enemies: [number, number, EnemySpecies][];
  caches: { tx: number; ty: number; label: string; modReward?: ElementMod; isLore?: boolean }[];
  pickups: [number, number, 'medkit' | 'ammo' | 'credits'][];
  pursuers: [number, number][];
}[] = [
  // REGION 1: Sunlit Frontier Ruins (Low Difficulty)
  {
    grid: [
      '#########EGE########',
      '#...C...^.^.^...C..#',
      '#.B.....^.^.^....B.#',
      '#...C...~.R.~...C..#',
      '#..AA...^.^.^..AA..#',
      '#.......~...~......#',
      '#..###..C...C..###.#',
      '#..#.#.........#.#.#',
      '#..#.....BBB.....#.#',
      '#..C..~..B.B..~..C.#',
      '#.....~.......~....#',
      '#.BBB.^...C...^.BB.#',
      '#..#..^.......^..#.#',
      '#..#..~..###..~..#.#',
      '#..C..C..#.#..C..C.#',
      '#........#.#.......#',
      '#.AA.....C.C....AA.#',
      '#...C.....S.....C..#',
      '#..................#',
      '####################',
    ],
    enemies: [
      [5, 13, 'scavenger'],
      [14, 13, 'scavenger'],
      [8, 10, 'scavenger'],
      [11, 10, 'scavenger'],
      [4, 7, 'mercenary'],
      [15, 7, 'scavenger'],
      [10, 5, 'mercenary'],
      [7, 3, 'scavenger'],
      [13, 3, 'mercenary'],
    ],
    caches: [
      { tx: 1, ty: 8, label: 'Frontier Supply Cache', modReward: 'INCENDIARY' },
      { tx: 18, ty: 12, label: 'Surveyor Lore Shard', isLore: true },
      { tx: 1, ty: 2, label: 'Ruins Stash' },
    ],
    pickups: [
      [6, 15, 'ammo'],
      [14, 15, 'medkit'],
      [10, 7, 'ammo'],
      [10, 12, 'credits'],
      [16, 4, 'medkit'],
      [4, 4, 'credits'],
    ],
    pursuers: [
      [3, 16],
      [16, 16],
      [9, 10],
      [11, 6],
    ],
  },

  // REGION 2: Sunken Aqueducts (Moderate Difficulty)
  {
    grid: [
      '#########EGE########',
      '#..WW...^.^.^..WW..#',
      '#.BWW...~.R.~..WWB.#',
      '#..WW...^.^.^..WW..#',
      '#..C..AA.....AA..C.#',
      '#..WWWWWW...WWWWWW.#',
      '#..W..B..C.C..B..W.#',
      '#..W..#..WWW..#..W.#',
      '#.AA..C..WWW..C.AA.#',
      '#..W.....~.~.....W.#',
      '#..WWWW..^.^..WWWW.#',
      '#....C...^.^...C...#',
      '#.BBB..WWWWWWW.BBB.#',
      '#..W...W..C..W..W..#',
      '#..W...W.....W..W..#',
      '#..C..AA..~..AA.C..#',
      '#.....WW..S..WW....#',
      '#..B..WW.....WW.B..#',
      '#..................#',
      '####################',
    ],
    enemies: [
      [4, 14, 'hive'],
      [15, 14, 'hive'],
      [9, 12, 'mutant'],
      [11, 12, 'hive'],
      [5, 9, 'mutant'],
      [14, 9, 'mutant'],
      [10, 7, 'hive'],
      [6, 5, 'hive'],
      [13, 5, 'mutant'],
      [7, 3, 'mutant'],
      [12, 3, 'hive'],
    ],
    caches: [
      { tx: 1, ty: 1, label: 'Submerged Mod Vault', modReward: 'CRYO' },
      { tx: 18, ty: 6, label: 'Aqueduct Log', isLore: true },
      { tx: 18, ty: 17, label: 'Divers Credit Pack' },
    ],
    pickups: [
      [7, 17, 'ammo'],
      [12, 17, 'medkit'],
      [9, 9, 'ammo'],
      [16, 11, 'medkit'],
      [3, 11, 'credits'],
      [10, 4, 'ammo'],
    ],
    pursuers: [
      [2, 15],
      [17, 15],
      [5, 7],
      [14, 7],
    ],
  },

  // REGION 3: Ashglass Badlands (Escalating Difficulty)
  {
    grid: [
      '#########EGE########',
      '#..FF...^.^.^...FF.#',
      '#.B..C..^.^.^..C.B.#',
      '#..C.F..~.R.~..F.C.#',
      '#..AAA..^.^.^..AAA.#',
      '#.......C...C......#',
      '#..###..FFFFF..###.#',
      '#..#C#...~.~...#C#.#',
      '#..#..C..BBB..C..#.#',
      '#.C...F..B.B..F..C.#',
      '#..BB....~.~....BB.#',
      '#..FF..C.^.^.C..FF.#',
      '#..C.....^.^.....C.#',
      '#..AAA..F...F..AAA.#',
      '#..#....C...C....#.#',
      '#..C..BB.....BB..C.#',
      '#........F.F.......#',
      '#...C.....S.....C..#',
      '#..................#',
      '####################',
    ],
    enemies: [
      [5, 14, 'hound'],
      [14, 14, 'hound'],
      [7, 11, 'gunner'],
      [12, 11, 'gunner'],
      [4, 8, 'hound'],
      [15, 8, 'hound'],
      [9, 6, 'gunner'],
      [12, 5, 'gunner'],
      [3, 4, 'hound'],
      [16, 4, 'hound'],
      [7, 2, 'gunner'],
      [12, 2, 'gunner'],
    ],
    caches: [
      { tx: 1, ty: 10, label: 'Syndicate Armory Crate', modReward: 'VOLT' },
      { tx: 18, ty: 14, label: 'Ashglass Beacon Log', isLore: true },
      { tx: 1, ty: 1, label: 'Basalt Salvage' },
    ],
    pickups: [
      [6, 16, 'ammo'],
      [14, 16, 'medkit'],
      [10, 10, 'medkit'],
      [10, 5, 'ammo'],
      [17, 2, 'credits'],
      [2, 2, 'ammo'],
    ],
    pursuers: [
      [3, 15],
      [16, 15],
      [2, 8],
      [17, 8],
      [10, 12],
    ],
  },

  // REGION 4: Xeno-Spire Quarantine (High Difficulty)
  {
    grid: [
      '#########EGE########',
      '#..XX...^.^.^...XX.#',
      '#.B..C..~.R.~..C.B.#',
      '#..AA...^.^.^...AA.#',
      '#..X..CC..~..CC..X.#',
      '#..##...XXXXX...##.#',
      '#..#..B...C...B..#.#',
      '#..C..X..BBB..X..C.#',
      '#.AA.....B.B....AA.#',
      '#..X..C..~.~..C..X.#',
      '#..BBB...^.^...BBB.#',
      '#....X..C...C..X...#',
      '#.C..AA..XXX..AA.C.#',
      '#..#.....~.~.....#.#',
      '#..#..C..BBB..C..#.#',
      '#..XX....~.~....XX.#',
      '#.AA..C...S...C.AA.#',
      '#...B...........B..#',
      '#..................#',
      '####################',
    ],
    enemies: [
      [4, 14, 'stalker'],
      [15, 14, 'spitter'],
      [9, 12, 'shieldbearer'],
      [5, 10, 'spitter'],
      [14, 10, 'stalker'],
      [10, 7, 'shieldbearer'],
      [3, 6, 'stalker'],
      [16, 6, 'spitter'],
      [6, 4, 'shieldbearer'],
      [13, 4, 'stalker'],
      [9, 3, 'spitter'],
      [12, 2, 'shieldbearer'],
    ],
    caches: [
      { tx: 1, ty: 6, label: 'Quarantine Mod Locker', modReward: 'VOLT' },
      { tx: 18, ty: 1, label: 'Containment Blackbox', isLore: true },
      { tx: 18, ty: 11, label: 'Bio-Lab Credits' },
    ],
    pickups: [
      [7, 17, 'medkit'],
      [13, 17, 'ammo'],
      [10, 9, 'medkit'],
      [10, 4, 'ammo'],
      [2, 13, 'credits'],
      [17, 7, 'ammo'],
    ],
    pursuers: [
      [2, 14],
      [17, 14],
      [5, 6],
      [14, 6],
      [10, 11],
    ],
  },

  // REGION 5: Astral Vault Core (Peak Difficulty + Aether Crown + Astral Archon)
  {
    grid: [
      '#########EGE########',
      '#..ZZ...^.^.^...ZZ.#',
      '#.B.....^.^.^.....B#',
      '#..AA...~.R.~...AA.#',
      '#..Z....^.^.^....Z.#',
      '#...CC..~...~..CC..#',
      '#..BB...ZZZZZ...BB.#',
      '#..B..C...~...C..B.#',
      '#..Z.....^.^.....Z.#',
      '#..C..AA.^.^.AA..C.#',
      '#.....~..^.^..~....#',
      '#.BB..Z...C...Z.BB.#',
      '#..C..~..BBB..~..C.#',
      '#..Z.....B.B.....Z.#',
      '#..AA..C..~..C..AA.#',
      '#.......Z...Z......#',
      '#...C.....S.....C..#',
      '#..B..C.......C..B.#',
      '#..................#',
      '####################',
    ],
    enemies: [
      [10, 4, 'archon'],
      [5, 6, 'warden'],
      [14, 6, 'warden'],
      [4, 10, 'construct'],
      [15, 10, 'construct'],
      [7, 13, 'construct'],
      [12, 13, 'construct'],
      [6, 2, 'warden'],
      [13, 2, 'warden'],
      [9, 8, 'construct'],
    ],
    caches: [
      { tx: 1, ty: 1, label: 'Vault Relic Chest', modReward: 'INCENDIARY' },
      { tx: 18, ty: 1, label: 'Architect Codex', isLore: true },
      { tx: 1, ty: 14, label: 'Royal Reserve Ammo' },
      { tx: 18, ty: 14, label: 'Vault Med Station' },
    ],
    pickups: [
      [6, 16, 'medkit'],
      [14, 16, 'ammo'],
      [3, 9, 'medkit'],
      [16, 9, 'ammo'],
      [3, 4, 'ammo'],
      [16, 4, 'medkit'],
      [10, 11, 'ammo'],
    ],
    pursuers: [
      [2, 15],
      [17, 15],
      [4, 6],
      [15, 6],
      [10, 10],
    ],
  },
];

export function buildRegionMap(regionIndex: number): RegionMapData {
  const def = RAW_MAPS[Math.min(Math.max(regionIndex, 0), RAW_MAPS.length - 1)];
  const height = def.grid.length;
  const width = def.grid[0].length;

  const tiles: TileKind[] = new Array(width * height).fill(0);
  const coverHp = new Float32Array(width * height);
  const elevation = new Float32Array(width * height);
  const hazards: HazardKind[] = new Array(width * height).fill('none');

  let spawnX = width / 2;
  let spawnY = height - 3;
  let relicX = width / 2;
  let relicY = 3.5;
  let gateTileX = Math.floor(width / 2);
  let gateTileY = 0;

  for (let y = 0; y < height; y++) {
    const row = def.grid[y];
    for (let x = 0; x < width; x++) {
      const ch = row[x] || '#';
      const idx = y * width + x;
      switch (ch) {
        case '#':
          tiles[idx] = 1;
          break;
        case 'B':
          tiles[idx] = 2;
          break;
        case 'A':
          tiles[idx] = 3;
          break;
        case 'G':
          tiles[idx] = 4;
          gateTileX = x;
          gateTileY = y;
          break;
        case 'C':
          tiles[idx] = 5;
          coverHp[idx] = 85 + regionIndex * 22;
          break;
        case 'E':
          tiles[idx] = 6;
          break;
        case 'W':
          hazards[idx] = 'water';
          elevation[idx] = -0.06;
          break;
        case 'F':
          hazards[idx] = 'ember';
          break;
        case 'X':
          hazards[idx] = 'acid';
          break;
        case 'Z':
          hazards[idx] = 'shock';
          break;
        case '^':
          elevation[idx] = 0.24;
          break;
        case '~':
          elevation[idx] = 0.12;
          break;
        case 'S':
          spawnX = x + 0.5;
          spawnY = y + 0.5;
          break;
        case 'R':
          relicX = x + 0.5;
          relicY = y + 0.5;
          elevation[idx] = 0.28;
          break;
        default:
          tiles[idx] = 0;
          break;
      }
    }
  }

  return {
    width,
    height,
    tiles,
    coverHp,
    elevation,
    hazards,
    spawnX,
    spawnY,
    spawnAngle: -Math.PI / 2, // Facing North toward the relic & vault gate
    relicX,
    relicY,
    gateTileX,
    gateTileY,
    enemySpawns: def.enemies.map(([tx, ty, species]) => ({ x: tx + 0.5, y: ty + 0.5, species })),
    caches: def.caches.map((c) => ({
      x: c.tx + 0.5,
      y: c.ty + 0.5,
      label: c.label,
      modReward: c.modReward,
      isLore: c.isLore,
    })),
    pickups: def.pickups.map(([tx, ty, kind]) => ({ x: tx + 0.5, y: ty + 0.5, kind })),
    pursuerSpawns: def.pursuers.map(([tx, ty]) => ({ x: tx + 0.5, y: ty + 0.5 })),
  };
}
