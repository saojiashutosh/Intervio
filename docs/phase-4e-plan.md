# Phase 4E plan: migrating the 33 P2 lessons

Status: **plan only, for review.** No lesson, component or test has been changed in this phase.
Source: `docs/curriculum-visual-audit.md` (regenerated after Phase 4D) and `backend/content/concepts.json`.

## 1. Where we stand

- 220 lessons: 65 already compliant, 108 correct as is (blocks and platforms), 47 still to migrate.
- Of the 47: 0 are P1, **33 are P2**, 14 are P3. This plan covers only the 33.
- The audit table lists 35 rows marked P2. Two of them (`lld-vending-machine`, `python-asyncio`) were finished in Phase 4C and only keep the old label. They are not in this plan. The audit generator should show them as done (a small fix for the end of Phase 4E).
- Every one of the 33 is still isometric today: 29 have one scene and 4 have three scenes (`spark-batch`, `infrastructure-as-code`, `python-internals`, `ml-fundamentals`). Together they have 282 steps.

## 2. The 33 lessons, grouped

By domain: database 13, lld 5, frontend 4, ml 4, data 3, python-django 2, cs-core 1, devops 1.

By recommended picture:

| Picture | Lessons | Count |
|---|---|---|
| TableView (table cards, with ArchViz around them) | er-modelling, keys, normalization, denormalization, constraints, sql-vs-nosql, data-star-schema, indexing | 8 |
| SequenceView | isolation, locks-mvcc, concurrency-basics, prod-ops, lld-ticket-booking, js-utility-functions | 6 |
| StateDiagram | lld-state-machine | 1 |
| PipelineView | explain, pandas-ingestion (and one scene each in spark-batch, infrastructure-as-code, ml-fundamentals) | 2 + 3 scenes |
| ArchViz | system-design, web-security, frontend-testing, react-state-management, spark-batch, infrastructure-as-code, python-internals | 7 |
| Class cards inside ArchViz (new) | oop-solid, design-patterns, lld-parking-lot, django-model-design | 4 |
| ChartView (new) | ml-gradient-descent, ml-fundamentals, ml-generalization-regularization, ml-metrics-experimentation | 4 |
| Needs a decision | css-layout-responsive | 1 |

Lessons that use only what we already have: **24 of 33** (the first three batches).

## 3. Which new components are really needed

The brief says: build nothing without a lesson that needs it. After reading the lessons, my answer is:

| Candidate | Verdict | Why |
|---|---|---|
| **ChartView** | **Build, small.** | `ml-gradient-descent` cannot be told without a loss curve and a marker that steps downhill. Three more lessons use the same idea: a train-versus-held-out curve (`ml-fundamentals`), a penalty curve (`ml-generalization-regularization`), a threshold and p-value-over-time chart (`ml-metrics-experimentation`). Four lessons, one component. Confusion matrices do **not** need it: they are tables. |
| **ClassDiagramView** | **Do not build the whole view. Build a ClassCard.** | The class lessons are really boxes with arrows labelled "implements", "has", "uses". ArchViz already draws those. What is missing is a card with a name, a stereotype (interface) and a list of fields and methods. That is one card type next to the table card. Four lessons use it. |
| **Tree view** | **Do not build.** | Only `indexing` needs a B-tree. A B-tree node is one row of keys, so one-row table cards in a tree layout should work. `react-state-management` is a component tree: ArchViz cards in a tree layout. The audit said "not built" for both, but neither needs a new renderer. I will confirm the B-tree in the `indexing` pilot and fall back to ArchViz pills if it looks poor. |
| **Nested-box view** (box model) | **Do not build yet.** | One lesson (`css-layout-responsive`) wants nested boxes for margin, border, padding and content. Zones in ArchViz do not nest on a phone. See the open decision below. |

Both new pieces stay inside the shared system. They use the same `Player`, the same step patches, the same predict-first rules and the same stacked phone layout. No new animation engine.

Rough shape of the two additions:
- **ClassCard**: new node kind `class` with `{stereo?, fields[], methods[]}`; drawn in `draw.tsx` beside `TableCard`; a method or field can be highlighted or dimmed by a step patch; links keep their dashes and labels. Needs a type, a backend allowed-kind entry, and CSS.
- **ChartView**: new `scene.chart` marker with axes, named series and step patches (show a series, move a marker along it, shade a band, draw a reference line). Drawn in a new `ChartCanvas`, dispatched from `StageViz` like `SeqCanvas`. A hidden text list mirrors the data for screen readers, like the table rows.

## 4. The full list

Complexity: Low = one scene, up to 8 steps. Medium = 9 to 14 steps, or a first use of a new card. High = three scenes with many cards.

| # | Lesson | Domain | Today | Recommended | New component | Complexity | Batch | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | `er-modelling` | database | isometric, 1 scene, 7 steps | TableView (table cards, relationship arrows labelled 1 and N) | none | Low | A | Tables as nodes; the foreign-key line is a link between tables. |
| 2 | `keys` | database | isometric, 1 scene, 7 steps | TableView (users, orders, FK arrow, index) | none | Low | A | Rows show the insert that a foreign key rejects. |
| 3 | `normalization` | database | isometric, 1 scene, 8 steps | TableView (one wide table splits into related tables) | none | Low | A | Row ops show the update anomaly before and after the split. |
| 4 | `denormalization` | database | isometric, 1 scene, 7 steps | ArchViz plus table (app, orders, summary table, nightly job) | none | Low | A | Summary table drifts out of date, then the job fixes it. |
| 5 | `constraints` | database | isometric, 1 scene, 7 steps | ArchViz plus table (form and import script both hit one constraint) | none | Low | A | Audit says PipelineView; two writers into one table reads better as ArchViz. |
| 6 | `sql-vs-nosql` | database | isometric, 1 scene, 7 steps | ArchViz (PostgreSQL, Redis, document store, warehouse) | none | Low | A | Document store drawn as a table of documents. |
| 7 | `data-star-schema` | data | isometric, 1 scene, 9 steps | TableView (fact table in the centre, dimensions around it) | none | Medium | A | Slowly changing dimension shown as rows with insert and update ops. |
| 8 | `explain` | database | isometric, 1 scene, 7 steps | PipelineView (query, planner, plan nodes with cost, executor) | none | Low | A | Plan nodes as stages; cost and rows as pills. |
| 9 | `isolation` | database | isometric, 1 scene, 7 steps | SequenceView (two sessions and the row) | none | Low | B | Same shape as the 4C asyncio sequence. Keep the predict step neutral. |
| 10 | `locks-mvcc` | database | isometric, 1 scene, 8 steps | SequenceView (two buyers, stock row, lock held and released) | none | Low | B | No predict step. Lock shown as an activation bar. |
| 11 | `concurrency-basics` | cs-core | isometric, 1 scene, 10 steps | SequenceView (threads, counter, lock order for deadlock) | none | Medium | B | Race and deadlock both read well as message order. |
| 12 | `prod-ops` | database | isometric, 1 scene, 7 steps | SequenceView (app v1 and v2 against the table: expand, backfill, contract) | none | Low | B | No predict step. Alternative if it reads poorly: ArchViz plus table. |
| 13 | `lld-ticket-booking` | lld | isometric, 1 scene, 6 steps | SequenceView (two users, booking service, lock, seat map, payment) | none | Low | B | No cards to carry over. |
| 14 | `lld-state-machine` | lld | isometric, 1 scene, 8 steps | StateDiagram (states as cards, transitions as arrows) | none | Low | B | Twin of the 4C vending-machine lesson. Fastest in the plan. |
| 15 | `js-utility-functions` | frontend | isometric, 1 scene, 8 steps | SequenceView (keystrokes, debounce timer, API call) | none | Low | B | Timers are self messages. |
| 16 | `system-design` | database | isometric, 1 scene, 7 steps | ArchViz (clients, app, primary, cache, replica, queue) | none | Low | C | Reuse the Batch 1 and 2 card styles. |
| 17 | `web-security` | database | isometric, 1 scene, 7 steps | ArchViz (browser, attacker, app, database; blocked path in red) | none | Low | C | Uses the fail flow kind for the blocked path. |
| 18 | `frontend-testing` | frontend | isometric, 1 scene, 10 steps | ArchViz (user, test file, component, Playwright, app, stubbed API) | none | Medium | C | Test layers shown in zones. |
| 19 | `react-state-management` | frontend | isometric, 1 scene, 10 steps | ArchViz laid out as a component tree (state, props, reducer, context) | none | Medium | C | Audit says class/tree "not built". Cards in a tree layout are enough; no tree component. |
| 20 | `pandas-ingestion` | data | isometric, 1 scene, 10 steps | PipelineView (file, DataFrame, clean, merge, group, warehouse) | none | Medium | C | 3 predict steps. DataFrame rows as a table node. |
| 21 | `spark-batch` | data | isometric, 3 scenes, 12 steps | Scene 1 PipelineView (lazy chain), scene 2 ArchViz plus tables (shuffle), scene 3 ArchViz (cache) | none | High | C | 9 cards to preserve. Partitions as table nodes. |
| 22 | `infrastructure-as-code` | devops | isometric, 3 scenes, 11 steps | Scene 1 PipelineView (write, plan, apply), scene 2 ArchViz plus tables, scene 3 ArchViz plus plan table (drift) | none | High | C | 9 cards to preserve. Not a StateDiagram, despite the audit. |
| 23 | `python-internals` | python-django | isometric, 3 scenes, 12 steps | Scene 1 ArchViz plus table (default list), scene 2 ArchViz (names point at objects), scene 3 SequenceView (GIL turns) | none | High | C | 10 cards, 2 predicts. |
| 24 | `oop-solid` | lld | isometric, 1 scene, 9 steps | ArchViz with class cards (service, interface, implementations) | ClassCard (pilot) | Medium | D (pilot) | 5 cards to preserve. Pilot for the class card. |
| 25 | `design-patterns` | lld | isometric, 1 scene, 8 steps | ArchViz with class cards (publisher and subscribers, strategy, factory) | ClassCard | Medium | D | 6 cards. Observer drawn as event flows. |
| 26 | `lld-parking-lot` | lld | isometric, 1 scene, 8 steps | ArchViz with class cards (lot, spot, vehicle, ticket, pricing strategy) | ClassCard | Low | D | Relationships as labelled links (has, uses). |
| 27 | `django-model-design` | python-django | isometric, 1 scene, 6 steps | Class card on one side, table card on the other, through-model between | ClassCard + TableView | Low | D | 2 predicts, no cards. |
| 28 | `indexing` | database | isometric, 1 scene, 8 steps | TableView plus a B-tree made of one-row table cards | none (verify in pilot) | Medium | D | If one-row key cards look poor, fall back to ArchViz pills. No tree component. |
| 29 | `ml-gradient-descent` | ml | isometric, 1 scene, 10 steps | ChartView (loss curve, model stepping downhill, learning-rate cases) | ChartView (pilot) | Medium | E (pilot) | 2 predicts. Pilot for the chart. |
| 30 | `ml-fundamentals` | ml | isometric, 3 scenes, 12 steps | Scene 1 ChartView (train vs held-out), scene 2 TableView (confusion matrix), scene 3 PipelineView (leakage) | ChartView | High | E | 8 cards, 2 predicts. |
| 31 | `ml-generalization-regularization` | ml | isometric, 1 scene, 9 steps | PipelineView (data to train, validation, test) plus a ChartView for the penalty curve | ChartView | Medium | E | Chart is optional here; the split diagram carries the lesson. |
| 32 | `ml-metrics-experimentation` | ml | isometric, 1 scene, 10 steps | TableView (confusion matrix), ChartView (threshold, A/B stopping) | ChartView | Medium | E | 2 predicts. Peeking step needs a p-value-over-time chart. |
| 33 | `css-layout-responsive` | frontend | isometric, 1 scene, 10 steps | Decision needed: nested boxes for the box model do not fit any current view | none yet | Medium | F (decision) | Single lesson. Either keep as is and move to P3, or build a small nested-box view. |

## 5. Batches and order

| Batch | Lessons | Components | Why this order |
|---|---|---|---|
| **A: data modelling** | 8 | existing only | The most foundational lessons, all Low except one, and they reuse TableView the most. Quick wins that make the database track look finished. |
| **Pilots** | `oop-solid`, `ml-gradient-descent` | ClassCard, ChartView | Build each new component against one lesson, then stop for review before rolling it out. This avoids building a component that the rest of its batch cannot use. |
| **B: sequences and state** | 7 | existing only | Same shape as the 4C asyncio and vending-machine prototypes. Low risk. |
| **D: class cards** | 4 more (`design-patterns`, `lld-parking-lot`, `django-model-design`, `indexing`) | ClassCard | Only after the `oop-solid` pilot is accepted. |
| **E: ML charts** | 3 more (`ml-fundamentals`, `ml-generalization-regularization`, `ml-metrics-experimentation`) | ChartView | Only after the `ml-gradient-descent` pilot is accepted. |
| **C: architecture and pipelines** | 8, including the three-scene lessons | existing only | Largest and most card-heavy, so last. They need no new component, so they can slide without blocking anything. |
| **F: decision** | `css-layout-responsive` | none yet | Needs your call (below). |

Suggested run order: **A, Pilots, B, D, E, C, F.**

Estimated effort in "lessons of work" (Low = 1, Medium = 1.5, High = 3, plus 2 for each new component): A about 9, Pilots about 7 (including the two components), B about 8, D about 6, E about 7, C about 17. Total about 54, with C the biggest block. Each batch ends with the suites and a report, the same way Phase 4D did.

## 6. Testing strategy

Per lesson, the same as 4D:
- Dump the content first, then author with the shared helper. Keep every title, body, card, callout and predict question.
- Keep pills at 22 characters or fewer. On predict steps keep the canvas and HUD neutral and move any HUD line that gives the answer to a later step.
- Add a smoke test: structure per step, plus a "does not leak the answer" check for each predict step.
- Screenshots at 1500, 820 and 390 px for several steps, and a page-overflow check at all three widths.

Per batch: `npx tsc --noEmit`, the full frontend suite from PowerShell (about 5 to 8 minutes), the full backend suite (57 tests plus any new ones), and a dark-theme spot check.

For the new components:
- Unit tests in `views.test.tsx` (class card members and highlight; chart series, marker and band; screen-reader list).
- Extend `StageSceneTests` so the new kinds are allowed and validated (known series ids, valid marker positions, class card fields).
- A pilot gate: I stop after each pilot and show screenshots before rolling the component out.

At the end: regenerate the audit only after the implementation is verified, and mark the two 4C lessons as done instead of P2.

## 7. Safety

Same rules as before: no commit, no push, no reset or stash. Batches 1 to 5 and Phase 4C and 4D work stay untouched. The 108 "correct as is" lessons and the 65 compliant ones are not edited. The one shared file I expect to touch is `ArchViz.tsx` and `draw.tsx` for the class card, and `StageViz.tsx` for the chart dispatch. Those get component tests first.

## 8. Decisions

**Answered.** (1) Both components approved; no ClassDiagramView and no tree view. (2) `css-layout-responsive`: option (a), left unchanged and moved to P3. (3) Order approved: A, Pilots, B, D, E, C, F, with no domain changes. (4) The pilot review is mandatory: stop after `oop-solid` and `ml-gradient-descent` and wait for approval before rolling out either component.

Original questions, kept for the record:

1. **Approve the two small components** (ClassCard and ChartView) and the decision not to build a full ClassDiagramView or a tree view?
2. **`css-layout-responsive`**: (a) leave it as it is and move it to P3, (b) build a small nested-box view just for it, or (c) do it with ArchViz cards plus a size table and skip true nested boxes. I recommend (a) or (c).
3. **Order**: is A, Pilots, B, D, E, C, F right, or do you want a different domain first?
4. **Pilot gate**: do you want to review the two pilots before I roll them out (my recommendation), or should I continue straight through?
