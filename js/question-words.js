// The words the no-key question reader knows. A word that is in none of these lists is
// reported back to the visitor, so a guess is never silent.
import { CITIES } from "./cities.js";

const list = (text) => text.trim().split(/\s+/);

/** Common Roman Urdu words, in simple English. The rest of the reader sees only English. */
export const ROMAN_URDU = new Map(Object.entries({
  aaj: "today", aj: "today", kal: "tomorrow", parso: "day after tomorrow", parson: "day after tomorrow", abhi: "now",
  subah: "morning", subha: "morning", dopahar: "afternoon", dopeher: "afternoon", sham: "evening", shaam: "evening", raat: "night",
  baje: "o'clock", bajay: "o'clock", bajey: "o'clock", waqt: "time", din: "day", kab: "when",
  jumma: "friday", juma: "friday", jummah: "friday", itwar: "sunday", mangal: "tuesday", budh: "wednesday", jumerat: "thursday",
  hawa: "air", fiza: "air", aloodgi: "smog", dhuan: "smog", dhund: "fog", saaf: "clean", gandi: "dirty", ganda: "dirty",
  kesi: "how", kaisi: "how", kaisa: "how", kesa: "how", kitni: "how", kitna: "how",
  konsa: "which", kaunsa: "which", konsi: "which", kaunsi: "which", kis: "which", shehar: "city", shehr: "city", sheher: "city",
  bahar: "outside", baahar: "outside", sair: "walk", khel: "play", khelna: "play", khelne: "play", khelen: "play", khelein: "play", daurna: "run",
  jana: "go", jaana: "go", jaun: "go", jaon: "go", jaye: "go", jayen: "go", jaein: "go", nikalna: "go", bhejna: "send", bhejun: "send", bhejen: "send",
  chahiye: "should", chahye: "should", chaiye: "should", sakte: "can", sakta: "can", sakti: "can", saktay: "can",
  theek: "ok", thek: "ok", thik: "ok", acha: "good", achha: "good", achi: "good", behtar: "better", behtareen: "best", kharab: "bad", bura: "bad", buri: "bad", mehfooz: "safe", mahfooz: "safe",
  bachon: "kids", bachay: "kids", bache: "kids", bachy: "kids", bacha: "kid", bachi: "kid", beta: "son", bete: "son", beti: "daughter",
  ammi: "mother", walida: "mother", abbu: "father", walid: "father", walidain: "parents", buzurg: "elderly", dama: "asthma",
  mausam: "weather", mosam: "weather", barish: "rain", garmi: "hot", sardi: "cold", chutti: "holiday", chhutti: "holiday",
  khansi: "cough", bukhar: "fever", dard: "pain", dawai: "medicine", dawa: "medicine", bimar: "sick", beemar: "sick", saans: "breathing",
  aur: "and", ya: "or", shukria: "thanks", salam: "hello", assalam: "hello",
  // Small words that carry nothing the reader needs.
  ...Object.fromEntries(list("hai hain hy hoga hogi honge ho ka ki ke ko mein mai par pe kia kya yeh ye hum ham mujhe mera meri mere hamare hamara apne apni apna humein karna karein karen kar batao bataen batayen liye lye tou se wala wali rahega rahegi alaikum").map((word) => [word, ""])),
}));

/** Places people may ask about that are not on the desk. An underscore stands for a space. */
export const OTHER_PLACES = list(`
  sheikhupura kasur sahiwal okara gujrat jhelum chakwal attock murree sargodha jhang chiniot hafizabad mandi_bahauddin narowal vehari
  khanewal bahawalpur bahawalnagar rahim_yar_khan muzaffargarh layyah bhakkar mianwali khushab lodhran pakpattan toba_tek_singh nankana
  taxila wah_cantt gwadar turbat khuzdar chaman zhob sibi ziarat sukkur larkana nawabshah mirpurkhas jacobabad shikarpur khairpur dadu thatta badin
  mardan swat abbottabad mansehra haripur nowshera charsadda swabi kohat bannu dera_ghazi_khan dera_ismail_khan chitral dir mingora naran kaghan balakot
  gilgit skardu hunza muzaffarabad mirpur kotli kashmir raiwind muridke daska wazirabad kamoke jaranwala
  delhi mumbai amritsar jalandhar ludhiana kolkata bangalore chennai chandigarh india dhaka bangladesh kabul kandahar afghanistan tehran iran
  dubai abu_dhabi sharjah doha qatar riyadh jeddah makkah madinah saudi istanbul turkey london uk paris berlin beijing shanghai china
  tokyo japan singapore new_york chicago los_angeles washington texas california usa america canada toronto australia sydney melbourne`).map((name) => name.replaceAll("_", " "));

/** Pakistan's regions, as the desk's cities in them. */
export const REGIONS = [
  [/\bpakistan(?:i|'s)?\b/, CITIES.map((city) => city.id)],
  [/\bpunjab(?:i|'s)?\b/, ["lahore", "islamabad", "faisalabad", "gujranwala", "multan", "sialkot"]],
  [/\bsindh?\b/, ["karachi", "hyderabad"]],
];

/** Things people do outdoors. */
export const ACTIVITIES = list(`
  walk walks walking run running runs jog jogs jogging cycle cycling bike biking hike hiking exercise exercises exercising workout yoga
  cricket football soccer hockey badminton tennis volleyball basketball athletics sport sports match matches practice practise training game games play plays playing played
  picnic marriage function shaadi barat baraat valima walima mehndi ceremony funeral prayer prayers namaz jalsa protest rally construction trip outing outdoor outdoors outside event wedding party barbecue bbq playground park marathon race
  recess assembly pe school schools commute work working gardening`);

export const SCHOOL = list("school schools student students pupil pupils class classes recess assembly teacher teachers principal pe academy");
export const AT_RISK = list(`
  sensitive asthma asthmatic heart lung lungs copd elderly older senior seniors parents mother mom mum father dad grandmother grandfather grandparents grandma grandpa
  pregnant pregnancy baby babies toddler infant kid kids child children son daughter teenager teenagers labourer labourers laborer laborers`);
export const AIR_WORDS = list("air aqi smog smoggy pollution polluted pollutants pm2.5 pm10 pm haze hazy smoke smoky dust dusty clean cleaner cleanest dirty dirtier dirtiest quality");

const COMMON = list(`
  a an the this that these those it its i me my we our us you your he she his her him they their them there here someone anyone people everyone
  is are am be been being was were will would should shall can could may might must do does did doing done has have had get gets getting got go goes going gone come
  what what's whats when when's whens which who who's how how's hows where whether if
  and or but so than then not no yes please pls to for of on in at by from with about into over through during after before between until till around near up off out
  good bad better worse best worst ok okay fine safe unsafe alright right all any some more most much many less least lot very too just only really quite still also again even
  now today tonight tomorrow yesterday morning mornings afternoon afternoons evening evenings night nights noon midday midnight lunch lunchtime day days week weekend weekends hour hours hr hrs minute minutes min mins time times later soon early late currently current moment daily
  next coming few first last other another each every one two three four five six half following upcoming
  city cities compare comparison versus vs better show see look open switch display highlight tell give find check know want wants wanted need needs live lives visit like let think say
  keep hold plan plans planning allowed cancel postpone move advice advise guidance recommend recommended suggest idea level levels index number numbers reading readings forecast forecasts predicted expected
  start starts begin end ends finish long short take takes taking bring send sends attend leave stay stays inside indoors
  mean means meaning explain define definition hello hi hey bye thanks thank dear sir madam am pm o'clock
  km kms kilometres tym rite plz pls u r im i'm gonna wanna bro
  women men woman man wondering town colony area block street model lot lots end over clear improve improving
  unhealthy healthy hazardous moderate groups group sun mon tue tues wed thu thur thurs fri sat old year years`);

export const DAY_WORDS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const words = (names) => names.flatMap((name) => name.split(" "));
const CITY_WORDS = CITIES.flatMap((city) => [city.id, ...city.also]);
export const KNOWN = new Set([
  ...COMMON, ...ACTIVITIES, ...SCHOOL, ...AT_RISK, ...AIR_WORDS, ...CITY_WORDS, ...words(OTHER_PLACES),
  ...DAY_WORDS, ...MONTHS, ...MONTHS.map((month) => month.slice(0, 3)), "sept", "pakistan", "punjab", "sindh",
]);

/** Words worth correcting when they are nearly right. */
const TARGETS = [...CITY_WORDS.filter((word) => word.length > 4), ...DAY_WORDS, "today", "tomorrow", "tonight", "morning", "afternoon", "evening"];

/** How many letters to add, drop, change or swap to turn one word into the other. */
function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, at) => at)];
  for (let i = 1; i <= a.length; i += 1) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** "karchi" becomes "karachi". A word with no close match comes back unchanged. */
export function corrected(word) {
  if (word.length < 4 || KNOWN.has(word) || /\d/.test(word)) return word;
  const close = TARGETS.find((target) => target[0] === word[0] && distance(word, target) <= (target.length >= 8 ? 2 : 1));
  return close || word;
}
