import { deepWords } from './deep-dictionary.js';
import { deepCities } from './deep-cities.js';
import { puzzleAnswers } from './puzzle-words.js';
import { answerKey } from './deep-matching.js';

export type PromptSeed = { prompt: string; family: string; answers: string[]; familiar: Set<string>; limited?: boolean };

export function generatedPrompts(): PromptSeed[] {
  const prompts: PromptSeed[] = [];
  const signatures = new Set<string>();
  function add(prompt: string, family: string, answers: string[], familiar: Set<string>, limited = false) {
    if (answers.length < (limited ? 18 : 1000)) return;
    // Each input is already sorted or follows a fixed order. Hash the membership without retaining another copy of the list.
    let hash = 2166136261;
    // Millions of letters pass through here at every server start, so this counts instead of iterating the strings.
    for (const answer of answers) {
      for (let i = 0; i < answer.length; i++) hash = Math.imul(hash ^ answer.charCodeAt(i), 16777619);
      hash = Math.imul(hash ^ 124, 16777619);
    }
    const signature = `${family}:${answers.length}:${hash}`;
    if (signatures.has(signature)) return;
    signatures.add(signature);
    prompts.push({ prompt, family, answers, familiar, limited });
  }

  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  const familiarWords = new Set(puzzleAnswers.map(word => word.toLowerCase()));
  const letterBit = (letter: string) => 1 << (letter.charCodeAt(0) - 97);
  const indexed = deepWords.map(word => ({ word, letters: [...word].reduce((mask, letter) => mask | letterBit(letter), 0) }));
  for (const letter of alphabet) {
    const uppercase = letter.toUpperCase();
    const bit = letterBit(letter);
    const containing = indexed.filter(entry => entry.letters & bit);
    const starting = containing.filter(({word}) => word.startsWith(letter));
    const ending = containing.filter(({word}) => word.endsWith(letter));
    for (const [min, max] of [[3,7],[5,9],[7,11],[9,14]]) {
      for (const [condition, pool] of [['starts with',starting],['ends with',ending],['contains',containing]] as const) {
        add(`Name an English word of ${min} to ${max} letters that ${condition} ${uppercase}.`, 'Words', pool.filter(({word}) => word.length >= min && word.length <= max).map(({word}) => word), familiarWords);
      }
    }
    for (const other of alphabet) {
      if (letter === other) continue;
      const second = other.toUpperCase();
      const flag = letterBit(other);
      if (other > letter) add(`Name an English word containing both ${uppercase} and ${second}.`, 'Words', containing.filter(entry => entry.letters & flag).map(({word}) => word), familiarWords);
      add(`Name an English word starting with ${uppercase} that also contains ${second}.`, 'Words', starting.filter(entry => entry.letters & flag).map(({word}) => word), familiarWords);
      add(`Name an English word ending in ${uppercase} that also contains ${second}.`, 'Words', ending.filter(entry => entry.letters & flag).map(({word}) => word), familiarWords);
    }
  }

  const famousCities = new Set(['London','Paris','Tokyo','New York City','Rome','Sydney','Toronto','Cairo','Dubai','Madrid','Berlin','Chicago','Boston']);
  const cities = deepCities.map(label => ({label, key: answerKey(label)}));
  for (const letter of alphabet) {
    const uppercase = letter.toUpperCase();
    const containing = cities.filter(city => city.key.includes(letter));
    add(`Name a city with ${uppercase} in its name.`, 'Cities', containing.map(city => city.label), famousCities);
    for (const other of alphabet) {
      if (other <= letter) continue;
      add(`Name a city whose name contains both ${uppercase} and ${other.toUpperCase()}.`, 'Cities', containing.filter(city => city.key.includes(other)).map(city => city.label), famousCities);
    }
  }

  const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
  const countryCodes = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
  const countries = countryCodes.map(code => ({ label: displayNames.of(code)!, normalized: displayNames.of(code)!.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase() }));
  const familiarCountries = new Set(['United States','United Kingdom','Canada','France','Germany','Italy','Brazil','Australia','China','Japan','India','Mexico','Spain','Russia']);
  for (const letter of alphabet) {
    const upper = letter.toUpperCase();
    add(`Name a country whose English name contains the letter ${upper}.`, 'Geography', countries.filter(country => country.normalized.includes(letter)).map(country=>country.label), familiarCountries, true);
    for (const other of alphabet) {
      if (other <= letter) continue;
      add(`Name a country whose English name contains both ${upper} and ${other.toUpperCase()}.`, 'Geography', countries.filter(country=>country.normalized.includes(letter)&&country.normalized.includes(other)).map(country=>country.label), familiarCountries, true);
    }
  }

  const nums = Array.from({ length: 99000 }, (_, i) => i + 1000);
  const familiarNumbers = new Set(nums.filter(n => n % 100 === 0).map(String));
  for (let divisor = 2; divisor <= 24; divisor++) {
    const multiples = nums.filter(n => n % divisor === 0).map(String);
    for (const digit of '0123456789') {
      add(`Give a multiple of ${divisor} between 1,000 and 99,999 that contains the digit ${digit}.`, 'Numbers', multiples.filter(n => n.includes(digit)), familiarNumbers);
    }
  }
  return prompts;
}
