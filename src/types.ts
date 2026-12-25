
export type ProjectType =
  | "feature-film" | "short-film" | "television-pilot" | "television-episode"
  | "limited-series" | "stage-play" | "audio-drama" | "commercial"
  | "documentary" | "youtube-documentary" | "micro-drama-series"
  | "general-script" | "blank-writing-project";

export interface ProjectManifest {
  schemaVersion: 1;
  application: "Olukotan";
  projectId: string;
  title: string;
  projectType: ProjectType;
  author: string;
  createdAt: string;
  updatedAt: string;
  primaryDocument: "screenplay.fountain";
  storageMode: StorageMode;
  language: "en-GB";
  pageSize: "A4" | "US Letter";
  screenplayStandard: "industry-standard";
  revisionMode: false;
  currentRevisionSet: null;
  importHistory: unknown[];
  exportHistory: unknown[];
}

export type ScreenplayPreset = "spec-script" | "shooting-script" | "uk-screenplay" | "us-screenplay" | "custom";
export type SceneNumberingMode = "automatic" | "manual" | "locked";
export type SceneNumberPosition = "left" | "right" | "both";
export type ExportFormat = "pdf" | "fdx" | "docx" | "rtf" | "fountain" | "txt" | "md" | "html";

export interface ScreenplaySettings {
  preset: ScreenplayPreset;
  sceneNumbers: {
    enabled: boolean;
    mode: SceneNumberingMode;
    position: SceneNumberPosition;
    showInEditor: boolean;
    showInExport: boolean;
    showInPrint: boolean;
    startAt: number;
  };
  pageNumbers: {
    enabled: boolean;
    position: "top-right" | "top-centre" | "bottom-right";
    startOnPage: 1 | 2 | "custom";
    customStartPage: number;
    firstVisibleNumber: number;
    hideOnFirstPage: boolean;
  };
  continueds: {
    character: "automatic" | "manual" | "off";
    dialogueMore: boolean;
    dialogueContinued: boolean;
    sceneContinued: "off" | "bottom" | "top-and-bottom";
  };
  capitalisation: {
    sceneHeadings: boolean;
    characters: boolean;
    transitions: boolean;
    shots: boolean;
    /** Capitalise the first letter of each sentence in action and dialogue. */
    sentences?: boolean;
  };
  revisions: {
    enabled: boolean;
    activeSetId: string | null;
    showMarks: boolean;
  };
  pagination: {
    pageSize: "A4" | "US Letter";
    viewMode: "page" | "continuous";
    /** Blank lines before scene headings (Final Draft default: 2). */
    sceneHeadingSpacing?: 1 | 2;
  };
  exportDefaults: {
    format: ExportFormat;
    includeTitlePage: boolean;
    includeSceneNumbers: boolean;
    includePageNumbers: boolean;
    includeScriptNotes: boolean;
    includeRevisionMarks: boolean;
    includeOmittedScenes: boolean;
  };
}

export interface SceneMetadata {
  sceneId: string;
  number?: string;
  numberingMode?: SceneNumberingMode;
  locked?: boolean;
  intExt?: string;
  location?: string;
  timeOfDay?: string;
  summary?: string;
  status?: "Draft" | "Needs Rewrite" | "Locked" | "Ready" | "Omitted" | "Production" | "Shot";
  colour?: string;
  tags?: string[];
  omitted?: boolean;
  /** Story day set by hand ("Day 3", "Night 1", "Flashback"); otherwise worked out from the headings. */
  storyDay?: string;
}

export interface RevisionSet {
  id: string;
  name: string;
  colour: string;
  mark: string;
  date?: string;
  hidden?: boolean;
}

export interface Beat {
  id: string;
  title: string;
  body?: string;
  colour?: string;
  /** Position on the old Beat Board canvas, in board pixels. Beats now appear on the Story Wall as sticky notes; this list is kept unchanged. */
  x: number;
  y: number;
  /** Scenes this beat is linked to. */
  sceneIds?: string[];
}

export interface LockedPageStart {
  /** Element whose line begins the page. */
  elementId: string;
  /** Wrapped-line index within that element where the page begins (0 = start of element). */
  line: number;
  label: string;
}

export interface PageLock {
  /** True once pages are locked; new material then creates A-pages. */
  locked: boolean;
  lockedAt?: string;
  /** Where each locked page began, in page order. */
  pageStarts: LockedPageStart[];
}

/** Per-element formatting (Format → Elements). Indents are inches from the page's left edge. */
export interface ElementStyle {
  left?: number;
  right?: number;
  spaceBefore?: number;
  align?: "left" | "center" | "right";
  spacing?: 1 | 1.5 | 2;
  caps?: boolean;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface HeaderFooterText { left: string; center: string; right: string }
export interface HeaderFooter { header: HeaderFooterText; footer: HeaderFooterText; showOnFirstPage: boolean }

export interface MoresContinuedsText { more: string; contd: string; sceneBottom: string; sceneTop: string }

export interface SmartTypeLists { characters: string[]; extensions: string[]; sceneIntros: string[]; locations: string[]; times: string[]; transitions: string[] }

export interface Macro { id: string; key: string; text: string; elementType?: string }
export interface Bookmark { id: string; name: string; elementId: string; createdAt: string }
export interface VoiceAssignment { voice?: string; rate?: number; pitch?: number }

export interface ProjectData {
  schemaVersion: 1;
  elementStyles?: Partial<Record<string, ElementStyle>>;
  font?: { family: string; size: number };
  headerFooter?: HeaderFooter;
  moresContinueds?: MoresContinuedsText;
  smartType?: SmartTypeLists;
  macros?: Macro[];
  bookmarks?: Bookmark[];
  voices?: Record<string, VoiceAssignment>;
  customWords?: string[];
  /** Page layout: margins in inches, and the "leading" cheat (extra or fewer lines per page). */
  pageLayout?: { top: number; bottom: number; headerFromTop: number; footerFromBottom: number; linesAdjust: number };
  screenplaySettings: ScreenplaySettings;
  scenes: SceneMetadata[];
  revisionSets: RevisionSet[];
  beats: Beat[];
  pageLock: PageLock;
  /** Where the screenplay was imported from. For FDX, non-script sections are kept so export can write them back. */
  importSource?: { format: "fdx" | "fountain"; fileName: string; importedAt: string; fdxTemplate?: string };
  /** Script breakdown: items (props, wardrobe, extras…) tagged on the script text. */
  breakdown?: { items: BreakdownItem[] };
  /** Shooting schedule: shoot days, each holding scene ids in shooting order. */
  schedule?: Schedule;
  /** Shot list and storyboard frames, per scene. */
  shots?: Shot[];
  /** Story Wall: character-led scene cards arranged into episodes or acts (see src/lib/story-wall.ts). */
  storyWall?: StoryWall;
  /** Profolio (Character Bible): the cast's character profiles, built before the Story Wall and the script. */
  /** Story Idea: the first stage, before Profolio. The writer's idea in prose, however messy, plus an optional synopsis. */
  idea?: StoryIdea;
  /** Structure: the story's shape (beat sheet), between Profolio and the Story Wall. */
  /** World: locations, rules, history, glossary and the story so far (between Profolio and Structure). */
  world?: StoryWorld;
  structure?: StoryStructure;
  /** Pitch Pack: one-sheet, synopsis, treatment and pitch deck, built from the writer's own words. */
  /** Review: self-coverage reports (the AI reader's coverage, with the writer's own ratings), newest last. */
  review?: ScriptReview;
  pitch?: PitchPack;
  /** Named drafts: whole-project snapshots the writer saved (newest last). */
  drafts?: ProjectDraft[];
  /** The draft the writer is working on (the last saved or restored). */
  currentDraftId?: string;
  /** Put the draft name and date on the title page when saving a draft (default on). */
  draftOnTitlePage?: boolean;
  profolio?: Profolio;
  productionSnapshots: { createdAt: string; reason: string; screenplay: string }[];
}

export const defaultScreenplaySettings = (): ScreenplaySettings => ({
  preset: "spec-script",
  sceneNumbers: { enabled: false, mode: "automatic", position: "both", showInEditor: true, showInExport: true, showInPrint: true, startAt: 1 },
  pageNumbers: { enabled: true, position: "top-right", startOnPage: 2, customStartPage: 1, firstVisibleNumber: 1, hideOnFirstPage: true },
  continueds: { character: "automatic", dialogueMore: true, dialogueContinued: true, sceneContinued: "off" },
  capitalisation: { sceneHeadings: true, characters: true, transitions: true, shots: true, sentences: true },
  revisions: { enabled: false, activeSetId: null, showMarks: true },
  pagination: { pageSize: "A4", viewMode: "page", sceneHeadingSpacing: 2 },
  exportDefaults: { format: "pdf", includeTitlePage: true, includeSceneNumbers: true, includePageNumbers: true, includeScriptNotes: false, includeRevisionMarks: false, includeOmittedScenes: false },
});

export type StoryCardStatus = "Draft" | "In review" | "Approved" | "Needs review";
export interface StoryWallCharacter {
  id: string; name: string;
  /** Visible card prefix (MARA → MARA-01). Never changes a card's existing reference. */
  prefix: string; color: string; hierarchy: string;
  /** The character's own story movements, in chronological order. */
  movements: string[];
}
export interface StoryWallContainer {
  id: string; name: string; kind: "episode" | "act" | "sequence";
  /** Optional working title ("The Debt"), shown beside the name. */
  title?: string;
  /** Optional one-line summary (e.g. from an AI rough cut). */
  summary?: string;
  /** Optional outline beats from an AI rough cut (cold open, act turns, climax, cliffhanger…), used to re-assemble it. */
  beats?: { beat: string; text: string }[];
  /**
   * The arrangement this episode belongs to. Episodes without it are shared (the original wall, as before). An arrangement
   * with episodes of its own (e.g. an AI rough cut) shows only those; the others show the shared ones.
   */
  arrangementId?: string;
}
/** A source card: what happens. Where it sits on the wall is a separate placement. */
export interface StoryWallCard {
  id: string;
  /** "note" is a plain sticky note (free text and a colour; no character, reference or chronology). Default "scene". */
  kind?: "scene" | "note";
  /** Sticky-note colour. */
  colour?: string;
  /** Visible, stable reference (MARA-03). Kept when the owner changes. */
  ref: string;
  shortTitle: string; description: string;
  /** Owning character ("" when the card has none yet). */
  ownerId: string; participants: string[];
  movement: string;
  /** Position in the story's own chronology (independent of presentation order). */
  chronology: number;
  status: StoryCardStatus; heading?: string; notes?: string;
  /** Where the card came from; imported text is kept exactly as written. */
  source?: { mode: "manual" | "B" | "script" | "beat" | "character-story"; filename?: string; importedAt?: string; sceneId?: string; beatId?: string; sceneIds?: string[];
    /** For character-story imports: whose story it was, and whether the pieces were written by AI (otherwise the writer's own words). */
    characterId?: string; ai?: boolean };
  /** For a shared scene: the ids of the source cards it combines (both are kept). */
  sharedFrom?: string[];
  /** Optional: the Structure story beat this card serves. Set only by the writer. */
  beatId?: string;
  /** Set when the writer applied an AI fix to this card's text: the text before, and why. "Restore original" puts it back. */
  aiEdit?: { original: string; reason: string };
}
/** Placements in presentation order. A card with no placement is unassigned. */
/**
 * `scene` is the card's scene number in this arrangement ("EP-01 Sc.03"), given once the writer confirms the episode.
 * It sits on the placement, not the card, so the character's reference (JOCHEBED-01) is never changed: taking the card
 * out of the episode removes the scene number and the reference shows again.
 */
export interface StoryWallArrangement { id: string; name: string; placements: { cardId: string; containerId: string; scene?: string }[] }
export interface StoryWall {
  schemaVersion: 1;
  format: string; runtimeTarget?: string; logline?: string;
  characters: StoryWallCharacter[]; containers: StoryWallContainer[]; cards: StoryWallCard[];
  arrangements: StoryWallArrangement[]; activeArrangementId: string;
  /**
   * The writer's locked arrangement ("Main"), which Structure, Pitch Pack and World read whatever is open on the wall.
   * Unset on older walls: then it's the first arrangement using the shared episodes.
   */
  mainArrangementId?: string;
  /** Highest reference number used per prefix, so a deleted card's reference is never given to another card. */
  refCounters?: Record<string, number>;
}

/** One planned shot. Its label (12A, 12B…) comes from the scene number and its place in the scene. */
export interface Shot {
  id: string; sceneId: string;
  size?: string; angle?: string; movement?: string; lens?: string; equipment?: string;
  description?: string; cast?: string; notes?: string;
  /** Storyboard frame: a small JPEG as a data URL (sketch or reference photo). */
  image?: string;
  done?: boolean;
}
export interface ShootDay { id: string; sceneIds: string[]; note?: string; callSheet?: CallSheetDay; report?: DayReport }
export type SceneShootStatus = "complete" | "part" | "not-shot";
/** Daily production report: what actually happened on a shoot day. Times are free text. */
export interface DayReport {
  scenes?: Record<string, SceneShootStatus>;
  sceneNotes?: Record<string, string>;
  crewCall?: string; firstShot?: string; lunch?: string; wrap?: string;
  notes?: string;
  /** True once the day has been reported (counts towards progress). */
  filed?: boolean;
}
/** What a call sheet needs for one shoot day that the script can't tell us. Times are free text ("06:30"). */
export interface CallSheetDay {
  crewCall?: string; shootingCall?: string; lunch?: string; wrap?: string;
  weather?: string; sunrise?: string; sunset?: string; notes?: string;
  /** Per character (upper case): pick-up, make-up and on-set times. */
  cast?: Record<string, { pickup?: string; makeup?: string; onSet?: string }>;
  /** Per crew member (id): a call time different from the crew call. */
  crewCalls?: Record<string, string>;
}
/** Production details printed on every call sheet. */
export interface CallSheetProduction { company?: string; director?: string; producer?: string; firstAd?: string; contacts?: string; hospital?: string; safety?: string;
  /** Country code used for local phone numbers when opening WhatsApp, e.g. "234" (Nigeria) or "44" (UK). */
  countryCode?: string }
/** A crew member on the production's contact list. */
export interface CrewMember { id: string; name: string; role?: string; department?: string; phone?: string; email?: string; notes?: string; /** Day rate, in the budget's currency. */ rate?: number }
export type BudgetUnit = "day" | "week" | "flat" | "item";
/** A budget line typed in by hand (catering, equipment hire, post-production…). */
export interface BudgetLine { id: string; group: string; description: string; rate?: number; unit?: BudgetUnit; quantity?: number }
export interface Budget { currency?: string; contingency?: number; lines?: BudgetLine[] }
export interface Schedule {
  days: ShootDay[];
  /** First shoot day, as YYYY-MM-DD. */
  startDate?: string;
  /** Days of the week with no shooting (0 = Sunday … 6 = Saturday). */
  daysOff?: number[];
  /** Target pages per shoot day for auto-schedule, in eighths. */
  eighthsPerDay?: number;
  production?: CallSheetProduction;
  /** Address and notes per set (as shown on the stripboard). */
  locations?: Record<string, { address?: string; notes?: string; /** Location fee per shoot day. */ rate?: number }>;
  /** Actor and phone per character (upper case). */
  actors?: Record<string, { actor?: string; phone?: string; email?: string; notes?: string; /** Day rate. */ rate?: number }>;
  /** Crew contact list. */
  crew?: CrewMember[];
  budget?: Budget;
}

/** A breakdown item, e.g. a prop or a costume. Tags in the script text point at its id. */
export interface BreakdownItem { id: string; category: string; name: string; notes?: string; /** Cost for the budget: per shoot day it is needed, or once. */ rate?: number; rateUnit?: "day" | "flat" }

export const defaultProjectData = (): ProjectData => ({ schemaVersion: 1, screenplaySettings: defaultScreenplaySettings(), scenes: [], revisionSets: [], beats: [], pageLock: { locked: false, pageStarts: [] }, productionSnapshots: [] });

const KNOWN_DATA = new Set<string>(["schemaVersion", "scenes", "revisionSets", "beats", "pageLock", "importSource", "breakdown", "schedule", "shots", "storyWall", "profolio", "idea",
  "structure", "world", "pitch", "review", "drafts", "currentDraftId", "draftOnTitlePage", "elementStyles", "font", "headerFooter", "moresContinueds", "smartType", "macros", "bookmarks",
  "voices", "customWords", "pageLayout", "productionSnapshots", "screenplaySettings"] satisfies (keyof ProjectData)[]);

export function migrateProjectData(value?: Partial<ProjectData>): ProjectData {
  const defaults = defaultProjectData();
  const settings = value?.screenplaySettings;
  // Parts this version doesn't know (written by a newer one on another device) are carried along untouched, never dropped.
  const unknown = Object.fromEntries(Object.entries(value ?? {}).filter(([key]) => !KNOWN_DATA.has(key)));
  return {
    ...unknown,
    schemaVersion: 1,
    scenes: Array.isArray(value?.scenes) ? value.scenes : [],
    revisionSets: Array.isArray(value?.revisionSets) ? value.revisionSets : [],
    beats: Array.isArray(value?.beats) ? value.beats : [],
    pageLock: value?.pageLock && Array.isArray(value.pageLock.pageStarts) ? value.pageLock : { locked: false, pageStarts: [] },
    ...(value?.importSource ? { importSource: value.importSource } : {}),
    ...(value?.breakdown && Array.isArray(value.breakdown.items) ? { breakdown: value.breakdown } : {}),
    ...(value?.schedule && Array.isArray(value.schedule.days) ? { schedule: value.schedule } : {}),
    ...(Array.isArray(value?.shots) ? { shots: value.shots } : {}),
    ...(value?.storyWall && Array.isArray(value.storyWall.cards) && Array.isArray(value.storyWall.arrangements) ? { storyWall: value.storyWall } : {}),
    ...(value?.profolio && Array.isArray(value.profolio.characters) ? { profolio: value.profolio } : {}),
    ...(value?.idea && typeof value.idea.dump === "string" ? { idea: value.idea } : {}),
    ...(value?.structure && value.structure.film && Array.isArray(value.structure.film.beats) ? { structure: value.structure } : {}),
    ...(value?.world && Array.isArray(value.world.locations) && Array.isArray(value.world.rules) ? { world: value.world } : {}),
    ...(value?.pitch && Array.isArray(value.pitch.comps) && Array.isArray(value.pitch.images) ? { pitch: value.pitch } : {}),
    ...(value?.review && Array.isArray(value.review.reports) ? { review: value.review } : {}),
    ...(Array.isArray(value?.drafts) ? { drafts: value.drafts.filter((item: ProjectDraft) => item && typeof item.screenplay === "string" && typeof item.data === "string") } : {}),
    ...(typeof value?.currentDraftId === "string" ? { currentDraftId: value.currentDraftId } : {}),
    ...(typeof value?.draftOnTitlePage === "boolean" ? { draftOnTitlePage: value.draftOnTitlePage } : {}),
    ...(["elementStyles", "font", "headerFooter", "moresContinueds", "smartType", "macros", "bookmarks", "voices", "customWords", "pageLayout"] as const)
      .reduce((out, key) => (value && value[key] !== undefined ? { ...out, [key]: value[key] } : out), {} as Partial<ProjectData>),
    productionSnapshots: Array.isArray(value?.productionSnapshots) ? value.productionSnapshots : [],
    screenplaySettings: {
      ...defaults.screenplaySettings, ...settings,
      sceneNumbers: { ...defaults.screenplaySettings.sceneNumbers, ...settings?.sceneNumbers },
      pageNumbers: { ...defaults.screenplaySettings.pageNumbers, ...settings?.pageNumbers },
      continueds: { ...defaults.screenplaySettings.continueds, ...settings?.continueds },
      capitalisation: { ...defaults.screenplaySettings.capitalisation, ...settings?.capitalisation },
      revisions: { ...defaults.screenplaySettings.revisions, ...settings?.revisions },
      pagination: { ...defaults.screenplaySettings.pagination, ...settings?.pagination },
      exportDefaults: { ...defaults.screenplaySettings.exportDefaults, ...settings?.exportDefaults },
    },
  };
}

export type StorageMode = "local" | "google-drive" | "onedrive" | "dropbox" | "external" | "unknown";

export interface ProjectPayload {
  manifest: ProjectManifest;
  screenplay: string;
  projectPath: string;
  readOnly: boolean;
  /** Why, when it isn't the folder (the project is open in another tab). */
  readOnlyReason?: string;
  /** Changes with every save. Handed back when saving, so a project changed by someone else is never overwritten. */
  modifiedAt: number;
  /** Unsaved work found on opening. projectData is missing in copies written by older versions, which kept only the script. */
  recovery?: { content: string; modifiedAt: number; projectData?: ProjectData };
  projectData?: ProjectData;
}

export interface RecentProject {
  projectId: string;
  title: string;
  projectType: ProjectType;
  path: string;
  storageMode: StorageMode;
  lastOpenedAt: string;
  modifiedAt: string;
  pinned: boolean;
  pageCount: number;
}

export interface CreateProjectInput {
  parentPath: string;
  title: string;
  projectType: ProjectType;
  author: string;
}

export interface ToolbarPrefs { showToolbar: boolean; showRuler: boolean; showStatusBar: boolean; hidden: string[] }

export interface AppSettings {
  supabaseUrl?: string;
  supabaseKey?: string;
  collaboratorName?: string;
  toolbar?: ToolbarPrefs;
  spellCheckAsYouType?: boolean;
  backupsToKeep?: number;
  /** Minutes between automatic backups (desktop). */
  backupMinutes?: number;
  zoom?: number;
  defaultProjectFolder: string;
  defaultAuthor: string;
  theme: "system" | "light" | "dark";
  autosaveSeconds: number;
  googleClientId: string;
  driveSyncEnabled: boolean;
}


// ── Profolio (Character Bible) ────────────────────────────────────────────────────────────────
export type ProfolioImportance = "Main" | "Supporting" | "Minor";
export type ProfolioTension = "Low" | "Medium" | "High" | "Volatile";
export interface ProfolioRelationship { id: string; targetId: string; type: string; tension: ProfolioTension; notes: string }
/** The 15 character-bible fields always shown on a profile (the writer's own list), in order. */
export interface ProfolioBible {
  name: string; aliases: string; sex: string; age: string; physicalDescription: string; religion: string; relationshipStatus: string;
  education: string; occupation: string; likes: string; dislikes: string; personality: string; hobbies: string; goal: string; obstacle: string; history: string;
}
/** Folded sections, opened only when needed. */
export interface ProfolioDepth {
  concept: string; need: string; flaw: string; fear: string; secrets: string; wound: string; arcStart: string; arcEnd: string; pressure: string; stakes: string;
  wardrobe: string; mannerisms: string; voice: string;
}
export interface ProfolioCharacter extends ProfolioBible, ProfolioDepth {
  id: string; importance: ProfolioImportance; role: string; colour: string;
  /** An uploaded picture, resized and kept in the project (data URL). */
  picture?: string;
  relationships: ProfolioRelationship[]; notes: string;
  /** Where an imported character came from (e.g. a Profolio backup), for reference. */
  importedFrom?: string;
  createdAt: string; updatedAt: string;
}
export interface Profolio { schemaVersion: 1; characters: ProfolioCharacter[] }

/** Story Idea (the stage before Profolio). Everything is the writer's own text; the extras are optional. */
export interface StoryIdea {
  schemaVersion: 1;
  /** Anything goes: half-thoughts, scenes, lines. Rich text markers like the Story Wall (**bold**, *italic*). */
  dump: string;
  /** The tidier telling, written by the writer when ready. */
  synopsis: string;
  workingTitle: string; logline: string; genre: string; setting: string; themes: string;
  updatedAt: string;
}

/** One story beat in the writer's structure. `what` and `questions` come from the template; `text` is the writer's. */
export interface StructureBeat { id: string; key?: string; title: string; what: string; questions: string[]; group?: string; at?: number; text: string }
export interface StructureOutline {
  templateId: string; templateName: string; beats: StructureBeat[];
  /** Beats kept from an earlier structure that didn't fit the new one. Nothing the writer wrote is lost. */
  leftovers: StructureBeat[];
}
export interface StructureEpisode { id: string; label: string; outline: StructureOutline }
export interface StoryStructure {
  schemaVersion: 1;
  mode: "film" | "series";
  film: StructureOutline;
  season: StructureOutline;
  /** Template each new episode starts from. */
  episodeTemplateId: string;
  episodes: StructureEpisode[];
  /** Page or time targets, off by default so a first draft isn't written to the clock. */
  showTargets: boolean; targetUnit: "pages" | "minutes"; length: number; episodeLength: number;
  updatedAt: string;
}

/** A comparable title ("comp") for the pitch. `confirmed` means it was found on Wikipedia with a matching title. */
export interface PitchComp { id: string; title: string; year?: string; kind?: string; description?: string; why?: string; url?: string; source: "search" | "ai" | "manual"; confirmed?: boolean }
export interface PitchImage { id: string; dataUrl: string; caption: string; kind: "tone" | "character" | "reference" }
export interface PitchContact { name: string; company: string; email: string; phone: string; website: string }
export interface PitchPack {
  schemaVersion: 1;
  title: string; logline: string; genre: string; formatLength: string;
  comps: PitchComp[]; compsLine: string; whyNow: string; audience: string; aboutWriter: string;
  contact: PitchContact;
  /** One-sheet's short synopsis, the full synopsis, and the treatment (lines starting "# " are headings). */
  oneSheetSynopsis: string; synopsis: string; treatment: string;
  images: PitchImage[];
  /** Profolio characters shown in the pitch (default: the main characters). */
  characterIds?: string[];
  /** Pitch deck slides the writer left out. */
  deckSkip: string[];
  /** Series / story bible: the parts only the bible needs. The rest comes from the other stages. */
  bible?: PitchBible;
  updatedAt: string;
}

/**
 * A named draft: the whole project as it was (script as Fountain text, everything else as JSON). Pictures are left out
 * to keep the project small; restoring keeps the current ones.
 */
export interface ProjectDraft { id: string; name: string; note: string; createdAt: string; screenplay: string; data: string; pages: number; words: number }

export interface WorldLocation { id: string; name: string; setting: "" | "INT" | "EXT" | "INT/EXT"; description: string; picture?: string; notes: string }
export interface WorldRule { id: string; rule: string; broken: string }
export interface GlossaryTerm { id: string; term: string; language: string; meaning: string; pronunciation: string }
export interface WorldTimelineEvent { id: string; when: string; what: string }
export interface StoryWorld {
  schemaVersion: 1;
  locations: WorldLocation[]; rules: WorldRule[];
  /** Backstory as prose, plus an optional simple timeline. */
  history: string; timeline: WorldTimelineEvent[];
  glossary: GlossaryTerm[];
  /** "Story so far" recaps for later seasons. */
  storySoFar: { id: string; season: string; text: string }[];
  /** The welcome and Start here checklist were closed; gentle flags were switched off. */
  welcomeClosed?: boolean; flagsOff?: boolean;
  updatedAt: string;
}

export interface PitchBible {
  storyEngine: string; tone: string; themes: string; futureSeasons: string;
  /** The season as one story (series), started from the Structure season beats. */
  seasonArc: string;
  /** One written summary per episode, started from that episode's Structure beats. */
  episodes: { id: string; label: string; text: string }[];
  /** Bible sections the writer left out. */
  skip: string[];
}

export type CoverageGrade = "Excellent" | "Good" | "Fair" | "Poor";
export type CoverageArea = "Premise" | "Story" | "Structure" | "Characters" | "Dialogue" | "Pacing";
export interface CoverageIssue {
  id: string; title: string;
  /** Scene numbers (1 = first scene) where it shows; only numbers that exist in the script are kept. */
  scenes: number[]; cause: string; question: string;
  status?: "fixed" | "disagree" | "later";
}
export interface CoverageReport {
  id: string; createdAt: string; provider: string; format: string; focus: string;
  /** The draft that was read (File → Drafts…), if any. */
  draftId?: string; draftName?: string;
  pages: number; scenes: number;
  readerLogline: string; writerLogline: string;
  grid: { area: CoverageArea; grade: CoverageGrade; why: string }[];
  /** The writer's own ratings, given before reading the report (optional). */
  selfGrid?: Partial<Record<CoverageArea, CoverageGrade>>;
  strengths: string[]; issues: CoverageIssue[];
  threads: { text: string; scenes: number[] }[];
  formatChecks: { check: string; ok: boolean; note: string }[];
  verdict?: "Recommend" | "Consider" | "Pass"; verdictWhy?: string;
}
export interface ScriptReview { schemaVersion: 1; reports: CoverageReport[]; showVerdict: boolean }
