import type { WordKind } from "./profolio";

/**
 * Built-in word bank for Profolio's word finder when no AI key is set up. Each entry is "word|short meaning|everyday words
 * people use to describe it". Matching scores the writer's description against all three, so "gets angry easily over small
 * things" finds short-tempered, irritable, hot-headed…
 */
export interface WordOption { word: string; meaning: string }

const BANK: Record<WordKind, string> = {
  physical: `
dark-skinned|deep, rich skin tone|dark skin complexion black melanin deep
ebony|very deep, dark skin|dark black skin deep very
chocolate|warm, deep brown skin|brown dark skin warm cocoa
mahogany|reddish deep brown skin|brown red dark skin warm
umber|earthy dark brown skin|brown earth dark skin
coffee-toned|medium-dark brown skin|brown coffee skin medium
caramel|light golden-brown skin|light brown golden skin warm
honey-toned|warm golden skin|golden light skin warm yellow
olive|greenish-golden medium skin|medium skin olive tan mediterranean
fair|pale, light skin|light pale white skin
pale|very light, little colour|white light skin sickly colourless
ruddy|reddish, healthy-looking skin|red flushed cheeks skin
sun-weathered|skin roughened by sun and work|tanned rough outdoor old skin
freckled|small brown spots on the skin|spots freckles face skin
flawless|smooth, even skin|smooth clear perfect skin
pockmarked|skin with small scars or pits|scars acne marks skin rough
scarred|carries visible scars|scar wound mark cut
tattooed|marked with tattoos|tattoo ink marks
tribal marks|traditional facial or body scarification|marks scars face tribe tradition cuts cheeks
tall|well above average height|tall high height big long
towering|very tall, imposing|very tall huge height giant
lanky|tall and thin, a bit awkward|tall thin skinny long limbs awkward
petite|small and slight|small short tiny little woman
short|below average height|short small little height
stocky|short and solidly built|short thick broad solid heavy
burly|big, strong and heavy|big strong heavy large muscular
muscular|visibly strong muscles|strong muscles fit gym built
athletic|fit and well toned|fit sporty strong toned active
lean|slim with little fat|thin slim fit
slender|gracefully slim|thin slim graceful
wiry|thin but strong|thin skinny strong tough
skinny|very thin|thin small bony
gaunt|thin and drawn, unwell-looking|thin hollow sick tired bony face
full-figured|curvy, generously built|curvy big fat plump woman body
plump|pleasantly rounded|fat round chubby soft
heavyset|broad and heavy|fat big heavy large
pot-bellied|round stomach|belly stomach fat big
broad-shouldered|wide shoulders|shoulders wide big strong
hunched|shoulders rounded forward|bent stooped posture old tired
upright|straight, proud posture|straight posture proud stand
statuesque|tall and dignified, like a statue|tall elegant beautiful dignified woman
graceful|moves smoothly and elegantly|elegant smooth moves dance
imposing|commands space by their size or presence|big presence intimidating powerful
striking|instantly noticeable, attractive|beautiful handsome noticeable eye catching
handsome|good-looking (often of men)|good looking attractive man
beautiful|very attractive|pretty good looking attractive woman
plain|ordinary-looking|ordinary average simple unremarkable face
homely|unremarkable, not conventionally attractive|ugly plain ordinary
weathered|worn by age, weather or hardship|old worn tired rough face
youthful|looks younger than their age|young fresh baby face
wrinkled|lined with age|old lines age face
high cheekbones|prominent cheekbones|face cheeks bones sharp
chiselled|sharply defined features|sharp jaw face strong defined
round-faced|full, round face|round face chubby cheeks
oval face|gently tapered face|face oval shape
sharp-featured|angular nose and jaw|sharp face pointed nose angular
square-jawed|strong, square jawline|jaw strong square chin
dimpled|small hollows in the cheeks when smiling|dimples smile cheeks cute
gap-toothed|space between the front teeth|teeth gap smile
bright smile|warm, eye-catching smile|smile teeth white happy
piercing eyes|intense, penetrating gaze|eyes stare intense look sharp
almond eyes|almond-shaped eyes|eyes shape almond
hooded eyes|heavy upper eyelids|eyes lids heavy sleepy
deep-set eyes|eyes set back in the face|eyes deep sunken
wide-eyed|large, open eyes|eyes big wide innocent
brown eyes|eyes of brown colour|eyes brown colour
hazel eyes|green-brown eyes|eyes hazel green brown colour
bloodshot|reddened eyes|red eyes tired drunk sleepless
cornrows|hair braided close to the scalp|hair braids plaits
braids|hair woven into plaits|hair plaits braided
locs|hair formed into ropes (dreadlocks)|hair dreadlocks locks
afro|full natural curly hair|hair natural curly big
close-cropped|hair cut very short|hair short low cut
bald|no hair on the head|hair none shaved head
balding|losing hair|hair thinning losing old
grey-haired|hair turned grey|hair grey old white
wig|wears a wig|hair fake wig
bearded|has a beard|beard face hair chin
clean-shaven|no facial hair|shaved face smooth
moustached|has a moustache|moustache lip hair
manicured|carefully groomed nails|nails hands groomed neat
calloused hands|rough hands from work|hands rough work hard labour
`,
  personality: `
short-tempered|gets angry easily|angry anger easily temper quick small things mad
hot-headed|acts rashly in anger|angry anger rash temper impulsive fights
irritable|easily annoyed|annoyed angry moody grumpy small things irritated
touchy|easily offended|offended sensitive upset easily criticism
volatile|moods change suddenly and violently|unpredictable explode moods change angry
quick to anger|anger rises fast|angry easily temper fast
explosive|bursts into rage|angry rage outbursts explode shout
prickly|defensive and hard to approach|defensive difficult sensitive rude
cantankerous|bad-tempered and argumentative|grumpy argue old bad tempered
petulant|sulky, childishly bad-tempered|sulks childish moody
moody|mood changes often|moods change sad unpredictable
sullen|quietly bad-tempered|sulky quiet gloomy
brooding|deep in dark thought|thinking dark gloomy quiet serious
melancholic|habitually sad|sad gloomy depressed down
cheerful|happy and positive|happy smiling positive bright
jovial|friendly and full of good humour|happy jokes laugh friendly fun
bubbly|lively and full of energy|lively energetic happy talkative
easy-going|relaxed and calm|relaxed chilled calm laid back
laid-back|unhurried and relaxed|relaxed calm chilled
calm|not easily upset|calm peaceful relaxed composed
composed|in control of their emotions|calm control composed steady
stoic|endures pain without complaint|tough endure quiet strong silent
reserved|keeps feelings to themselves|quiet private shy closed
introverted|drained by people, recharges alone|quiet shy alone introvert
extroverted|energised by people|outgoing social people talkative
shy|nervous with people|timid nervous quiet afraid people
timid|easily frightened|scared fearful nervous shy
outgoing|friendly and sociable|social friendly talks people
gregarious|loves company|social people parties crowd
charming|pleasant and attractive in manner|charm likable smooth pleasant
charismatic|draws people to them|presence attractive leader magnetic
witty|clever and funny with words|funny clever jokes humour
sarcastic|mocks with irony|mocking sarcasm biting jokes
blunt|speaks frankly, without softening|direct honest rude frank
tactless|says hurtful things carelessly|rude careless insensitive
diplomatic|handles people with tact|tactful polite careful peace
honest|tells the truth|truthful honest sincere
deceitful|lies and misleads|lies liar dishonest fake
manipulative|controls others by cunning|control use people scheming
cunning|clever in a sly way|sly clever crafty scheming
scheming|secretly plans to get their way|plots plans secret sly
calculating|plans coldly for advantage|cold planning strategic selfish
ambitious|determined to succeed|wants success driven goals
driven|pushes hard toward goals|motivated hardworking ambitious
hardworking|works with effort and care|work diligent effort busy
lazy|avoids effort|idle work avoid sleep
diligent|careful and persistent|careful hardworking thorough
stubborn|refuses to change their mind|obstinate headstrong will not change
headstrong|wilful and determined|stubborn determined wilful
strong-willed|determined, hard to sway|determined stubborn strong
resilient|recovers quickly from setbacks|tough bounce back strong survive
fearless|not afraid|brave bold no fear
brave|faces danger or pain|courage bold brave
reckless|acts without thinking of danger|careless dangerous rash
impulsive|acts on sudden urges|sudden rash spontaneous careless
cautious|careful to avoid risk|careful wary safe
anxious|worries a lot|worry nervous fear stress
paranoid|suspicious of everyone|suspicious distrust fear watching trusts no one doesn't trust anyone
suspicious|slow to trust|distrust wary doubt doesn't trust anyone no one
trusting|believes people easily|naive believes everyone
naive|lacking experience of the world|innocent gullible inexperienced
gullible|easily fooled|fooled naive believes everything
wise|good judgement from experience|wisdom smart experienced
shrewd|sharp at judging situations|smart clever sharp business
intelligent|quick to learn and understand|smart clever bright
arrogant|thinks they are better than others|proud big head superior
proud|high opinion of themselves|pride dignity ego
vain|too concerned with appearance|looks mirror pride appearance
humble|modest about themselves|modest simple quiet
modest|doesn't boast|humble quiet simple
selfish|thinks only of themselves|self only me greedy
greedy|wants more than they need|money more greed
generous|gives freely|giving kind shares
kind|caring and gentle with others|caring gentle nice good
compassionate|feels and acts on others' pain|caring empathy kind
empathetic|understands others' feelings|feelings understand caring
cold|shows little warmth|unfeeling distant icy
callous|insensitive to others' suffering|cruel heartless unfeeling
cruel|enjoys causing pain|mean wicked harm
ruthless|will do anything to win|merciless cold heartless
vindictive|seeks revenge|revenge grudge payback
forgiving|lets go of wrongs|forgive mercy grudge
loyal|stays faithful to people|faithful devoted true
devoted|deeply committed|loving faithful loyal
jealous|resents others' advantages or love|envy jealous possessive
possessive|wants to own or control a person|control jealous clingy
clingy|overly dependent on others|needy dependent attached
needy|craves attention and reassurance|attention reassurance insecure
insecure|lacks confidence|doubt unsure confidence low
confident|sure of themselves|self assured bold sure
cocky|overconfident and showy|arrogant boastful overconfident
boastful|brags about themselves|brags show off proud
domineering|tries to control everyone|controlling bossy dominant
bossy|tells others what to do|controlling orders domineering
controlling|needs control over others|control domineering
submissive|gives way to others|obedient weak meek
meek|quiet and easily imposed on|gentle quiet submissive
rebellious|resists authority|rebel defiant rules
defiant|openly resists|resist rebel challenge
obedient|follows orders|follows rules submissive
disciplined|controls their behaviour|discipline order strict self control
perfectionist|demands everything be perfect|perfect detail high standards
meticulous|very careful with detail|careful detail precise thorough
careless|doesn't take care|sloppy reckless messy
messy|untidy|untidy disorganised chaotic
organised|keeps things in order|tidy orderly planned
spontaneous|acts on the moment|impulsive free fun unplanned
secretive|hides things|secrets private hidden
private|keeps their life to themselves|reserved secret closed
open|shares freely|honest transparent sharing
gossipy|spreads talk about others|gossip talk rumours
nosy|pries into others' business|curious prying gossip
curious|eager to know|questions interested inquisitive
pious|devoutly religious|religious faith prayer devout church mosque
superstitious|believes in signs and omens|beliefs omens luck spirits
cynical|distrusts people's motives|doubt bitter negative doesn't trust motives
optimistic|expects good things|hopeful positive bright
pessimistic|expects the worst|negative gloomy doubt
bitter|resentful after being hurt|resentment hurt grudge angry
nurturing|cares for and protects others|caring mother protective
protective|guards others from harm|protect defend guard
overprotective|guards others too much|protective controlling smothering
playful|loves fun and teasing|fun games jokes light
childish|acts younger than their age|immature silly
mature|wise beyond their years|grown up sensible
responsible|can be relied on|reliable dependable duty
unreliable|can't be counted on|flaky late irresponsible
passive-aggressive|shows anger indirectly|indirect sulky hostile hidden anger
people-pleaser|needs everyone's approval|please approval yes agree
conflict-avoidant|runs from confrontation|avoid fights peace
`,
  interests: `
cooking|making food|food kitchen eat recipes
gardening|growing plants|plants flowers garden
reading|books and stories|books read novels
football|watching or playing football|sport soccer match
music|listening to or making music|songs singing radio
dancing|moving to music|dance party music
singing|using their voice in song|songs choir church
church choir|singing in a church choir|church sing praise
praying|time in prayer|prayer faith god
fashion|clothes and style|clothes style shopping
shopping|buying things|market shopping buying
travel|visiting new places|travel trips abroad
fishing|catching fish|fish river sea
gambling|betting on games or cards|betting cards lottery money
cards|card games|games cards playing
ludo|board game|games board family
draughts|board game of strategy|games board strategy
chess|game of strategy|games strategy board
films|watching movies|movies cinema nollywood
social media|time online|phone instagram tiktok online
gossip|talking about others|talk news people
business|making deals|money trade market deals
politics|following power and government|government news power
cars|vehicles and driving|cars driving engines
fixing things|repairing and tinkering|repair tools mechanics
drawing|making pictures|art sketch paint
painting|art with paint|art colour canvas
writing|journals, poems or stories|write diary poems
hunting|tracking animals|hunt animals bush
farming|working the land|farm crops land
sewing|making clothes|tailoring stitch fabric
hair braiding|doing hair|hair braids salon
partying|nightlife and celebrations|clubs drink parties
drinking|alcohol|beer palm wine drink
smoking|cigarettes or pipes|cigarettes smoke
walking|long walks|walks outside
exercise|working out|gym run fit
children|time with children|kids family play
animals|pets and creatures|dogs cats pets
quiet|silence and solitude|silence alone peace
noise|loud places|loud busy crowds
crowds|lots of people|people busy crowded
lies|being lied to|liars dishonest
laziness|people who don't work|lazy idle
disrespect|being disrespected|rude respect
injustice|unfairness|unfair wrong justice
waiting|being kept waiting|late time patience
rain|rainy weather|weather wet
heat|hot weather|sun hot weather
`,
  voice: `
husky|low and slightly rough|rough low deep hoarse
gravelly|deep and rough|rough deep harsh
raspy|harsh, scratchy|scratchy rough hoarse
booming|very loud and deep|loud deep big
soft-spoken|speaks quietly and gently|quiet gentle soft
mellow|smooth and warm|smooth warm calm
shrill|high and piercing|high sharp loud
nasal|sounds through the nose|nose voice whiny
lilting|rises and falls musically|musical singing accent
drawling|slow, stretched words|slow lazy long
clipped|short, precise words|short sharp precise
rapid-fire|talks very fast|fast quick talkative
measured|careful, even pace|slow careful calm
stammering|repeats or stumbles over sounds|stutter nervous stumble
mumbling|speaks unclearly|quiet unclear mutters
commanding|voice of authority|authority orders loud
silky|smooth and persuasive|smooth charming seductive
honeyed|sweet, flattering|sweet flattering soft
pidgin|speaks Nigerian Pidgin|pidgin broken english accent
formal|proper, correct speech|proper polite educated
slangy|full of slang|street slang casual
`,
  wardrobe: `
tailored|clothes cut to fit perfectly|suits fitted sharp
flashy|loud, attention-seeking clothes|bright showy loud
understated|simple, quiet elegance|simple plain elegant
shabby|worn and old clothes|old worn poor torn
threadbare|worn thin|old worn poor
dapper|neat and stylish (men)|smart stylish neat
elegant|graceful and refined|classy refined beautiful
traditional|native or cultural attire|agbada aso oke wrapper native
agbada|flowing Yoruba robe|traditional robe yoruba
aso ebi|matching fabric for an occasion|party matching fabric
ankara|bold printed wax fabric|print fabric colourful
wrapper|cloth tied around the waist|traditional cloth waist
kaftan|long loose tunic|loose long native
uniform|work or school uniform|work school official
casual|relaxed everyday clothes|jeans t-shirt relaxed
sporty|athletic wear|tracksuit trainers gym
modest|covers up conservatively|covered conservative long
provocative|revealing, attention-getting|revealing sexy short tight
religious attire|clothes worn for faith|hijab cassock white garment
designer|expensive brand labels|brands expensive luxury
mismatched|clothes that don't go together|clash random messy
`,
  mannerisms: `
fidgety|can't keep still|restless moving hands nervous
nail-biting|bites their nails|nervous habit nails
knuckle-cracking|cracks their knuckles|habit hands
hand-wringing|twists hands when worried|worried nervous hands
pacing|walks up and down when thinking|walk restless nervous
eye contact|holds your gaze|stare eyes confident
avoids eye contact|looks away when talking|shy nervous lying
throat-clearing|clears throat before speaking|nervous habit voice
hissing|hisses in disapproval (a Nigerian sucked-teeth "mschew")|sucks teeth disapproval annoyed
finger-pointing|points while talking|accusing aggressive talk
hands on hips|stands with hands on hips|confront impatient
arms folded|crosses arms|defensive closed
lip-biting|bites lip when thinking or nervous|nervous thinking
laughs too loud|big, attention-grabbing laugh|loud laugh
snaps fingers|snaps fingers for emphasis|emphasis impatient
taps feet|taps feet impatiently|impatient waiting
quotes scripture|uses Bible or Quran verses|religious quotes
proverbs|speaks in proverbs|wise sayings elders
`,
};

const parsed: Record<WordKind, { word: string; meaning: string; cues: string }[]> = Object.fromEntries(
  Object.entries(BANK).map(([kind, text]) => [kind, text.trim().split("\n").map((line) => { const [word, meaning, cues] = line.split("|"); return { word, meaning, cues: cues ?? "" }; })]),
) as Record<WordKind, { word: string; meaning: string; cues: string }[]>;

const STOP = new Set("a an the and or but of to in on at for with by from as is are was were be been being it its this that these those he she they them his her their him who whom which what when where how very really quite so too just about over under into out up down someone somebody person people thing things gets get got has have had does do did would could should can will like".split(" "));
const stem = (word: string) => word.toLowerCase().replace(/[^a-z-]/gu, "").replace(/(?:ing|ed|es|s|ly)$/u, "");
const tokens = (text: string) => text.toLowerCase().split(/[^a-z-]+/u).filter((word) => word.length > 1 && !STOP.has(word)).map(stem).filter((word) => word.length > 1);

/** Word options from the built-in bank for a description, best matches first (at most `limit`). */
export function findWordsOffline(kind: WordKind, description: string, limit = 12): WordOption[] {
  const query = tokens(description);
  if (!query.length) return [];
  const scored = parsed[kind].map((entry) => {
    const word = tokens(entry.word), meaning = tokens(entry.meaning), cues = tokens(entry.cues);
    let score = 0;
    for (const term of query) {
      if (word.includes(term)) score += 3;
      if (cues.includes(term)) score += 2;
      if (meaning.includes(term)) score += 2;
      if (term.length >= 4 && [...word, ...cues, ...meaning].some((item) => item !== term && (item.startsWith(term) || term.startsWith(item)) && item.length >= 4)) score += 1;
    }
    return { entry, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  // Only words reasonably close to the best match, so weak hits don't pad the list.
  const best = scored[0]?.score ?? 0;
  const close = scored.filter((item) => item.score >= Math.max(2, best * 0.34));
  const enough = close.length >= 6 ? close : scored.filter((item) => item.score >= 2).slice(0, 6);
  return enough.slice(0, limit).map(({ entry }) => ({ word: entry.word, meaning: entry.meaning }));
}

/** The system prompt for the AI word finder: words only, never sentences, never writing the profile. */
export function wordFinderPrompt(kind: WordKind, field: string): string {
  return `You help fiction writers find the right word for a character profile field ("${field}", about the character's ${kind}). The writer describes what they mean in their own words. Reply with 8 to 12 options: single words or short phrases of at most three words, varied in shade, that a writer could use for that field. Give each a meaning of three to eight words. Never write sentences about the character and never fill in the profile; you only offer words. Use British English. Where it fits the description, include culturally specific words (for example Nigerian or West African) alongside general ones. Reply with JSON only: {"words":[{"word":"…","meaning":"…"}]}`;
}

/** Reads the AI's reply into word options (tolerates extra text around the JSON). */
export function parseWordReply(reply: string): WordOption[] {
  const match = reply.match(/\{[\s\S]*\}/u);
  if (!match) throw new Error("The AI's answer couldn't be read. Try again, or describe it differently.");
  let value: { words?: { word?: unknown; meaning?: unknown }[] };
  try { value = JSON.parse(match[0]); } catch { throw new Error("The AI's answer couldn't be read. Try again, or describe it differently."); }
  const words = (value.words ?? []).filter((item) => typeof item.word === "string" && item.word.trim()).map((item) => ({ word: String(item.word).trim(), meaning: typeof item.meaning === "string" ? item.meaning.trim() : "" }));
  if (!words.length) throw new Error("The AI didn't suggest any words. Try describing it differently.");
  return words.slice(0, 12);
}
