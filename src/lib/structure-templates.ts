/**
 * Built-in story structures. Each beat says what it does and asks a few questions; the writer writes the beat.
 * `key` marks beats that mean the same thing across structures (so switching carries the writer's text over);
 * `at` is where the beat roughly lands, as a share of the running length (only shown when targets are switched on).
 */
export interface TemplateBeat { key?: string; title: string; what: string; questions: string[]; at?: number; group?: string }
export interface StructureTemplate {
  id: string; name: string; by?: string; summary: string; oftenFor: string;
  /** Lower-case words matched against the writer's Genre and tone. */
  genres: string[];
  use: "film" | "episode" | "season" | "any";
  beats: TemplateBeat[];
}

const b = (title: string, what: string, questions: string[], extra: Partial<TemplateBeat> = {}): TemplateBeat => ({ title, what, questions, ...extra });

export const STRUCTURE_TEMPLATES: StructureTemplate[] = [
  {
    id: "three-act-2ab", name: "Three-Act (2A / 2B)", by: "Syd Field, with Act 2 split at the Midpoint", use: "any",
    summary: "Setup, confrontation and resolution, with the long middle split into two halves at the Midpoint.",
    oftenFor: "Every genre: the basic shape almost every story has", genres: [],
    beats: [
      b("Setup", "The world and the main character before anything changes.", ["What does an ordinary day look like for them?", "What is missing in their life, even if they don't see it?"], { key: "setup", at: 0.02, group: "Act 1" }),
      b("Inciting Incident", "The event that knocks their world off balance and starts the story.", ["What happens that they can't ignore?", "Why does it happen now?"], { key: "inciting", at: 0.1, group: "Act 1" }),
      b("Plot Point 1", "They commit to a course of action and there's no going back.", ["What decision do they make?", "What door closes behind them?"], { key: "pp1", at: 0.23, group: "Act 1" }),
      b("Rising Action", "They pursue the goal; things get harder and the stakes grow.", ["What is their first plan?", "What goes wrong with it?"], { key: "rising", at: 0.3, group: "Act 2A" }),
      b("First Pinch", "The opposition shows how strong it really is.", ["What does the antagonist do that frightens them?", "What do they learn about what they're up against?"], { key: "pinch1", at: 0.37, group: "Act 2A" }),
      b("Midpoint", "A big turn: a reveal, a false victory or a false defeat that changes the game.", ["What do they learn, win or lose here?", "How does the goal or the danger change after this?"], { key: "midpoint", at: 0.5, group: "Act 2A" }),
      b("Complications", "The consequences of the Midpoint pile up; plans fall apart.", ["What gets worse because of the Midpoint?", "Who turns against them or lets them down?"], { key: "complications", at: 0.58, group: "Act 2B" }),
      b("Second Pinch", "The opposition strikes again, harder; time is running out.", ["What does the antagonist take from them?", "What deadline or pressure closes in?"], { key: "pinch2", at: 0.62, group: "Act 2B" }),
      b("Plot Point 2", "The lowest point. Everything seems lost, and something must change in them.", ["What is the worst moment of the story for them?", "What do they finally understand or accept?"], { key: "pp2", at: 0.75, group: "Act 2B" }),
      b("Climax", "The final confrontation, where the main question is answered.", ["Who or what do they face?", "What do they risk or give up to win?"], { key: "climax", at: 0.88, group: "Act 3" }),
      b("Resolution", "The new normal after the climax.", ["How has their world changed?", "How have they changed?"], { key: "resolution", at: 0.98, group: "Act 3" }),
    ],
  },
  {
    id: "save-the-cat", name: "Save the Cat", by: "Blake Snyder (15 beats)", use: "film",
    summary: "Fifteen practical beats with clear turning points, popular with producers and development executives.",
    oftenFor: "Commercial genres: comedy, romance, thriller, family drama, action",
    genres: ["comedy", "romance", "romcom", "rom-com", "thriller", "action", "family", "drama", "crime", "horror"],
    beats: [
      b("Opening Image", "A snapshot of the hero's world before the story, the 'before' picture.", ["What single image sums up their life now?", "What will the final image mirror?"], { key: "opening", at: 0.01, group: "Act 1" }),
      b("Theme Stated", "Someone hints at the lesson the hero must learn, usually without the hero noticing.", ["What does the hero need to learn?", "Who could say it to them, early on?"], { key: "theme", at: 0.05, group: "Act 1" }),
      b("Set-Up", "The hero's world, their flaws and what needs fixing in their life.", ["What is wrong in their life?", "Who are the people around them?"], { key: "setup", at: 0.05, group: "Act 1" }),
      b("Catalyst", "The event that changes everything.", ["What happens to them that they didn't choose?", "Why can't they go back to normal?"], { key: "inciting", at: 0.11, group: "Act 1" }),
      b("Debate", "The hero hesitates: should they go? Can they?", ["What are they afraid of?", "What would make them say yes?"], { key: "debate", at: 0.17, group: "Act 1" }),
      b("Break into Two", "The hero makes a choice and steps into a new world.", ["What do they decide to do?", "How is this new world the opposite of the old one?"], { key: "pp1", at: 0.23, group: "Act 2" }),
      b("B Story", "A new relationship (often love or friendship) that carries the theme.", ["Who do they meet?", "How does this person help them learn the lesson?"], { key: "bstory", at: 0.27, group: "Act 2" }),
      b("Fun and Games", "The promise of the premise: what the audience came to see.", ["What are the fun, scary or exciting moments only this story can give?", "Is the hero winning or struggling?"], { key: "rising", at: 0.35, group: "Act 2" }),
      b("Midpoint", "A false victory or false defeat; the stakes go up.", ["Do they seem to win or lose here?", "What raises the stakes?"], { key: "midpoint", at: 0.5, group: "Act 2" }),
      b("Bad Guys Close In", "Outside enemies and inner doubts tighten their grip.", ["How does the opposition fight back?", "What cracks appear in the hero or their team?"], { key: "complications", at: 0.6, group: "Act 2" }),
      b("All Is Lost", "The lowest point, often with a 'whiff of death': something or someone is lost.", ["What do they lose?", "What dies, literally or in spirit?"], { key: "pp2", at: 0.68, group: "Act 2" }),
      b("Dark Night of the Soul", "The hero sits in despair before finding the answer.", ["How do they react to the loss?", "What realisation pulls them out?"], { key: "darknight", at: 0.75, group: "Act 2" }),
      b("Break into Three", "Armed with the lesson, the hero finds the solution.", ["What new idea or choice do they make?", "How do the A and B stories come together?"], { key: "break3", at: 0.77, group: "Act 3" }),
      b("Finale", "The hero puts the lesson into action and wins (or loses) for real.", ["How do they carry out their plan?", "What goes wrong, and how do they adapt?"], { key: "climax", at: 0.85, group: "Act 3" }),
      b("Final Image", "The 'after' picture, the opposite of the opening image.", ["How does this image show the change?", "What has the hero become?"], { key: "resolution", at: 0.99, group: "Act 3" }),
    ],
  },
  {
    id: "heros-journey", name: "The Hero's Journey", by: "Christopher Vogler's 12 stages, after Joseph Campbell", use: "film",
    summary: "The hero leaves their ordinary world, is tested, transformed, and returns with something to share.",
    oftenFor: "Fantasy, adventure, epics, coming-of-age, faith and spiritual journeys",
    genres: ["fantasy", "adventure", "epic", "coming-of-age", "coming of age", "faith", "spiritual", "myth", "folklore", "sci-fi", "science fiction"],
    beats: [
      b("Ordinary World", "The hero's normal life, before the adventure.", ["What is normal for them?", "What do they long for?"], { key: "setup", at: 0.02, group: "Departure" }),
      b("Call to Adventure", "A problem or challenge appears.", ["What invites or forces them into the adventure?"], { key: "inciting", at: 0.08, group: "Departure" }),
      b("Refusal of the Call", "Fear or doubt makes the hero hesitate.", ["Why do they say no at first?", "What are they afraid of losing?"], { key: "debate", at: 0.12, group: "Departure" }),
      b("Meeting the Mentor", "Someone gives advice, a gift or confidence.", ["Who guides them?", "What do they give the hero?"], { key: "mentor", at: 0.16, group: "Departure" }),
      b("Crossing the Threshold", "The hero commits and enters the special world.", ["What line do they cross?", "How is the new world different?"], { key: "pp1", at: 0.23, group: "Departure" }),
      b("Tests, Allies, Enemies", "The hero learns the rules of the new world.", ["Who becomes a friend? Who becomes an enemy?", "What tests do they face?"], { key: "rising", at: 0.35, group: "Initiation" }),
      b("Approach to the Inmost Cave", "Preparing for the biggest challenge.", ["What is the 'cave', the place of greatest danger?", "How do they prepare?"], { key: "approach", at: 0.45, group: "Initiation" }),
      b("The Ordeal", "The central crisis, facing death or their greatest fear.", ["What do they face?", "What part of them must die for them to change?"], { key: "midpoint", at: 0.55, group: "Initiation" }),
      b("Reward", "Having survived, they take the prize.", ["What do they gain?", "How does it change them?"], { key: "reward", at: 0.62, group: "Initiation" }),
      b("The Road Back", "They head home, but the danger isn't over.", ["What chases them?", "What new commitment do they make?"], { key: "pp2", at: 0.75, group: "Return" }),
      b("Resurrection", "A final test where everything they've learned is put to use.", ["What is the final battle or test?", "How do they prove they've changed?"], { key: "climax", at: 0.88, group: "Return" }),
      b("Return with the Elixir", "They come home changed, with something to share.", ["What do they bring back?", "Who benefits?"], { key: "resolution", at: 0.98, group: "Return" }),
    ],
  },
  {
    id: "story-circle", name: "Story Circle", by: "Dan Harmon (8 steps)", use: "any",
    summary: "Eight character-first steps that work for films, episodes, even single scenes.",
    oftenFor: "Character dramas, comedy, TV episodes", genres: ["comedy", "sitcom", "character", "drama", "dramedy"],
    beats: [
      b("You", "A character in their comfort zone.", ["Who are they, and where are they comfortable?"], { key: "setup", at: 0.02 }),
      b("Need", "They want something.", ["What do they want?", "Why can't they have it yet?"], { key: "inciting", at: 0.12 }),
      b("Go", "They enter an unfamiliar situation.", ["Where do they go that is new to them?"], { key: "pp1", at: 0.25 }),
      b("Search", "They adapt to it.", ["What do they have to learn or change to survive here?"], { key: "rising", at: 0.37 }),
      b("Find", "They get what they wanted.", ["How do they get it?"], { key: "midpoint", at: 0.5 }),
      b("Take", "They pay a heavy price for it.", ["What does it cost them?"], { key: "pp2", at: 0.62 }),
      b("Return", "They go back to their familiar situation.", ["How do they get back?"], { key: "climax", at: 0.75 }),
      b("Change", "Having changed.", ["How are they different now?"], { key: "resolution", at: 0.9 }),
    ],
  },
  {
    id: "seven-point", name: "Seven-Point Structure", by: "Dan Wells", use: "film",
    summary: "Seven turning points, often planned backwards from the ending.",
    oftenFor: "Thrillers, mysteries, crime", genres: ["thriller", "mystery", "crime", "detective", "suspense", "horror", "whodunit"],
    beats: [
      b("Hook", "The starting state, ideally the opposite of the ending.", ["Where do they start, and how is it the opposite of where they end?"], { key: "setup", at: 0.02 }),
      b("Plot Turn 1", "Something introduces the conflict and sets the story moving.", ["What changes their world?"], { key: "inciting", at: 0.15 }),
      b("Pinch 1", "Pressure: something goes wrong and forces action.", ["What forces them to act?"], { key: "pinch1", at: 0.35 }),
      b("Midpoint", "They move from reacting to acting.", ["When do they stop running and start fighting?"], { key: "midpoint", at: 0.5 }),
      b("Pinch 2", "More pressure: the plan fails, help is lost, the darkest moment.", ["What is taken from them?"], { key: "pinch2", at: 0.65 }),
      b("Plot Turn 2", "They find the final piece they need to win.", ["What do they discover or obtain?"], { key: "pp2", at: 0.8 }),
      b("Resolution", "The ending: the climax and the new state.", ["How does it end?", "Plan this one first: everything else leads here."], { key: "resolution", at: 0.95 }),
    ],
  },
  {
    id: "sequence", name: "Sequence Approach", by: "Frank Daniel (8 sequences)", use: "film",
    summary: "The film as eight mini-stories of roughly 10–15 pages, each with its own tension and ending.",
    oftenFor: "Long or complex features, ensemble stories", genres: ["epic", "ensemble", "historical", "biopic", "war"],
    beats: [
      b("Sequence 1: Status Quo and Inciting Incident", "Introduce the world and end with the event that starts the story.", ["What is the main tension of this sequence?", "How does it end?"], { key: "inciting", at: 0.06, group: "Act 1" }),
      b("Sequence 2: Predicament and Lock-in", "The hero faces the problem and is locked into the story.", ["What locks them in?"], { key: "pp1", at: 0.19, group: "Act 1" }),
      b("Sequence 3: First Obstacle", "The first attempt to solve the problem.", ["What do they try first, and what gets in the way?"], { key: "rising", at: 0.31, group: "Act 2" }),
      b("Sequence 4: First Culmination", "A turning point at the Midpoint.", ["What big turn ends this sequence?"], { key: "midpoint", at: 0.44, group: "Act 2" }),
      b("Sequence 5: Subplot and Rising Action", "New complications, subplots come forward.", ["Which subplot takes over here?"], { key: "complications", at: 0.56, group: "Act 2" }),
      b("Sequence 6: Main Culmination", "The end of Act 2, often the lowest point.", ["What is the low point?"], { key: "pp2", at: 0.69, group: "Act 2" }),
      b("Sequence 7: New Tension and Twist", "A new tension pushes towards the climax.", ["What new information or twist drives the ending?"], { key: "climax", at: 0.81, group: "Act 3" }),
      b("Sequence 8: Resolution", "The climax and the ending.", ["How is the main tension resolved?"], { key: "resolution", at: 0.94, group: "Act 3" }),
    ],
  },
  {
    id: "tv-hour", name: "TV One-Hour Drama", by: "Teaser, four or five acts, tag", use: "episode",
    summary: "A cold open, acts that each end on a cliffhanger (the act-out), and an optional tag.",
    oftenFor: "One-hour series of any genre", genres: ["series", "tv", "drama", "procedural", "soap", "telenovela"],
    beats: [
      b("Teaser / Cold Open", "Hook the audience before the titles.", ["What gets the audience hooked in the first minutes?"], { key: "opening", at: 0.03 }),
      b("Act One", "Set up the episode's problem.", ["What is this episode's problem?", "What is the act-out (the cliffhanger before the break)?"], { key: "inciting", at: 0.15 }),
      b("Act Two", "Complications.", ["What makes it harder?", "Act-out?"], { key: "rising", at: 0.35 }),
      b("Act Three", "A turn, often the episode's midpoint.", ["What turns the episode around?", "Act-out?"], { key: "midpoint", at: 0.55 }),
      b("Act Four", "The crisis.", ["What is the worst moment?", "Act-out?"], { key: "pp2", at: 0.72 }),
      b("Act Five", "The climax and the hook into the next episode.", ["How is the episode's problem resolved?", "What makes us watch the next one?"], { key: "climax", at: 0.88 }),
      b("Tag", "A short final scene, often a twist or a smile.", ["Is there a last beat worth ending on?"], { key: "resolution", at: 0.98 }),
    ],
  },
  {
    id: "tv-half", name: "TV Half-Hour", by: "Cold open, two or three acts, A/B/C stories", use: "episode",
    summary: "A quick cold open, two or three acts, and the A, B and C stories woven together.",
    oftenFor: "Sitcoms and half-hour dramedies", genres: ["comedy", "sitcom", "dramedy", "series"],
    beats: [
      b("Cold Open", "A quick, self-contained opener.", ["What is the funniest or most gripping way in?"], { key: "opening", at: 0.04 }),
      b("A Story", "The main story of the episode.", ["Who wants what in the A story?", "How does it end?"], { key: "inciting", at: 0.15 }),
      b("B Story", "A second story, often carrying the theme.", ["What is the B story, and how does it echo the A story?"], { key: "bstory", at: 0.25 }),
      b("C Story", "A small runner, often a running joke.", ["Is there a small runner?"], { key: "cstory", at: 0.3 }),
      b("Act One Break", "The turn that ends Act One.", ["What turns the episode?"], { key: "pp1", at: 0.45 }),
      b("Act Two Crisis", "Everything collides.", ["How do the stories crash into each other?"], { key: "pp2", at: 0.75 }),
      b("Resolution and Tag", "Wrap up, and a final button.", ["How does it end?", "What's the final laugh or sting?"], { key: "resolution", at: 0.97 }),
    ],
  },
  {
    id: "short-form", name: "Short-Form / Vertical Episode", by: "Hook, escalate, cliffhanger", use: "episode",
    summary: "Very short episodes: a hook in the first seconds, a quick escalation and a cliffhanger every time.",
    oftenFor: "Melodrama, romance, revenge, family secrets",
    genres: ["melodrama", "romance", "revenge", "family", "secret", "vertical", "short", "micro", "soap"],
    beats: [
      b("Hook", "Grab attention in the first seconds.", ["What line, image or shock opens the episode?", "Why can't the viewer scroll away?"], { key: "opening", at: 0.05 }),
      b("Escalation", "Raise the stakes fast.", ["What makes the situation worse, right now?"], { key: "rising", at: 0.4 }),
      b("Reveal or Turn", "A twist, a slap, a secret out.", ["What do we learn that changes things?"], { key: "midpoint", at: 0.7 }),
      b("Cliffhanger", "End on a question the viewer must have answered.", ["What is the question that makes them watch the next episode?"], { key: "cliffhanger", at: 0.97 }),
    ],
  },
  {
    id: "freytag", name: "Freytag's Pyramid", by: "Five-act classical drama", use: "film",
    summary: "Exposition, rising action, climax, falling action and resolution, the shape of classical tragedy.",
    oftenFor: "Tragedy, stage plays, period drama", genres: ["tragedy", "stage", "play", "theatre", "period", "historical", "classical", "epic"],
    beats: [
      b("Exposition", "The world, the people and the situation.", ["What does the audience need to know?"], { key: "setup", at: 0.05 }),
      b("Rising Action", "Conflicts build towards the turning point.", ["What builds the tension?"], { key: "rising", at: 0.3 }),
      b("Climax", "The turning point of the hero's fortunes.", ["Where does their fortune turn?"], { key: "climax", at: 0.5 }),
      b("Falling Action", "Consequences unfold.", ["What follows from the climax?"], { key: "complications", at: 0.7 }),
      b("Resolution / Catastrophe", "The ending: in tragedy, the downfall.", ["How does it end for them?"], { key: "resolution", at: 0.95 }),
    ],
  },
  {
    id: "kishotenketsu", name: "Kishōtenketsu", by: "East Asian four-part structure", use: "any",
    summary: "Introduction, development, twist and reconciliation; it doesn't need a central conflict.",
    oftenFor: "Literary, slice-of-life, quiet or reflective drama",
    genres: ["literary", "slice of life", "slice-of-life", "reflective", "quiet", "arthouse", "art house", "poetic"],
    beats: [
      b("Ki: Introduction", "Introduce the characters and setting.", ["Who and where?"], { key: "setup", at: 0.1 }),
      b("Shō: Development", "Develop them, without a big change yet.", ["What do we come to understand about them?"], { key: "rising", at: 0.35 }),
      b("Ten: Twist", "Something unexpected that puts everything in a new light.", ["What surprising element reframes what came before?"], { key: "midpoint", at: 0.65 }),
      b("Ketsu: Reconciliation", "Bring the parts together into a new understanding.", ["How do the first parts and the twist fit together?"], { key: "resolution", at: 0.9 }),
    ],
  },
];

/** The season arc for series (the season as one big story). Any structure can also be used for the season. */
export const SEASON_TEMPLATE: StructureTemplate = {
  id: "season-arc", name: "Season Arc", by: "The season as one story", use: "season",
  summary: "The season's big story: a premiere that hooks, escalation, a mid-season turn, a late crisis and a finale.",
  oftenFor: "Any series", genres: [],
  beats: [
    b("Premiere Hook", "What starts the season and hooks the audience.", ["What question will the season answer?", "Why must they keep watching?"], { key: "inciting", at: 0.05 }),
    b("Early Escalation", "The early episodes raise the stakes.", ["What gets worse over the first episodes?"], { key: "rising", at: 0.25 }),
    b("Mid-Season Turn", "A big reveal or reversal halfway through.", ["What changes everything mid-season?"], { key: "midpoint", at: 0.5 }),
    b("Late-Season Crisis", "Everything collapses before the finale.", ["What is the season's lowest point?"], { key: "pp2", at: 0.78 }),
    b("Finale", "The season's climax.", ["How is the season's question answered?"], { key: "climax", at: 0.95 }),
    b("Season Cliffhanger", "The hook into the next season.", ["What makes them wait for the next season?"], { key: "cliffhanger", at: 1 }),
  ],
};

export const BLANK_TEMPLATE: StructureTemplate = {
  id: "blank", name: "Blank (your own)", use: "any", summary: "Start empty and add your own beats.", oftenFor: "Your own house style", genres: [],
  beats: [b("Beat 1", "", [])],
};

export function allTemplates(): StructureTemplate[] { return [...STRUCTURE_TEMPLATES, SEASON_TEMPLATE, BLANK_TEMPLATE]; }

/** Built-in structures whose genres match the writer's Genre and tone. */
export function suggestedFor(genre: string): Set<string> {
  const text = genre.toLowerCase();
  if (!text.trim()) return new Set();
  return new Set(STRUCTURE_TEMPLATES.filter((template) => template.genres.some((word) => text.includes(word))).map((template) => template.id));
}
