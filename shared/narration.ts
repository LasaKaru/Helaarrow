/**
 * The title intro's narration (J7, V1): the Scribe speaks each caption over
 * its shot, then the tagline as the title slams in. Shared by the intro and
 * the voice script, so every caption has a recorded line.
 */
export const INTRO_NARRATION = [
  'Long ago, the scribes of Hela drew the world in ink.',
  'Then the Yakshas woke, and the colour bled out of the land.',
  'From the Lion Rock of Sigiriya…',
  '…to the Nine Arches of Ella, every banner fell red.',
  'Even the wonders of the far world fell silent.',
  'Across the eastern sea, the shrine lanterns guttered out…',
  '…the jungle swallowed the temple-mountains…',
  '…and in Ravana’s kingdom, something old stirred.',
  'They came for the last banner.',
  'But one archer still carries the Blue Banner.',
] as const;

export const TAGLINE = 'Draw the line. Loose the arrow. Become the crow.';

/**
 * The ending (END): the Scribe tells what became of each land once the
 * Erasure fell, over a last tour of the world, then closes the scroll.
 * Shared by the ending and the voice script, so every line has a take.
 */
export const ENDING_NARRATION = [
  'The white tore like paper, and every colour it had swallowed came home.',
  'On the Lion Rock, the sun rose red and gold, and no banner fell.',
  'In Yamato, the lanterns were lit again, one by one.',
  'The temple-mountains woke, and the stone faces smiled at the morning.',
  'Around the abbey on the sea, the tide came in the way it always had.',
  'Along the Nile, the reeds stood green, and the scales of the heart were still.',
  'And on every shore, the fishing boats came home in colour.',
  'At the keep in the Bone Meadows, every land you painted back came to the feast.',
  'The archer unstrung the bow, and listened, for the first time in a long while, to the quiet.',
  'Here ends the scroll of Hela. But ink never dries.',
] as const;

/** After the credits: the hook into New Game+. */
export const ENDING_CODA = 'Somewhere, on a clean white page, a new line is waiting to be drawn.';
