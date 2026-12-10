# Cube inventory: stage lessons still drawn with the old isometric renderer

Generated for Phase 4A. "Scenes" counts only the scenes still drawn as cubes (iso); scenes already drawn as architecture diagrams or in the blueprint network view are excluded.

- **P1**: convert next, an architecture diagram is clearly the right picture and sibling lessons already use one.
- **P2**: worthwhile, but needs a variant of the renderer (table cards, sequence, state diagram, chart) or a judgement call.
- **P3**: optional; the cubes are not wrong, a step-card strip or a chart would be a small improvement.
- **Keep**: cubes or blocks are the educationally correct picture. Do not convert.

Counts by priority: P1 16, P2 35, P3 14, Keep 7 (lessons), 98 cube scenes.

## P1: convert next (16 lessons)

| Lesson | Title | Scenes | Now | Category | Recommended | Why |
|---|---|---|---|---|---|---|
| `acid` | ACID Properties | 1 | cubes | Architecture | Architecture diagram: app, accounts, WAL, disk | Atomicity and durability are about what is written where and in what order. |
| `replication` | Replication | 1 | cubes | Architecture | Architecture diagram: primary, two replicas, lag notes on the arrows | Writes flow one way and reads another; replication lag belongs on the arrow. |
| `sharding` | Sharding | 1 | cubes | Architecture | Architecture diagram: app, shard router, three shards | The lesson is about where requests go; a router with shards is a literal architecture. |
| `consistency` | Consistency Models | 1 | cubes | Architecture | Architecture diagram: app, cache, primary, replica with stale-read notes | Staleness is a property of a particular component; show which one answers. |
| `django-orm` | Django ORM in Depth | 1 | cubes | Architecture | Architecture diagram: view, ORM, database with a query counter | N+1 is a count of round trips between two components. |
| `django-class-based-views-forms` | Class-Based Views and Forms | 1 | cubes | Architecture | Architecture diagram: browser, view, form, template, database | Request, form validation and redirect are a path through components. |
| `django-caching` | Caching in Django | 1 | cubes | Architecture | Architecture diagram: browser, view, Redis, database, LocMem | Which layer answers a request is the whole lesson. |
| `django-async-asgi` | Async Django and ASGI | 1 | cubes | Architecture | Architecture diagram: ASGI server, event loop, services, sync middleware | Blocking versus waiting is a story about one worker serving many clients. |
| `django-signals-transactions` | Signals, Transactions and on_commit | 1 | cubes | Architecture | Architecture diagram: view, database, receiver, queue, worker | The same commit race as the Celery lesson; the two should look alike. |
| `django-deployment-settings` | Production Settings and Deployment | 1 | cubes | Architecture | Architecture diagram: browser, nginx, Gunicorn, database, static files, settings | Sibling of the CI/CD request-path scene, which is already redrawn. |
| `cloud-basics` | Cloud Basics: Regions, Zones, Managed Services and Access | 2 | cubes | Architecture | Architecture diagram: region, three zones, load balancer, app, database primary and standby; IAM scene as policy diagram | Failure zones are containers, which cubes cannot express. |
| `frontend-system-design` | Frontend System Design: Feeds, Caching, Real Time | 1 | cubes | Architecture | Architecture diagram: browser, client cache, CDN, feed API, database, SSE | Components and caching layers with latency notes. |
| `data-pipelines` | Data Pipelines: Idempotency, Batch vs Streaming and Quality | 3 | cubes | Process / workflow | Pipeline diagram: stages with idempotent re-run, batch versus stream, quality gate | Stages, gates and replays are what the three scenes teach. |
| `ml-production` | ML in Production: Skew, Drift, Monitoring and Rollback | 3 | cubes | Architecture | Architecture diagram: training and serving paths, monitor, rollout traffic split | Skew is two code paths that should be one; rollout is a traffic split. |
| `llm-system-design` | Design an LLM Application (RAG, Evals, Cost) | 1 | cubes | Architecture | Architecture diagram: user, app, retriever, indexes, LLM, output checks, eval set | A RAG pipeline is an architecture. |
| `recommender-system-design` | Design a Recommender System | 1 | cubes | Architecture | Funnel architecture: corpus, candidate generation, ranking, re-ranking, feedback | The shrinking candidate count is the idea; a funnel shows it. |

## P2: worthwhile, needs a renderer variant (35 lessons)

| Lesson | Title | Scenes | Now | Category | Recommended | Why |
|---|---|---|---|---|---|---|
| `er-modelling` | Entity–Relationship (ER) Modelling | 1 | cubes | Data structure | Table-card ER diagram: entities with columns and relationship lines | Entities and their relations are the lesson. |
| `keys` | Primary and Foreign Keys | 1 | cubes | Data structure | Table-card diagram: users, orders, foreign-key arrow, index | A foreign key is an arrow between two tables. |
| `normalization` | Normalization (1NF, 2NF, 3NF) | 1 | cubes | Data structure | Table-card diagram: one wide table split into related tables | The split is the lesson; show the columns moving. |
| `denormalization` | Denormalization | 1 | cubes | Architecture | Architecture diagram: app, orders, summary table, nightly job | A summary table is fed by a job; staleness comes from that path. |
| `constraints` | Constraints | 1 | cubes | Process / workflow | Process diagram: form and import script both pass through the database constraint | The point is that the database checks everything, whoever sends it. |
| `sql-vs-nosql` | SQL vs NoSQL | 1 | cubes | Architecture | Architecture diagram: one app talking to PostgreSQL, Redis, a document store, a warehouse | Choosing a store is choosing where data lives. |
| `explain` | Query Execution Plans (EXPLAIN) | 1 | cubes | Process / workflow | Process diagram: query, planner, plan nodes with cost, executor | A plan is a tree of operations. |
| `indexing` | Indexing | 1 | cubes | Data structure | B-tree diagram next to the table | An index is a tree; cubes hide that. |
| `isolation` | Isolation Levels | 1 | cubes | Process / workflow | Sequence diagram: two sessions against a row, with the snapshot | Anomalies are about the order of events in time. |
| `locks-mvcc` | Concurrency Control: Locks and MVCC | 1 | cubes | Process / workflow | Sequence diagram: two buyers and the stock row, lock held and released | Overselling is a race; a time axis shows it. |
| `web-security` | Web Security for Django APIs | 1 | cubes | Architecture | Architecture diagram: browser, attacker, app, database, with the blocked path marked | Attacks are paths through a system. |
| `system-design` | Database System Design Interviews | 1 | cubes | Architecture | Architecture diagram: clients, app, primary, cache, replica, queue | A database interview answer is a box-and-arrow drawing. |
| `prod-ops` | Running Databases in Production | 1 | cubes | Process / workflow | Process timeline: app v1 and v2 against the table across expand, backfill, contract | A migration is ordered steps over time. |
| `python-internals` | Python Internals Interviewers Ask About | 3 | cubes | Data structure | Reference diagram (names pointing at objects), thread timeline for the GIL | Mutable defaults and aliasing are about references. |
| `python-asyncio` | Python asyncio: Tasks, Cancellation and Blocking | 1 | cubes | Architecture | Architecture diagram: event loop, tasks, thread pool | One loop, many tasks. |
| `django-model-design` | Designing Django Models | 1 | cubes | Data structure | Table-card diagram: class on one side, table on the other, through-model between | Mapping a class to a table and a relation to a join table. |
| `js-utility-functions` | JavaScript Utility Functions: Debounce, Throttle, Promises | 1 | cubes | Process / workflow | Timeline: keystrokes, debounce timer, API call | Debounce and throttle are timing behaviours. |
| `css-layout-responsive` | CSS Layout: Box Model, Flexbox, Grid, Responsive | 1 | cubes | Mathematical / conceptual | Nested-box diagram for the box model; row and column tracks for flex and grid | Layout is geometry. |
| `react-state-management` | React State: Structure, Lifting, Reducers and Context | 1 | cubes | Architecture | Component-tree diagram: parent state, children, reducer, context | State flows down a tree. |
| `frontend-testing` | Frontend Testing: Testing Library, Vitest and Playwright | 1 | cubes | Architecture | Architecture diagram: user, test file, component, Playwright, app, stubbed API | Which layer a test exercises. |
| `spark-batch` | Batch Processing with Spark | 3 | cubes | Architecture | DAG and partition diagram: stages, shuffle across the network | Lazy plans and shuffles are graph and data-movement ideas. |
| `pandas-ingestion` | pandas for Data Ingestion: Load, Clean, Join, Group | 1 | cubes | Process / workflow | Pipeline diagram: file, DataFrame, clean, merge, group, warehouse | A sequence of transformations. |
| `data-star-schema` | Data Modelling: Star Schema and Changing Dimensions | 1 | cubes | Data structure | Table-card schema: fact table in the centre, dimensions around it | A star schema should look like a star. |
| `infrastructure-as-code` | Infrastructure as Code with Terraform | 3 | cubes | Process / workflow | Workflow and drift diagrams: code, state, cloud, plan | Declared versus actual is a comparison of two sides. |
| `ml-fundamentals` | ML Fundamentals: Splits, Overfitting, Leakage and Metrics | 3 | cubes | Mathematical / conceptual | Charts: a fitted curve, a confusion matrix, a leakage pipeline | Overfitting and metrics are pictures of numbers, not machines. |
| `ml-generalization-regularization` | Generalization, Cross-Validation and Regularization | 1 | cubes | Mathematical / conceptual | Charts: train/validation/test split, penalty curve, honest score | Splits and penalties are quantities. |
| `ml-metrics-experimentation` | ML Metrics and A/B Testing | 1 | cubes | Mathematical / conceptual | Charts: confusion matrix, threshold slider, A/B stop rule | Metrics are ratios; show the counts they come from. |
| `ml-gradient-descent` | Loss and Gradient Descent: How a Model Learns | 1 | cubes | Mathematical / conceptual | Chart: a loss curve with the model stepping downhill | The idea is a slope and a step size; cubes carry no slope. |
| `oop-solid` | Object-Oriented Design and SOLID | 1 | cubes | Architecture | Class diagram: service, interface, implementations | Dependencies between classes are the lesson. |
| `design-patterns` | Design Patterns That Come Up in Interviews | 1 | cubes | Architecture | Class and event diagram: publisher with subscribers | Patterns are relationships. |
| `lld-parking-lot` | The LLD Method, Worked on a Parking Lot | 1 | cubes | Architecture | Class diagram: lot, spot, vehicle, ticket, pricing strategy | Classes and their links. |
| `lld-state-machine` | Design a Vending Machine: State Machines | 1 | cubes | Process / workflow | State diagram: states as cards, transitions as labelled arrows | A state machine is states and transitions. |
| `lld-ticket-booking` | Design a Ticket Booking System | 1 | cubes | Process / workflow | Sequence diagram: two users, booking service, lock, seat map, payment | Two clicks, one seat: ordering matters. |
| `lld-vending-machine` | Design a Vending Machine | 1 | cubes | Process / workflow | State diagram (shared with the state-machine lesson) | Same idea; the two lessons should look alike. |
| `concurrency-basics` | Concurrency: Threads, Locks, Deadlock, the GIL | 1 | cubes | Process / workflow | Sequence diagram: threads, counter, lock order for deadlock | Interleavings need a time axis. |

## P3: optional (14 lessons)

| Lesson | Title | Scenes | Now | Category | Recommended | Why |
|---|---|---|---|---|---|---|
| `interview-loop-formats` | How Interview Loops Are Structured, by Role | 1 | cubes | Process / workflow | Step-card strip per company | Interview rounds are a sequence. |
| `coding-interview-method` | How to Run a Coding Round | 1 | cubes | Process / workflow | Step-card strip (seven numbered steps) | A procedure. |
| `behavioral-star` | Behavioral Interviews and STAR Stories | 2 | cubes | Process / workflow | Keep, optionally use the shared step-card strip | STAR is a checklist, not a system. |
| `resume-project-walkthrough` | Resume Bullets and Project Walkthroughs | 1 | cubes | Process / workflow | Step-card strip | A narrative structure. |
| `django-testing` | Testing Django Applications | 2 | cubes | Process / workflow | Process diagram for the test database lifecycle; keep the pyramid as a triangle chart | A lifecycle, and a proportion. |
| `react-rendering` | React: Rendering, State Snapshots, Keys and Effects | 3 | cubes | Process / workflow | Process cards: trigger, render, commit; snapshot and keys as before | A three-phase process. |
| `web-performance-a11y` | Web Performance and Accessibility | 2 | cubes | Mathematical / conceptual | Keep; add a timeline for the vitals | Metrics on a timeline. |
| `ui-coding-components` | UI Coding Round: Autocomplete, Modal, Tabs | 1 | cubes | Process / workflow | Step-card strip | A procedure. |
| `observability-slos` | Observability, SLIs, SLOs and Error Budgets | 3 | cubes | Mathematical / conceptual | Gauge and budget chart; decision tree for what pages a human | SLOs and budgets are numbers and thresholds. |
| `incident-management` | Incident Management and Blameless Postmortems | 2 | cubes | Process / workflow | Timeline: detect, declare, roles, mitigate, resolve, postmortem | A sequence of phases. |
| `ml-system-design` | ML System Design Interviews | 2 | cubes | Process / workflow | Process timeline: train, validate, test split; threshold from costs | Time-ordered split and a cost trade-off. |
| `lld-elevator` | Design an Elevator System | 1 | cubes | Process / workflow | State diagram plus controller and two cars | Scheduling choices between components. |
| `lld-splitwise` | Design Splitwise (Expense Sharing) | 1 | cubes | Process / workflow | Process diagram: expenses, split strategy, ledger, heaps, few payments | A transformation pipeline. |
| `os-processes-memory` | Operating Systems: Processes, Scheduling, Virtual Memory | 1 | cubes | Mathematical / conceptual | Keep, optionally add a page-table diagram | Virtual memory is an address mapping. |

## Keep as cubes or blocks (7 lessons)

| Lesson | Title | Scenes | Now | Category | Recommended | Why |
|---|---|---|---|---|---|---|
| `data-types` | Data Types | 1 | cubes | Mathematical / conceptual | Keep: choosing a type is a table of trade-offs | Values against types. |
| `python-oop-data-model` | Python Classes and the Data Model: Dunder Methods, MRO and Dataclasses | 1 | cubes | Data structure | Keep: the diamond of classes was just redrawn on purpose | Class hierarchy as small blocks. |
| `git-workflow` | Git Workflow: Branches, Merge vs Rebase and Undoing Mistakes | 3 | cubes | Data structure | Keep: a commit graph is a data structure | Dots and edges are exactly a DAG. |
| `js-event-loop` | JavaScript: the Event Loop, Promises and async/await | 2 | cubes | Data structure | Keep: stack and queues as blocks are the right picture | Stacks and queues are data structures. |
| `sql-analytics` | Analytical SQL: Window Functions and CTEs | 2 | cubes | Data structure | Keep: rows as blocks show grouping against windows | Rows are the objects being grouped. |
| `sql-interview-patterns` | SQL Interview Patterns: Nth Highest, Top N per Group, Duplicates and NULL Traps | 1 | cubes | Data structure | Keep: rows as blocks on a strip | Rows ranking on ties. |
| `lld-lru-cache` | Design an LRU Cache | 1 | cubes | Data structure | Keep: hash map and linked list as blocks | A linked list is a data structure. |

## Not in this table

- **Data structures and algorithms (100 lessons, 103 scenes):** blocks and platforms. Arrays, stacks, queues, linked lists, heaps and trees are data structures, so blocks are the right picture. Keep.
- **System design (39 lessons) and networking (3 lessons):** already in the blueprint network view; `consistent-hashing` and `big-o-structures` deliberately keep blocks and a ring.
- **Already redrawn as architecture diagrams (13 scenes):** Django request cycle (2), Docker (2), CI/CD (2), DRF (2), authentication (3), Celery (2), DRF internals (3).
