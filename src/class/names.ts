// These lists are also checked by the server (quest_join in supabase/setup.sql).
export const WORDS = ['Brave', 'Bright', 'Calm', 'Clever', 'Happy', 'Kind', 'Lucky', 'Mighty', 'Quick', 'Sunny', 'Super', 'Swift'];
export const ANIMALS = ['Dolphin', 'Falcon', 'Fox', 'Koala', 'Lion', 'Otter', 'Owl', 'Panda', 'Penguin', 'Rabbit', 'Tiger', 'Turtle'];
/** Pictures for the secret. Never change their order: secrets are stored by position. */
export const PICTURES = ['robot', 'carrot', 'shell', 'gear', 'apple', 'pumpkin', 'crystal', 'trophy', 'planet', 'flag', 'coral', 'compass'];

export const BANDS = ['5-7', '8-10', '11-13', '14-17'] as const;
export type Band = (typeof BANDS)[number];
/** The first world of the student's age band, and those of younger bands. */
export const worldsFor = (band: Band) => [1, 3, 5, 7].slice(0, BANDS.indexOf(band) + 1);

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
export const newNickname = () => `${pick(WORDS)} ${pick(ANIMALS)} ${10 + Math.floor(Math.random() * 90)}`;
export function someNicknames(n: number) {
  const names = new Map<string, string>(); // one of each animal, so the choices differ clearly
  while (names.size < n) {
    const name = newNickname();
    names.set(name.split(' ')[1]!, name);
  }
  return [...names.values()];
}
