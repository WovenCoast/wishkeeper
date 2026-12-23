import { describe, expect, it } from "vitest";
import { bestBuild, keepOldBuilds, setPieces, toProfile, type EnkaAvatar } from "./player";

const artifact = (equipType: string, setId: number, crit: number, critDmg: number) => ({
  itemId: 1,
  reliquary: { level: 21 },
  flat: {
    icon: "UI_RelicIcon_15006_4",
    equipType,
    setId,
    reliquaryMainstat: { mainPropId: "FIGHT_PROP_HP", statValue: 4780 },
    reliquarySubstats: [
      { appendPropId: "FIGHT_PROP_CRITICAL", statValue: crit },
      { appendPropId: "FIGHT_PROP_CRITICAL_HURT", statValue: critDmg },
    ],
  },
});

const huTao: EnkaAvatar = {
  avatarId: 10000046,
  propMap: { "4001": { val: "90" } },
  talentIdList: [1, 2],
  fightPropMap: { "2000": 30000, "20": 0.7, "40": 0.6, "46": 0.1 },
  skillLevelMap: { "1": 10, "2": 9, "3": 8 },
  equipList: [
    { itemId: 13501, weapon: { level: 90, affixMap: { "113501": 0 } } },
    artifact("EQUIP_BRACER", 15006, 7.4, 36.5),
    artifact("EQUIP_NECKLACE", 15006, 10, 20),
    artifact("EQUIP_SHOES", 15001, 0, 0),
  ],
};
const names = {
  artifactSets: {
    "15006": { name: "Crimson Witch of Flames", effects: ["Pyro DMG Bonus +15%", "More"] },
    "15001": { name: "Gladiator's Finale", effects: ["ATK +18%"] },
    "15002": { name: "Not worn", effects: [] },
  },
  nameCards: { "210005": "UI_NameCardPic_Diluc_P" },
  pictures: {
    byId: { "1600": "Diluc", "1601": "DilucOutfit", "900004": "" },
    byCharacter: { "10000016": "Diluc" },
    byCostume: { "201601": "DilucOutfit" },
  },
};

describe("player profiles", () => {
  it("finds the profile picture in both ways it can be saved", () => {
    const picture = (profilePicture?: object) => toProfile("1", { playerInfo: { profilePicture } }, names, 5).picture;
    expect(picture({ id: 1601 })).toBe("DilucOutfit");
    expect(picture({ avatarId: 10000016 })).toBe("Diluc");
    expect(picture({ avatarId: 10000016, costumeId: 201601 })).toBe("DilucOutfit");
    // Custom pictures have no icon.
    expect(picture({ id: 900004 })).toBeUndefined();
    expect(picture()).toBeUndefined();
  });

  it("reads builds, artifacts and crit value", () => {
    const profile = toProfile(
      "600000001",
      { playerInfo: { nickname: "A", level: 60, nameCardId: 210005, theaterActIndex: 10 }, avatarInfoList: [huTao] },
      names,
      5,
    );
    expect(profile).toMatchObject({ nickname: "A", level: 60, theater: { act: 10 }, nameCard: "UI_NameCardPic_Diluc_P" });
    expect(profile.abyss).toBeUndefined();
    expect(Object.keys(profile.setEffects!).sort()).toEqual(["Crimson Witch of Flames", "Gladiator's Finale"]);

    const [build] = profile.builds;
    expect(build).toMatchObject({
      level: 90,
      constellation: 2,
      talents: [10, 9, 8],
      weapon: { id: "13501", refinement: 1 },
      stats: { hp: 30000, critRate: 0.7, bonus: { name: "Pyro DMG", value: 0.6 } },
    });
    expect(build.artifacts[0]).toMatchObject({ slot: "Flower", level: 20, mainStat: { name: "HP", value: 4780 } });
    expect(build.artifacts[0].critValue).toBeCloseTo(51.3);
    expect(setPieces(build.artifacts)).toEqual([{ name: "Crimson Witch of Flames", count: 2 }]);
  });

  it("picks the best build by rank, then by crit value", () => {
    const { builds } = toProfile("600000001", { avatarInfoList: [{ avatarId: 10000037 }, huTao] }, names, 1);
    expect(bestBuild(builds)?.characterId).toBe("10000046");
    const ranking = { characterId: "10000037", name: "Ganyu", category: "", damage: 1, position: 1, outOf: 100 };
    expect(bestBuild(builds, [{ ...ranking, characterId: "1" }, ranking])?.characterId).toBe("10000037");
    expect(bestBuild([])).toBeUndefined();
  });

  it("handles a private showcase", () => {
    expect(toProfile("600000001", { playerInfo: { nickname: "A" } }, names, 5).builds).toEqual([]);
  });

  it("keeps builds that left the showcase", () => {
    const before = toProfile("600000001", { avatarInfoList: [huTao, { avatarId: 10000037 }] }, names, 1);
    const after = toProfile("600000001", { avatarInfoList: [{ avatarId: 10000037 }] }, names, 2);
    expect(keepOldBuilds(after, before).setEffects).toHaveProperty("Gladiator's Finale");
    expect(keepOldBuilds(after, before).builds.map((b) => [b.characterId, b.seenAt, b.inShowcase])).toEqual([
      ["10000037", 2, true],
      ["10000046", 1, false],
    ]);
  });
});
