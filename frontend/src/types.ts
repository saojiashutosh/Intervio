export type VizId =
  | 'index' | 'isolation' | 'lock' | 'replication' | 'sharding' | 'nplus1' | 'oncommit'
  | 'er' | 'fk' | 'normalize' | 'denorm' | 'types' | 'constraints' | 'sqlnosql' | 'plan' | 'atomic' | 'cache' | 'pagination' | 'security' | 'sysdesign' | 'migrate' | 'bigo' | 'algo' | 'scenes' | 'stage'

export interface QA { id: number; topic: string; q: string; a: string }

export interface Concept {
  slug: string
  n: number
  level: number
  week: string
  title: string
  tagline: string
  explain: string[]
  /** A plain-words opener: one sentence, an everyday story, and what each part of the story stands for. */
  everyday?: { plain: string; story: string; maps: [string, string][]; words?: [string, string][] }
  key_points: string[]
  sql: { title: string; code: string; lang?: string }[]
  django: { title: string; code: string; note?: string }
  exercise: string
  pitfalls: string[]
  viz: VizId | ''
  lab?: VizId | ''
  scenes: Scene[] | StageScene[]
  interview: QA[]
  hours: number
  priority: number
  references: Reference[]
  basis: string
  sources: string[]
}

export interface Track { slug: string; title: string; blurb: string }

/** Data-driven animation: a scene is a predict question plus steps made of simple blocks. */
export type Block =
  | { t: 'text'; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'code'; lang?: string; code: string; title?: string }
  | { t: 'table'; title: string; cols: string[]; rows: (string | number | null)[][]; tones?: (string | null)[]; note?: string }
  | { t: 'flow'; nodes: { label: string; state?: 'on' | 'done' | 'idle' | 'bad' }[] }
  | { t: 'chips'; items: { k: string; v: string; tone?: string }[] }
export interface SceneStep { title: string; note: string; blocks: Block[] }
export interface Scene {
  id: string
  title: string
  predict?: { question: string; options: string[]; answer: number; why: string }
  steps: SceneStep[]
}

export interface Level {
  track: string
  level: number
  title: string
  weeks: string
  blurb: string
  project: string
  project_goals: string[]
  acceptance: string[]
}

export interface SqlExercise { n: number; prompt: string; hint: string; solution: string }
export interface Drill { name: string; strong: string }

export interface Content {
  tracks: Track[]
  levels: Level[]
  concepts: Concept[]
  exercises: SqlExercise[]
  drills: Drill[]
  general_questions: QA[]
  sources: Source[]
  level_bands: LevelBand[]
  domains: Domain[]
  notes: Record<string, string>
}

export interface Card {
  id: number; q: string; a: string; topic: string
  concept: string | null; box: number; is_new: boolean
}
export interface CardStats { total: number; new: number; due: number; mastered: number }

export interface Reference { title: string; url: string; kind: string }

export interface Source {
  key: string; title: string; url: string; publisher: string
  kind: 'official' | 'survey' | 'book' | 'curriculum' | 'community-guide' | 'prep-guide' | 'job-post'
  checked: 'read' | 'snippet'
  used_for: string
}
export interface LevelBand { band: '0-2' | '2-5' | '5+'; label: string; title: string; focus: string; sources: string[] }
export interface DomainTopic { band: '0-2' | '2-5' | '5+'; area: string; topic: string; detail: string; app: string; sources: string[] }
export interface Domain { slug: string; title: string; blurb: string; sources: string[]; topics: DomainTopic[] }

/* ---- Stage: a data-driven isometric diagram you step through (viz: "stage") ---- */
export type Tone = 'blue' | 'orange' | 'purple' | 'green' | 'yellow' | 'grey' | 'red' | 'teal'
export type NodeKind = 'cube' | 'db' | 'crowd' | 'device' | 'dot' | 'zone' | 'ring' | 'table' | 'class'
export interface StageNode {
  id: string; kind: NodeKind; x: number; y: number
  /** Height above the floor in px, so items can be piled up (a stack). */
  z?: number
  /** Where (px offset) the item comes in from when it appears, and where it goes when it leaves. Default for a list tile: from above, and back up. */
  enter?: [number, number]; exit?: [number, number]
  label?: string; icon?: string; tone?: Tone
  /** First step (0-based) on which the node is visible, and the last. */
  from?: number; until?: number
  /** zone: width and depth in cells (icon "well": an open-top box for a stack, r = wall height in px; icon "lane": a tray for a queue, w and h in screen cells, n = 0 none, 1 arrows right, 2 arrows both ways; icon "platform": a raised slab 30 px thick that a pile stands on; icon "tray": a low slab 14 px thick that holds one or more blocks). ring: radius in cells. crowd: number of people drawn. */
  w?: number; h?: number; r?: number; n?: number
  // Architecture scenes (scene.arch): a zone's w and h are in columns and rows; a card's w, if set, is its width in px so cards in one column line up.
  /** When this node moves between steps it flies in an arc instead of gliding in a straight line. */
  arc?: boolean
  /** kind "table" (architecture scenes): a database table drawn as a card with its columns and rows. Each step can replace the rows through `patch.rows`. */
  table?: { cols: string[]; rows: TableRow[] }
  /** kind "class" (architecture scenes): a class drawn as a card with its fields above a line and its methods below it. Each step can replace the members through `patch.members`. */
  cls?: { members: ClassMember[] }
}
/** One line of a class card: a field or a method, as the code would write it. `op` says what is happening to it on this step. */
export interface ClassMember { id: string; text: string; sec: 'field' | 'method'; op?: TableRow['op'] }
/** One row of a table card. `op` says what is happening to it on this step; `hot` lists the cells (by index) that just changed or are being read. */
export interface TableRow { id: string; cells: string[]; op?: 'insert' | 'update' | 'delete' | 'read' | 'dim'; hot?: number[] }
/** Chart scenes (scene.chart). An axis: its label, its range, optional tick values, and whether it is a log scale (then `ticks` should be given). */
export interface ChartAxis { label: string; min: number; max: number; ticks?: number[]; log?: boolean }
/** A named run of points. `dots` draws a scatter; the default draws a line through them. */
export interface ChartSeries { id: string; label?: string; tone?: Tone; kind?: 'line' | 'dots'; dash?: boolean; pts: [number, number][] }
export interface ChartPanel { id: string; title: string; x: ChartAxis; y: ChartAxis; series: ChartSeries[] }
/** Something drawn over the series on one step. dot: a point at `at`. line: from `at` to `to`. band: the box with corners `at` and `to`. The id is kept from step to step, so a mark moves instead of jumping. */
export interface ChartMark { id: string; kind: 'dot' | 'line' | 'band'; at: [number, number]; to?: [number, number]; label?: string; tone?: Tone; dash?: boolean }
/** What one panel shows on one step. A step that does not mention a panel leaves it as it was. `show` lists the series on view (an id, or an id with the number of points to draw). */
export interface ChartShow { title?: string; x?: ChartAxis; y?: ChartAxis; note?: string; show?: (string | { id: string; upto: number })[]; marks?: ChartMark[] }
export interface Pill { text: string; tone?: Tone; icon?: string }
export interface NodePatch {
  x?: number; y?: number; z?: number; label?: string; tone?: Tone
  pill?: Pill | null
  /** 0-100 load meter shown above the node. */
  load?: number | null
  status?: 'ok' | 'down' | 'hot' | 'dim' | 'live'
  hidden?: boolean
  /** Table cards: the rows shown from this step on (a new list replaces the old one; the row order is the display order), and the column the rows are sorted by. */
  rows?: TableRow[]
  /** Class cards: the fields and methods shown from this step on (a new list replaces the old one). */
  members?: ClassMember[]
  sort?: { col: number; dir: 'asc' | 'desc' }
}
export interface StageLink {
  a: string; b: string; dir?: 'to' | 'both' | 'none'; dash?: boolean; label?: string; from?: number; until?: number
  /** Sequence scenes: the message's colour (a legend kind), and whether it opens (true) or does not open (false) an activation bar on its receiver. A dashed message is a reply. */
  kind?: string; act?: boolean
  /** Architecture scenes: draw this arrow (and any packet that follows it) as a lane around the outside, so a return path does not cross the cards between. */
  via?: 'below' | 'above' | 'left' | 'right'
}
/** One kind of packet travelling along a path of node ids, repeating while the step is on screen. */
export interface Flow {
  path: string[]; kind: string; n?: number; delay?: number
  /** Architecture scenes: draw this flow as a lane around the outside of the cards (a response or an error going back to its caller). */
  via?: 'below' | 'above' | 'left' | 'right'
  /** Network scenes: the packet's name and a short detail shown in its box, plus the row it adds to the packet table. */
  label?: string; sub?: string; info?: string; size?: string; at?: string
  /** The packet's bytes as hex, and the same bytes explained layer by layer (start and len are byte offsets). */
  hex?: string
  layers?: { name: string; start: number; len: number; fields: [string, string][] }[]
}
export interface Hud { k: string; v: string; tone?: 'good' | 'warn' | 'bad' }
export interface StageStep {
  title: string
  short?: string
  tag: 'problem' | 'technique' | 'solution' | 'insight' | 'case'
  body: string[]
  callout?: { kind: 'tip' | 'warn' | 'insight'; text: string }
  hud?: Hud[]
  /** The id of the operation this step is doing: it lights up in the scene's operations panel. */
  op?: string
  set?: Record<string, NodePatch>
  /** Chart scenes: what each panel (by id) shows from this step on. */
  chart?: Record<string, ChartShow>
  flows?: Flow[]
  card?: { title: string; lines: string[]; hl?: number[] }
  /** Further cards for a step that needs more than one (for example a table and a snippet). */
  cards?: { title: string; lines: string[]; hl?: number[] }[]
  changes?: string[]
  predict?: { question: string; options: string[]; answer: number; why: string }
  /** What to look at in the picture on this step, one short line each. Optional: without it the panel is worked out from the step's own flows and changes. */
  look?: string[]
}
/** Cost of the structure or algorithm a scene shows. Only DSA scenes with a standard cost carry one. */
export interface Complexity { rows: { op: string; time: string; space?: string }[]; note?: string }
export interface StageScene {
  kind: 'stage'
  id: string
  title: string
  legend: { kind: string; label: string }[]
  learn: { text: string; at: number }[]
  /** A small panel listing the operations of a structure (push, pop, ...). The one named by a step's `op` is lit. */
  ops?: { id: string; label: string; icon?: string }[]
  /** Marks a networking scene: a dark blueprint canvas with line-art devices, labelled packets, a packet table and a sequence view. */
  net?: { title?: string }
  /** Marks an architecture scene: labelled component cards inside grouped containers, drawn flat (nodes x and y are columns and rows). */
  arch?: { title?: string; /** The order of the cards in the one-column phone layout. Without it, cards follow the order the traffic first reaches them. */ order?: string[] }
  /** Marks a sequence diagram: nodes are the participants (left to right by x), links are the messages (top to bottom, in order). A message shows only on its own step unless `keep` is set, which makes the diagram grow. */
  seq?: { keep?: boolean }
  /** Marks a state diagram (drawn as an architecture scene): the node ids that are states. The one with status "live" is the current state; a trail of visited states sits under the picture. */
  state?: { states: string[] }
  /** Marks a pipeline (drawn as an architecture scene): the node ids of the stages in order. A strip above the picture shows each stage as done, running, retrying, failed or skipped. */
  pipe?: { stages: string[] }
  /** Marks a chart scene: the panels (axes and series) drawn instead of cards. Each step says what to show through `step.chart`. */
  chart?: { panels: ChartPanel[] }
  complexity?: Complexity
  nodes: StageNode[]
  links: StageLink[]
  steps: StageStep[]
}


export interface ProblemRow { slug: string; title: string; difficulty: 'easy' | 'medium' | 'hard'; concept: string | null; concept_title: string | null; cases: number }
export interface ProblemFull extends Omit<ProblemRow, 'cases'> {
  statement: string
  examples: { input: string; output: string; note?: string }[]
  starter: string
  prelude: string
  cases: { name: string; code: string }[]
  hints: string[]
  solution: string
  notes: string
}
