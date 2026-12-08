type Category = { prompt: string; answers: { label: string; points: number; keys: string[] }[] };

export function answerKey(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Editorial tiers (1, 2 and 3 points), from familiar answers to deeper picks.
const entries = [
  ['Name a chemical element whose symbol has one letter.', 'Hydrogen=H|Carbon=C|Oxygen=O|Nitrogen=N', 'Sulfur=Sulphur=S|Phosphorus=P|Fluorine=F|Iodine=I', 'Boron=B|Potassium=K|Vanadium=V|Yttrium=Y|Tungsten=W|Uranium=U'],
  ['Name a country in mainland South America.', 'Brazil|Argentina|Chile', 'Peru|Colombia|Ecuador|Venezuela', 'Bolivia|Guyana|Suriname|Paraguay|Uruguay'],
  ['Name a month with 31 days.', 'January|July|December', 'March|May', 'August|October'],
  ['Name a US state that starts with M.', 'Michigan|Minnesota|Massachusetts=Mass', 'Maryland|Missouri|Mississippi', 'Maine|Montana'],
  ['Name a country on the island of Borneo.', 'Indonesia', 'Malaysia', 'Brunei=Brunei Darussalam'],
  ['Name a country that shares a land border with mainland Germany.', 'France|Poland|Austria', 'Netherlands=The Netherlands|Switzerland|Belgium', 'Denmark|Luxembourg|Czechia=Czech Republic'],
  ['Name a planet in our solar system.', 'Earth|Mars|Jupiter', 'Mercury|Venus|Saturn', 'Uranus|Neptune'],
  ['Name a SI base unit by its full name.', 'Meter=Metre|Second|Kilogram', 'Ampere=Ampère|Kelvin', 'Mole|Candela'],
  ['Name a traditional chess piece by its type.', 'King|Queen|Pawn', 'Knight|Bishop', 'Rook=Castle'],
  ['Name a rank in a standard 52-card deck.', 'Ace=A|King=K|Queen=Q|Jack=J', 'Ten=10|Two=2|Three=3|Four=4', 'Five=5|Six=6|Seven=7|Eight=8|Nine=9'],
  ['Name a country that borders the Caspian Sea.', 'Russia|Iran', 'Kazakhstan|Azerbaijan', 'Turkmenistan'],
  ['Name one of the five Great Lakes of North America.', 'Superior=Lake Superior|Michigan=Lake Michigan', 'Erie=Lake Erie|Ontario=Lake Ontario', 'Huron=Lake Huron'],
  ['Name a bone in the human middle ear.', 'Malleus=Hammer', 'Incus=Anvil', 'Stapes=Stirrup'],
  ['Name a Canadian province.', 'Ontario|Quebec|British Columbia=BC', 'Alberta|Manitoba|Saskatchewan', 'Nova Scotia|New Brunswick|Prince Edward Island=PEI|Newfoundland and Labrador'],
  ['Name one of the original thirteen US states.', 'New York|Virginia|Massachusetts|Georgia', 'Pennsylvania|Maryland|North Carolina|South Carolina', 'Connecticut|Rhode Island|New Hampshire|New Jersey|Delaware'],
  ['Name an Australian state.', 'New South Wales=NSW|Queensland|Victoria', 'Western Australia|South Australia', 'Tasmania'],
  ['Name a country that contains a part of the Alps.', 'France|Italy|Switzerland', 'Austria|Germany', 'Slovenia|Liechtenstein|Monaco'],
  ['Name a country that the mainland equator crosses in Africa.', 'Kenya|Uganda', 'Somalia|Gabon', 'Republic of the Congo=Congo Brazzaville|Democratic Republic of the Congo=DRC=Congo Kinshasa'],
  ['Name one of Jupiter’s four Galilean moons.', 'Europa|Io', 'Ganymede', 'Callisto'],
  ['Name one of the six noble gases with atomic numbers below 100.', 'Helium|Neon', 'Argon|Krypton', 'Xenon|Radon'],
];

export const deepCategories: Category[] = entries.map(([prompt, ...tiers]) => ({
  prompt,
  answers: tiers.flatMap((tier, index) => tier.split('|').map(entry => {
    const [label, ...aliases] = entry.split('=');
    return { label, points: index + 1, keys: [label, ...aliases].map(answerKey) };
  })),
}));
