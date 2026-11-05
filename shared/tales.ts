/**
 * Tales (D5): hand-written side stories, one in each of six secret cities.
 * Each has its own small cast, a few steps that move the story on — talk to
 * someone, go somewhere, find something, fight off what turns up — a twist
 * partway through, and a choice at the end with its own outcome. Pure data
 * and rules; src/game/Tales.ts runs them.
 */
import { CITIES, ZoneId } from './terrain';
import { DEFAULT_LOOK, type PlayerLook } from './protocol';

export type TaleGoal =
  /** Talk to a member of the cast (index into `cast`). */
  | { kind: 'talk'; who: number }
  /** Go somewhere. */
  | { kind: 'reach'; at: [number, number]; radius: number; place: string }
  /** Pick something up (stand on it and press the interact key). */
  | { kind: 'find'; at: [number, number]; item: string }
  /** Yakshas turn up here; banish them all. */
  | { kind: 'ambush'; at: [number, number]; count: number; brute?: boolean }
  /** The ending: one of two ways. */
  | { kind: 'choice'; title: string; prompt: string; options: [TaleOption, TaleOption] };

export interface TaleOption {
  key: string;
  label: string;
  /** What choosing it does, in plain words. */
  effect: string;
  /** How the tale ends this way. */
  line: string;
  reward: { shards: number; item?: string };
}

export interface TaleStep {
  /** Who speaks the step's lines (index into `cast`; -1 for narration). */
  speaker: number;
  /** Said when the step begins. */
  lines: string[];
  objective: string;
  goal: TaleGoal;
}

export interface TaleCast {
  name: string;
  role: string;
  at: [number, number];
  yaw: number;
  look: PlayerLook;
  /** The step from which they are there (default: from the start). */
  from?: number;
}

export interface TaleDef {
  id: string;
  zone: ZoneId;
  title: string;
  /** One line for the journal. */
  hook: string;
  cast: TaleCast[];
  steps: TaleStep[];
}

const villager = (o: Partial<PlayerLook>): PlayerLook => ({ ...DEFAULT_LOOK, inkReactive: false, capeStyle: 'none', ...o });
/** On the city's ring street at angle `a` (0 north, π/2 east). */
const ring = (z: ZoneId, a: number, k = 0.58): [number, number] => {
  const c = CITIES[z];
  return [Math.round(c.x + Math.sin(a) * c.r * k), Math.round(c.z + Math.cos(a) * c.r * k)];
};
/** Outside the city wall at angle `a`. */
const outside = (z: ZoneId, a: number, extra = 18): [number, number] => {
  const c = CITIES[z];
  return [Math.round(c.x + Math.sin(a) * (c.r + extra)), Math.round(c.z + Math.cos(a) * (c.r + extra))];
};

export const TALES: readonly TaleDef[] = [
  {
    id: 'bell-twice', zone: ZoneId.Meadows, title: 'The Bell That Rang Twice',
    hook: 'In Ravensmoor, a bell with no rope rings twice every night.',
    cast: [
      { name: 'Mother Wren', role: 'The sexton’s widow', at: ring(ZoneId.Meadows, 0.3), yaw: 2.6, look: villager({ skin: '#e8c4a0', hair: '#9a9a9a', top: '#3a3a4a', skirt: '#2a2a33', hairStyle: 'bun', outfit: 'robe', headgear: 'hood' }) },
      { name: 'Abel Crane', role: 'Bell-founder', at: ring(ZoneId.Meadows, 2.2), yaw: 5.2, look: villager({ skin: '#d8a880', hair: '#3a2a1e', top: '#6a4a2a', legs: '#3a2a1e', hairStyle: 'short', outfit: 'pants' }) },
      { name: 'Pip', role: 'A boy who rings bells', at: outside(ZoneId.Meadows, 4.2, 20), yaw: 1.2, look: villager({ skin: '#e8c4a0', hair: '#8a5a2a', top: '#5a6a3a', legs: '#4a3a2a', hairStyle: 'short', outfit: 'pants', height: 0.78 }), from: 5 },
    ],
    steps: [
      { speaker: 0, lines: ['Every night at the third hour, the old bell rings twice. It has had no rope since my husband died.', 'The others say it is his ghost. I would like to know, before I believe them. Will you look in the old belfry outside the wall?'], objective: 'Look in the old belfry outside Ravensmoor', goal: { kind: 'reach', at: outside(ZoneId.Meadows, 4.2, 20), radius: 10, place: 'the old belfry' } },
      { speaker: -1, lines: ['No ghost. Scuffs in the dust, small ones. Half an apple. And something carved, dropped in a hurry.'], objective: 'Find what was dropped in the belfry', goal: { kind: 'find', at: outside(ZoneId.Meadows, 4.35, 23), item: 'a child’s wooden whistle' } },
      { speaker: -1, lines: ['A child’s wooden whistle, worn smooth with use. Mother Wren will know it.'], objective: 'Show the whistle to Mother Wren', goal: { kind: 'talk', who: 0 } },
      { speaker: 0, lines: ['That whistle… I carved it for my boy, Pip. He ran off the night the Yakshas came. They told me he was taken.', 'Abel the bell-founder works by the east gate. He sees everyone who comes and goes. Ask him.'], objective: 'Ask Abel Crane what he has seen', goal: { kind: 'talk', who: 1 } },
      { speaker: 1, lines: ['The boy? He comes to me for bread, most nights. Begged me not to tell.', 'He rings that bell on purpose. The Yakshas follow the sound out to the belfry instead of in through our gates. He has been keeping them off us all winter.', 'Only tonight they came early. Go — he is out there now.'], objective: 'Get to the belfry and drive off the Yakshas', goal: { kind: 'ambush', at: outside(ZoneId.Meadows, 4.2, 26), count: 6, brute: true } },
      { speaker: 2, lines: ['You came! I didn’t think anyone knew. Don’t tell my mother — she’ll make me stop.', 'Someone has to ring it. If I don’t, they come for the town.'], objective: 'Decide what becomes of Pip', goal: { kind: 'choice', title: 'The Boy in the Belfry', prompt: 'Pip clutches the bell-rope, proud and frightened. His mother has mourned him all winter. The town has been safe because of him.', options: [
        { key: 'home', label: 'Take him home', effect: 'Wren gets her son back; the bell falls silent', line: 'Mother Wren holds her son and does not let go. That night, for the first time all winter, the bell is quiet.', reward: { shards: 400, item: 'charm-sun' } },
        { key: 'watch', label: 'Make him the town’s bell-ringer', effect: 'Abel builds a proper bell on the wall; Pip keeps watch, and Wren keeps him in sight', line: 'Abel hangs a new bell on the east gate. Pip rings it every night, and his mother brings him supper at the third hour.', reward: { shards: 700 } },
      ] } },
    ],
  },
  {
    id: 'salt-ledger', zone: ZoneId.Lanka, title: 'Salt in the Ledger',
    hook: 'Galle’s harbour clerk swears someone is stealing the salt.',
    cast: [
      { name: 'Mr Ondaatje', role: 'Harbour clerk', at: ring(ZoneId.Lanka, 1.4), yaw: 4.6, look: villager({ skin: '#a8724a', hair: '#1e1e1e', top: '#e8e2d0', legs: '#3a3a4a', hairStyle: 'short', outfit: 'pants' }) },
      { name: 'Mala', role: 'The ropemaker’s daughter', at: ring(ZoneId.Lanka, 4.0), yaw: 0.8, look: villager({ skin: '#8a5a3a', hair: '#1e1e1e', top: '#c8402a', skirt: '#e0a82e', hairStyle: 'long', outfit: 'skirt' }) },
      { name: 'Aunty Sita', role: 'Keeps the lighthouse quarter fed', at: ring(ZoneId.Lanka, 5.4, 0.4), yaw: 2.0, look: villager({ skin: '#9a6a44', hair: '#d0d0d0', top: '#2a6a5a', skirt: '#e8e2d0', hairStyle: 'bun', outfit: 'skirt' }), from: 3 },
    ],
    steps: [
      { speaker: 0, lines: ['Thirty sacks of salt came off the Trincomalee boat. Twenty-four reached the warehouse. Every week, six sacks — gone.', 'The ropemaker’s girl, Mala, works the night docks. If anyone saw the thief, she did.'], objective: 'Ask Mala about the night docks', goal: { kind: 'talk', who: 1 } },
      { speaker: 1, lines: ['I see a cart, every week, after the lamps go out. It goes to the old customs shed by the water, not the warehouse.', 'I never said anything. Mr Ondaatje signs for every sack, so I thought it was his business.'], objective: 'Search the old customs shed', goal: { kind: 'find', at: outside(ZoneId.Lanka, 2.6, 8), item: 'a second ledger, in Mr Ondaatje’s hand' } },
      { speaker: -1, lines: ['A second ledger, in the clerk’s own neat hand. Six sacks a week — to “the lighthouse quarter, for the families of the drowned”.', 'The thief wrote down every sack he stole.'], objective: 'Follow the salt to the lighthouse quarter', goal: { kind: 'reach', at: ring(ZoneId.Lanka, 5.4, 0.4), radius: 9, place: 'the lighthouse quarter' } },
      { speaker: 2, lines: ['You found his book, then. He brings us salt to cure the fish — it is all the widows here have to sell since the boats went down.', 'The Yakshas have found the shed too. Listen — they are on the road now, after the last sacks.'], objective: 'Drive the Yakshas off the salt road', goal: { kind: 'ambush', at: outside(ZoneId.Lanka, 2.6, 12), count: 6 } },
      { speaker: -1, lines: ['The salt road is clear. Mr Ondaatje will want to know what you found.'], objective: 'Go back to Mr Ondaatje', goal: { kind: 'talk', who: 0 } },
      { speaker: 0, lines: ['So now you know. I stole the King’s salt to feed fishermen’s widows. I would do it again.', 'The harbour master will ask you what you found. Tell him whatever you think is right.'], objective: 'Decide what to tell the harbour master', goal: { kind: 'choice', title: 'The Second Ledger', prompt: 'The ledger proves Mr Ondaatje stole from the harbour for years — and that every sack went to the widows of the lighthouse quarter.', options: [
        { key: 'report', label: 'Hand over the ledger', effect: 'The law is kept; the harbour pays you a finder’s fee, and the quarter goes hungry', line: 'Mr Ondaatje loses his post. The harbour master thanks you, and the fish-curing fires in the lighthouse quarter go out one by one.', reward: { shards: 800 } },
        { key: 'burn', label: 'Burn the ledger', effect: 'The salt keeps flowing to the widows; the quarter remembers you', line: 'The second ledger curls up in the lamp flame. Next week, six sacks go missing, and the lighthouse quarter smells of curing fish again.', reward: { shards: 350, item: 'charm-lotus' } },
      ] } },
    ],
  },
  {
    id: 'fox-wedding', zone: ZoneId.Yamato, title: 'The Fox’s Wedding',
    hook: 'In Kyōhana, a lantern-maker’s daughter is promised to a fox.',
    cast: [
      { name: 'Old Kanbei', role: 'Lantern-maker', at: ring(ZoneId.Yamato, 0.9), yaw: 3.9, look: villager({ skin: '#e2c098', hair: '#a8a8a8', top: '#3a4a6a', legs: '#2a2a33', hairStyle: 'bun', outfit: 'robe' }) },
      { name: 'Oharu', role: 'His daughter', at: ring(ZoneId.Yamato, 3.3), yaw: 0.2, look: villager({ skin: '#ecd0b0', hair: '#1e1e1e', top: '#c8506a', skirt: '#e8c8d0', hairStyle: 'long', outfit: 'robe' }) },
      { name: 'Kurozuka', role: 'A ronin in a fox mask', at: outside(ZoneId.Yamato, 5.6, 22), yaw: 2.5, look: villager({ skin: '#e2c098', hair: '#1e1e1e', top: '#2a2a2a', legs: '#1e1e1e', hairStyle: 'ponytail', outfit: 'pants' }), from: 2 },
    ],
    steps: [
      { speaker: 0, lines: ['Three nights now, fox-fire on the hill, and a voice at Oharu’s window. It says she is promised to the fox, and on the full moon it will come for its bride.', 'I am an old man. I cannot fight a fox. Talk to her — she will not talk to me.'], objective: 'Talk to Oharu', goal: { kind: 'talk', who: 1 } },
      { speaker: 1, lines: ['My father wants me married to the magistrate’s new clerk. A man in a red sash who smiles too much.', 'The fox… asked me not to marry him. It left me this, the first night. Follow the lights to the hill shrine — that is where it waits.'], objective: 'Follow the fox-fire to the hill shrine', goal: { kind: 'reach', at: outside(ZoneId.Yamato, 5.6, 22), radius: 10, place: 'the hill shrine' } },
      { speaker: 2, lines: ['You are not the clerk. Good. Then hear me.', 'The man in the red sash is the Red Quill’s. He means to marry into the lantern-maker’s house and use its lanterns to light the Quill’s way into the city.', 'I wear the mask so no one listens to a disgraced ronin. His men are coming for me now — stand with me.'], objective: 'Fight off the Red Quill’s men at the shrine', goal: { kind: 'ambush', at: outside(ZoneId.Yamato, 5.6, 26), count: 7, brute: true } },
      { speaker: 2, lines: ['They will try again. Unless the wedding never happens.', 'Tell her father the truth, or let the fox take its bride — and get her out of the city tonight. Either way it is yours to decide.'], objective: 'Decide how to end the fox’s wedding', goal: { kind: 'choice', title: 'The Fox’s Bride', prompt: 'The clerk is the Red Quill’s man. Kurozuka, the “fox”, wants Oharu safe. Old Kanbei only wants his daughter married well.', options: [
        { key: 'truth', label: 'Tell Kanbei the truth', effect: 'The clerk is unmasked and driven out; Oharu stays home, free to choose', line: 'Old Kanbei throws the clerk’s gifts into the street. Oharu laughs for the first time in a month.', reward: { shards: 500 } },
        { key: 'fox', label: 'Let the fox take its bride', effect: 'Oharu and Kurozuka leave the city by night, as the old tale says', line: 'On the full moon a line of fox-fire walks down the hill and away. In Kyōhana they say the fox took its bride, and they say it fondly.', reward: { shards: 400, item: 'charm-kyo' } },
      ] } },
    ],
  },
  {
    id: 'exam-thief', zone: ZoneId.Joseon, title: 'The Examination Thief',
    hook: 'In Hanyang, a scholar’s examination essay has been stolen.',
    cast: [
      { name: 'Scholar Yun', role: 'Sitting the civil examination', at: ring(ZoneId.Joseon, 2.0), yaw: 5.0, look: villager({ skin: '#ecd0b0', hair: '#1e1e1e', top: '#e8e8f0', legs: '#3a4a6a', hairStyle: 'bun', outfit: 'robe' }) },
      { name: 'Madam Kang', role: 'The inn’s keeper', at: ring(ZoneId.Joseon, 4.4), yaw: 1.4, look: villager({ skin: '#e2c098', hair: '#2a2a2a', top: '#6a2a3a', skirt: '#d8c8a0', hairStyle: 'bun', outfit: 'skirt' }) },
      { name: 'Master Yun', role: 'The scholar’s father', at: ring(ZoneId.Joseon, 0.2, 0.35), yaw: 3.0, look: villager({ skin: '#e2c098', hair: '#b8b8b8', top: '#3a3a2a', legs: '#2a2a22', hairStyle: 'bun', outfit: 'robe' }), from: 3 },
    ],
    steps: [
      { speaker: 0, lines: ['Ten years of study, and my essay — the one I am to copy out before the examiners — is gone from my room at the inn.', 'Without it I cannot sit tomorrow. Madam Kang keeps the inn. She will know who came and went.'], objective: 'Ask Madam Kang who came to the inn', goal: { kind: 'talk', who: 1 } },
      { speaker: 1, lines: ['Nobody strange. Only a dokkaebi-scare in the night — the guests ran out into the yard, and the rooms stood open.', 'Funny thing. The goblin dropped this by the well.'], objective: 'Search the well behind the inn', goal: { kind: 'find', at: ring(ZoneId.Joseon, 4.6, 0.7), item: 'a goblin mask, made of painted paper' } },
      { speaker: -1, lines: ['Paper and paste. Not a dokkaebi at all — someone in a mask, to empty the inn. The paint is still wet. It smells of the ink they sell in the scholar’s own village.'], objective: 'Find out who came from Yun’s village', goal: { kind: 'reach', at: ring(ZoneId.Joseon, 0.2, 0.35), radius: 8, place: 'the old pavilion' } },
      { speaker: 2, lines: ['Yes. I took it. He is my only son. If he passes, the court takes him, and I never see him again.', 'The real goblins took my lantern from me on the road here, and my nerve with it. Help me past them to the pavilion and I will tell you where the essay is.'], objective: 'Clear the Yakshas from the pavilion road', goal: { kind: 'ambush', at: ring(ZoneId.Joseon, 0.2, 0.35), count: 6 } },
      { speaker: 2, lines: ['The essay is here, in my sleeve. Give it to him or burn it — I cannot do either.'], objective: 'Decide what to do with the essay', goal: { kind: 'choice', title: 'A Father’s Theft', prompt: 'Master Yun stole his son’s essay so the court would not take him away. The examination is at dawn.', options: [
        { key: 'return', label: 'Give the scholar his essay', effect: 'Yun sits the examination and passes; his father sees him off to court', line: 'At dawn Scholar Yun walks into the examination hall. His father waits at the gate all day, and is first to bow to the new official.', reward: { shards: 650 } },
        { key: 'talk', label: 'Bring father and son together first', effect: 'They talk it through; Yun sits the exam next year, and comes home between', line: 'They talk until the lamps burn down. Yun misses the examination, and does not seem to mind. Next year he will go, and come home at every festival.', reward: { shards: 400, item: 'charm-lotus' } },
      ] } },
    ],
  },
  {
    id: 'two-wells', zone: ZoneId.SilkRoad, title: 'Two Wells',
    hook: 'In Marakanda, two caravans are ready to fight over one good well.',
    cast: [
      { name: 'Caravan Master Davron', role: 'Leads the silk caravan', at: ring(ZoneId.SilkRoad, 1.0), yaw: 4.2, look: villager({ skin: '#c89a6a', hair: '#2a1e1e', top: '#3a5a8a', legs: '#5a3a2a', hairStyle: 'short', outfit: 'robe', headgear: 'hood' }) },
      { name: 'Zarina', role: 'Leads the salt caravan', at: ring(ZoneId.SilkRoad, 4.1), yaw: 1.0, look: villager({ skin: '#b8865a', hair: '#1e1e1e', top: '#8a2a4a', skirt: '#e0c890', hairStyle: 'twin', outfit: 'skirt' }) },
      { name: 'Old Bekzod', role: 'Keeper of the cisterns', at: outside(ZoneId.SilkRoad, 2.6, 14), yaw: 5.0, look: villager({ skin: '#b8865a', hair: '#e0e0e0', top: '#e8e2d0', legs: '#8a7a6a', hairStyle: 'short', outfit: 'robe' }), from: 2 },
    ],
    steps: [
      { speaker: 0, lines: ['The north well has gone bitter. Two of my camels are sick from it. The south well is sweet — and the salt caravan claims it.', 'Zarina will not share. Talk sense into her, archer, or there will be knives at dawn.'], objective: 'Talk to Zarina of the salt caravan', goal: { kind: 'talk', who: 1 } },
      { speaker: 1, lines: ['Share? His men fouled the north well themselves, to drive us off the south one. Everyone says so.', 'Ask the cistern keeper, old Bekzod. He sees everything that goes down a well.'], objective: 'Find the cistern keeper outside the walls', goal: { kind: 'reach', at: outside(ZoneId.SilkRoad, 2.6, 14), radius: 9, place: 'the cisterns' } },
      { speaker: 2, lines: ['Nobody fouled it. Something lives in the north cistern now — a ghul, drinking from below and spitting back what it does not want.', 'And it is thirsty again. It is climbing out. Here it comes — and it has brought friends.'], objective: 'Banish the ghuls at the cisterns', goal: { kind: 'ambush', at: outside(ZoneId.SilkRoad, 2.6, 18), count: 7, brute: true } },
      { speaker: 2, lines: ['The north well will run sweet again in a week, once the sand settles. Until then there is one good well, and two caravans.', 'They will listen to you now. You decide how it is shared.'], objective: 'Decide how the south well is shared', goal: { kind: 'choice', title: 'One Well, Two Caravans', prompt: 'Neither caravan fouled the north well — a ghul did, and you banished it. For a week there is only the south well.', options: [
        { key: 'share', label: 'Share it, turn and turn about', effect: 'Both caravans water at dawn and dusk; the roads stay friendly', line: 'At dawn the salt camels drink, at dusk the silk camels. By the end of the week Davron and Zarina are trading jokes and tea.', reward: { shards: 500 } },
        { key: 'first', label: 'Whoever brings the north well back drinks first', effect: 'Both crews dig out the north cistern together; the work goes fast', line: 'Both crews dig side by side to win the south well. They finish in three days, and drink from both wells together.', reward: { shards: 600 } },
      ] } },
    ],
  },
  {
    id: 'faceless-mask', zone: ZoneId.Kandy, title: 'The Mask Without a Face',
    hook: 'In Senkadagala, a master carver’s finest mask has vanished.',
    cast: [
      { name: 'Master Gunasena', role: 'Mask carver', at: ring(ZoneId.Kandy, 0.6), yaw: 3.6, look: villager({ skin: '#8a5a3a', hair: '#b8b8b8', top: '#e8e2d0', legs: '#e8e2d0', hairStyle: 'short', outfit: 'robe' }) },
      { name: 'Little Sunil', role: 'His apprentice', at: outside(ZoneId.Kandy, 3.0, 17), yaw: 0.0, look: villager({ skin: '#8a5a3a', hair: '#1e1e1e', top: '#e0a82e', legs: '#c8402a', hairStyle: 'short', outfit: 'pants', height: 0.85 }), from: 3 },
      { name: 'Dancer Ranjani', role: 'Leads the ves dancers', at: ring(ZoneId.Kandy, 4.9), yaw: 1.7, look: villager({ skin: '#9a6a44', hair: '#1e1e1e', top: '#c8202a', skirt: '#e8c040', hairStyle: 'bun', outfit: 'skirt' }) },
    ],
    steps: [
      { speaker: 0, lines: ['The Naga Raksha mask — forty days of carving, and I left its face unpainted for the perahera tomorrow. Now it is gone.', 'Without it the procession has no demon to dance, and no demon means no blessing. Ask the dancers; they wanted it more than anyone.'], objective: 'Ask Dancer Ranjani about the mask', goal: { kind: 'talk', who: 2 } },
      { speaker: 2, lines: ['We wanted it, yes — but we would never steal from Gunasena. His apprentice was here last night, though. Little Sunil. Asking how the steps go.', 'He went off toward the old dancing ground by the river with a sack on his back.'], objective: 'Go to the old dancing ground', goal: { kind: 'reach', at: outside(ZoneId.Kandy, 3.1, 16), radius: 10, place: 'the old dancing ground' } },
      { speaker: -1, lines: ['Footprints in the dust, going round and round in the shape of the ves steps. Bits of red and gold paint. Someone has been practising, alone, for hours.'], objective: 'Find what was left on the dancing ground', goal: { kind: 'find', at: outside(ZoneId.Kandy, 3.2, 19), item: 'a brush, still wet with gold paint' } },
      { speaker: 1, lines: ['I painted its face. I am sorry. I only wanted to dance it once, before the procession — to know what it feels like.', 'But the Yakshas heard the drums and followed me here. Please — they are all around.'], objective: 'Protect Sunil at the dancing ground', goal: { kind: 'ambush', at: outside(ZoneId.Kandy, 3.1, 20), count: 6 } },
      { speaker: -1, lines: ['The drums fall quiet. Sunil holds the mask out to you with both hands. Gunasena should hear this from you.'], objective: 'Take the mask back to Master Gunasena', goal: { kind: 'talk', who: 0 } },
      { speaker: 0, lines: ['He painted it. And… it is the best face that mask could have had. Better than mine would have been.', 'What do I do with a boy who steals, and does it this well?'], objective: 'Help Gunasena decide', goal: { kind: 'choice', title: 'The Painted Face', prompt: 'Sunil stole the mask to dance it — and painted its face better than his master could. The perahera is tomorrow.', options: [
        { key: 'dance', label: 'Let Sunil dance it in the perahera', effect: 'The boy dances the demon; Gunasena takes him on as a true carver', line: 'In the perahera a small Naga Raksha dances so fiercely that the crowd falls silent. Gunasena carves Sunil’s name inside the mask.', reward: { shards: 450, item: 'charm-sun' } },
        { key: 'carve', label: 'Have Sunil carve his own mask', effect: 'Ranjani dances the Naga Raksha; Sunil starts a mask of his own, for next year', line: 'Ranjani dances the demon with Sunil’s face on it. Next to Gunasena’s bench, a new block of kaduru wood waits for the boy.', reward: { shards: 600 } },
      ] } },
    ],
  },
];

export function taleById(id: string): TaleDef | null {
  return TALES.find((t) => t.id === id) ?? null;
}

/** A tale's progress: the step reached (steps.length when told), banishes for an ambush, and the ending chosen. */
export interface TaleProgress {
  step: number;
  count: number;
  ending?: string;
}

/** Keep only known tales with sane progress. */
export function parseTales(raw: unknown): Record<string, TaleProgress> {
  const out: Record<string, TaleProgress> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const t = taleById(id);
    if (!t || !v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const step = typeof o.step === 'number' && Number.isInteger(o.step) ? Math.max(0, Math.min(t.steps.length, o.step)) : 0;
    const count = typeof o.count === 'number' && o.count >= 0 ? Math.floor(o.count) : 0;
    const ending = typeof o.ending === 'string' && t.steps.some((s) => s.goal.kind === 'choice' && s.goal.options.some((x) => x.key === o.ending)) ? o.ending : undefined;
    out[id] = ending ? { step, count, ending } : { step, count };
  }
  return out;
}

/** Whether a cast member stands in the world at a step. */
export function castVisible(c: TaleCast, step: number, told: boolean): boolean {
  return told ? c.from === undefined : step >= (c.from ?? 0);
}
