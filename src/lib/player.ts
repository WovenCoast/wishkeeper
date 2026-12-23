import type { Ranking } from "./akasha";

/** A player's public in-game profile and showcase, as served by Enka.Network. */
export interface PlayerProfile {
  uid: string;
  nickname: string;
  signature: string;
  /** Asset name of the equipped namecard's art. */
  nameCard?: string;
  /** Asset name of the profile picture. */
  picture?: string;
  level?: number;
  worldLevel?: number;
  achievements?: number;
  maxFriendships?: number;
  abyss?: { floor: number; chamber: number; stars?: number };
  theater?: { act: number; stars?: number };
  stygian?: { difficulty: number; seconds?: number };
  builds: PlayerBuild[];
  /** Bonus texts of every set worn, by set name: 2-piece first, then 4-piece. */
  setEffects?: Record<string, string[]>;
}

export interface PlayerBuild {
  characterId: string;
  level: number;
  constellation: number;
  friendship?: number;
  weapon?: { id: string; level: number; refinement: number };
  talents?: number[];
  stats: BuildStats;
  artifacts: Artifact[];
  /** When the build was last seen, in epoch milliseconds. */
  seenAt: number;
  /** False once the character has left the showcase. */
  inShowcase: boolean;
}

export interface BuildStats {
  hp: number;
  atk: number;
  def: number;
  mastery: number;
  critRate: number;
  critDamage: number;
  recharge: number;
  bonus?: { name: string; value: number };
}

export interface ArtifactStat {
  name: string;
  value: number;
  percent: boolean;
}

export interface Artifact {
  rarity?: number;
  set: string;
  icon: string;
  slot: string;
  level: number;
  mainStat: ArtifactStat;
  substats: ArtifactStat[];
  /** CRIT Rate doubled plus CRIT DMG, from substats only. */
  critValue: number;
}

interface EnkaEquip {
  itemId: number;
  weapon?: { level: number; affixMap?: Record<string, number> };
  reliquary?: { level: number };
  flat?: {
    icon: string;
    rankLevel?: number;
    equipType?: string;
    setId?: number;
    reliquaryMainstat?: { mainPropId: string; statValue: number };
    reliquarySubstats?: { appendPropId: string; statValue: number }[];
  };
}

export interface EnkaAvatar {
  avatarId: number;
  propMap?: Record<string, { val?: string }>;
  talentIdList?: number[];
  fightPropMap?: Record<string, number>;
  skillLevelMap?: Record<string, number>;
  fetterInfo?: { expLevel?: number };
  equipList?: EnkaEquip[];
}

export interface EnkaResponse {
  playerInfo?: Record<string, unknown>;
  avatarInfoList?: EnkaAvatar[];
}

const SLOTS: Record<string, string> = {
  EQUIP_BRACER: "Flower",
  EQUIP_NECKLACE: "Plume",
  EQUIP_SHOES: "Sands",
  EQUIP_RING: "Goblet",
  EQUIP_DRESS: "Circlet",
};

const STATS: Record<string, { name: string; percent: boolean }> = {
  HP: { name: "HP", percent: false },
  HP_PERCENT: { name: "HP", percent: true },
  ATTACK: { name: "ATK", percent: false },
  ATTACK_PERCENT: { name: "ATK", percent: true },
  DEFENSE: { name: "DEF", percent: false },
  DEFENSE_PERCENT: { name: "DEF", percent: true },
  ELEMENT_MASTERY: { name: "Elemental Mastery", percent: false },
  CHARGE_EFFICIENCY: { name: "Energy Recharge", percent: true },
  CRITICAL: { name: "CRIT Rate", percent: true },
  CRITICAL_HURT: { name: "CRIT DMG", percent: true },
  HEAL_ADD: { name: "Healing Bonus", percent: true },
  PHYSICAL_ADD_HURT: { name: "Physical DMG", percent: true },
  FIRE_ADD_HURT: { name: "Pyro DMG", percent: true },
  ELEC_ADD_HURT: { name: "Electro DMG", percent: true },
  WATER_ADD_HURT: { name: "Hydro DMG", percent: true },
  GRASS_ADD_HURT: { name: "Dendro DMG", percent: true },
  WIND_ADD_HURT: { name: "Anemo DMG", percent: true },
  ROCK_ADD_HURT: { name: "Geo DMG", percent: true },
  ICE_ADD_HURT: { name: "Cryo DMG", percent: true },
};

/** Fight property ids for each damage bonus. */
const BONUSES: Record<string, string> = {
  "30": "Physical DMG",
  "40": "Pyro DMG",
  "41": "Electro DMG",
  "42": "Hydro DMG",
  "43": "Dendro DMG",
  "44": "Anemo DMG",
  "45": "Geo DMG",
  "46": "Cryo DMG",
};

function toStat(prop: string, value: number): ArtifactStat {
  const key = prop.replace("FIGHT_PROP_", "");
  return { ...(STATS[key] ?? { name: key, percent: false }), value };
}

function toArtifact({ reliquary, flat }: EnkaEquip, sets: PlayerNames["artifactSets"]): Artifact[] {
  if (!reliquary || !flat?.reliquaryMainstat) return [];
  const substats = (flat.reliquarySubstats ?? []).map((s) => toStat(s.appendPropId, s.statValue));
  const roll = (name: string) => substats.find((s) => s.name === name)?.value ?? 0;
  return [
    {
      set: sets[String(flat.setId)]?.name ?? "Unknown set",
      rarity: flat.rankLevel,
      icon: flat.icon,
      slot: SLOTS[flat.equipType ?? ""] ?? "Artifact",
      // Stored one higher than the game shows.
      level: reliquary.level - 1,
      mainStat: toStat(flat.reliquaryMainstat.mainPropId, flat.reliquaryMainstat.statValue),
      substats,
      critValue: roll("CRIT Rate") * 2 + roll("CRIT DMG"),
    },
  ];
}

function toBuild(avatar: EnkaAvatar, sets: PlayerNames["artifactSets"], now: number): PlayerBuild {
  const prop = avatar.fightPropMap ?? {};
  const equips = avatar.equipList ?? [];
  const weapon = equips.find((e) => e.weapon);
  const talents = Object.values(avatar.skillLevelMap ?? {});
  const [bonusId, bonus] = Object.keys(BONUSES)
    .map((id) => [id, prop[id] ?? 0] as const)
    .reduce((a, b) => (b[1] > a[1] ? b : a));

  return {
    characterId: String(avatar.avatarId),
    level: Number(avatar.propMap?.["4001"]?.val ?? 0),
    constellation: avatar.talentIdList?.length ?? 0,
    friendship: avatar.fetterInfo?.expLevel,
    weapon: weapon?.weapon && {
      id: String(weapon.itemId),
      level: weapon.weapon.level,
      refinement: (Object.values(weapon.weapon.affixMap ?? {})[0] ?? 0) + 1,
    },
    // Characters with alternate skills list more than three, with no way to tell which is which.
    talents: talents.length === 3 ? talents : undefined,
    stats: {
      hp: prop["2000"] ?? 0,
      atk: prop["2001"] ?? 0,
      def: prop["2002"] ?? 0,
      mastery: prop["28"] ?? 0,
      critRate: prop["20"] ?? 0,
      critDamage: prop["22"] ?? 0,
      recharge: prop["23"] ?? 0,
      bonus: bonus > 0 ? { name: BONUSES[bonusId], value: bonus } : undefined,
    },
    artifacts: equips.flatMap((e) => toArtifact(e, sets)),
    seenAt: now,
    inShowcase: true,
  };
}

export interface ArtifactSet {
  name: string;
  effects: string[];
}

/** Names Enka leaves as ids, from the item catalogue. */
export interface PlayerNames {
  artifactSets: Record<string, ArtifactSet>;
  nameCards: Record<string, string>;
  pictures: ProfilePictures;
}

/** Profile picture icons, by picture id and by the character or outfit that unlocks each one. */
export interface ProfilePictures {
  byId: Record<string, string>;
  byCharacter: Record<string, string>;
  byCostume: Record<string, string>;
}

/** Players who haven't changed their picture in years still have it saved as a character or outfit. */
function findPicture(chosen: unknown, pictures: ProfilePictures): string | undefined {
  const { id, avatarId, costumeId } = (chosen ?? {}) as { id?: number; avatarId?: number; costumeId?: number };
  return (
    pictures.byId[String(id)] || pictures.byCostume[String(costumeId)] || pictures.byCharacter[String(avatarId)] || undefined
  );
}

export function toProfile(uid: string, data: EnkaResponse, names: PlayerNames, now: number): PlayerProfile {
  const info = data.playerInfo ?? {};
  // The game leaves out fields that are zero.
  const get = (key: string) => (typeof info[key] === "number" ? info[key] : undefined);
  const floor = get("towerFloorIndex");
  const act = get("theaterActIndex");
  const difficulty = get("stygianIndex");
  const builds = (data.avatarInfoList ?? []).map((a) => toBuild(a, names.artifactSets, now));
  const worn = new Set(builds.flatMap((b) => b.artifacts.map((a) => a.set)));
  return {
    uid,
    nickname: String(info.nickname ?? ""),
    signature: String(info.signature ?? ""),
    nameCard: names.nameCards[String(info.nameCardId)],
    picture: findPicture(info.profilePicture, names.pictures),
    level: get("level"),
    worldLevel: get("worldLevel"),
    achievements: get("finishAchievementNum"),
    maxFriendships: get("fetterCount"),
    abyss: floor ? { floor, chamber: get("towerLevelIndex") ?? 0, stars: get("towerStarIndex") } : undefined,
    theater: act ? { act, stars: get("theaterStarIndex") } : undefined,
    stygian: difficulty ? { difficulty, seconds: get("stygianSeconds") } : undefined,
    builds,
    setEffects: Object.fromEntries(
      Object.values(names.artifactSets).flatMap((s) => (worn.has(s.name) ? [[s.name, s.effects]] : [])),
    ),
  };
}

/** Keeps earlier builds of characters who have left the showcase, so rotating it fills in a roster. */
export function keepOldBuilds(fresh: PlayerProfile, saved: PlayerProfile | undefined): PlayerProfile {
  const current = new Set(fresh.builds.map((b) => b.characterId));
  const old = (saved?.builds ?? []).filter((b) => !current.has(b.characterId));
  return {
    ...fresh,
    builds: [...fresh.builds, ...old.map((b) => ({ ...b, inShowcase: false }))],
    setEffects: { ...saved?.setEffects, ...fresh.setEffects },
  };
}

/** Counts set pieces, leaving out singles since they give no bonus. */
export function setPieces(artifacts: Artifact[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const a of artifacts) counts.set(a.set, (counts.get(a.set) ?? 0) + 1);
  return [...counts].flatMap(([name, count]) => (count >= 2 ? [{ name, count }] : []));
}

export function totalCritValue(artifacts: Artifact[]): number {
  return artifacts.reduce((sum, a) => sum + a.critValue, 0);
}

/** The build with the best Akasha standing, or without rankings, the most crit value. */
export function bestBuild(builds: PlayerBuild[], rankings: Ranking[] = []): PlayerBuild | undefined {
  // Rankings are stored best first.
  for (const r of rankings) {
    const ranked = builds.find((b) => b.characterId === r.characterId);
    if (ranked) return ranked;
  }
  return builds.reduce<PlayerBuild | undefined>(
    (best, b) => (best && totalCritValue(best.artifacts) >= totalCritValue(b.artifacts) ? best : b),
    undefined,
  );
}
