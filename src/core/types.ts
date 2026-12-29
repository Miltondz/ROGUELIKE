// ============================================================
// ASHEN KINGDOMS — shared types & enums
// ============================================================

export enum Terrain {
  Forest = 'FOREST',
  Mountain = 'MOUNTAIN',
  Swamp = 'SWAMP',
  Road = 'ROAD',
  Settlement = 'SETTLEMENT',
}

export enum FogState {
  Unknown = 'UNKNOWN',
  Revealed = 'REVEALED',
  Discovered = 'DISCOVERED',
}

export enum Biome {
  Forest = 'FOREST',
  Mountain = 'MOUNTAIN',
  Swamp = 'SWAMP',
}

export enum POIType {
  AbandonedCamp = 'ABANDONED_CAMP',
  AncientShrine = 'ANCIENT_SHRINE',
  MonsterDen = 'MONSTER_DEN',
  ForgottenTower = 'FORGOTTEN_TOWER',
  AncientTemple = 'ANCIENT_TEMPLE',
  BrokenCaravan = 'BROKEN_CARAVAN',
  StrangePortal = 'STRANGE_PORTAL',
}

export type ContractId = 'HOLLOW_SHRINE' | 'BONE_STAG' | 'LOST_CARTOGRAPHER';

export enum ClueType {
  Smoke = 'SMOKE',
  BirdCircles = 'BIRD_CIRCLES',
  StrangeLight = 'STRANGE_LIGHT',
  BrokenTrees = 'BROKEN_TREES',
}

export enum EnemyType {
  BoneStalker = 'BONE_STALKER',
  Wraith = 'WRAITH',
  Cultist = 'CULTIST',
  Warden = 'WARDEN',
}

export enum ArtifactId {
  HollowLantern = 'HOLLOW_LANTERN',
  MossCrown = 'MOSS_CROWN',
  CrownOfAsh = 'CROWN_OF_ASH',
  BlindCompass = 'BLIND_COMPASS',
  BoneHeart = 'BONE_HEART',
  CartographersLens = 'CARTOGRAPHERS_LENS',
  AshenBell = 'ASHEN_BELL',
  MireBoots = 'MIRE_BOOTS',
  TatteredMap = 'TATTERED_MAP',
  IronRosary = 'IRON_ROSARY',
  EmberFlint = 'EMBER_FLINT',
  WardensEye = 'WARDENS_EYE',
  GlassDagger = 'GLASS_DAGGER',
  SaltVial = 'SALT_VIAL',
  HearthEmber = 'HEARTH_EMBER',
  StagAntler = 'STAG_ANTLER',
  QuietCloak = 'QUIET_CLOAK',
  MirrorOfDust = 'MIRROR_OF_DUST',
  ShrineVessel = 'SHRINE_VESSEL',
  CrownOfSilence = 'CROWN_OF_SILENCE',
}

export enum ArtifactRarity {
  Common = 'COMMON',
  Rare = 'RARE',
  Legendary = 'LEGENDARY',
}

export enum AwakeningPhase {
  Silence = 'SILENCE',
  Stirring = 'STIRRING',
  TheHunt = 'THE_HUNT',
  Eclipse = 'ECLIPSE',
  WardenAwakens = 'WARDEN_AWAKENS',
}

export type ResourceType = 'HERB' | 'ORE' | 'RELIC';

export interface Tile {
  x: number;
  y: number;
  terrain: Terrain;
  explored: FogState;
  visible: boolean;
  danger: number;
  biome: Biome;
  resource?: Resource;
  poiId?: string;
  clueId?: string;
}

export interface Resource {
  type: ResourceType;
  taken: boolean;
}

export type POIState = 'UNDISCOVERED' | 'DISCOVERED' | 'RESOLVED';

export interface PointOfInterest {
  id: string;
  type: POIType;
  x: number;
  y: number;
  state: POIState;
  name: string;
  description: string;
  resolved: boolean;
  /** Artifact granted by a tower or shrine interaction. */
  rewardArtifact?: ArtifactId;
}

export interface Clue {
  id: string;
  type: ClueType;
  x: number;
  y: number;
  text: string;
  discovered: boolean;
  pointsToPoi?: string;
}

export type EnemyState = 'IDLE' | 'HUNTING' | 'ENGAGED';

export type EnemyIntentAction = 'MOVE' | 'ATTACK' | 'RANGED' | 'CHARGE';

export interface EnemyIntent {
  action: EnemyIntentAction;
  targetX?: number;
  targetY?: number;
  damage?: number;
}

export interface Enemy {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  attack: number;
  state: EnemyState;
  intent?: EnemyIntent;
  defending: boolean;
  guardingDen?: string; // MonsterDen poi id this enemy guards
  /** True for contract bounty targets (e.g. Bone Stag). */
  isContractTarget?: boolean;
  burnTurns?: number;
  stunTurns?: number;
}

export interface InventoryItem {
  id: string;
  kind: 'ARTIFACT' | 'FRAGMENT' | 'RESOURCE';
  name: string;
  artifactId?: ArtifactId;
  resourceType?: ResourceType;
}

export interface Player {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  magic: number;
  mana: number;
  maxMana: number;
  defending: boolean;
  artifacts: ArtifactId[]; // equipped (max 3)
  inventory: InventoryItem[]; // collected this run (unsecured until extraction)
  hasFragment: boolean;
  turnsOutside: number;
  swampSteps?: number;
  firstPoiUsed?: boolean;
  shrineVesselUsed?: boolean;
  movedLastTurn?: boolean;
  wardenDelay?: number;
}

export interface ExpeditionInfo {
  id: string;
  name: string;
  contract: string;
  objective: string;
  contractId?: ContractId;
  contractBonus?: number;
  seed: number;
  startX: number;
  startY: number;
  templeX: number;
  templeY: number;
  discoveredPois: number;
  totalPois: number;
  defeatedEnemies: number;
  cluesFound: number;
  awakenedAtExtract: number;
}

export interface GameState {
  seed: number;
  width: number;
  height: number;
  tiles: Tile[]; // length width*height, indexed y*width+x
  player: Player;
  enemies: Enemy[];
  pois: PointOfInterest[];
  clues: Clue[];
  awakening: number;
  turn: number;
  expedition: ExpeditionInfo;
}

// ---- Persistent (saved) data ----
export interface SettlementUpgrades {
  cartographer: number; // 0..3  -> +vision
  forge: number; // 0..3 -> +maxHp/+attack
  shrine: number; // 0..3 -> +maxMana/+magic
}

export interface PermanentDiscoveries {
  poiTypes: POIType[];
  enemyTypes: EnemyType[];
  clues: ClueType[];
  biomes: Biome[];
  artifacts: ArtifactId[];
}

export interface SaveData {
  version: number;
  seed: number;
  ash: number;
  upgrades: SettlementUpgrades;
  unlockedArtifacts: ArtifactId[];
  equipped: ArtifactId[];
  discoveries: PermanentDiscoveries;
  expeditionsCompleted: number;
  totalAshEarned: number;
  fragments: number;
  /** Archived clues survive death and later expeditions. */
  fieldNotes: Clue[];
}

// ---- High-level app state ----
export type AppMode =
  | 'TITLE'
  | 'SETTLEMENT'
  | 'EXPEDITION'
  | 'RESULT';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ExpeditionResult {
  success: boolean;
  ashGained: number;
  fragment: boolean;
  artifactsSecured: ArtifactId[];
  artifactsLost: ArtifactId[];
  resourcesSecured: number;
  resourcesLost: number;
  knowledgeKept: boolean;
  message: string;
}
