import { puzzleDictionary } from './puzzle-dictionary.js';
import { puzzleAnswers } from './puzzle-words.js';

export type PromptSeed = { prompt: string; family: string; answers: string[]; familiar: Set<string>; group?: string };

const familiarWords = new Set(puzzleAnswers.map(word => word.toLowerCase()));
const words = [...puzzleDictionary].map(word => word.toLowerCase());
const alphabet = 'abcdefghijklmnopqrstuvwxyz';
const vowels = /[aeiou]/g;

export function generatedPrompts(): PromptSeed[] {
  const prompts: PromptSeed[] = [];
  const answerSets = new Set<string>();
  function add(prompt: string, family: string, answers: string[], familiar: Set<string>, group?: string) {
    if (answers.length < 18) return;
    const key = [...answers].sort().join('|');
    if (answerSets.has(key)) return;
    answerSets.add(key);
    prompts.push({ prompt, family, answers, familiar, group });
  }

  for (const letter of alphabet) {
    const upper = letter.toUpperCase();
    for (const other of alphabet) {
      const also = other.toUpperCase();
      if (other !== letter) {
        add(`Give a five-letter word that starts with ${upper} and contains ${also}.`, 'Words', words.filter(w => w[0] === letter && w.includes(other)), familiarWords, 'word-start-contains');
        add(`Give a five-letter word that ends in ${upper} and contains ${also}.`, 'Words', words.filter(w => w[4] === letter && w.includes(other)), familiarWords, 'word-end-contains');
      }
      add(`Give a five-letter word that starts with ${upper} and ends in ${also}.`, 'Words', words.filter(w => w[0] === letter && w[4] === other), familiarWords, 'word-start-end');
    }
    for (const count of [1, 2, 3]) {
      add(`Give a five-letter word containing ${upper} and exactly ${count} vowel ${count === 1 ? 'letter' : 'letters'} (A, E, I, O, U).`, 'Words', words.filter(w => w.includes(letter) && w.match(vowels)?.length === count), familiarWords, 'word-vowels');
    }
    add(`Give a five-letter word containing ${upper} with a repeated letter.`, 'Words', words.filter(w => w.includes(letter) && new Set(w).size < 5), familiarWords, 'word-repeats');
  }

  const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
  const countryCodes = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
  const countries = countryCodes.map(code => ({ label: displayNames.of(code)!, normalized: displayNames.of(code)!.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase() }));
  const familiarCountries = new Set(['United States','United Kingdom','Canada','France','Germany','Italy','Brazil','Australia','China','Japan','India','Mexico','Spain','Russia']);
  for (const letter of alphabet) {
    const upper = letter.toUpperCase();
    add(`Name a country whose English name contains the letter ${upper}.`, 'Geography', countries.filter(country => country.normalized.includes(letter)).map(country=>country.label), familiarCountries);
    for (const other of alphabet) {
      if (other <= letter) continue;
      add(`Name a country whose English name contains both ${upper} and ${other.toUpperCase()}.`, 'Geography', countries.filter(country=>country.normalized.includes(letter)&&country.normalized.includes(other)).map(country=>country.label), familiarCountries, 'countries-letters');
    }
  }

  const nums = Array.from({ length: 901 }, (_, i) => i + 99);
  const familiarNumbers = new Set(nums.filter(n => n % 10 === 0 || n < 150).map(String));
  for (let a = 2; a <= 19; a++) {
    const multiples = nums.filter(n => n >= 100 && n % a === 0);
    add(`Give a three-digit multiple of ${a}.`, 'Numbers', multiples.map(String), familiarNumbers);
    for (let digit = 0; digit <= 9; digit++) {
      add(`Give a three-digit multiple of ${a} that contains the digit ${digit}.`, 'Numbers', multiples.filter(n=>String(n).includes(String(digit))).map(String), familiarNumbers, 'multiples-digit');
      if (digit < 1) continue;
      add(`Give a multiple of ${a} from ${digit * 100} to ${digit * 100 + 99}.`, 'Numbers', multiples.filter(n=>Math.floor(n / 100) === digit).map(String), familiarNumbers, 'multiples-range');
    }
  }
  for (let sum = 5; sum <= 22; sum++) {
    for (const parity of ['even','odd']) {
      add(`Give an ${parity} three-digit number whose digits add to ${sum}.`, 'Numbers', nums.filter(n=>n>=100 && n%2===Number(parity==='odd') && [...String(n)].reduce((total,d)=>total+Number(d),0)===sum).map(String), familiarNumbers, 'digits-sum');
    }
  }
  return prompts;
}
