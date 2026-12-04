import { addStrings, lang } from './i18n';

/** Neon Drift's words. Importing this file adds them. */
addStrings({
  en: {
    'race.howto': 'W or ↑ to go, S or ↓ to brake, A and D to steer. Slide through corners to fill the boost, Space to fire it. Three laps.',
    'race.keys': 'WASD / arrows · Space boost',
    'race.leave': 'Esc to leave',
    'race.lap': 'Lap',
    'race.pos': 'Place',
    'race.time': 'Time',
    'race.boost': 'Boost',
    'race.final': 'Final lap',
    'race.finished': 'Finished',
    'race.ends': 'Race ends in {s}',
    'race.dnf': 'DNF',
    'race.where': 'Arcade · the square',
    'race.watching': 'Watching',
  },
  ru: {
    'race.howto': 'W или ↑ — газ, S или ↓ — тормоз, A и D — руль. Проходите повороты заносом, чтобы копить ускорение, пробел — включить его. Три круга.',
    'race.keys': 'WASD / стрелки · пробел — ускорение',
    'race.leave': 'Esc — выйти',
    'race.lap': 'Круг',
    'race.pos': 'Место',
    'race.time': 'Время',
    'race.boost': 'Ускорение',
    'race.final': 'Последний круг',
    'race.finished': 'Финиш',
    'race.ends': 'Гонка закончится через {s}',
    'race.dnf': 'сход',
    'race.where': 'Аркада · площадь',
    'race.watching': 'Зритель',
  },
});

/** A place in a race: 1st, 2nd; 1-е, 2-е. */
export function ordinal(n: number): string {
  if (lang() === 'ru') return `${n}-е`;
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${tail}`;
}

/** Tenths of a second as 1:23.4. */
export function lapTime(tenths: number): string {
  const total = Math.max(0, Math.round(tenths));
  const m = Math.floor(total / 600);
  const s = Math.floor((total % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${total % 10}`;
}
