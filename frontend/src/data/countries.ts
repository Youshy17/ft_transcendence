// The nations a player can pick as their nationality: the sovereign states, England, Scotland, Wales and Northern
// Ireland (they play football apart), and the territories that have their own football team. The profile stores the
// name as written here (user-service keeps free text, up to 100 characters).

export type Country = { code: string; name: string; demonym: string; aliases: string[] };

// code | name | nationality word | other names people type
const RAW = `AF|Afghanistan|Afghan
AL|Albania|Albanian
DZ|Algeria|Algerian
AS|American Samoa|American Samoan
AD|Andorra|Andorran
AO|Angola|Angolan
AI|Anguilla|Anguillan
AG|Antigua and Barbuda|Antiguan|Barbudan
AR|Argentina|Argentine|Argentinian
AM|Armenia|Armenian
AW|Aruba|Aruban
AU|Australia|Australian|Aussie
AT|Austria|Austrian
AZ|Azerbaijan|Azerbaijani|Azeri
BS|Bahamas|Bahamian
BH|Bahrain|Bahraini
BD|Bangladesh|Bangladeshi
BB|Barbados|Barbadian|Bajan
BY|Belarus|Belarusian
BE|Belgium|Belgian
BZ|Belize|Belizean
BJ|Benin|Beninese
BM|Bermuda|Bermudian
BT|Bhutan|Bhutanese
BO|Bolivia|Bolivian
BA|Bosnia and Herzegovina|Bosnian|Herzegovinian,Bosnia
BW|Botswana|Motswana|Botswanan
BR|Brazil|Brazilian|Brasil
VG|British Virgin Islands|British Virgin Islander|BVI
BN|Brunei|Bruneian
BG|Bulgaria|Bulgarian
BF|Burkina Faso|Burkinabe
BI|Burundi|Burundian
CV|Cape Verde|Cape Verdean|Cabo Verde
KH|Cambodia|Cambodian|Khmer
CM|Cameroon|Cameroonian
CA|Canada|Canadian
KY|Cayman Islands|Caymanian
CF|Central African Republic|Central African|CAR
TD|Chad|Chadian
CL|Chile|Chilean
CN|China|Chinese|PRC
CO|Colombia|Colombian
KM|Comoros|Comorian
CG|Congo|Congolese|Republic of the Congo,Congo-Brazzaville
CK|Cook Islands|Cook Islander
CR|Costa Rica|Costa Rican
CI|Côte d’Ivoire|Ivorian|Ivory Coast,Cote d'Ivoire
HR|Croatia|Croatian|Croat,Hrvatska
CU|Cuba|Cuban
CW|Curaçao|Curaçaoan|Curacao
CY|Cyprus|Cypriot
CZ|Czechia|Czech|Czech Republic
CD|DR Congo|Congolese|Democratic Republic of the Congo,Congo-Kinshasa,DRC,Zaire
DK|Denmark|Danish|Dane
DJ|Djibouti|Djiboutian
DM|Dominica|Dominican
DO|Dominican Republic|Dominican
EC|Ecuador|Ecuadorian
EG|Egypt|Egyptian
SV|El Salvador|Salvadoran
GB-ENG|England|English
GQ|Equatorial Guinea|Equatoguinean
ER|Eritrea|Eritrean
EE|Estonia|Estonian
SZ|Eswatini|Swazi|Swaziland
ET|Ethiopia|Ethiopian
FO|Faroe Islands|Faroese
FJ|Fiji|Fijian
FI|Finland|Finnish|Finn
FR|France|French
PF|French Polynesia|French Polynesian|Tahiti,Tahitian
GA|Gabon|Gabonese
GM|Gambia|Gambian
GE|Georgia|Georgian
DE|Germany|German|Deutschland
GH|Ghana|Ghanaian
GI|Gibraltar|Gibraltarian
GR|Greece|Greek|Hellas
GD|Grenada|Grenadian
GU|Guam|Guamanian
GT|Guatemala|Guatemalan
GN|Guinea|Guinean
GW|Guinea-Bissau|Bissau-Guinean
GY|Guyana|Guyanese
HT|Haiti|Haitian
HN|Honduras|Honduran
HK|Hong Kong|Hongkonger
HU|Hungary|Hungarian|Magyar
IS|Iceland|Icelandic|Icelander
IN|India|Indian|Bharat
ID|Indonesia|Indonesian
IR|Iran|Iranian|Persian
IQ|Iraq|Iraqi
IE|Ireland|Irish|Republic of Ireland,Eire
IL|Israel|Israeli
IT|Italy|Italian|Italia
JM|Jamaica|Jamaican
JP|Japan|Japanese|Nippon
JO|Jordan|Jordanian
KZ|Kazakhstan|Kazakh|Kazakhstani
KE|Kenya|Kenyan
KI|Kiribati|I-Kiribati
XK|Kosovo|Kosovar|Kosovan
KW|Kuwait|Kuwaiti
KG|Kyrgyzstan|Kyrgyz
LA|Laos|Lao|Laotian
LV|Latvia|Latvian
LB|Lebanon|Lebanese
LS|Lesotho|Basotho|Mosotho
LR|Liberia|Liberian
LY|Libya|Libyan
LI|Liechtenstein|Liechtensteiner
LT|Lithuania|Lithuanian
LU|Luxembourg|Luxembourgish|Luxembourger
MO|Macau|Macanese|Macao
MG|Madagascar|Malagasy
MW|Malawi|Malawian
MY|Malaysia|Malaysian
MV|Maldives|Maldivian
ML|Mali|Malian
MT|Malta|Maltese
MH|Marshall Islands|Marshallese
MR|Mauritania|Mauritanian
MU|Mauritius|Mauritian
MX|Mexico|Mexican|México
FM|Micronesia|Micronesian
MD|Moldova|Moldovan
MC|Monaco|Monegasque|Monacan
MN|Mongolia|Mongolian
ME|Montenegro|Montenegrin
MS|Montserrat|Montserratian
MA|Morocco|Moroccan|Maroc,Marocain
MZ|Mozambique|Mozambican
MM|Myanmar|Burmese|Burma
NA|Namibia|Namibian
NR|Nauru|Nauruan
NP|Nepal|Nepalese|Nepali
NL|Netherlands|Dutch|Holland,Nederland
NC|New Caledonia|New Caledonian
NZ|New Zealand|New Zealander|Kiwi,Aotearoa
NI|Nicaragua|Nicaraguan
NE|Niger|Nigerien
NG|Nigeria|Nigerian
KP|North Korea|North Korean|DPRK
MK|North Macedonia|Macedonian|Macedonia
GB-NIR|Northern Ireland|Northern Irish
NO|Norway|Norwegian|Norge
OM|Oman|Omani
PK|Pakistan|Pakistani
PW|Palau|Palauan
PS|Palestine|Palestinian
PA|Panama|Panamanian
PG|Papua New Guinea|Papua New Guinean|PNG
PY|Paraguay|Paraguayan
PE|Peru|Peruvian
PH|Philippines|Filipino|Philippine,Pinoy
PL|Poland|Polish|Pole,Polska
PT|Portugal|Portuguese
PR|Puerto Rico|Puerto Rican
QA|Qatar|Qatari
RO|Romania|Romanian
RU|Russia|Russian
RW|Rwanda|Rwandan
KN|Saint Kitts and Nevis|Kittitian|Nevisian,St Kitts
LC|Saint Lucia|Saint Lucian|St Lucia
VC|Saint Vincent and the Grenadines|Vincentian|St Vincent
WS|Samoa|Samoan
SM|San Marino|Sammarinese
ST|São Tomé and Príncipe|Santomean|Sao Tome
SA|Saudi Arabia|Saudi|KSA
GB-SCT|Scotland|Scottish|Scot
SN|Senegal|Senegalese
RS|Serbia|Serbian|Serb
SC|Seychelles|Seychellois
SL|Sierra Leone|Sierra Leonean
SG|Singapore|Singaporean
SK|Slovakia|Slovak
SI|Slovenia|Slovenian|Slovene
SB|Solomon Islands|Solomon Islander
SO|Somalia|Somali
ZA|South Africa|South African|RSA
KR|South Korea|South Korean|Korea,Korean
SS|South Sudan|South Sudanese
ES|Spain|Spanish|España,Espana,Spaniard
LK|Sri Lanka|Sri Lankan
SD|Sudan|Sudanese
SR|Suriname|Surinamese
SE|Sweden|Swedish|Swede,Sverige
CH|Switzerland|Swiss|Suisse,Schweiz
SY|Syria|Syrian
TW|Taiwan|Taiwanese|Chinese Taipei
TJ|Tajikistan|Tajik
TZ|Tanzania|Tanzanian
TH|Thailand|Thai
TL|Timor-Leste|Timorese|East Timor
TG|Togo|Togolese
TO|Tonga|Tongan
TT|Trinidad and Tobago|Trinidadian|Tobagonian,Trinidad
TN|Tunisia|Tunisian|Tunisie
TR|Türkiye|Turkish|Turkey,Turk
TM|Turkmenistan|Turkmen
TC|Turks and Caicos Islands|Turks and Caicos Islander
TV|Tuvalu|Tuvaluan
UG|Uganda|Ugandan
UA|Ukraine|Ukrainian
AE|United Arab Emirates|Emirati|UAE,Emirates
GB|United Kingdom|British|UK,Great Britain,Britain,Briton
US|United States|American|USA,US,United States of America,America
VI|U.S. Virgin Islands|Virgin Islander|USVI,US Virgin Islands
UY|Uruguay|Uruguayan
UZ|Uzbekistan|Uzbek
VU|Vanuatu|Ni-Vanuatu
VA|Vatican City|Vatican|Holy See
VE|Venezuela|Venezuelan
VN|Vietnam|Vietnamese|Viet Nam
GB-WLS|Wales|Welsh|Cymru
YE|Yemen|Yemeni
ZM|Zambia|Zambian
ZW|Zimbabwe|Zimbabwean`;

export const countries: readonly Country[] = RAW.split('\n').map((line) => {
  const [code, name, demonym, aliases = ''] = line.split('|');
  return { code, name, demonym, aliases: aliases ? aliases.split(',') : [] };
});

// lower case, without accents: "Curaçao" and "curacao" match
export const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// The browser knows each country's name in other languages: a player can type "Maroc", "Allemagne" or "Alemania".
const OTHER_LANGUAGES = ['fr', 'es', 'pt', 'de', 'it', 'nl', 'ar', 'tr'];
let foreignNames: Map<string, string[]> | null = null;
function foreignNamesOf(code: string): string[] {
  if (!foreignNames) {
    foreignNames = new Map();
    try {
      const names = OTHER_LANGUAGES.map((language) => new Intl.DisplayNames([language], { type: 'region', fallback: 'none' }));
      for (const country of countries) {
        if (country.code.includes('-')) continue;
        foreignNames.set(country.code, names.map((display) => display.of(country.code)).filter((name): name is string => !!name).map(fold));
      }
    } catch {
      // an old browser: English names only
    }
  }
  return foreignNames.get(code) ?? [];
}

// The countries that match what was typed, best first: the start of the name, then of the nationality word or another
// name, then a word inside the name, then any part of it.
export function searchCountries(query: string): Country[] {
  const typed = fold(query);
  if (!typed) return [...countries];
  const scored: { country: Country; score: number }[] = [];
  for (const country of countries) {
    const name = fold(country.name);
    const others = [country.demonym, ...country.aliases].map(fold);
    const foreign = foreignNamesOf(country.code);
    let score = -1;
    // a whole name first: "uk" is the United Kingdom before Ukraine
    if (name === typed || others.includes(typed)) score = 0;
    else if (name.startsWith(typed)) score = 1;
    else if (others.some((other) => other.startsWith(typed))) score = 2;
    else if (name.split(/[\s-]+/).some((word) => word.startsWith(typed))) score = 3;
    else if (foreign.some((other) => other.startsWith(typed))) score = 4;
    else if (name.includes(typed) || others.some((other) => other.includes(typed))) score = 5;
    if (score >= 0) scored.push({ country, score });
  }
  return scored.sort((a, b) => a.score - b.score || a.country.name.localeCompare(b.country.name)).map(({ country }) => country);
}

// The country a typed word means exactly: its name, nationality word or another name ("moroccan" → Morocco).
export function countryFor(text: string): Country | undefined {
  const typed = fold(text);
  if (!typed) return undefined;
  const byName = countries.find((country) => fold(country.name) === typed);
  if (byName) return byName;
  // "Dominican" or "Congolese" fits two countries: then the player picks
  const byOther = countries.filter((country) => [country.demonym, ...country.aliases].some((other) => fold(other) === typed));
  return byOther.length === 1 ? byOther[0] : undefined;
}

// A nationality from the list, as the profile stores it
export const isNationality = (value: string) => countries.some((country) => country.name === value.trim());
