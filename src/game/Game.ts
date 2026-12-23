import { battleWarlord } from '../../shared/fieldbattle';
import * as THREE from 'three';
import { Palette } from '../render/Palette';
import { InkPost, type PostPass } from '../render/InkPost';
import type { GpuSetup } from '../render/gpu';
import { Sky } from '../render/Sky';
import { Grass } from '../render/Grass';
import { World } from '../world/World';
import { BODY_FILES, preloadBody } from '../characters/RiggedBody';
import { QUAD_FILES, preloadQuad } from '../characters/QuadBody';
import { RAVEN_FILE } from '../characters/CrowModel';
import { PROP_FILES } from '../world/ModelProps';
import { NATURE_FILE } from '../world/NatureModels';
import { modelRequested, modelUrl } from '../core/gltf';
import { prefetchIdle, setModelWarmer, settleLoads } from '../core/modelLoads';
import { NPC_MODELS } from '../../shared/protocol';
import { VehicleManager } from '../vehicles/VehicleManager';
import { Vehicle, type VehiclePose } from '../vehicles/Vehicle';
import { isMount } from '../vehicles/VehicleModels';
import { MOUNTED, MOUNTED_SWING, canFightFrom, chargeBonus } from '../../shared/mounted';
import { createZoneMaterials, type ZoneMaterials } from '../world/zones/kit';
import { zoneById, type ZoneDef } from '../../shared/zones';
import { CITIES, VILLAGES, PLAY_RADIUS, ROAD_HALF_WIDTH, ROADS, roadDistance, setTerrainZone, terrainHeight, terrainNormal, ZoneId, YALA } from '../../shared/terrain';
import { SafeTrail, StuckWatch, spiral } from '../../shared/stuck';
import { Effects } from '../combat/Effects';
import { Arrows, type ImpactInfo } from '../combat/Arrows';
import { Loot } from '../combat/Loot';
import { EnemyManager } from '../ai/EnemyManager';
import { GAME_MODES, MODE_NAMES, Siege, quietMode, type GameMode } from './Siege';
import { Player, BASE_STATS, type FireRequest, type PlayerStats } from '../player/Player';
import { perksFor, HEROES } from '../../shared/heroes';
import { Inventory } from './Inventory';
import { inventoryScreen } from '../ui/InventoryPanel';
import { applyUiScale } from '../ui/screenScale';
import { journalScreen, type JournalEntry } from '../ui/JournalPanel';
import { ITEMS, rollLoot } from '../../shared/items';
import { ULT_KILLS, type AbilityId } from '../../shared/abilities';

/** What the Scribe's merchant sells at reclaimed banners. */
const SHOP_STOCK = ['herb', 'vial', 'tea', 'bow-dunu', 'bow-swift', 'quiver-lacquer', 'charm-lotus', 'charm-feather', 'bow-colossus', 'charm-elephant'];
import { CameraRig } from '../player/CameraRig';
import { Input, keyLabel, PAD_GLYPHS, type Action } from '../core/Input';
import { GyroReader, steamInputOwnsPad } from '../core/Gyro';
import { drawRumble } from '../../shared/gyro';
import { ArrowCamState, arrowCamWorthy, followPose, impactPose } from '../../shared/arrowcam';
import type { ArrowHandle } from '../combat/Arrows';
import { resolvePadStyle, styleGlyph } from '../core/padGlyphs';
import { GameAudio } from '../audio/Audio';
import { Hud } from '../ui/Hud';
import { Menu, type SaveConflictView, type SaveCopyView, type TroubleActions } from '../ui/Menu';
import { NetClient } from '../net/NetClient';
import { RemotePlayer } from '../net/RemotePlayer';
import { paceFrame, resolutionThresholds } from '../../shared/deck';
import { fontsFor } from '../ui/fonts';
import { HeroModel, characterStyle } from '../characters/HeroModel';
import { YakshaModel, yakshaStyle } from '../characters/YakshaModel';
import { detectedGpu } from '../render/detectGpu';
import { gpuProfile } from '../../shared/gpuTier';
import { FEATURES, toIntroduce, unlocked as unlockedAt, type Feature } from '../../shared/onboarding';
import { PropCull } from '../render/PropCull';
import { LOD } from '../render/Lod';
import { saveSettings, holdSettings, DEFAULT_SETTINGS, QUALITY_PRESETS, SEASON_SETTINGS, type Settings } from './Settings';
import { DYN_SCALE_FLOOR, LagWatch, internalScale, nextLighter, stepsToFix } from '../../shared/lagguard';
import { setLanguage, language, t, LANGUAGES, onLanguageLoaded, translateTree } from '../i18n';
import { h } from '../ui/dom';
import type { LifeStat } from '../../shared/achievements';
import { Telemetry } from '../platform/Telemetry';
import { CrashGuard } from '../platform/CrashGuard';
import { mirrorNow } from '../platform/StorageMirror';
import { LevelFlow, type LevelRunState } from './LevelFlow';
import { LevelCard } from '../ui/LevelCard';
import { Seals } from './Seals';
import { claimDaily, localDay, parseDaily } from '../../shared/daily';
import { CHAPTERS as STORY_CHAPTERS, chapterPercent } from '../../shared/story';
import { SYSTEM_NAMES } from '../../shared/crashguard';
import { Trailer } from './Trailer';
import { TrialRunner } from './Trial';
import { Outposts } from './Outposts';
import { Civilians } from './Civilians';
import { Stealth } from './Stealth';
import { Pets } from './Pets';
import { Contracts } from './Contracts';
import { Hints } from './Hints';
import { Allies } from './Allies';
import { Tactics } from './Tactics';
import { Notoriety } from './Notoriety';
import { Ziplines } from './Ziplines';
import { Chases } from './Chases';
import { Harbour } from './Harbour';
import { Atmosphere } from '../render/Atmosphere';
import { Restoration } from './Restoration';
import { PETS, PET_GO } from '../../shared/pets';
import { nearestNode, civilianLook } from '../../shared/civilians';
import { Wanted } from './Wanted';
import { Duel } from './Duel';
import { Crowd } from './Crowd';
import { crowdSize } from '../../shared/crowd';
import { trafficCount } from '../../shared/traffic';
import { MONK_ROBES, Traffic } from './Traffic';
import { CROWD_AUDIO, cheerLevel, falloff, murmurLevel, nextIn } from '../../shared/crowdaudio';
import { VillageLife } from './VillageLife';
import { TownLife } from './TownLife';
import { FieldBattle } from './FieldBattle';
import { Spectators } from './Spectators';
import { FestivalCrowd } from './FestivalCrowd';
import { Militia } from './Militia';
import { Regulars } from './Regulars';
import { dayIndex, ROUTINE } from '../../shared/civilians';
import { militiaCount } from '../../shared/militia';
import { COMMAND, nextOrder, siegeVolunteers } from '../../shared/command';
import { festivalCrowdSize } from '../../shared/festivalcrowd';
import { SPECTATE, arcSpots, ringSpots } from '../../shared/spectators';
import { DEMO } from '../platform/edition';
import { DEMO_LAST_CHAPTER, demoAllows } from '../../shared/demo';
import { TouchControls, TOUCH_GLYPHS } from '../ui/TouchControls';
import { duelMarks, rankFor } from '../../shared/duel';
import { Bounties } from './Bounties';
import { Warbands } from './Warbands';
import { Captives } from './Captives';
import { Forts } from './Forts';
import { Trades } from './Trades';
import { FORT, fortId } from '../../shared/forts';
import { Props } from './Props';
import { slopePlaces, type Place } from '../../shared/props';
import { Villagers } from './Villagers';
import { band as huntBand, disguiseSeed, killValue, DOUBLES, KILL_HOWS, REVEAL_DISTANCE, WANTED_POINTS, WANTED_RESPAWN, type KillHow } from '../../shared/wanted';
import { NOTORIETY } from '../../shared/notoriety';
import { Voice } from '../audio/Voice';
import type { BarkKey, VoiceKind } from '../../shared/barks';
import { lineSeconds, speakerVoice } from '../../shared/voices';
import { NARRATOR } from '../../shared/casting';
import { surfaceAt } from '../../shared/soundscape';
import { fortune, worldState, type CityFate } from '../../shared/consequences';
import { ENDINGS, endingFor, endingScene } from '../../shared/endings';
import { Tales } from './Tales';
import { TRICKS, LONG_SHOT, PIN_REACH, SPLIT_FAN, STRONG_DRAW, TIER_NAMES, WIND_SHOT, focusMul, tierCrossed, trickById, type Trick } from '../../shared/trickshots';
import { ARENA_TEXT, WEAK_TEXT, arenaFor, phaseOf, setPieceFor, weakPointFor } from '../../shared/setpiece';
import { MASKS } from '../../shared/masks';
import { Thrown, type ThrownInfo } from '../combat/Thrown';
import { AIState, type Yaksha } from '../ai/Yaksha';
import { hitFeel, rumbleSchedule, type RumblePattern } from '../../shared/feel';
import { NEUTRAL, gradeFor, mixGrade, valleyStrength, valleyTop, type Grade } from '../../shared/grade';
import { WEAPONS, WEAPON_ORDER, inSwing, unlockedWeapons, weaponDamage, type Swing, type WeaponDef, type WeaponId } from '../../shared/weapons';
import { MAX_EVENT_DMG } from '../../shared/protocol';
import type { GameContext, TargetInfo } from './context';
import { INKS, type InkId } from '../../shared/inks';
import { arrowDamage, ARROW_GRAVITY, BASE_CRIT, MAX_HIT, EnemyKind, ENEMIES, WAVES_PER_SITE, PLAYER_MAX_HEALTH } from '../../shared/rules';
import type { GameEvent, PlayerLook, WorldSnapshot, PeerInfo, FxKind } from '../../shared/protocol';
import { Powers } from '../combat/Powers';
import { Weather } from './Weather';
import { Story } from './Story';
import { Progression } from './Progression';
import { buildSkillsPanel } from '../ui/SkillsPanel';
import { XP } from '../../shared/skills';
import { rollMaterials } from '../../shared/crafting';
import { Challenges } from './Challenges';
import { LiveEvents } from './LiveEvents';
import { fetchFeatured, submitPhoto } from '../net/Photos';
import { chooseServer, configuredServers, playerRegion } from '../net/Servers';
import { newInstallId } from '../../shared/telemetry';
import { SCRIBES_TEST, SCRIBE_SEAL } from '../../shared/remix';
import { buildEventsPanel } from '../ui/EventsPanel';
import { Profile } from './Profile';
import { buildCodexPanel } from '../ui/CodexPanel';
import { placeId } from '../../shared/codex';
import { BoonPicker } from '../ui/BoonPicker';
import type { RoomListing } from '../../shared/protocol';
import { War } from './War';
import { Replay } from './Replay';
import { Editor } from './Editor';
import { buildProps } from '../world/CustomProps';
import { StreamMode } from './StreamMode';
import { native, type SteamJoin } from '../platform/Native';
import { TimelineFeed, timelineMode, type TimelineMoment } from '../../shared/timeline';
import { RULES, ruleOr, type Rules } from '../../shared/ruleset';
import { updateBridge, whatsNewOnStart, type UpdateStatus } from '../platform/Updates';
import { dofFocus, lightFx, shaftStrength } from '../../shared/lighting';
import { GROUND_DETAIL, WEATHERING } from '../../shared/ground';
import { charLook, loadHdPack, lookUniforms, setRampStyle, textureSharpness, weathering } from '../render/Materials';
import { LOOK_PARAMS, animeWashFor, groundFor, inkWashFor, isLook } from '../../shared/look';
import { CloudSaves, type SaveConflict } from '../platform/CloudSaves';
import { freeSlot } from '../../shared/savesync';
import { steamApiName, steamStatName, STEAM_STATS } from '../../shared/steam';
import { cleanChannel, type StreamEffect } from '../../shared/twitch';
import type { WeatherKind } from '../../shared/weather';
import type { MapDef } from '../../shared/maps';
import { PVP_DAMAGE, RESPAWN_TIME, TEAM_NAMES, owner as siteOwner } from '../../shared/war';
import { CURSES, applyRunMods, curseEffects, rollBoons, scoreMultiplier, type CurseDef } from '../../shared/modifiers';
import { buildChallengesPanel } from '../ui/ChallengesPanel';
import { submitScore } from '../net/Leaderboard';
import type { BoardId } from '../../shared/challenges';
import { heroById } from '../../shared/heroes';
import { CutscenePlayer } from './Cutscene';
import { cutsceneAllowed, type Cue } from '../../shared/cinema';
import { CHAPTERS, NEW_STORY, storyComplete, type Chapter, type Cutscene } from '../../shared/story';
import { briefingScene, championClaimedScene, championScene, checkpointScene, cinematize, flyoverScene, missionDoneScene, missionStartScene, recapScene, stepTarget, victoryScene, villainScene, wardenRevealScene } from '../../shared/scenes';
import { COMBO_WINDOW, REACTIONS, type ReactionDef } from '../../shared/reactions';
import { WEATHER } from '../../shared/weather';
import { isFestival, NOT_FESTIVALS } from '../../shared/festivals';
import { SNOW_COVER } from '../render/Snow';
import { WINTER, AUTUMN, SPRING, climateOf, driftFor, seasonDef, seasonState, snowCover, type Season } from '../../shared/seasons';
import { Missions } from './Missions';
import { Attract } from './Attract';
import { Intro, introSeen, markIntroSeen } from './Intro';
import { Ending } from './Ending';
import { ENDING_THEME } from '../../shared/elaudio';
import { EndCredits } from '../ui/EndCredits';
import { VideoPlayer, type VideoId } from '../ui/VideoPlayer';
import { CinematicOverlay } from '../ui/Cinematic';
import { Social } from '../ui/Social';
import { LoadingScreen } from '../ui/LoadingScreen';
import { PhotoMode } from './PhotoMode';
import { ColossusEvent, SEAL_ID } from './ColossusEvent';
import { Festivals, PERAHERA_TARGET } from './Festivals';
import { Pilgrimage } from './Pilgrimage';
import { Archery } from './Archery';
import { Shrines } from './Shrines';
import { Champions } from './Champions';
import { Crafts } from './Crafts';
import { Hunting } from './Hunting';
import { Taming } from './Taming';
import { Territory } from './Territory';
import { Rebuilding } from './Rebuilding';
import { Stronghold } from './Stronghold';
import { Husbandry } from './Husbandry';
import { Tournament } from './Tournament';
import { FortRaid } from './FortRaid';
import { BITE, isGearId, mountArmour, mountNerve, mountStats } from '../../shared/breeding';
import { RECRUIT } from '../../shared/stronghold';
import { GUNS, RANGED, gunVelocity, isGunTag, isRanged } from '../../shared/firearms';
import { gatheringHost } from '../../shared/command';
import { Ascension } from './Ascension';
import { Vault } from './Vault';
import { Trading } from './Trading';
import { GuildHall } from './GuildHall';
import { PhotoContest } from './PhotoContest';
import { Disasters } from './Disasters';
import { dayIndex as calendarDay, weekIndex } from '../../shared/challenges';
import { Scrolls } from './Scrolls';
import { Gauntlet } from './Gauntlet';
import { Tower } from './Tower';
import { Rival } from './Rival';
import { SideStories } from './SideStories';
import { LorePages } from './LorePages';
import { Home } from './Home';
import { Economy } from './Economy';
import { dayPhase } from '../../shared/routines';
import { WorldEvents } from './WorldEvents';
import { Reputation } from './Reputation';
import { BossRaid } from './BossRaid';
import { Clans } from './Clans';
import { SeasonPass } from './SeasonPass';
import { HOME } from '../../shared/home';
import { ChoicePanel } from '../ui/ChoicePanel';
import { choiceEffects, choiceFor } from '../../shared/choices';
import { SIDE_ABILITY_BONUS } from '../../shared/sidestories';
import { ALLIES } from './Allies';
import { RIVAL, RIVAL_LOOK, rivalStats } from '../../shared/rival';
import { MASTERY_MAX, MASTERY_TRACKS, inkTrack, masteryEffects, type MasteryId } from '../../shared/mastery';
import { SCROLLS, RULE_TEXT } from '../../shared/scrolls';
import { ZONES } from '../../shared/zones';
import { ARCHERY } from '../../shared/archery';
import { Wildlife } from '../world/Wildlife';
import { SigilOverlay } from '../ui/SigilOverlay';
import { PHASE_LINES } from '../ai/Boss';
import { Tutorial, type TutorialStats } from './Tutorial';
import { readSlot, writeSlot, deleteSlot, restoredSlots, checkSlots, exportSaves, importSaves, allSlots, completion, formatPlayTime, type SaveData, type ZoneProgress } from './SaveGame';
import { buildMapBase, mapScreen, type MapMarker, type MapScreenHandle } from '../ui/MapView';
import { WHEEL_SLOTS } from '../../shared/emotes';
import { MISSIONS, type MissionDef, type NpcDef } from '../../shared/missions';
import { clamp, damp, smoothstep, TAU } from '../core/math';

type State = 'title' | 'playing' | 'paused' | 'ended';

const ARROW_COLORS = [0x0b0b0b, 0xe0102f, 0x1e3bd6, 0x5a3fd6];
const WEAPON_GRANTS_KEY = 'helarrow.weapons.v1';

function readWeaponGrants(): WeaponId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(WEAPON_GRANTS_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is WeaponId => typeof x === 'string' && x in WEAPONS) : [];
  } catch {
    return [];
  }
}

/**
 * Top-level orchestrator. Owns the renderer and every system, implements
 * the GameContext services and routes gameplay through the network when
 * playing online (README §14).
 */
/** The longest a land's loading screen waits for its models (then the figures built in code stand in). */
const LAND_MODEL_WAIT_MS = 15000;

export class Game implements GameContext {
  readonly scene = new THREE.Scene();
  readonly palette = new Palette();
  world: World;
  zone: ZoneDef = zoneById(ZoneId.Meadows);
  private readonly zoneMats: ZoneMaterials;
  readonly effects = new Effects();
  readonly audio = new GameAudio();
  readonly renderer: THREE.WebGLRenderer;
  private readonly post: PostPass;
  /** Rendering through WebGPURenderer (F48): the opt-in renderer, with simpler sky, grass and snow. */
  readonly gpu: boolean;
  private readonly sky: Sky;
  private readonly grass: Grass;
  private readonly cam: CameraRig;
  private readonly input: Input;
  /** On-screen touch controls (F47). */
  private readonly touch: TouchControls;
  private readonly hud: Hud;
  private readonly menu: Menu;
  private readonly arrows: Arrows;
  private readonly loot = new Loot();
  readonly vehicles: VehicleManager;
  readonly inventory = new Inventory();
  ultCharge = 0;
  powers!: Powers;
  missions!: Missions;
  readonly attract: Attract;
  intro: Intro | null = null;
  /** The ending (END), while it plays. */
  ending: Ending | null = null;
  private readonly endCredits: EndCredits;
  private readonly overlay: CinematicOverlay;
  private titleFade = 0;
  private readonly social: Social;
  private chatHintShown = false;
  readonly tutStats: TutorialStats = { fired: 0, perfect: 0, inkFired: 0, kills: 0, casts: 0, items: 0, mapOpened: 0, talked: 0 };
  tutorial!: Tutorial;
  weather!: Weather;
  /** 0..1: how far underground the light has dropped (caves). */
  private underground = 0;
  private inPool = false;
  /** Night from the day/night clock alone (photo mode's own sky does not count). */
  private clockNight = 0;
  private caveName: string | null = null;
  readonly progression = new Progression();
  readonly challenges = new Challenges();
  /** Live events on real-world dates (L1). */
  readonly liveEvents = new LiveEvents({
    toast: (text) => this.hud?.toast(text),
    banner: (title, sub) => { this.hud?.showBanner(title, sub, 4); this.audio?.victory(); },
    reward: (shards) => this.inventory?.addShards(shards),
  });
  readonly profile = new Profile();
  /** Weapon and ink mastery bonuses (F25), and the weapon or ink that last struck each Yaksha. */
  mastery = masteryEffects(this.profile.mastery);
  private readonly lastStrike = new Map<number, MasteryId[]>();
  private discoverT = 0;
  private colossusCounted = false;
  private lastMoves = { wallRuns: 0, rolls: 0 };
  /** Endless Siege boons picked this run (README §6.4). */
  private runBoons: string[] = [];
  private boons!: BoonPicker;
  private choicePanel!: ChoicePanel;
  private cursesSeen = 0;
  /** Banner War controller while the mode is 'war' (README §14.9). */
  private war: War | null = null;
  /** Kill-cam recorder and player (README §16.4). */
  private readonly replay = new Replay();
  editor!: Editor;
  /** The custom map being played (README §17). */
  customMap: MapDef | null = null;
  stream!: StreamMode;
  /** Weather forced by a stream poll until a time. */
  private streamWeather: { kind: WeatherKind; until: number } | null = null;
  private wasDowned = false;
  /** Steam game recording markers (W6); null outside the desktop build. */
  private timeline: TimelineFeed | null = null;
  private timelineDowned = false;
  /** Joined as a spectator: invisible, invulnerable, watching. */
  spectating = false;
  /** Spectate target index among living allies. */
  private watchIndex = 0;
  private warTeamSeen = -1;
  private warEnded = false;
  /** Wanted (hide-and-hunt PvP) controller while the mode is 'wanted' (README §14.9b). */
  private wanted: Wanted | null = null;
  /** Archery Duel / Yabusame Race controller while the mode is 'duel' or 'race' (F44). */
  private duel: Duel | null = null;
  private duelEnded = false;
  private duelHelloT = 0;
  private huntEnded = false;
  private huntDoublesKey = '';
  private movesSeen = 0;
  private driveAcc = 0;
  private xpPending = 0;
  private xpFlushT = 0;
  story!: Story;
  cutscene!: CutscenePlayer;
  private dialogOpen = false;
  /** Cinematic slow motion on wave-ending and boss kills. */
  private slowMoT = 0;
  /** A zone is being built behind the loading screen. */
  loading = false;
  /** Tests and tools: switch zones synchronously (no loading screen). `?syncload` sets it. */
  syncZoneLoads = new URLSearchParams(location.search).has('syncload');
  private readonly loadingScreen: LoadingScreen;
  photo!: PhotoMode;
  colossus!: ColossusEvent;
  festivals!: Festivals;
  /** Sri Pada's night pilgrimage and the sunrise at the summit (I12). */
  private readonly pilgrimage = new Pilgrimage();
  /** This dive has already reached the Trincomalee wreck (I14). */
  private wreckFound = false;
  private wildlife: Wildlife | null = null;
  /** Seconds until the colossus incursion after the first reclaimed banner. */
  private colossusT = -1;
  private sigils!: SigilOverlay;
  private stillT = 0;
  /** Dynamic resolution: render-scale multiplier chosen from measured frame time. */
  private readonly propCull = new PropCull();
  private propsShown = false;
  private culledWorld: World | null = null;
  private culledWildlife: Wildlife | null = null;
  private dynScale = 1;
  /** Lag guard (H3): steps graphics down when even the lowest dynamic resolution cannot hold the frame rate. */
  private readonly lag = new LagWatch();
  private lagSamples = 0;
  /** Stuck guard (H4): where the hero last stood safely, and the watch for falling out of the world or wedging. */
  private readonly trail = new SafeTrail();
  private readonly stuck = new StuckWatch(PLAY_RADIUS);
  private trailT = 0;
  private unstuckAt = -99;
  private cutsceneT = 0;
  /** Level flow (H9): level runs, checkpoints, stars and the Level Complete card. */
  readonly levels: LevelFlow = new LevelFlow({
    playTime: () => this.playTime,
    banner: (a, b) => this.hud.showBanner(a, b, 4),
    checkpoint: (label) => {
      const p = this.player;
      if (p.grounded && !p.swimming && !p.vehicle) this.setCheckpoint(p.pos.x, p.pos.z, label);
    },
    pay: (shards, item) => {
      this.inventory.addShards(shards);
      if (item) this.inventory.add(item, 1);
    },
    showCard: (card) => this.showLevelCard(card),
    save: () => this.saveNow(true),
  });
  private levelCard!: LevelCard;
  /** While a finished level is replayed: the open level's run, put back when the replay is over. */
  private replayRun: LevelRunState | null | undefined = undefined;
  /** Full-screen videos with sound: the intro, the trailers (Videos on the title screen). */
  private videoPlayer!: VideoPlayer;
  /** Hidden ink seals, one per opened level (H10). */
  readonly seals: Seals = ((): Seals => { const levelsOf = (): LevelFlow => this.levels; return new Seals({
    zone: () => this.zone.id,
    features: () => this.world.countryside?.features ?? [],
    height: (x, z) => this.world.heightAt(x, z),
    playerPos: () => this.player.pos,
    opened: () => this.story.saved.chapter,
    get levels() { return levelsOf(); },
    toast: (text) => this.hud.toast(text),
    banner: (a, b) => this.hud.showBanner(a, b, 3.5),
    pay: (n) => this.inventory.addShards(n),
    chime: () => this.audio.perfectWindow(),
    save: () => this.saveNow(true),
  }); })();
  private sealsKey = '';
  /** Story work waiting for the Level Complete card to close (choices, the next act's banner). */
  private afterLevelCard: (() => void) | null = null;
  /** What the desktop shell reports about itself (H5 diagnostics). */
  private nativeInfo: Record<string, unknown> | null = null;
  trailer!: Trailer;
  thrown!: Thrown;
  trial!: TrialRunner;
  outposts!: Outposts;
  civilians!: Civilians;
  /** Background crowd of the zone's secret city (G1). */
  crowd!: Crowd;
  /** Travellers, carts, riders and caravans on the zone's roads (G3). */
  traffic!: Traffic;
  /** Villagers in the zone's villages (README §12.8). */
  villagers!: Villagers;
  /** Farmers, children, washers and fishers filling out every village (G4). */
  villageLife!: VillageLife;
  /** Living towns (W2): stalls that open and close, chimney smoke, washing lines, hens and the children after them. */
  townLife!: TownLife;
  /** Field battles (W5): your army against the land's warlord and his host. */
  battle!: FieldBattle;
  trades!: Trades;
  /** Onlookers at fights near towns and at archery rounds (G5). */
  spectators!: Spectators;
  /** Hundreds of festival-goers, parades and fireworks (G6). */
  festivalCrowd!: FestivalCrowd;
  /** Townsfolk volunteers who hold the banner with you in sieges (G8). */
  militia!: Militia;
  /** Three named townsfolk per city with routines and stories (G9). */
  regulars!: Regulars;
  private militiaPhase = 'explore';
  private fightCalm = 0;
  private lastHealth = 0;
  private archeryEndT = 0;
  /** Crowd sound (G7): when to next count the people around, and the next market call, laugh and gong. */
  private crowdSoundT = 0;
  private callT = 3;
  private kidT = 4;
  private gongT = 20;
  stealth!: Stealth;
  pets!: Pets;
  contracts!: Contracts;
  /** Co-op contracts from the city contract board (README §12.6). */
  bounties!: Bounties;
  warbands!: Warbands;
  captives!: Captives;
  forts!: Forts;
  props!: Props;
  archery!: Archery;
  shrines!: Shrines;
  champions!: Champions;
  crafts!: Crafts;
  hunting!: Hunting;
  taming!: Taming;
  territory!: Territory;
  rebuilding!: Rebuilding;
  /** Your own fort (X10): the keep in the Bone Meadows, and the recruits who defend it in a raid. */
  stronghold!: Stronghold;
  keepGuard!: Militia;
  /** Horses and hunting dogs (X10): the keep's stables and kennel. */
  husbandry!: Husbandry;
  /** The tournament circuit (X10): a contest field and a famous rival in each host land. */
  tournament!: Tournament;
  /** Co-op fort raids (X10): the planning table by each fort's war horn. */
  fortRaid!: FortRaid;
  ascension!: Ascension;
  vault!: Vault;
  trading!: Trading;
  guildHall!: GuildHall;
  photoContest!: PhotoContest;
  disasters!: Disasters;
  /** WebGPU only (G22): node sky, grass, sway and snow caps. */
  private gpuExtras: import('../render/GpuExtras').GpuExtras | null = null;
  /** Extra arrow wind from a sandstorm (G21), added on top of the weather's, and the weather a disaster forces. */
  private readonly disasterWind = new THREE.Vector3();
  private disasterWeather: WeatherKind | null = null;
  scrolls!: Scrolls;
  gauntlet!: Gauntlet;
  tower!: Tower;
  rival!: Rival;
  sides!: SideStories;
  /** Hand-written side stories in the secret cities (D5). */
  tales!: Tales;
  lore!: LorePages;
  home!: Home;
  economy!: Economy;
  events!: WorldEvents;
  reputation!: Reputation;
  bossRaid!: BossRaid;
  clans!: Clans;
  readonly seasonPass = new SeasonPass();
  /** Rested after a night in your own bed (F36): seconds of bonus XP left. */
  private restedT = 0;
  hints!: Hints;
  allies!: Allies;
  tactics!: Tactics;
  notoriety!: Notoriety;
  ziplines!: Ziplines;
  chases!: Chases;
  harbour!: Harbour;
  atmosphere!: Atmosphere;
  restoration!: Restoration;
  private hintScanT = 0;
  voice!: Voice;
  private weaponGrants: WeaponId[] = readWeaponGrants();
  private weaponsSeen = false;
  private perfFrames = 0;
  private perfTime = 0;
  private errorNoticed = false;
  private frameAvg = 1 / 60;
  private dynT = 0;
  /** Camera turns toward a point (boss phase change) while > 0. */
  private focusT = 0;
  private readonly focusPos = new THREE.Vector3();
  /** Active save slot (campaign only), seconds played in it, and the autosave timer. */
  private slot: number | null = null;
  private playTime = 0;
  private saveT = 60;
  private slotZones: SaveData['zones'] = {};
  private slotCreated = 0;
  private mapBase: { zone: ZoneId; canvas: HTMLCanvasElement } | null = null;
  private mapView: MapScreenHandle | null = null;
  /** Player-placed waypoint from the world map. */
  waypoint: [number, number] | null = null;
  private introMusic = 0;
  private lookIdle = 0;
  private readonly rammed = new Map<number, number>();
  private hoofT = 0;
  private petHold = 0;
  /** How long the siege-orders key has been held (X10). */
  private commandHold = 0;
  private readonly enemies: EnemyManager;
  private siege: Siege;
  private readonly player: Player;
  private readonly sun: THREE.DirectionalLight;
  private readonly ambient: THREE.AmbientLight;
  private net: NetClient | null = null;
  private readonly remotes = new Map<string, RemotePlayer>();
  private state: State = 'title';
  time = 0;
  private hitStopT = 0;
  /** Cutscene slow motion and music mood (J1). */
  private cineTimeScale = 1;
  private cineMood: 'tension' | 'calm' | 'swell' | null = null;
  private flash = 0;
  private stateSendT = 0;
  private worldSendT = 0;
  private reviveT = 0;
  private titleAngle = 0;
  private last = performance.now();
  private nextFrame = 0;
  private width = 1;
  private height = 1;
  private lastBossHp = 1;
  private authority = true;
  /** Developer / photo camera override: world position + look target. */
  debugCamera: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  localId = 'local';

  constructor(private readonly container: HTMLElement, readonly settings: Settings, readonly telemetry: Telemetry = new Telemetry(), gpu: GpuSetup | null = null, readonly guard: CrashGuard = new CrashGuard('dev')) {
    const q = QUALITY_PRESETS[settings.quality];
    // WebGPURenderer shares the API the game uses (size, pixel ratio, shadows, render targets, animation loop).
    this.renderer = gpu ? (gpu.renderer as unknown as THREE.WebGLRenderer) : new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.gpu = !!gpu;
    // Checking each shader for errors makes the driver finish every compile on the spot, one by one (G25): development only.
    if (!gpu) this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // Model textures stay sharp at a slant (the ground, a sleeve seen side-on).
    if (!gpu) textureSharpness.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.renderer.setPixelRatio(this.ratios().out);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.append(this.renderer.domElement);
    this.renderer.domElement.className = 'game-canvas';

    this.cam = new CameraRig(1);
    this.post = gpu ? gpu.post(this.scene, this.cam.camera) : new InkPost(1, 1, q.msaa);
    this.scene.add(this.cam.camera);
    // A model that arrives after its land is shown has its shaders compiled in the background first, in
    // parallel where the browser can, so the first frame that draws it does not stall (WebGPU builds its own).
    if (!gpu) setModelWarmer((o) => { void this.renderer.compileAsync(o, this.cam.camera, this.scene).catch(() => undefined); });

    // Lighting: a strong sun and soft ambient, quantised by toon ramps.
    this.ambient = new THREE.AmbientLight(0xffffff, 1.6);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.castShadow = settings.shadows;
    this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    this.applyShadowBudget(q);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 300;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.ambient, this.sun, this.sun.target);

    this.sky = new Sky(this.palette);
    this.scene.add(this.sky.group);
    this.scene.add(this.pilgrimage.group);
    this.zoneMats = createZoneMaterials(this.palette);
    setTerrainZone(this.zone.id);
    this.audio.setZone(this.zone.id);
    this.palette.setZone(this.zone);
    this.applyWorldLook();
    this.world = new World(this.palette, this.zone, this.zoneMats);
    this.scene.add(this.world.group);
    this.grass = new Grass(this.palette, q.grassNear, q.grassFar, GROUND_DETAIL[settings.quality]);
    this.scene.add(this.grass.group);
    if (gpu) {
      // WebGPU (G22): the sky keeps its dome and ink clouds as node materials, and the GLSL grass gives way to a TSL field.
      this.scene.remove(this.grass.group);
      this.gpuExtras = gpu.extras(this.palette, q.grassNear);
      this.gpuExtras.adaptSky(this.sky);
      this.gpuExtras.bake();
      this.gpuExtras.adapt(this.world.group);
      this.scene.add(this.gpuExtras.grass);
    }
    this.scene.add(this.effects.group, this.loot.group);
    this.vehicles = new VehicleManager(this.scene);
    Vehicle.waterAt = (x, z) => this.world.waterAt(x, z);
    this.vehicles.load(this.zone);

    this.input = new Input(this.renderer.domElement, settings.bindings);
    this.hud = new Hud(container);
    this.touch = new TouchControls(container, this.input);
    this.social = new Social(this.hud.root, this.hud.labels);
    this.sigils = new SigilOverlay(this.hud.root);
    this.enemies = new EnemyManager(this);
    this.enemies.onDeath = (d) => this.onEnemyDeath(d.enemy, d.by);
    this.enemies.onRemoved = (e) => this.arrows.detachFrom(e.model.root);
    this.enemies.zoneId = this.zone.id;
    this.enemies.onReaction = (r, at, by) => {
      if (by === this.localId || by === '') { this.story.onEvent('reaction'); this.sides?.onStat('reaction'); }
      this.playReaction(r, at, by === this.localId || by === '');
      this.send({ k: 'fx', f: 'react', p: [at.x, at.y, at.z], c: r.id });
    };
    this.enemies.onMaskBreak = (e) => {
      if (e.pos.distanceTo(this.player.pos) < 60) { this.story.onEvent('mask'); this.sides?.onStat('mask'); }
      this.hud.toast(`${MASKS[e.mask].name} unmasked! It takes +50% damage`);
      this.tutStats.masks = (this.tutStats.masks ?? 0) + 1;
      if (e.lastHitBy === this.localId || e.lastHitBy === '') {
        this.challenges.bump('mask');
        this.profile.add('mask');
      }
      this.profile.discover(`mask-${MASKS[e.mask].key}`);
    };
    this.enemies.onBossPhase = (phase, b) => this.onBossPhase(phase, b.pos);
    this.enemies.onBossEvent = (kind, b) => this.onBossMoment(kind, b.pos);
    this.arrows = new Arrows(() => this.world.colliders, {
      raycastEnemies: (a, b, ig) => {
        const e = this.enemies.raycast(a, b, ig);
        const c = this.colossus?.raycast(a, b) ?? null;
        return !c ? e : !e ? c : c.t < e.t ? c : e;
      },
    }, (i) => this.onImpact(i));
    this.scene.add(this.arrows.group);
    Arrows.onRicochet = (p, local) => {
      this.effects.shardBurst(p, 8, 4, 0xd8d0c0);
      this.audio.ricochet();
      if (local) this.effects.ring(p, 0.5, 0xf2c22e, 0.2);
    };
    this.thrown = new Thrown({
      groundAt: (x, z) => this.world.heightAt(x, z),
      enemies: () => this.enemies.enemies.values(),
      ownerPos: (o) => (o === '' ? this.player.pos : this.remotes.get(o)?.pos ?? null),
      onHit: (t, e, pos, dir) => this.onThrownHit(t, e, pos, dir),
      onDone: (t) => { if (!t.def.expendable) this.player.thrownOut = false; },
      pvp: (t, p0, p1) => this.thrownPvp(t, p0, p1),
      thud: (p) => { this.audio.thud(); this.effects.dust(p, 4, 1.2); },
    });
    this.scene.add(this.thrown.group);
    this.siege = this.makeSiege('campaign');

    this.player = new Player('local', settings.name, settings.look, this, {
      onFire: (r) => this.onFire(r),
      onInkChange: (ink) => this.onInkChange(ink),
      onBash: (p, f) => this.onBash(p, f),
      onSwing: (w, sw, heavy, p, f) => this.onSwing(w, sw, heavy, p, f),
      onThrow: (w, sw, heavy, o, aim) => this.onThrow(w, sw, heavy, o, aim),
      onWeaponChange: (id) => this.onWeaponChange(id),
      onCrowLanding: (p) => this.onCrowLanding(p),
      onLanding: (i, p) => this.stealth?.landing(i, p) ?? false,
      onDowned: () => {
        if (this.storyOn && this.remotes.size === 0) this.levels.onBanished(this.story.chapter);
        this.downedBanner('YOU ARE DOWN', this.remotes.size > 0 ? 'Hold on, an ally can revive you' : 'Respawning at the last checkpoint…');
        // Ascension 10 (No Second Draft) and the Scribe's Test: falling with no one to revive you costs a tenth of your shards.
        const ascLoss = this.ascension?.mods().downedLoss ?? 0;
        const loss = Math.max(ascLoss, this.scribe ? SCRIBES_TEST.downedLoss : 0);
        if (loss > 0 && this.remotes.size === 0 && this.inventory.shards > 0) {
          const n = Math.ceil(this.inventory.shards * loss);
          this.inventory.addShards(-n);
          this.hud.toast(`${this.scribe ? 'The Scribe’s Test' : 'No Second Draft'}: −${n} ◆`);
        }
      },
      onMessage: (m) => this.hud.toast(t(m)),
    });
    this.player.spawn(this.zone.spawn[0], this.zone.spawn[1], this.zone.spawnYaw);
    this.player.inkCostMul = this.mastery.inkCost;
    this.player.aimHit = (a, b) => this.enemies.raycast(a, b, new Set())?.t ?? null;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const game = this;
    this.powers = new Powers({
      get ctx() { return game; },
      get enemies() { return game.enemies; },
      get arrows() { return game.arrows; },
      get player() { return game.player; },
      get cam() { return game.cam; },
      get ultCharge() { return game.ultCharge; },
      set ultCharge(v: number) { game.ultCharge = v; },
      flash: (a) => { game.flash = Math.max(game.flash, a); },
      toast: (t) => game.hud.toast(t),
    });

    this.weather = new Weather({
      get zoneId() { return game.zone.id; },
      get time() { return game.time; },
      get authority() { return game.isAuthority; },
      enemyPositions: () => [...game.enemies.enemies.values()].filter((e) => e.alive).map((e) => e.pos),
      playerPos: () => game.player.pos,
      warn: (at) => game.effects.ring(at, 4.5, 0xf2d22e, 1.1),
      strike: (at) => game.lightning(at),
      send: (at) => game.send({ k: 'fx', f: 'storm', p: [at.x, at.y, at.z] }),
      announce: (kind, first) => {
        const d = WEATHER[kind];
        if (!first || kind !== 'clear') game.hud.toast(`${d.icon} ${d.name} · ${d.effects}`);
      },
    });
    this.palette.weather = this.weather.mix;
    this.setupChallenges();

    this.festivals = new Festivals({
      get ctx() { return game; },
      requestSpawn: (kind, x, z) => game.requestSpawn(kind, x, z),
      toast: (t) => game.hud.toast(t),
      playerPos: () => game.player.pos,
      isCrow: () => game.player.isCrow,
      aliveNear: (pos, r) => [...game.enemies.enemies.values()].filter((e) => e.alive && e.pos.distanceTo(pos) < r).length,
      burnNear: (pos, r, dmg) => {
        for (const e of game.enemies.enemies.values()) if (e.alive && e.pos.distanceTo(pos) < r) game.damageEnemy(e.id, dmg, 1, false, new THREE.Vector3(0, 1, 0));
      },
    });
    this.missions = new Missions({
      timerScale: () => this.settings.timerLeniency * this.rules.timing,
      season: () => game.season,
      eventFestival: (kind) => game.liveEvents?.festivalOn(kind) ?? false,
      get festival() { return game.festivals; },
      threatNear: (pos, r) => [...game.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(pos) < r),
      get ctx() { return game; },
      get player() { return game.player; },
      get inventory() { return game.inventory; },
      toast: (t) => game.hud.toast(t),
      banner: (a, b) => game.hud.showBanner(a, b, 3.5),
      dialog: (html) => {
        if (html && !game.dialogOpen) game.tutStats.talked++;
        game.dialogOpen = !!html;
        game.hud.setDialog(html);
      },
      requestSpawn: (kind, x, z) => game.requestSpawn(kind, x, z),
      briefing: (def, giver, done) => game.missionScene('brief', def, giver, done),
      accepted: (def) => { game.missionScene('start', def, null); },
      completed: (id) => {
        game.missionDone(id);
        game.reputation?.earn('mission');
        game.clans?.earn('mission');
        const ally = game.allies?.onMission(id);
        if (ally) window.setTimeout(() => game.hud.showBanner(`${ally.toUpperCase()} JOINS YOU`, `${ally} will fight beside you here`, 4), 3000);
        game.gainXp(XP.mission);
        const fest = Object.values(MISSIONS).flatMap((b) => b.missions).find((m) => m.id === id)?.type;
        if (fest && isFestival(fest) && !NOT_FESTIVALS.includes(fest)) {
          game.profile.add('festival');
          game.profile.discover(`fest-${fest}`);
        }
        game.challenges.bump('mission');
        game.profile.add('mission');
        game.send({ k: 'mission', id });
        game.saveNow();
      },
    });
    this.missions.load(this.zone.id);

    this.attract = new Attract({
      get player() { return game.player; },
      get enemies() { return game.enemies; },
      get world() { return game.world; },
      get zone() { return game.zone; },
      spawn: (kind, x, z) => game.requestSpawn(kind, x, z),
    });
    this.overlay = new CinematicOverlay(container);
    this.endCredits = new EndCredits(container);
    this.overlay.mount(this.endCredits.root);
    this.boons = new BoonPicker(container);
    this.choicePanel = new ChoicePanel(container);
    this.levelCard = new LevelCard(container);
    this.videoPlayer = new VideoPlayer(container);
    this.scene.add(this.seals.group);
    this.editor = new Editor({
      get camera() { return self2.cam.camera; },
      get scene() { return self2.scene; },
      get canvas() { return self2.renderer.domElement; },
      get mats() { return self2.zoneMats; },
      zoneId: () => self2.zone.id,
      switchZone: async (id) => {
        if (self2.syncZoneLoads) self2.loadZone(id as ZoneId);
        else await self2.loadZoneAsync(id as ZoneId);
        self2.enemies.clear();
      },
      play: (map) => {
        self2.editor.close();
        self2.playCustomMap(map);
      },
      exit: () => self2.closeEditor(),
      toast: (t) => self2.hud.toast(t),
      click: () => self2.audio.ui(),
      author: () => self2.settings.name,
    }, container);
    window.addEventListener('keydown', (e) => this.editor.key(e));
    this.stream = new StreamMode({
      get time() { return self2.time; },
      playing: () => self2.state === 'playing',
      apply: (fx, voters) => self2.applyStreamEffect(fx, voters),
      toast: (t) => self2.hud.toast(t),
      playerPos: () => self2.player.pos,
    }, this.hud.streamWidget, this.hud.labels);
    const savedChannel = cleanChannel(this.settings.twitchChannel ?? '');
    if (savedChannel) this.stream.chat.connect(savedChannel);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self2 = this;
    this.cutscene = new CutscenePlayer(this.overlay, this.cam.camera, () => this.player.pos);
    // Cutscene dialogue is spoken in the player's language, and the speaker's mouth moves.
    this.cutscene.onLine = (speaker, text) => {
      const dur = this.voice.line(t(text), speakerVoice(speaker), this.voiceTag(), speaker, text);
      if (!this.cutscene.lip(speaker, dur)) this.lipSync(speaker, dur);
      // A recorded take (V1): the score dips under it and the shot waits for it to finish.
      if (!this.voice.recorded) return;
      this.audio.duckMusic(dur);
      return dur;
    };
    this.cutscene.onPlay = (sc) => this.voice.prefetch(sc.shots.flatMap((s) => s.lines ?? []), this.voiceTag());
    this.cutscene.onStop = () => this.voice.stop();
    // The cutscene stage (J1): stand-ins for the hero and NPCs, sound cues, slow motion and a camera that stays out of walls.
    this.cutscene.attach({
      cast: {
        scene: this.scene,
        ground: (x, z) => { const g = terrainHeight(x, z); return this.world ? this.world.groundAt(x, z, g + 2.5) : g; },
        hero: () => ({ look: this.player.model.currentLook, weapon: this.player.weapon, name: heroById(this.settings.hero).name, pos: this.player.pos, yaw: this.player.yaw }),
        npc: (who) => this.missions.npcInfo(who),
        hideHero: (on) => this.player.model.setVisible(!on && !this.player.isCrow),
        hideNpc: (id, on) => this.missions.stage(id, on),
        hideEnemy: (id, on) => this.enemies.enemies.get(id)?.hide(on),
      },
      skipHeld: () => this.input.padAny,
      cue: (c) => this.cineCue(c),
      timeScale: (k) => { this.cineTimeScale = k; },
      music: (m) => { this.cineMood = m ?? null; },
      blocked: (x, y, z) => !!this.world && this.world.colliders.blocks(x, z, y),
    });
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    this.story = new Story({
      zoneId: () => self.zone.id,
      playerPos: () => self.player.pos,
      captured: () => self.siege.capturedCount,
      victory: () => self.siege.phase === 'victory',
      missionDone: (id) => Object.values(self.slotZones).some((z) => z?.missions.includes(id)) || self.missions.doneIds().includes(id),
      talkingTo: () => self.missions.talkingId,
      colossusFelled: () => self.colossus.phase === 'felled',
      sceneActive: () => self.cutscene.active,
      play: (scene, done, meta) => {
        // Cutscenes off (J8): the story carries straight on; the journal can replay them later.
        if (!cutsceneAllowed(self.settings.cutscenes, 'story')) { done(); return; }
        self.playScene(meta ? self.staged(scene, meta.kind, meta.chapter) : scene, done);
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      chapterDone: (id) => { if (DEMO && id === DEMO_LAST_CHAPTER) window.setTimeout(() => self.demoEnd(), 6000); },
      ending: () => self.playFinale(),
      reward: (shards, item, weapon) => {
        self.reputation?.earn('chapter');
        if (weapon) self.grantWeapon(weapon as WeaponId);
        self.gainXp(XP.chapter);
        self.profile.add('chapter', self.story.progress.chapter);
        self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
        self.audio.victory();
      },
      choose: (id) => self.askChoice(id),
      save: () => {
        self.saveNow(true);
        if (self.player.grounded && !self.player.swimming && !self.player.vehicle) self.setCheckpoint(self.player.pos.x, self.player.pos.z, self.levels.checkpointLabel(self.story.chapter, self.story.progress.step));
      },
      level: () => self.progression.level(self.settings.hero),
      missionsDone: (zone) => MISSIONS[zone].missions.filter((m) => Object.values(self.slotZones).some((z) => z?.missions.includes(m.id)) || self.missions.doneIds().includes(m.id)).length,
      trialDone: (key) => self.trial.done(key),
      trialStatus: (key) => self.trial.status(key),
      synced: (name) => self.stealth.isSynced(name),
      contractDone: (key) => self.contracts.isDone(key),
      contractPos: (key) => self.contracts.pos(key),
      checkpoint: (ch, step, done) => self.checkpointScene(ch, step, done),
      levelStart: (ch) => self.levels.started(ch),
      stepDone: (ch, step) => self.levels.stepDone(ch, step),
      levelDone: (ch, reward, after, next) => {
        self.afterLevelCard = after;
        self.levels.done(ch, reward, next);
      },
      replayEnded: () => {
        // The open level's clock carries on from where it was before the replay.
        if (self.replayRun !== undefined) self.levels.run = self.replayRun;
        self.replayRun = undefined;
      },
    });
    this.trial = new TrialRunner({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      playerDowned: () => self.player.downed,
      spawn: (kind, x, z, masked) => {
        if (!self.authority) {
          self.requestSpawn(kind, x, z);
          return null;
        }
        const e = self.enemies.spawn(kind, x, z, -1);
        if (masked) e.setMask(Math.floor(Math.random() * MASKS.length));
        self.effects.spawnBeam(e.pos, 20, 1.2, 0xe0102f);
        return e.id;
      },
      alive: (id) => self.enemies.enemies.get(id)?.alive ?? false,
      banner: (a, b) => self.hud.showBanner(a, b, 3.5),
      toast: (t) => self.hud.toast(t),
      waveStinger: () => { self.audio.stinger('wave'); self.audio.horn(); },
      victory: () => self.audio.victory('banner'),
    });
    this.outposts = new Outposts({
      get authority() { return self.authority; },
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active,
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      spawn: (kind, x, z, masked) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        if (masked) e.setMask(Math.floor(Math.random() * MASKS.length));
        self.enemies.makeSentry(e);
        return e.id;
      },
      alive: (id) => self.enemies.enemies.get(id)?.alive ?? false,
      banner: (a, b) => self.hud.showBanner(a, b, 3.5),
      toast: (t) => self.hud.toast(t),
      reward: (shards, item, xp) => {
        self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
        if (xp) self.gainXp(xp);
        self.audio.victory('discovery');
        self.setCheckpoint(self.player.pos.x, self.player.pos.z, 'Camp freed');
      },
      pickup: (p) => { self.audio.pickup(); self.effects.spawnBeam(p, 14, 1, 0x8f6bff); },
      save: () => self.saveNow(true),
    });
    this.scene.add(this.outposts.group);
    this.territory = new Territory({
      get authority() { return self.authority; },
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active && self.siege.phase !== 'siege' && self.unlocked('patrols'),
      playerPos: () => self.player.pos,
      day: () => dayIndex(self.time),
      untilDawn: () => ROUTINE.daySeconds - (self.time % ROUTINE.daySeconds),
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      cleared: () => self.outposts.clearedIds(),
      lose: (id) => self.outposts.lose(id),
      ascension: () => self.ascension.mods(),
      spawn: (kind, x, z, masked) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        if (masked) e.setMask(Math.floor(Math.random() * MASKS.length));
        return e.id;
      },
      alive: (id) => self.enemies.enemies.get(id)?.alive ?? false,
      banner: (a, b) => self.hud.showBanner(a, b, 3.5),
      toast: (t) => self.hud.toast(t),
      reward: (shards, xp) => {
        self.inventory.addShards(shards);
        self.gainXp(xp);
        self.audio.victory('discovery');
      },
    });
    this.villagers = new Villagers({
      groundAt: (x, z) => self.world.heightAt(x, z),
      playerPos: () => self.player.pos,
      bark: (key, pos, voice, speaker, priority, cooldown) => self.bark(key, pos, voice, speaker, priority, cooldown),
      threatNear: (pos, r) => [...self.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(pos) < r),
      dayPhase: () => (self.settings.dayCycle ? dayPhase(self.time) : null),
    });
    this.scene.add(this.villagers.group);
    this.villageLife = new VillageLife({
      clock: () => self.time,
      groundAt: (x, z) => self.world.heightAt(x, z),
      waterAt: (x, z) => self.world.waterAt(x, z),
      threatNear: (pos, r) => [...self.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(pos) < r),
      dayPhase: () => (self.settings.dayCycle ? dayPhase(self.time) : null),
    });
    this.scene.add(this.villageLife.group);
    this.townLife = new TownLife({
      groundAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.4, z)),
      night: () => self.palette.night,
      rain: () => self.weather.mix.rain,
      wind: () => self.palette.uniforms.uWind.value,
      dayPhase: () => (self.settings.dayCycle ? dayPhase(self.time) : null),
      playerPos: () => self.player.pos,
      threatNear: (pos, r) => [...self.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(pos) < r),
      inkLook: () => self.settings.worldLook === 'ink' || self.settings.worldLook === 'anime',
      cluck: () => self.audio.cluck(),
    });
    this.scene.add(this.townLife.group);
    this.trades = new Trades({
      clock: () => self.time,
      groundAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.waterAt(x, z) !== null || self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)),
      threatNear: (pos, r) => [...self.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(pos) < r),
      dayPhase: () => (self.settings.dayCycle ? dayPhase(self.time) : null),
    });
    this.scene.add(this.trades.group);
    this.spectators = new Spectators({
      groundAt: (x, z) => self.world.heightAt(x, z),
      threats: (x, z, r) => {
        const out: THREE.Vector3[] = [];
        for (const e of self.enemies.enemies.values()) if (e.alive && Math.abs(e.pos.x - x) < r && Math.abs(e.pos.z - z) < r) out.push(e.pos);
        return out;
      },
    });
    this.scene.add(this.spectators.group);
    this.festivalCrowd = new FestivalCrowd({
      groundAt: (x, z) => self.world.heightAt(x, z),
      waterAt: (x, z) => self.world.waterAt(x, z),
      threats: (x, z, r) => {
        const out: THREE.Vector3[] = [];
        for (const e of self.enemies.enemies.values()) if (e.alive && Math.abs(e.pos.x - x) < r && Math.abs(e.pos.z - z) < r) out.push(e.pos);
        return out;
      },
      burst: (p, colors) => self.effects.confettiBurst(p, 46, colors, 15),
      boom: (near) => self.audio.firework(near),
    });
    this.scene.add(this.festivalCrowd.group);
    this.militia = new Militia({
      groundAt: (x, z, y) => self.world.groundAt(x, z, y),
      resolve: (pos) => { self.world.colliders.resolve(pos, 0.35, 1.7); },
      enemies: () => self.enemies.enemies.values(),
      arrow: (o, v) => self.arrows.fire(o, v, 0, 1, false, false, false, 'ally'),
      // A warlord's mail turns most militia blows (bringing him down is the hero's work, W5).
      hit: (e, dmg, dir) => self.damageEnemy(e.id, e.warlord ? dmg * 0.25 : dmg, 0, false, dir),
      bark: (pos, key, voice, speaker) => self.bark(key, pos, voice, speaker, 1, 6),
      level: () => self.progression.level(self.settings.hero),
      gate: () => (self.battle?.active ? null : self.forts.gateSpot),
      batter: (share) => self.forts.batter(share),
      shake: (e, amount) => self.enemies.shake(e, amount),
    });
    this.scene.add(this.militia.group);
    this.battle = new FieldBattle({
      groundAt: (x, z) => self.world.heightAt(x, z),
      playerPos: () => self.player.pos,
      playerDown: () => self.player.downed,
      playerHealth01: () => self.player.health / self.player.maxHealth,
      level: () => self.progression.level(self.settings.hero),
      reputation: () => self.reputation.of(self.zone.id),
      spawn: (kind, x, z) => self.enemies.spawn(kind, x, z, -1, -1),
      dress: (e, f, role) => self.enemies.makeHuman(e, f, role),
      sentry: (e) => self.enemies.makeSentry(e),
      alarm: (e) => self.enemies.alarm(e),
      rout: (e) => self.enemies.rout(e),
      despawn: (e) => self.enemies.despawn(e.id),
      muster: (rally, enemy, from, n, line) => {
        self.militia.command(rally, enemy, from, n, line);
        self.militia.battle = true;
        self.hud.showBanner(t('Your army'), `[${self.keyFor('command')}] ${t('Field orders: hold / charge (tap) · volley where you aim (hold)')}`, 5);
      },
      standDown: (won) => {
        self.militia.standDown(won);
        self.militia.battle = false;
      },
      army: () => self.militia.standing,
      banner: (a, b) => self.hud.showBanner(t(a), b.split(' · ').map((x) => t(x)).join(' · '), 4.5),
      toast: (msg) => self.hud.toast(msg.split(': ').map((x) => t(x)).join(': ')),
      sound: (k) => {
        if (k === 'horn') self.audio.horn();
        else if (k === 'drum') self.audio.drum(1);
        else if (k === 'won') { self.audio.victory('banner'); self.audio.bell(3, 25); }
        else self.audio.telegraph(1);
      },
      reward: (coins, xp, rep) => {
        void rep;
        self.gainXp(xp);
        self.inventory.addShards(coins);
        self.reputation.earn('battle');
        self.saveNow(true);
      },
      setHud: (s) => self.hud.setBattle(s ? { ...s, you: { ...s.you, name: t(s.you.name) } } : null),
      free: () => self.state === 'playing' && !self.net && self.siege.mode === 'campaign' && !self.customMap && !self.militia.orders && !self.player.downed
        && !self.player.vehicle && !self.player.isCrow && !self.cutscene.active && !self.tutorial.active,
    });
    this.scene.add(this.battle.group);
    this.regulars = new Regulars({
      groundAt: (x, z) => self.world.heightAt(x, z),
      playerPos: () => self.player.pos,
      resolve: (pos) => { self.world.colliders.resolve(pos, 0.35, 1.7); },
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      toast: (t) => self.hud.toast(t),
      reward: (shards) => {
        self.inventory.addShards(shards);
        if (self.siege.mode === 'campaign') self.reputation?.earn('event');
        self.audio.victory('discovery');
      },
      dayPhase: () => (self.settings.dayCycle ? dayPhase(self.time) : null),
      day: () => dayIndex(self.time),
      has: (item) => self.inventory.count(item) > 0,
      take: (item) => { self.inventory.remove(item, 1); },
      befriend: () => {
        if (self.siege.mode === 'campaign') self.reputation?.earn('gift');
        self.audio.pickup();
      },
    });
    this.scene.add(this.regulars.group);
    this.civilians = new Civilians({
      get authority() { return self.authority; },
      playerYaw: () => self.player.yaw,
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active && self.siege.phase !== 'siege',
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      threats: (x, z, r) => {
        const out: THREE.Vector3[] = [];
        for (const e of self.enemies.enemies.values()) if (e.alive && Math.abs(e.pos.x - x) < r && Math.abs(e.pos.z - z) < r) out.push(e.pos);
        return out;
      },
      spawn: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        if (Math.random() < 0.4) e.setMask(Math.floor(Math.random() * MASKS.length));
        self.enemies.makeSentry(e);
        return e.id;
      },
      alive: (id) => self.enemies.enemies.get(id)?.alive ?? false,
      bark: (key, pos, voice, speaker, priority, cooldown) => self.bark(key, pos, voice, speaker, priority, cooldown),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (xp, shards) => {
        self.gainXp(xp);
        self.inventory.addShards(shards);
      },
      saved: (n) => {
        self.profile.add('saved', n);
        if (self.siege.mode === 'campaign') { self.reputation?.earn('saved', n); self.regulars?.onRescue(n); }
        for (let i = 0; i < n; i++) self.story.onEvent('saved');
      },
      raidCue: (k) => {
        if (k === 'start') { self.audio.bell(6, 20); self.audio.horn(); self.audio.stinger('wave'); self.cityCheckpoint(self.player.pos.x, self.player.pos.z, 'Rescue raid'); self.hints.trigger('raid'); }
        else if (k === 'won') { self.audio.bell(4, 20); self.audio.victory('banner'); self.story.onEvent('raid'); self.crowd.celebrate(self.player.pos.x, self.player.pos.z); self.civilians.celebrate(self.player.pos.x, self.player.pos.z, SPECTATE.celebrate); }
        else if (k === 'lost') self.audio.hurt();
        else self.audio.pickup();
      },
      cityFound: () => self.cityFound,
      send: (e) => self.send(e),
      raidDelayMul: () => (self.restoration?.has('walls') ? 1.8 : 1),
      night: () => self.palette.night,
      rain: () => self.weather.mix.rain,
      clock: () => self.time,
    });
    this.scene.add(this.civilians.group);
    this.crowd = new Crowd({
      groundAt: (x, z) => self.world.heightAt(x, z),
      playerPos: () => self.player.pos,
      threats: (x, z, r) => {
        const out: THREE.Vector3[] = [];
        for (const e of self.enemies.enemies.values()) if (e.alive && Math.abs(e.pos.x - x) < r && Math.abs(e.pos.z - z) < r) out.push(e.pos);
        return out;
      },
      night: () => self.palette.night,
      rain: () => self.weather.mix.rain,
      clock: () => self.time,
    });
    this.scene.add(this.crowd.group);
    this.traffic = new Traffic({
      groundAt: (x, z) => self.world.heightAt(x, z),
      playerPos: () => self.player.pos,
      threats: (x, z, r) => {
        const out: THREE.Vector3[] = [];
        for (const e of self.enemies.enemies.values()) if (e.alive && Math.abs(e.pos.x - x) < r && Math.abs(e.pos.z - z) < r) out.push(e.pos);
        return out;
      },
      night: () => self.palette.night,
      rain: () => self.weather.mix.rain,
      clock: () => self.time,
    });
    this.scene.add(this.traffic.group);
    this.civilians.load(this.world.city, this.zone.id * 97 + 13);
    this.loadCrowd();
    this.villagers?.load(this.world.villages);
    this.bounties?.load(this.zone.id);
    this.warbands?.load(this.zone.id, this.world.fortAt);
    this.captives?.clear();
    this.archery?.load(this.zone.id);
    this.tournament?.load(this.zone.id);
    this.shrines?.load(this.zone.id);
    this.champions?.load(this.zone.id);
    this.crafts?.load(this.zone.id);
    this.hunting?.load(this.zone.id);
    this.taming?.load(this.zone.id);
    this.rebuilding?.load();
    this.stronghold?.load(this.zone.id);
    this.husbandry?.load(this.zone.id);
    this.keepGuard?.setStyle(this.world.city.def.style);
    this.vault?.load(this.zone.id);
    this.disasters?.load(this.zone.id);
    this.scrolls?.load(this.zone.id);
    this.gauntlet?.load(this.zone.id);
    this.tower?.load(this.zone.id);
    this.lore?.load(this.zone.id);
    this.home?.load(this.zone.id);
    this.bossRaid?.load(this.zone.id);
    this.atmosphere = new Atmosphere({
      playerPos: () => self.player.pos,
      // City streets are paved slabs a little above the ground.
      groundAt: (x, z) => self.world.heightAt(x, z) + (Math.hypot(x - self.world.city.def.x, z - self.world.city.def.z) < self.world.city.def.r ? 0.09 : 0),
      flat: (x, z) => {
        if (self.world.waterAt(x, z) !== null) return false;
        const n = terrainNormal(x, z);
        return n[1] > 0.985 && !self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.4, z));
      },
      lamps: () => self.civilians.litLampPositions(),
    }, this.settings.quality === 'low' || this.settings.quality === 'verylow' ? 'low' : this.settings.quality === 'medium' ? 'medium' : 'high');
    this.scene.add(this.atmosphere.group);
    this.tactics?.load(this.world.city);
    this.notoriety?.load(this.world.city);
    this.ziplines?.load(this.world.city);
    this.chases?.load(this.world.city);
    this.harbour?.load(this.zone.id === ZoneId.Lanka);
    this.restoration?.load(this.world.city);
    this.ascension?.load(this.world.city);
    this.guildHall?.load(this.world.city);
    this.applyAscension();
    if (this.restoration) this.refreshStats();
    this.checkpoint = null;
    this.stealth = new Stealth({
      get player() { return self.player; },
      get localId() { return self.localId; },
      get time() { return self.time; },
      enemies: () => self.enemies.enemies.values(),
      city: () => self.world.city,
      cityFound: () => self.cityFound,
      crowd: (x, z, r) => self.civilians.crowdNear(x, z, r) + self.crowd.near(x, z, r) + self.traffic.near(x, z, r),
      kill: (e, dir) => self.damageEnemy(e.id, 99999, 9, false, dir),
      reward: (xp, shards) => {
        if (xp) self.gainXp(xp);
        if (shards) self.inventory.addShards(shards);
      },
      stat: (key, n = 1) => {
        self.profile.add(key, n);
        if (key === 'assassinate') self.story.onEvent('takedown');
        else if (key === 'leap') self.story.onEvent('leap');
      },
      banner: (a, b) => self.hud.showBanner(a, b, 3.5),
      toast: (t) => self.hud.toast(t),
      fx: (kind, p) => {
        if (kind === 'takedown') {
          self.effects.inkStar(p, 1.5, ARROW_COLORS[self.player.inkId]);
          self.effects.shardBurst(p, 18, 6);
          self.hitStop(0.07);
          self.shake(0.25);
        } else if (kind === 'hay') self.effects.shardBurst(p.clone().setY(p.y + 1), 30, 6, 0xd9b94a);
        else {
          self.effects.spawnBeam(p, 40, 2.4, 0xf2c22e);
          self.effects.shardBurst(p.clone().setY(p.y + 1.5), 40, 9, 0x1e3bd6);
        }
      },
      sound: (k) => {
        if (k === 'takedown') self.audio.takedown();
        else if (k === 'hay') self.audio.hay();
        else if (k === 'eagle') { self.audio.eagle(); self.hints.trigger('leap'); }
        else { self.audio.spotted(); self.hints.trigger('spotted'); }
      },
      checkpoint: (x, z, label) => self.cityCheckpoint(x, z, label),
      spin: (dt) => {
        self.cam.yaw += dt * 1.85;
        self.cam.pitch += (-0.32 - self.cam.pitch) * (1 - Math.exp(-3 * dt));
      },
    });
    this.pets = new Pets({
      groundAt: (x, z, y) => self.world.groundAt(x, z, y),
      resolve: (pos) => { self.world.colliders.resolve(pos, 0.3, 0.7); },
      threats: () => self.enemies.enemies.values(),
      sound: (id, pos) => self.audio.pet(id, pos.distanceTo(self.cam.camera.position)),
      hearts: (pos) => self.hud.reactionText(pos, '♥', '#e0102f'),
      distract: (at, r) => (self.authority ? self.enemies.distract(at, r) : 0),
      say: (t) => self.hud.toast(t),
      hound: () => self.husbandry?.hound() ?? null,
      bite: (id, dmg) => {
        const e = self.enemies.enemies.get(id);
        if (!e?.alive || !self.authority) return;
        self.damageEnemy(id, dmg, 0, false, e.pos.clone().sub(self.player.pos).setY(0).normalize());
        self.enemies.stun(id, BITE.pin);
      },
      strike: (id, dmg) => {
        const e = self.enemies.enemies.get(id);
        if (!e?.alive || !self.authority) return;
        self.damageEnemy(id, dmg, 0, false, e.pos.clone().sub(self.pets.localPos ?? self.player.pos).setY(0).normalize());
        self.enemies.stun(id, 0.25);
      },
    });
    this.scene.add(this.pets.group);
    this.contracts = new Contracts({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      taunt: (name, line) => {
        const secs = self.voice.take(name, line, self.voiceTag());
        if (secs !== null) self.audio.duckMusic(secs);
      },
      villain: (name, title, line, e) => {
        if (!self.net && self.cineOk(false) && e.pos.distanceTo(self.player.pos) < 120) self.playScene(villainScene(self.zone.id, name, title, line, [e.pos.x, e.pos.z], [self.player.pos.x, self.player.pos.z], e.id));
      },
      spawn: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        e.setMask(Math.floor(Math.random() * MASKS.length));
        self.enemies.makeSentry(e);
        return e;
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (xp, shards) => {
        self.gainXp(xp);
        self.inventory.addShards(shards);
      },
      sound: (k) => {
        if (k === 'appear') self.audio.spotted();
        else if (k === 'done') { self.audio.victory('discovery'); self.audio.bell(2, 30); }
        else if (k === 'escape') self.audio.hurt();
        else if (k === 'phase') { self.audio.horn(); self.audio.stinger('wave'); self.shake(0.5); }
        else self.audio.telegraph(1);
      },
      summon: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        e.setMask(Math.floor(Math.random() * MASKS.length));
        self.effects.spawnBeam(e.pos, 18, 1, 0xb00d1e);
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      exits: () => {
        const c = self.world.city.def;
        return [0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2;
          return new THREE.Vector3(c.x + Math.sin(a) * (c.r - 2), 0, c.z + Math.cos(a) * (c.r - 2));
        });
      },
      damagePlayer: (dmg, from) => self.damagePlayer(self.localId, dmg, from),
      ring: (pos, r, color) => self.effects.ring(pos, r, color, 0.5),
      bark: (key, pos, speaker) => self.bark(key, pos, 'man', speaker, 3, 6),
      send: (e) => self.send(e),
      enemy: (id) => self.enemies.enemies.get(id),
    });
    this.scene.add(this.contracts.group);
    this.bounties = new Bounties({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      players: () => 1 + [...self.remotes.values()].filter((r) => !r.spectator).length,
      spawn: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        self.enemies.makeSentry(e);
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      enemy: (id) => self.enemies.enemies.get(id),
      exits: () => {
        const c = self.world.city.def;
        return [0, 1, 2, 3].map((i) => new THREE.Vector3(c.x + Math.sin((i * Math.PI) / 2) * (c.r - 2), 0, c.z + Math.cos((i * Math.PI) / 2) * (c.r - 2)));
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      reward: (xp, shards) => {
        self.gainXp(xp);
        self.inventory.addShards(shards);
      },
      sound: (k) => {
        if (k === 'appear') self.audio.spotted();
        else if (k === 'done') { self.audio.victory('discovery'); self.audio.bell(2, 30); }
        else if (k === 'down') self.audio.telegraph(1);
        else self.audio.hurt();
      },
      send: (e) => self.send(e),
    });
    this.scene.add(this.bounties.group);
    this.bounties.load(this.zone.id);
    this.warbands = new Warbands({
      get authority() { return self.authority; },
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active
        && self.siege.phase === 'explore' && !self.siege.calm && self.unlocked('outlaws'),
      playerPositions: () => [self.player.pos, ...[...self.remotes.values()].filter((r) => !r.spectator).map((r) => r.pos)],
      players: () => 1 + [...self.remotes.values()].filter((r) => !r.spectator).length,
      spawn: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1, -1);
        self.enemies.makeSentry(e);
        return e;
      },
      dress: (e, f, role) => self.enemies.makeHuman(e, f, role),
      despawn: (e) => self.enemies.despawn(e.id),
      blocked: (x, z) => self.world.waterAt(x, z) !== null || self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)),
      groundAt: (x, z) => self.world.heightAt(x, z),
      reward: (xp, shards) => {
        self.gainXp(xp);
        self.inventory.addShards(shards);
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      sound: () => self.audio.victory('discovery'),
    });
    this.scene.add(this.warbands.group);
    this.warbands.load(this.zone.id, this.world.fortAt);
    this.captives = new Captives({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      zone: () => self.zone.id,
      kneeling: () => [...self.enemies.enemies.values()].filter((e) => e.alive && e.humanCode > 0 && e.state === AIState.Yield),
      release: (e) => self.enemies.rout(e),
      reward: (n) => self.inventory.addShards(n),
      nextCamp: (from) => self.warbands.nextCamp(from),
      waypoint: (x, z) => { self.waypoint = [x, z]; },
      toast: (msg) => self.hud.toast(t(msg)),
      cloak: (f) => self.player.model.applyLook(f ? { ...self.settings.look, headgear: 'hood', capeStyle: 'long', cape: f === 'poachers' ? '#4a5a2a' : '#4a3a2a', top: '#5a4a3a', skirt: '#3a3026', legs: '#2a2a2a', inkReactive: false } : self.settings.look),
      attacking: () => self.player.drawing || self.player.attacking,
      sound: (k) => (k === 'coin' ? self.audio.pickup() : self.audio.tactic('cut')),
    });
    this.forts = new Forts({
      get authority() { return self.authority; },
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active
        && self.siege.phase === 'explore' && !self.siege.calm && self.unlocked('outlaws'),
      playerPositions: () => [self.player.pos, ...[...self.remotes.values()].filter((r) => !r.spectator).map((r) => r.pos)],
      players: () => 1 + [...self.remotes.values()].filter((r) => !r.spectator).length,
      spawn: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1, -1);
        self.enemies.makeSentry(e);
        return e;
      },
      dress: (e, f, role) => self.enemies.makeHuman(e, f, role),
      despawn: (e) => self.enemies.despawn(e.id),
      addCollider: (c) => self.world.colliders.add(c),
      removeCollider: (c) => self.world.colliders.remove(c),
      groundAt: (x, z) => self.world.heightAt(x, z),
      taken: () => self.saveNow(true),
      reward: (xp, shards) => {
        self.gainXp(xp);
        self.inventory.addShards(shards);
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4.5),
      toast: (msg) => self.hud.toast(msg),
      sound: (k) => {
        if (k === 'bell') self.audio.bell(4, 30);
        else if (k === 'horn') self.audio.horn();
        else if (k === 'burn') self.audio.explosion();
        else if (k === 'break') self.audio.slam();
        else if (k === 'won') { self.audio.victory('banner'); self.audio.bell(3, 25); }
        else self.audio.telegraph(1);
      },
      bark: (e, key) => self.enemies.voiceOf(e, key, 3),
    });
    this.scene.add(this.forts.group);
    this.fortRaid = new FortRaid({
      authority: () => self.authority,
      localId: () => self.localId,
      players: () => 1 + [...self.remotes.values()].filter((r) => !r.spectator).length,
      playerPositions: () => [self.player.pos, ...[...self.remotes.values()].filter((r) => !r.spectator).map((r) => r.pos)],
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      groundAt: (x, z) => self.world.heightAt(x, z),
      rally: () => self.forts.rally,
      fortTaken: () => self.forts.taken,
      bellRang: () => self.forts.alarmed,
      blowGate: () => self.forts.blowGate(),
      cutRoad: () => self.forts.cutRoad(),
      setWatch: (m) => self.forts.setWatch(m),
      send: (e) => self.send(e),
      toast: (msg) => self.hud.toast(msg),
      banner: (a, b) => self.hud.showBanner(a, b, 4.5),
      sound: (k) => (k === 'horn' ? self.audio.horn() : k === 'boom' ? self.audio.explosion() : k === 'won' ? self.audio.victory('discovery') : self.audio.pickup()),
      bonus: (m) => {
        self.gainXp(Math.round(FORT.reward.xp * m));
        self.inventory.addShards(Math.round(FORT.reward.shards * m));
      },
    });
    this.scene.add(this.fortRaid.group);
    this.props = new Props({
      get authority() { return self.authority; },
      groundAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.colliders.blocks(x, z, self.world.heightAt(x, z) + 0.1, 0.6, 1.2),
      addCollider: (c) => self.world.colliders.add(c),
      removeCollider: (c) => self.world.colliders.remove(c),
      areaDamage: (at, r, dmg, ink) => self.enemies.areaDamage(at, r, dmg, ink, self.localId),
      stunNear: (at, r, s) => { for (const e of self.enemies.enemies.values()) if (e.alive && e.pos.distanceTo(at) < r) self.enemies.stun(e.id, s); },
      distract: (at, r) => self.enemies.distract(at, r),
      reward: (shards) => {
        self.inventory.addShards(shards);
        self.hud.toast(`+${shards} ◆`);
      },
      herb: () => { self.inventory.add('herb', 1); },
      effects: this.effects,
      sound: (k) => {
        if (k === 'bell') self.audio.bell(2, 20);
        else if (k === 'burst') self.audio.explosion();
        else if (k === 'smash' || k === 'roll') self.audio.slam();
        else self.audio.telegraph(1);
      },
      send: (i) => self.send({ k: 'prop', i }),
    });
    this.scene.add(this.props.group);
    this.enemies.onYield = () => { if (self.authority) self.hud.toast(t('A fighter yields, question them before they run')); };
    this.archery = new Archery({
      playerPos: () => self.player.pos,
      onHorse: () => self.player.vehicle?.spec.kind === 'horse',
      gateOpen: () => !self.duel || (self.duel.kind === 'race' && self.duel.state.phase === 'fight' && self.duel.isDuelist(self.localId)),
      onFinish: (range, score) => {
        if (range.kind === 'yabusame') self.raceFinished(score);
        // The onlookers cheer a good round, then drift off.
        self.spectators.react('cheer', 'archery', score > 0 ? 1 : 0.2);
        self.archeryEndT = 3.5;
      },
      onStart: (range) => self.gatherArchery(range),
      onHit: () => self.spectators.react('cheer', 'archery', 0.6),
      isCrow: () => self.player.isCrow,
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      pay: (shards) => self.inventory.addShards(shards),
      submit: (board, score) => self.postScore(board, score),
      get effects() { return self.effects; },
      get audio() { return self.audio; },
    });
    this.scene.add(this.archery.group);
    this.archery.load(this.zone.id);
    this.tournament = new Tournament({
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      isCrow: () => self.player.isCrow,
      groundAt: (x, z) => self.world.heightAt(x, z),
      field: () => self.world.fieldAt,
      style: () => self.world.city.def.style,
      toast: (msg) => self.hud.toast(msg),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      pay: (n) => self.inventory.addShards(n),
      xp: (n) => self.gainXp(n),
      give: (id) => self.inventory.add(id, 1),
      sound: (k) => (k === 'win' ? self.audio.victory('discovery') : k === 'hit' ? self.audio.pickup() : self.audio.thud()),
      confetti: (at) => self.effects.confettiBurst(at, 24, [0xe0102f, 0xf2c22e, 0xf4f0e6], 6),
    });
    this.scene.add(this.tournament.group);
    this.tournament.load(this.zone.id);
    this.shrines = new Shrines({
      playerPos: () => self.player.pos,
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      reward: (shards, item) => {
        self.inventory.addShards(shards);
        self.inventory.add(item, 1);
        self.gainXp(XP.mission);
      },
      get effects() { return self.effects; },
      get audio() { return self.audio; },
    });
    this.scene.add(this.shrines.group);
    this.shrines.load(this.zone.id);
    this.champions = new Champions({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      spawn: (kind, x, z, mask) => self.enemies.spawn(kind, x, z, -1, mask),
      despawn: (e) => self.enemies.despawn(e.id),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (shards, item) => {
        self.inventory.addShards(shards);
        self.inventory.add(item, 1);
        self.gainXp(XP.mission * 2);
      },
      discover: (id) => self.profile.discover(id),
      intro: (d, e) => {
        if (!self.net && self.cineOk()) self.playScene(championScene(self.zone.id, d.name, d.title, [e.pos.x, e.pos.z], [self.player.pos.x, self.player.pos.z], e.id));
      },
      claimed: (d) => {
        if (!self.net && self.cineOk(false) && ![...self.enemies.enemies.values()].some((x) => x.alive && x.pos.distanceTo(self.player.pos) < 18)) self.playScene(championClaimedScene(self.zone.id, d.name, [self.player.pos.x, self.player.pos.z], self.player.yaw));
      },
    });
    this.champions.load(this.zone.id);
    this.crafts = new Crafts({
      playerPos: () => self.player.pos,
      playerYaw: () => self.player.yaw,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed && !self.player.swimming,
      waterAt: (x, z) => self.world.waterAt(x, z),
      cookSpots: () => self.world.cookSpots,
      night: () => self.clockNight > 0.45,
      count: (id) => self.inventory.count(id),
      add: (id, n) => self.inventory.add(id, n),
      remove: (id, n) => { self.inventory.remove(id, n); },
      toast: (t) => self.hud.toast(t),
      get audio() { return self.audio; },
      get effects() { return self.effects; },
    });
    this.scene.add(this.crafts.group);
    this.crafts.load(this.zone.id);
    this.hunting = new Hunting({
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed && !self.player.swimming,
      crouched: () => self.player.isCrouching,
      moving: () => self.player.speed > 0.5,
      blocked: (x, z) => self.world.waterAt(x, z) !== null || self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)),
      clock: () => self.time,
      day: () => dayIndex(self.time),
      wind: () => Arrows.wind,
      arrowDamage: (draw, perfect, ink, head) => arrowDamage({ ink, draw, perfect, head, crit: false }) * self.player.stats.damage,
      add: (id, n) => self.inventory.add(id, n),
      toast: (t) => self.hud.toast(t),
      hitMarker: (head) => self.hud.hitMarker(head),
      damageNumber: (p, n, head) => self.hud.damageNumber(p, n, head),
      hurt: (dmg, from) => self.player.takeDamage(dmg * self.damageTaken(), from, self.cam.yaw),
      xp: (n) => self.gainXp(n),
      get audio() { return self.audio; },
      get effects() { return self.effects; },
    });
    this.scene.add(this.hunting.group);
    this.hunting.load(this.zone.id);
    Arrows.prey = (a, b) => self.hunting.raycast(a, b);
    Arrows.onPrey = (hit) => self.hunting.onHit(hit);
    this.taming = new Taming({
      localId: () => self.localId,
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed && !self.player.swimming,
      crouched: () => self.player.isCrouching,
      moving: () => self.player.speed > 0.5,
      lean: () => self.input.move().x,
      blocked: (x, z) => self.world.waterAt(x, z) !== null || self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)),
      clock: () => self.time,
      wind: () => Arrows.wind,
      riding: () => self.player.vehicle,
      addMount: (id, x, z, yaw) => self.vehicles.addTamed(id, x, z, yaw),
      removeMount: (id) => { if (self.player.vehicle?.id === id) self.player.exitVehicle(); self.vehicles.remove(id); },
      ownMount: (id, own) => { if (own) self.vehicles.own.add(id); else self.vehicles.own.delete(id); },
      mount: (v) => self.player.enterVehicle(v),
      dismount: () => self.player.exitVehicle(),
      hurt: (dmg, from) => self.player.takeDamage(dmg * self.damageTaken(), from, self.cam.yaw),
      toast: (t) => self.hud.toast(t),
      banner: (title, sub) => self.hud.showBanner(title, sub, 3.2),
      xp: (n) => self.gainXp(n),
      get audio() { return self.audio; },
      get effects() { return self.effects; },
    });
    this.scene.add(this.taming.group);
    this.taming.load(this.zone.id);
    this.rebuilding = new Rebuilding({
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      villages: () => self.world.villages,
      groundAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      addCollider: (c) => self.world.colliders.add(c),
      removeCollider: (c) => self.world.colliders.remove(c),
      day: () => dayIndex(self.time),
      shards: () => self.inventory.shards,
      spend: (n) => {
        if (self.inventory.shards < n) return false;
        self.inventory.addShards(-n);
        return true;
      },
      addShards: (n) => self.inventory.addShards(n),
      count: (id) => self.inventory.count(id),
      add: (id, n) => self.inventory.add(id, n),
      remove: (id, n) => { self.inventory.remove(id, n); },
      heal: () => { self.player.health = self.player.maxHealth; self.player.stamina = self.player.maxStamina; },
      refill: () => {
        self.player.ink = self.player.maxInk;
        for (const k of Object.keys(self.powers.cooldown) as (keyof typeof self.powers.cooldown)[]) if (k !== 'thunder') self.powers.cooldown[k] = 0;
      },
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 3.5),
      xp: (n) => self.gainXp(n),
      sound: (k) => (k === 'build' ? self.audio.victory('discovery') : self.audio.pickup()),
    });
    this.scene.add(this.rebuilding.group);
    this.rebuilding.load();
    this.keepGuard = new Militia({
      groundAt: (x, z, y) => self.world.groundAt(x, z, y),
      resolve: (pos) => { self.world.colliders.resolve(pos, 0.35, 1.7); },
      enemies: () => self.enemies.enemies.values(),
      arrow: (o, v) => self.arrows.fire(o, v, 0, 1, false, false, false, 'ally'),
      hit: (e, dmg, dir) => self.damageEnemy(e.id, dmg, 0, false, dir),
      bark: (pos, key, voice, speaker) => self.bark(key, pos, voice, speaker, 1, 6),
      // The forge's steel: recruits fight as if you were a few levels higher.
      level: () => self.progression.level(self.settings.hero) + (self.stronghold?.forged ? RECRUIT.forgeLevels : 0),
    });
    this.keepGuard.setStyle(this.world.city.def.style);
    this.scene.add(this.keepGuard.group);
    this.stronghold = new Stronghold({
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      raidsAllowed: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.net && !self.customMap && !self.tutorial.active && !self.cutscene.active
        && self.siege.phase === 'explore' && self.unlocked('outlaws'),
      groundAt: (x, z) => self.world.heightAt(x, z),
      addCollider: (c) => self.world.colliders.add(c),
      removeCollider: (c) => self.world.colliders.remove(c),
      day: () => dayIndex(self.time),
      saved: () => self.profile.get('saved'),
      shards: () => self.inventory.shards,
      spend: (n) => {
        if (self.inventory.shards < n) return false;
        self.inventory.addShards(-n);
        return true;
      },
      addShards: (n) => self.inventory.addShards(n),
      count: (id) => self.inventory.count(id),
      add: (id, n) => self.inventory.add(id, n),
      remove: (id, n) => { self.inventory.remove(id, n); },
      toast: (msg) => self.hud.toast(msg),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      xp: (n) => self.gainXp(n),
      sound: (k) => (k === 'build' ? self.audio.victory('discovery') : k === 'horn' ? self.audio.horn() : self.audio.pickup()),
      raider: (x, z, role) => {
        const e = self.enemies.spawn(EnemyKind.Grunt, x, z, -1, -1);
        self.enemies.makeHuman(e, 'bandits', role);
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      muster: (at, from, n) => self.keepGuard.muster(at, from, n),
      standDown: (won) => self.keepGuard.standDown(won),
    });
    this.scene.add(this.stronghold.group);
    this.stronghold.load(this.zone.id);
    this.husbandry = new Husbandry({
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      groundAt: (x, z) => self.world.heightAt(x, z),
      working: (pen) => self.stronghold.standing(pen),
      day: () => dayIndex(self.time),
      shards: () => self.inventory.shards,
      spend: (n) => {
        if (self.inventory.shards < n) return false;
        self.inventory.addShards(-n);
        return true;
      },
      count: (id) => self.inventory.count(id),
      remove: (id, n) => { self.inventory.remove(id, n); },
      toast: (msg) => self.hud.toast(msg),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      sound: (k) => (k === 'build' ? self.audio.victory('discovery') : self.audio.pickup()),
      stable: () => self.taming.stable,
      current: () => self.taming.current,
      saveStable: () => self.taming.save(),
      retune: () => {
        const v = self.taming.out, m = self.taming.current;
        if (v && m) self.taming.tune(v, m);
      },
      // The hunting companion you raise is the lion now.
      useDog: () => {
        if (self.settings.pet === 'lion') return;
        self.settings.pet = 'lion';
        saveSettings(self.settings);
        self.applySettings();
      },
    });
    this.scene.add(this.husbandry.group);
    this.husbandry.load(this.zone.id);
    this.vault = new Vault({
      allowed: () => self.siege.mode === 'campaign' && !self.net && !self.customMap && !self.tutorial.active,
      today: () => calendarDay(Date.now()),
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      groundAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      teleport: (x, y, z) => {
        self.player.pos.set(x, y, z);
        self.player.vel.set(0, 0, 0);
        self.effects.spawnBeam(self.player.pos.clone(), 10, 0.8, 0x8f6bff);
        self.audio.pickup();
      },
      spawn: (kind, x, y, z, masked, hpMul) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        e.pos.y = y + 0.05;
        if (masked) e.setMask(Math.floor(Math.random() * MASKS.length));
        if (hpMul !== 1) {
          e.maxHp *= hpMul;
          e.hp = e.maxHp;
        }
        return e.id;
      },
      alive: (id) => self.enemies.enemies.get(id)?.alive ?? false,
      despawn: (id) => self.enemies.despawn(id),
      addCollider: (c) => self.world.colliders.add(c),
      removeCollider: (c) => self.world.colliders.remove(c),
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      reward: (shards, items, xp) => {
        self.inventory.addShards(shards);
        for (const [id, n] of items) self.inventory.add(id, n);
        self.gainXp(xp);
        self.audio.victory('discovery');
      },
    });
    this.scene.add(this.vault.group);
    this.vault.load(this.zone.id);
    this.disasters = new Disasters({
      active: () => self.state === 'playing' && self.authority && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active && self.siege.phase === 'explore'
        && !self.events?.active && !self.bossRaid?.active && !self.missions.active && !self.vault?.active && !self.tower.active && !self.gauntlet.active && self.unlocked('disasters'),
      playerPos: () => self.player.pos,
      playerYaw: () => self.player.yaw,
      heightAt: (x, z) => self.world.heightAt(x, z),
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      hurt: (dmg, from) => self.player.takeDamage(dmg * self.damageTaken(), from, self.cam.yaw),
      enemiesNear: (p, r) => [...self.enemies.enemies.values()].filter((e) => e.alive && e.pos.distanceTo(p) < r).map((e) => ({ id: e.id, pos: e.pos })),
      damageEnemy: (id, dmg, dir) => self.damageEnemy(id, dmg, 0, false, dir),
      spawn: (kind, x, z) => self.enemies.spawn(kind, x, z, -1).id,
      alive: (id) => self.enemies.enemies.get(id)?.alive ?? false,
      weather: (kind) => { self.disasterWeather = kind; },
      wind: (x, z) => self.disasterWind.set(x, 0, z),
      shake: (a) => self.shake(a),
      get audio() { return self.audio; },
      get effects() { return self.effects; },
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      reward: (n) => {
        self.inventory.addShards(n);
        self.gainXp(120);
        self.audio.victory('discovery');
      },
    });
    this.scene.add(this.disasters.group);
    this.disasters.load(this.zone.id);
    this.scrolls = new Scrolls({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      health: () => self.player.health,
      maxHealth: () => self.player.maxHealth,
      isCrow: () => self.player.isCrow,
      downed: () => self.player.downed,
      spawn: (kind, x, z, masked) => self.enemies.spawn(kind, x, z, -1, masked ? Math.floor(Math.random() * MASKS.length) : undefined).id,
      alive: (id) => !!self.enemies.enemies.get(id)?.alive,
      despawn: (id) => self.enemies.despawn(id),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
      },
      get audio() { return self.audio; },
    });
    this.scene.add(this.scrolls.group);
    this.scrolls.load(this.zone.id);
    this.gauntlet = new Gauntlet({
      get authority() { return self.authority; },
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      downed: () => self.player.downed,
      heal: (f) => self.player.heal(self.player.maxHealth * f),
      spawnWarden: (x, z, bz) => {
        self.enemies.bossZone = bz;
        const e = self.enemies.spawn(EnemyKind.Warden, x, z, -1);
        self.enemies.bossZone = null;
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
      },
      submit: (board, score) => self.postScore(board, score),
      get audio() { return self.audio; },
    });
    this.scene.add(this.gauntlet.group);
    this.gauntlet.load(this.zone.id);
    this.tower = new Tower({
      get authority() { return self.authority; },
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      downed: () => self.player.downed,
      heal: (f) => self.player.heal(self.player.maxHealth * f),
      clock: () => Date.now(),
      spawn: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        self.effects.spawnBeam(e.pos, 20, 1.2, 0x1e3bd6);
        return e;
      },
      spawnWarden: (x, z, bz) => {
        self.enemies.bossZone = bz;
        const e = self.enemies.spawn(EnemyKind.Warden, x, z, -1);
        self.enemies.bossZone = null;
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      offer: (curse, title, choices, mult, pick) => {
        self.input.exitPointerLock();
        self.boons.show(curse, choices, mult, (b) => {
          pick(b);
          self.audio.perfectWindow();
          if (self.state === 'playing') self.input.requestPointerLock();
        }, title);
      },
      changed: () => self.refreshStats(),
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
      },
      submit: (board, score) => self.postScore(board, score),
      get audio() { return self.audio; },
    });
    this.scene.add(this.tower.group);
    this.tower.load(this.zone.id);
    this.lore = new LorePages({
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      // Dry, open ground: not inside a rock or building, not under a lake or river.
      freeSpot: (x, z) => {
        const free = (px: number, pz: number): boolean => {
          const h = self.world.heightAt(px, pz);
          const w = self.world.waterAt(px, pz);
          return (w === null || h > w + 0.3) && !self.world.colliders.pointInside(new THREE.Vector3(px, h + 1, pz)) && !self.world.colliders.pointInside(new THREE.Vector3(px, h + 0.3, pz));
        };
        for (let r = 0; r < 44; r += 2) for (let a = 0; a < 16; a++) {
          const px = x + Math.cos(a * 0.39 + r) * r, pz = z + Math.sin(a * 0.39 + r) * r;
          if (free(px, pz)) return [px, pz];
        }
        return [x, z];
      },
      found: (id) => self.profile.codex.has(`lore-${id}`),
      collect: (page) => self.profile.discover(`lore-${page.id}`),
      reward: (shards) => self.inventory.addShards(shards),
      banner: (a, b) => self.hud.showBanner(a, b, 6),
      toast: (t) => self.hud.toast(t),
      chime: () => self.audio.pickup(),
    });
    this.scene.add(this.lore.group);
    this.lore.load(this.zone.id);
    this.home = new Home({
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      colliders: () => self.world.colliders,
      shards: () => self.inventory.shards,
      spend: (n) => {
        if (self.inventory.shards < n) return false;
        self.inventory.addShards(-n);
        return true;
      },
      count: (prefix) => self.inventory.bag.filter((st) => st.id.startsWith(prefix)).reduce((n, st) => n + st.qty, 0),
      loreFound: (id) => self.profile.codex.has(`lore-${id}`),
      sleep: () => self.sleepAtHome(),
      banner: (a, b) => self.hud.showBanner(a, b, 5),
      toast: (t) => self.hud.toast(t),
    });
    this.scene.add(this.home.group);
    this.home.load(this.zone.id);
    this.economy = new Economy(() => self.zone.id);
    this.reputation = new Reputation({
      zone: () => self.zone.id,
      banner: (a, b) => self.hud.showBanner(a, b, 5),
      toast: (t) => self.hud.toast(t),
      gift: () => {
        self.inventory.addShards(400);
        self.inventory.add('mat-ember', 1);
        window.setTimeout(() => self.hud.toast('The people send a gift: 400 ◆ and a Warden Ember'), 2500);
      },
    });
    // Prices follow the market (F37), how this land regards you (F40) and who holds the ground you stand on (G14).
    this.inventory.sellPriceOf = (id) => Math.max(1, Math.round(self.economy.sellPrice(id) * self.reputation.tier().sell / self.territory.priceMul()));
    this.inventory.buyPriceOf = (id) => Math.max(1, Math.round(self.economy.buyPrice(id) * self.reputation.tier().buy * self.territory.priceMul() * fortune(self.cityFate()?.prosper ?? 0).prices));
    this.inventory.onSold = (id) => self.economy.sold(id);
    this.events = new WorldEvents({
      timerScale: () => self.settings.timerLeniency * self.rules.timing,
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.net && !self.customMap && !self.tutorial.active && !self.cutscene.active && self.unlocked('events'),
      busy: () => self.rival.host.busy() || self.rival.active,
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      freeSpot: (x, z) => self.rival.host.freeSpot(x, z),
      spawn: (kind, x, z, mask) => {
        const e = self.enemies.spawn(kind, x, z, -1, mask ? Math.floor(Math.random() * MASKS.length) : undefined);
        self.effects.spawnBeam(e.pos, 16, 1, 0xf2c22e);
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
        self.audio.victory();
        self.reputation.earn('event');
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      fx: (at) => { self.effects.ring(at, 6, 0xf2c22e, 0.8); self.effects.dust(at, 18, 3); self.shake(0.3); },
    });
    this.scene.add(this.events.group);
    this.bossRaid = new BossRaid({
      get authority() { return self.authority; },
      allowed: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.gauntlet.active && !self.tower.active
        && ![...self.enemies.enemies.values()].some((e) => e.alive && e.kind === EnemyKind.Warden),
      players: () => 1 + self.remotes.size,
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      freeSpot: (x, z) => self.rival.host.freeSpot(x, z),
      spawnWarden: (x, z, bz) => {
        self.enemies.bossZone = bz;
        const e = self.enemies.spawn(EnemyKind.Warden, x, z, -1);
        self.enemies.bossZone = null;
        self.effects.spawnBeam(e.pos, 40, 2.4, 0xb5121b);
        return e;
      },
      spawn: (kind, x, z, masked) => {
        const e = self.enemies.spawn(kind, x, z, -1, masked ? Math.floor(Math.random() * MASKS.length) : undefined);
        self.effects.spawnBeam(e.pos, 16, 1, 0xb5121b);
        return e;
      },
      enemy: (id) => self.enemies.enemies.get(id) ?? null,
      despawn: (e) => self.enemies.despawn(e.id),
      send: (e) => self.send(e),
      banner: (a, b) => self.hud.showBanner(a, b, 5),
      toast: (t) => self.hud.toast(t),
      give: (id, n) => self.inventory.add(id, n),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
        self.gainXp(XP.victory);
        self.audio.victory();
        self.clans.earn('raid');
      },
      clock: () => Date.now(),
      horn: () => self.audio.horn(),
    });
    this.scene.add(this.bossRaid.group);
    this.bossRaid.load(this.zone.id);
    this.clans = new Clans(() => self.player.name || 'Archer');
    const openPanel = (el: HTMLElement): void => {
      if (self.state === 'playing') self.pause();
      self.menu.showCustom('journal', el);
    };
    this.trading = new Trading({
      localId: () => self.localId,
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      peers: () => [...self.remotes.values()].map((r) => ({ id: r.id, name: r.name, pos: r.pos })),
      bag: () => self.inventory.bag.filter((st) => st.qty > 0).map((st) => ({ id: st.id, qty: self.inventory.count(st.id) })).filter((st, i, a) => a.findIndex((x) => x.id === st.id) === i),
      count: (id) => self.inventory.count(id),
      shards: () => self.inventory.shards,
      add: (id, n) => self.inventory.add(id, n),
      remove: (id, n) => { self.inventory.remove(id, n); },
      addShards: (n) => self.inventory.addShards(n),
      send: (e) => self.send(e),
      toast: (t) => self.hud.toast(t),
      open: openPanel,
      close: () => { if (self.state === 'paused') self.resume(); },
      sound: () => self.audio.ui(),
    });
    this.guildHall = new GuildHall({
      playerPos: () => self.player.pos,
      canAct: () => !self.player.vehicle && !self.player.isCrow && !self.player.downed,
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      get clans() { return self.clans; },
      bag: () => self.inventory.bag.filter((st) => st.qty > 0).map((st) => ({ id: st.id, qty: self.inventory.count(st.id) })).filter((st, i, a) => a.findIndex((x) => x.id === st.id) === i),
      add: (id, n) => self.inventory.add(id, n),
      remove: (id, n) => self.inventory.remove(id, n),
      toast: (t) => self.hud.toast(t),
      open: openPanel,
      close: () => self.resume(),
      sound: () => self.audio.ui(),
    });
    this.scene.add(this.guildHall.group);
    this.guildHall.load(this.world.city);
    this.photoContest = new PhotoContest({
      week: () => weekIndex(Date.now()),
      subjects: (kind) => {
        const lift = (x: number, z: number, h: number): THREE.Vector3 => new THREE.Vector3(x, self.world.heightAt(x, z) + h, z);
        const foes = [...self.enemies.enemies.values()].filter((e) => e.alive);
        switch (kind) {
          case 'boss': return foes.filter((e) => e.kind === EnemyKind.Warden).map((e) => e.pos.clone().setY(e.pos.y + 2.4));
          case 'yaksha': return foes.filter((e) => e.kind !== EnemyKind.Warden).map((e) => e.pos.clone().setY(e.pos.y + 1.2));
          case 'animal': return self.wildlife?.allPositions() ?? [];
          case 'townsfolk': return [...self.crowd.points(), ...self.villageLife.positions().filter((v) => !v.inside)].map((p) => lift(p.x, p.z, 1.2));
          case 'companion': return [...[...self.remotes.values()].map((r) => r.pos.clone().setY(r.pos.y + 1.2)), ...(self.pets.localPos ? [self.pets.localPos.clone().setY(self.pets.localPos.y + 0.5)] : [])];
          case 'city': { const c = self.world.city; return [new THREE.Vector3(c.def.x, c.y + 8, c.def.z)]; }
        }
      },
      clear: (eye, p) => {
        const dist = eye.distanceTo(p);
        const steps = Math.min(120, Math.ceil(dist / 1.5));
        for (let k = 1; k < steps - 3; k++) {
          const q = eye.clone().lerp(p, k / steps);
          if (q.y < self.world.heightAt(q.x, q.z) - 0.5 || self.world.colliders.pointInside(q)) return false;
        }
        return true;
      },
      conditions: () => ({ night: Math.max(self.clockNight, self.festivals.night) > 0.45 || self.photo.look.night > 0.5, rain: self.weather.mix.rain > 0.5, snow: self.palette.snowCover > 0.5 || self.weather.mix.snow > 0.5 }),
      submit: (score) => self.postScore('photo-weekly', score),
      toast: (t) => self.hud.toast(t),
    });
    this.seasonPass.onUnlock = (c, tier) => self.hud.showBanner(`SEASON PASS · TIER ${tier}`, `Unlocked: ${c.kind === 'title' ? `the title “${c.value}”` : c.name}, wear it from the Challenges screen`, 4);
    this.rival = new Rival({
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.net && !self.customMap && !self.tutorial.active && !self.cutscene.active
        && self.progression.level(self.settings.hero) >= RIVAL.minLevel,
      busy: () => self.missions.busy || !!self.events?.active || !!self.bossRaid?.active || !!self.missions.active || self.tower.active || self.gauntlet.active || !!self.archery.objective() || self.tournament?.active || !!self.festivals.kind
        || self.civilians.raiding || self.notoriety.inCity() || !!self.player.vehicle || self.underground > 0,
      playerPos: () => self.player.pos,
      downed: () => self.player.downed,
      freeSpot: (x, z) => {
        const free = (px: number, pz: number): boolean => !self.world.colliders.pointInside(new THREE.Vector3(px, self.world.heightAt(px, pz) + 1, pz));
        for (let r = 0; r < 16; r += 2) for (let a = 0; a < 10; a++) {
          const px = x + Math.cos(a * 0.63) * r, pz = z + Math.sin(a * 0.63) * r;
          if (free(px, pz)) return [px, pz];
        }
        return [x, z];
      },
      spawnRival: (x, z, st) => {
        const e = self.enemies.spawn(EnemyKind.Thrower, x, z, -1, -1);
        e.family = null;
        const s = rivalStats(st);
        e.setHuman(RIVAL_LOOK, 'bow', 1.05);
        e.archer = { damage: s.damage };
        e.warded = st.traits.includes('warded');
        e.wary = st.traits.includes('wary');
        e.maxHp = e.hp = s.hp;
        e.speedMul = s.speed;
        self.effects.spawnBeam(e.pos, 30, 1.4, 0xb5121b);
        self.profile.discover('rival-akane');
        return e;
      },
      spawnEscort: (x, z) => {
        const e = self.enemies.spawn(EnemyKind.Grunt, x, z, -1);
        self.effects.spawnBeam(e.pos, 20, 1.2, 0xb5121b);
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      lastBy: (id) => {
        const st = self.lastStrike.get(id);
        return !st ? null : st.includes('bow') ? 'arrow' : 'blade';
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4.5),
      say: (t) => self.hud.toast(`${RIVAL.name}: “${t}”`),
      smoke: (at) => { self.effects.bubbleBurst(at.clone().setY(at.y + 1), 24, 1.2); self.effects.ring(at, 3, 0xb5121b, 0.6); },
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
      },
      stat: (n) => self.profile.add('rival', n),
    });
    this.allies = new Allies({
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.net && !self.customMap && self.settings.allies && !self.tutorial.active,
      zone: () => self.zone.id,
      player: () => ({ pos: self.player.pos, yaw: self.player.yaw, speed: self.player.speed, away: !!self.player.vehicle || self.player.isCrow }),
      groundAt: (x, z, y) => self.world.groundAt(x, z, y),
      resolve: (pos) => { self.world.colliders.resolve(pos, 0.35, 1.7); },
      enemies: () => self.enemies.enemies.values(),
      arrow: (o, v) => self.arrows.fire(o, v, 0, 1, false, false, false, 'ally'),
      hit: (e, dmg, dir, ink) => self.damageEnemy(e.id, dmg, ink ?? 0, false, dir),
      healPlayer: (f) => { self.player.heal(self.player.maxHealth * f); self.effects.ring(self.player.pos, 1.6, 0x2ea84a, 0.6); },
      snare: (pos, r) => { self.enemies.zones.push({ pos: pos.clone(), radius: r, until: self.time + 5 }); self.effects.ring(pos, r, 0x2ea84a, 0.8); },
      downed: () => self.player.downed,
      revive: () => self.player.revive(),
      announce: (a, b) => self.hud.showBanner(a, b, 3),
      abilityMul: (id) => (self.sides?.finished(id) ? SIDE_ABILITY_BONUS : 1),
      setAway: (id, away) => { if (away) self.missions.away.add(id); else self.missions.away.delete(id); },
      bark: (pos, key, speaker) => self.bark(key, pos, 'ally', speaker, 1, key === 'spot' ? 14 : 8),
      level: () => self.progression.level(self.settings.hero),
      needed: (id) => self.storyOn && self.story.goalNpc() === id,
      // Couch co-op (W4): Player 2 plays the companion in solo play.
      p2: () => (self.input.p2Index !== null ? self.input.p2 : null),
      couch: () => self.couchOk(),
      viewForward: (out) => self.cam.flatForward(out),
    });
    this.scene.add(this.allies.group);
    this.input.onP2 = (joined) => {
      if (joined) window.setTimeout(() => this.hud.toast(`🎮 Player 2 joined${this.allies.playing ? ` as ${this.allies.playing}` : ''}, RT to shoot, Y ability, X revive`), 50);
      else this.hud.toast('🎮 Player 2 left');
      if (this.state === 'paused') this.menu.show('pause');
    };
    this.sides = new SideStories({
      companion: () => self.allies.companion,
      companionPos: () => self.allies.companionPos,
      bond: (id) => self.allies.bondOf(id),
      name: (id) => ALLIES[id]?.name ?? id,
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      victory: () => self.siege.phase === 'victory',
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (t) => self.hud.toast(t),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
      },
    });
    this.tales = new Tales({
      zone: () => self.zone.id,
      playerPos: () => self.player.pos,
      allowed: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.net && !self.tutorial.active,
      dialog: (html) => {
        self.dialogOpen = !!html;
        self.hud.setDialog(html);
      },
      banner: (a, b) => self.hud.showBanner(a, b, 4),
      toast: (text) => self.hud.toast(text),
      reward: (shards, item) => {
        if (shards) self.inventory.addShards(shards);
        if (item) self.inventory.add(item, 1);
        self.gainXp(XP.chapter);
        self.audio.victory('achievement');
      },
      spawn: (x, z, count, brute) => {
        const ids: number[] = [];
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2, r = 3 + (i % 2) * 3;
          const kind = brute && i === 0 ? EnemyKind.Brute : i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt;
          ids.push(self.enemies.spawn(kind, x + Math.sin(a) * r, z + Math.cos(a) * r, -1).id);
        }
        return ids;
      },
      alive: (id) => !!self.enemies.enemies.get(id)?.alive,
      choose: (c, pick) => {
        self.input.exitPointerLock();
        self.choicePanel.show(c, (o) => {
          pick(o as Parameters<typeof pick>[0]);
          if (self.state === 'playing') self.input.requestPointerLock();
        });
      },
      t: (text) => t(text),
    });
    this.scene.add(this.tales.group);
    this.tales.load(this.zone.id);
    this.tactics = new Tactics({
      get authority() { return self.authority; },
      playerPos: () => self.player.pos,
      aimPoint: (range) => self.aimGround(range),
      groundAt: (x, z) => self.world.heightAt(x, z),
      enemies: () => self.enemies.enemies.values(),
      city: () => self.world.city,
      distract: (at, r) => self.enemies.distract(at, r),
      alertAt: (e, at) => self.enemies.alertAt(e, at),
      spawnHunter: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        self.effects.spawnBeam(e.pos, 16, 1, 0xe0102f);
      },
      sound: (k) => {
        if (k === 'bell') { self.audio.bell(4, 10); self.notoriety.add('bell'); }
        else self.audio.tactic(k);
      },
      toast: (t) => self.hud.toast(t),
      reward: (xp) => self.gainXp(xp),
      hint: (id) => self.hints?.trigger(id),
    });
    this.scene.add(this.tactics.group);
    this.tactics.load(this.world.city);
    this.notoriety = new Notoriety({
      playerPos: () => self.player.pos,
      city: () => self.world.city,
      cityFound: () => self.cityFound,
      patrolCut: () => (self.storyOn && self.story ? worldState(self.story.progress.choices ?? {}).patrolCut : [0, 0]),
      shards: () => self.inventory.shards,
      spend: (n) => {
        if (self.inventory.shards < n) return false;
        self.inventory.addShards(-n);
        return true;
      },
      toast: (t) => self.hud.toast(t),
      sound: (k) => (k === 'coin' ? self.audio.pickup() : self.audio.tactic(k === 'tear' ? 'cut' : 'scatter')),
      bark: (key, pos, speaker) => self.bark(key, pos, 'man', speaker, 1, 12),
      disguise: (on) => self.player.model.applyLook(on ? { ...self.settings.look, headgear: 'hood', capeStyle: 'long', cape: '#4a3a2a', top: '#6a5a44', skirt: '#3a3026', legs: '#2a2a2a', inkReactive: false } : self.settings.look),
      hire: (n, t) => self.civilians.hire(n, t),
      attacking: () => self.player.aiming || self.player.attacking,
      get authority() { return self.authority; },
      campaign: () => self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active,
      spawnPatrol: (kind, x, z) => {
        const e = self.enemies.spawn(kind, x, z, -1);
        self.enemies.makeSentry(e);
        return e;
      },
      despawn: (e) => self.enemies.despawn(e.id),
      restored: (id) => self.restoration?.has(id) ?? false,
    });
    this.scene.add(this.notoriety.group);
    this.notoriety.load(this.world.city);
    this.ziplines = new Ziplines({
      get colliders() { return self.world.colliders; },
      sound: (k) => (k === 'start' ? self.audio.tactic('cut') : self.audio.tactic('scatter')),
      stat: () => self.challenges.bump('parkour'),
    });
    this.scene.add(this.ziplines.group);
    this.ziplines.load(this.world.city);
    this.harbour = new Harbour({
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active && self.authority && self.zone.id === ZoneId.Lanka,
      playerPos: () => self.player.pos,
      vehicle: () => self.player.vehicle,
      aim: () => self.cam.forward(new THREE.Vector3()),
      waterAt: (x, z) => self.world.waterAt(x, z),
      groundAt: (x, z) => self.world.heightAt(x, z),
      hurt: (dmg, from) => self.player.takeDamage(dmg, from, self.cam.yaw),
      reward: (xp, shards) => {
        self.gainXp(xp);
        self.inventory.addShards(shards);
      },
      banner: (a, b) => self.hud.showBanner(a, b, 3.5),
      toast: (t) => self.hud.toast(t),
      sound: (k) => {
        if (k === 'bell') { self.audio.bell(5, 15); self.audio.horn(); }
        else if (k === 'cannon') self.audio.explosion();
        else if (k === 'boom') self.audio.thud();
        else if (k === 'splash') self.audio.tactic('scatter');
        else if (k === 'sink') self.audio.victory('discovery');
        else if (k === 'won') self.audio.victory('banner');
        else self.audio.hurt();
      },
      burst: (at, big) => {
        self.effects.inkStar(at, big ? 2.2 : 1);
        if (big) self.effects.bubbleBurst(at, 10, 1.2);
      },
      shake: (n) => self.shake(n),
      stat: (k) => self.profile.add(k),
    });
    this.scene.add(this.harbour.group);
    this.harbour.load(this.zone.id === ZoneId.Lanka);
    this.chases = new Chases({
      active: () => self.state === 'playing' && self.siege.mode === 'campaign' && !self.customMap && !self.tutorial.active && !self.cutscene.active && !self.civilians.raiding && self.cityFound,
      playerPos: () => self.player.pos,
      groundAt: (x, z) => self.world.heightAt(x, z),
      shards: () => self.inventory.shards,
      addShards: (n) => self.inventory.addShards(n),
      reward: (xp) => self.gainXp(xp),
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 3),
      bark: (key, pos, speaker) => self.bark(key, pos, 'man', speaker, 1, 6),
      sound: (k) => (k === 'catch' ? self.audio.victory('discovery') : k === 'steal' ? self.audio.tactic('stone') : self.audio.hurt()),
    });
    this.scene.add(this.chases.group);
    this.chases.load(this.world.city);
    this.restoration = new Restoration({
      playerPos: () => self.player.pos,
      city: () => self.world.city,
      cityFound: () => self.cityFound,
      shards: () => self.inventory.shards,
      spend: (n) => {
        if (self.inventory.shards < n) return false;
        self.inventory.addShards(-n);
        return true;
      },
      addShards: (n) => self.inventory.addShards(n),
      toast: (t) => self.hud.toast(t),
      sound: (k) => (k === 'build' ? self.audio.victory('discovery') : k === 'coin' ? self.audio.pickup() : self.audio.ui()),
      open: (el) => {
        if (self.state === 'playing') self.pause();
        self.menu.showCustom('journal', el);
      },
      close: () => {
        self.refreshStats();
        self.resume();
      },
      owns: (item) => self.inventory.count(item) > 0 || Object.values(self.inventory.equipped).includes(item),
      give: (item) => {
        self.inventory.add(item, 1);
        self.inventory.equip(item);
      },
    });
    this.scene.add(this.restoration.group);
    this.restoration.load(this.world.city);
    this.ascension = new Ascension({
      playerPos: () => self.player.pos,
      slot: () => self.slot,
      eligible: () => storyComplete(self.story.progress) || self.ngPlus > 0,
      campaign: () => self.siege.mode === 'campaign' && !self.customMap,
      city: () => self.world.city,
      blocked: (x, z) => self.world.colliders.pointInside(new THREE.Vector3(x, self.world.heightAt(x, z) + 0.5, z)) || self.world.waterAt(x, z) !== null,
      toast: (t) => self.hud.toast(t),
      banner: (a, b) => self.hud.showBanner(a, b, 4.5),
      open: (el) => {
        if (self.state === 'playing') self.pause();
        self.menu.showCustom('journal', el);
      },
      close: () => self.resume(),
      changed: () => self.applyAscension(),
      sound: () => self.audio.ui(),
    });
    this.scene.add(this.ascension.group);
    this.ascension.load(this.world.city);
    this.enemies.onAlarm = (e) => {
      this.tactics.onAlarm(e);
      this.notoriety.add('spotted');
    };
    this.hints = new Hints({
      enabled: () => ruleOr(self.rules.prompts, self.settings.hints) && !self.tutorial.active && !self.customMap,
      key: (a) => self.keyFor(a as Parameters<Game['keyFor']>[0]),
      show: (title, html) => { self.hud.hint(title, html); self.audio.uiConfirm(); },
    });
    this.pets.setLocal(this.settings.pet, this.player.pos, this.settings.petOutfit);
    this.voice = new Voice({
      listener: () => self.cam.camera.position,
      bubble: (p, text, v) => self.hud.bark(p, text, v === 'yaksha' || v === 'brute' || v === 'warden'),
      caption: (t) => { if (self.settings.soundCaptions) self.hud.caption(t); },
      growl: (pitch) => self.audio.growl(pitch),
      audioOut: () => self.audio.voiceOut(),
    });
    this.voice.useLanguage(language());
    // Speaking mouths follow the loudness of a recorded take when one plays (G27).
    HeroModel.speechLevel = () => (self.voice.clips.active ? self.voice.clips.level() : null);
    this.spawnWildlife();
    this.loadingScreen = new LoadingScreen(container);
    this.colossus = new ColossusEvent({
      get ctx() { return game; },
      get hazards() { return game.enemies.hazards; },
      spawn: (kind, x, z) => game.requestSpawn(kind, x, z),
      banner: (t, s) => game.hud.showBanner(t, s, 4),
      focus: (p) => { game.focusT = 1.8; game.focusPos.copy(p); },
      reward: () => {
        game.inventory.addShards(250);
        const item = rollLoot(3, Math.random) ?? 'relic-shard';
        game.inventory.add(item, 1);
        game.hud.toast(`Colossus felled: +250 ◆ and ${ITEMS[item]?.icon ?? ''} ${ITEMS[item]?.name ?? item}`);
        game.saveNow();
      },
    });
    this.photo = new PhotoMode(container, {
      get camera() { return game.cam.camera; },
      setInk: (id) => game.palette.setInk(id as InkId),
      pose: (e) => game.photoPose(e),
      showHero: (on) => {
        game.player.model.setVisible(on);
        game.player.model.cape.mesh.visible = on;
      },
      capture: (wm) => game.capturePhoto(wm),
      trailer: () => game.enterTrailer(),
      submitBest: () => void game.submitBestPhoto(),
      featured: () => void game.showFeatured(),
      click: () => game.audio.ui(),
      exit: () => game.exitPhoto(),
      worldLook: () => game.settings.worldLook,
      setWorldLook: (l) => {
        if (!isLook(l)) return;
        game.settings.worldLook = l;
        game.applyWorldLook();
      },
    });
    this.trailer = new Trailer(container, {
      get camera() { return game.cam.camera; },
      get canvas() { return game.renderer.domElement; },
      zone: () => {
        const c = game.world.city;
        const v = c.viewpoints[0]?.pos;
        return {
          spawn: game.zone.spawn, sites: game.zone.sites, boss: game.zone.boss, pois: game.zone.pois, height: (x, z) => game.world.heightAt(x, z),
          city: { x: c.def.x, z: c.def.z, r: c.def.r, landmark: v ? [v.x, v.y, v.z] : [c.def.x, c.y + 20, c.def.z] },
        };
      },
      focus: () => [game.player.pos.x, game.player.pos.y, game.player.pos.z],
      audioStream: () => game.audio.stream(),
      showHero: (on) => {
        game.player.model.setVisible(on);
        game.player.model.cape.mesh.visible = on;
      },
      exit: () => game.exitTrailer(),
      goZone: async (z) => {
        if (game.zone.id !== z) await game.loadZoneAsync(z as ZoneId);
        game.player.spawn(game.zone.spawn[0], game.zone.spawn[1], game.zone.spawnYaw);
        game.hud.show(false);
      },
      zoneName: () => t(game.zone.name),
      click: () => game.audio.ui(),
      toast: (text) => game.hud.toast(text),
    });
    this.tutorial = new Tutorial({
      get player() { return game.player; },
      get stats() { return game.tutStats; },
      key: (a) => game.keyFor(a),
      device: () => (game.input.usingGamepad ? 'pad' : game.input.touchMode ? 'touch' : 'keys'),
      spawnDummy: (kind, dist) => {
        // Playtest: straight ahead it could land up a bank or behind a fence, out of reach of a first arrow.
        // Pick the first spot ahead with a clear, level line from the hero's eyes.
        const f = game.cam.flatForward(new THREE.Vector3());
        const P = game.player.pos;
        const clear = (x: number, z: number): boolean => {
          const gy = terrainHeight(x, z);
          if (Math.abs(gy - P.y) > 2) return false;
          const steps = Math.ceil(Math.hypot(x - P.x, z - P.z));
          const p = new THREE.Vector3();
          for (let i = 1; i < steps; i++) {
            const k = i / steps;
            p.set(P.x + (x - P.x) * k, P.y + 1.4 + (gy + 1.2 - P.y - 1.4) * k, P.z + (z - P.z) * k);
            if (terrainHeight(p.x, p.z) > p.y - 0.3 || game.world.colliders.pointInside(p)) return false;
          }
          return true;
        };
        let x = P.x + f.x * dist, z = P.z + f.z * dist;
        search: for (const d of [dist, dist * 0.75, dist * 0.5]) {
          for (const a of [0, 0.4, -0.4, 0.8, -0.8]) {
            const c = Math.cos(a), s = Math.sin(a);
            const tx = P.x + (f.x * c - f.z * s) * d, tz = P.z + (f.z * c + f.x * s) * d;
            if (clear(tx, tz)) { x = tx; z = tz; break search; }
          }
        }
        const e = game.enemies.spawn(kind, x, z, -2);
        game.enemies.stun(e.id, 9999);
        game.effects.spawnBeam(e.pos, 40, 1.5, 0xe0102f);
      },
      // The skip hint names the button this player has: Esc, the pad's Menu button, or the touch menu.
      show: (html, step, total) => game.hud.setTutorial(html, step, total, !game.tutorial.skippable ? null : game.input.usingGamepad ? game.keyFor('pause') : game.input.touchMode ? '☰' : 'Esc'),
      toast: (t) => game.hud.toast(t),
      reward: (n) => game.inventory.addShards(n),
      ding: () => game.audio.perfectWindow(),
    });

    this.menu = new Menu(container, settings, this.input, {
      play: (mode, zone) => this.startGame(mode, zone),
      // Online play goes to the closest configured server (W4), or this page's own.
      host: (mode, zone, pub, ded) => void chooseServer(this.region()).then((srv) => this.connect('', mode, zone, pub, ded, srv.ws)),
      quickMatch: (mode, zone) => {
        this.menu.setStatus('Finding a room…');
        void chooseServer(this.region()).then((srv) => fetch(`${srv.http}/api/match?mode=${mode}&region=${this.region()}&lang=${language()}`)
          .then((r) => (r.ok ? r.json() : null)).catch(() => null)
          .then((res: { code?: string | null } | null) => {
            if (res?.code) this.connect(res.code, mode, zone, false, false, srv.ws);
            else this.connect('', mode, zone, true, false, srv.ws);
          }));
      },
      browse: () => chooseServer(this.region()).then((srv) => fetch(`${srv.http}/api/rooms`))
        .then((r) => (r.ok ? r.json() : null)).then((res: { rooms?: RoomListing[] } | null) => res?.rooms ?? null).catch(() => null),
      invite: () => (this.net?.room && !this.steamHosting && !this.steamJoined ? `${location.origin}${location.pathname}?join=${this.net.room}${this.netServer ? `&srv=${encodeURIComponent(this.netServer)}` : ''}` : null),
      gyro: {
        status: () => (this.gyro.connected ? `${this.gyro.name}: gyro ready` : this.gyro.supported ? 'No motion controller found' : 'Gyro needs Chrome, Edge or the desktop build'),
        canRequest: () => this.gyro.supported && !this.gyro.connected && !native(),
        request: () => this.gyro.request(),
      },
      steam: native()?.steamNet ? {
        available: () => this.steamCoop,
        host: (mode, zone) => {
          this.steamWantHost = true;
          this.connect('', mode, zone);
        },
        invite: () => void native()?.steamNet?.invite(),
        hosting: () => this.steamHosting,
      } : null,
      join: (code, spectate) => {
        this.spectating = !!spectate;
        this.player.model.setVisible(!spectate);
        // Room codes live on one server: the one the room list came from.
        void chooseServer(this.region()).then((srv) => this.connect(code, 'campaign', this.zone.id, false, false, srv.ws));
      },
      resume: () => this.resume(),
      inventory: () => this.openInventory(false),
      journal: () => this.openJournal(),
      skills: () => this.openSkills(),
      challenges: () => this.openChallenges(),
      events: () => this.openEvents(),
      player2: {
        state: () => (this.input.p2Index !== null ? 'joined' : this.input.p2Listening ? 'waiting' : 'none'),
        add: () => { this.input.p2Listening = true; },
        remove: () => this.input.dropP2(),
      },
      codex: () => this.openCodex(),
      editor: () => this.openEditor(),
      quitApp: native() ? () => void native()!.quit() : null,
      errorReport: () => this.telemetry.report(),
      trouble: this.troubleActions(),
      updates: updateBridge() ? {
        status: () => this.updateStatus,
        check: () => void updateBridge()?.check(),
        download: () => void updateBridge()?.download(),
        install: () => {
          // Save first: the installer closes the game.
          if (this.state === 'playing' || this.state === 'paused') this.saveNow();
          void updateBridge()?.install();
        },
        setAuto: (on) => void updateBridge()?.setAuto(on),
      } : undefined,
      levelMap: () => this.levelMap(),
      playLevel: (n) => this.playLevel(n),
      resetTelemetryId: () => this.telemetry.resetId(),
      stream: (channel) => {
        if (channel === null) {
          this.stream.stop();
          this.hud.toast('📺 Stream mode off');
          return;
        }
        const c = cleanChannel(channel);
        if (!c) this.menu.setStatus('Enter a valid Twitch channel name.');
        else this.stream.chat.connect(c);
      },
      map: () => this.openMap(),
      photo: () => this.enterPhoto(),
      intro: () => this.playIntro(),
      ending: () => this.playFinale(),
      playVideo: (id) => this.playVideo(id, () => this.menu.show('videos')),
      tutorial: () => this.startGame('campaign', ZoneId.Meadows, true),
      slots: () => allSlots().map((s) => s && {
        slot: s.slot, zone: s.zone, updated: s.updated, playTime: formatPlayTime(s.playTime),
        percent: Math.round(completion(s, (z) => MISSIONS[z].missions.length) * 100), hero: HEROES.find((x) => x.id === s.hero)?.name ?? '',
        finished: !!s.story && storyComplete(s.story), ngPlus: s.ngPlus ?? 0,
        level: s.story && !storyComplete(s.story) ? s.story.chapter + 1 : undefined,
      }),
      streak: () => this.streakLine(),
      resolveConflict: async (slot, choice) => {
        const c = this.saveConflicts.find((x) => x.slot === slot);
        if (!c) return false;
        const ok = await this.cloud.resolve(c, choice);
        if (ok) {
          this.saveConflicts = this.saveConflicts.filter((x) => x !== c);
          this.hud.toast(choice === 'cloud' ? '☁ Using the Steam Cloud copy' : choice === 'both' ? '☁ Both copies kept' : '☁ Keeping this device’s copy');
        }
        return ok;
      },
      newGamePlus: (slot, scribe) => this.newGamePlus(slot, scribe),
      newGame: (slot, zone) => this.newGame(slot, zone),
      loadSlot: (slot) => this.loadSlot(slot),
      deleteSlot: (slot) => {
        deleteSlot(slot);
        void this.cloud.push(slot);
      },
      exportSaves: () => JSON.stringify(exportSaves(), null, 1),
      importSaves: (text) => {
        const n = importSaves(text);
        for (let i = 0; i < 3 && n > 0; i++) void this.cloud.push(i);
        return n;
      },
      skipTutorial: () => {
        this.tutorial.skip();
        this.menu.tutorialActive = false;
        this.resume();
      },
      quit: () => this.quitToTitle(),
      settingsChanged: () => this.applySettings(),
      lookChanged: (look) => this.applyLook(look),
      petStats: () => this.profile.stats,
      click: () => {
        this.audio.init();
        this.audio.ui();
      },
    });
    // A language picked mid-session arrives a moment later: re-translate the open menu.
    onLanguageLoaded(() => { if (this.state !== 'playing') this.menu.show(this.menu.current); });
    // Steam Cloud: newer saves from another machine replace the local ones before you pick a slot.
    void this.cloud.pull().then(({ changed, conflicts }) => {
      if (changed.length) this.hud.toast(`☁ ${changed.length === 1 ? 'A save' : `${changed.length} saves`} restored from Steam Cloud`);
      // Played offline on two machines: the player settles each slot on the conflict screen (G29).
      if (conflicts.length) {
        this.saveConflicts = conflicts;
        this.menu.conflicts = conflicts.map((c) => this.conflictView(c));
        if (this.state === 'title') this.menu.show('conflict');
      } else if (changed.length && this.state === 'title') this.menu.show(this.menu.current);
    });

    this.inventory.onChange = () => this.refreshStats();
    this.applySettings();
    this.setupTelemetry();
    this.setupGuard();
    void native()?.info?.().then((i) => { this.nativeInfo = i; }).catch(() => undefined);
    this.initSteamCoop();
    void this.gyro.start();
    this.palette.setInk(0, true);
    window.addEventListener('resize', () => this.resize());
    // A change of display scaling without a change of window size fires no resize: watch the density itself.
    const watchDpr = (): void => {
      const mq = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      mq.addEventListener('change', () => {
        this.resize();
        watchDpr();
      }, { once: true });
    };
    watchDpr();
    this.resize();
    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'playing' || this.photo.active) this.input.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', () => {
      // Esc while typing releases the pointer: just close the chat box.
      if (!document.pointerLockElement && this.social.chatOpen) {
        this.social.closeChat();
        return;
      }
      if (!document.pointerLockElement && this.state === 'playing') this.pause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
      this.backgroundAudio(document.hidden);
    });
    // Losing focus (release QA): Alt-Tab with a controller, or another window on top, keeps the pointer unlocked, so
    // nothing above pauses the game. A solo game pauses (online, the world goes on), and the sound goes quiet.
    window.addEventListener('blur', () => {
      if (this.settings.pauseOnFocusLoss && this.state === 'playing' && !this.net) this.pause();
      this.backgroundAudio(true);
    });
    window.addEventListener('focus', () => this.backgroundAudio(false));
    // In the desktop build the shell says so directly (a minimised window may never send the page a blur).
    native()?.onWindowState?.((st) => {
      const away = st === 'blur' || st === 'minimize' || st === 'hide';
      if (away && this.settings.pauseOnFocusLoss && this.state === 'playing' && !this.net) this.pause();
      this.backgroundAudio(away);
    });
    const mapLink = new URLSearchParams(location.search).get('map');
    if (mapLink && /^[a-z0-9]{1,12}$/.test(mapLink)) window.setTimeout(() => void this.editor.fetchMap(mapLink, true), 300);
    const invite = new URLSearchParams(location.search).get('join');
    // An invite to a room on one of the regional servers (W4): only servers this build lists are trusted.
    const inviteSrv = new URLSearchParams(location.search).get('srv');
    const inviteWs = inviteSrv && configuredServers().some((x) => x.url.replace(/^http/, 'ws') + '/ws' === inviteSrv) ? inviteSrv : undefined;
    const resume = CrashGuard.takeResume();
    // What's new after an update (I2): remember the version now, show the notes over the title once.
    const news = whatsNewOnStart();
    this.setupUpdates();
    if (resume !== null && readSlot(resume)) {
      // Back from a recovery restart (H2): straight into the saved game.
      this.attract.start();
      window.setTimeout(() => this.loadSlot(resume), 300);
    } else if (invite && /^[A-Za-z0-9]{4,6}$/.test(invite)) {
      // Invite link: skip the intro and join the party's room.
      this.attract.start();
      window.setTimeout(() => this.connect(invite.toUpperCase(), 'campaign', this.zone.id, false, false, inviteWs), 300);
    } else if (!introSeen() && !new URLSearchParams(location.search).has('nointro')) this.playIntro();
    else {
      this.attract.start();
      if (news.length) this.menu.showWhatsNew(news, true);
    }
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Desktop auto-updates (I2): follow the shell's updater and say when a new version is ready. */
  private setupUpdates(): void {
    const bridge = updateBridge();
    if (!bridge) return;
    const apply = (status: UpdateStatus | null): void => {
      const was = this.updateStatus?.state;
      this.updateStatus = status;
      this.menu.onUpdateStatus(status);
      if (status?.state === 'ready' && was !== 'ready' && this.state !== 'title') this.hud.toast(`⬆ ${t(`Version ${status.version} is ready: restart to update`)}`);
    };
    bridge.onStatus(apply);
    void bridge.status().then(apply, () => {});
  }

  /** The player's language as a BCP 47 tag, for voices. */
  private voiceTag(): string {
    return LANGUAGES.find((l) => l.id === language())?.tag ?? 'en';
  }

  /**
   * Play a video full screen with sound; the game is silent and still meanwhile. `done` hears whether it played
   * (false: the file could not be played at all).
   */
  playVideo(id: VideoId, done: (played: boolean) => void, skipLabel?: string): void {
    this.menu.show('none');
    this.hud.show(false);
    this.audio.hold(true);
    this.videoPlayer.play(id, {
      volume: this.settings.masterVolume,
      skipLabel,
      done: (played) => {
        this.audio.hold(false);
        this.last = performance.now();
        done(played);
      },
    });
  }

  /**
   * The intro (first visit, or "Watch intro" on the title screen): the film, with sound; if it cannot be played,
   * the intro drawn live by the game.
   */
  playIntro(): void {
    if (this.state !== 'title' || this.intro || this.videoPlayer.open) return;
    this.playVideo('intro', (played) => {
      if (!played) return this.playIntroLive();
      markIntroSeen();
      this.titleFade = 1;
      this.menu.show('title');
      this.attract.start();
    }, 'Skip intro');
  }

  /**
   * The ending (END): after the last chapter (back to the title, saved), or from the title to watch it again.
   * A last tour of the lands in colour, THE END, the credits, and the Scribe's last line.
   */
  playFinale(): void {
    if (this.ending || this.intro || this.videoPlayer.open || this.net) return;
    if (this.state !== 'title') {
      if (this.cutscene.active || this.levelCard.open) {
        // Wait for the Level Complete card or a scene to close.
        window.setTimeout(() => this.playFinale(), 500);
        return;
      }
      this.quitToTitle();
    }
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const game = this;
    let inkBefore = this.palette.ink;
    this.menu.show('none');
    this.hud.show(false);
    this.titleFade = 0;
    this.ending = new Ending({
      get player() { return game.player; },
      get attract() { return game.attract; },
      get overlay() { return game.overlay; },
      get credits() { return game.endCredits; },
      zoneId: () => game.zone.id,
      loadZone: (id) => game.loadZone(id),
      ground: (x, z) => game.world.heightAt(x, z),
      clearEnemies: () => game.enemies.clear(),
      placeHero: (x, z, yaw) => game.player.spawn(x, z, yaw),
      showHero: (on) => game.player.model.setVisible(on),
      flash: (a) => { game.flash = Math.max(game.flash, a); },
      burst: (at, colors, n, power) => game.effects.confettiBurst(at, n, colors, power),
      boom: (near) => game.audio.firework(near),
      narrate: (text) => {
        const secs = game.voice.take(NARRATOR, text, game.voiceTag());
        if (secs === null) return 0;
        game.audio.duckMusic(secs);
        return secs;
      },
      prefetch: (lines) => game.voice.prefetch(lines.map((text) => ({ speaker: NARRATOR, text })), game.voiceTag()),
      hush: () => game.voice.stop(),
      theme: (on) => game.audio.setTheme(on ? ENDING_THEME : null),
      earned: () => {
        const c = game.story.saved.choices ?? allSlots().find((x) => !!x?.story && storyComplete(x.story))?.story?.choices;
        if (!c?.['first-page']) return null;
        const e = endingFor(c);
        return `${e.title} · ${t('Ending {0} of {1}').replace('{0}', String(ENDINGS.indexOf(e) + 1)).replace('{1}', String(ENDINGS.length))}`;
      },
      plainInk: (on) => {
        if (on) { inkBefore = game.palette.ink; game.palette.setInk(0, true); } else game.palette.setInk(inkBefore, true);
      },
      ngPlusOpen: () => storyComplete(game.story.saved) || game.ngPlus > 0 || allSlots().some((s) => !!s?.story && storyComplete(s.story)),
      done: () => {
        game.ending = null;
        game.titleFade = 1;
        game.menu.show('title');
        game.attract.start();
      },
    }, this.cam.camera);
    this.ending.start();
  }

  /** The intro drawn live by the game (the fallback when the film cannot be played). */
  playIntroLive(): void {
    if (this.state !== 'title' || this.intro) return;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const game = this;
    this.menu.show('none');
    this.hud.show(false);
    this.titleFade = 0;
    this.intro = new Intro({
      get player() { return game.player; },
      get attract() { return game.attract; },
      get overlay() { return game.overlay; },
      zoneId: () => game.zone.id,
      loadZone: (id) => game.loadZone(id),
      spawn: (kind, x, z) => game.enemies.spawn(kind, x, z, -2),
      clearEnemies: () => game.enemies.clear(),
      flash: (a) => { game.flash = Math.max(game.flash, a); },
      slamSound: () => game.audio.titleSlam(),
      music: (level) => { game.introMusic = level; },
      narrate: (text) => {
        // The Scribe tells the intro (V1): only a recorded take, never the robotic synthesiser.
        const secs = game.voice.take(NARRATOR, text, game.voiceTag());
        if (secs === null) return 0;
        game.audio.duckMusic(secs);
        return secs;
      },
      prefetch: (lines) => game.voice.prefetch(lines.map((text) => ({ speaker: NARRATOR, text })), game.voiceTag()),
      hush: () => game.voice.stop(),
      done: () => {
        game.intro = null;
        game.titleFade = 1;
        game.menu.show('title');
        game.attract.start();
      },
    }, this.cam.camera);
    this.intro.start();
  }

  private openChat(): void {
    this.input.clear();
    this.social.openChat((text) => {
      this.social.line(this.player.name, text, 'self');
      if (this.net?.connected) this.send({ k: 'chat', text });
      else if (!this.chatHintShown) {
        this.chatHintShown = true;
        this.social.line('', 'Playing solo, host or join a co-op room to chat with friends.', 'system');
      }
    }, () => this.input.clear());
  }

  /** Emote wheel choice: play an emote, or mark the spot under the crosshair for the party. */
  private useWheelSlot(slot: number): void {
    const s = WHEEL_SLOTS[slot];
    if (!s) return;
    if (s.emote !== null) {
      if (this.player.playEmote(s.emote)) this.send({ k: 'emote', e: s.emote });
      return;
    }
    const p = this.player.aimPoint(this.cam);
    this.social.ping(p, this.player.name, true);
    this.effects.spawnBeam(p, 25, 1.4, 0xe0102f);
    this.audio.uiConfirm();
    this.send({ k: 'ping', p: [p.x, p.y, p.z] });
  }

  // --- Save slots -------------------------------------------------------------------------------
  private newGame(slot: number, zone: ZoneId): void {
    deleteSlot(slot);
    this.setNgPlus(0);
    this.slotZones = {};
    this.slotCreated = Date.now();
    this.playTime = 0;
    this.waypoint = null;
    this.ultCharge = 0;
    this.inventory.fromJSON(null);
    this.story.load(NEW_STORY);
    this.levels.load(null);
    this.startGame('campaign', zone, false, slot, () => this.saveNow(true));
  }

  /** New Game+ (F21): the story again from the start, keeping gear, shards and look; tougher Yakshas, richer rewards. */
  private newGamePlus(slot: number, scribe = false): void {
    const data = readSlot(slot);
    if (!data) return;
    this.slotZones = {};
    this.slotCreated = Date.now();
    this.playTime = data.playTime;
    this.waypoint = null;
    this.ultCharge = 0;
    this.inventory.fromJSON(data.inventory);
    this.story.load(NEW_STORY);
    this.setNgPlus((data.ngPlus ?? 0) + 1);
    this.setScribe(scribe);
    this.settings.look = data.look;
    this.settings.hero = data.hero;
    if (data.loadout.length) this.settings.loadout = data.loadout;
    this.applyLook(data.look);
    this.applySettings();
    this.startGame('campaign', ZoneId.Meadows, false, slot, () => {
      this.saveNow(true);
      this.hud.showBanner(this.scribe ? `NEW GAME+ ${this.ngPlus} · THE SCRIBE’S TEST` : `NEW GAME+ ${this.ngPlus}`, this.scribe ? 'Every line you write must be your best' : 'The Yakshas come remixed and stronger, and the Wardens hold a fourth phase', 5);
    });
  }

  /** New Game+ cycle of the slot being played (0 = first playthrough). */
  ngPlus = 0;
  /** This cycle is played under the Scribe's Test (L2). */
  scribe = false;
  private setScribe(on: boolean): void {
    this.scribe = on && this.ngPlus > 0;
    EnemyManager.scribe = this.scribe;
    if (this.player) {
      this.player.perfectScale = this.scribe ? SCRIBES_TEST.perfectWindow : 1;
      this.player.regen = !this.scribe;
    }
  }
  /** Rewards under the Scribe's Test (in the campaign only). */
  private scribeReward(): number {
    return this.scribe && this.siege.mode === 'campaign' ? SCRIBES_TEST.reward : 1;
  }
  private setNgPlus(n: number): void {
    this.ngPlus = n;
    EnemyManager.ngPlus = n;
    this.applyAscension();
  }

  /** Ascension (G16): push the rules in force into enemy scaling and the player's stats. */
  applyAscension(): void {
    const m = this.ascension?.mods();
    EnemyManager.asc = m ? { hp: m.enemyHp, wardenHp: m.wardenHp, speed: m.enemySpeed, mask: m.maskChance } : { hp: 1, wardenHp: 1, speed: 1, mask: 0 };
    if (this.player) this.refreshStats();
  }

  private loadSlot(slot: number, then?: () => void): void {
    const data = readSlot(slot);
    if (!data) return;
    this.setNgPlus(data.ngPlus ?? 0);
    this.setScribe(data.scribe ?? false);
    this.slotZones = data.zones;
    this.slotCreated = data.created;
    this.playTime = data.playTime;
    this.inventory.fromJSON(data.inventory);
    this.story.load(data.story ?? NEW_STORY);
    this.levels.load(data.levels as Parameters<LevelFlow['load']>[0]);
    this.settings.look = data.look;
    this.settings.hero = data.hero;
    if (data.loadout.length) this.settings.loadout = data.loadout;
    this.applyLook(data.look);
    this.applySettings();
    this.startGame('campaign', data.zone, false, slot, () => {
      const [x, , z] = data.pos;
      if (Math.hypot(x, z) < 320) {
        this.player.spawn(x, z, data.pos[1]);
        this.cam.yaw = data.pos[1];
        this.cam.snapTo(this.player.pivot(new THREE.Vector3()));
      }
      this.player.kills = data.kills;
      this.ultCharge = data.ult;
      // A save picks up where the story left off: recap it, and don't fly over the land the hero is already in.
      this.recapPending = true;
      this.flyoverZone = data.zone;
      this.waypoint = data.waypoint;
      this.hud.toast(restoredSlots.has(slot)
        ? `Slot ${slot + 1} was damaged, loaded its backup from the save before`
        : `Loaded slot ${slot + 1} · ${formatPlayTime(data.playTime)} played`);
      then?.();
    });
  }

  /**
   * The level map: play a level. The open one carries on the story (travelling to its land); a finished one is
   * replayed from its start for stars and a better time while the story waits where it stands; a locked one says
   * which level opens it. From the title screen, the latest save is opened first.
   */
  playLevel(n: number): void {
    const idx = n - 1;
    const ch = STORY_CHAPTERS[idx];
    if (!ch) return;
    if (this.slot === null) {
      const latest = allSlots().map((d, i) => ({ d, i })).filter((x): x is { d: SaveData; i: number } => !!x.d).sort((a, b) => b.d.updated - a.d.updated)[0];
      if (!latest) return;
      this.menu.show('none');
      this.loadSlot(latest.i, () => this.playLevel(n));
      return;
    }
    const real = this.story.saved.chapter;
    const say = (text: string): void => {
      this.hud.toast(text);
      this.menu.setStatus(text);
    };
    if (!Tutorial.done()) return say(t('Finish training to open Level 1'));
    if (idx > real) return say(t('Locked: finish Level {0} to open Level {1}').replace('{0}', String(real + 1)).replace('{1}', String(n)));
    if (this.remotes.size > 0 && idx !== real) return say(t('Replays are for solo play'));
    if (idx === real) this.story.endReplay();
    else if (this.story.replaying !== idx) {
      this.story.endReplay();
      if (this.replayRun === undefined) this.replayRun = this.levels.run;
      this.story.replay(idx);
      this.levels.run = null;
    }
    this.menu.show('none');
    if (this.state === 'paused') this.resume();
    if (ch.zone !== this.zone.id) {
      this.saveNow(true);
      this.startGame('campaign', ch.zone, false, this.slot);
    } else if (idx !== real) this.hud.toast(t('Replaying Level {0}: your story waits where you left it').replace('{0}', String(n)));
  }

  /** Re-apply this slot's saved progress to the freshly loaded zone. */
  private applyZoneProgress(): void {
    const p = this.slotZones[this.zone.id];
    if (!p) return;
    this.missions.restore(p.missions);
    this.siege.restore(p.captured, p.victory);
    this.syncBanners();
  }

  /** Write the active slot (solo campaign only). */
  saveNow(silent = false): void {
    if (this.slot === null || this.net || this.siege.mode !== 'campaign' || this.state === 'title') return;
    const progress: ZoneProgress = {
      captured: this.siege.sites.filter((s) => s.state === 2).map((s) => s.id),
      victory: this.siege.phase === 'victory',
      missions: this.missions.doneIds(),
      ...this.outposts.state(),
    };
    // A taken fort is saved with the freed camps (X4).
    if (this.forts.taken && this.forts.id) progress.camps = [...(progress.camps ?? []), this.forts.id];
    this.slotZones[this.zone.id] = progress;
    const p = this.player;
    const ok = writeSlot({
      v: 1, slot: this.slot, created: this.slotCreated || Date.now(), updated: Date.now(), playTime: this.playTime,
      zone: this.zone.id, pos: [p.pos.x, p.yaw, p.pos.z], kills: p.kills, ult: this.ultCharge,
      look: this.settings.look, hero: this.settings.hero, loadout: this.settings.loadout as SaveData['loadout'],
      waypoint: this.waypoint, zones: this.slotZones, inventory: this.inventory.toJSON(), story: this.story.saved, ngPlus: this.ngPlus, scribe: this.scribe, levels: this.replayRun !== undefined ? { ...this.levels.toJSON(), run: this.replayRun } : this.levels.toJSON(),
    });
    this.saveT = 60;
    if (ok) {
      void this.cloud.push(this.slot);
      mirrorNow();
    }
    if (ok && !silent) this.hud.saving();
  }

  /** Leaving the title screen: stop the intro and the attract-mode bot. */
  private leaveTitle(): void {
    this.social.clear();
    this.intro?.abort();
    this.intro = null;
    this.ending?.abort();
    this.ending = null;
    // An interrupted story cutscene must not leave the story waiting for it to end.
    const story = this.cutscene.active;
    this.cutscene.abort();
    if (story) this.story.load({ ...this.story.progress });
    this.boons?.close();
    this.attract.stop();
    this.titleFade = 0;
    this.overlay.fade(0);
    this.introMusic = 0;
  }

  // --- GameContext ----------------------------------------------------------------------------
  /** Story chapters run in the solo campaign once the tutorial is done. */
  get storyOn(): boolean {
    return !this.net && this.siege.mode === 'campaign' && this.state !== 'title' && !this.tutorial.active && !this.customMap;
  }

  get isAuthority(): boolean {
    return this.authority;
  }

  targets(): TargetInfo[] {
    const list: TargetInfo[] = [];
    if (this.state === 'playing' || this.state === 'paused' || (this.state === 'title' && this.attract.mode === 'fight')) {
      if (!this.spectating) list.push({ id: this.localId, pos: this.player.pos, alive: !this.player.downed, crow: this.player.isCrow, name: this.player.name, vis: (this.stealth?.vis ?? 1) * perksFor(this.settings.hero).stealth * (this.notoriety?.vis() ?? 1), crouch: this.player.isCrouching, sprint: this.player.isSprinting, aiming: this.player.aiming || this.player.drawing, disguise: this.captives?.disguisedAs ?? undefined });
    }
    for (const r of this.remotes.values()) if (!r.spectator) list.push({ id: r.id, pos: r.pos, alive: !r.downed, crow: r.isCrow, name: r.name });
    list.push(...this.powers.targets());
    if (this.state === 'playing' || this.state === 'paused') list.push(...this.festivals.targets());
    // A field battle (W5): the enemy host fights your army as well as you.
    if (this.state === 'playing' && this.militia?.battle) list.push(...this.militia.targets());
    return list;
  }

  damagePlayer(id: string, dmg: number, from: THREE.Vector3): void {
    if (id === PERAHERA_TARGET) {
      this.festivals.damage(dmg);
      return;
    }
    if (id.startsWith('decoy:')) {
      this.powers.damageDecoy(id, dmg);
      return;
    }
    if (this.militia.hurt(id, dmg)) return;
    if (id === this.localId) this.player.takeDamage(this.state === 'title' ? dmg * 0.35 : dmg * (this.siege.mode === 'campaign' ? (1 + 0.25 * this.ngPlus) * this.ascension.mods().enemyDamage * (this.scribe ? SCRIBES_TEST.enemyDamage : 1) : 1) * this.damageTaken(), from, this.cam.yaw);
    else this.send({ k: 'hurt', to: id, dmg, from: [from.x, from.y, from.z] });
  }

  damageEnemy(enemyId: number, dmg: number, ink: number, head: boolean, dir: THREE.Vector3): void {
    if (enemyId >= SEAL_ID) {
      if (this.authority) this.colossus.damage(enemyId, dmg);
      else this.send({ k: 'hit', e: enemyId, dmg, i: ink, head, dir: [dir.x, dir.y, dir.z] });
      return;
    }
    if (this.authority) this.enemies.applyDamage(enemyId, dmg, ink, head, dir, this.localId);
    else this.send({ k: 'hit', e: enemyId, dmg, i: ink, head, dir: [dir.x, dir.y, dir.z] });
  }

  send(e: GameEvent): void {
    this.net?.sendEvent(e);
  }

  shake(amount: number): void {
    this.cam.addShake(amount);
  }

  hitStop(seconds: number): void {
    this.hitStopT = Math.max(this.hitStopT, seconds);
  }

  enemyLabel(plural: boolean): string {
    const ogre = this.settings.enemyLabel === 'ogres';
    return plural ? (ogre ? 'OGRES' : 'YAKSHAS') : ogre ? 'Ogre' : 'Yaksha';
  }

  // --- Lifecycle ------------------------------------------------------------------------------
  private makeSiege(mode: GameMode): Siege {
    return new Siege(this, this.enemies, {
      onWave: (_site, wave, total) => {
        if (this.siege.mode === 'endless' && !this.tutorial.active) this.profile.add('wave', wave);
        if (this.siege.mode === 'endless' && !this.tutorial.active && this.challenges.wave(wave)) {
          this.postScore('endless-daily', wave);
          this.postScore('endless-best', wave);
        }
        this.hud.showBanner(total ? `WAVE ${wave} / ${total}` : `WAVE ${wave}`, `${this.enemyLabel(true)} pour from the red stains`);
        this.audio.stinger('wave');
      },
      onCaptured: () => this.onSiteCaptured(),
      onBossSpawn: () => this.onBossSpawn(),
      onVictory: () => this.onVictory(),
      onSiteChanged: () => this.syncBanners(),
      onOmen: (c) => this.onOmen(c),
    }, mode, this.zone);
  }

  /** Swap the whole world to another zone (terrain, landmarks, palette accents). */
  loadZone(id: ZoneId): void {
    if (id === this.zone.id && this.world) return;
    if (DEMO && !demoAllows(id)) return this.demoLocked();
    this.guard.phase(`loading ${zoneById(id).name}`);
    const world = this.beginZone(id);
    for (const _ of world.stages()) { /* build synchronously */ }
    this.finishZone(world);
  }

  private spawnWildlife(): void {
    this.wildlife = new Wildlife(this.zone.id, this);
    this.scene.add(this.wildlife.group);
  }

  /** Zone switch behind the ink loading screen: builds one stage per frame. */
  async loadZoneAsync(id: ZoneId): Promise<void> {
    if (this.loading) return;
    if (DEMO && !demoAllows(id)) return this.demoLocked();
    this.loading = true;
    this.menu.show('none');
    this.hud.show(false);
    this.loadingScreen.show(zoneById(id));
    const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => window.setTimeout(r, 0)));
    await nextFrame();
    this.guard.phase(`loading ${zoneById(id).name}`);
    try {
      let world = this.beginZone(id);
      try {
        let i = 0;
        for (const label of world.stages()) {
          this.loadingScreen.progress(++i / (World.STAGE_COUNT + 1), label);
          await nextFrame();
        }
      } catch (e) {
        // One retry from scratch (H2): a stage that failed once usually builds the second time.
        this.telemetry.capture(e, 'error');
        this.loadingScreen.progress(0.5, 'Redrawing the map');
        world.dispose();
        world = new World(this.palette, this.zone, this.zoneMats, true);
        for (const _ of world.stages()) { /* build synchronously */ }
      }
      this.finishZone(world);
    } catch (e) {
      // Never leave the player on a loading screen that will not finish.
      this.loading = false;
      this.loadingScreen.hide();
      this.guard.fail(e);
      throw e;
    }
    await this.awaitLandModels();
    this.loadingScreen.progress(1, 'Unrolling the map');
    await this.warmShaders();
    await nextFrame();
    this.prefetchModels();
    this.zoneMap();
    this.loading = false;
    this.last = performance.now();
    this.loadingScreen.hide();
  }

  /**
   * Behind the land's loading screen, wait for its models (docs/CHARACTER-MODELS.md, "Loading"): whatever
   * the land asked for while it was built (props, animals, trees), and the people every land has (you, your
   * companion, the Yaksha brutes, townsfolk and villagers, the human enemies). Loaded once, they stay for
   * every land after. At most LAND_MODEL_WAIT_MS: on a slow connection the figures built in code stand in
   * and the models arrive while you play.
   */
  private async awaitLandModels(): Promise<void> {
    preloadBody(this.settings.look.model ?? 'ranger');
    preloadBody('goblin');
    for (const id of NPC_MODELS) preloadBody(id);
    if (this.settings.pet === 'lion' || this.settings.pet === 'horse') preloadQuad(this.settings.pet);
    preloadQuad('horse');
    const n = World.STAGE_COUNT + 1;
    await settleLoads(LAND_MODEL_WAIT_MS, (done, total) => {
      this.loadingScreen.progress((n - 1 + (total ? done / total : 1)) / n, total ? `Calling the people (${done}/${total})` : 'Calling the people');
    });
  }

  /**
   * Fetch the models no land has asked for yet, one after another in idle time, so the next land's loading
   * screen has nothing to download (the bytes are kept until a model is asked for). Not on the desktop
   * build: its models are on disk already.
   */
  private prefetchModels(): void {
    if (native()) return;
    prefetchIdle([...BODY_FILES, ...QUAD_FILES, ...PROP_FILES, NATURE_FILE, RAVEN_FILE].map(modelUrl), modelRequested);
  }

  /**
   * Compile every shader the scene needs before it is shown (G25), in
   * parallel where the browser supports it, so the first frames of a new
   * land don't stall one compile at a time. Behind the boot and loading
   * screens; the WebGPU path compiles its own pipelines.
   */
  async warmShaders(): Promise<void> {
    if (this.gpu) return;
    // No frames meanwhile: a render would compile what's missing synchronously after all.
    this.warming = true;
    try {
      await this.renderer.compileAsync(this.scene, this.cam.camera);
    } catch {
      /* the first frame compiles whatever is left */
    } finally {
      this.warming = false;
      this.last = performance.now();
    }
  }

  private warming = false;

  private beginZone(id: ZoneId): World {
    if (this.wildlife) {
      this.scene.remove(this.wildlife.group);
      this.wildlife.dispose();
      this.wildlife = null;
    }
    this.colossus?.reset();
    this.colossusT = -1;
    this.enemies.clear();
    // Spare Yaksha bodies are dressed for this land's family (K5).
    YakshaModel.drain();
    this.powers?.clear();
    this.loot.clear();
    this.thrown?.clear();
    if (this.player) this.player.thrownOut = false;
    this.zone = zoneById(id);
    setTerrainZone(this.zone.id);
    this.audio.setZone(this.zone.id);
    this.telemetry.track('zone_enter', { zone: this.zone.key });
    this.palette.setZone(this.zone);
    this.applyWorldLook();
    this.scene.remove(this.world.group);
    this.world.dispose();
    return new World(this.palette, this.zone, this.zoneMats, true);
  }

  private comboCount = 0;
  private comboAt = -99;

  /** An ink reaction's visuals, label, sound and the combo meter (README §7.5). */
  private playReaction(r: ReactionDef, at: THREE.Vector3, mine: boolean): void {
    const fx = this.effects;
    const up = at.clone().setY(at.y + 1.2);
    switch (r.key) {
      case 'steam':
        fx.ring(at, 4.5, 0xdfe6ea, 0.6);
        fx.bubbleBurst(up, 26, 1.6);
        fx.dust(at, 12, 2.5);
        this.audio.explosion();
        break;
      case 'wildfire':
        fx.ring(at, 6.5, 0xf06a1c, 0.6);
        for (let k = 0; k < 24; k++) fx.ember(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 9, Math.random() * 1.5, (Math.random() - 0.5) * 9)));
        this.audio.explosion();
        break;
      case 'overgrowth':
        fx.ring(at, 7, 0x3f8a3a, 0.7);
        fx.flowerField(at, 7, 3);
        this.audio.bloom();
        break;
      case 'shatter':
        fx.shardBurst(up, 34, 10, 0x111111);
        fx.inkStar(up, 2.2);
        this.audio.slam();
        this.hitStop(0.06);
        break;
      case 'pinned':
        fx.ring(at, 2.2, 0x1e3bd6, 0.5);
        fx.inkStar(up, 1.6, 0x1e3bd6);
        this.audio.tether();
        break;
      case 'thorns':
        fx.ring(at, 4.5, 0xf2c22e, 0.5);
        fx.shardBurst(up, 30, 9, 0xb58a12);
        this.audio.slam();
        break;
    }
    this.hud.reactionText(up.setY(up.y + 1), r.name, r.css);
    if (at.distanceTo(this.player.pos) < 30) this.shake(0.25);
    // Chained reactions near you build the team combo; your own pay out.
    if (at.distanceTo(this.player.pos) > 45) return;
    this.comboCount = this.time - this.comboAt < COMBO_WINDOW ? this.comboCount + 1 : 1;
    this.comboAt = this.time;
    this.hud.setCombo(this.comboCount, r.name, r.css);
    this.profile.add('combo', this.comboCount);
    this.profile.discover(`react-${r.key}`);
    if (mine) {
      this.gainXp(XP.reaction);
      this.challenges.bump('reaction');
      this.profile.add('reaction');
      if (Math.random() < 0.25) this.gainMaterial('mat-petal', 1, at);
      if (this.player.skills.reactionInk > 0) this.player.addInk(this.player.skills.reactionInk);
      this.ultCharge = Math.min(ULT_KILLS, this.ultCharge + 1 + this.player.skills.reactionUlt);
      this.inventory.addShards(2 * this.comboCount);
      this.tutStats.reactions = (this.tutStats.reactions ?? 0) + 1;
    }
  }

  /** A storm's lightning strike landing (README §8.4). */

  /** The season right now (README §8.5): the calendar, or the one pinned in settings. */
  season: Season = SPRING;
  private seasonSeen = -1;
  private seasonDrift = { color: new THREE.Color(), amount: 0 };

  private updateSeason(realDt: number, playing: boolean): void {
    const pin = this.settings.season === 'auto' ? null : (SEASON_SETTINGS.indexOf(this.settings.season) - 1) as Season;
    const st = pin !== null ? { season: pin, prev: pin, blend: 1 } : seasonState(this.weather.clock());
    this.season = st.season;
    this.weather.season = pin;
    const zone = this.zone.id;
    const c = climateOf(zone);
    this.world.setSeason(st.prev, st.season, st.blend);
    const mixOf = (f: (s: Season) => number): number => f(st.prev) + (f(st.season) - f(st.prev)) * st.blend;
    const k = Math.min(1, realDt * 0.8);
    const pal = this.palette;
    pal.snowCover += (mixOf((s) => snowCover(c, s)) - pal.snowCover) * k;
    SNOW_COVER.value = pal.snowCover * (1 - this.palette.sketch);
    pal.autumn += (mixOf((s) => (s === AUTUMN && c !== 'tropical' && c !== 'none' ? 1 : 0)) - pal.autumn) * k;
    pal.spring += (mixOf((s) => (s === SPRING && c !== 'none' ? 1 : 0)) - pal.spring) * k;
    const d = driftFor(c, st.season);
    this.seasonDrift.color.setHex(d.color);
    this.seasonDrift.amount += (d.amount * st.blend - this.seasonDrift.amount) * k;
    const key = zone * 10 + st.season;
    if (playing && key !== this.seasonSeen) {
      const first = this.seasonSeen < 0 || Math.floor(this.seasonSeen / 10) !== zone;
      this.seasonSeen = key;
      if (c !== 'none') {
        const def = seasonDef(zone, st.season);
        this.hud.toast(`${def.icon} ${first ? '' : `${t('The season turns')}: `}${t(def.name)} · ${t(def.effects)}`);
      }
    }
  }

  lightning(at: THREE.Vector3): void {
    this.powers.bolt(at);
    const d = at.distanceTo(this.player.pos);
    this.flash = Math.max(this.flash, d < 60 ? 0.55 : 0.3);
    if (d < 30) this.shake(0.6 * (1 - d / 30));
    this.audio.thunder(d);
    this.effects.ring(at, 7, 0x111111, 0.6);
    this.effects.inkStar(at.clone().setY(at.y + 1), 3, 0xf2d22e);
    this.effects.splat(at, 3.5, 0x111111, 10);
    this.effects.dust(at, 10, 3);
    if (this.isAuthority) {
      this.enemies.areaDamage(at, 4.5, 70, 6, 'storm');
      for (const e of this.enemies.enemies.values()) if (e.alive && e.pos.distanceTo(at) < 4.5) this.enemies.stun(e.id, 1.5);
    }
    const p = this.player;
    if (!p.downed && !p.isCrow && d < 3.5) p.takeDamage(28, at, this.cam.yaw);
    // Thunder charges the ultimate when it lands near you.
    else if (d < 30 && this.state === 'playing') this.ultCharge = Math.min(ULT_KILLS, this.ultCharge + 1);
  }

  private finishZone(world: World): void {
    this.world = world;
    this.grass.clearWear();
    // WebGPU: bake the new land's height and grass map, and give its foliage and props their node versions before the first frame.
    this.gpuExtras?.bake();
    this.gpuExtras?.adapt(world.group);
    this.weather.reset();
    this.weather.snap();
    this.scene.add(this.world.group);
    this.spawnWildlife();
    this.siege = this.makeSiege(this.siege.mode);
    this.syncBanners();
    this.player.exitVehicle();
    this.vehicles.load(this.zone);
    this.enemies.zoneId = this.zone.id;
    this.enemies.maskChance = this.zone.id === ZoneId.Lanka ? 0.35 : 0.22;
    this.missions.load(this.zone.id);
    this.civilians.load(this.world.city, this.zone.id * 97 + 13);
    this.loadCrowd();
    this.villagers?.load(this.world.villages);
    this.bounties?.load(this.zone.id);
    this.archery?.load(this.zone.id);
    this.tournament?.load(this.zone.id);
    this.shrines?.load(this.zone.id);
    this.champions?.load(this.zone.id);
    this.crafts?.load(this.zone.id);
    this.hunting?.load(this.zone.id);
    this.taming?.load(this.zone.id);
    this.rebuilding?.load();
    this.stronghold?.load(this.zone.id);
    this.husbandry?.load(this.zone.id);
    this.keepGuard?.setStyle(this.world.city.def.style);
    this.vault?.load(this.zone.id);
    this.disasters?.load(this.zone.id);
    this.scrolls?.load(this.zone.id);
    this.gauntlet?.load(this.zone.id);
    this.tower?.load(this.zone.id);
    this.lore?.load(this.zone.id);
    this.home?.load(this.zone.id);
    this.bossRaid?.load(this.zone.id);
    this.lastStrike.clear();
    this.tactics?.load(this.world.city);
    this.notoriety?.load(this.world.city);
    this.ziplines?.load(this.world.city);
    this.chases?.load(this.world.city);
    this.harbour?.load(this.zone.id === ZoneId.Lanka);
    this.restoration?.load(this.world.city);
    this.ascension?.load(this.world.city);
    this.guildHall?.load(this.world.city);
    this.applyAscension();
    if (this.restoration) this.refreshStats();
    this.checkpoint = null;
    this.player.spawn(this.zone.spawn[0], this.zone.spawn[1], this.zone.spawnYaw);
  }

  private startGame(mode: GameMode, zone: ZoneId = this.zone.id, forceTutorial = false, slot: number | null = null, after?: () => void): void {
    // A different save: what it already had open needs no introduction (G28).
    this.featuresSeen = null;
    this.recapPending = false;
    this.flyoverZone = -1;
    this.sinceStart = 0;
    this.dailyPending = false;
    // Yabusame races run on the Yamato track.
    if (mode === 'race') zone = ZoneId.Yamato;
    if (DEMO && !demoAllows(zone)) zone = ZoneId.Meadows;
    this.audio.init();
    this.profile.discover(`hero-${this.settings.hero}`);
    this.runBoons = [];
    this.boons.close();
    if (zone !== this.zone.id && !this.syncZoneLoads) {
      // Show the loading screen, then come back with the zone ready.
      this.leaveTitle();
      void this.loadZoneAsync(zone).then(() => this.startGame(mode, zone, forceTutorial, slot, after));
      return;
    }
    this.leaveTitle();
    this.telemetry.track('mode_start', { mode, zone: this.zone.key, online: !!this.net, tutorial: forceTutorial, quality: this.settings.quality });
    this.tutorial.stop();
    this.slot = mode === 'campaign' ? slot : null;
    // New Game+ toughness only applies to the slot's campaign.
    if (this.slot === null) {
      this.ngPlus = 0;
      this.setScribe(false);
    }
    EnemyManager.ngPlus = this.ngPlus;
    this.colossus.reset();
    this.colossusT = -1;
    this.saveT = 60;
    this.loadZone(zone);
    this.player.exitVehicle();
    for (const v of this.vehicles.vehicles) v.reset();
    this.enemies.clear();
    this.powers?.clear();
    this.loot.clear();
    this.siege = this.makeSiege(mode);
    this.syncBanners();
    this.player.spawn(this.zone.spawn[0], this.zone.spawn[1], this.zone.spawnYaw);
    this.player.kills = 0;
    this.player.ink = 100;
    this.player.setInk(0);
    this.palette.setInk(0, true);
    this.cam.yaw = this.zone.spawnYaw;
    this.cam.pitch = -0.1;
    this.cam.snapTo(this.player.pivot(new THREE.Vector3()));
    this.state = 'playing';
    this.menu.inGame = true;
    this.menu.show('none');
    this.hud.show(true);
    this.input.enabled = true;
    this.input.requestPointerLock();
    this.time = 0;
    if (mode === 'campaign') {
      this.hud.showBanner(t(this.zone.name).toUpperCase(), this.zone.subtitle, 4);
      // The streak waits until the tutorial and any opening scene are out of the way (playtest: it covered the first tutorial card).
      this.dailyPending = slot !== null;
    } else if (mode === 'wanted') {
      this.hud.showBanner('WANTED', 'Blend into the crowd · find your target · trust no one', 4.5);
    } else if (mode === 'war') {
      this.hud.showBanner('BANNER WAR', 'Hold the banner sites · banish rival archers', 4);
    } else if (mode === 'duel') {
      this.hud.showBanner('ARCHERY DUEL', 'Ranked 1v1 · best of five rounds · down your rival or out-damage them', 4);
    } else if (mode === 'race') {
      this.hud.showBanner('YABUSAME RACE', 'Ranked · two riders, three boards, best of three heats', 4);
    } else {
      this.hud.showBanner('ENDLESS SIEGE', 'Plant the banner. Hold as long as you can.', 4);
    }
    if (this.slot !== null) this.applyZoneProgress();
    const zp = this.slot !== null ? this.slotZones[this.zone.id] : undefined;
    if (mode === 'campaign' && !this.customMap) this.outposts.load(this.zone.id, { camps: zp?.camps ?? [], shrines: zp?.shrines ?? [] });
    else this.outposts.clear();
    // The land's fort (X4), taken or not as the save says.
    if (mode === 'campaign' && !this.customMap) {
      this.forts.load(this.zone.id, (zp?.camps ?? []).includes(fortId(this.zone.id)), this.world.fortAt);
    } else this.forts.clear();
    // The land's battlefield and its standards (W5).
    this.battle.load(this.zone.id, mode === 'campaign' && !this.customMap ? this.world.battleAt : null);
    this.fortRaid.load();
    // Jars, lanterns, hives, bells, logs, crates and pots round the land (X8).
    if (mode === 'campaign' && !this.customMap) this.loadProps();
    else this.props.clear();
    this.territory.load(this.zone.id);
    // First campaign run in Bone Meadows starts the guided tutorial.
    const firstRun = mode === 'campaign' && this.zone.id === ZoneId.Meadows && !this.net && !Tutorial.done();
    if (forceTutorial || firstRun) this.tutorial.start();
    after?.();
  }

  private pause(): void {
    if (this.state !== 'playing') return;
    if (this.social.wheelOpen) this.social.closeWheel();
    this.social.closeChat();
    this.menu.tutorialActive = this.tutorial.active && this.tutorial.skippable;
    this.saveNow();
    this.state = 'paused';
    this.input.enabled = false;
    this.input.clear();
    this.input.exitPointerLock();
    this.audio.drawStop();
    this.player.drawing = false;
    this.menu.inGame = true;
    this.menu.show('pause');
  }

  private resume(): void {
    if (this.state !== 'paused') return;
    this.closeMapView();
    this.state = 'playing';
    this.menu.show('none');
    this.input.enabled = true;
    this.input.requestPointerLock();
    this.last = performance.now();
  }

  private quitToTitle(): void {
    this.saveNow();
    if (this.customMap) {
      // Drop the custom props and sites with a fresh copy of the zone.
      this.customMap = null;
      window.setTimeout(() => this.loadZone(this.zone.id), 0);
    }
    if (this.spectating) {
      this.spectating = false;
      this.player.model.setVisible(true);
    }
    this.replay.clear();
    this.slot = null;
    this.tutorial.stop();
    this.menu.tutorialActive = false;
    this.closeMapView();
    this.waypoint = null;
    this.social.clear();
    this.stopSteamHost();
    this.steamJoined = false;
    this.net?.close();
    this.net = null;
    for (const r of this.remotes.values()) r.dispose();
    this.remotes.clear();
    this.authority = true;
    this.localId = 'local';
    this.enemies.clear();
    this.powers?.clear();
    this.loot.clear();
    this.siege = this.makeSiege('campaign');
    this.syncBanners();
    this.state = 'title';
    this.input.enabled = false;
    this.input.exitPointerLock();
    this.hud.show(false);
    this.menu.inGame = false;
    this.menu.show('title');
    this.player.spawn(this.zone.spawn[0], this.zone.spawn[1], this.zone.spawnYaw);
    this.player.exitVehicle();
    this.player.setInk(0);
    this.attract.start();
    this.palette.setInk(0, true);
  }

  // --- Online ---------------------------------------------------------------------------------
  /** Public flag for rooms we created (null when joined, so a migrated host keeps the listing). */
  private roomPub: boolean | null = null;
  private metaT = 0;
  private presenceT = 0;
  /** Steam stats are mirrored about once a minute when they changed. */
  private steamStatsT = 0;
  private steamStatsSig = '';
  private readonly cloud = new CloudSaves();

  // --- Steam relay co-op (L1) -----------------------------------------------------------------
  /** Steam is running and the desktop shell can relay co-op. */
  private steamCoop = false;
  /** The next room we create is advertised on a Steam lobby. */
  private steamWantHost = false;
  /** Our room is open to Steam friends. */
  private steamHosting = false;
  /** We are in a friend's game through Steam. */
  private steamJoined = false;

  /** Listen for Steam invites, and pick up one that launched the game. */
  private initSteamCoop(): void {
    const bridge = native()?.steamNet;
    if (!bridge) return;
    void bridge.available().then((on) => {
      this.steamCoop = on;
      if (!on) return;
      bridge.on('steamnet:join', (info) => this.joinSteam(info));
      void bridge.pending().then((info) => {
        if (info) this.joinSteam(info);
      });
    }).catch(() => undefined);
  }

  /** A friend's invite was accepted (in the overlay, the friends list, or the launch that started us). */
  private joinSteam(info: SteamJoin): void {
    if (this.steamJoined && this.net?.room === info.room) return;
    if (this.state !== 'title') this.saveNow();
    this.stopSteamHost();
    this.steamJoined = true;
    this.spectating = false;
    const who = info.hostName || t('your friend');
    this.menu.setStatus(`Joining ${who} through Steam…`);
    this.hud.toast(`Joining ${who} through Steam…`);
    const zone = info.zone in ZoneId ? (info.zone as ZoneId) : this.zone.id;
    this.connect(info.room, 'campaign', zone, false, false, `steam:${info.host}`);
  }

  /** Our room has its welcome: open it to Steam friends if that is what was asked. */
  private openSteamLobby(room: string, mode: GameMode, zone: ZoneId): void {
    if (!this.steamWantHost) return;
    this.steamWantHost = false;
    const bridge = native()?.steamNet;
    if (!bridge) return;
    void bridge.host(room, { mode, zone }).then((r) => {
      if (!r.ok) {
        this.hud.toast(r.error ?? 'Steam could not create a lobby.');
        return;
      }
      this.steamHosting = true;
      this.hud.showBanner('STEAM CO-OP', 'Friends can join from your invite or their friends list', 5);
      void bridge.invite();
    }).catch(() => this.hud.toast('Steam could not create a lobby.'));
  }

  private stopSteamHost(): void {
    if (this.steamHosting) void native()?.steamNet?.stopHost();
    this.steamHosting = false;
  }

  /** The WebSocket URL of the regional server the current room is on ('' = this page's server). */
  private netServer = '';

  /** Player 2 can play: solo, in the world (not online, not in the editor or the tutorial). */
  private couchOk(): boolean {
    return this.state === 'playing' && !this.net && !this.customMap && !this.tutorial.active;
  }

  /** Where the player plays from (W4): their setting, or a guess from the time zone. */
  private region(): string {
    return playerRegion(this.settings.onlineRegion);
  }

  private connect(code: string, mode: GameMode, zone: ZoneId, pub = false, dedicated = false, url?: string): void {
    if (mode === 'race') zone = ZoneId.Yamato;
    if (!url) this.steamJoined = false;
    // The regional server this room lives on (for invites); Steam links and this page's server need none.
    this.netServer = url && !url.startsWith('steam:') ? url : '';
    this.roomPub = code ? null : pub;
    this.audio.init();
    this.menu.setStatus(code ? `Joining ${code}…` : 'Creating room…');
    this.net?.close();
    const net = new NetClient({
      onWelcome: (id, room, host, peers, resumed) => {
        if (resumed) this.onResumed(id, host, peers);
        else this.onWelcome(id, room, host, peers, mode, zone);
      },
      onReconnecting: (n) => {
        this.hud.showBanner('CONNECTION LOST', `Reconnecting… (attempt ${n} of 5)`, 3);
      },
      onJoin: (peer) => this.addRemote(peer),
      onLeave: (id) => {
        this.vehicles.releaseRemote(id);
        const r = this.remotes.get(id);
        if (r) {
          this.hud.feedLine(`${r.name} left the meadow`);
          r.dispose();
          this.remotes.delete(id);
        }
      },
      onHost: (id) => {
        const was = this.authority;
        this.authority = id === this.localId;
        if (this.authority && !was) {
          this.enemies.promoteToAuthority();
          this.siege.adoptAuthority();
          this.hud.toast('The host left, you now command the Yakshas’ fate.');
        }
      },
      onState: (id, s) => {
        this.remotes.get(id)?.push(s);
        if (s.v && s.v.length === 9) this.vehicles.setRemote(s.v[0], id, s.v.slice(1) as VehiclePose);
        else this.vehicles.releaseRemote(id);
      },
      onWorld: (w) => this.onWorld(w),
      onEvent: (id, e) => this.onNetEvent(id, e),
      onClose: (reason) => {
        this.stopSteamHost();
        this.steamJoined = false;
        this.steamWantHost = false;
        if (this.state === 'title') this.menu.setStatus(reason);
        else this.hud.showBanner('DISCONNECTED', reason, 4);
        this.net = null;
        this.authority = true;
        this.localId = 'local';
        for (const r of this.remotes.values()) r.dispose();
        this.remotes.clear();
      },
      onError: (message) => {
        if (this.state === 'title') this.menu.setStatus(message);
        else this.hud.toast(message);
      },
    });
    this.net = net;
    net.connect(code, this.settings.name, { ...this.settings.look, ...(this.settings.pet !== 'none' ? { pet: this.settings.pet } : {}), ...(this.settings.petOutfit !== 'none' ? { petOutfit: this.settings.petOutfit } : {}) }, url, { mode, zone, pub, ded: dedicated && (mode === 'campaign' || mode === 'endless'), region: this.region(), lang: language() });
  }

  /** Back in the room after a dropped connection: same game, refreshed roster. */
  private onResumed(id: string, host: string, peers: PeerInfo[]): void {
    const wasAuthority = this.authority;
    this.localId = id;
    this.authority = host === id;
    const ids = new Set(peers.map((p) => p.id));
    for (const [rid, r] of this.remotes) {
      if (ids.has(rid)) continue;
      r.dispose();
      this.remotes.delete(rid);
    }
    for (const p of peers) this.addRemote(p);
    if (!this.authority && wasAuthority) this.enemies.clear();
    this.hud.showBanner('RECONNECTED', this.authority ? 'You are hosting the room' : 'Back with your party', 2.5);
  }

  private onWelcome(id: string, room: string, host: string, peers: PeerInfo[], mode: GameMode, zone: ZoneId): void {
    const isHost = host === id;
    if (isHost) this.openSteamLobby(room, mode, zone);
    else this.steamWantHost = false;
    this.localId = id;
    this.authority = isHost;
    for (const p of peers) this.addRemote(p);
    this.startGame(mode, zone, false, null, () => {
      if (!isHost) {
        this.enemies.clear();
        this.powers?.clear();
      }
      this.hud.showBanner(`ROOM ${this.settings.hideRoomCodes ? '••••' : room}`, isHost ? 'Share this code with up to 3 friends' : host === 'srv' ? 'Dedicated server, the server commands the Yakshas' : 'Joined, the host commands the Yakshas', 5);
    });
  }

  private addRemote(peer: PeerInfo): void {
    if (peer.id === this.localId || this.remotes.has(peer.id)) return;
    const r = new RemotePlayer(peer.id, peer.name, peer.look, this.scene, this.hud.labels, (driver) => this.vehicles.vehicles.find((x) => x.driver === driver) ?? null);
    this.remotes.set(peer.id, r);
    this.hud.feedLine(`${peer.name} joined the meadow`);
  }

  private onWorld(w: WorldSnapshot): void {
    if (this.authority || this.loading) return;
    // One clock for the room (G10): day, market days and every crowd's routes follow the host's.
    if (typeof w.clock === 'number' && Number.isFinite(w.clock) && Math.abs(w.clock - this.time) > 1) this.time = w.clock;
    if (typeof w.zone === 'number' && w.zone !== this.zone.id && w.zone in ZoneId) {
      this.loadZone(w.zone as ZoneId);
      this.hud.showBanner(t(this.zone.name).toUpperCase(), this.zone.subtitle, 4);
    }
    if (w.mode !== this.siege.mode && GAME_MODES.includes(w.mode as GameMode)) {
      this.siege = this.makeSiege(w.mode as GameMode);
    }
    if (w.war && this.siege.mode === 'war') {
      this.syncWar();
      for (const f of this.war!.apply(w.war)) this.onWarFlip(f.site, f.team);
    }
    if (w.wanted && this.siege.mode === 'wanted') {
      this.syncWanted();
      this.wanted!.apply(w.wanted);
    }
    if (w.duel && (this.siege.mode === 'duel' || this.siege.mode === 'race')) {
      this.syncDuel();
      this.duel!.apply(w.duel);
    }
    const prevPhase = this.siege.phase;
    const res = this.siege.applySnapshot(w);
    this.enemies.applySnapshot(w.enemies);
    for (const ws of res.waveStarted) {
      const total = this.siege.mode === 'endless' ? 0 : WAVES_PER_SITE;
      this.hud.showBanner(total ? `WAVE ${ws.wave} / ${total}` : `WAVE ${ws.wave}`, `${this.enemyLabel(true)} pour from the red stains`);
      this.audio.stinger('wave');
      this.audio.horn();
    }
    for (let i = 0; i < res.captured.length; i++) this.onSiteCaptured();
    if (prevPhase !== 'boss' && this.siege.phase === 'boss') this.onBossSpawn();
    if (prevPhase !== 'victory' && this.siege.phase === 'victory') this.onVictory();
    if (res.changed) this.syncBanners();
  }

  private onNetEvent(id: string, e: GameEvent): void {
    switch (e.k) {
      case 'arrow': {
        const o = new THREE.Vector3(...e.o);
        const v = new THREE.Vector3(...e.v);
        const gun = e.g ? RANGED[e.g] : 'bow';
        const shot = this.arrows.fire(o, v, e.i, 1, false, false, false, id, gun === 'bow' ? '' : gun);
        // A partner's gun (W3): the ball, the crack (quieter with distance), the flash and the smoke.
        if (gun !== 'bow') {
          shot.mesh.scale.set(0.5, 0.5, 0.3);
          const near = Math.max(0.15, 1 - o.distanceTo(this.player.pos) / 120);
          this.audio.gunshot(gun === 'musket', near);
          this.effects.inkStar(o, 0.45, 0xffb040);
          this.effects.dust(o, GUNS[gun].smoke, 0.9);
        }
        break;
      }
      case 'pvp':
        this.onPvpEvent(id, e);
        break;
      case 'duel':
        if (!this.authority || !this.duel) break;
        if (e.s === 'hi') this.duel.rating(id, e.r);
        else this.duel.race(id, e.r);
        break;
      case 'swing':
        this.onRemoteSwing(id, e);
        break;
      case 'throw': {
        const def = WEAPONS[WEAPON_ORDER[e.w]];
        if (def) this.thrown.throw(def, new THREE.Vector3(...e.o), new THREE.Vector3(...e.v), e.h, false, id);
        break;
      }
      case 'hit':
        if (this.authority && e.e >= SEAL_ID) this.colossus.damage(e.e, Math.min(e.dmg, MAX_HIT));
        else if (this.authority) {
          this.enemies.applyDamage(e.e, Math.min(e.dmg, MAX_HIT), e.i, e.head, new THREE.Vector3(...e.dir), id);
        }
        break;
      case 'hurt':
        if (e.to === this.localId) this.player.takeDamage(e.dmg, new THREE.Vector3(...e.from), this.cam.yaw);
        break;
      case 'fx':
        this.handleFx(e.f, new THREE.Vector3(...e.p), e.c, id);
        break;
      case 'rock':
        if (!this.authority) this.enemies.spawnRock(new THREE.Vector3(...e.o), new THREE.Vector3(...e.v), false, undefined, e.f === 1, e.f === 2 ? 'bomb' : e.f === 3 ? 'shell' : undefined);
        break;
      case 'plant':
        if (this.authority) this.siege.plant(e.site);
        break;
      case 'prop':
        this.props.remote(e.i);
        break;
      case 'revive':
        if (e.to === this.localId && this.player.downed) {
          this.player.revive();
          this.hud.showBanner('REVIVED', `${this.remotes.get(id)?.name ?? 'An ally'} pulled you back`, 2);
        }
        break;
      case 'kill': {
        const who = e.by === this.localId ? this.player.name : this.remotes.get(e.by)?.name ?? 'Someone';
        this.hud.feedLine(`${who} banished a ${ENEMIES[e.kind as EnemyKind]?.name ?? this.enemyLabel(false)}`);
        if (e.by === this.localId) this.player.kills++;
        break;
      }
      case 'spawn':
        if (this.authority && this.enemies.aliveCount < 60) {
          const sp = this.enemies.spawn(e.kind as EnemyKind, e.p[0], e.p[1], -2);
          this.effects.spawnBeam(sp.pos, 60, 2, 0xe0102f);
        }
        break;
      case 'chat': {
        const r = this.remotes.get(id);
        this.social.line(r?.name ?? '?', e.text);
        r?.say(e.text);
        break;
      }
      case 'emote':
        this.remotes.get(id)?.playEmote(e.e);
        break;
      case 'ping': {
        const p = new THREE.Vector3(...e.p);
        this.social.ping(p, this.remotes.get(id)?.name ?? '?', false);
        this.effects.spawnBeam(p, 25, 1.4, 0x1e3bd6);
        this.audio.uiConfirm();
        break;
      }
      case 'colossus':
        if (!this.authority) this.colossus.applyState(e.v);
        break;
      case 'paint': {
        const v = e.v;
        if (e.kind === 'bridge') this.world.paint.addBridge(new THREE.Vector3(v[0], v[1], v[2]), new THREE.Vector3(v[3], v[4], v[5]));
        else this.world.paint.addVine(v[0], v[1], v[2], v[3], v[4], Math.min(v[5], v[4] + 40));
        break;
      }
      case 'raid':
        this.civilians.remote(e);
        break;
      case 'contract':
        if (!this.authority) this.contracts.remote(e);
        break;
      case 'bossraid':
        this.bossRaid.remote(e);
        break;
      case 'fortplan':
        this.fortRaid.remote(id, e);
        break;
      case 'trade':
        this.trading.remote(id, e);
        break;
      case 'bounty':
        if (e.s === 'ask') this.bounties.ask(e.id);
        else if (!this.authority) this.bounties.remote(e);
        break;
      case 'pet': {
        const r = this.remotes.get(id);
        if (r) {
          r.pet = e.p;
          r.petOutfit = e.o ?? 'none';
        }
        break;
      }
      case 'mission': {
        const def = Object.values(MISSIONS).flatMap((z) => z.missions).find((m) => m.id === e.id);
        if (def) this.hud.feedLine(`${this.remotes.get(id)?.name ?? 'An ally'} completed “${def.title}”`);
        break;
      }
    }
  }

  // --- Gameplay events ------------------------------------------------------------------------
  private onFire(r: FireRequest): void {
    this.tutStats.fired++;
    this.profile.discover(`ink-${INKS[r.ink].key}`);
    if (r.perfect) {
      this.story.onEvent('perfect');
      this.sides.onStat('perfect');
      this.tutStats.perfect++;
      this.challenges.bump('perfect');
      this.profile.add('perfect');
    }
    if (r.ink !== 0) this.tutStats.inkFired++;
    // A gun (W3): a fast, nearly flat ball carrying the same ink; the crack carries, so sentries come to look.
    if (r.gun) {
      const gun = GUNS[r.gun];
      const gv = new THREE.Vector3(...gunVelocity(r.origin, r.aimPoint, gun.speed, ARROW_GRAVITY));
      const ball = this.arrows.fire(r.origin, gv, r.ink, 1, false, true, false, '', r.gun);
      ball.mesh.scale.set(0.5, 0.5, 0.3);
      this.send({ k: 'arrow', o: [r.origin.x, r.origin.y, r.origin.z], v: [gv.x, gv.y, gv.z], i: r.ink, g: RANGED.indexOf(r.gun) });
      this.audio.gunshot(r.gun === 'musket');
      this.effects.inkStar(r.origin, 0.45, 0xffb040);
      this.effects.dust(r.origin, gun.smoke, 0.9);
      if (this.authority) this.enemies.distract(r.origin, r.gun === 'musket' ? 45 : 30);
      return;
    }
    const v = Arrows.aimVelocity(r.origin, r.aimPoint, r.draw);
    // Crouch + Azure/Dream: a paint shot.
    const paint = this.state === 'playing' && this.input.isDown('crouch') && (r.ink === 2 || r.ink === 3);
    const shot = this.arrows.fire(r.origin, v, r.ink, r.draw, r.perfect, true, paint);
    this.send({ k: 'arrow', o: [r.origin.x, r.origin.y, r.origin.z], v: [v.x, v.y, v.z], i: r.ink });
    if (!paint) this.considerArrowCam(r.origin, v, shot);
    // Split shot (D3): a perfect, full-draw release in mid-air splits into three.
    if (r.perfect && r.draw >= STRONG_DRAW && !paint && !this.player.grounded && !this.player.swimming && !this.player.vehicle) {
      for (const k of [-1, 1]) {
        const vs = v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), SPLIT_FAN * k);
        this.arrows.fire(r.origin, vs, r.ink, r.draw, false, true, false, '', 'split');
        this.send({ k: 'arrow', o: [r.origin.x, r.origin.y, r.origin.z], v: [vs.x, vs.y, vs.z], i: r.ink });
      }
      shot.tag = 'split';
      this.effects.ring(r.origin, 0.8, 0xf2c22e, 0.25);
    }
    // Twin Volley (hero skill): a perfect release looses a second arrow, slightly fanned.
    if (r.perfect && this.player.skills.volley && !paint) {
      const v2 = v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.035);
      this.arrows.fire(r.origin, v2, r.ink, r.draw, false, true, false);
      this.send({ k: 'arrow', o: [r.origin.x, r.origin.y, r.origin.z], v: [v2.x, v2.y, v2.z], i: r.ink });
    }
  }

  private onInkChange(ink: InkId): void {
    this.palette.setInk(ink);
    this.audio.inkSwap(ink);
  }

  private onImpact(i: ImpactInfo): void {
    // The arrow cam's arrow reached its target: hold on this spot (L3).
    if (this.arrowCam.phase === 'flight' && i.local && i.enemyId === this.arrowCamTarget && !this.arrowCamStruck) {
      this.arrowCamStruck = true;
      this.arrowCamHit.copy(i.pos);
      this.arrowCamDir.copy(i.dir);
    }
    const starSize = i.enemyId !== null ? (i.head ? 1.1 : 0.85) : 0.55;
    if (i.enemyId !== null && LOOK_PARAMS[this.settings.worldLook].inkBursts) {
      // The Anime look: a hit bursts like a film frame, a black spiky star with red ink flaring over it.
      const k = starSize * (i.perfect ? 1.3 : 1) * (i.head ? 1.5 : 1);
      this.effects.inkStar(i.pos, k * 2.2);
      this.effects.inkStar(i.pos, k * 1.6, i.ink === 0 ? 0xe0102f : ARROW_COLORS[i.ink]);
    } else this.effects.inkStar(i.pos, starSize * (i.perfect ? 1.3 : 1), i.ink === 0 ? undefined : ARROW_COLORS[i.ink]);
    if (i.enemyId !== null) {
      if (i.local) {
        const crit = Math.random() < BASE_CRIT + this.player.skills.crit + this.mastery.weaponCrit.bow;
        // Trick shots and Focus (D3).
        const tricks = this.tricksOf(i);
        const focus = focusMul(this.focusStreak);
        this.focusStreak = i.head ? this.focusStreak + 1 : 0;
        if (this.focusStreak >= 2) tricks.push('streak');
        const bonus = tricks.reduce((m, k) => m * trickById(k).bonus, 1) * focus;
        const dmg = Math.round(arrowDamage({ ink: i.ink, draw: i.draw, perfect: i.perfect, head: i.head, crit }) * this.player.stats.damage * this.powers.strike(i.enemyId) * this.mastery.weapon.bow * (this.mastery.ink[i.ink] ?? 1) * this.momentum() * this.fortRaid.damageMul() * (i.tag && isGunTag(i.tag) ? GUNS[i.tag].damage : 1) * bonus);
        this.lastStrike.set(i.enemyId, ['bow', inkTrack(i.ink)]);
        const struck = this.enemies.enemies.get(i.enemyId);
        if (struck) this.allies?.focus(struck);
        this.hud.hitMarker(i.head);
        if (i.head) {
          this.story.onEvent('headshot');
          this.sides.onStat('headshot');
          this.gainXp(XP.headshot);
          this.challenges.bump('headshot');
          this.profile.add('headshot');
        }
        this.damageEnemy(i.enemyId, dmg, i.ink, i.head, i.dir);
        this.afterTrickHit(i, struck ?? null, tricks);
        this.hud.damageNumber(i.pos, dmg, i.head, i.perfect ? '#e0102f' : undefined, crit);
        this.audio.hit(i.head);
        // Combat feel (P2): the freeze, kick and rumble of a bow hit; a kill holds it longer.
        const feel = hitFeel('bow', { head: i.head, perfect: i.perfect, kill: !!struck && !struck.alive });
        if (i.head || i.perfect || (struck && !struck.alive)) this.hitStop(feel.stop);
        this.cam.kick(feel.kick);
        this.playRumble(feel.rumble);
        if (i.ink === 2) this.audio.tether();
        this.effects.confettiBurst(i.pos, 4, [0xe0102f, 0x111111]);
      } else {
        this.audio.thud();
      }
    } else {
      this.audio.thud();
      this.effects.bubbleBurst(i.pos, 4, 0.2);
      // A miss breaks your Focus (D3).
      if (i.local && !i.paint && this.focusStreak > 0) {
        if (this.focusStreak >= 3) this.hud.toast(t('Focus lost'));
        this.focusStreak = 0;
      }
    }
    if (!i.local) return;
    this.festivals.inkImpact(i.pos, i.ink);
    this.archery.onImpact(i.pos);
    this.tournament.onImpact();
    this.disasters.onImpact(i.pos, i.ink);
    this.shrines.onImpact(i.pos, i.ink);
    // A near miss makes people look the way it came from (X3).
    if (i.enemyId === null && this.authority) this.enemies.nearMiss(i.pos, this.player.pos);
    // Fire ink burns a fort's gate; a heavy shot breaks it (X4).
    if (i.enemyId === null && this.authority) this.forts.onImpact(i.pos, i.ink);
    // Jars, lanterns, hives, bells, logs, crates and pots answer a shot (X8).
    if (i.enemyId === null) this.props.hit(i.pos);
    if (i.paint && i.enemyId === null) {
      this.paintShot(i);
      return;
    }
    if (i.ink === 1) {
      this.handleFx('explode', i.pos, undefined, this.localId);
      this.send({ k: 'fx', f: 'explode', p: [i.pos.x, i.pos.y, i.pos.z] });
    } else if (i.ink === 3) {
      this.handleFx('flowers', i.pos, undefined, this.localId);
      this.send({ k: 'fx', f: 'flowers', p: [i.pos.x, i.pos.y, i.pos.z] });
    } else if (i.ink === 2 && i.surface) {
      this.player.startGrapple(i.pos);
    }
  }

  // --- Trick shots (D3) ----------------------------------------------------------------------
  /** Headshots in a row without a miss. */
  private focusStreak = 0;
  /** Banishes per arrow (skewers). */
  private readonly shotKills = new Map<number, number>();

  /** The tricks an arrow pulled off on the way to its target. */
  private tricksOf(i: ImpactInfo): Trick[] {
    const out: Trick[] = [];
    if (i.ricochet) out.push('ricochet');
    if (i.tag === 'split') out.push('split');
    if ((i.flight ?? 0) >= LONG_SHOT) out.push('longshot');
    if (i.head && (i.flight ?? 0) >= WIND_SHOT.dist && Arrows.wind.length() >= WIND_SHOT.wind) out.push('windshot');
    return out;
  }

  /** After a hit lands: pin the banished to a wall, count skewers, and celebrate the tricks. */
  private afterTrickHit(i: ImpactInfo, e: Yaksha | null, tricks: Trick[]): void {
    if (e && !e.alive && this.authority) {
      // Pinned: a strong shot banishes a Yakka or thrower with a wall right behind it.
      if ((e.kind === EnemyKind.Grunt || e.kind === EnemyKind.Thrower) && i.draw >= STRONG_DRAW && !e.pinned) {
        const p = new THREE.Vector3();
        for (let d = 0.6; d <= PIN_REACH; d += 0.3) {
          p.copy(i.pos).addScaledVector(i.dir, d);
          if (this.world.colliders.pointInside(p)) {
            e.pinned = true;
            e.impulse.set(0, 0, 0);
            e.pos.x = p.x - i.dir.x * 0.45;
            e.pos.z = p.z - i.dir.z * 0.45;
            tricks.push('pin');
            this.effects.inkStar(p, 1.2);
            this.shake(0.15);
            break;
          }
        }
      }
      if (i.shot !== undefined) {
        const n = (this.shotKills.get(i.shot) ?? 0) + 1;
        this.shotKills.set(i.shot, n);
        if (this.shotKills.size > 64) this.shotKills.delete(this.shotKills.keys().next().value!);
        if (n === 2) tricks.push('skewer');
      }
    }
    if (!tricks.length) return;
    const names: string[] = [];
    for (const k of tricks) {
      const def = trickById(k);
      const before = this.profile.get(k);
      this.profile.add(k, k === 'streak' ? this.focusStreak : 1);
      const tier = tierCrossed(def, before, this.profile.get(k));
      names.push(k === 'streak' ? `${def.icon} ${t(def.name)} ×${focusMul(this.focusStreak).toFixed(2)}` : `${def.icon} ${t(def.name)}`);
      if (tier) {
        this.inventory.addShards(def.reward[tier - 1]);
        this.hud.showBanner(`${t(TIER_NAMES[tier])} · ${t(def.name)}`, tier === 3 ? `${t('Title earned')}: ${t(def.title)}` : `+${def.reward[tier - 1]} ◆`, 3);
        this.audio.victory('achievement');
      }
    }
    if (tricks.some((k) => k !== 'streak') || this.focusStreak % 5 === 0) {
      this.hud.toast(names.join('  ·  '));
      this.audio.trick();
      this.gainXp(5 * tricks.length);
    }
  }

  /** Warden phase change: banner, letterbox beat, camera turns to the boss. */
  /** Set pieces (D2): a gale across the arena and a fall of darkness while the Warden lives. */
  private bossWind = new THREE.Vector3();
  private bossDark = 0;
  private bossWatchT = 0;
  private bossAnnounced = false;

  /** Watch for a Warden fight: name its weak point when it starts, and calm the arena when it ends. */
  private watchBoss(dt: number): void {
    this.bossWatchT -= dt;
    if (this.bossWatchT > 0) return;
    this.bossWatchT = 0.5;
    const boss = [...this.enemies.enemies.values()].find((e) => e.kind === EnemyKind.Warden && e.alive);
    if (!boss) {
      this.bossWind.set(0, 0, 0);
      this.bossDark = 0;
      this.bossAnnounced = false;
      return;
    }
    if (!this.bossAnnounced && this.state === 'playing' && boss.pos.distanceTo(this.player.pos) < 70) {
      this.bossAnnounced = true;
      this.hud.toast(`◎ ${t(WEAK_TEXT[weakPointFor(this.zone.id, phaseOf(boss.hp01))])}`);
    }
  }

  /** The Warden kneels for the finishing blow, rises, or is finished with a flourish (D2). */
  private onBossMoment(kind: 'kneel' | 'rise' | 'finale', pos: THREE.Vector3): void {
    if (kind === 'kneel') {
      this.hud.showBanner('FINISH IT', 'A headshot or a blade, before it rises', 4);
      this.audio.horn();
      this.audio.stinger('phase');
      this.focusT = 1.2;
      this.focusPos.copy(pos);
      if (!this.net) this.slowMoT = Math.max(this.slowMoT, 0.8);
      return;
    }
    // Beating a Warden under the Scribe's Test earns that land's seal (L2).
    if (kind === 'finale' && this.scribe && this.siege.mode === 'campaign') {
      const seal = `${SCRIBE_SEAL}: ${this.zone.name}`;
      if (this.liveEvents.addSeal(seal)) window.setTimeout(() => this.hud.showBanner('SEAL EARNED', seal, 4), 2600);
    }
    if (kind === 'rise') {
      this.hud.toast(t('It rises again!'));
      this.audio.growl(0.5);
      this.shake(0.4);
      return;
    }
    this.hud.showBanner(t('FINISHED'), t(setPieceFor(this.zone.id).finale), 5);
    this.flash = Math.max(this.flash, 0.9);
    this.shake(0.9);
    this.effects.shardBurst(pos.clone().setY(pos.y + 3), 80, 14, 0x1e3bd6);
    this.effects.ring(pos, 9, 0x1e3bd6, 0.8);
    this.audio.titleSlam();
    if (!this.net) this.slowMoT = Math.max(this.slowMoT, 2.6);
    this.focusT = 2.5;
    this.focusPos.copy(pos);
  }

  private onBossPhase(phase: number, pos: THREE.Vector3): void {
    const roman = ['', 'I', 'II', 'III', 'IV'][phase] ?? String(phase);
    this.hud.showBanner(phase >= 4 ? 'PHASE IV · INK UNBOUND' : `PHASE ${roman}`, phase >= 4 ? 'It spills its ink, two echoes rise, and its weak point will not keep still' : PHASE_LINES[this.zone.id][phase - 1] ?? '', 3);
    // The arena turns, and the weak point moves (D2). Ink Unbound (L2): both turns at once.
    const evs = phase >= 4 ? [arenaFor(this.zone.id, 2), arenaFor(this.zone.id, 3)] : [arenaFor(this.zone.id, phase)];
    if (evs.includes('gale')) {
      const a = Math.random() * Math.PI * 2;
      this.bossWind.set(Math.sin(a) * 9, 0, Math.cos(a) * 9);
    } else this.bossWind.set(0, 0, 0);
    this.bossDark = evs.includes('dark') ? 0.8 : 0;
    window.setTimeout(() => {
      this.hud.toast(phase >= 4 ? `◎ ${t('Its weak point moves: head, back, heart, follow the glow')}` : `◎ ${t(WEAK_TEXT[weakPointFor(this.zone.id, phase)])}`);
      for (const e of evs) if (e) this.hud.toast(`⚠ ${t(ARENA_TEXT[e])}`);
    }, 1800);
    this.audio.stinger('phase');
    this.audio.horn();
    this.shake(0.5);
    this.flash = Math.max(this.flash, 0.4);
    this.focusT = 1.6;
    this.focusPos.copy(pos);
    if (!this.net) this.slowMoT = Math.max(this.slowMoT, 1.0);
    this.overlay.show(true);
    window.setTimeout(() => { if (!this.intro && !this.cutscene.active) this.overlay.show(false); }, 2200);
  }

  private handleFx(f: FxKind, p: THREE.Vector3, c: number | undefined, by: string): void {
    if (f === 'bwave' || f === 'bbone' || f === 'bpool' || f === 'bline' || f === 'bleap' || f === 'bring') {
      this.enemies.hazards.add(f, p, c ?? 0, false);
      return;
    }
    if (f === 'bphase') {
      // 2–3: a new phase; 4: kneeling for the finishing blow, 5: finished, 6: risen again (D2).
      if (c === 7) this.onBossPhase(4, p);
      else if ((c ?? 2) >= 4) this.onBossMoment(c === 4 ? 'kneel' : c === 5 ? 'finale' : 'rise', p);
      else this.onBossPhase(c ?? 2, p);
      return;
    }
    if (f === 'storm') {
      this.weather.schedule(p);
      return;
    }
    if (f === 'react') {
      const r = REACTIONS[c ?? -1];
      if (r) this.playReaction(r, p, false);
      return;
    }
    switch (f) {
      case 'explode':
        this.effects.inkStar(p.clone().setY(p.y + 0.3), 2.6, 0xe0102f);
        this.effects.ring(p, 5, 0xe0102f, 0.5);
        this.effects.confettiBurst(p, 16, [0xe0102f, 0xf06a1c, 0x111111], 9);
        for (let k = 0; k < 14; k++) this.effects.ember(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random(), (Math.random() - 0.5) * 3)));
        this.audio.explosion();
        if (p.distanceTo(this.player.pos) < 20) this.shake(0.3);
        if (this.authority) this.enemies.areaDamage(p, 4.5, 50, 1, by);
        break;
      case 'flowers':
        const bloom = 5 * this.weather.bloomScale() * this.player.skills.bloom;
        this.effects.flowerField(p, bloom, 8);
        this.enemies.zones.push({ pos: p.clone(), radius: bloom, until: this.time + 8 });
        this.audio.bloom();
        break;
      case 'shards':
        this.effects.shardBurst(p, 30, 8);
        break;
      case 'slam':
        this.enemies.slamFx(p, c ?? 4);
        break;
      default:
        this.powers.handle(f, p, c, by);
        break;
    }
  }

  /** Set the land's props round its square, villages, camps, fort and road slopes (X8). */
  private loadProps(): void {
    const z = this.zone.id, city = CITIES[z];
    const places: Place[] = [{ kind: 'square', x: city.x, z: city.z, r: city.r * 0.4 }];
    for (const v of VILLAGES[z]) places.push({ kind: 'village', x: v.x, z: v.z, r: v.r });
    for (const c of this.warbands.spots) places.push({ kind: 'camp', x: c.x, z: c.z, r: 7 });
    const fort = this.forts.position;
    if (fort) places.push({ kind: 'fort', x: fort.x, z: fort.z, r: 9 });
    const busy = (x: number, zz: number): boolean => Math.hypot(x - city.x, zz - city.z) < city.r + 10 || this.world.waterAt(x, zz) !== null;
    places.push(...slopePlaces(ROADS[z], (x, zz) => this.world.heightAt(x, zz), busy));
    this.props.load(this.world.city.def.style, places, z * 131 + 7, this.world.city.doors, this.world.city.y + 0.14);
  }

  private onBash(pos: THREE.Vector3, fwd: THREE.Vector3): void {
    this.props.hit(pos.clone().addScaledVector(fwd, 1.2).setY(this.world.heightAt(pos.x + fwd.x * 1.2, pos.z + fwd.z * 1.2) + 0.5));
    const hits = this.enemies.inFront(pos, fwd, 2.4, 0.3);
    for (const e of hits) {
      const p = e.pos.clone().setY(e.pos.y + 1.2 * e.def.scale);
      this.effects.inkStar(p, 0.7);
      this.damageEnemy(e.id, 35, 9, false, fwd.clone());
      this.hud.damageNumber(p, 35, false);
    }
    if (hits.length) {
      this.audio.hit(false);
      this.hitStop(0.05);
    }
  }

  // --- Weapons (README §7.4) -------------------------------------------------------------------
  /** Weapons the current hero can switch to (level unlocks + story grants). */
  refreshWeapons(): void {
    const lvl = this.progression.level(this.settings.hero);
    const list = unlockedWeapons(lvl, this.weaponGrants);
    const fresh = list.filter((w) => !this.player.weapons.includes(w));
    this.player.weapons = list;
    if (!list.includes(this.player.weapon)) this.player.equip('bow');
    this.weaponHud();
    if (this.state === 'playing') for (const w of fresh) if (w !== 'bow' && this.weaponsSeen) this.hud.showBanner('NEW WEAPON', `${WEAPONS[w].icon} ${WEAPONS[w].name}, [${this.keyFor('weaponNext')}] to switch`, 3.5);
    this.weaponsSeen = true;
  }

  /** Story rewards can hand out a weapon before its level. */
  grantWeapon(id: WeaponId): void {
    if (this.weaponGrants.includes(id)) return;
    this.weaponGrants.push(id);
    try {
      localStorage.setItem(WEAPON_GRANTS_KEY, JSON.stringify(this.weaponGrants));
    } catch {
      // storage unavailable
    }
    this.refreshWeapons();
  }

  /** The weapon bar, with the gun (its rounds, or that it is being reloaded) in the bow's place (W3). */
  private weaponHud(): void {
    const p = this.player;
    const gun = p.ranged !== 'bow' ? GUNS[p.ranged] : null;
    const label = gun ? { icon: gun.icon, name: p.gunReload !== null ? t('Reloading…') : `${t(gun.name)} ${p.gunRounds}/${gun.rounds}` } : undefined;
    this.hud.setWeapons(p.weapons, p.weapon, this.keyFor('weaponNext'), label);
  }

  private onWeaponChange(id: WeaponId): void {
    this.weaponHud();
    this.hud.toast(`${WEAPONS[id].icon} ${WEAPONS[id].name}`);
    this.audio.inkSwap(WEAPON_ORDER.indexOf(id) % 4);
  }

  private weaponCrit(def: WeaponDef): boolean {
    return Math.random() < BASE_CRIT + this.player.skills.crit + def.crit + this.mastery.weaponCrit[def.id];
  }

  private onSwing(def: WeaponDef, sw: Swing, heavy: boolean, pos: THREE.Vector3, fwd: THREE.Vector3): void {
    const yaw = Math.atan2(fwd.x, fwd.z);
    const color = ARROW_COLORS[this.player.inkId] ?? 0x0b0b0b;
    if (sw.style === 'slam') {
      this.effects.ring(pos, sw.reach, 0x111111, 0.55);
      this.effects.dust(pos, 16, 3.2);
    } else {
      this.effects.slash(pos, yaw, sw.reach, sw.arc, color, sw.style === 'overhead' ? 0.9 : 1.1, sw.style === 'overhead' ? 1.1 : 0);
    }
    const level = this.progression.level(this.settings.hero);
    let hits = 0, kills = 0;
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive || Math.abs(e.pos.y - pos.y) > 2.5 * e.def.scale) continue;
      if (!inSwing(sw, e.pos.x - pos.x, e.pos.z - pos.z, fwd.x, fwd.z, 0.45 * e.def.scale)) continue;
      this.weaponHit(def, sw, heavy, e, level, new THREE.Vector3(e.pos.x - pos.x, 0, e.pos.z - pos.z).normalize());
      hits++;
      if (!e.alive) kills++;
    }
    if (hits) {
      this.hud.hitMarker(false, false);
      this.audio.hit(heavy);
      // Each weapon lands its own way (P2): the gada's long thud, the chakram's buzz.
      const feel = hitFeel(def.id, { heavy, kill: kills > 0 });
      this.hitStop(feel.stop);
      this.cam.kick(feel.kick);
      this.shake(feel.shake);
      this.playRumble(feel.rumble);
      this.lastFeel = feel.stop;
    }
    this.send({ k: 'swing', w: WEAPON_ORDER.indexOf(def.id), s: heavy ? -1 : def.combo.indexOf(sw), p: [pos.x, pos.y, pos.z], d: [fwd.x, fwd.z], dmg: weaponDamage({ weapon: def.id, swing: sw, level, crit: false }) });
  }

  private weaponHit(def: WeaponDef, sw: Swing, heavy: boolean, e: Yaksha, level: number, dir: THREE.Vector3): void {
    const crit = this.weaponCrit(def);
    const dmg = weaponDamage({ weapon: def.id, swing: sw, level, crit, mul: this.player.stats.damage * this.powers.strike(e.id) * this.mastery.weapon[def.id] * (sw === MOUNTED_SWING ? chargeBonus(this.player.vehicle?.speed ?? 0) * this.nerve() : 1) * this.fortRaid.damageMul() });
    this.lastStrike.set(e.id, [def.id]);
    this.allies?.focus(e);
    // Mask-breaking heavies count as head blows so they crack Sanni masks.
    this.damageEnemy(e.id, dmg, 9, heavy && !!def.maskBreaker, dir);
    if (this.authority && e.alive) {
      if (sw.stun > 0) this.enemies.stun(e.id, sw.stun);
      if (sw.knock > 7) e.impulse.addScaledVector(dir, (sw.knock - 7) / e.def.scale);
    }
    const hp = e.pos.clone().setY(e.pos.y + 1.2 * e.def.scale);
    this.effects.inkStar(hp, heavy ? 1.25 : 0.9, ARROW_COLORS[this.player.inkId]);
    this.hud.damageNumber(hp, dmg, false, undefined, crit);
  }

  private onThrow(def: WeaponDef, _sw: Swing, heavy: boolean, origin: THREE.Vector3, aim: THREE.Vector3): void {
    const v0 = Thrown.velocity(def, origin, aim, heavy);
    // Shuriken leave the hand in a fan (wider for the heavy throw).
    const n = def.volley ?? 1, spread = heavy ? 0.16 : 0.08;
    for (let i = 0; i < n; i++) {
      const v = v0.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (n - 1) / 2) * spread);
      this.thrown.throw(def, origin, v, heavy, true, '');
      this.send({ k: 'throw', w: WEAPON_ORDER.indexOf(def.id), o: [origin.x, origin.y, origin.z], v: [v.x, v.y, v.z], h: heavy });
    }
    if (!def.expendable) this.player.thrownOut = true;
  }

  private onThrownHit(t: ThrownInfo, e: Yaksha, _pos: THREE.Vector3, dir: THREE.Vector3): void {
    const sw = t.heavy && t.def.heavy ? t.def.heavy : t.def.combo[0];
    this.weaponHit(t.def, sw, t.heavy, e, this.progression.level(this.settings.hero), dir.clone().setY(0).normalize());
    this.hud.hitMarker(false, false);
    this.audio.hit(false);
  }

  /** Banner War: a rival's thrown weapon reaching your capsule (victim decides, like arrows). */
  private thrownPvp(t: ThrownInfo, p0: THREE.Vector3, p1: THREE.Vector3): boolean {
    const h = this.pvpTest({ local: false, owner: t.owner }, p0, p1);
    if (!h) return false;
    const sw = t.heavy && t.def.heavy ? t.def.heavy : t.def.combo[0];
    this.takePvp(t.owner, Math.round(weaponDamage({ weapon: t.def.id, swing: sw, level: 1, crit: false }) * PVP_DAMAGE), h.head, p0, 'thrown');
    return true;
  }

  private onRemoteSwing(id: string, e: Extract<GameEvent, { k: 'swing' }>): void {
    const def = WEAPONS[WEAPON_ORDER[e.w]];
    const sw = def ? (e.s < 0 ? def.heavy : def.combo[e.s]) : null;
    if (!def || !sw) return;
    this.remotes.get(id)?.playSwing(sw, def.id === 'gada' || def.id === 'vel' || !!def.twoHanded);
    const p = new THREE.Vector3(...e.p);
    if (sw.style === 'slam') this.effects.ring(p, sw.reach, 0x111111, 0.55);
    else this.effects.slash(p, Math.atan2(e.d[0], e.d[1]), sw.reach, sw.arc, 0x111111);
    // PvP: you decide whether the blade reached you.
    if (!this.pvpRival(id, this.localId) || this.player.downed || this.player.isCrow) return;
    const pp = this.player.pos;
    if (Math.abs(pp.y - p.y) > 2.5 || !inSwing(sw, pp.x - p.x, pp.z - p.z, e.d[0], e.d[1], 0.45)) return;
    this.takePvp(id, Math.round(Math.min(e.dmg, MAX_EVENT_DMG) * PVP_DAMAGE), false, p, 'melee');
  }

  private onCrowLanding(p: THREE.Vector3): void {
    // Re-forming from ink knocks back nearby Yakshas (ref 41 s).
    this.effects.ring(p, 6, 0x111111, 0.5);
    this.shake(0.25);
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive || e.pos.distanceTo(p) > 6) continue;
      const dir = e.pos.clone().sub(p).setY(0).normalize();
      this.damageEnemy(e.id, 40, 9, false, dir);
    }
  }

  // --- Arrow cam (L3) ------------------------------------------------------------------------
  private readonly arrowCam = new ArrowCamState();
  private arrowCamShot: ArrowHandle | null = null;
  private arrowCamTarget = -1;
  private arrowCamSide = 1;
  private readonly arrowCamHit = new THREE.Vector3();
  private readonly arrowCamDir = new THREE.Vector3();
  /** The followed arrow struck its target (it may fly on through: the hold stays on the hit). */
  private arrowCamStruck = false;

  /** On release: would this arrow land a long headshot, or end the wave? Then ride it. */
  private considerArrowCam(origin: THREE.Vector3, vel: THREE.Vector3, shot: ArrowHandle): void {
    const s = this.settings;
    if (s.arrowCam === 'off' || s.reducedMotion || this.state !== 'playing' || this.cutscene.active || this.photo.active || this.tutorial.active || this.replay.playing) return;
    if (this.arrowCam.active) return;
    const hit = this.arrows.predict(origin, vel);
    if (!hit || hit.enemyId === null) return;
    const e = this.enemies.enemies.get(hit.enemyId);
    if (!e || !e.alive) return;
    const site = this.siege.activeSite();
    const lastOfWave = !!site && this.siege.phase === 'siege' && e.siteId === site.id && this.enemies.aliveForSite(site.id) === 1 && site.pending.length === 0;
    const bossFinisher = e.kind === EnemyKind.Warden && e.hp01 < 0.12;
    if (!arrowCamWorthy({ distance: origin.distanceTo(hit.pos), head: hit.head, lastOfWave, bossFinisher })) return;
    if (!this.arrowCam.start(hit.t)) return;
    this.arrowCamShot = shot;
    this.arrowCamTarget = e.id;
    this.arrowCamStruck = false;
    this.arrowCamSide = Math.random() < 0.5 ? -1 : 1;
  }

  /** Advance the arrow cam and, while it runs, put the camera on the arrow (then on the hit). */
  private updateArrowCam(realDt: number): void {
    const shot = this.arrowCamShot;
    const live = this.state === 'playing' && !this.cutscene.active && !this.photo.active;
    if (this.arrowCam.active && (!shot || !live)) this.arrowCam.stop();
    const skip = this.input.pressed('pause') || this.input.pressed('jump') || this.input.pressed('dodge') || this.input.pressed('melee');
    const was = this.arrowCam.phase;
    this.arrowCam.update(realDt, this.arrowCamStruck || (!!shot && (shot.stuck || shot.gone)), skip);
    if (was === 'flight' && this.arrowCam.phase === 'impact' && shot && !this.arrowCamStruck) {
      this.arrowCamHit.copy(shot.pos);
      this.arrowCamDir.copy(shot.vel).normalize();
    }
    if (!this.arrowCam.active) {
      this.arrowCamShot = null;
      this.arrowCamTarget = -1;
      return;
    }
    const pose = this.arrowCam.phase === 'flight' && shot ? followPose(shot.pos, shot.vel, this.arrowCamSide) : impactPose(this.arrowCamHit, this.arrowCamDir, this.arrowCam.hold, this.arrowCamSide);
    // Never inside the ground.
    pose.eye.y = Math.max(pose.eye.y, this.world.heightAt(pose.eye.x, pose.eye.z) + 0.4);
    this.cam.camera.position.set(pose.eye.x, pose.eye.y, pose.eye.z);
    this.cam.camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
  }

  /** The arrow cam's target falls: it bursts into ink. */
  private arrowCamBurst(pos: THREE.Vector3, scale: number): void {
    const p = pos.clone().setY(pos.y + 1.1 * scale);
    this.effects.shardBurst(p, 40, 10, 0x0b0b0b);
    this.effects.shardBurst(p, 16, 7, ARROW_COLORS[this.player.inkId] ?? 0xb5121b);
    this.effects.inkStar(p, 2.4 * scale);
    this.effects.ring(pos, 4.5 * scale, 0x111111, 0.7);
    this.flash = Math.max(this.flash, 0.22);
    this.shake(0.35);
  }

  private onEnemyDeath(e: { id: number; kind: EnemyKind; pos: THREE.Vector3; def: { loot: number; scale: number }; mask?: number }, by: string): void {
    if (this.arrowCam.active && e.id === this.arrowCamTarget) this.arrowCamBurst(e.pos, e.def.scale);
    const p = e.pos.clone().setY(e.pos.y + 1.1 * e.def.scale);
    if (e.pos.distanceTo(this.player.pos) < 30) this.pets.cheer();
    if (this.enemies.enemies.get(e.id)?.sentry) this.tactics.addStain(e.pos);
    if (by === this.localId && this.enemies.enemies.get(e.id)?.aware) this.notoriety.add('kill');
    this.effects.confettiBurst(p, 26 + e.def.loot * 2, [0xe0102f, 0x1e3bd6, 0xf2d22e, 0xe0179a, 0x111111], 7);
    this.effects.bubbleBurst(p, 10, 0.6 * e.def.scale);
    this.effects.inkStar(p, 1.6 * e.def.scale);
    if (this.state === 'title') {
      // Attract mode: spectacle only, no rewards.
      this.audio.enemyDeath();
      return;
    }
    this.tutStats.kills++;
    const strike = this.lastStrike.get(e.id);
    this.lastStrike.delete(e.id);
    if (strike && (by === this.localId || by === '') && !this.tutorial.active) this.creditMastery(strike);
    if ((by === this.localId || by === '') && this.spectators?.has('fight')) this.spectators.react('cheer', 'fight', 0.7);
    if ((by === this.localId || by === '') && this.siege.mode === 'campaign') this.regulars?.onKill();
    if (by === this.localId || by === '') { this.allies?.onPlayerKill(); this.sides?.onKill(); this.clans?.earn('banish'); }
    this.effects.splat(e.pos, 1.3 * e.def.scale, e.kind === EnemyKind.Warden ? 0xb5121b : 0x111111);
    if (by === this.localId || by === '') this.hud.hitMarker(true, true);
    // Last Yaksha of a wave, or the Warden: a beat of slow motion.
    const site = this.siege.activeSite();
    const waveOver = this.siege.phase === 'siege' && site && this.enemies.aliveForSite(site.id) === 0 && site.pending.length === 0;
    if (!this.net && (waveOver || e.kind === EnemyKind.Warden)) {
      this.slowMoT = e.kind === EnemyKind.Warden ? 2.2 : 1.1;
      this.cam.kick(0, 6);
    }
    this.loot.drop(e.pos, Math.ceil(e.def.loot / 2));
    // Gear drops and Ink Shards (every co-op player gets their own).
    const tier = [0, 1, 0, 3][e.kind] ?? 0;
    // Arena foes (Gauntlet, Tower) are worth less and drop as often as their reward scale says (G26).
    const scale = this.enemies.enemies.get(e.id)?.rewardScale ?? 1;
    const drops = scale >= 1 || Math.random() < scale;
    const drop = drops ? rollLoot(tier, Math.random) : null;
    if (drop) this.loot.dropItem(e.pos, drop);
    this.profile.discover(`yaksha-${['grunt', 'brute', 'thrower', 'warden'][e.kind] ?? 'grunt'}`);
    const fam = this.enemies.enemies.get(e.id)?.family;
    if (fam) this.profile.discover(`family-${fam.id}`);
    const chatName = this.stream.nameOf(e.id);
    if (chatName) this.hud.feedLine(`📺 ${chatName}'s Yaksha was banished`);
    // Crafting materials go straight into the bag (README §22.3).
    if (!this.tutorial.active && drops) {
      for (const [m, n] of rollMaterials(e.kind, (e.mask ?? -1) >= 0, Math.random)) this.gainMaterial(m, n, e.pos);
    }
    this.inventory.addShards(Math.round(([4, 15, 5, 150][e.kind] ?? 4) * (1 + 0.25 * (this.siege.mode === 'campaign' ? this.ngPlus : 0)) * this.ascension.mods().reward * this.scribeReward() * scale));
    if (e.kind === EnemyKind.Warden && this.authority) this.ascension.onWarden();
    this.ultCharge = Math.min(ULT_KILLS, this.ultCharge + (e.kind === EnemyKind.Brute ? 3 : 1));
    this.missions.onEnemyDeath(e.kind, e.pos);
    this.champions.onDeath(e.id);
    this.audio.enemyDeath();
    if (this.authority) {
      this.siege.kills++;
      if (by) this.send({ k: 'kill', by, kind: e.kind });
      if (by === this.localId || by === '') {
        this.player.kills++;
        this.story.onBanish(this.player.weapon);
        this.trial.onBanish(e.pos);
        this.gainXp(Math.round((XP.kill[e.kind] ?? 10) * scale));
        this.challenges.bump('banish');
        this.profile.add('banish');
        if (e.kind === EnemyKind.Brute) this.challenges.bump('brute');
        if (this.challenges.bests.weekBanish % 25 === 0) this.postScore('banish-weekly', this.challenges.bests.weekBanish);
        if (this.player.skills.killHeal > 0) this.player.heal(this.player.skills.killHeal);
        if (this.remotes.size > 0) this.hud.feedLine(`${this.player.name} banished a ${ENEMIES[e.kind].name}`);
      } else {
        const who = this.remotes.get(by)?.name ?? 'Someone';
        this.hud.feedLine(`${who} banished a ${ENEMIES[e.kind].name}`);
      }
    }
  }

  private onSiteCaptured(): void {
    this.gainXp(XP.banner);
    if (this.siege.mode === 'campaign') this.reputation.earn('banner');
    this.challenges.bump('banner');
    this.profile.add('banner');
    if (this.colossus.phase === 'idle' && this.siege.mode === 'campaign') this.colossusT = 70;
    window.setTimeout(() => this.saveNow(), 0);
    this.hud.showBanner('BANNER RECLAIMED', `${this.siege.capturedCount} / ${this.siege.sites.length} sites, the ink runs blue again`, 3.5);
    this.audio.victory('banner');
    this.player.heal(PLAYER_MAX_HEALTH);
    this.player.addInk(100);
    for (const s of this.siege.sites) {
      if (s.state === 2) this.effects.confettiBurst(s.pos.clone().setY(s.pos.y + 6), 60, [0x1e3bd6, 0xf2d22e, 0xffffff], 10);
    }
    this.syncBanners();
  }

  private onBossSpawn(): void {
    this.syncBanners();
    // The Warden's entrance (J5); the banner when it is skipped or not shown.
    const boss = this.enemies.enemies.get(this.siege.bossId);
    if (boss && !this.net && this.siege.mode === 'campaign' && this.cineOk(false, true)) {
      this.playScene(wardenRevealScene(this.zone.id, [boss.pos.x, boss.pos.z], [this.player.pos.x, this.player.pos.z], boss.id));
      return;
    }
    this.hud.showBanner(this.zone.bossName.split(',')[0].toUpperCase(), 'The Zone Warden descends', 4);
    this.audio.horn();
  }

  private onVictory(): void {
    this.gainXp(XP.victory);
    if (this.siege.mode === 'campaign') {
      this.home.addTrophy(this.zone.id);
      this.reputation.earn('warden');
      this.clans.earn('warden');
    }
    this.profile.add('warden');
    this.audio.victory();
    this.saveNow();
    // A closing scene (J5), unless the story's own outro is about to take the moment.
    const g = this.storyOn ? this.story.chapter?.steps[this.story.progress.step]?.goal : undefined;
    const outro = g?.kind === 'warden' && this.story.chapter?.zone === this.zone.id;
    let endDelay = 3500;
    if (!outro && !this.net && this.siege.mode === 'campaign' && this.cineOk(false, true)) {
      this.playScene(victoryScene(this.zone.id, [this.player.pos.x, this.player.pos.z], this.player.yaw));
      endDelay = 6800;
    } else this.hud.showBanner('VICTORY', `${this.zone.name} is free`, 4);
    window.setTimeout(() => {
      if (this.state !== 'playing') return;
      this.state = 'ended';
      this.input.enabled = false;
      this.input.exitPointerLock();
      this.menu.inGame = true;
      this.menu.showEnd('VICTORY', [
        `${this.siege.kills} ${this.enemyLabel(true).toLowerCase()} banished by your party.`,
        `You banished ${this.player.kills}.`,
        'Your progress is saved. Choose another zone from the title screen to keep going.',
      ], 'Keep exploring', () => {
        this.state = 'playing';
        this.menu.show('none');
        this.input.enabled = true;
        this.input.requestPointerLock();
      });
    }, endDelay);
  }

  private syncBanners(): void {
    const banners = this.world.siteBanners;
    if (quietMode(this.siege.mode)) {
      for (const b of banners) b.group.visible = false;
      return;
    }
    if (this.siege.mode === 'war' && this.war) {
      banners.forEach((b, i) => {
        b.group.visible = i < this.zone.sites.length;
        if (b.group.visible) b.setTeam(this.war!.ownerOf(i) === 0 ? 'blue' : 'red');
      });
      return;
    }
    if (this.siege.mode === 'endless') {
      banners.forEach((b, i) => { b.group.visible = i === 0; });
    } else {
      banners.forEach((b, i) => { b.group.visible = i < this.zone.sites.length || this.siege.phase === 'boss' || this.siege.phase === 'victory'; });
    }
    this.siege.sites.forEach((s, i) => banners[i].setTeam(s.state === 0 ? 'red' : 'blue'));
    banners[banners.length - 1].setTeam(this.siege.phase === 'victory' ? 'blue' : 'red');
  }

  // --- Settings -------------------------------------------------------------------------------
  /**
   * The Living World (R1): set the shading ramp, surface detail, highlights
   * and this land's ground colours for the chosen look. Instant: shader
   * inputs only, no reload.
   */
  private applyWorldLook(): void {
    const lp = LOOK_PARAMS[this.settings.worldLook];
    // The hero's ranged weapon (W3).
    if (this.player && isRanged(this.settings.ranged) && this.player.ranged !== this.settings.ranged) {
      this.player.setRanged(this.settings.ranged);
      this.weaponHud();
    }
    // Character style (V6): figures built from now on take it; yours changes at once.
    if (characterStyle.chunky !== (this.settings.characterStyle === 'chunky')) {
      characterStyle.chunky = this.settings.characterStyle === 'chunky';
      this.player?.model.applyLook(this.settings.look);
    }
    if (this.lookApplied !== lp.ramp) {
      setRampStyle(lp.ramp);
      this.lookApplied = lp.ramp;
    }
    // Very low keeps the light, colour and tone of a look but skips per-pixel surface detail.
    const cheap = this.settings.quality === 'verylow';
    lookUniforms.detail.value = cheap ? 0 : lp.detail;
    lookUniforms.spec.value = lp.spec;
    lookUniforms.ground.value = lp.ground;
    charLook.value = lp.characters;
    // The scroll coloured in: in the Ink look, the lands that have a wash; in the Anime look, every land.
    const ink = lp.wash ? animeWashFor(this.zone.id) : this.settings.worldLook === 'ink' ? inkWashFor(this.zone.id) : null;
    lookUniforms.masonry.value = cheap ? 0 : lp.masonry;
    // Yakshas spawned from now on take the look's horde (the Anime look's grey-green, tusked brutes).
    yakshaStyle.anime = this.settings.worldLook === 'anime';
    // ...and those already on the field change into it now.
    if (this.enemies) for (const e of this.enemies.enemies.values()) e.restyle();
    lookUniforms.wash.value = ink?.wash ?? 0;
    lookUniforms.clump.value = ink?.clump ?? 0;
    lookUniforms.crowns.value = ink?.crowns ?? 0;
    const calm = this.post?.material.uniforms.uCalm;
    if (calm) calm.value = ink && ink.wash > 0 ? 1 : 0;
    const g = { ...groundFor(this.zone.id), ...(ink?.ground ?? {}) };
    lookUniforms.grass.value.set(g.grass);
    lookUniforms.soil.value.set(g.soil);
    lookUniforms.rock.value.set(g.rock);
    lookUniforms.sand.value.set(g.sand);
    lookUniforms.snow.value.set(g.snow);
    lookUniforms.snowline.value = g.snowline;
    lookUniforms.waterLevel.value = this.zone.water?.level ?? -9999;
    // The HD texture pack (R2), if this build ships one.
    if (lp.ground > 0) void loadHdPack();
  }

  private lookApplied: string | null = null;

  private applySettings(): void {
    const s = this.settings;
    this.applyWorldLook();
    if (this.pets && (this.pets.localPet !== s.pet || this.pets.localOutfit !== s.petOutfit)) {
      this.pets.setLocal(s.pet, this.player.pos, s.petOutfit);
      this.send({ k: 'pet', p: s.pet, ...(s.petOutfit !== 'none' ? { o: s.petOutfit } : {}) });
    }
    this.input.mouseSensitivity = s.mouseSensitivity;
    this.input.padSensitivity = s.padSensitivity;
    this.input.invertY = s.invertY;
    this.input.bindings = s.bindings;
    this.input.touchMode = s.touchControls === 'on' || (s.touchControls === 'auto' && TouchControls.detect());
    this.input.touchSensitivity = s.touchSensitivity;
    EnemyManager.stealthLeniency = s.stealthLeniency * RULES[s.rules].stealth;
    if (this.crowd && this.world && this.crowdKey !== `${this.zone.id}|${crowdSize(s.crowdDensity, s.quality, CITIES[this.zone.id].r)}|${trafficCount(ROADS[this.zone.id], s.crowdDensity, s.quality)}`) this.loadCrowd();
    if (this.player) this.refreshStats();
    this.touch.configure({ scale: s.touchScale, lefty: s.touchLefty, opacity: s.touchOpacity });
    if (this.input.touchMode) this.input.exitPointerLock();
    this.cam.baseFov = s.fov;
    this.cam.shakeEnabled = s.cameraShake && !s.reducedMotion;
    this.cam.headBob = s.headBob && !s.reducedMotion;
    // Accessibility: UI scale, readable fonts, reduced motion, colour-blind filter, toggles, captions.
    // The player's UI scale, times the screen's (release QA: a 1440p or 4K monitor at 100 % gets a bigger HUD).
    applyUiScale(s.uiScale, window.innerHeight);
    document.body.classList.toggle('readable-font', s.readableFont);
    document.body.classList.toggle('sub-backdrop', s.subtitleBackdrop);
    document.documentElement.style.setProperty('--sub-scale', String(s.subtitleSize));
    setLanguage(s.language);
    void fontsFor(s.language);
    this.voice?.useLanguage(s.language);
    document.body.classList.toggle('reduced-motion', s.reducedMotion);
    this.post.material.uniforms.uCvd.value = ['off', 'protanopia', 'deuteranopia', 'tritanopia'].indexOf(s.colorBlind);
    this.input.toggles.clear();
    if (s.sprintToggle) this.input.toggles.add('sprint');
    if (s.aimToggle) this.input.toggles.add('aim');
    this.audio.onCue = s.soundCaptions ? (t) => { if (this.state === 'playing') this.hud.caption(t); } : null;
    this.cam.firstPerson = s.firstPerson;
    this.player?.model.setFirstPerson(s.firstPerson && this.state === 'playing');
    this.sun.castShadow = s.shadows;
    // Rules (R4): what the HUD shows, and how hard falls and wounds are.
    const rules = RULES[s.rules];
    this.hud.showDamageNumbers = ruleOr(rules.damageNumbers, s.damageNumbers);
    this.hud.minimap.root.style.display = rules.minimap ? '' : 'none';
    if (this.player) {
      this.player.regenRate = rules.healthRegen;
      this.player.fallScale = rules.fallDamage;
    }
    this.hud.showFps = s.showFps;
    this.audio.setVolumes(s.masterVolume, s.musicVolume, s.sfxVolume);
    this.audio.setAdaptiveMusic(s.adaptiveMusic);
    if (this.voice) {
      this.voice.enabled = s.voices;
      this.voice.voiceLanguage = s.voiceLanguage;
      this.voice.volume = s.voiceVolume * s.masterVolume;
    }
    this.telemetry.errors = s.shareErrors;
    this.telemetry.analytics = s.shareAnalytics;
    if (this.powers) this.powers.loadout = [...s.loadout.slice(0, 3), 'thunder'] as AbilityId[];
    const q = QUALITY_PRESETS[s.quality];
    this.renderer.setPixelRatio(this.ratios().out);
    this.applyShadowBudget(q);
    this.resize();
    if (this.player) {
      this.player.name = s.name;
      this.refreshStats();
    }
    saveSettings(s);
    this.resize();
  }

  /** Is an open-world system open yet (G28)? Outside the campaign, always. */
  unlocked(f: Feature): boolean {
    if (this.siege?.mode !== 'campaign' || !this.story) return true;
    return unlockedAt(f, { chapter: this.story.saved.chapter, storyDone: storyComplete(this.story.saved), ngPlus: this.ngPlus, minutes: this.playTime / 60 });
  }

  /** Field-guide cards for systems that opened during this session (G28), one every few seconds. */
  private introduceFeatures(dt: number): void {
    this.featureT -= dt;
    if (this.featureT > 0) return;
    this.featureT = 2;
    if (this.siege.mode !== 'campaign' || this.state !== 'playing' || this.tutorial.active || this.cutscene.active || this.loading) return;
    const p = { chapter: this.story.saved.chapter, storyDone: storyComplete(this.story.saved), ngPlus: this.ngPlus, minutes: this.playTime / 60 };
    // What was already open when the save loaded is known; only what opens while playing gets a card.
    if (!this.featuresSeen) {
      this.featuresSeen = new Set(toIntroduce(p, new Set()));
      return;
    }
    const next = toIntroduce(p, this.featuresSeen)[0];
    if (!next) return;
    this.featuresSeen.add(next);
    this.hud.hint(t(FEATURES[next].title), t(FEATURES[next].text));
    this.audio.uiConfirm();
    this.featureT = 12;
  }

  private featureT = 0;
  private featuresSeen: Set<Feature> | null = null;

  private saveConflicts: SaveConflict[] = [];
  /** The desktop updater's last status (I2). */
  private updateStatus: UpdateStatus | null = null;

  /** What the conflict screen shows of each copy (G29). */
  private conflictView(c: SaveConflict): SaveConflictView {
    const copy = (s: SaveData): SaveCopyView => ({
      hero: HEROES.find((x) => x.id === s.hero)?.name ?? '',
      zone: s.zone,
      chapter: s.story ? (storyComplete(s.story) ? 'Story complete' : CHAPTERS[s.story.chapter]?.title ?? '') : '',
      percent: Math.round(completion(s, (z) => MISSIONS[z].missions.length) * 100),
      playTime: formatPlayTime(s.playTime),
      seconds: s.playTime,
      updated: s.updated,
      ngPlus: s.ngPlus ?? 0,
    });
    const taken = allSlots().map((s, i) => i === c.slot || s !== null);
    return { slot: c.slot, here: copy(c.local), cloud: copy(c.cloud), spare: freeSlot(taken) };
  }

  /** A HUD toast (boot messages such as the Steam Deck notice). */
  toast(text: string): void {
    this.hud.toast(text);
  }

  /** The sun's shadow area and how far characters cast shadows, from the quality preset (G24). */
  private applyShadowBudget(q: (typeof QUALITY_PRESETS)[keyof typeof QUALITY_PRESETS]): void {
    const sc = this.sun.shadow.camera;
    // The shadow map's resolution follows the preset when it changes mid-game (release QA: it used to keep the size
    // the game started with until a restart). Dropping the old map makes three.js allocate one at the new size.
    const sh = this.sun.shadow;
    if (sh.mapSize.x !== q.shadowSize) {
      sh.mapSize.set(q.shadowSize, q.shadowSize);
      sh.map?.dispose();
      sh.map = null;
    }
    if (sc.right !== q.shadowBox) {
      sc.left = sc.bottom = -q.shadowBox;
      sc.right = sc.top = q.shadowBox;
      sc.updateProjectionMatrix();
    }
    LOD.rigShadow = q.rigShadow;
    LOD.rigDetail = q.rigDetail;
    LOD.rigCull = q.rigCull;
    this.propCull.setBudget(q.propPerMetre, q.propFloor, q.unitFloor);
  }

  /** Recompute player stat multipliers from the hero's perks (and gear). */
  refreshStats(): void {
    const perks = perksFor(this.settings.hero);
    const gear = this.inventoryStats();
    const p = this.player;
    const keys = Object.keys(BASE_STATS) as (keyof PlayerStats)[];
    const sk = this.progression.effects(this.settings.hero);
    for (const k of keys) p.stats[k] = (k in perks ? perks[k as keyof typeof perks] : 1) * (gear[k] ?? 1) * sk[k];
    // A rekindled smithy in this zone's city sharpens every blade and arrowhead.
    if (this.restoration?.has('smithy')) p.stats.damage *= 1.1;
    // Story choices (F34): the Scribe's brush, kept or broken.
    const ce = choiceEffects(this.story?.progress.choices ?? {});
    sk.inkRegen *= ce.inkRegen * (this.ascension?.mods().inkRegen ?? 1);
    sk.damage *= ce.damage;
    if (this.siege?.mode === 'endless') applyRunMods(sk, this.runBoons, this.siege.curses);
    else if (this.tower?.active) applyRunMods(sk, this.tower.boons, this.tower.curses);
    // Assist (F49): a wider perfect-draw window, never in PvP.
    if (!['war', 'wanted', 'duel', 'race'].includes(this.siege?.mode ?? '')) sk.perfectWindow *= this.settings.perfectWindowScale * this.rules.timing;
    p.skills = sk;
    Powers.cooldownMul = sk.cooldown;
    EnemyManager.skill.markTime = sk.markTime;
    EnemyManager.skill.reactionDamage = sk.reactionDamage;
    p.health = Math.min(p.health, p.maxHealth);
    p.ink = Math.min(p.ink, p.maxInk);
    this.refreshWeapons();
  }

  /** Equipment multipliers from the inventory. */
  protected inventoryStats(): Partial<PlayerStats> {
    return this.inventory.stats();
  }

  /** Open the inventory (optionally with the banner merchant's stock). */
  private openInventory(shop: boolean): void {
    this.pause();
    this.menu.showCustom('inventory', inventoryScreen(this.inventory, {
      use: (id) => this.useItem(id),
      close: () => this.resume(),
      click: () => this.audio.ui(),
      toast: (t) => this.hud.toast(t),
      weapons: { level: this.progression.level(this.settings.hero), owned: this.player.weapons, active: this.player.weapon, equip: (id) => this.player.equip(id) },
    }, shop ? SHOP_STOCK : null, { report: this.economy.report(), hint: (id) => this.economy.hint(id) }));
  }

  /** Spawn an enemy for a mission (routed to the authority in co-op). */
  requestSpawn(kind: EnemyKind, x: number, z: number): void {
    if (this.authority) {
      const e = this.enemies.spawn(kind, x, z, -2);
      this.effects.spawnBeam(e.pos, 60, 2, 0xe0102f);
    } else {
      this.send({ k: 'spawn', kind, p: [x, z] });
    }
  }

  /** The baked paper map for the current zone (built on first use per zone). */
  private zoneMap(): HTMLCanvasElement {
    if (!this.mapBase || this.mapBase.zone !== this.zone.id) {
      this.mapBase = { zone: this.zone.id, canvas: buildMapBase(this.zone, this.world.colliders.all) };
    }
    return this.mapBase.canvas;
  }

  /** Everything the minimap, compass and world map show. */
  mapMarkers(range = Infinity): MapMarker[] {
    const p = this.player.pos;
    const out: MapMarker[] = [];
    const near = (x: number, z: number): boolean => Math.abs(x - p.x) < range && Math.abs(z - p.z) < range;
    for (const n of this.zone.pois) if (near(n[1], n[2])) out.push({ kind: 'poi', x: n[1], z: n[2], label: n[0] });
    this.siege.sites.forEach((s, i) => out.push({ kind: s.state === 2 ? 'site-blue' : s.state === 1 ? 'site-siege' : 'site-red', x: s.pos.x, z: s.pos.z, label: this.zone.siteNames[i] }));
    for (const v of this.vehicles.vehicles) if (near(v.pos.x, v.pos.z) && v !== this.player.vehicle) out.push({ kind: 'vehicle', x: v.pos.x, z: v.pos.z });
    for (const m of this.missions.markers()) out.push({ kind: m.kind, x: m.x, z: m.z, label: m.label });
    for (const m of this.tales.markers()) out.push({ kind: m.kind, x: m.x, z: m.z, label: m.label });
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive) continue;
      const kind = e.kind === EnemyKind.Warden ? 'boss' : e.kind === EnemyKind.Brute ? 'brute' : 'enemy';
      if (kind === 'boss' || near(e.pos.x, e.pos.z)) out.push({ kind, x: e.pos.x, z: e.pos.z });
    }
    out.push(...this.rebuilding.lookout([...this.enemies.enemies.values()].filter((e) => e.alive && !near(e.pos.x, e.pos.z)).map((e) => ({ x: e.pos.x, z: e.pos.z }))));
    const threatened = this.territory.threatened();
    for (const o of this.outposts.markers()) {
      if (o.kind === 'shrine' && !near(o.x, o.z) && !this.stealth.syncedHere) continue;
      out.push(threatened && o.label === threatened.name ? { ...o, kind: 'camp-red', label: `⚔ ${o.label} · under attack` } : o);
    }
    out.push(...this.civilians.markers(), ...this.stealth.markers(), ...this.contracts.markers(), ...this.bounties.mapMarkers(), ...this.warbands.markers(), ...this.forts.markers(), ...this.battle.markers(), ...this.champions.mapMarkers(), ...this.scrolls.mapMarkers(), ...this.chases.markers(), ...this.harbour.markers());
    for (const id of this.pets.sensed.keys()) {
      const e = this.enemies.enemies.get(id);
      if (e?.alive && !near(e.pos.x, e.pos.z)) out.push({ kind: e.kind === EnemyKind.Brute ? 'brute' : 'enemy', x: e.pos.x, z: e.pos.z });
    }
    const city = this.world.city.def;
    if (this.cityFound) out.push({ kind: 'poi', x: city.x, z: city.z, label: city.name });
    else out.push({ kind: 'fog', x: city.x, z: city.z, r: city.r + 22 });
    for (const g of this.social.pingMarkers()) out.push({ kind: 'ping', x: g.x, z: g.z, label: g.label });
    if (this.colossus.active) out.push({ kind: 'boss', x: this.colossus.pos.x, z: this.colossus.pos.z, label: 'The Colossus' });
    if (this.waypoint) out.push({ kind: 'waypoint', x: this.waypoint[0], z: this.waypoint[1] });
    for (const r of this.remotes.values()) out.push({ kind: 'ally', x: r.pos.x, z: r.pos.z, yaw: r.yaw, label: r.name });
    out.push({ kind: 'player', x: p.x, z: p.z, yaw: this.player.yaw, label: this.player.name });
    return out;
  }

  private openMap(): void {
    this.tutStats.mapOpened++;
    this.pause();
    this.closeMapView();
    const view = mapScreen(this.zone, this.zoneMap(), () => this.mapMarkers(), [this.player.pos.x, this.player.pos.z], this.waypoint, {
      close: () => this.resume(),
      click: () => this.audio.ui(),
      setWaypoint: (w) => {
        this.waypoint = w;
        if (w) this.effects.spawnBeam(new THREE.Vector3(w[0], this.world.heightAt(w[0], w[1]), w[1]), 40, 1.5, 0xf2c22e);
      },
      travel: this.state === 'paused' && !this.net ? { points: this.travelPoints(), go: (p) => this.fastTravel(p) } : undefined,
    });
    this.mapView = view;
    this.menu.showCustom('map', view.el);
  }

  bark(key: BarkKey, pos: THREE.Vector3, voice: VoiceKind, speaker: string, priority = 1, cooldown = 6): void {
    if (this.state !== 'playing' || this.replay.playing) return;
    const line = this.voice.say(key, pos, voice, speaker, priority, cooldown);
    if (line) this.lipSync(speaker, lineSeconds(line));
  }

  /** Move a speaker's mouth: Yakshas (y<id>), townsfolk (civ-<n>), the companion and named NPCs. */
  /** When the last cutscene ended (seconds of game time), so scenes do not pile up. */
  private lastCineEnd = -999;

  /** Whether a gameplay cutscene (checkpoint, mission, boss) may take the camera now (J3). */
  private cineOk(cooldown = true, boss = false, story = false): boolean {
    const p = this.player;
    // Scenes are solo: in co-op one player's cutscene would freeze them while the others fight on (J8).
    if (this.net || !cutsceneAllowed(this.settings.cutscenes, story ? 'story' : 'extra')) return false;
    return this.state === 'playing' && this.siege.mode === 'campaign' && !this.customMap && !this.tutorial.active && !this.cutscene.active
      && !this.loading && !p.vehicle && !p.isCrow && !p.swimming && !p.climbing && !p.hanging && !p.downed && p.riding < 0
      && this.siege.phase !== 'siege' && (boss || this.siege.phase !== 'boss') && !this.colossus.active && (!cooldown || this.time - this.lastCineEnd > 6);
  }

  /** Play a gameplay cutscene with the hero safe; `done` runs when it ends or is skipped. */
  private playScene(scene: Cutscene, done?: () => void): void {
    this.player.iFrames = Math.max(this.player.iFrames, 999);
    this.cutscene.play(scene, () => {
      this.player.iFrames = 1;
      this.lastCineEnd = this.time;
      done?.();
    });
  }

  /** A mission's briefing, start or completion scene (J4); false when none plays. */
  private missionScene(kind: 'brief' | 'start', def: MissionDef, giver: NpcDef | null, done?: () => void): boolean {
    // The briefing runs straight on from talking, and the start straight on from accepting: no cooldown.
    if (!this.cineOk(false) || this.net) return false;
    const hero: [number, number] = [this.player.pos.x, this.player.pos.z];
    const scene = kind === 'brief' && giver ? briefingScene(def, giver, hero, this.zone.id) : missionStartScene(def, hero, this.zone.id);
    if (!scene) return false;
    this.playScene(scene, done);
    return true;
  }

  /** A finished mission's scene (J4): the giver's thanks, when the moment is calm. */
  private missionDone(id: string): void {
    const set = MISSIONS[this.zone.id];
    const def = set.missions.find((m) => m.id === id);
    if (!def || this.net || !this.cineOk() || [...this.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(this.player.pos) < 22)) return;
    const giver = set.npcs.find((n) => n.mission === id) ?? null;
    this.playScene(missionDoneScene(def, giver, [this.player.pos.x, this.player.pos.z], this.player.yaw, this.zone.id));
  }

  /** A checkpoint's scene (J3): what was just done, then the next objective. */
  private checkpointScene(ch: Chapter, step: number, done: () => void): boolean {
    if (!this.cineOk()) return false;
    const next = ch.steps[step + 1] ?? null;
    let target: [number, number] | null = null;
    if (next && this.zone.id === ch.zone) target = stepTarget(next, ch.zone) ?? this.story.objective(this.siege.sites.map((s) => ({ x: s.pos.x, z: s.pos.z, open: s.state === 0, active: s.state === 1 })))?.target ?? null;
    const scene = checkpointScene(ch.steps[step], next, { zone: this.zone.id, hero: [this.player.pos.x, this.player.pos.z], heroYaw: this.player.yaw, target });
    if (!scene) return false;
    this.playScene(scene, done);
    return true;
  }

  /** The land whose first-arrival flyover has been considered this visit (J6). */
  private flyoverZone = -1;
  /** Seconds since this game or land started (roaming packs hold off at first). */
  private sinceStart = 0;
  /** Today's streak reward, held until the moment is calm. */
  private dailyPending = false;

  /** The first time the hero arrives in a land, fly over it before anything else plays (J6). */
  private maybeFlyover(): void {
    if (this.flyoverZone === this.zone.id || this.loading || this.siege.mode !== 'campaign' || this.customMap || this.net) return;
    if (!this.cineOk(false)) return;
    this.flyoverZone = this.zone.id;
    const KEY = 'helarrow.flyovers.v1';
    let seen: number[] = [];
    try { seen = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* private or blocked */ }
    if (!Array.isArray(seen) || seen.includes(this.zone.id)) return;
    seen.push(this.zone.id);
    try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* private or blocked */ }
    this.playScene(flyoverScene(this.zone.id, [this.player.pos.x, this.player.pos.z], this.player.yaw));
  }

  /** Continuing a save: tell the story so far once the land is ready (J7). */
  private recapPending = false;

  private maybeRecap(): void {
    if (!this.recapPending || this.loading) return;
    if (this.siege.mode !== 'campaign' || this.net || !this.storyOn) {
      this.recapPending = false;
      return;
    }
    if (!this.cineOk(false, false, true)) return;
    this.recapPending = false;
    const p = this.story.progress;
    const done = storyComplete(p);
    const i = done ? CHAPTERS.length : p.chapter;
    if (i === 0 && p.step === 0) return;
    const scene = recapScene(CHAPTERS.slice(Math.max(0, i - 2), i), done ? null : CHAPTERS[i] ?? null, this.zone.id, [this.player.pos.x, this.player.pos.z], this.player.yaw);
    this.playScene(scene);
  }

  /** A chapter's intro or outro, staged with a cast (J2). */
  private staged(scene: Cutscene, kind: 'intro' | 'outro', ch: Chapter): Cutscene {
    const i = CHAPTERS.indexOf(ch);
    return cinematize(scene, { kind, chapter: ch, firstOfAct: i === 0 || CHAPTERS[i - 1]?.act !== ch.act });
  }

  /** A cutscene's sound cue (J1). */
  private cineCue(c: Cue): void {
    const a = this.audio;
    switch (c) {
      case 'gong': a.gong(1); break;
      case 'bell': a.bell(2, 12); break;
      case 'thunder': a.thunder(0.3); break;
      case 'roar': a.growl(0.6); break;
      case 'horn': a.horn(); break;
      case 'whoosh': a.flap(); break;
      case 'drum': a.stinger('wave'); break;
      case 'swell': a.stinger('phase'); break;
      case 'stinger': a.stinger('discovery'); break;
    }
  }

  private lipSync(speaker: string, seconds: number): void {
    const y = /^y(\d+)$/.exec(speaker);
    if (y) {
      this.enemies.enemies.get(Number(y[1]))?.talk(seconds);
      return;
    }
    const c = /^civ-(\d+)$/.exec(speaker);
    if (c) {
      this.civilians.talk(Number(c[1]), seconds);
      return;
    }
    this.allies?.talk(speaker.toLowerCase(), seconds);
    if (!this.missions.talk(speaker, seconds)) {
      // Lines spoken by the hero's own party (the Scribe narrates off-screen).
      if (speaker === this.player.name || speaker === heroById(this.settings.hero).name) this.player.model.talk(seconds);
    }
  }

  /** Codex id of this zone's secret city. */
  private cityCodexId(): string {
    return placeId(this.world.city.def.name);
  }

  get cityFound(): boolean {
    return this.profile.codex.has(this.cityCodexId());
  }

  /** Walking up to the walls reveals the secret city (README §12.5). */
  private bellT = 20;
  /** Last checkpoint reached in this zone (README §13.4): respawns prefer it. */
  private checkpoint: { x: number; z: number; label: string } | null = null;
  private cityCheckpointed = false;

  setCheckpoint(x: number, z: number, label: string): void {
    if (this.siege.mode !== 'campaign' || this.customMap || this.state !== 'playing') return;
    const cp = this.checkpoint;
    if (cp && Math.hypot(cp.x - x, cp.z - z) < 12) {
      cp.label = label;
      return;
    }
    if (this.world.colliders.pointInside(new THREE.Vector3(x, this.world.heightAt(x, z) + 0.5, z)) || this.world.waterAt(x, z) !== null) return;
    this.checkpoint = { x, z, label };
    this.hud.toast(`✓ Checkpoint, ${label}`);
    this.audio.checkpoint();
  }

  /** Field-guide triggers (README §8.6), sampled a few times a second. */
  private updateHints(dt: number): void {
    this.hints.update(dt);
    this.hintScanT -= dt;
    if (this.hintScanT > 0) return;
    this.hintScanT = 0.5;
    const p = this.player.pos;
    const city = this.world.city;
    const inCity = Math.hypot(p.x - city.def.x, p.z - city.def.z) < city.def.r - 6;
    if (inCity && this.cityFound) this.hints.trigger('city');
    for (const e of this.enemies.enemies.values()) {
      if (e.alive && e.sentry && !e.aware && e.pos.distanceTo(p) < 30) {
        this.hints.trigger('sentry');
        this.hints.trigger('distract');
        break;
      }
    }
    if (inCity && city.hay.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 8)) this.hints.trigger('hide');
    if (this.cityFound && city.viewpoints.some((v) => Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 30)) this.hints.trigger('viewpoint');
  }

  /** Where the camera's aim meets the ground, within `range` metres of the player. */
  private aimGround(range: number): THREE.Vector3 | null {
    const cam = this.cam.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const p = cam.position.clone();
    for (let d = 0; d < range + 8; d += 0.5) {
      p.addScaledVector(dir, 0.5);
      const g = this.world.heightAt(p.x, p.z);
      if (p.y <= g || this.world.colliders.pointInside(p)) {
        if (p.distanceTo(this.player.pos) > range) break;
        return new THREE.Vector3(p.x, g, p.z);
      }
    }
    // Nothing in reach: lob it as far as it goes along the aim.
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(range * 0.7).add(this.player.pos);
    return flat.setY(this.world.heightAt(flat.x, flat.z));
  }

  /** A checkpoint on the city street nearest to a point. */
  private cityCheckpoint(x: number, z: number, label: string): void {
    const nodes = this.world.city.nodes;
    if (!nodes.length) return;
    const [nx, nz] = nodes[nearestNode(nodes, x, z)];
    this.setCheckpoint(nx, nz, label);
  }

  private checkCity(dt: number): void {
    const cd = this.world.city.def;
    const dc = Math.hypot(this.player.pos.x - cd.x, this.player.pos.z - cd.z);
    if (dc < cd.r - 10 && !this.cityCheckpointed && this.player.grounded) {
      this.cityCheckpointed = true;
      // What your choices did to this city, as you walk in (D4).
      const fate = this.cityFate();
      if (fate?.why) window.setTimeout(() => this.hud.toast(t(fate.why)), 2500);
      this.cityCheckpoint(this.player.pos.x, this.player.pos.z, cd.name);
    } else if (dc > cd.r + 25) this.cityCheckpointed = false;
    this.audio.setCity(1 - Math.max(0, Math.min(1, (dc - cd.r * 0.7) / 30)));
    this.bellT -= dt;
    if (this.bellT <= 0) {
      // The spire / clock rings the hour (roughly every minute of play).
      this.bellT = 60;
      if (dc < 220) this.audio.bell(3, dc);
    }
    if (this.cityFound || this.customMap) return;
    const c = this.world.city.def;
    if (Math.hypot(this.player.pos.x - c.x, this.player.pos.z - c.z) > c.r + 18) return;
    this.profile.discover(this.cityCodexId());
    this.profile.add('city', Object.values(CITIES).filter((x) => this.profile.codex.has(placeId(x.name))).length);
    this.hud.showBanner('SECRET CITY DISCOVERED', c.name, 4.5);
    this.audio.bell(5, 30);
    this.gainXp(250);
    this.inventory.addShards(150);
  }

  /** Fast-travel points (README §12.4): the zone start, reclaimed banners and freed camps. */
  private travelPoints(): { label: string; x: number; z: number }[] {
    const pts = [{ label: '🏁 Zone start', x: this.zone.spawn[0], z: this.zone.spawn[1] }];
    this.siege.sites.forEach((s, i) => {
      if (s.state === 2) pts.push({ label: `🚩 ${this.zone.siteNames[i] ?? `Banner ${i + 1}`}`, x: s.pos.x + 5, z: s.pos.z + 5 });
    });
    return [...pts, ...this.outposts.travelPoints(), ...this.forts.travelPoints()];
  }

  private fastTravel(p: { label: string; x: number; z: number }): void {
    const near = [...this.enemies.enemies.values()].some((e) => e.alive && e.pos.distanceTo(this.player.pos) < 28);
    if (near) {
      this.hud.toast('Yakshas are too close to travel');
      return;
    }
    this.player.exitVehicle();
    this.player.spawn(p.x, p.z, this.player.yaw);
    this.resume();
    this.flash = 0.8;
    this.effects.ring(this.player.pos, 6, 0x1e3bd6, 0.6);
    this.hud.toast(`Travelled to ${p.label.replace(/^\S+\s/, '')}`);
  }

  private closeMapView(): void {
    this.mapView?.dispose();
    this.mapView = null;
  }

  /** Release of the sigil key: recognise the stroke and cast. */
  private finishSigil(): void {
    const def = this.sigils.end();
    if (!def) {
      this.audio.thud();
      return;
    }
    const inLoadout = this.powers.loadout.includes(def.id);
    if (this.powers.castId(def.id, inLoadout ? 0 : 5)) {
      this.profile.add('sigil');
      this.effects.ring(this.player.pos, 3.5, 0x111111, 0.4);
      this.effects.shardBurst(this.player.pos.clone().setY(this.player.pos.y + 1.2), 16, 5);
      this.tutStats.casts = this.powers.casts;
    } else if (this.powers.cooldownLeft(def.id) > 0) {
      this.hud.toast(`${def.name} recharging · ${Math.ceil(this.powers.cooldownLeft(def.id))}s`);
    }
  }

  /** Azure paint shot: a walkable bridge from your feet. Dream paint shot: a climbable vine on a wall. */
  private paintShot(i: ImpactInfo): void {
    const w = this.world;
    if (i.ink === 2) {
      const a = this.player.pos.clone();
      const b = i.pos.clone();
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 3 || len > 40 || Math.abs(b.y - a.y) / len > 0.9) {
        this.hud.toast(len > 40 ? 'Too far to paint a bridge' : 'Too steep for an ink bridge');
        return;
      }
      w.paint.addBridge(a, b);
      this.audio.bloom();
      this.send({ k: 'paint', kind: 'bridge', v: [a.x, a.y, a.z, b.x, b.y, b.z] });
    } else {
      const s = w.colliders.nearestSurface(i.pos.x, i.pos.z, 1.5);
      const y0 = w.heightAt(i.pos.x, i.pos.z);
      if (!s || s.c.y1 - y0 < 1.5 || s.c.y1 - y0 > 40) {
        this.hud.toast('Dream vines need a wall or rock to climb');
        return;
      }
      const x = s.px + s.nx * 0.3, z = s.pz + s.nz * 0.3;
      w.paint.addVine(x, z, s.nx, s.nz, w.heightAt(x, z), s.c.y1);
      this.audio.bloom();
      this.send({ k: 'paint', kind: 'vine', v: [x, z, s.nx, s.nz, w.heightAt(x, z), s.c.y1] });
    }
    this.effects.shardBurst(i.pos, 14, 5, i.ink === 2 ? 0x1e3bd6 : 0x8f6bff);
    this.profile.add('paint');
  }

  /** Leap onto a train car's roof; a pair of Yakshas is already riding further down. */
  private boardTrain(ride: { pos: THREE.Vector3; top: number; id: number }): void {
    const p = this.player;
    p.pos.set(ride.pos.x, ride.top + 0.4, ride.pos.z);
    p.vel.set(0, 2, 0);
    this.effects.shardBurst(p.pos.clone(), 16, 5);
    this.audio.jump();
    this.trainWarned = false;
    if (this.authority) this.trainRaid = 2;
    this.profile.add('train');
  }

  private trainWarned = false;
  /** Yakshas still to leap onto the train (they board cars other than yours). */
  private trainRaid = 0;

  private updateTrainRaid(): void {
    const p = this.player;
    if (this.trainRaid <= 0 || p.riding < 0) return;
    const b = this.world.boardables().find((c) => c.id !== p.riding && c.endsIn > 6 && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 40);
    if (!b) return;
    const e = this.enemies.spawn(EnemyKind.Grunt, b.pos.x, b.pos.z, -2);
    e.pos.y = b.top;
    this.effects.spawnBeam(e.pos, 20, 1.2, 0xe0102f);
    if (--this.trainRaid === 1) this.hud.toast('Yakshas on the roof! Fight along the train');
  }

  // --- Photo mode ---------------------------------------------------------------------------------
  enterPhoto(): void {
    if (this.photo.active || (this.state !== 'playing' && this.state !== 'paused')) return;
    if (this.state === 'playing') this.pause();
    this.menu.show('none');
    this.hud.show(false);
    this.input.enabled = true;
    this.photo.enter();
    this.photoContest.announce();
  }

  /** Trailer camera (README §15.2): lives inside photo mode and borrows its free camera. */
  enterTrailer(): void {
    if (!this.photo.active || this.trailer.active) return;
    this.photo.panel.classList.add('hidden');
    this.trailer.enter();
  }

  exitTrailer(): void {
    if (!this.trailer.active) return;
    this.trailer.exit();
    if (this.photo.active) this.photo.panel.classList.remove('hidden');
  }

  exitPhoto(): void {
    if (!this.photo.active) return;
    if (this.trailer.active) this.exitTrailer();
    this.photo.exit();
    this.player.model.setVisible(!this.player.isCrow);
    this.player.model.cape.mesh.visible = !this.player.isCrow;
    this.palette.setInk(this.player.inkId);
    this.input.exitPointerLock();
    this.input.enabled = false;
    this.hud.show(true);
    this.menu.show('pause');
    this.cam.camera.fov = this.cam.baseFov;
    this.cam.camera.updateProjectionMatrix();
  }

  /** Strike an emote pose and advance the rig so it shows even while time is frozen. */
  private photoPose(emote: number): void {
    const p = this.player;
    if (emote < 0) p.emote = -1;
    else p.playEmote(emote);
    for (let i = 0; i < 45; i++) p.update(1 / 60, this.attract.input, this.attract.rig, false);
  }

  /** Save the current frame as a PNG (with an optional HELARROW mark). */
  private capturePhoto(watermark: boolean): void {
    this.profile.add('photo');
    this.render();
    this.missions.onPhoto(this.cam.camera, {
      night: Math.max(this.clockNight, this.festivals.night) > 0.45,
      snow: this.palette.snowCover > 0.5 || this.weather.mix.snow > 0.5,
      animals: (sp) => this.wildlife?.positionsOf(sp) ?? [],
    });
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(src, 0, 0);
    this.photoContest.judge(this.cam.camera, out);
    if (watermark) {
      const size = Math.round(out.height * 0.045);
      ctx.font = `${size}px Bangers, Impact, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e0102f';
      ctx.fillText('HELARROW', out.width - size * 0.6 + 3, out.height - size * 0.6 + 3);
      ctx.fillStyle = '#111111';
      ctx.fillText('HELARROW', out.width - size * 0.6, out.height - size * 0.6);
    }
    this.flash = 0.6;
    this.audio.ui();
    // Desktop (L3): to Pictures/HELARROW and the Steam screenshot library, where Steam shares it.
    const nat = native();
    if (nat?.savePhoto) {
      const url = out.toDataURL('image/png');
      this.lastPhoto = Math.round(url.length * 0.75);
      void nat.savePhoto(url, this.zone.name).then((r) => {
        if (!r?.ok) this.hud.toast(t('Could not save the photo'));
        else this.hud.toast(r.steam ? t('📷 Added to your Steam screenshots, share it from Steam (Shift+Tab › Screenshots)') : `📷 ${t('Saved to Pictures/HELARROW')}`);
      });
      return;
    }
    out.toBlob((blob) => {
      if (!blob) return;
      this.lastPhoto = blob.size;
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = URL.createObjectURL(blob);
      a.download = `helarrow-${stamp}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  }

  /** Size of the last captured photo in bytes (tests). */
  lastPhoto = 0;

  /** Send this week's best contest photo to the featured board (L3). */
  async submitBestPhoto(): Promise<void> {
    const best = this.photoContest.best();
    if (!best) {
      this.hud.toast(t('Take a picture that scores in this week’s contest first'));
      return;
    }
    const r = await submitPhoto({ id: photoId(), week: best.week, score: best.score, name: this.player.name, thumb: best.thumb });
    if (!r) this.hud.toast(t('The photo board is offline, try again later'));
    else if (!r.ok) this.hud.toast(`${t('The photo board refused it')}: ${r.error ?? ''}`);
    else this.hud.toast(r.pending ? t('🏆 Sent! It will be featured once a moderator has seen it') : t('🏆 Sent to this week’s featured photos'));
  }

  /** This week's and last week's featured photos (L3), over photo mode. */
  async showFeatured(): Promise<void> {
    document.querySelector('.photo-gallery')?.remove();
    const box = h('div', { class: 'photo-gallery' }, h('p', { text: t('Loading…') }));
    document.body.append(box);
    const close = h('button', { class: 'btn', onclick: () => { this.audio.ui(); box.remove(); } }, t('Close'));
    const data = await fetchFeatured();
    box.innerHTML = '';
    const week = (title: string, theme: string, list: { name: string; score: number; thumb: string }[]): HTMLElement =>
      h('section', {}, h('h3', { text: `${title} · ${theme}` }), list.length
        ? h('div', { class: 'gallery-grid' }, ...list.map((p, i) => h('figure', {}, h('img', { src: p.thumb, alt: '' }), h('figcaption', { text: `${i === 0 ? '🥇 ' : ''}${p.name} · ${p.score}` }))))
        : h('p', { class: 'small', text: t('No featured photos yet, be the first.') }));
    if (!data) box.append(h('p', { text: t('The photo board is offline, try again later') }));
    else box.append(h('h2', { text: t('Featured photos') }), week(t('This week'), data.theme, data.featured), week(t('Last week’s winners'), data.last.theme, data.last.featured));
    box.append(h('div', { class: 'stack row-end' }, close));
    translateTree(box);
  }

  /** Mission journal: sieges plus side missions. */
  // --- Banner War (README §14.9) ------------------------------------------------------------
  /** Create or drop the war controller to match the siege mode, and wire the arrow hooks. */
  private syncWar(): void {
    if (this.siege.mode !== 'war') {
      if (this.war) {
        this.war = null;
        if (!this.wanted && !this.duel) Arrows.pvp = null;
        this.hud.setWar(null);
        for (const r of this.remotes.values()) r.setTeam(-1);
      }
      return;
    }
    if (this.war) return;
    this.war = new War(this.siege.sites.map((s) => s.pos));
    this.warTeamSeen = -1;
    this.warEnded = false;
    Arrows.pvp = (a, p0, p1) => this.pvpTest(a, p0, p1);
    Arrows.onPvp = (hit) => this.onPvpHit(hit);
  }

  /** Base for the local archer's team: Blue at the zone start, Crimson at the Warden's ring. */
  private warBase(): THREE.Vector3 {
    const t = this.war?.team(this.localId) ?? 0;
    const [x, z] = t === 0 ? this.zone.spawn : this.zone.boss;
    const a = Math.random() * Math.PI * 2;
    return new THREE.Vector3(x + Math.cos(a) * 4, 0, z + Math.sin(a) * 4);
  }

  /** May archer `a` hurt archer `b`? Banner War: rival teams. Wanted: along a contract only. */
  private pvpRival(a: string, b: string): boolean {
    if (this.war) {
      if (this.war.state.winner >= 0) return false;
      const ta = this.war.team(a), tb = this.war.team(b);
      return ta !== undefined && tb !== undefined && ta !== tb;
    }
    if (this.duel) return this.duel.canHit(a, b);
    return !!this.wanted && this.wanted.canStrike(a, b);
  }

  /** Arrow vs archer capsule: remote arrows test you (damage), your arrows test rivals (visuals). */
  private pvpTest(a: { local: boolean; owner: string }, p0: THREE.Vector3, p1: THREE.Vector3): { t: number; head: boolean; id: string } | null {
    if (!this.war && !this.wanted && !this.duel) return null;
    const hit = (base: THREE.Vector3, id: string): { t: number; head: boolean; id: string } | null => {
      for (let k = 1; k <= 6; k++) {
        const t = k / 6;
        const x = p0.x + (p1.x - p0.x) * t, y = p0.y + (p1.y - p0.y) * t, z = p0.z + (p1.z - p0.z) * t;
        if (Math.hypot(x - base.x, z - base.z) < 0.5 && y > base.y && y < base.y + 1.85) return { t, head: y > base.y + 1.45, id };
      }
      return null;
    };
    if (!a.local) {
      if (!this.pvpRival(a.owner, this.localId) || this.player.downed || this.player.isCrow) return null;
      return hit(this.player.pos, this.localId);
    }
    for (const r of this.remotes.values()) {
      if (!this.pvpRival(this.localId, r.id) || r.downed || r.isCrow) continue;
      const h = hit(r.pos, r.id);
      if (h) return h;
    }
    return null;
  }

  private onPvpHit(h: { local: boolean; owner: string; ink: number; draw: number; perfect: boolean; head: boolean; id: string; pos: THREE.Vector3; dir: THREE.Vector3 }): void {
    this.effects.inkStar(h.pos, h.head ? 1.1 : 0.8, h.ink === 0 ? undefined : ARROW_COLORS[h.ink]);
    if (h.local) return;
    // You were hit: the victim decides and tells everyone.
    const dmg = Math.round(arrowDamage({ ink: h.ink, draw: h.draw, perfect: h.perfect, head: h.head }) * PVP_DAMAGE);
    this.takePvp(h.owner, dmg, h.head, h.pos.clone().sub(h.dir), 'arrow');
  }

  /** Apply a PvP hit to the local archer and report it. In Wanted every contract blow is fatal. */
  private takePvp(owner: string, dmg: number, head: boolean, from: THREE.Vector3, how: KillHow): void {
    const wasDown = this.player.downed;
    // Wanted: did you see it coming? (the attacker was inside your view)
    let incognito = false;
    if (this.wanted) {
      // Fatal whatever the armour or ward (a well-timed dodge roll still saves you).
      dmg = 1e6;
      this.player.shield = 0;
      const to = this.remotes.get(owner)?.pos ?? from;
      const fwd = new THREE.Vector3();
      this.cam.camera.getWorldDirection(fwd);
      const dir = to.clone().sub(this.player.pos).setY(0).normalize();
      incognito = fwd.setY(0).normalize().dot(dir) < Math.cos(THREE.MathUtils.degToRad(70));
    }
    this.player.takeDamage(dmg, from, this.cam.yaw);
    const dead = !wasDown && this.player.downed;
    this.send({ k: 'pvp', by: owner, dmg: Math.min(500, Math.round(dmg)), dead, head, ...(this.wanted ? { w: KILL_HOWS.indexOf(how), u: incognito } : {}) });
    if (dead) {
      const who = this.remotes.get(owner)?.name ?? 'A rival';
      if (this.wanted) {
        const v = killValue(this.wanted.state, owner, this.localId, how, incognito);
        this.hud.showBanner(v.kind === 'stun' ? 'YOU WERE STUNNED' : 'YOU WERE CAUGHT', v.kind === 'stun' ? `${who} turned on their hunter` : `${who} was hunting you${incognito ? ', you never saw them' : ''}`, 3);
        if (this.authority) this.wantedKill(owner, this.localId, how, incognito);
      } else {
        this.hud.feedLine(`${who} banished you`);
        if (this.authority) this.war?.kill(owner);
      }
    }
    if (this.authority) this.duel?.hit(owner, this.localId, dmg, dead);
  }

  /** Host: score a Wanted kill (the ring is redrawn and shared in the next snapshot). */
  private wantedKill(killer: string, victim: string, how: KillHow, incognito: boolean): void {
    this.wanted?.kill(killer, victim, how, incognito, this.huntIds());
  }

  /** Everyone taking part in the hunt (spectators sit it out). */
  private huntIds(): string[] {
    return [this.localId, ...[...this.remotes.values()].filter((r) => !r.spectator).map((r) => r.id)];
  }

  private onPvpEvent(victim: string, e: { by: string; dmg: number; dead: boolean; head: boolean; w?: number; u?: boolean }): void {
    const vName = this.remotes.get(victim)?.name ?? 'Someone';
    if (this.authority) this.duel?.hit(e.by, victim, e.dmg, e.dead);
    if (e.by === this.localId) {
      this.hud.hitMarker(e.head, e.dead);
      const r = this.remotes.get(victim);
      if (r) this.hud.damageNumber(r.pos.clone().setY(r.pos.y + 1.8), e.dmg, e.head);
      if (e.dead && !this.wanted) {
        this.hud.toast(`You banished ${vName} (+5)`);
        this.gainXp(40);
      }
    }
    if (e.dead && this.wanted) {
      const how = KILL_HOWS[e.w ?? 0] ?? 'arrow';
      const v = killValue(this.wanted.state, e.by, victim, how, !!e.u);
      if (e.by === this.localId && v.kind === 'contract') {
        this.hud.showBanner('CONTRACT COMPLETE', `${vName} · +${v.points}${e.u ? ' · incognito' : ''}`, 2.5);
        this.audio.victory('achievement');
      } else if (e.by === this.localId && v.kind === 'stun') {
        this.hud.showBanner('PURSUER STUNNED', `${vName} was hunting you · +${WANTED_POINTS.stun}`, 2.5);
      } else if (e.by !== this.localId) this.hud.feedLine(`${this.remotes.get(e.by)?.name ?? 'Someone'} ${v.kind === 'stun' ? 'stunned' : 'caught'} ${vName}`);
      if (this.authority) this.wantedKill(e.by, victim, how, !!e.u);
      return;
    }
    if (e.dead) {
      const by = e.by === this.localId ? this.player.name : this.remotes.get(e.by)?.name ?? 'Someone';
      if (e.by !== this.localId) this.hud.feedLine(`${by} banished ${vName}`);
      if (this.authority) this.war?.kill(e.by);
    }
  }

  private onWarFlip(site: number, team: number): void {
    const name = this.zone.siteNames[site] ?? `Site ${site + 1}`;
    const mine = team === this.war?.team(this.localId);
    this.hud.toast(`${mine ? '🔵' : '🔴'} ${TEAM_NAMES[team]} took ${name}`);
    if (mine) this.audio.victory();
    else this.audio.horn();
    this.syncBanners();
  }

  /** Per-frame war upkeep: host scoring, team setup, HUD and the result. */
  private updateWar(dt: number, playing: boolean): void {
    this.updateWanted(dt, playing);
    this.updateDuel(dt, playing);
    this.syncWar();
    const war = this.war;
    if (!war) return;
    if (this.authority && playing) {
      const players = this.targets().filter((t) => t.id === this.localId || this.remotes.has(t.id));
      for (const f of war.update(dt, players)) this.onWarFlip(f.site, f.team);
    }
    const me = war.team(this.localId) ?? -1;
    if (me !== this.warTeamSeen && me >= 0) {
      // First time we know our team: go to base.
      this.warTeamSeen = me;
      const b = this.warBase();
      this.player.spawn(b.x, b.z, this.player.yaw);
      this.cam.snapTo(this.player.pivot(new THREE.Vector3()));
      this.hud.showBanner(`TEAM ${TEAM_NAMES[me as 0 | 1].toUpperCase()}`, 'Hold the banner sites · banish rival archers', 3.5);
      this.syncBanners();
    }
    for (const r of this.remotes.values()) r.setTeam(war.team(r.id) ?? -1);
    const st = war.state;
    this.hud.setWar({ score: st.score, owners: st.sites.map(siteOwner), progress: st.sites, time: st.time, myTeam: me });
    if (st.winner >= 0 && !this.warEnded && this.state === 'playing') {
      this.warEnded = true;
      const title = st.winner === 2 ? 'DRAW' : st.winner === me ? 'VICTORY' : 'DEFEAT';
      this.hud.showBanner(title, `Blue ${Math.floor(st.score[0])} · Crimson ${Math.floor(st.score[1])}`, 5);
      if (st.winner === me) this.audio.victory();
      else this.audio.stinger('defeat');
      if (st.winner === me) this.gainXp(400);
      window.setTimeout(() => {
        if (this.state !== 'playing') return;
        this.state = 'ended';
        this.input.enabled = false;
        this.input.exitPointerLock();
        this.menu.inGame = true;
        this.menu.showEnd(title, [`Blue ${Math.floor(st.score[0])} · ${Math.floor(st.score[1])} Crimson`, `You banished ${this.player.kills} Yakshas this match.`], null);
      }, 4500);
    }
  }

  // --- Wanted: hide-and-hunt (README §14.9b) ------------------------------------------------
  /** A townsperson's clothes for an archer (the same on every client). */
  private huntLook(id: string): PlayerLook {
    const style = this.world.city?.def.style ?? 'english';
    const { look } = civilianLook(style, disguiseSeed(id));
    // Never a child: archers keep an adult silhouette (and hit box).
    return { ...look, height: Math.max(0.97, look.height), build: Math.max(0.95, look.build) };
  }

  /** Create or drop the Wanted controller to match the mode, dressing everyone for the crowd. */
  private syncWanted(): void {
    if (this.siege.mode !== 'wanted') {
      if (!this.wanted) return;
      this.wanted = null;
      if (!this.war && !this.duel) Arrows.pvp = null;
      this.hud.setHunt(null);
      this.civilians.raidsOff = false;
      this.civilians.setDoubles([], 0);
      this.huntDoublesKey = '';
      for (const r of this.remotes.values()) r.disguise(null);
      this.player.model.applyLook(this.settings.look);
      this.player.model.rig.socketL.visible = true;
      return;
    }
    if (this.wanted) return;
    this.wanted = new Wanted();
    this.huntEnded = false;
    this.civilians.raidsOff = true;
    Arrows.pvp = (a, p0, p1) => this.pvpTest(a, p0, p1);
    Arrows.onPvp = (hit) => this.onPvpHit(hit);
    this.player.model.applyLook(this.huntLook(this.localId));
    this.huntSpawn();
  }

  /** Respawn somewhere in the city streets, as far as possible from whoever hunts you. */
  private huntSpawn(): void {
    const nodes = this.world.city?.nodes;
    if (!nodes?.length) return;
    const hunter = this.wanted?.hunterOf(this.localId);
    const hp = hunter ? this.remotes.get(hunter)?.pos : undefined;
    let best = nodes[Math.floor(Math.random() * nodes.length)];
    if (hp) {
      let bd = -1;
      for (let i = 0; i < 6; i++) {
        const n = nodes[Math.floor(Math.random() * nodes.length)];
        const d = Math.hypot(n[0] - hp.x, n[1] - hp.z);
        if (d > bd) { bd = d; best = n; }
      }
    }
    this.player.spawn(best[0], best[1], Math.random() * Math.PI * 2);
    this.cam.snapTo(this.player.pivot(new THREE.Vector3()));
  }

  /** Per-frame hunt upkeep: host clock and ring, disguises, compass, and the result. */
  private updateWanted(dt: number, playing: boolean): void {
    this.syncWanted();
    const w = this.wanted;
    if (!w) return;
    if (this.authority && playing) w.update(dt, this.huntIds());
    // Everyone (and their lookalikes in the crowd) wears a townsperson's clothes.
    const ids = this.huntIds();
    for (const r of this.remotes.values()) if (r.plate === 'name') r.disguise(this.huntLook(r.id));
    const key = ids.slice().sort().join('|');
    if (key !== this.huntDoublesKey || (this.civilians.doubles === 0 && ids.length)) {
      this.huntDoublesKey = key;
      this.civilians.setDoubles(ids.map((id) => this.huntLook(id)), DOUBLES);
    }
    // Your contract: a proximity compass, and a mark once they are close and in sight.
    const me = this.localId;
    const fresh = w.newContract(me);
    const targetId = w.targetOf(me);
    const target = targetId ? this.remotes.get(targetId) : undefined;
    if (fresh && target && !w.over) {
      this.hud.toast(`New contract: ${target.name}`);
      this.audio.uiConfirm();
    }
    const p = this.player.pos;
    let bandName = 'far', bearing: number | null = null;
    for (const r of this.remotes.values()) {
      if (r.id !== targetId) {
        if (r.plate === 'target') r.plate = 'hidden';
        continue;
      }
      const d = Math.hypot(r.pos.x - p.x, r.pos.z - p.z);
      bandName = huntBand(d);
      const fwd = new THREE.Vector3();
      this.cam.camera.getWorldDirection(fwd);
      if (bandName !== 'far') {
        // Screen-relative: 0° straight ahead, positive to the right.
        const f = fwd.clone().setY(0).normalize(), right = new THREE.Vector3(-f.z, 0, f.x);
        const to = r.pos.clone().sub(p).setY(0).normalize();
        bearing = THREE.MathUtils.radToDeg(Math.atan2(to.dot(right), to.dot(f)));
      }
      const inView = fwd.dot(r.pos.clone().sub(this.cam.camera.position).normalize()) > 0.5;
      r.plate = d < REVEAL_DISTANCE && inView && !w.over ? 'target' : 'hidden';
    }
    const hunterId = w.hunterOf(me);
    const hunter = hunterId ? this.remotes.get(hunterId) : undefined;
    const hunted = hunter ? huntBand(Math.hypot(hunter.pos.x - p.x, hunter.pos.z - p.z)) : 'far';
    const ranked = w.ranking();
    const place = ranked.findIndex(([id]) => id === me);
    this.hud.setHunt(this.state === 'playing' ? {
      target: target?.name ?? null, band: bandName, bearing, hunted: hunted === 'here' || hunted === 'close' ? hunted : 'far',
      score: w.state.scores[me] ?? 0, rank: place >= 0 ? `#${place + 1}/${ranked.length}` : '', time: w.state.time,
    } : null);
    // The result.
    if (w.over && !this.huntEnded && this.state === 'playing') {
      this.huntEnded = true;
      const win = w.state.winner === me;
      const title = w.state.winner === '-' ? 'DRAW' : win ? 'VICTORY' : 'DEFEAT';
      const name = (id: string): string => (id === me ? this.player.name : this.remotes.get(id)?.name ?? 'Someone');
      const lines = ranked.map(([id, sc], i) => `${i + 1}. ${name(id)} · ${sc}`);
      this.hud.showBanner(title, lines[0] ?? '', 5);
      if (win) {
        this.audio.victory();
        this.gainXp(400);
      } else this.audio.stinger('defeat');
      window.setTimeout(() => {
        if (this.state !== 'playing') return;
        this.state = 'ended';
        this.input.enabled = false;
        this.input.exitPointerLock();
        this.menu.inGame = true;
        this.menu.showEnd(title, lines, null);
      }, 4500);
    }
  }

  /**
   * Militia (G8): raise a banner at a corrupted site in a land that counts
   * you a Friend and its townsfolk come from the nearest town to hold it with
   * you; they cheer and go home when the site is won.
   */
  private updateMilitia(dt: number): void {
    const phase = this.siege.phase;
    const ok = this.state === 'playing' && this.siege.mode === 'campaign' && !this.net && !this.customMap && this.settings.allies && !this.tutorial.active;
    if (this.militia.orders) {
      // A siege you lead (X10): it ends when the fort falls, or if you walk away from it.
      const fort = this.forts.position;
      const away = !fort || Math.hypot(fort.x - this.player.pos.x, fort.z - this.player.pos.z) > COMMAND.leave;
      // In a field battle (W5) the army answers to the battle, not the fort.
      if (!this.battle.active && (this.forts.taken || away || !ok)) {
        this.militia.standDown(this.forts.taken);
        this.hud.toast(t('The militia goes home'));
      }
      this.militiaPhase = phase;
      this.militia.update(dt, this.cam.camera.position);
      return;
    }
    if (phase === 'siege' && this.militiaPhase !== 'siege' && ok) {
      const site = this.siege.activeSite();
      const n = militiaCount(this.reputation.of(this.zone.id));
      if (site && n > 0) {
        // From whichever town is nearest the site.
        const towns = [new THREE.Vector3(this.world.city.def.x, 0, this.world.city.def.z), ...this.world.villages.map((v) => new THREE.Vector3(v.def.x, 0, v.def.z))];
        const town = towns.reduce((a, b) => (a.distanceTo(site.pos) < b.distanceTo(site.pos) ? a : b));
        // Start them within sight of the site rather than across the map.
        const from = site.pos.clone().add(town.clone().sub(site.pos).setY(0).normalize().multiplyScalar(Math.min(45, town.distanceTo(site.pos))));
        this.militia.muster(site.pos, from, n);
        this.hud.toast(`🛡️ ${n} townsfolk come to hold the banner with you`);
      }
    } else if (phase !== 'siege' && this.militiaPhase === 'siege') this.militia.standDown(true);
    else if (!ok && this.militia.active) this.militia.standDown(false);
    this.militiaPhase = phase;
    this.militia.update(dt, this.cam.camera.position);
  }

  /**
   * Crowd sound (G7): the murmur follows how many people are near, a
   * cheering bed swells when they cheer, and now and then a stall keeper
   * calls, children laugh at play, or a temple gong carries across the land.
   */
  private updateCrowdSound(dt: number): void {
    const p = this.player.pos;
    this.crowdSoundT -= dt;
    if (this.crowdSoundT <= 0) {
      this.crowdSoundT = 0.25;
      const r = CROWD_AUDIO.hear;
      const sp = this.spectators.near(p.x, p.z, CROWD_AUDIO.cheerHear), fc = this.festivalCrowd.near(p.x, p.z, CROWD_AUDIO.cheerHear);
      const people = this.crowd.near(p.x, p.z, r) + this.civilians.crowdNear(p.x, p.z, r) + this.traffic.near(p.x, p.z, r) + this.villageLife.near(p.x, p.z, r) + sp.n * 0.6 + fc.n * 0.6;
      const cheering = sp.cheering + fc.cheering + this.crowd.cheeringNear(p.x, p.z, CROWD_AUDIO.cheerHear);
      this.audio.setCrowdSound(this.state === 'playing' ? murmurLevel(people) : 0, this.state === 'playing' ? cheerLevel(cheering) : 0);
    }
    if (this.state !== 'playing') return;
    // A stall keeper calls out on market day.
    if ((this.callT -= dt) <= 0) {
      this.callT = nextIn(CROWD_AUDIO.callEvery, Math.random());
      let best = Infinity;
      for (const st of this.crowd.busyStalls()) best = Math.min(best, Math.hypot(st.x - p.x, st.z - p.z));
      if (best < CROWD_AUDIO.callRange) this.audio.marketCall(falloff(best, CROWD_AUDIO.callRange), Math.random());
    }
    // Children laughing at their game.
    if ((this.kidT -= dt) <= 0) {
      this.kidT = nextIn(CROWD_AUDIO.kidEvery, Math.random());
      const d = this.villageLife.nearestKid(p.x, p.z);
      if (d < CROWD_AUDIO.kidRange) this.audio.childLaugh(falloff(d, CROWD_AUDIO.kidRange));
    }
    // Temple gongs over the Buddhist lands, near a town or village.
    if ((this.gongT -= dt) <= 0) {
      this.gongT = nextIn(CROWD_AUDIO.gongEvery, Math.random());
      const city = this.world.city.def;
      if (MONK_ROBES[city.style]) {
        let d = Math.hypot(city.x - p.x, city.z - p.z);
        for (const v of this.world.villages) d = Math.min(d, Math.hypot(v.def.x - p.x, v.def.z - p.z));
        if (d < CROWD_AUDIO.gongRange) this.audio.gong(0.25 + 0.75 * falloff(d, CROWD_AUDIO.gongRange));
      }
    }
  }

  /** Onlookers line up behind the shooting line (or behind the yabusame boards) as an archery round starts (G5). */
  private gatherArchery(range: { kind: string; targets: { x: number; z: number; yaw: number }[]; line?: [number, number] }): void {
    const n = Math.round(SPECTATE.archery * Math.min(1.5, this.settings.crowdDensity));
    if (n <= 0 || !range.targets.length) return;
    const p = this.player.pos;
    let spots: { x: number; z: number; yaw: number }[];
    if (range.kind === 'yabusame') {
      // Behind each board, looking back at the track.
      spots = [];
      range.targets.forEach((t, k) => {
        const bx = -Math.sin(t.yaw), bz = -Math.cos(t.yaw), lx = Math.cos(t.yaw), lz = -Math.sin(t.yaw);
        const per = Math.ceil(n / range.targets.length);
        for (let i = 0; i < per; i++) {
          const along = (i - (per - 1) / 2) * 1.3, back = 5 + (i % 2) * 1.2 + k * 0;
          spots.push({ x: t.x + bx * back + lx * along, z: t.z + bz * back + lz * along, yaw: t.yaw });
        }
      });
    } else {
      const from = range.line ?? [p.x, p.z];
      const cx = range.targets.reduce((a, t) => a + t.x, 0) / range.targets.length, cz = range.targets.reduce((a, t) => a + t.z, 0) / range.targets.length;
      spots = arcSpots(from[0], from[1], Math.atan2(cx - from[0], cz - from[1]), n, SPECTATE.arc[0], SPECTATE.arc[1], this.zone.id);
    }
    this.archeryEndT = 0;
    this.spectators.gather('archery', p, spots.filter((s) => this.world.waterAt(s.x, s.z) === null), false);
  }

  /** A fight near a town draws a ring of onlookers that follows it, cheers kills and gasps at your wounds (G5). */
  private updateOnlookers(dt: number): void {
    if (this.archeryEndT > 0 && (this.archeryEndT -= dt) <= 0) this.spectators.disperse('archery');
    const p = this.player.pos;
    const sp = this.spectators;
    const ok = this.state === 'playing' && this.siege.mode === 'campaign' && !this.customMap && !this.cutscene.active && this.siege.phase !== 'siege' && !this.player.downed;
    const city = this.world.city.def;
    const nearTown = Math.hypot(p.x - city.x, p.z - city.z) < city.r + SPECTATE.town || this.world.villages.some((v) => Math.hypot(p.x - v.def.x, p.z - v.def.z) < v.def.r + SPECTATE.town);
    let foe = false;
    if (ok && nearTown) for (const e of this.enemies.enemies.values()) if (e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < SPECTATE.fightRange) { foe = true; break; }
    if (foe) {
      this.fightCalm = 0;
      if (!sp.has('fight')) {
        const n = Math.round(SPECTATE.fight * Math.min(1.5, this.settings.crowdDensity));
        if (n > 0) sp.gather('fight', p, ringSpots(p.x, p.z, n, SPECTATE.ring[0], SPECTATE.ring[1], Math.floor(this.time)).filter((s) => this.world.waterAt(s.x, s.z) === null), true);
        this.lastHealth = this.player.health;
      } else sp.follow('fight', p);
      // A heavy blow draws a gasp from the crowd.
      if (this.lastHealth - this.player.health > 12) sp.react('gasp', 'fight', 0.8);
      this.lastHealth = this.player.health;
    } else if (sp.has('fight')) {
      this.fightCalm += dt;
      // The last Yaksha falls: one big cheer, then everyone goes back to their day.
      if (this.fightCalm > SPECTATE.calm && this.fightCalm - dt <= SPECTATE.calm) sp.react('cheer', 'fight', 1);
      if (this.fightCalm > SPECTATE.calm + SPECTATE.cheer + 0.5 || !ok) sp.disperse('fight');
    }
  }

  /** Fill the zone's secret city with its background crowd (G1), sized by the density setting and quality. */
  private loadCrowd(): void {
    // A city your choices helped is busier; one they left behind is half empty (D4).
    const fate = this.cityFate();
    const n = Math.round(crowdSize(this.settings.crowdDensity, this.settings.quality, CITIES[this.zone.id].r) * fortune(fate?.prosper ?? 0).crowd);
    this.crowd.load(this.world.city, this.zone.id * 211 + 5, n);
    const t = trafficCount(ROADS[this.zone.id], this.settings.crowdDensity, this.settings.quality);
    this.traffic.load(ROADS[this.zone.id], this.world.city.def.style, this.zone.id * 59 + 3, t);
    this.villageLife.load(this.world.villages, this.settings.crowdDensity, this.settings.quality, this.zone.id * 71 + 9);
    this.townLife.load(this.world.city, this.world.villages, this.world.countryside?.smokes ?? [], this.settings.quality, this.zone.id * 43 + 7);
    this.trades.load(this.zone.id);
    this.spectators.setStyle(this.world.city.def.style);
    this.festivalCrowd.clear();
    this.militia.setStyle(this.world.city.def.style);
    this.regulars.load(this.world.city, this.zone.id * 131 + 17, this.storyOn ? fate?.lost ?? [] : []);
    // (Called once before the tales exist, while the game is being built.)
    this.tales?.load(this.zone.id);
    this.militiaPhase = 'explore';
    this.festivalCrowd.setStyle(this.world.city.def.style);
    this.crowdKey = `${this.zone.id}|${n}|${t}`;
  }

  private crowdKey = '';

  /** What the story's choices did to this zone's secret city (D4), or null. */
  private cityFate(): CityFate | null {
    if (!this.storyOn || !this.story) return null;
    return worldState(this.story.progress.choices ?? {}).cities[CITIES[this.zone.id].key] ?? null;
  }

  // --- The Steam demo (F50) --------------------------------------------------------------------
  /** A land outside the demo. */
  private demoLocked(): void {
    this.hud.toast(t('That land is in the full game, the demo covers Bone Meadows and the Lanka Highlands'));
  }

  /** The demo's story is over: thank the player and point at the full game. */
  private demoEnd(): void {
    if (this.state !== 'playing') return;
    this.state = 'ended';
    this.input.enabled = false;
    this.input.exitPointerLock();
    this.menu.inGame = true;
    this.menu.showEnd('END OF THE DEMO', [
      'Thank you for playing the first two acts of Helarrow.',
      'The full game goes on across nine more lands, the Silent Wonders, the Northern Highlands, Yamato, Joseon, Anuradhapura, the Silk Road, Angkor, the Himalaya and the Margin, through eight acts.',
      'Wishlist Helarrow on Steam to follow the Scribe to the edge of the page. Your demo save carries over.',
    ], 'Keep exploring', () => {
      this.state = 'playing';
      this.menu.show('none');
      this.input.enabled = true;
      this.input.requestPointerLock();
    });
  }

  // --- Archery duels and yabusame races (F44) -----------------------------------------------
  /** Create or drop the duel controller to match the mode, and wire the arrow hooks. */
  private syncDuel(): void {
    const kind = this.siege.mode === 'duel' || this.siege.mode === 'race' ? this.siege.mode : null;
    if (!kind) {
      if (!this.duel) return;
      this.duel = null;
      if (!this.war && !this.wanted) Arrows.pvp = null;
      return;
    }
    if (this.duel?.kind === kind) return;
    this.duel = new Duel(kind);
    this.duelEnded = false;
    this.duelHelloT = 0;
    Arrows.pvp = (a, p0, p1) => this.pvpTest(a, p0, p1);
    Arrows.onPvp = (hit) => this.onPvpHit(hit);
  }

  private duelName(id: string): string {
    return id === this.localId ? this.player.name : this.remotes.get(id)?.name ?? 'Rival';
  }

  private duelScore(): string {
    const s = this.duel!.state;
    return `${this.duelName(s.a)} ${s.wins[s.a] ?? 0} – ${s.wins[s.b] ?? 0} ${this.duelName(s.b)}`;
  }

  /** The two horses of the yabusame start line, in rider order. */
  private raceHorses(): Vehicle[] {
    return this.vehicles.vehicles
      .filter((v) => v.spec.kind === 'horse' && Math.hypot(v.spawn.x - 52, v.spawn.z - 241) < 8)
      .sort((a, b) => a.spawn.z - b.spawn.z)
      .slice(0, 2);
  }

  /** A new round: duelists back on their marks (duel) or in the saddle behind the gate (race), healed. */
  private duelRound(round: number): void {
    const d = this.duel!;
    const s = d.state;
    const me = this.localId;
    const p = this.player;
    this.hud.showBanner(`${s.kind === 'race' ? 'HEAT' : 'ROUND'} ${round}`, this.duelScore(), 2.5);
    this.audio.ui();
    if (s.kind === 'race') {
      this.archery.stop();
      const horses = this.raceHorses();
      if (p.vehicle && horses.includes(p.vehicle)) p.exitVehicle();
      for (const h of horses) h.reset();
      if (!d.isDuelist(me)) return;
      const horse = horses[s.a === me ? 0 : 1];
      if (!horse) return;
      p.spawn(horse.pos.x - 1.5, horse.pos.z, horse.yaw);
      p.enterVehicle(horse);
      this.cam.yaw = horse.yaw;
      this.audio.animal('horse');
    } else {
      if (!d.isDuelist(me)) return;
      p.exitVehicle();
      const [sx, sz] = this.zone.spawn;
      const yaw = this.zone.spawnYaw;
      const marks = duelMarks(sx + Math.sin(yaw) * 20, sz + Math.cos(yaw) * 20, yaw);
      const [mx, mz, face] = marks[s.a === me ? 0 : 1];
      const [x, z] = this.rival.host.freeSpot(mx, mz);
      p.spawn(x, z, face);
      this.cam.yaw = face;
    }
    this.cam.snapTo(p.pivot(new THREE.Vector3()));
  }

  /** Per-frame duel upkeep: host rules, ratings, rounds, banners and the result. */
  private updateDuel(dt: number, playing: boolean): void {
    this.syncDuel();
    const d = this.duel;
    if (!d) return;
    const me = this.localId;
    const s = d.state;
    if (this.authority && playing) {
      d.update(dt, this.huntIds());
      if (d.isDuelist(me)) d.rating(me, d.record.rating);
    } else if (d.isDuelist(me) && !(me in s.ratings)) {
      this.duelHelloT -= dt;
      if (this.duelHelloT <= 0) {
        this.duelHelloT = 2;
        this.send({ k: 'duel', s: 'hi', r: d.record.rating });
      }
    }
    const round = d.newRound();
    if (round !== null) this.duelRound(round);
    const ph = d.phaseChange();
    if (ph === 'fight') {
      this.hud.showBanner(s.kind === 'race' ? 'RIDE!' : 'LOOSE!', s.kind === 'race' ? 'The gate is open, three boards, then the finish' : 'Down your rival before the clock runs out', 1.6);
      this.audio.horn();
    } else if (ph === 'between') {
      const mine = d.isDuelist(me);
      const scores = s.kind === 'race' ? ` · ${Math.max(0, s.dmg[s.a] ?? 0)} to ${Math.max(0, s.dmg[s.b] ?? 0)}` : '';
      const title = s.last === '-' ? (s.kind === 'race' ? 'HEAT DRAWN' : 'ROUND DRAWN')
        : !mine ? `${this.duelName(s.last).toUpperCase()} TAKES IT`
        : s.last === me ? (s.kind === 'race' ? 'HEAT WON' : 'ROUND WON') : s.kind === 'race' ? 'HEAT LOST' : 'ROUND LOST';
      this.hud.showBanner(title, `${this.duelScore()}${scores}`, 2.8);
      if (mine && s.last === me) this.audio.victory('achievement');
    }
    if (!d.over || this.duelEnded || this.state !== 'playing') return;
    this.duelEnded = true;
    const ch = d.settle(me);
    const what = s.kind === 'race' ? 'race' : 'duel';
    const title = s.winner === '-' ? 'DRAW' : s.winner === me ? 'VICTORY' : ch ? 'DEFEAT' : `${this.duelName(s.winner).toUpperCase()} WINS`;
    const r = d.record;
    const lines = [this.duelScore()];
    if (ch) {
      const delta = ch.after - ch.before;
      const rank = rankFor(ch.after).name;
      lines.push(`Rating ${ch.before} → ${ch.after} (${delta >= 0 ? '+' : ''}${delta}) · ${rank}`);
      lines.push(`Your record: ${r.wins} won · ${r.losses} lost · ${r.draws} drawn${r.races ? ` · ${r.races} race${r.races === 1 ? '' : 's'} won` : ''}`);
      if (rank !== rankFor(ch.before).name) lines.push(ch.after > ch.before ? `Promoted to ${rank}!` : `Down to ${rank}`);
      this.postScore('duel-rating', ch.after);
      if (ch.result === 'win') {
        this.audio.victory();
        this.gainXp(s.kind === 'race' ? 300 : 400);
      } else if (ch.result === 'loss') this.audio.stinger('defeat');
    } else lines.push(`You watched this ${what}`);
    this.hud.showBanner(title, lines[1] ?? lines[0], 5);
    window.setTimeout(() => {
      if (this.state !== 'playing') return;
      this.state = 'ended';
      this.input.enabled = false;
      this.input.exitPointerLock();
      this.menu.inGame = true;
      this.menu.showEnd(title, lines, null);
    }, 4500);
  }

  private duelObjective(): string {
    const d = this.duel!;
    const s = d.state;
    if (s.phase === 'wait') return `${MODE_NAMES[s.kind]}, waiting for a rival archer to join · ${d.rankName()} ${d.record.rating}`;
    const watch = d.isDuelist(this.localId) ? '' : ' · watching';
    const t = Math.ceil(s.t);
    if (s.phase === 'over') return `The ${s.kind === 'race' ? 'race' : 'duel'} is over · ${this.duelScore()}`;
    if (s.kind === 'race') {
      if (s.phase === 'ready') return `Heat ${s.round} · on the start line, the gate opens in ${t}s · ${this.duelScore()}${watch}`;
      if (s.phase === 'fight') return `${this.archery.objective() ?? `Heat ${s.round} · ride through the red gate!`} · ${t}s left · ${this.duelScore()}${watch}`;
      return `Heat ${s.round} done · ${this.duelScore()}`;
    }
    if (s.phase === 'ready') return `Round ${s.round} · on your mark… ${t} · ${this.duelScore()}${watch}`;
    if (s.phase === 'fight') return `Round ${s.round} · ${this.duelScore()} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}${watch}`;
    return `Round ${s.round} done · ${this.duelScore()}`;
  }

  /** Race: a heat run finished (or failed) on the local rider. */
  private raceFinished(score: number): void {
    const d = this.duel;
    if (!d || d.kind !== 'race' || !d.isDuelist(this.localId)) return;
    if (this.authority) d.race(this.localId, score);
    else this.send({ k: 'duel', s: 'race', r: Math.max(0, Math.round(score)) });
  }

  // --- Kill-cam & spectating (README §16.4) ------------------------------------------------
  /** The ally the camera follows: while down in co-op, or always as a spectator. */
  private watchTarget(): RemotePlayer | null {
    if (!this.net || this.state !== 'playing') return null;
    if (!this.spectating && !this.player.downed) return null;
    const allies = [...this.remotes.values()].filter((r) => !r.downed && !r.spectator);
    if (!allies.length) return null;
    if (this.input.pressed('inkNext') || this.input.pressed('interact')) this.watchIndex++;
    if (this.input.pressed('inkPrev')) this.watchIndex--;
    const r = allies[((this.watchIndex % allies.length) + allies.length) % allies.length];
    this.hud.setDowned(`${this.spectating ? 'SPECTATING' : 'DOWN, watching'} ${r.name} · [${this.keyFor('interact')}] next`);
    return r;
  }

  /** Solo death: replay the last seconds from behind whoever banished you. */
  private maybeKillCam(): void {
    const downed = this.player.downed;
    const fresh = downed && !this.wasDowned;
    this.wasDowned = downed;
    if (!fresh || this.net || !this.settings.killCam || this.tutorial.active || this.state !== 'playing') return;
    const ok = this.replay.start(this.player, this.enemies.enemies, this.player.lastHitFrom, () => {
      this.overlay.show(false);
      this.hud.cinematic(false);
    });
    if (!ok) return;
    const killer = this.replay.killerId !== null ? this.enemies.enemies.get(this.replay.killerId) : undefined;
    this.overlay.show(true);
    this.overlay.setCaption(`KILL CAM, banished by ${killer ? ENEMIES[killer.kind].name : 'the Yakshas'}`);
    this.hud.cinematic(true);
    const skip = (): void => {
      window.removeEventListener('keydown', skip);
      this.replay.stop(this.player, this.enemies.enemies, this.cam.camera);
    };
    window.setTimeout(() => window.addEventListener('keydown', skip), 600);
  }

  private updateKillCam(realDt: number): void {
    const alive = this.replay.update(realDt * 0.75, this.player, this.enemies.enemies, this.cam.camera);
    if (!alive) return;
    const cam = this.cam.camera;
    const f = this.replay.focus;
    if (this.replay.killerId !== null) {
      // Over the killer's shoulder, looking at you.
      const k = this.replay.killerPos, fw = this.replay.killerFwd;
      cam.position.set(k.x - fw.x * 4 + fw.z * 1.4, k.y + 2.6, k.z - fw.z * 4 - fw.x * 1.4);
    } else {
      const a = performance.now() * 0.0004;
      cam.position.set(f.x + Math.sin(a) * 6, f.y + 2.5, f.z + Math.cos(a) * 6);
    }
    cam.position.y = Math.max(cam.position.y, this.world.heightAt(cam.position.x, cam.position.z) + 0.6);
    cam.lookAt(f);
  }

  /** Sleep in your own bed (F36): wake at dawn, healed, rested for a while. */
  private sleepAtHome(): void {
    const period = 300;
    this.time = Math.ceil((this.time + 1) / period) * period + 8;
    this.player.heal(this.player.maxHealth);
    this.restedT = HOME.restedFor;
    this.flash = Math.max(this.flash, 0.6);
    this.hud.showBanner('A NIGHT AT HOME', `You wake at dawn, rested · +${Math.round((HOME.restedXp - 1) * 100)}% XP for ${HOME.restedFor / 60} minutes`, 4);
    this.saveNow(true);
  }

  /** A story choice (F34): ask it once per save, then carry out what was chosen. */
  private askChoice(chapter: string): void {
    const c = choiceFor(chapter);
    if (!c || this.story.progress.choices?.[chapter] || this.net) return;
    this.input.exitPointerLock();
    this.choicePanel.show(c, (o) => {
      this.story.progress.choices = { ...this.story.progress.choices, [chapter]: o.key };
      this.applyChoice(chapter, o.key);
      this.hud.showBanner(o.label.toUpperCase(), o.line, 5);
      this.audio.perfectWindow();
      this.saveNow(true);
      if (this.state === 'playing') this.input.requestPointerLock();
      // The brush decides it: the Scribe tells the ending your choices earned (D4).
      if (chapter === 'first-page') window.setTimeout(() => this.playEnding(), 5600);
    });
  }

  /** The rules being played (R4): Story, Classic or Immersive. */
  private get rules(): Rules {
    return RULES[this.settings.rules];
  }

  /** Damage the player takes, as a multiple: the Damage taken assist, then the rules (R4). */
  private damageTaken(): number {
    // Barding on your own mount (X10) turns some of the harm aside.
    const m = this.taming?.riding(this.player.vehicle);
    return this.settings.damageScale * this.rules.damageTaken * (m ? mountArmour(isGearId(m.gear) ? m.gear : null) : 1);
  }

  /** Mark a moment on Steam's game recording timeline (W6). */
  private markTimeline(m: TimelineMoment): void {
    if (this.tutorial.active) return;
    this.timeline?.moment(m, performance.now() / 1000);
  }

  /** Keep Steam's timeline told what the game is doing: playing, a cutscene, menus or loading, and where (W6). */
  private updateTimeline(nb: ReturnType<typeof native>): void {
    if (!nb?.timeline) return;
    if (!this.timeline) {
      const send = nb.timeline.bind(nb);
      this.timeline = new TimelineFeed((r) => send(r));
    }
    const tl = this.timeline;
    tl.setMode(timelineMode({ state: this.state, loading: this.loading, cutscene: this.cutscene.active }));
    tl.setState(this.state === 'title' ? '' : this.customMap ? this.customMap.name : `${MODE_NAMES[this.siege.mode]} · ${this.zone.name}`);
    const downed = this.state === 'playing' && this.player.downed;
    if (downed && !this.timelineDowned) this.markTimeline({ kind: 'downed', where: this.zone.name });
    this.timelineDowned = downed;
  }

  /** The ending the save's choices earned, told by the Scribe (D4). */
  private playEnding(): void {
    const choices = this.story.progress.choices ?? {};
    const e = endingFor(choices);
    this.story.progress.ending = e.id;
    this.saveNow(true);
    this.telemetry.track('ending', { ending: e.id });
    this.markTimeline({ kind: 'ending', name: e.title });
    this.playScene(endingScene(choices, this.zone.id, [this.player.pos.x, this.player.pos.z], this.player.yaw));
  }

  private applyChoice(chapter: string, key: string): void {
    // Choices that change a city show at once if you are in it (D4).
    if (chapter === 'galle-lanterns' || chapter === 'magistrate') this.loadCrowd();
    if (chapter === 'heron') {
      if (key === 'blade') this.grantWeapon('katana');
      else {
        this.allies.addBondXp('tomoe', 40);
        this.inventory.add('charm-kyo', 1);
      }
    } else if (chapter === 'margin-act') {
      if (key === 'peace') {
        this.rival.makePeace();
        this.inventory.add('mat-ember', 1);
        this.inventory.addShards(500);
      } else this.rival.callDuel();
    }
    this.refreshStats();
  }

  /** Mounted combat (F27): arrows loosed from a galloping mount hit harder. */
  private momentum(): number {
    const v = this.player.vehicle;
    return (v && canFightFrom(v.spec.kind) && v.speed > MOUNTED.gallop ? MOUNTED.arrowMomentum : 1) * this.nerve();
  }

  /** Your own bred and trained mount's nerve (X10): arrows and strikes from its saddle hit harder. */
  private nerve(): number {
    const m = this.taming?.riding(this.player.vehicle);
    return m ? mountNerve(mountStats(m), isGearId(m.gear) ? m.gear : null) : 1;
  }

  /** A banish counts toward the weapon and ink that landed it (F25). */
  private creditMastery(ids: MasteryId[]): void {
    for (const id of ids) {
      const rank = this.profile.addMastery(id);
      if (!rank) continue;
      const t = MASTERY_TRACKS.find((x) => x.id === id)!;
      this.mastery = masteryEffects(this.profile.mastery);
      this.player.inkCostMul = this.mastery.inkCost;
      this.hud.showBanner(`${t.icon} ${t.name.toUpperCase()} MASTERY ${rank}`, rank >= MASTERY_MAX ? `Title earned: ${t.title}` : t.perRank, 3);
      this.audio.perfectWindow();
      this.inventory.addShards(25 * rank);
    }
  }

  /** Curses in play: the Endless Siege's Omens, or the Ink Tower's floors (F24). */
  private activeCurses(): readonly string[] {
    return this.siege.mode === 'endless' ? this.siege.curses : this.tower?.active ? this.tower.curses : this.vault?.active ? this.vault.curses : [];
  }

  /** An Omen fell (README §6.4): announce the curse, then offer three boons. */
  private onOmen(c: CurseDef): void {
    const curses = this.siege.curses;
    this.hud.showBanner(`OMEN · ${c.name.toUpperCase()}`, c.text, 3);
    this.audio.horn();
    this.flash = Math.max(this.flash, 0.3);
    this.refreshStats();
    if (this.tutorial.active || this.state === 'title') return;
    const choices = rollBoons(this.runBoons, Math.floor(Math.random() * 1e9));
    this.input.exitPointerLock();
    this.boons.show(c, choices, scoreMultiplier(curses), (b) => {
      this.runBoons.push(b.id);
      this.refreshStats();
      if (b.id === 'vigor') this.player.heal(PLAYER_MAX_HEALTH);
      this.hud.toast(`${b.icon} ${b.name}: ${b.text}`);
      this.audio.perfectWindow();
      if (this.state === 'playing') this.input.requestPointerLock();
    });
  }

  // --- Stream mode (README §18) ---------------------------------------------------------------
  /** Land a poll's winning effect. Chat-spawned Yakshas wear their voters' names. */
  applyStreamEffect(fx: StreamEffect, voters: string[]): void {
    const p = this.player;
    const near = (d: number): [number, number] => {
      const a = Math.random() * Math.PI * 2;
      return [p.pos.x + Math.cos(a) * d, p.pos.z + Math.sin(a) * d];
    };
    const spawn = (kind: EnemyKind, name: string | undefined): void => {
      const [x, z] = near(18 + Math.random() * 6);
      if (this.authority) {
        const e = this.enemies.spawn(kind, x, z, -1);
        this.effects.spawnBeam(e.pos, 40, 1.4, 0x8f6bff);
        if (name) this.stream.name(e.id, name);
      } else this.requestSpawn(kind, x, z);
    };
    switch (fx.id) {
      case 'pack':
        for (let i = 0; i < 4; i++) spawn(i === 3 ? EnemyKind.Thrower : EnemyKind.Grunt, voters[i]);
        break;
      case 'brute':
        spawn(EnemyKind.Brute, voters[0]);
        break;
      case 'storm':
      case 'mist':
        this.streamWeather = { kind: fx.id === 'storm' ? 'storm' : 'mist', until: this.time + 60 };
        break;
      case 'heal':
        p.heal(PLAYER_MAX_HEALTH);
        this.effects.ring(p.pos, 3, 0x2f7a3a, 0.6);
        break;
      case 'ink':
        p.addInk(100);
        this.ultCharge = Math.min(ULT_KILLS, this.ultCharge + 2);
        break;
      case 'treasure':
        this.inventory.addShards(60);
        this.inventory.add('mat-resin', 3);
        this.inventory.add('mat-petal', 2);
        this.effects.confettiBurst(p.pos.clone().setY(p.pos.y + 3), 80, [0xf2c22e, 0x8f6bff, 0xe0102f], 10);
        break;
      case 'freeze':
        if (this.authority) for (const e of this.enemies.enemies.values()) if (e.alive) this.enemies.stun(e.id, 4);
        break;
    }
    this.hud.showBanner('CHAT CHOSE', `${fx.icon} ${fx.name} · ${voters.length} vote${voters.length === 1 ? '' : 's'}`, 3);
    this.audio.horn();
  }

  // --- Map editor & custom maps (README §17) ------------------------------------------------
  private openEditor(): void {
    if (this.state !== 'title') return;
    this.intro?.abort();
    this.intro = null;
    this.overlay.show(false);
    this.attract.stop();
    this.enemies.clear();
    this.menu.show('none');
    this.hud.show(false);
    this.player.model.setVisible(false);
    this.overlay.fade(0);
    void this.editor.open();
  }

  private closeEditor(): void {
    this.editor.close();
    this.player.model.setVisible(true);
    this.menu.show('title');
    this.attract.start();
  }

  /** Play a custom map: its zone, props, banner sites, spawn and Warden ring. */
  playCustomMap(map: MapDef): void {
    this.player.model.setVisible(true);
    this.customMap = map;
    this.startGame('campaign', map.zone as ZoneId, false, null, () => this.applyCustomMap(map));
  }

  private applyCustomMap(map: MapDef): void {
    const { group } = buildProps(map.props, this.zoneMats, this.world.colliders);
    this.world.group.add(group);
    if (map.sites.length) {
      const sites = map.sites.map(([x, z]) => [x, z] as [number, number]);
      this.zone = { ...this.zone, sites, siteNames: sites.map((_, i) => `Banner ${'ABC'[i]}`), boss: map.boss ?? this.zone.boss };
      this.siege = this.makeSiege('campaign');
      const banners = this.world.siteBanners;
      sites.forEach(([x, z], i) => banners[i]?.group.position.set(x, this.world.heightAt(x, z), z));
      const boss = banners[banners.length - 1];
      boss.group.position.set(this.zone.boss[0], this.world.heightAt(this.zone.boss[0], this.zone.boss[1]), this.zone.boss[1]);
      this.syncBanners();
    }
    if (map.spawn) {
      this.player.spawn(map.spawn[0], map.spawn[1], map.spawn[2]);
      this.cam.yaw = map.spawn[2];
      this.cam.snapTo(this.player.pivot(new THREE.Vector3()));
    }
    this.hud.showBanner(map.name.toUpperCase(), `A custom map${map.author ? ` by ${map.author}` : ''}`, 4);
  }

  /** Achievements & Lore Codex (README §16.3). */
  private openCodex(): void {
    const fromTitle = this.state === 'title';
    if (!fromTitle) this.pause();
    this.menu.showCustom('codex', buildCodexPanel(this.profile, {
      close: () => (fromTitle ? this.menu.show('title') : this.resume()),
      click: () => this.audio.ui(),
    }));
  }

  /** Codex discoveries that come from where you are: places, wildlife, weather (README §16.3). */
  private discoverAround(dt: number): void {
    this.discoverT -= dt;
    if (this.discoverT > 0) return;
    this.discoverT = 0.5;
    const p = this.player.pos;
    for (const [name, x, z] of this.zone.pois) if (Math.hypot(p.x - x, p.z - z) < 55) this.profile.discover(placeId(name));
    const sp = this.wildlife?.nearest(p, 25);
    if (sp) this.profile.discover(`animal-${sp}`);
    const w = this.weather.mix;
    const k = this.weather.kind;
    if (k === 'clear' ? w.rain + w.mist + w.dust < 0.1 : this.weather.state.blend > 0.9) this.profile.discover(`weather-${k}`);
    if (climateOf(this.zone.id) !== 'none') this.profile.discover(`season-${['spring', 'summer', 'autumn', 'winter'][this.season]}`);
    if (this.colossus.phase === 'felled' && !this.colossusCounted) {
      this.colossusCounted = true;
      this.profile.add('colossus');
    } else if (this.colossus.phase !== 'felled') this.colossusCounted = false;
    const v = this.player.vehicle;
    if (v?.spec.kind === 'balloon' || v?.spec.kind === 'monara') this.profile.add('altitude', Math.floor(v.pos.y - this.world.heightAt(v.pos.x, v.pos.z)));
  }

  /** Challenges & leaderboards (README §16.2). */
  /** Live events (L1): what is on, its challenges and community goal, what is coming. */
  private openEvents(): void {
    const fromTitle = this.state === 'title';
    if (!fromTitle) this.pause();
    const show = (): void => this.menu.showCustom('events', buildEventsPanel(this.liveEvents, { close: () => (fromTitle ? this.menu.show('title') : this.resume()), click: () => this.audio.ui() }));
    show();
    // Fetch the world's totals and redraw once they arrive.
    void this.liveEvents.sync().then(() => { if (this.menu.current === 'events') show(); });
  }

  private openChallenges(): void {
    const fromTitle = this.state === 'title';
    if (!fromTitle) this.pause();
    this.menu.showCustom('challenges', buildChallengesPanel(this.challenges, this.player.name, {
      close: () => (fromTitle ? this.menu.show('title') : this.resume()),
      click: () => this.audio.ui(),
    }, {
      bestFor: (board) => ARCHERY.find((r) => r.board === board) ? this.archery.bestFor(ARCHERY.find((r) => r.board === board)!.id) : null,
      scrolls: SCROLLS.map((s) => ({ name: s.name, zone: ZONES[s.zone].name, rule: RULE_TEXT[s.rule], stars: this.scrolls.stars(s.id) })),
      clans: this.clans,
      pass: {
        pass: this.seasonPass,
        wear: (c) => {
          if (c.kind === 'title') this.seasonPass.wearTitle(this.seasonPass.title === c.value ? null : c.value);
          else {
            this.settings.look = { ...this.settings.look, [c.kind === 'cape' ? 'cape' : 'bow']: c.value };
            this.applyLook(this.settings.look);
          }
        },
      },
    }));
  }

  /** Post a score to a leaderboard (quietly does nothing offline). */
  private postScore(board: BoardId, score: number): void {
    if (score <= 0 || this.tutorial.active) return;
    void submitScore(board, this.player.name || 'Archer', this.settings.hero, Math.floor(score)).then((r) => {
      if (r && r.rank > 0 && r.rank <= 10) this.hud.toast(`🏆 #${r.rank} on the leaderboard, ${r.best}`);
    });
  }

  /** Error notice + opt-in analytics hooks (README §22). */
  private setupTelemetry(): void {
    const t = this.telemetry;
    t.state = () => this.state;
    t.onError = () => {
      if (this.errorNoticed || this.state === 'title') return;
      this.errorNoticed = true;
      this.hud.toast(this.settings.shareErrors ? 'Something went wrong, a crash report was sent' : 'Something went wrong, Settings › Privacy › Copy error report');
    };
    const events: Partial<Record<LifeStat, Parameters<Telemetry['track']>[0]>> = {
      mission: 'mission_complete', chapter: 'chapter_complete', banner: 'banner_reclaimed', wave: 'wave_reached', warden: 'boss_defeated', level: 'level_up',
    };
    const prevStat = this.profile.onStat;
    this.profile.onStat = (stat, value) => {
      prevStat(stat, value);
      const name = events[stat];
      if (name) t.track(name, { value, zone: this.zone.key, mode: this.siege.mode });
      this.markTimeline({ kind: 'stat', stat, value, where: this.zone.name });
    };
    t.track('session_start', { quality: this.settings.quality, lang: language(), dpr: window.devicePixelRatio, touch: matchMedia('(pointer: coarse)').matches });
    const started = performance.now();
    window.addEventListener('pagehide', () => {
      t.track('session_end', { minutes: Math.round((performance.now() - started) / 6000) / 10 });
      t.flush(true);
    });
  }

  private setupChallenges(): void {
    // Desktop: achievements earned before Steam was linked (or offline) catch up on boot.
    const nb = native();
    if (nb) for (const id of this.profile.unlocked) void nb.unlockAchievement(steamApiName(id));
    this.profile.onAchievement = (a) => {
      this.hud.achievement(a.icon, a.name, a.text);
      void native()?.unlockAchievement(steamApiName(a.id));
      this.markTimeline({ kind: 'achievement', name: a.name });
      this.steamStatsT = 0;
      this.telemetry.track('achievement', { id: a.id });
      this.audio.victory('achievement');
    };
    this.profile.onDiscover = (e) => {
      if (this.state !== 'title') {
        this.hud.toast(`📖 Codex: ${e.title}`);
        this.audio.stinger('discovery');
      }
    };
    // Live events (L1): the same counters feed the event challenges and community goals, by land.
    this.challenges.onBump = (stat, n) => this.liveEvents.bump(stat, n, this.zone.id);
    this.challenges.onComplete = (c, weekly) => {
      this.profile.add('challenge');
      this.seasonPass.challenge(weekly);
      this.inventory.addShards(c.reward.shards);
      if (c.reward.mat) this.inventory.add(c.reward.mat[0], c.reward.mat[1]);
      this.hud.showBanner(weekly ? 'WEEKLY CHALLENGE' : 'DAILY CHALLENGE', `${c.text} · +${c.reward.shards} ◆`, 3.5);
      this.audio.victory();
      if (c.reward.xp) this.gainXp(c.reward.xp);
    };
    this.inventory.onCraft = () => {
      this.challenges.bump('craft');
      this.profile.add('craft');
      this.profile.add('upgrade', Math.max(0, ...Object.values(this.inventory.upgrades)));
    };
  }

  /** Hero skill trees (README §5.7): from the title or paused in game. */
  private openSkills(): void {
    const fromTitle = this.state === 'title';
    if (!fromTitle) this.pause();
    const hero = this.settings.hero;
    const render = (): void => {
      this.menu.showCustom('skills', buildSkillsPanel(hero, this.progression, {
        rank: (id) => {
          const why = this.progression.rank(hero, id);
          if (why) this.hud.toast(why);
          this.refreshStats();
          render();
        },
        respec: () => {
          this.progression.respec(hero);
          this.refreshStats();
          render();
        },
        prestige: () => {
          if (!this.progression.prestige(hero)) return;
          this.refreshStats();
          this.hud.showBanner('PRESTIGE', `${'★'.repeat(this.progression.stars(hero))} · back to level 1, stronger for good`, 4);
          this.audio.victory();
          render();
        },
        close: () => (fromTitle ? this.menu.show('title') : this.resume()),
        click: () => this.audio.ui(),
      }, this.profile.mastery, {
        roster: this.allies.roster().map((r) => ({ ...r, told: this.sides.told(r.id) })),
        chosen: this.allies.favourite,
        choose: (id) => { this.allies.choose(id); render(); },
      }, this.reputation.all(), this.seasonPass.title, Object.fromEntries(TRICKS.map((k) => [k.id, this.profile.get(k.id)]))));
    };
    render();
  }

  /** Add a crafting material with a small popup where it came from. */
  private gainMaterial(id: string, n: number, at: THREE.Vector3): void {
    if (this.inventory.add(id, n) >= n) return;
    const def = ITEMS[id];
    this.hud.reactionText(at.clone().setY(at.y + 1.6), `+${n} ${def?.icon ?? ''}`, '#8a5a3a');
  }

  /** Hero XP (README §5.7): batched into one popup, level-ups announced. */
  gainXp(amount: number): void {
    if (amount <= 0 || this.state === 'title' || this.tutorial.active) return;
    if (this.restedT > 0) amount = Math.round(amount * HOME.restedXp);
    amount = Math.round(amount * (this.ascension?.mods().reward ?? 1) * this.scribeReward());
    this.seasonPass.add(amount);
    const hero = this.settings.hero;
    const gained = this.progression.addXp(hero, amount);
    this.challenges.bump('xp', amount);
    this.xpPending += amount;
    if (gained > 0) {
      const lvl = this.progression.level(hero);
      this.profile.add('level', lvl);
      this.hud.showBanner(`LEVEL ${lvl}`, `${heroById(hero).name} earned ${gained > 1 ? `${gained} skill points` : 'a skill point'}, [${this.keyFor('skills')}] Hero Skills`, 3.5);
      this.audio.victory('levelup');
      this.effects.ring(this.player.pos, 4, 0x5a3fd6, 0.8);
      this.effects.spawnBeam(this.player.pos, 20, 1.2, 0x8f6bff);
      this.refreshStats();
    }
  }

  private openJournal(): void {
    this.pause();
    this.menu.showCustom('journal', journalScreen(this.journalEntries(), () => this.resume(), () => this.audio.ui()));
  }

  private journalEntries(): JournalEntry[] {
    return [...(this.storyOn ? this.story.journal((c) => this.replayChapter(c)) : []), ...this.siegeJournal(), ...this.missions.journal()];
  }

  /** Chapter replay (README §5.6): watch a finished chapter's intro and outro again. */
  private replayChapter(c: Chapter): void {
    this.resume();
    const outro = c.outro && c.outro.zone === this.zone.id ? c.outro : null;
    this.hud.showBanner(`${c.numeral} · ${c.title.toUpperCase()}`, 'Replay', 3);
    this.player.iFrames = Math.max(this.player.iFrames, 999);
    const end = (): void => { this.player.iFrames = 1; };
    this.cutscene.play(this.staged(c.intro, 'intro', c), () => {
      if (outro) this.cutscene.play(this.staged(outro, 'outro', c), end);
      else end();
    });
  }

  private siegeJournal(): JournalEntry[] {
    return this.siege.sites.map((s, i): JournalEntry => ({
      title: t('Reclaim {0}').replace('{0}', t(this.zone.siteNames[i] ?? `site ${i + 1}`)),
      detail: s.state === 2 ? t('The banner flies blue again.') : s.state === 1 ? t('Siege in progress, wave {0}').replace('{0}', String(s.wave + 1)) : t('Plant the Blue Banner and hold against the waves.'),
      state: s.state === 2 ? 'done' : s.state === 1 ? 'active' : 'open',
      kind: t('Siege'),
      reward: t('Merchant unlocked at the banner'),
    }));
  }

  /** Consume an item from the bag and apply its effect. */
  useItem(id: string): void {
    if (this.inventory.count(id) === 0) {
      this.hud.toast(`No ${ITEMS[id]?.name ?? id} left`);
      return;
    }
    const eff = this.inventory.use(id);
    if (!eff) return;
    const p = this.player;
    const lean = this.ascension.mods().healMul;
    if (eff.heal) p.heal(eff.heal * lean);
    if (eff.ink) p.addInk(eff.ink * lean);
    if (eff.stamina) p.stamina = Math.min(p.maxStamina, p.stamina + eff.stamina);
    if (eff.shield) p.shield = Math.max(p.shield, eff.shield);
    this.audio.pickup();
    this.tutStats.items++;
    this.hud.toast(`${ITEMS[id].icon} ${ITEMS[id].name} (${this.inventory.count(id)} left)`);
  }

  private applyLook(look: PlayerLook): void {
    this.player.model.applyLook(look);
    saveSettings(this.settings);
  }

  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    const r = this.ratios();
    // The display's pixel density can change under us (dragged to a monitor with other scaling, release QA).
    if (Math.abs(this.renderer.getPixelRatio() - r.out) > 1e-3) this.renderer.setPixelRatio(r.out);
    this.renderer.setSize(w, h);
    this.post.setSize(Math.max(1, Math.floor(w * r.scene)), Math.max(1, Math.floor(h * r.scene)), Math.floor(w * r.out), Math.floor(h * r.out));
    this.cam.camera.aspect = w / h;
    this.cam.camera.updateProjectionMatrix();
    applyUiScale(this.settings.uiScale, window.innerHeight);
  }

  // --- Gyro aiming and rumble (L2) ----------------------------------------------------------
  readonly gyro = new GyroReader();
  private rumbleT = 0;
  /** Rumble pulses still to play (P2): seconds until each, and its motors. */
  private readonly rumbleQ: { t: number; strong: number; weak: number; ms: number }[] = [];
  /** The last melee freeze (for tests). */
  lastFeel = 0;
  private wasDrawing = false;
  private lastDraw = 0;
  private lastPerfect = false;
  private lastHurt = 0;

  /** Gyro on? Off, no controller, or (auto) Steam Input already translating it. */
  gyroLive(): boolean {
    const s = this.settings;
    if (s.gyro === 'off' || !this.gyro.connected) return false;
    return s.gyro === 'on' || !steamInputOwnsPad(this.input.padId, this.gyro.kind);
  }

  /** Turn the camera with the controller's motion, while aiming unless set to always. */
  private applyGyro(): void {
    const s = this.settings;
    const turn = this.gyro.take(s.gyroSensitivity, s.gyroInvertX, s.gyroInvertY);
    if (!this.gyroLive() || this.state !== 'playing' || this.cutscene.active || this.photo.active) return;
    if (s.gyroAimOnly && !this.player.aiming) return;
    this.input.addGyro(turn.x, turn.y);
  }

  /** The bow in your hands: a heartbeat as it draws, a kick on release (harder on a perfect shot), a jolt when hit. */
  /** Queue a weapon's rumble pattern (pulsed patterns play over the next few frames). */
  playRumble(r: RumblePattern): void {
    if (this.settings.rumble <= 0 || !this.input.usingGamepad) return;
    for (const s of rumbleSchedule(r)) this.rumbleQ.push({ t: s.at / 1000, strong: s.strong, weak: s.weak, ms: s.ms });
  }

  private updateRumble(dt: number): void {
    const k = this.settings.rumble;
    const p = this.player;
    if (!p) return;
    for (let i = this.rumbleQ.length - 1; i >= 0; i--) {
      const q = this.rumbleQ[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.input.rumble(q.strong * k, q.weak * k, q.ms);
      this.rumbleQ.splice(i, 1);
    }
    const playing = this.state === 'playing' && !this.cutscene.active;
    if (k > 0 && playing && this.input.usingGamepad) {
      if (p.drawing) {
        this.rumbleT -= dt;
        if (this.rumbleT <= 0) {
          const r = drawRumble(p.drawAmount, p.inPerfectWindow);
          this.input.rumble(r.strong * k, r.weak * k, 45);
          this.rumbleT = r.every;
        }
        this.lastDraw = p.drawAmount;
        this.lastPerfect = p.inPerfectWindow;
      } else if (this.wasDrawing && this.lastDraw >= 0.3) {
        this.input.rumble((this.lastPerfect ? 0.9 : 0.3 + this.lastDraw * 0.35) * k, 0.5 * k, this.lastPerfect ? 140 : 90);
        this.rumbleT = 0;
      }
      if (p.hurtPulse > this.lastHurt + 0.2) this.input.rumble(0.8 * k, 0.4 * k, 160);
    }
    this.wasDrawing = p.drawing;
    this.lastHurt = p.hurtPulse;
  }

  /**
   * Pixel ratios (K1). The canvas always matches the screen (up to 2× for
   * high-DPI), so lines, grain and the HUD stay crisp; the 3D scene renders
   * at `scene` and the ink pass upscales it with sharpening. Before, a lower
   * setting shrank the canvas itself and the browser stretched it, blurry.
   * The WebGPU pass renders the scene itself, so there both are the same.
   */
  private ratios(): { out: number; scene: number } {
    const q = QUALITY_PRESETS[this.settings.quality];
    const dpr = window.devicePixelRatio || 1;
    const scene = Math.min(dpr, q.pixelRatioCap) * internalScale(this.settings.renderScale, this.dynScale);
    if (this.gpu) return { out: scene, scene };
    // The final picture at the screen's own resolution (up to 2×): drawn smaller, the browser stretches it soft.
    return { out: Math.min(dpr, 2), scene };
  }

  // --- Frame ----------------------------------------------------------------------------------
  /** Keep the frame rate (60 FPS, or the cap) by trading resolution (README §26). Adjusts at most every 2 s. */
  private adaptResolution(frameDt: number): void {
    // Opt-in perf sample once a minute of play (README §22).
    if (this.state === 'playing') {
      this.perfFrames++;
      this.perfTime += frameDt;
      if (this.perfTime >= 60) {
        this.telemetry.track('perf_sample', { fps: Math.round(this.perfFrames / this.perfTime), quality: this.settings.quality, scale: this.dynScale, zone: this.zone.key });
        this.perfFrames = 0;
        this.perfTime = 0;
      }
    }
    if (this.state !== 'playing') return;
    this.frameAvg += (frameDt - this.frameAvg) * 0.05;
    this.lagSamples++;
    // Automated runs (software GL in tests) are slow by design: leave their settings alone.
    if (this.settings.autoTune && !navigator.webdriver && !this.photo.active && !this.trailer.playing) {
      const atFloor = !this.settings.dynamicResolution || this.dynScale <= DYN_SCALE_FLOOR + 0.01;
      if (this.lag.tick(frameDt, this.frameAvg, 1 / (this.settings.frameCap || 60), atFloor)) {
        const done = this.lighten(1);
        if (done) this.hud.toast(`Running slowly, ${done}. Settings › Troubleshooting to change`);
      }
    }
    if (!this.settings.dynamicResolution) return;
    this.dynT += frameDt;
    if (this.dynT < 2) return;
    let next = this.dynScale;
    // Hold the frame-rate cap when there is one, else 60 FPS (G24).
    const th = resolutionThresholds(this.settings.frameCap);
    if (this.frameAvg > th.lower) next = Math.max(DYN_SCALE_FLOOR, this.dynScale - 0.05);
    else if (this.frameAvg < th.raise && this.dynScale < 1) next = Math.min(1, this.dynScale + 0.05);
    this.dynT = 0;
    if (Math.abs(next - this.dynScale) < 1e-3) return;
    this.dynScale = next;
    this.renderer.setPixelRatio(this.ratios().out);
    this.resize();
  }

  /** A spot the hero can stand on: dry land inside the world, clear of walls and props (H4). */
  private freeSpot(x: number, z: number): number | null {
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z) > PLAY_RADIUS - 4) return null;
    if (this.world.waterAt(x, z) !== null) return null;
    const y = this.world.groundAt(x, z, this.world.heightAt(x, z) + 0.2);
    if (!Number.isFinite(y) || this.world.colliders.blocks(x, z, y + 0.05)) return null;
    return y;
  }

  /** Watch for falling out of the world, endless falls and wedging; remember safe ground (H4). */
  private readonly glance = new THREE.Vector3();
  /** The nearest living Yaksha within 16 m, for the player's head to turn toward (P1). */
  private glanceAt(): THREE.Vector3 | null {
    const p = this.player.pos;
    let best = 16 * 16, hit: Yaksha | null = null;
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive) continue;
      const d = e.pos.distanceToSquared(p);
      if (d < best) { best = d; hit = e; }
    }
    return hit ? this.glance.set(hit.pos.x, hit.pos.y + 1.4 * hit.def.scale, hit.pos.z) : null;
  }

  private guardStuck(dt: number): void {
    if (this.replay.playing || this.spectating || this.editor.active) return;
    // A cutscene that never ends (a missing callback) must not hold the game: three minutes is far beyond any scene.
    this.cutsceneT = this.cutscene.active ? this.cutsceneT + dt : 0;
    if (this.cutsceneT > 180) {
      this.cutscene.abort();
      this.cutsceneT = 0;
    }
    const p = this.player;
    const special = p.isCrow || !!p.vehicle || p.climbing || p.hanging || p.swimming || p.downed || p.isGliding || p.dive > 0 || p.riding >= 0 || this.cutscene.active;
    const ground = this.world.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.6);
    const mv = this.input.move();
    const verdict = this.stuck.tick(dt, {
      x: p.pos.x, y: p.pos.y, z: p.pos.z, ground, grounded: p.grounded, input: Math.hypot(mv.x, mv.y), special,
      cave: !!this.world.caveAt(p.pos.x, p.pos.y, p.pos.z),
    });
    if (verdict === 'broken' || verdict === 'fell-out' || verdict === 'falling') {
      this.unstuck(false);
      return;
    }
    if (verdict === 'wedged') this.hud.toast('Stuck? Pause › Get unstuck moves you to safe ground');
    this.trailT -= dt;
    if (this.trailT <= 0 && p.grounded && !special && p.health > 0) {
      this.trailT = 0.5;
      if (this.freeSpot(p.pos.x, p.pos.z) !== null) this.trail.offer(p.pos.x, p.pos.y, p.pos.z, this.time);
    }
  }

  /**
   * Get unstuck (H4): back to the last safe ground the hero stood on, else
   * the nearest free spot around them, else the land's start. Never heals.
   */
  unstuck(manual: boolean): string {
    if (manual && this.time - this.unstuckAt < 8) return 'Just moved you, wait a few seconds before trying again';
    this.unstuckAt = this.time;
    const p = this.player;
    if (p.vehicle) p.exitVehicle();
    p.leaveCrow();
    const px = Number.isFinite(p.pos.x) ? p.pos.x : 0, pz = Number.isFinite(p.pos.z) ? p.pos.z : 0;
    let to: [number, number, number] | null = null;
    const back = this.trail.pick(px, pz, (q) => this.freeSpot(q.x, q.z) !== null);
    if (back) to = [back.x, this.freeSpot(back.x, back.z)!, back.z];
    if (!to) {
      for (const [x, z] of spiral(px, pz, 30, 2)) {
        const y = this.freeSpot(x, z);
        if (y !== null && (x !== px || z !== pz)) { to = [x, y, z]; break; }
      }
    }
    if (!to) {
      const s = p.spawnPoint;
      to = [s.x, this.world.groundAt(s.x, s.z, s.y + 0.2), s.z];
    }
    p.relocate(to[0], to[1], to[2]);
    this.cam.snapTo(p.pivot(new THREE.Vector3()));
    this.effects.ring(p.pos, 3, 0x1e3bd6, 0.5);
    this.stuck.tick(0, { x: to[0], y: to[1], z: to[2], ground: to[1], grounded: true, input: 0, special: true, cave: false });
    const msg = manual ? 'Moved you to safe ground' : 'You slipped out of the world, moved you back to safe ground';
    this.hud.toast(msg);
    return msg;
  }

  /** Daily streak (H10): the first campaign session of the day pays today's step of the ladder. */
  private claimDaily(): void {
    const key = 'helarrow.daily.v1';
    let prev = null;
    try {
      prev = parseDaily(JSON.parse(localStorage.getItem(key) ?? 'null'));
    } catch {
      prev = null;
    }
    const { state, reward, day } = claimDaily(prev, localDay(Date.now()));
    if (!reward) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      return;
    }
    this.inventory.addShards(reward.shards);
    if (reward.item) this.inventory.add(reward.item, reward.count ?? 1);
    const item = reward.item ? ITEMS[reward.item] : undefined;
    this.hud.showBanner(`🔥 ${t('DAY')} ${day} ${t('STREAK')}`, `+${reward.shards} ◆${item ? ` · ${item.icon} ${t(item.name)} ×${reward.count ?? 1}` : ''} · ${t('come back tomorrow for more')}`, 4);
  }

  /** The streak line on the title screen (H10). */
  private streakLine(): string | null {
    try {
      const s = parseDaily(JSON.parse(localStorage.getItem('helarrow.daily.v1') ?? 'null'));
      if (!s) return null;
      const today = localDay(Date.now());
      if (s.last < today - 1) return null;
      return s.last === today ? `🔥 ${s.streak}-day streak · come back tomorrow for the next reward` : `🔥 ${s.streak}-day streak · play today to keep it`;
    } catch {
      return null;
    }
  }

  /** Level Complete (H9): pause under the card; Next level travels to the next chapter's land. */
  private showLevelCard(card: import('./LevelFlow').LevelCardData): void {
    const wasPlaying = this.state === 'playing';
    if (wasPlaying) {
      this.pause();
      this.menu.show('none');
    }
    this.audio.victory();
    const after = (): void => {
      const fn = this.afterLevelCard;
      this.afterLevelCard = null;
      fn?.();
    };
    this.levelCard.show(card, {
      next: () => {
        this.resume();
        after();
        const next = this.story.chapter;
        if (next && next.zone !== this.zone.id && this.slot !== null) {
          this.saveNow(true);
          this.startGame('campaign', next.zone, false, this.slot);
        }
      },
      map: () => {
        after();
        this.menu.show('levels');
      },
      close: () => {
        this.resume();
        after();
      },
    });
  }

  /** The level map's rows (H9): this game's, or the latest save's from the title screen. */
  private levelMap(): import('../ui/Menu').LevelMapView {
    let flow = this.levels, current = this.story.saved.chapter;
    let pct = this.story.replaying !== null ? chapterPercent(this.story.saved) : this.story.percent();
    const replaying = this.slot === null ? null : this.story.replaying;
    if (this.slot === null) {
      const latest = allSlots().filter((s): s is SaveData => !!s).sort((a, b) => b.updated - a.updated)[0];
      flow = new LevelFlow({ playTime: () => 0, banner: () => undefined, checkpoint: () => undefined, pay: () => undefined, showCard: () => undefined, save: () => undefined });
      flow.load(latest?.levels as Parameters<LevelFlow['load']>[0]);
      current = latest?.story?.chapter ?? 0;
      pct = latest?.story ? chapterPercent(latest.story) : 0;
    }
    const trained = Tutorial.done();
    const rows = flow.map(current, trained);
    return {
      seals: rows.filter((r) => r.seal).length,
      rows: rows.map((r) => ({ n: r.level.n, title: r.level.title, act: r.level.act, zone: ZONES[r.level.zone].name, steps: r.level.steps.length, par: r.level.par, boss: r.level.boss, stars: r.stars, best: r.best, seal: r.seal, state: r.state, pct: r.state === 'done' ? 100 : r.state === 'current' ? pct : 0 })),
      stars: rows.reduce((s, r) => s + r.stars, 0),
      max: STORY_CHAPTERS.length * 3,
      chests: flow.chests,
      training: trained,
      replaying: replaying === null ? null : replaying + 1,
    };
  }

  /** Step graphics down up to `steps` notches (H3); returns what changed, or '' when nothing could. */
  private lighten(steps: number): string {
    const done: string[] = [];
    for (let i = 0; i < steps; i++) {
      const step = nextLighter(this.settings);
      if (!step) break;
      Object.assign(this.settings, step.patch);
      done.push(t(step.label));
    }
    if (done.length) this.applySettings();
    return done.join(' · ');
  }

  /** Settings › Troubleshooting (H2–H4). */
  private troubleActions(): TroubleActions {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const game = this;
    const savedSlot = (): number | null => {
      if (this.state === 'title') return null;
      try {
        this.saveNow(true);
      } catch (e) {
        this.telemetry.capture(e, 'error');
      }
      return this.slot;
    };
    return {
      safeMode: () => this.guard.safeMode,
      paused: () => [...this.guard.disabled].map((n) => t(SYSTEM_NAMES[n as keyof typeof SYSTEM_NAMES] ?? n)),
      restart: (safe) => this.guard.restart(safe, savedSlot()),
      keepSafe: () => {
        holdSettings(null);
        saveSettings(this.settings);
      },
      fixLag: () => {
        if (this.lagSamples < 120) return 'Play for a little while first, so the game can measure its frame rate';
        const steps = stepsToFix(this.frameAvg, 1 / (this.settings.frameCap || 60));
        if (steps === 0) return `Running at ${Math.round(1 / this.frameAvg)} FPS, nothing to fix`;
        const done = this.lighten(steps);
        this.lag.reset();
        return done ? `Done: ${done}` : 'Graphics are already as light as they go';
      },
      resetGraphics: () => {
        const keys = ['quality', 'renderScale', 'sharpness', 'shadows', 'outlines', 'grain', 'speedLines', 'weather', 'dynamicResolution', 'frameCap', 'crowdDensity', 'renderer', 'lightFx'] as const;
        for (const k of keys) (this.settings as unknown as Record<string, unknown>)[k] = DEFAULT_SETTINGS[k];
        // The defaults for this graphics card (K2), where it was recognised.
        if (detectedGpu) Object.assign(this.settings, gpuProfile(detectedGpu, { width: screen.width, height: screen.height, dpr: window.devicePixelRatio || 1 }));
        this.applySettings();
        return 'Graphics settings are back to their defaults';
      },
      get unstuck() {
        return game.state === 'title' ? null : () => game.unstuck(true);
      },
      get resetMission() {
        return game.state === 'title' || !game.missions.active ? null : () => {
          const title = game.missions.resetActive();
          return title ? `${t(title)}: reset` : 'No mission is running';
        };
      },
      checkSaves: () => {
        const say: Record<string, string> = { ok: 'fine', restored: 'damaged, its backup will load', damaged: 'damaged, no backup', empty: 'empty' };
        return checkSlots().map((h, i) => `${t('Slot')} ${i + 1}: ${t(say[h])}`).join(' · ');
      },
      diagnostics: () => game.diagnostics(),
      openLogs: native()?.openLogs ? () => void native()!.openLogs!() : null,
    };
  }

  /** Settings › Troubleshooting › Copy diagnostics (H3). */
  private diagnostics(): string {
    const gl = this.gpu ? null : this.renderer.getContext();
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpuName = gl && dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : this.gpu ? 'WebGPU' : 'unknown';
    const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
    const s = this.settings;
    const info = this.renderer.info;
    return [
      `GPU: ${gpuName}${detectedGpu ? ` (tier ${detectedGpu.tier}, ${detectedGpu.vendor}${detectedGpu.integrated ? ', integrated' : ''})` : ''}`,
      `Screen: ${screen.width}×${screen.height} @${window.devicePixelRatio} · canvas ${this.width}×${this.height}`,
      `Graphics: ${s.quality}, scale ${s.renderScale} × ${this.dynScale.toFixed(2)} (scene ${this.ratios().scene.toFixed(2)}× / screen ${this.ratios().out.toFixed(2)}×), sharpness ${s.sharpness}, shadows ${s.shadows ? 'on' : 'off'}, cap ${s.frameCap || 'none'}, crowds ${s.crowdDensity}`,
      `Frame: ${(this.frameAvg * 1000).toFixed(1)} ms (${Math.round(1 / this.frameAvg)} FPS), stalls ${this.lag.hitches}`,
      `Draw calls ${info.render.calls}, triangles ${info.render.triangles}, geometries ${info.memory.geometries}, textures ${info.memory.textures}`,
      mem ? `JS heap ${(mem.usedJSHeapSize / 1048576).toFixed(0)} / ${(mem.jsHeapSizeLimit / 1048576).toFixed(0)} MB` : 'JS heap: n/a',
      `Safe Mode: ${this.guard.safeMode ? 'on' : 'off'} · paused systems: ${[...this.guard.disabled].join(', ') || 'none'}`,
      `Zone: ${this.zone.key} · state ${this.state} · mode ${this.siege.mode}`,
      `Last session: ${this.guard.previous ? `${this.guard.previous.clean ? 'clean' : 'unclean'} (${this.guard.previous.phase})` : 'none'}`,
      this.nativeInfo ? `Desktop: ${JSON.stringify(this.nativeInfo)}` : 'Desktop: no (browser)',
      '',
      this.telemetry.report(),
    ].join('\n');
  }

  private frame(): void {
    if (this.warming) return;
    const now = performance.now();
    // Frame-rate cap (G24): skip display refreshes until the next frame is due.
    const due = paceFrame(now, this.nextFrame, this.settings.frameCap);
    if (due === null) return;
    this.nextFrame = due;
    this.adaptResolution(Math.min(0.25, (now - this.last) / 1000));
    const realDt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.input.pollGamepad();
    // A video is playing: the game draws nothing under it; a pad button skips.
    if (this.videoPlayer.open) {
      if (this.input.padAny) this.videoPlayer.skip();
      this.input.endFrame();
      return;
    }
    this.applyGyro();
    this.updateRumble(realDt);
    if (this.loading) {
      this.input.endFrame();
      return;
    }
    // Crash guard (H2): a failing frame is logged and the next one tried; a loop that keeps failing stops for the recovery screen.
    if (this.guard.halted) {
      // The recovery screen still answers the pad: up/down to choose, A to press.
      if (this.input.usingGamepad) {
        if (this.input.pressed('ink1') || this.input.pressed('ink4')) this.menu.navigate(-1);
        if (this.input.pressed('ink3') || this.input.pressed('ink2')) this.menu.navigate(1);
        if (this.input.pressed('jump')) this.menu.activate();
      }
      this.input.endFrame();
      return;
    }
    this.guard.phase(this.state);
    try {
      this.update(realDt);
      this.guard.frameOk();
    } catch (e) {
      if (this.guard.frameError(e)) this.haltForRecovery();
    } finally {
      this.input.endFrame();
    }
    try {
      // The illustrated title covers the screen: the world behind it is not drawn (it still runs, for the menu).
      if (!(this.state === 'title' && this.settings.menuArt === 'illustrated' && this.menu.current === 'title')) this.render();
      this.trailer.composite();
    } catch (e) {
      if (this.guard.frameError(e)) this.haltForRecovery();
    }
  }

  /** The frame loop gave up: pause under the recovery screen (H2). */
  private haltForRecovery(): void {
    this.guard.phase(`halted ${this.state}`);
    if (this.state === 'playing') {
      try {
        this.pause();
      } catch {
        /* the recovery screen covers whatever state the menu is in */
      }
    }
  }

  /** Crash guard hooks (H2): error log, toasts, the recovery screen's actions and graphics-device loss. */
  private setupGuard(): void {
    const g = this.guard;
    g.capture = (e) => this.telemetry.capture(e, 'error');
    g.notify = (text) => this.hud.toast(text);
    g.host = {
      resume: () => {
        this.last = performance.now();
        if (this.state === 'paused') this.resume();
      },
      save: () => {
        try {
          this.saveNow(true);
          return this.slot;
        } catch (e) {
          this.telemetry.capture(e, 'error');
          return null;
        }
      },
      slot: () => this.slot,
      quit: () => this.quitToTitle(),
      report: () => this.telemetry.report(),
    };
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', (e) => {
      // Ask the browser to give the context back instead of leaving a dead canvas.
      e.preventDefault();
      this.guard.halted = true;
      if (this.state === 'playing') this.pause();
      g.contextLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.guard.halted = false;
      this.last = performance.now();
      g.contextRestored();
    });
  }

  private update(realDt: number): void {
    // Level of detail follows the camera (G24).
    LOD.cam.copy(this.cam.camera.position);
    LOD.frame++;
    // Far small props stop drawing, except in photo and trailer shots (G24).
    if (this.photo.active || this.trailer.playing) {
      if (!this.propsShown) this.propCull.showAll();
      this.propsShown = true;
    } else {
      this.propsShown = false;
      if (this.culledWorld !== this.world || this.culledWildlife !== this.wildlife) {
        // A new land: the ground's props, camps and village sites cull mesh by mesh; carts, animals and vehicles as wholes.
        this.culledWorld = this.world;
        this.culledWildlife = this.wildlife;
        this.propCull.watch([this.world.group, this.outposts.group, this.rebuilding.group],
          [this.traffic.group, this.taming.group, this.hunting.group, ...(this.wildlife ? [this.wildlife.group] : [])],
          () => this.vehicles.vehicles.map((v) => v.rig.root));
      }
      this.propCull.update(this.cam.camera.position);
    }
    this.touch.setVisible(this.input.touchMode && this.state === 'playing' && this.input.enabled && !this.photo.active && !this.cutscene.active);
    this.input.updateToggles();
    // Toggle-sprint ends when the player stops moving.
    if (this.input.toggles.has('sprint') && this.state === 'playing') {
      const mv = this.input.move();
      this.stillT = Math.hypot(mv.x, mv.y) < 0.1 ? this.stillT + realDt : 0;
      if (this.stillT > 0.35) this.input.unlatch('sprint');
    }
    // Pause toggle.
    if (this.input.pressed('pause')) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused' && ['pause', 'inventory', 'journal', 'skills', 'codex', 'map'].includes(this.menu.current)) this.resume();
    }
    if (this.photo.active && this.input.pressed('pause')) {
      if (this.trailer.playing) this.trailer.stop();
      else if (this.trailer.active) this.exitTrailer();
      else this.exitPhoto();
    }
    else if (this.input.pressed('photo') && (this.state === 'playing' || (this.state === 'paused' && this.menu.current === 'pause'))) this.enterPhoto();
    else if (this.input.pressed('photo') && this.photo.active) this.exitPhoto();
    // Panel hotkeys toggle their screen.
    const panels: [Action, 'inventory' | 'journal' | 'skills' | 'codex' | 'map', () => void][] = [
      ['codex', 'codex', () => this.openCodex()],
      ['skills', 'skills', () => this.openSkills()],
      ['inventory', 'inventory', () => this.openInventory(false)],
      ['journal', 'journal', () => this.openJournal()],
      ['map', 'map', () => this.openMap()],
    ];
    for (const [action, screen, open] of panels) {
      if (!this.input.pressed(action) || this.social.chatOpen) continue;
      if (this.state === 'playing') open();
      else if (this.state === 'paused' && this.menu.current === screen) this.resume();
    }
    if (this.state === 'playing' && !this.social.chatOpen) {
      if (this.input.pressed('chat')) this.openChat();
      const p = this.player;
      if (this.input.pressed('sigil') && !this.sigils.active && !p.isCrow && !p.vehicle && !p.downed) this.sigils.begin();
      if (this.sigils.active && !this.input.isDown('sigil')) this.finishSigil();
      if (this.input.pressed('emote') && !this.social.wheelOpen && !this.player.isCrow && !this.player.vehicle) this.social.openWheel();
      if (this.social.wheelOpen && !this.input.isDown('emote')) this.useWheelSlot(this.social.closeWheel());
      if (this.input.pressed('item1')) this.useItem('herb');
      if (this.input.pressed('item2')) this.useItem('vial');
      if (this.input.pressed('item3')) this.useItem('tea');
      if (this.input.pressed('ability1')) this.powers.cast(0);
      if (this.input.pressed('ability2')) this.powers.cast(1);
      if (this.input.pressed('ability3')) this.powers.cast(2);
      if (this.input.pressed('ultimate')) this.powers.cast(3);
    }
    const playing = this.state === 'playing';
    if (!playing && (this.menu.visible || this.levelCard.open || this.guard.halted) && this.input.usingGamepad) {
      if (this.menu.current === 'map' && this.mapView) {
        // Map: left stick pans, triggers zoom, A drops a waypoint, B closes.
        const mv = this.input.move();
        const zoom = (this.input.isDown('draw') ? 1 : 0) - (this.input.isDown('aim') ? 1 : 0);
        this.mapView.pad(mv.x, mv.y, zoom, this.input.pressed('jump'), realDt);
        if (this.input.pressed('dodge')) this.resume();
      } else {
        if (this.input.pressed('ink1') || this.input.pressed('ink4')) this.menu.navigate(-1);
        if (this.input.pressed('ink3') || this.input.pressed('ink2')) this.menu.navigate(1);
        if (this.input.pressed('jump')) this.menu.activate();
        if (this.input.pressed('dodge') && !this.menu.goBack() && this.state === 'paused' && ['pause', 'inventory', 'journal'].includes(this.menu.current)) this.resume();
      }
    }
    let dt = this.state === 'paused' && !this.net ? 0 : realDt;
    if (this.photo.active && !this.net) dt = realDt * (this.trailer.playing ? this.trailer.timeScale : this.photo.timeScale);
    if (this.replay.playing) dt = 0;
    if (this.cutscene.active && !this.net) dt *= this.cineTimeScale;
    if (this.boons.open) {
      if (!this.net) dt = 0;
      (['ink1', 'ink2', 'ink3'] as const).forEach((a, i) => { if (this.input.pressed(a)) this.boons.pick(i); });
    }
    if (this.choicePanel.open) {
      if (!this.net) dt = 0;
      (['ink1', 'ink2'] as const).forEach((a, i) => { if (this.input.pressed(a)) this.choicePanel.pick(i); });
    }
    if (this.hitStopT > 0) {
      this.hitStopT -= realDt;
      dt *= 0.05;
    }
    // Painting a Brush Sigil slows the world (solo).
    if (this.sigils?.active && !this.net) dt *= 0.3;
    // Arrow cam (L3): the world crawls while the arrow flies (solo).
    if (this.arrowCam.active && !this.net) dt *= this.arrowCam.timeScale();
    if (this.slowMoT > 0) {
      this.slowMoT -= realDt;
      // Hold at quarter speed, then ease back over the last 0.6 s.
      dt *= 0.25 + 0.75 * (1 - Math.min(1, Math.max(0, this.slowMoT) / 0.6));
    }
    this.time += dt;
    this.flash = Math.max(0, this.flash - realDt * 3);
    this.liveEvents.update(realDt);
    this.updateGrade(realDt);

    // Day / night cycle (README §8.3).
    const night = this.settings.dayCycle && this.state !== 'title'
      ? smoothstep(0.35, 0.95, Math.sin((this.time / 300) * TAU - Math.PI / 2) * 0.5 + 0.5) * 0.85
      : 0;
    this.clockNight = night;
    // Caves (README §12.9): the light falls away as you walk in, and the lantern comes on.
    const cave = this.state === 'playing' ? this.world.caveAt(this.player.pos.x, this.player.pos.y, this.player.pos.z) : null;
    this.underground += ((cave ? cave.dark : 0) - this.underground) * Math.min(1, realDt * 2.5);
    if (cave && cave.name !== this.caveName) this.hud.toast(`${t('Entered')} ${t(cave.name)}`);
    this.caveName = cave?.name ?? null;
    // Hot springs (onsen): wading in heals and refills stamina; welcome in winter.
    const pool = this.state === 'playing' && !this.player.downed ? this.world.warmPoolAt(this.player.pos.x, this.player.pos.y, this.player.pos.z) : null;
    if (pool) {
      this.player.heal(realDt * (this.season === WINTER ? 12 : 8));
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + realDt * 30);
      if (!this.inPool) this.hud.toast(`♨ ${t('The hot spring warms you')}`);
    }
    this.inPool = !!pool;
    // The Margin (README §12.10): the further out you go, the more the world fades to pencil.
    const sk = this.state === 'title' ? 0 : this.world.sketchAt(this.player.pos.x, this.player.pos.y, this.player.pos.z);
    this.palette.sketch += (sk - this.palette.sketch) * Math.min(1, realDt * 1.5);
    const dark = Math.max(night, this.state !== 'title' ? this.festivals.night : 0,
      this.activeCurses().includes('nightfall') ? 0.8 : 0, this.underground, this.pilgrimage.night, this.state === 'title' ? 0 : this.bossDark);
    const sunrise = this.pilgrimage.update(realDt, {
      zone: this.state === 'title' ? ZoneId.Meadows : this.zone.id, pos: this.player.pos, sky: this.sky, dark,
      wantNight: this.storyOn && this.story.chapter?.id === 'sri-pada',
    });
    this.palette.night = this.photo.active ? this.photo.look.night : dark * (1 - this.pilgrimage.dawn);
    // Diving (I14): with the camera under the water the world goes teal and close; finding the wreck counts for the story.
    const camPos = this.cam.camera.position;
    const camWater = this.state === 'title' ? null : this.world.waterAt(camPos.x, camPos.z);
    const under = camWater !== null && camPos.y < camWater - 0.15 ? 1 : 0;
    this.palette.underwater += (under - this.palette.underwater) * Math.min(1, realDt * 6);
    if (!this.player.underwater) this.wreckFound = false;
    else if (!this.wreckFound && this.zone.id === ZoneId.Yala && Math.hypot(this.player.pos.x - YALA.wreck[0], this.player.pos.z - YALA.wreck[1]) < 18) {
      this.wreckFound = true;
      this.hud.toast(`⚓ ${t('The wreck off Trincomalee')}`);
      this.story.onEvent('wreck');
    }
    if (sunrise && this.state === 'playing') {
      this.hud.toast(`☀ ${t('Sunrise on Sri Pada')}`);
      this.audio.bell(3, 20);
      this.story.onEvent('sunrise');
    }
    // Weather (README §8.4): follows the shared schedule unless photo mode or the tutorial pins it.
    this.weather.enabled = this.settings.weather && this.state !== 'title';
    if (this.streamWeather && this.time > this.streamWeather.until) this.streamWeather = null;
    this.weather.override = this.photo.active ? this.photo.look.weather : this.tutorial.active ? 'clear'
      : this.streamWeather ? this.streamWeather.kind
      : this.disasterWeather ? this.disasterWeather
      : this.activeCurses().includes('tempest') ? 'storm' : null;
    this.updateSeason(realDt, playing && !this.photo.active);
    this.weather.update(realDt, playing && !this.photo.active);
    const wx = this.weather.mix;
    EnemyManager.weather.burnDecay = this.weather.burnDecay();
    EnemyManager.weather.sight = this.weather.sight();
    EnemyManager.weather.wet = wx.rain > 0.5;
    const curses = this.activeCurses();
    if (curses.length !== this.cursesSeen) {
      this.cursesSeen = curses.length;
      EnemyManager.curse = curseEffects(curses);
    }
    this.hud.setOmens(curses.length ? `${curses.map((id) => CURSES.find((c) => c.id === id)?.icon ?? '').join(' ')} ×${scoreMultiplier(curses).toFixed(2)}` : null,
      curses.map((id) => CURSES.find((c) => c.id === id)?.name).join(', '));
    this.weather.arrowWind(Arrows.wind);
    Arrows.wind.add(this.disasterWind).add(this.bossWind);
    this.audio.setWeather(wx.rain, wx.wind);
    const wd = this.weather.def;
    this.hud.setWeather(this.weather.kind === 'clear' && wx.rain + wx.mist + wx.dust < 0.05 ? null : wd.icon, wd.name, wd.effects);
    this.palette.uniforms.uWind.value = 0.85 + Math.sin(this.time * 0.13) * 0.25 + wx.wind * (1.1 + Math.sin(this.time * 1.7) * 0.4);
    this.palette.update(realDt, this.time);
    this.ambient.intensity = 1.6 * (0.75 + 0.25 * this.palette.scalars.light);
    // Night and weather atmosphere: lantern, lamp lights, ground mist, puddles, lit windows.
    if (this.atmosphere) {
      const mix = this.weather.mix;
      this.atmosphere.update(dt, this.state === 'title' ? 0 : this.palette.night, this.weather.enabled ? mix.rain : 0, this.weather.enabled ? mix.mist : 0, this.palette.current.colors.fog, mix.wind);
      const win = this.world.city.windowLit;
      if (win) win.emissive.setRGB(1, 0.55, 0.12).multiplyScalar(THREE.MathUtils.smoothstep(this.palette.night, 0.2, 0.7) * 1.6);
    }
    this.sun.intensity = 2.2 * this.palette.scalars.light;

    if (playing) {
      if (this.input.pressed('camera')) {
        this.settings.firstPerson = !this.settings.firstPerson;
        this.applySettings();
      }
      if (this.input.pressed('shoulder')) this.cam.shoulder *= -1;
      const look = this.input.look(realDt);
      if (this.sigils.active) {
        // Painting a sigil: the mouse / right stick moves the brush, not the camera.
        if (this.input.usingGamepad) this.sigils.move(this.input.padStick.x * 520 * realDt, this.input.padStick.y * 520 * realDt);
        else this.sigils.move(look.x * 420, look.y * 420);
      } else if (this.social.wheelOpen) {
        if (this.input.usingGamepad) this.social.aimWheel(this.input.padStick.x, this.input.padStick.y);
        else this.social.steerWheel(look.x, look.y);
      }
      else if (!this.social.chatOpen) {
        this.applyAimAssist(look, realDt);
        this.cam.look(look.x, look.y);
        if (this.focusT > 0) {
          this.focusT -= realDt;
          const fp = this.player.pos;
          const want = Math.atan2(this.focusPos.x - fp.x, this.focusPos.z - fp.z);
          const k = 1 - Math.exp(-5 * realDt);
          this.cam.yaw += Math.atan2(Math.sin(want - this.cam.yaw), Math.cos(want - this.cam.yaw)) * k;
          this.cam.pitch += (0.12 - this.cam.pitch) * k;
        }
      }
      // Chase camera swings behind the vehicle when the player isn't looking around.
      this.lookIdle = Math.abs(look.x) + Math.abs(look.y) > 0.0005 ? 0 : this.lookIdle + realDt;
      const v = this.player.vehicle;
      if (v && this.lookIdle > 0.8 && v.speed > 2 && !this.player.drawing) {
        const k = 1 - Math.exp(-3 * realDt);
        this.cam.yaw += Math.atan2(Math.sin(v.yaw - this.cam.yaw), Math.cos(v.yaw - this.cam.yaw)) * k;
        this.cam.pitch += (-0.18 - this.cam.pitch) * k;
      }
    }

    const titleBot = this.state === 'title' && this.attract.active;
    if (this.state === 'title' && !this.intro) this.attract.setIdle(this.menu.current === 'wardrobe');
    if (titleBot) this.attract.think(dt);
    this.player.lookTarget = this.glanceAt();
    if (!this.replay.playing) this.player.update(dt, titleBot ? this.attract.input : this.input, titleBot ? this.attract.rig : this.cam, (playing && !this.social.chatOpen && !this.cutscene.active && !this.spectating && !this.stealth.syncing) || titleBot);
    if (playing) this.guardStuck(dt);
    // Hidden ink seals (H10): placed for this land's opened levels, in the solo campaign.
    const sealKey = this.storyOn && this.slot !== null ? `${this.zone.id}|${this.slot}|${this.story.progress.chapter}` : '';
    if (sealKey !== this.sealsKey) {
      this.sealsKey = sealKey;
      if (sealKey) this.seals.load();
      else this.seals.clear();
    }
    if (playing && sealKey) this.seals.update(dt);
    if (playing && !this.replay.playing) this.ziplines.update(dt, this.player, this.input.pressed('jump'));
    this.attract.input.endFrame();
    if (titleBot) {
      this.attract.rig.update(dt, this.player.pivot(new THREE.Vector3()), this.player.eye(new THREE.Vector3()), this.world, this.player.speed);
    }
    if (playing && !this.cutscene.active) this.updateInteraction(dt);
    if (playing) this.maybeRecap();
    if (playing && this.dailyPending && !this.tutorial.active && !this.cutscene.active && !this.recapPending && this.sinceStart > 10) {
      this.dailyPending = false;
      this.claimDaily();
    }
    if (playing) this.maybeFlyover();
    if (playing) this.maybeKillCam();
    if (playing && this.storyOn && !this.photo.active) this.story.update();
    this.trial.update(dt, playing && this.storyOn ? this.story.activeTrial() : null);
    this.updateGathering();
    this.contracts.update(dt, playing && this.storyOn ? this.story.activeContract() : null);
    if (this.state !== 'title') this.guard.system('bounties', () => this.bounties.update(dt));
    if (this.state !== 'title') this.guard.system('warbands', () => this.warbands.update(dt));
    if (this.state !== 'title') this.captives.update(dt);
    if (this.state !== 'title') this.guard.system('forts', () => this.forts.update(dt));
    if (this.state !== 'title') this.guard.system('battle', () => this.battle.update(dt, this.time));
    if (this.state !== 'title') this.guard.system('props', () => this.props.update(dt));
    if (this.state === 'playing') this.archery.update(dt);
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.tournament.update(dt);
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.fortRaid.update(dt);
    if (this.state !== 'title') this.guard.system('shrines', () => this.shrines.update(dt));
    if (this.state === 'playing') this.guard.system('crafts', () => this.crafts.update(dt));
    // Hunting and wild herds open with the story (G28); until then their prints and herds stay hidden.
    this.hunting.group.visible = this.unlocked('hunting');
    this.taming.group.visible = this.unlocked('taming');
    if (this.state === 'playing' && this.hunting.group.visible) this.guard.system('hunting', () => this.hunting.update(dt));
    if (this.state === 'playing' && this.taming.group.visible) this.guard.system('taming', () => this.taming.update(dt));
    this.introduceFeatures(realDt);
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.guard.system('rebuilding', () => this.rebuilding.update(dt));
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.guard.system('stronghold', () => {
      this.stronghold.update(dt);
      this.keepGuard.update(dt, this.cam.camera.position);
    });
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.guard.system('husbandry', () => this.husbandry.update());
    if (this.state === 'playing') this.ascension.update(dt);
    if (this.state === 'playing') this.guard.system('vault', () => this.vault.update(dt));
    if (this.state === 'playing') this.guard.system('disasters', () => this.disasters.update(dt));
    this.guard.system('trading', () => this.trading.update(dt));
    if (this.state === 'playing') this.guard.system('scrolls', () => this.scrolls.update(dt));
    if (this.state === 'playing') this.gauntlet.update(dt);
    if (this.state === 'playing') this.tower.update(dt);
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.guard.system('lore', () => this.lore.update(dt));
    if (this.state !== 'title') this.guard.system('home', () => this.home.update(dt));
    this.restedT = Math.max(0, this.restedT - dt);
    this.guard.system('rival', () => this.rival.update(dt));
    this.guard.system('events', () => this.events.update(dt));
    if (this.state === 'playing') this.bossRaid.update(dt);
    if (this.state === 'playing' && this.siege.mode === 'campaign') this.guard.system('champions', () => this.champions.update(dt));
    // Story steps that need a rescue raid hurry the next one along.
    if (playing && this.storyOn && this.story.wantsRaid() && this.cityFound) this.civilians.hurryRaid(8);
    if (playing) {
      this.guard.system('outposts', () => this.outposts.update(dt, this.palette.uniforms.uWind.value));
      this.guard.system('territory', () => this.territory.update(dt));
      this.checkCity(dt);
    }
    if (this.state !== 'title') this.guard.system('civilians', () => this.civilians.update(dt, this.cam.camera.position));
    if (this.state !== 'title') this.guard.system('crowd', () => this.crowd.update(dt, this.cam.camera.position));
    if (this.state !== 'title') this.guard.system('traffic', () => this.traffic.update(dt, this.cam.camera.position));
    if (this.state !== 'title') this.guard.system('villagers', () => this.villagers.update(dt, this.cam.camera.position));
    if (this.state !== 'title') this.guard.system('villageLife', () => this.villageLife.update(dt, this.cam.camera.position));
    if (this.state !== 'title') this.guard.system('townLife', () => this.townLife.update(dt, this.cam.camera.position));
    if (this.state !== 'title') this.guard.system('trades', () => this.trades.update(dt, this.cam.camera.position));
    if (this.state !== 'title') {
      this.updateOnlookers(dt);
      this.guard.system('spectators', () => this.spectators.update(dt, this.cam.camera.position));
      this.festivalCrowd.sync(this.festivals.crowdInfo(), this.festivals.lastStatus === 'done', festivalCrowdSize(this.settings.crowdDensity, this.settings.quality));
      this.guard.system('festivalCrowd', () => this.festivalCrowd.update(dt, this.cam.camera.position));
      this.updateCrowdSound(dt);
      this.updateMilitia(dt);
      this.guard.system('regulars', () => this.regulars.update(dt, this.cam.camera.position, this.player.pos));
    }
    if (playing) {
      this.stealth.update(dt);
      this.updateHints(dt);
      this.tactics.update(dt);
      if (this.siege.mode !== 'wanted') this.notoriety.update(dt);
      this.guard.system('chases', () => this.chases.update(dt));
      this.harbour.cameraQuat.copy(this.cam.camera.quaternion);
      this.guard.system('harbour', () => this.harbour.update(dt));
      if (this.player.vehicle?.spec.kind === 'sloop' && this.input.pressed('draw')) this.harbour.fire();
      // The apothecary's remedies: heal slowly inside a restored city.
      if (this.restoration.has('apothecary') && this.notoriety.inCity() && !this.player.downed) this.player.health = Math.min(this.player.maxHealth, this.player.health + 2.5 * dt);
      if (!this.player.isCrow && !this.player.vehicle && !this.player.downed && !this.social.chatOpen) {
        if (this.input.pressed('whistle')) {
          this.tactics.whistle();
          this.taming.call();
        }
        if (this.input.pressed('throwStone')) this.tactics.throwStone();
        // Pet commands: tap to send it where you look, hold to make it stay (or come back).
        if (this.input.isDown('petCommand')) {
          this.petHold += dt;
          if (this.petHold >= 0.5 && this.petHold - dt < 0.5) this.pets.toggleStay();
        } else {
          if (this.petHold > 0 && this.petHold < 0.5) {
            if (this.pets.command !== 'follow') this.pets.recall();
            else {
              const at = this.aimGround(this.husbandry?.houndRange() ?? PET_GO.range);
              if (at) this.pets.send(at);
              else this.hud.toast('Look at the ground to send your pet');
            }
          }
          this.petHold = 0;
        }
        // Siege orders (X10): tap to switch between holding and charging, hold to call a volley where you aim.
        if (this.militia.orders) {
          if (this.input.isDown('command')) {
            this.commandHold += dt;
            if (this.commandHold >= 0.5 && this.commandHold - dt < 0.5) this.callVolley();
          } else {
            if (this.commandHold > 0 && this.commandHold < 0.5) {
              const o = nextOrder(this.militia.orders);
              this.militia.setOrder(o);
              this.audio.horn();
              this.hud.toast(`📯 ${t(o === 'charge' ? 'Charge!' : 'Hold the line!')}`);
            }
            this.commandHold = 0;
          }
        }
      }
    }
    this.guard.system('allies', () => this.allies.update(dt));
    if (this.state === 'playing') this.sides.update();
    this.tales.update(dt);
    this.pets.update(dt, { pos: this.player.pos, yaw: this.player.yaw, speed: this.player.speed, away: !!this.player.vehicle || this.player.isCrow || this.spectating },
      [...this.remotes.values()].map((r) => ({ id: r.id, pet: r.pet, outfit: r.petOutfit, owner: { pos: r.pos, yaw: r.yaw, speed: 0, away: r.isCrow || r.spectator } })));
    this.updateWar(dt, playing);
    // Desktop: Steam rich presence every few seconds, and the recording timeline's mode and moments (W6).
    this.presenceT -= realDt;
    const nb = native();
    this.updateTimeline(nb);
    if (nb && this.presenceT <= 0) {
      this.presenceT = 15;
      const what = this.state === 'title' ? 'At the title screen' : this.customMap ? `Playing “${this.customMap.name}”`
        : `${MODE_NAMES[this.siege.mode]} · ${this.zone.name}${this.net ? ' · online' : ''}`;
      void nb.setPresence(what);
    }
    this.steamStatsT -= realDt;
    if (nb?.setStats && this.steamStatsT <= 0) {
      this.steamStatsT = 60;
      const stats = Object.fromEntries(STEAM_STATS.map((st) => [steamStatName(st), Math.floor(this.profile.get(st))]));
      const sig = JSON.stringify(stats);
      if (sig !== this.steamStatsSig) {
        this.steamStatsSig = sig;
        void nb.setStats(stats);
      }
    }
    // Host keeps the room's server-browser listing current.
    this.metaT -= realDt;
    if (this.net?.connected && this.authority && this.metaT <= 0 && !this.loading && this.state !== 'title') {
      this.metaT = 10;
      this.net.sendMeta({ mode: this.siege.mode, zone: this.zone.id, ...(this.roomPub !== null ? { pub: this.roomPub } : {}) } as { mode: string; zone: number; pub: boolean });
    }
    // Challenge stats that are easiest to sample per frame: parkour moves and distance driven.
    const mv = this.player.moves;
    const movesNow = mv.mantles + mv.vaults + mv.climbs + mv.wallRuns + mv.wallJumps + mv.rolls;
    if (movesNow > this.movesSeen && playing) {
      this.challenges.bump('parkour', movesNow - this.movesSeen);
      this.profile.add('parkour', movesNow - this.movesSeen);
      this.profile.add('wallrun', mv.wallRuns - this.lastMoves.wallRuns);
      this.profile.add('roll', mv.rolls - this.lastMoves.rolls);
    }
    this.lastMoves.wallRuns = mv.wallRuns;
    this.lastMoves.rolls = mv.rolls;
    if (playing) {
      this.discoverAround(realDt);
      if (this.player.swimming) this.profile.add('swim', dt);
    }
    this.movesSeen = movesNow;
    if (playing && this.player.vehicle) {
      this.driveAcc += Math.abs(this.player.vehicle.speed) * dt;
      if (this.driveAcc >= 10) {
        this.challenges.bump('drive', Math.floor(this.driveAcc));
        this.profile.add('drive', Math.floor(this.driveAcc));
        this.driveAcc %= 1;
      }
    }
    this.guard.system('stream', () => this.stream.update(dt, this.enemies.enemies, this.cam.camera, this.width, this.height));
    this.xpFlushT -= realDt;
    if (this.xpPending > 0 && this.xpFlushT <= 0) {
      this.hud.reactionText(this.player.pos.clone().setY(this.player.pos.y + 2.4), `+${this.xpPending} XP`, '#5a3fd6');
      this.xpPending = 0;
      this.xpFlushT = 0.7;
    }
    this.hud.setLevel(this.progression.level(this.settings.hero), this.progression.levelFraction(this.settings.hero));
    this.updateDowned();

    this.vehicles.update(dt, this.localId, this.world.colliders);
    if (playing) this.updateRamming();
    if (!this.replay.playing) this.enemies.update(dt, this.cam.camera);
    // Playtest: roaming packs found new players mid-tutorial; give the tutorial, scenes and the first moments of a visit some peace.
    this.sinceStart += dt;
    this.siege.calm = this.tutorial.active || this.cutscene.active || (this.siege.mode === 'campaign' && this.sinceStart < 40);
    this.siege.update(dt);
    this.arrows.update(dt, this.cam.camera);
    this.thrown.update(dt);
    this.effects.update(dt, this.cam.camera);
    this.powers.update(dt, this.cam.camera);
    if (this.state !== 'title') this.missions.update(dt);
    this.tutStats.casts = this.powers.casts;
    if (playing && this.slot !== null) {
      this.playTime += realDt;
      this.saveT -= realDt;
      if (this.saveT <= 0) this.saveNow();
    }
    if (playing) this.tutorial.update(dt);
    for (const r of this.remotes.values()) r.update(dt, this.cam.camera, this.width, this.height);
    this.world.update(this.time, dt);
    this.world.updateAmbient(this.time, dt, this.cam.camera.position, this.palette.night, this.weather.mix.rain);
    this.guard.system('colossus', () => this.colossus.update(dt, this.cam.camera));
    this.updateTrainRaid();
    // Riding the train: warn before it dives into the tunnel.
    if (this.player.riding >= 0 && !this.trainWarned) {
      const car = this.world.boardables().find((b) => b.id === this.player.riding);
      if (car && car.endsIn < 4) {
        this.trainWarned = true;
        this.hud.showBanner('TUNNEL!', 'Jump off before it swallows you', 2);
      }
    }
    const wildlife = this.wildlife;
    if (wildlife) {
      const threats: { id: number; pos: THREE.Vector3 }[] = [];
      for (const e of this.enemies.enemies.values()) if (e.alive) threats.push({ id: e.id, pos: e.pos });
      this.guard.system('wildlife', () => wildlife.update(dt, this.player.pos, threats, this.time));
    }
    // The colossus incursion: once per zone visit, a while after the first reclaimed banner.
    if (this.colossusT > 0 && playing && this.authority && this.siege.phase === 'explore') {
      this.colossusT -= dt;
      if (this.colossusT <= 0) this.colossus.start(this.player.pos);
    }

    // Loot + Dream flower healing.
    const got = this.loot.update(dt, playing && !this.player.isCrow ? this.player.pos : null, this.time);
    for (const k of got) {
      if (k.kind === 'ink') this.player.addInk(12);
      else if (k.kind === 'health') this.player.heal(10);
      else if (k.item) {
        const left = this.inventory.add(k.item, 1);
        const def = ITEMS[k.item];
        this.hud.toast(left > 0 ? 'Bag full, item lost to the ink' : `Found: ${def?.icon ?? ''} ${def?.name ?? k.item} (${def?.rarity ?? ''})`);
      }
      this.audio.pickup();
    }
    for (const z of this.enemies.zones) {
      if (z.pos.distanceTo(this.player.pos) < z.radius) this.player.heal(8 * dt);
    }

    // Grass parting.
    const pushers = [{ x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, r: this.player.isCrow ? 0.01 : 1.1 }];
    for (const r of this.remotes.values()) pushers.push({ x: r.pos.x, y: r.pos.y, z: r.pos.z, r: r.isCrow ? 0.01 : 1.1 });
    const near = [...this.enemies.enemies.values()]
      .filter((e) => e.alive)
      .sort((a, b) => a.pos.distanceToSquared(this.player.pos) - b.pos.distanceToSquared(this.player.pos))
      .slice(0, 8 - pushers.length);
    for (const e of near) pushers.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, r: 1.2 * e.def.scale });
    this.grass.setPushers(pushers);
    this.stampFootsteps(near);
    this.grass.tickWear(dt);

    // Camera.
    if (this.state === 'title') {
      if (this.intro) {
        // Playtest: a controller alone (Steam Deck) could not skip the intro.
        if (this.input.padAny) this.intro.skip();
        this.intro?.update(realDt);
      }
      else if (this.ending) this.ending.update(realDt);
      else if (this.editor.active) this.editor.update(realDt, this.input);
      else if (this.attract.active) this.attract.direct(realDt, this.cam.camera, this.menu.current === 'wardrobe');
      else this.updateTitleCamera(realDt);
      this.player.model.setFirstPerson(false);
      if (!this.intro && !this.ending && this.titleFade > 0) {
        this.titleFade = Math.max(0, this.titleFade - realDt * 1.1);
        this.overlay.fade(this.titleFade);
      }
    } else {
      this.player.model.setFirstPerson(this.cam.firstPerson && !this.player.isCrow && !this.player.downed);
      const pivot = this.player.pivot(new THREE.Vector3());
      const eye = this.player.isCrow ? pivot : this.player.eye(new THREE.Vector3());
      const watch = this.watchTarget();
      if (watch) {
        // Spectating an ally (while down in co-op, or as a spectator).
        const wp = watch.pos.clone().setY(watch.pos.y + 1.5);
        this.cam.update(realDt, wp, wp, this.world, 0);
      } else this.cam.update(realDt, pivot, eye, this.world, this.player.speed);
      if (this.replay.playing) this.updateKillCam(realDt);
      else if (playing && !this.net) this.replay.record(dt, this.time, this.player, this.enemies.enemies.values());
      // Story cutscenes take the camera (the world keeps moving).
      if (this.cutscene.active) this.cutscene.update(realDt);
      this.hud.cinematic(this.cutscene.active || this.replay.playing || this.arrowCam.active);
    }
    if (this.photo.active) {
      const look = this.input.pointerLocked || this.input.touchMode ? this.input.look(realDt) : { x: 0, y: 0 };
      const wheel = (this.input.pressed('inkNext') ? 1 : 0) - (this.input.pressed('inkPrev') ? 1 : 0);
      if (this.trailer.playing) this.trailer.update();
      else this.photo.update(realDt, this.input, look, wheel);
    }
    this.updateArrowCam(realDt);
    if (this.debugCamera) {
      this.cam.camera.position.copy(this.debugCamera.pos);
      this.cam.camera.lookAt(this.debugCamera.target);
    }
    this.grass.update(this.cam.camera);
    this.world.setViewer(this.cam.camera.position);
    this.sky.update(this.cam.camera, realDt, this.width, this.height);

    // Shadows follow the action.
    const focus = this.player.pos;
    this.sun.position.copy(focus).addScaledVector(this.sky.sunDirection, 120);
    this.sun.position.y = Math.max(this.sun.position.y, focus.y + 60);
    this.sun.target.position.copy(focus);

    // Networking.
    if (this.net?.connected && this.state !== 'title') {
      this.stateSendT -= realDt;
      if (this.stateSendT <= 0) {
        this.stateSendT = 1 / 20;
        const st = this.player.netState();
        if (this.spectating) st.f |= 256;
        if (this.player.vehicle) st.v = [this.player.vehicle.id, ...this.player.vehicle.pose()];
        this.net.sendState(st);
      }
      if (this.authority) {
        this.worldSendT -= realDt;
        if (this.worldSendT <= 0) {
          this.worldSendT = 1 / 12;
          this.net.sendWorld({ ...this.siege.snapshot(this.enemies.snapshot()), zone: this.zone.id, war: this.war?.state, wanted: this.wanted?.state, duel: this.duel?.state, clock: this.time });
        }
      }
    }

    this.updateHud(realDt);
    this.updateAudio(realDt);
  }

  /**
   * Gamepad aim assist (PvE only, README §15.6): slows the stick near a
   * Yaksha and gently pulls toward its head while drawing.
   */
  private applyAimAssist(look: { x: number; y: number }, dt: number): void {
    // Pads and touch screens (F49: its strength is a slider).
    // The rules (R4) may set it (Story: strong, Immersive: off); Classic keeps the player's own.
    const str = ruleOr(this.rules.aimAssist, this.settings.aimAssist ? this.settings.aimAssistStrength : 0);
    if (str <= 0 || !(this.input.usingGamepad || this.input.touchMode) || !this.player.aiming) return;
    const cam = this.cam.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    let best: THREE.Vector3 | null = null;
    let bestAngle = 0.05 + 0.07 * str;
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive) continue;
      const head = e.headCenter();
      const to = head.clone().sub(cam.position);
      const dist = to.length();
      if (dist > 80) continue;
      const angle = to.normalize().angleTo(fwd);
      if (angle < bestAngle) {
        bestAngle = angle;
        best = head.clone();
      }
    }
    if (!best) return;
    look.x *= 1 - 0.75 * str;
    look.y *= 1 - 0.75 * str;
    const to = best.sub(cam.position).normalize();
    const yaw = Math.atan2(to.x, to.z);
    const pitch = Math.asin(clamp(to.y, -1, 1));
    const k = Math.min(1, dt * 4.2 * str);
    const dy = Math.atan2(Math.sin(yaw - this.cam.yaw), Math.cos(yaw - this.cam.yaw));
    look.x -= dy * k;
    look.y -= (pitch - this.cam.pitch) * k;
  }

  private updateInteraction(dt: number): void {
    const p = this.player;
    let prompt: string | null = null;
    // Revive a downed ally.
    let downedAlly: RemotePlayer | null = null;
    for (const r of this.remotes.values()) {
      if (r.downed && r.pos.distanceTo(p.pos) < 2.8) downedAlly = r;
    }
    if (downedAlly && !p.downed && !p.isCrow) {
      prompt = `<b>[${this.keyFor('interact')}]</b> Hold to revive ${downedAlly.name}`;
      if (this.input.isDown('interact')) {
        this.reviveT += dt;
        prompt += ` · ${Math.round((this.reviveT / 1.5) * 100)}%`;
        if (this.reviveT >= 1.5) {
          this.send({ k: 'revive', to: downedAlly.id });
          this.hud.toast(`You revived ${downedAlly.name}`);
          this.reviveT = 0;
        }
      } else this.reviveT = 0;
    } else if (p.vehicle) {
      this.reviveT = 0;
      const k = p.vehicle.spec.kind;
      prompt = isMount(k)
        ? `<b>[${this.keyFor('interact')}]</b> ${k === 'carriage' ? 'Climb down' : 'Dismount'} · <b>${this.keyFor('jump')}</b> rein in · <b>${this.keyFor('sprint')}</b> ${k === 'elephant' ? 'charge' : 'gallop'} · <b>${this.keyFor('melee')}</b> ${k === 'elephant' ? 'trumpet' : 'whinny'}${canFightFrom(k) ? ` · <b>${this.keyFor('draw')}</b> ${this.player.weapon === 'bow' ? 'loose' : 'strike'}` : ''}`
        : k === 'monara'
        ? `<b>[${this.keyFor('interact')}]</b> Step down · <b>${this.keyFor('forward')}</b> fly · <b>${this.keyFor('jump')}</b> climb · <b>${this.keyFor('left')}/${this.keyFor('right')}</b> bank · <b>${this.keyFor('sprint')}</b> soar · <b>${this.keyFor('draw')}</b> ${this.player.weapon === 'bow' ? 'loose' : 'strike'}`
        : k === 'balloon'
        ? `<b>[${this.keyFor('interact')}]</b> Climb out · <b>${this.keyFor('jump')}</b> burner · <b>${this.keyFor('forward')}</b> drift · <b>${this.keyFor('left')}/${this.keyFor('right')}</b> turn`
        : k === 'sloop'
          ? `<b>[${this.keyFor('interact')}]</b> Step ashore · <b>${this.keyFor('forward')}</b> sail · <b>${this.keyFor('left')}/${this.keyFor('right')}</b> steer · <b>${this.keyFor('draw')}</b> fire the bow cannon`
        : k === 'oruwa' || k === 'sampan'
          ? `<b>[${this.keyFor('interact')}]</b> Step ashore · <b>${this.keyFor('forward')}</b> ${k === 'sampan' ? 'scull' : 'paddle'} · <b>${this.keyFor('left')}/${this.keyFor('right')}</b> steer`
          : `<b>[${this.keyFor('interact')}]</b> Get out · <b>${this.keyFor('jump')}</b> handbrake · <b>${this.keyFor('sprint')}</b> boost · <b>${this.keyFor('melee')}</b> horn`;
      if (this.input.pressed('interact')) p.exitVehicle();
      else if (this.input.pressed('melee')) {
        if (isMount(k)) this.audio.animal(k === 'elephant' ? 'elephant' : 'horse');
        else this.audio.horn2();
      }
    } else {
      this.reviveT = 0;
      const npcPrompt = !p.isCrow && !p.downed ? this.missions.interact(this.input.pressed('interact'), this.keyFor('interact')) : null;
      if (npcPrompt !== null || this.missions.busy) {
        prompt = npcPrompt;
        this.hud.setPrompt(prompt);
        return;
      }
      const cagePrompt = !p.isCrow && !p.downed ? this.civilians.interact(dt, this.input.isDown('interact'), this.keyFor('interact')) : null;
      if (cagePrompt !== null) {
        this.hud.setPrompt(cagePrompt);
        return;
      }
      const zipPrompt = !p.downed ? this.restoration.interact(this.input.pressed('interact'), this.keyFor('interact')) ?? this.ziplines.interact(p, this.input.pressed('interact'), this.keyFor('interact')) ?? this.chases.interact(this.input.pressed('interact') || this.input.pressed('melee'), this.keyFor('interact')) ?? this.harbour.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.archery.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? (this.siege.mode === 'campaign' && !this.net ? this.tournament.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? (this.siege.mode === 'campaign' ? this.regulars.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? this.festivals.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.shrines.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.gauntlet.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.tower.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.captives.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.bossRaid.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.scrolls.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.crafts.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? (this.unlocked('hunting') ? this.hunting.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? (this.unlocked('taming') ? this.taming.interact(this.input.isDown('interact'), this.input.pressed('interact'), this.keyFor('interact'), dt) : null)
        ?? (this.siege.mode === 'campaign' ? this.fortRaid.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? this.hornPrompt()
        ?? (this.siege.mode === 'campaign' ? this.battlePrompt() : null)
        ?? (this.siege.mode === 'campaign' ? this.rebuilding.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? (this.siege.mode === 'campaign' ? this.husbandry.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? (this.siege.mode === 'campaign' ? this.stronghold.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? this.ascension.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.vault.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.trading.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.guildHall.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.tales.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? this.sides.interact(this.input.pressed('interact'), this.keyFor('interact'))
        ?? (this.siege.mode === 'campaign' ? this.home.interact(this.input.pressed('interact'), this.keyFor('interact')) : null)
        ?? (this.siege.mode === 'campaign' || this.siege.mode === 'endless' ? this.bounties.interact(this.input.pressed('interact'), this.keyFor('interact')) : null) : null;
      if (zipPrompt !== null) {
        this.hud.setPrompt(zipPrompt);
        return;
      }
      const stealthPrompt = this.stealth.interact(this.input.pressed('melee'), this.input.pressed('interact'), { melee: this.keyFor('melee'), interact: this.keyFor('interact') });
      if (stealthPrompt !== null) {
        if (/takedown|assassination/i.test(stealthPrompt)) this.hints.trigger('takedown');
        this.hud.setPrompt(stealthPrompt);
        return;
      }
      const tacticPrompt = this.tactics.interact(dt, this.input.pressed('interact'), this.input.isDown('interact'), this.keyFor('interact'))
        ?? this.notoriety.interact(dt, this.input.pressed('interact'), this.input.isDown('interact'), this.keyFor('interact'));
      if (tacticPrompt !== null) {
        this.hud.setPrompt(tacticPrompt);
        return;
      }
      const site = !p.isCrow && !p.downed ? this.siege.plantableSite(p.pos) : null;
      const car = !site && !p.isCrow && !p.downed ? this.vehicles.nearestFree(p.pos, 3.6) : null;
      const merchant = !site && !car && !p.isCrow && !p.downed
        ? this.siege.sites.find((x) => x.state === 2 && Math.hypot(x.pos.x - p.pos.x, x.pos.z - p.pos.z) < 6) : undefined;
      if (merchant) {
        prompt = `<b>[${this.keyFor('interact')}]</b> Trade with the Scribe’s merchant`;
        if (this.input.pressed('interact')) this.openInventory(true);
      }
      if (car) {
        const kind = car.spec.kind;
        prompt = kind === 'horse' ? `<b>[${this.keyFor('interact')}]</b> Ride the horse`
          : kind === 'elephant' ? `<b>[${this.keyFor('interact')}]</b> Climb onto the elephant`
          : kind === 'carriage' ? `<b>[${this.keyFor('interact')}]</b> Take the carriage reins`
          : `<b>[${this.keyFor('interact')}]</b> Drive the ${car.spec.name}`;
        if (this.input.pressed('interact')) {
          p.enterVehicle(car);
          if (isMount(kind)) this.audio.animal(kind === 'elephant' ? 'elephant' : 'horse');
          else this.audio.horn2();
        }
      }
      // The Nine Arch train: hop onto a passing car's roof.
      if (!site && !car && !merchant && p.riding < 0 && !p.isCrow && !p.downed) {
        const ride = this.world.boardables().find((b) => Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 8 && b.endsIn > 4);
        if (ride) {
          prompt = `<b>[${this.keyFor('interact')}]</b> Leap onto the train`;
          if (this.input.pressed('interact')) this.boardTrain(ride);
        }
      }
      if (site) {
        prompt = `<b>[${this.keyFor('interact')}]</b> Plant the Blue Banner, begin the siege`;
        if (this.input.pressed('interact')) {
          if (this.authority) this.siege.plant(site.id);
          else this.send({ k: 'plant', site: site.id });
          this.effects.shardBurst(site.pos.clone().setY(site.pos.y + 4), 30, 8, 0x1e3bd6);
          this.audio.horn();
        }
      }
    }
    if (!prompt && this.siege.mode !== 'wanted' && !p.vehicle && !p.isCrow && p.speed < 1 && this.cityFound && this.notoriety.inCity() && this.civilians.escorts === 0 && this.civilians.crowdNear(p.pos.x, p.pos.z, 2.6) + this.crowd.near(p.pos.x, p.pos.z, 2.6) >= 2) {
      prompt = `<b>[${this.keyFor('interact')}]</b> Pay these townsfolk to walk with you (${NOTORIETY.hireCost} ◆)`;
      if (this.input.pressed('interact')) this.notoriety.hire();
    }
    if (!prompt && !p.vehicle && !p.isCrow && p.speed < 1 && this.pets.canPat(p.pos)) {
      prompt = `<b>[${this.keyFor('interact')}]</b> Pat ${PETS[this.pets.localPet].name.split(' ')[0]}`;
      if (this.input.pressed('interact')) this.pets.pat();
    }
    if (!prompt && !this.input.pointerLocked && !this.input.usingGamepad && !this.input.touchMode) prompt = '<b>Click</b> to capture the mouse';
    this.hud.setPrompt(prompt);
  }

  /** Silence the game while its window is hidden or out of focus (if the setting asks), and bring the sound back after. */
  private backgroundAudio(away: boolean): void {
    this.audio.setBackground(this.settings.muteInBackground && (away || document.hidden));
  }

  /** Field battles (W5): the standard at the near end of the land's battlefield. */
  private battlePrompt(): string | null {
    const s = this.battle.prompt(this.input.pressed('interact') && this.settings.allies, this.keyFor('interact'));
    if (!s) return null;
    // The prompt's own words (the warlord's name stays as it is).
    return s.startsWith('<b>') ? s.replace('Raise the standard, call your army to battle', t('Raise the standard, call your army to battle')) : t(s);
  }

  /**
   * Leading a siege (X10): the war horn on the road outside a fort still held.
   * Blow it in a land that counts you a Friend and its militia muster beside you.
   */
  private hornPrompt(): string | null {
    const r = this.forts.rally;
    const p = this.player;
    if (!r || this.militia.orders || this.siege.mode !== 'campaign' || this.net || p.isCrow || p.downed) return null;
    if (Math.hypot(r.x - p.pos.x, r.z - p.pos.z) > COMMAND.horn) return null;
    const n = siegeVolunteers(this.reputation.of(this.zone.id));
    if (!n) return t('The land does not trust you enough to march for you yet');
    if (this.input.pressed('interact') && this.settings.allies) {
      const rally = new THREE.Vector3(r.x, this.world.heightAt(r.x, r.z), r.z);
      const towns = [new THREE.Vector3(this.world.city.def.x, 0, this.world.city.def.z), ...this.world.villages.map((v) => new THREE.Vector3(v.def.x, 0, v.def.z))];
      const town = towns.reduce((a, b) => (a.distanceTo(rally) < b.distanceTo(rally) ? a : b));
      const from = rally.clone().add(town.clone().sub(rally).setY(0).normalize().multiplyScalar(Math.min(40, town.distanceTo(rally))));
      this.militia.command(rally, this.forts.position!, from, n);
      this.audio.horn();
      this.hud.showBanner(t('The militia musters'), t('Siege orders: hold / charge (tap) · volley where you aim (hold)').replace(/^/, `[${this.keyFor('command')}] `), 5);
    }
    return `<b>[${this.keyFor('interact')}]</b> Blow the war horn, muster the militia`;
  }

  private gathered: string | null = null;

  /**
   * The Gathering of Inks (X10 finale): while the final battle's trial runs,
   * every ally you recruited and townsfolk from every land hold the blank page
   * beside you; they cheer and go home when it ends.
   */
  private updateGathering(): void {
    const tr = this.storyOn && !this.net && this.story.chapter?.id === 'gathering' && this.trial.running ? this.story.activeTrial() : null;
    if (tr && this.gathered !== tr.key) {
      this.gathered = tr.key;
      const roster = gatheringHost(Object.keys(ALLIES).filter((id) => this.allies.isRecruited(id)), Object.keys(CITIES).length);
      const zones = Object.values(CITIES);
      const looks = [...roster.allies.map((id) => heroById(id).look), ...roster.folk.map((k, i) => civilianLook(zones[k % zones.length].style, 91000 + i * 13).look)];
      const at = new THREE.Vector3(tr.goal.x, this.world.heightAt(tr.goal.x, tr.goal.z), tr.goal.z);
      // They come in from the side the archer came from.
      const back = this.player.pos.clone().sub(at).setY(0);
      const from = at.clone().add(back.lengthSq() > 1 ? back.normalize().multiplyScalar(30) : new THREE.Vector3(0, 0, -30));
      this.keepGuard.muster(at, from, looks.length, looks);
      this.hud.showBanner(t('Allies from every land answer the horn'), `🛡️ ${roster.allies.length} + ${roster.folk.length}`, 5);
    } else if (!tr && this.gathered) {
      this.keepGuard.standDown(this.trial.done(this.gathered));
      this.gathered = null;
    }
  }

  /** Every militia archer looses at once where you aim (X10). */
  private callVolley(): void {
    const at = this.aimGround(90) ?? this.forts.position;
    if (!at) return;
    const r = this.militia.volley(at);
    if (r === 'loosed') {
      this.audio.horn();
      this.hud.toast(`🏹 ${t('Volley!')}`);
    } else if (r === 'nocking') this.hud.toast(`${t('The archers are still nocking')} (${Math.ceil(this.militia.volleyIn)}s)`);
  }

  /** Driving into Yakshas knocks them flying (damage scales with speed). */
  private updateRamming(): void {
    const v = this.player.vehicle;
    if (!v) return;
    const speed = v.speed;
    const now = this.time;
    // An elephant tramples at a walk and hits much harder.
    const stomp = v.spec.kind === 'elephant' ? 2.4 : 1;
    if (speed < (stomp > 1 ? 3 : 6)) return;
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - v.pos.x, e.pos.z - v.pos.z);
      if (d > v.spec.radius + 0.5 * e.def.scale + 0.4) continue;
      if ((this.rammed.get(e.id) ?? -1) > now) continue;
      this.rammed.set(e.id, now + 0.6);
      const dir = new THREE.Vector3(e.pos.x - v.pos.x, 0, e.pos.z - v.pos.z).normalize().add(v.vel.clone().normalize()).normalize();
      const dmg = Math.round(speed * 5 * stomp);
      this.damageEnemy(e.id, dmg, 9, false, dir);
      const hp = e.pos.clone().setY(e.pos.y + 1.2 * e.def.scale);
      this.effects.inkStar(hp, 1.2);
      this.hud.damageNumber(hp, dmg, false);
      this.audio.hit(false);
      this.shake(0.2);
      this.hitStop(0.04);
      v.vel.multiplyScalar(0.85);
    }
  }

  private keyFor(action: Action): string {
    if (this.input.touchMode && !this.input.usingGamepad) return TOUCH_GLYPHS[action] ?? '✋';
    if (this.input.usingGamepad) return PAD_GLYPHS[action] ? styleGlyph(PAD_GLYPHS[action]!, resolvePadStyle(this.settings.padGlyphs, this.input.padId)) : '-';
    return keyLabel(this.settings.bindings[action]?.[0] ?? '') || '?';
  }

  private updateDowned(): void {
    const p = this.player;
    if (!p.downed || this.state !== 'playing') {
      this.hud.setDowned(null);
      return;
    }
    if (this.duel) {
      // Duels: you stay down until the next round puts you back on your mark.
      this.hud.setDowned(this.duel.over ? 'The duel is over' : 'Round lost, back on your mark for the next one');
      return;
    }
    const inWar = this.siege.mode === 'war';
    const inHunt = this.siege.mode === 'wanted';
    const alliesUp = !inWar && !inHunt && [...this.remotes.values()].some((r) => !r.downed);
    // A bonded companion (F30) gets a moment to reach you before you respawn.
    const wait = inWar ? RESPAWN_TIME : inHunt ? WANTED_RESPAWN : alliesUp ? 25 : this.allies.canRevive() ? 7 : 3.5;
    const left = Math.max(0, wait - p.downedTime);
    this.hud.setDowned(alliesUp ? `DOWN, an ally can revive you (${Math.ceil(left)}s)` : `Respawning in ${Math.ceil(left)}…`);
    if (left <= 0) {
      // Respawn at the nearest reclaimed banner (or the start); in Banner War, at your team's base.
      let spawn = new THREE.Vector3(this.zone.spawn[0], 0, this.zone.spawn[1]);
      if (inHunt) {
        this.huntSpawn();
        return;
      }
      if (inWar) {
        const b = this.warBase();
        p.spawn(b.x, b.z, p.yaw);
        this.cam.snapTo(p.pivot(new THREE.Vector3()));
        return;
      }
      let best = Infinity;
      for (const s of this.siege.sites) {
        if (s.state !== 2) continue;
        const d = s.pos.distanceTo(p.pos);
        if (d < best) {
          best = d;
          spawn = s.pos.clone().add(new THREE.Vector3(3, 0, 3));
        }
      }
      // …or the last checkpoint, when that is closer.
      const cp = this.checkpoint;
      if (cp && Math.hypot(cp.x - p.pos.x, cp.z - p.pos.z) < best) spawn = new THREE.Vector3(cp.x, 0, cp.z);
      p.spawn(spawn.x, spawn.z, p.yaw);
      this.cam.snapTo(p.pivot(new THREE.Vector3()));
      this.effects.shardBurst(p.pos.clone().setY(p.pos.y + 1), 30, 6, 0x1e3bd6);
      this.clearRespawn();
    }
  }

  /**
   * Playtest: players respawned into the pack that downed them and went down again
   * in a loop. Coming back now blows the Yakshas near the spot back and stuns them,
   * with a few seconds of safety to get your bearings.
   */
  private clearRespawn(): void {
    const p = this.player;
    p.iFrames = Math.max(p.iFrames, 3.5);
    // Enemies are the host's to move.
    if (!this.isAuthority) return;
    for (const e of this.enemies.enemies.values()) {
      if (!e.alive || e.kind === EnemyKind.Warden) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 18) continue;
      const k = (20 - d) / Math.max(0.5, d);
      const x = e.pos.x + dx * k, z = e.pos.z + dz * k;
      if (!this.world.colliders.pointInside(new THREE.Vector3(x, terrainHeight(x, z) + 1, z))) e.pos.set(x, terrainHeight(x, z), z);
      this.enemies.stun(e.id, 2.5);
    }
  }

  private updateTitleCamera(dt: number): void {
    this.titleAngle += dt * 0.08;
    const p = this.player.pos;
    const a = Math.PI + 0.35 + Math.sin(this.titleAngle) * 0.5;
    const r = this.menu.current === 'wardrobe' ? 3.2 : 4.6;
    const cam = this.cam.camera;
    const target = new THREE.Vector3(p.x, p.y + (this.menu.current === 'wardrobe' ? 1.05 : 1.35), p.z);
    const desired = new THREE.Vector3(p.x + Math.sin(a) * r, p.y + 1.5, p.z + Math.cos(a) * r);
    // Look past the heroine toward the castle on the horizon.
    cam.position.lerp(desired, Math.min(1, dt * 3));
    const look = target.clone().lerp(new THREE.Vector3(p.x - 1.4, p.y + 2.2, p.z + 20), this.menu.current === 'wardrobe' ? 0 : 0.55);
    cam.lookAt(look);
    if (Math.abs(cam.fov - 50) > 0.1) {
      cam.fov = 50;
      cam.updateProjectionMatrix();
    }
    this.player.model.setFirstPerson(false);
  }

  private updateHud(dt: number): void {
    // Wind gauge while drawing (D3): which way the wind will carry the arrow, relative to the view.
    const wind = Arrows.wind;
    const ws = Math.hypot(wind.x, wind.z);
    this.hud.setWind(this.state === 'playing' && this.player.aiming && ws >= 1 ? Math.atan2(wind.x, wind.z) - this.cam.yaw : null, ws);
    if (this.state === 'title') return;
    const p = this.player;
    this.hud.setVitals((p.health / p.maxHealth) * 100, (p.stamina / p.maxStamina) * 100, (p.ink / p.maxInk) * 100, p.inkId, dt);
    this.hud.setBreath(p.breath * 100, p.underwater);
    this.hud.setKills(this.siege.kills, this.enemyLabel(true));
    const inv = this.inventory;
    this.hud.setInventory(inv.shards, inv.count('herb'), inv.count('vial'), inv.count('tea'), [this.keyFor('item1'), this.keyFor('item2'), this.keyFor('item3')]);
    this.hud.setPowers(this.powers.hudState(), (['ability1', 'ability2', 'ability3', 'ultimate'] as const).map((a) => this.keyFor(a)));
    if (this.input.touchMode) {
      this.touch.setPowers(this.powers.hudState());
      this.touch.setInk(INKS[p.inkId]?.hud ?? '#111');
    }
    this.hud.setTeam(this.siege.capturedCount, this.siege.sites.length);
    // Immersive rules (R4): the reticle only at full draw.
    // The gun in the weapon bar (W3): rounds left, or that it is being reloaded; and the setting's choice of weapon.
    if (isRanged(this.settings.ranged) && p.ranged !== this.settings.ranged) p.setRanged(this.settings.ranged);
    this.weaponHud();
    this.hud.setReticle(p.aiming && !this.player.isCrow && (this.rules.reticle === 'aiming' || p.drawAmount >= 0.98), p.drawAmount, p.inPerfectWindow);
    if (this.net?.connected) {
      this.hud.setNetInfo(`ROOM ${this.settings.hideRoomCodes ? '••••' : this.net.room} · ${this.net.ping} ms${this.authority ? ' · HOST' : ''}`);
    } else this.hud.setNetInfo('');

    // Objective line.
    let obj = '';
    const site = this.siege.activeSite();
    const mission = this.missions.objective();
    const raid = this.civilians.objective() ?? this.harbour.objective() ?? this.chases.objective();
    const bounty = this.bounties.objective();
    if (bounty && !raid && this.siege.phase !== 'siege') {
      obj = bounty;
    } else if (raid && this.siege.phase !== 'siege') {
      obj = `${t(raid.text)}${raid.target ? ` · ${Math.round(Math.hypot(raid.target[0] - p.pos.x, raid.target[1] - p.pos.z))} m ${this.arrowTo(raid.target[0], raid.target[1])}` : ''}`;
    } else if (this.siege.phase === 'siege' && site) {
      const alive = this.enemies.aliveForSite(site.id) + site.pending.length;
      // Wandered off mid-siege: say how far the banner is, and which way (playtest).
      const away = Math.hypot(site.pos.x - p.pos.x, site.pos.z - p.pos.z);
      const back = away > 25 ? ` · ${Math.round(away)} m ${this.arrowTo(site.pos.x, site.pos.z)}` : '';
      obj = this.siege.mode === 'endless'
        ? `Endless siege, wave ${site.wave + 1} · ${alive} left${back}`
        : `Defend the banner, wave ${site.wave + 1}/${WAVES_PER_SITE} · ${alive} left${back}`;
    } else if (!mission && this.storyOn && this.story.objective([]) && this.siege.phase !== 'boss') {
      const so = this.story.objective(this.siege.sites.map((s) => ({ x: s.pos.x, z: s.pos.z, open: s.state === 0, active: s.state === 1 })))!;
      obj = `${t(so.text)}${so.target ? ` · ${Math.round(Math.hypot(so.target[0] - p.pos.x, so.target[1] - p.pos.z))} m ${this.arrowTo(so.target[0], so.target[1])}` : ''}`;
    } else if (mission) {
      obj = `${t(mission.text)}${mission.target ? ` ${this.arrowTo(mission.target[0], mission.target[1])}` : ''}`;
    } else if (this.siege.phase === 'boss') {
      obj = `Defeat ${this.zone.bossName.split(',')[0]} ${this.arrowTo(this.zone.boss[0], this.zone.boss[1])}`;
    } else if (this.siege.phase === 'victory') {
      obj = `${this.zone.name} reclaimed`;
    } else {
      let best: { d: number; x: number; z: number } | null = null;
      for (const s of this.siege.sites) {
        if (s.state !== 0) continue;
        const d = Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z);
        if (!best || d < best.d) best = { d, x: s.pos.x, z: s.pos.z };
      }
      if (best) obj = `Reclaim the banner sites (${this.siege.capturedCount}/${this.siege.sites.length}) · ${Math.round(best.d)} m ${this.arrowTo(best.x, best.z)}`;
    }
    const contest = this.taming.objective() ?? this.vault.objective() ?? this.disasters.objective() ?? this.archery.objective() ?? this.tournament.objective() ?? this.territory.objective() ?? this.scrolls.objective() ?? this.gauntlet.objective() ?? this.tower.objective() ?? this.bossRaid.objective() ?? this.rival.objective() ?? this.events.objective() ?? this.hunting.objective();
    if (!contest && !this.missions.active) { const side = this.tales.objective() ?? this.sides.objective(); if (side) obj = side; }
    if (contest) obj = contest;
    if (this.war) obj = this.war.state.winner >= 0 ? 'The war is over' : `Banner War, hold the sites · ${TEAM_NAMES[this.war.team(this.localId) ?? 0]} team`;
    if (this.duel) obj = this.duelObjective();
    if (this.wanted) obj = this.wanted.over ? 'The hunt is over' : this.remotes.size ? 'Wanted, find your target in the crowd, and watch your back' : 'Wanted, waiting for another archer to join';
    this.hud.setObjective(obj);
    // Level strip (H9): which level and step, the checkpoints and the clock against par.
    const strip = this.storyOn && this.slot !== null && !this.cutscene.active ? this.story.hudView() : null;
    this.hud.setLevelStrip(strip ? this.levels.hud(strip.ch, strip.step, strip.pct) : null);
    this.hud.alerts(this.stealth.alerts(), this.cam.camera, this.width, this.height);
    this.hud.setStealth(this.state === 'playing' ? this.stealth.tag ?? (this.notoriety.disguised ? 'DISGUISED' : null) : null);
    this.hud.setWanted(this.state === 'playing' && this.notoriety.inCity() && this.cityFound ? this.notoriety.level : -1, this.notoriety.value / 100);

    // Boss bar.
    let boss: { name: string; hp: number } | null = null;
    for (const e of this.enemies.enemies.values()) {
      if (e.kind === EnemyKind.Warden && e.alive) boss = { name: this.gauntlet.bossName() ?? this.tower.bossName() ?? this.bossRaid.bossName() ?? this.zone.bossName.split(',')[0].toUpperCase(), hp: e.hp01 };
    }
    const lord = this.battle.active ? this.battle.enemyCommander : null;
    if (!boss && lord && lord.alive) boss = { name: battleWarlord(this.zone.id)?.name.toUpperCase() ?? '', hp: lord.hp01 };
    if (!boss) boss = this.rival.bossBar();
    if (!boss) boss = this.contracts.bossBar();
    if (!boss) boss = this.champions.bossBar(this.player.pos);
    const col = this.colossus.state();
    if (!boss && this.colossus.active) boss = { name: 'THE COLOSSUS', hp: (col[4] + col[5] + col[6]) / (3 * 320) };
    if (boss) this.lastBossHp = damp(this.lastBossHp, boss.hp, 8, dt);
    this.hud.setBoss(boss?.name ?? null, this.lastBossHp);

    this.hud.setParty([...this.remotes.values()].map((r) => ({ id: r.id, name: r.name, health: r.health, downed: r.downed })));
    this.hud.update(dt, this.cam.camera, this.width, this.height);
    this.social.update(dt, this.cam.camera, this.player.pos, this.width, this.height);
    // Minimap + compass.
    const pp = this.player.pos;
    if (this.waypoint && Math.hypot(this.waypoint[0] - pp.x, this.waypoint[1] - pp.z) < 8) {
      this.waypoint = null;
      this.hud.toast('Waypoint reached');
    }
    this.hud.minimap.setBase(this.zoneMap());
    const range = this.player.isCrow ? 150 : this.player.vehicle ? 110 : 70;
    const markers = this.mapMarkers(range * 1.6);
    const rules = this.rules;
    if (rules.minimap) this.hud.minimap.update(dt, pp.x, pp.z, this.cam.yaw, range, markers);
    this.hud.compass.update(pp.x, pp.z, this.cam.yaw, !rules.compassMarkers ? [] : markers.filter((m) => m.kind === 'target' || m.kind === 'waypoint' || m.kind === 'ping' || m.kind === 'boss' || m.kind === 'site-red' || m.kind === 'site-siege' || m.kind === 'ally'));
  }

  /** Arrow glyph pointing toward a world position relative to the camera. */
  private arrowTo(x: number, z: number): string {
    const p = this.player.pos;
    const a = Math.atan2(x - p.x, z - p.z) - this.cam.yaw;
    const arrows = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'];
    const idx = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
    return arrows[idx];
  }

  private downedBanner(text: string, sub: string): void {
    this.hud.showBanner(text, sub);
    this.telemetry.track('player_down', { zone: this.zone.key, mode: this.siege.mode, wave: Math.max(0, ...this.siege.sites.map((x) => x.wave)) });
    this.audio.stinger('defeat');
  }

  private updateAudio(dt: number): void {
    this.audio.setSfxDuck(this.state === 'title' && !this.intro && !this.ending ? 0.35 : 1);
    let near = 0, alive = 0, stealth = 0;
    if (this.state !== 'title') {
      for (const e of this.enemies.enemies.values()) {
        if (!e.alive) continue;
        alive++;
        const d = e.pos.distanceTo(this.player.pos);
        // Unaware sentries are a stealth problem, not a fight (yet).
        if (e.sentry && !e.aware) {
          if (d < 30) stealth = Math.max(stealth, 0.15 + e.alert * 0.85);
        } else if (d < 40) near++;
      }
    }
    const inCity = this.state === 'playing' && this.notoriety?.inCity() ? this.world.city.def.style : null;
    this.audio.setCityMusic(inCity);
    // Adaptive score (README §21.2): the shared rules turn game state into a cue.
    this.audio.setMusic({
      title: this.state === 'title',
      intro: this.intro ? this.introMusic : null,
      cutscene: this.cutscene.active || this.replay.playing,
      boss: this.state !== 'title' && (this.siege.phase === 'boss' || this.colossus.active || (this.cutscene.active && this.cineMood === 'tension')),
      siege: this.state !== 'title' && this.siege.phase === 'siege',
      war: this.state !== 'title' && this.siege.mode === 'war',
      nearEnemies: near,
      aliveEnemies: alive,
      festival: this.state === 'playing' ? this.festivals.kind : null,
      night: this.palette.night,
      paused: this.state === 'paused',
      stealth,
      city: inCity,
    });
    const v = this.player.vehicle;
    const mount = !!v && isMount(v.spec.kind);
    this.audio.engine(v && !mount && this.state === 'playing' ? Math.min(1, v.speed / v.spec.maxSpeed) : null);
    if (v && mount && this.state === 'playing' && v.speed > 0.5) {
      // Hoofbeats: faster with the gait; an elephant's slow heavy footfalls.
      const heavy = v.spec.kind === 'elephant';
      this.hoofT -= dt * (heavy ? 0.9 + v.speed * 0.25 : 2.2 + v.speed * 0.55);
      if (this.hoofT <= 0) {
        this.hoofT = 1;
        this.audio.hoof(heavy ? 1 : 0.3);
        if (heavy) this.shake(0.05);
      }
    }
    this.hud.setSpeed(v ? Math.round(v.speed * 3.6) : null, v?.drifting ?? false);
    this.updateSoundscape(dt);
    this.watchBoss(dt);
    this.audio.update(dt, this.palette.uniforms.uWind.value);
  }

  private soundScanT = 0;
  private soundDowned = false;

  /** The soundscape (A1): ground underfoot, water nearby, the body's motion, and the big moments. */
  private updateSoundscape(dt: number): void {
    const p = this.player;
    const playing = this.state === 'playing' || this.state === 'paused';
    this.audio.pause(this.state === 'paused');
    // Going down and coming back: a toll and a muffled world, then the rush of ink.
    const down = playing && p.downed;
    if (down && !this.soundDowned) this.audio.downed();
    else if (!down && this.soundDowned) this.audio.reborn();
    this.soundDowned = down;
    this.audio.setMotion({
      speed: Math.hypot(p.vel.x, p.vel.y, p.vel.z), vy: p.vel.y, airborne: playing && !p.grounded && !p.vehicle,
      gliding: playing && p.isGliding, crow: playing && p.isCrow, swimming: playing && p.swimming, underwater: playing && p.underwater, breath: p.breath,
    });
    this.soundScanT -= dt;
    if (this.soundScanT > 0) return;
    this.soundScanT = 0.25;
    const x = p.pos.x, z = p.pos.z;
    const water = this.world.waterAt(x, z);
    const ground = terrainHeight(x, z);
    const onProp = p.grounded && p.pos.y > ground + 0.25;
    const city = this.world.city.def;
    this.audio.setSurface(surfaceAt({
      zone: this.zone.id, onProp, bridge: onProp && this.world.paint.bridgeHeight(x, z, p.pos.y) >= p.pos.y - 0.3,
      inCity: Math.hypot(x - city.x, z - city.z) < city.r - 4, wading: water !== null || p.swimming,
      snow: Math.max(this.palette.snowCover, this.weather.mix.snow), road: roadDistance(x, z) < ROAD_HALF_WIDTH,
    }));
    // Open water within earshot: sample a ring around the player.
    let near = water !== null ? 1 : 0;
    for (let i = 0; i < 8 && near < 1; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const r of [12, 28, 50]) if (this.world.waterAt(x + Math.sin(a) * r, z + Math.cos(a) * r) !== null) near = Math.max(near, 1 - r / 60);
    }
    this.audio.setEnvironment({
      night: Math.max(this.palette.night, this.festivals.night), water: this.state === 'title' ? near * 0.5 : near, season: climateOf(this.zone.id) === 'none' ? null : this.season,
      cave: playing && !!this.world.caveAt(x, p.pos.y, z), underwater: playing && p.underwater,
    });
  }

  render(): void {
    this.gpuExtras?.update(this.cam.camera.position, this.player.pos);
    const s = this.palette.scalars;
    const u = this.post.material.uniforms;
    const p = this.player;
    u.uNear.value = this.cam.camera.near;
    u.uFar.value = this.cam.camera.far;
    u.uLine.value.copy(this.palette.current.colors.line);
    const pl = this.photo?.active ? this.photo.look : null;
    const lp = LOOK_PARAMS[this.settings.worldLook];
    u.uLineStrength.value = s.lineStrength * this.settings.outlines * (pl?.outlines ?? 1) * lp.lines;
    u.uGrain.value = s.grain * this.settings.grain * (pl?.grain ?? 1) * lp.grain;
    if (u.uTone) u.uTone.value = lp.tone;
    if (u.uAerial) u.uAerial.value = lp.aerial;
    if (u.uRealSky) u.uRealSky.value = lp.sky;
    // Sharpening (K1): the player's amount, up to all of it when the scene is upscaled.
    if (u.uSharpen) u.uSharpen.value = this.settings.sharpness * (0.6 + 0.4 * clamp((1 - internalScale(this.settings.renderScale, this.dynScale)) / 0.35, 0, 1));
    u.uVignette.value = s.vignette * (pl?.vignette ?? 1);
    u.uHatch.value = s.hatch * lp.hatch;
    u.uSaturation.value = s.saturation * (pl?.saturation ?? 1) * lp.saturation;
    u.uTime.value = this.time;
    u.uWave.value = this.palette.wave;
    u.uWaveColor.value.set(INKS[this.palette.ink].trail);
    const speedTarget = !this.settings.speedLines || this.settings.reducedMotion || this.state === 'title' ? 0
      : p.vehicle ? clamp((p.vehicle.speed - 16) / 14, 0, 0.8) : p.crowBoosting ? 1 : p.isCrow ? clamp((p.vel.length() - 22) / 20, 0, 0.6) : p.isSprinting ? 0.25 : 0;
    u.uSpeed.value = damp(u.uSpeed.value, speedTarget, 6, 1 / 60);
    u.uDamage.value = this.state === 'title' ? 0 : p.hurtPulse;
    u.uDamageDir.value.copy(p.hurtDir);
    u.uLowHealth.value = this.state === 'title' ? 0 : clamp(1 - p.health / 35, 0, 1);
    u.uFlash.value = this.settings.reducedMotion ? this.flash * 0.25 : this.flash;
    const wx = this.weather.mix;
    u.uRain.value = wx.rain * (this.settings.reducedMotion ? 0.5 : 1);
    u.uDust.value = wx.dust;
    const lessMotion = this.settings.reducedMotion ? 0.5 : 1;
    u.uSnow.value = wx.snow * lessMotion;
    u.uDrift.value = this.state === 'title' ? 0 : this.seasonDrift.amount * lessMotion * (1 - wx.rain * 0.7);
    u.uDriftColor.value.copy(this.seasonDrift.color);
    u.uHaze.value = Math.min(0.97, wx.mist * 0.95 + wx.rain * 0.35 + wx.dust * 0.4 + wx.snow * 0.25);
    u.uHazeFar.value = 260 - 170 * Math.max(wx.mist, wx.dust * 0.8) - 60 * wx.rain;
    u.uHazeColor.value.copy(this.palette.current.colors.fog);
    // Screen-space slant: the wind's component along the camera's right vector.
    const cy = this.cam.yaw;
    u.uWindDir.value = Math.cos(this.weather.heading) * Math.cos(cy) - Math.sin(this.weather.heading) * Math.sin(cy);

    this.applyLightFx(u, wx);

    this.post.frame(this.renderer, this.scene, this.cam.camera);
  }

  /** Where each walker last left a footprint in the grass (I10). */
  private readonly lastStep = new Map<string, { x: number; z: number }>();

  /** Footsteps press the grass flat and, walked often, wear paths (I10). */
  private stampFootsteps(enemies: { id: number; pos: THREE.Vector3; def: { scale: number } }[]): void {
    const stamp = (key: string, x: number, z: number, radius: number, strength: number): void => {
      const last = this.lastStep.get(key);
      if (last && Math.hypot(x - last.x, z - last.z) < 0.7) return;
      this.lastStep.set(key, { x, z });
      this.grass.step(x, z, radius, strength);
    };
    const p = this.player;
    if (this.state === 'playing' && !p.isCrow && (p.grounded || p.vehicle)) {
      stamp('p', p.pos.x, p.pos.z, p.vehicle ? 1.3 : 0.6, p.vehicle ? 1.6 : 1);
    }
    for (const [id, r] of this.remotes) if (!r.isCrow) stamp(`r${id}`, r.pos.x, r.pos.z, 0.6, 1);
    for (const e of enemies) stamp(`e${e.id}`, e.pos.x, e.pos.z, 0.6 * e.def.scale, 0.8);
    if (this.lastStep.size > 200) this.lastStep.clear();
  }

  // --- Per-land grade and valley fog (P3) ---------------------------------------------------
  private grade: Grade = NEUTRAL;
  private gradeZone = -1;
  private valleyT = 0;
  private valleyAt = -1e4;
  private readonly valleyCol = new THREE.Color();

  private applyGrade(u: Record<string, THREE.IUniform>, wx: { dust: number; mist: number }, sunY: number, inside: boolean): void {
    if (!u.uGrade) return;
    const gr = this.grade;
    // Softer at night, under the ink's own colour changes, and in the title's painted backdrop.
    u.uGrade.value = this.settings.lightFx ? 1 - this.palette.night * 0.5 : 0;
    u.uGradeLift.value.set(gr.lift[0], gr.lift[1], gr.lift[2]);
    u.uGradeGain.value.set(gr.gain[0], gr.gain[1], gr.gain[2]);
    u.uGradeContrast.value = gr.contrast;
    u.uGradeSat.value = gr.saturation;
    u.uValleyTop.value = this.valleyAt;
    u.uValley.value = this.settings.lightFx ? valleyStrength(gr.valley, sunY, wx.dust, inside) * (1 - wx.mist * 0.6) : 0;
    this.valleyCol.copy(this.palette.current.colors.fog).lerp(this.fxPaper.setRGB(gr.valleyTint[0], gr.valleyTint[1], gr.valleyTint[2]), 0.6);
    u.uValleyColor.value.copy(this.valleyCol);
    // Moss (or snow) and grime on this land's buildings (P4); none on low quality.
    const wt = WEATHERING[this.zone.id] ?? WEATHERING[0];
    const on = this.settings.quality !== 'low' && this.settings.quality !== 'verylow' ? 1 : 0;
    weathering.moss.value = wt.moss * on;
    weathering.grime.value = wt.grime * on;
    weathering.mossColor.value.set(wt.snow ? 0xf4f6f8 : 0x4f6b32);
  }

  private valleyTarget = 0;

  /** Ease into a new land's look, and re-survey where valley fog lies (every 2 s). */
  private updateGrade(dt: number): void {
    if (this.gradeZone !== this.zone.id) {
      this.gradeZone = this.zone.id;
      this.valleyT = 0;
      this.valleyAt = -1e4;
    }
    this.grade = mixGrade(this.grade, gradeFor(this.zone.id), 1 - Math.exp(-dt * 1.5));
    this.valleyT -= dt;
    if (this.valleyT <= 0) {
      this.valleyT = 2;
      const p = this.player.pos, hs: number[] = [];
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) hs.push(this.world.heightAt(p.x + i * 45, p.z + j * 45));
      this.valleyTarget = valleyTop(hs);
      if (this.valleyAt < -1e3) this.valleyAt = this.valleyTarget;
    }
    this.valleyAt = damp(this.valleyAt, this.valleyTarget, 0.5, dt);
  }
  private readonly fxPaper = new THREE.Color();
  private readonly fxSun = new THREE.Vector3();
  private readonly fxGold = new THREE.Color(0xffe0a3);
  private readonly fxFwd = new THREE.Vector3();

  /** Sun shafts, soft shadows, water reflections and cutscene depth of field (I9). */
  private applyLightFx(u: Record<string, THREE.IUniform>, wx: { rain: number; mist: number; dust: number; snow: number }): void {
    if (!u.uShafts) return; // the WebGPU pass does not have them yet
    const fx = lightFx(this.settings.quality, this.settings.lightFx);
    const cam = this.cam.camera;
    // Cutscenes, photo mode and the debug camera place the camera late in the frame: use its final pose.
    cam.updateMatrixWorld();
    const colors = this.palette.current.colors;
    u.uInvProj.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uViewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    const sunDir = this.sky.sunDirection;
    u.uSunDir.value.copy(sunDir);
    // Light is warm gold, not the red of the painted sun disc (just a hint of it).
    u.uSunColor.value.copy(this.fxGold).lerp(colors.sun, 0.12);
    u.uSkyTop.value.copy(colors.skyTop);
    u.uSkyBottom.value.copy(colors.skyBottom);
    // Sun shafts: where the sun sits on screen, and how clear the sky is.
    this.fxSun.copy(u.uCamPos.value).addScaledVector(sunDir, 1000).project(cam);
    cam.getWorldDirection(this.fxFwd);
    const inside = !!this.world.caveAt(this.player.pos.x, this.player.pos.y, this.player.pos.z);
    const murk = clamp(this.palette.night * 1.2 + wx.rain * 0.8 + wx.mist * 0.9 + wx.dust * 0.6 + wx.snow * 0.4 + (inside ? 1 : 0), 0, 1);
    const sunUv = { x: this.fxSun.x * 0.5 + 0.5, y: this.fxSun.y * 0.5 + 0.5 };
    u.uSunUv.value.set(sunUv.x, sunUv.y);
    u.uShafts.value = fx.shafts * shaftStrength(sunUv, this.fxFwd.dot(sunDir) > 0, sunDir.y, murk);
    u.uShaftSamples.value = fx.shaftSamples;
    u.uAO.value = fx.ao;
    u.uAOSamples.value = fx.aoSamples;
    // Water: this land's open water, unless frozen.
    const water = this.world.waterSurface();
    u.uWaterOn.value = water ? 1 : 0;
    if (water) {
      u.uWaterLevel.value = water.level;
      u.uWaterRect.value.set(water.x0, water.x1, water.z0, water.z1);
    }
    u.uReflect.value = fx.reflect;
    u.uReflectSteps.value = fx.reflectSteps;
    this.applyGrade(u, wx, sunDir.y, inside);
    // Depth of field: cutscenes only, focused on what the shot looks at.
    const dofOn = fx.dof && this.cutscene.active ? 1 : 0;
    u.uDof.value = damp(u.uDof.value, dofOn, 4, 1 / 60);
    if (this.cutscene.active) {
      const f = dofFocus(cam.position.distanceTo(this.cutscene.focusPoint));
      u.uFocus.value = f.focus;
      u.uFocusRange.value = f.range;
    }
  }
}

/** An anonymous id for photo submissions (its own, so photos never link to anything else). */
function photoId(): string {
  const KEY = 'helarrow.photoId.v1';
  try {
    let id = localStorage.getItem(KEY) ?? '';
    if (!/^[a-z0-9]{16}$/.test(id)) {
      id = newInstallId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return newInstallId();
  }
}
