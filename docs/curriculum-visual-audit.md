# Visual curriculum audit: all 220 lessons

Source: `backend/content/concepts.json`, `levels.json` and the earlier cube inventory (`docs/cube-migration-inventory.md`). Generated; the Phase 4E rows (Done) were updated by hand after Batches D and E.

Reference look: the flat architecture view (`scene.arch`, drawn by `ArchViz.tsx`). Every lesson animates through the same `Player` (play, pause, reset, previous, next, speed, timeline, fullscreen, predict-first, what to look at).

**Classes:** *Already compliant* = every scene is flat (architecture, table, sequence, state, pipeline or blueprint view). *Needs visual migration* = at least one scene is still isometric cubes and a better picture is recommended. *Correct as is* = blocks or cubes are the right picture (data structures). *Needs new visualization* = no good picture exists yet (none found: every lesson has a scene).
**Complexity:** Low up to 8 steps, Medium up to 14, High above that or three scenes with more than 20 steps. **Priority:** P1 convert next, P2 needs a renderer variant, P3 optional, Keep, `-` nothing to do.

## Summary

| Class | Lessons |
|---|---|
| Correct as is (keep) | 108 |
| Already compliant | 106 |
| Needs visual migration | 6 |

## By domain

| Domain (track) | Lessons | Compliant | Migrate | Keep |
|---|---|---|---|---|
| cs-core | 4 | 4 | 0 | 0 |
| data | 6 | 4 | 0 | 2 |
| database | 21 | 20 | 0 | 1 |
| delivery | 4 | 3 | 0 | 1 |
| devops | 3 | 3 | 0 | 0 |
| dsa | 100 | 0 | 0 | 100 |
| frontend | 9 | 6 | 2 | 1 |
| lld | 9 | 8 | 0 | 1 |
| ml | 8 | 8 | 0 | 0 |
| python-django | 13 | 12 | 0 | 1 |
| swe-core | 4 | 0 | 4 | 0 |
| system-design | 39 | 38 | 0 | 1 |

## cs-core (4)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `os-processes-memory` | Operating Systems: Processes, Scheduling, Virtual Memory | arch 1 | 8 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E P3: processes, CPU, RAM frames and swap, with one table per step (context switch, jobs, replacement, recap) |
| `http-networking-basics` | HTTP and Networking Basics | net 3 | 14 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `tcp-tls-networking` | TCP, TLS and HTTP Connections | net 1 | 7 | Already compliant | - | Low | done | Blueprint network view (done) |
| `concurrency-basics` | Concurrency: Threads, Locks, Deadlock, the GIL | seq 1 | 10 | Already compliant | Done | Medium | done | Done in 4E: SequenceView (two threads, counter, two locks) |

## data (6)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `data-pipelines` | Data Pipelines: Idempotency, Batch vs Streaming and Quality | arch 3 | 12 | Already compliant | Done | Medium | done | Done in 4D: PipelineView (3 scenes: idempotent load, batch vs stream, quality gate) |
| `spark-batch` | Batch Processing with Spark | arch 3 | 12 | Already compliant | Done | Medium | done | Done in 4E: PipelineView, partition tables, cache diagram |
| `pandas-ingestion` | pandas for Data Ingestion: Load, Clean, Join, Group | arch 1 | 10 | Already compliant | Done | Medium | done | Done in 4E: PipelineView over ArchViz (DataFrame as a table card) |
| `data-star-schema` | Data Modelling: Star Schema and Changing Dimensions | arch 1 | 9 | Already compliant | Done | Medium | done | Done in 4E: TableView (fact table and dimensions, Type 2 rows) |
| `sql-analytics` | Analytical SQL: Window Functions and CTEs | iso 2 | 8 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep: rows as blocks show grouping against windows |
| `sql-interview-patterns` | SQL Interview Patterns: Nth Highest, Top N per Group, Duplicates and NULL Traps | iso 1 | 7 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep: rows as blocks on a strip |

## database (21)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `indexing` | Indexing | arch 1 | 8 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E: B-tree built from table cards next to the orders table |
| `drf-api` | Django REST Framework & API Design | arch 2 | 14 | Already compliant | - | Medium | done | Flat architecture view (done) |
| `celery-async` | Celery & Background Jobs | arch 2 | 16 | Already compliant | - | High | done | Flat architecture view (done) |
| `er-modelling` | Entity–Relationship (ER) Modelling | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: TableView (customer, order, product, junction) |
| `keys` | Primary and Foreign Keys | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: TableView (users, orders, FK, index) |
| `normalization` | Normalization (1NF, 2NF, 3NF) | arch 1 | 8 | Already compliant | Done | Low | done | Done in 4E: TableView (wide table split into four) |
| `denormalization` | Denormalization | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: TableView (orders, summary table, nightly job) |
| `constraints` | Constraints | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: TableView (form, import script, CHECK, payments) |
| `sql-vs-nosql` | SQL vs NoSQL | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: TableView (PostgreSQL, Redis, documents, warehouse) |
| `explain` | Query Execution Plans (EXPLAIN) | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: PipelineView (query, planner, orders table, index) |
| `acid` | ACID Properties | arch 1 | 8 | Already compliant | Done | Low | done | Done in 4C: TableView (table card, WAL, disk) |
| `isolation` | Isolation Levels | seq 1 | 7 | Already compliant | Done | Low | done | Done in 4E: SequenceView (two sessions, the row, a snapshot) |
| `locks-mvcc` | Concurrency Control: Locks and MVCC | seq 1 | 8 | Already compliant | Done | Low | done | Done in 4E: SequenceView (two buyers, app, stock row, lock) |
| `replication` | Replication | arch 2 | 15 | Already compliant | Done | High | Architecture (ArchViz) | Architecture diagram: primary, two replicas, lag notes on the arrows |
| `sharding` | Sharding | arch 2 | 12 | Already compliant | Done | Medium | Architecture (ArchViz) | Architecture diagram: app, shard router, three shards |
| `consistency` | Consistency Models | arch 3 | 22 | Already compliant | Done | High | Architecture (ArchViz) | Architecture diagram: app, cache, primary, replica with stale-read notes |
| `django-orm` | Django ORM in Depth | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4C: TableView (orders, customers, order_items) |
| `web-security` | Web Security for Django APIs | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: ArchViz (user, attacker, app, database; attacks as red paths) |
| `system-design` | Database System Design Interviews | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4E: ArchViz (clients, app, primary, cache, replica, queue) |
| `prod-ops` | Running Databases in Production | seq 1 | 7 | Already compliant | Done | Low | done | Done in 4E: SequenceView (app v1 and v2 against the table) |
| `data-types` | Data Types | iso 1 | 6 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep: choosing a type is a table of trade-offs |

## delivery (4)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `docker-containers` | Docker and Containers for Django | arch 2 | 8 | Already compliant | - | Low | done | Flat architecture view (done) |
| `ci-cd-deploy` | CI/CD and Deploying Django: Nginx, Gunicorn and Production Settings | arch 2 | 8 | Already compliant | - | Low | done | Flat architecture view (done) |
| `cloud-basics` | Cloud Basics: Regions, Zones, Managed Services and Access | arch 2 | 9 | Already compliant | Done | Medium | done | Done in 4D: ArchViz (2 scenes: zones and failover, least privilege) |
| `git-workflow` | Git Workflow: Branches, Merge vs Rebase and Undoing Mistakes | iso 3 | 12 | Correct as is (keep) | Keep | Medium | Keep or step strip | Keep: a commit graph is a data structure |

## devops (3)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `observability-slos` | Observability, SLIs, SLOs and Error Budgets | arch 3 | 12 | Already compliant | Done | Medium | Architecture (ArchViz) | Phase 4E P3: three signals as tables with a strip, error budget rows, page-or-not decision table |
| `incident-management` | Incident Management and Blameless Postmortems | arch 2 | 9 | Already compliant | Done | Medium | Architecture (ArchViz) | Phase 4E P3: six-stage timeline strip with checklist and roles tables; blame versus blameless cards |
| `infrastructure-as-code` | Infrastructure as Code with Terraform | arch 3 | 11 | Already compliant | Done | Medium | done | Done in 4E: PipelineView, declarative versus script, drift plan table |

## dsa (100)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `big-o-structures` | Big-O and Choosing a Data Structure | iso 1 | 6 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep |
| `coding-patterns` | Coding Patterns That Solve Most Interview Problems | iso 1 | 6 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `arrays-hashing` | Arrays and Hash Maps | iso 1 | 7 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `stacks-queues` | Stacks and Queues | iso 1 | 17 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `linked-lists` | Linked Lists | iso 1 | 7 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `sorting-searching` | Sorting, Searching and Intervals | iso 1 | 7 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `trees-bst` | Trees and Binary Search Trees | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `graphs-traversal` | Graphs: BFS, DFS and Topological Order | iso 1 | 7 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `heaps-priority-queues` | Heaps and Priority Queues | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `recursion-backtracking` | Recursion and Backtracking | iso 1 | 7 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `dynamic-programming` | Dynamic Programming | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `two-pointers-sliding-window` | Two Pointers and Sliding Window in Depth | iso 2 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `tries-union-find` | Tries and Union-Find | iso 2 | 14 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `greedy-algorithms` | Greedy Algorithms and Interval Problems | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `dijkstra-shortest-paths` | Shortest Paths: Dijkstra, Bellman-Ford and 0-1 BFS | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `binary-search-patterns` | Binary Search Patterns: Bounds and Search on the Answer | iso 2 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `memory-and-pointers` | Memory and Pointers: Names, References and Copies | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `divide-and-conquer` | Divide and Conquer | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `arrays` | Arrays: Memory Layout and What Each Operation Costs | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `dynamic-arrays` | Dynamic Arrays and Amortized Cost | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `in-place-two-pointers` | In-Place Two Pointers: Dedupe, Move Zeroes and Partition | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `sliding-window-strings` | Sliding Window on Strings: Longest Unique Substring | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `prefix-sums` | Prefix Sums and Range Queries | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `maximum-subarray` | Maximum Subarray: Kadane's Algorithm | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `merge-intervals` | Merge Intervals: Sort, Then Sweep | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `pattern-matching` | Pattern Matching in Strings: Naive Search and Rabin-Karp | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `kmp-search` | KMP Search: Never Re-read the Text | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `matrices-2d` | 2D Arrays: Layout, Traversal, Rotation and Spiral | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `singly-linked-lists` | Singly Linked Lists: Insert, Delete and the Dummy Head | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `doubly-linked-lists` | Doubly Linked Lists and Sentinel Nodes | iso 1 | 8 | Correct as is (keep) | Keep | Low | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `fast-slow-pointers` | Fast and Slow Pointers: Loop Start, Loop Length and Palindromes | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `reversing-a-list` | Reversing a Linked List: Loop, Recursion and Sub-lists | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `merge-sorted-lists` | Merging Sorted Lists: Two Lists, k Lists and Sorting a List | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `lru-cache-linked-list` | LRU Cache: Hash Map plus Doubly Linked List | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `stacks` | Stacks: Push, Pop, the Call Stack and a Min-Stack | iso 1 | 16 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `balanced-brackets` | Balanced Brackets: Matching with a Stack | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `queues` | Queues: First In, First Out | iso 1 | 16 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `circular-buffer` | Circular Buffer: A Fixed-Size Ring Queue | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `deques` | Deques: Fast at Both Ends | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `monotonic-stack` | Monotonic Stack: Next Greater Value, Spans and Histograms | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `monotonic-queue` | Monotonic Queue: Sliding Window Maximum | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `hash-tables` | Hash Tables: Buckets, Hash Functions and O(1) Lookup | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `collision-handling` | Collision Handling: Chaining and Open Addressing | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `resizing-rehashing` | Resizing and Rehashing: Keeping the Load Factor Low | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `sets-and-maps` | Sets and Maps: Union, Intersection, Counting and Grouping | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `bloom-filters` | Bloom Filters: Probably Yes, Definitely No | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `binary-trees` | Binary Trees: Nodes, Height and Shapes | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `tree-traversals` | Tree Traversals: Pre-order, In-order, Post-order and Level-order | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `lowest-common-ancestor` | Lowest Common Ancestor | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `binary-search-trees` | Binary Search Trees: Search, Insert and Order | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `bst-deletion` | BST Deletion: Leaf, One Child and Two Children | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `balanced-trees` | Balanced Trees: AVL Trees and Rotations | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `tries` | Tries: Prefix Trees for Words and Autocomplete | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `segment-trees` | Segment Trees: Range Queries with Updates | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `binary-heaps` | Binary Heaps: Sift Up and Sift Down | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `building-a-heap` | Building a Heap in O(n) | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `priority-queues` | Priority Queues: Most Urgent First | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `top-k` | Top-K Problems: A Small Heap Keeps the Best | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `median-of-a-stream` | Median of a Stream: Two Heaps | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `heap-sort` | Heap Sort: Sorting in Place with a Heap | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `graph-representation` | Graph Representation: Adjacency Lists and Matrices | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `breadth-first-search` | Breadth-First Search: Shortest Paths by Rings | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `depth-first-search` | Depth-First Search: Go Deep, Then Back Up | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `connected-components` | Connected Components: Finding the Pieces of a Graph | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `cycle-detection` | Cycle Detection: Undirected and Directed Graphs | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `topological-sort` | Topological Sort: Ordering Tasks with Dependencies | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `strongly-connected-components` | Strongly Connected Components: Kosaraju and Tarjan | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `shortest-paths` | Shortest Paths: Relaxation and Dijkstra's Algorithm | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `bellman-ford` | Bellman-Ford: Shortest Paths with Negative Weights | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `floyd-warshall` | Floyd-Warshall: All-Pairs Shortest Paths | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `union-find` | Union-Find: Merging Groups in Almost Constant Time | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `minimum-spanning-trees` | Minimum Spanning Trees: Kruskal's Algorithm | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `prims-algorithm` | Prim's Algorithm: Growing a Spanning Tree | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `binary-search` | Binary Search: Halving a Sorted List | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `binary-search-on-the-answer` | Binary Search on the Answer | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `simple-sorts` | Simple Sorts: Insertion, Selection and Bubble | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `merge-sort` | Merge Sort: Bottom-Up, Stable, and Counting Inversions | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `quick-sort` | Quick Sort: Partitioning Around a Pivot | iso 1 | 15 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `quickselect` | Quickselect: The k-th Smallest in O(n) | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `counting-radix-sort` | Counting Sort and Radix Sort: Beating n log n | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `stability-and-sorting-limits` | Stability and the Limits of Sorting | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `interval-scheduling` | Interval Scheduling: The Earliest Finish Rule | iso 1 | 14 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `huffman-coding` | Huffman Coding: Greedy Compression | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `when-greedy-fails` | When Greedy Fails: Counterexamples and Proofs | iso 1 | 9 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `subsets-and-combinations` | Subsets and Combinations: The Choose-Explore-Undo Template | iso 1 | 15 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `permutations` | Permutations: Every Order of a List | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `n-queens` | N-Queens: Backtracking with Pruning | iso 1 | 18 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `maze-solving` | Maze Solving: Backtracking on a Grid | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `memoization` | Memoization: Remembering Answers to Beat Slow Recursion | iso 1 | 12 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `tabulation` | Tabulation: Filling a Table Bottom-Up | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `grid-paths` | Grid Paths: Two-Dimensional Dynamic Programming | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `knapsack` | The 0-1 Knapsack: Take It or Leave It | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `coin-change` | Coin Change: Fewest Coins and Number of Ways | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `longest-increasing-subsequence` | Longest Increasing Subsequence | iso 1 | 16 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `longest-common-subsequence` | Longest Common Subsequence | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `edit-distance` | Edit Distance: How Different Are Two Words | iso 1 | 13 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `bits-and-masks` | Bits and Masks: Reading and Changing Single Bits | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `bit-tricks` | Bit Tricks: Counting, Powers of Two and XOR | iso 1 | 10 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `bitsets` | Bitsets: Sets as Integers | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |
| `p-vs-np` | P versus NP: Easy to Check, Hard to Find | iso 1 | 15 | Correct as is (keep) | Keep | High | Architecture (ArchViz) | Blocks and platforms: arrays, stacks, trees are data structures |

## frontend (9)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `react-rendering` | React: Rendering, State Snapshots, Keys and Effects | arch 3 | 12 | Already compliant | Done | Medium | Architecture (ArchViz) | Phase 4E P3: trigger, render, commit strip; update-queue table; keys as two table cards |
| `web-performance-a11y` | Web Performance and Accessibility | arch 2 | 9 | Already compliant | Done | Medium | Architecture (ArchViz) | Phase 4E P3: vitals as table cards with before and after rows; keyboard and semantics tables |
| `ui-coding-components` | UI Coding Round: Autocomplete, Modal, Tabs | iso 1 | 9 | Needs visual migration | P3 | Medium | Keep or step strip | Step-card strip |
| `css-layout-responsive` | CSS Layout: Box Model, Flexbox, Grid, Responsive | iso 1 | 10 | Needs visual migration | P3 | Medium | Unchanged (decision) | Left unchanged by decision (Phase 4E): cubes stay; no one-off box-model component |
| `js-utility-functions` | JavaScript Utility Functions: Debounce, Throttle, Promises | seq 1 | 8 | Already compliant | Done | Low | done | Done in 4E: SequenceView (keystrokes, timer, API call) |
| `frontend-system-design` | Frontend System Design: Feeds, Caching, Real Time | arch 1 | 9 | Already compliant | Done | Medium | done | Done in 4D: ArchViz + posts table (cache, cursor, SSE) |
| `react-state-management` | React State: Structure, Lifting, Reducers and Context | arch 1 | 10 | Already compliant | Done | Medium | done | Done in 4E: ArchViz (component tree, reducer, context) |
| `frontend-testing` | Frontend Testing: Testing Library, Vitest and Playwright | arch 1 | 10 | Already compliant | Done | Medium | done | Done in 4E: ArchViz (test layers as zones, stubbed API) |
| `js-event-loop` | JavaScript: the Event Loop, Promises and async/await | iso 2 | 8 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep: stack and queues as blocks are the right picture |

## lld (9)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `design-patterns` | Design Patterns That Come Up in Interviews | arch 1 | 8 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E: pattern card groups per step window, then a recap |
| `lld-parking-lot` | The LLD Method, Worked on a Parking Lot | arch 1 | 8 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E: ClassCard (lot, spot, vehicle, ticket, pricing, rate) |
| `lld-elevator` | Design an Elevator System | arch 1 | 6 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E P3: cars and controller, then the car modes as state cards with a state trail |
| `lld-splitwise` | Design Splitwise (Expense Sharing) | arch 1 | 6 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E P3: expense, ledger, heaps and payment table cards with a pipeline strip |
| `oop-solid` | Object-Oriented Design and SOLID | arch 1 | 9 | Already compliant | Done | Medium | Architecture (ArchViz) | Pilot 4E: ClassCard (class cards: service, interface, implementations) |
| `lld-state-machine` | Design a Vending Machine: State Machines | arch 1 | 8 | Already compliant | Done | Low | done | Done in 4E: StateDiagram (states, transitions, trail) |
| `lld-ticket-booking` | Design a Ticket Booking System | seq 1 | 6 | Already compliant | Done | Low | done | Done in 4E: SequenceView (two users, service, lock, seat map, payment) |
| `lld-vending-machine` | Design a Vending Machine | arch 1 | 6 | Already compliant | Done | Low | done | Done in 4C: StateDiagram (states, transitions, trail) |
| `lld-lru-cache` | Design an LRU Cache | iso 1 | 8 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep: hash map and linked list as blocks |

## ml (8)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `ml-fundamentals` | ML Fundamentals: Splits, Overfitting, Leakage and Metrics | chart 1, arch 2 | 12 | Already compliant | Done | Medium | ChartView + Architecture | Phase 4E: curves chart, confusion-matrix table card, leakage pipeline |
| `ml-generalization-regularization` | Generalization, Cross-Validation and Regularization | chart 1 | 9 | Already compliant | Done | Medium | ChartView | Phase 4E: ChartView (train/validation curves, folds, ridge and lasso) with pipeline strip |
| `ml-metrics-experimentation` | ML Metrics and A/B Testing | chart 1 | 10 | Already compliant | Done | Medium | ChartView | Phase 4E: ChartView (score densities, ROC, p-value path, peeking) with pipeline strip |
| `ml-system-design` | ML System Design Interviews | arch 2 | 9 | Already compliant | Done | Medium | Architecture (ArchViz) | Phase 4E P3: five-stage strip with one detail table per stage; threshold table per setting |
| `ml-production` | ML in Production: Skew, Drift, Monitoring and Rollback | arch 3 | 12 | Already compliant | Done | Medium | done | Done in 4D: ArchViz (3 scenes: skew, drift with monitor table, rollout) |
| `llm-system-design` | Design an LLM Application (RAG, Evals, Cost) | arch 1 | 10 | Already compliant | Done | Medium | done | Done in 4D: ArchViz + chunk index table (RAG, guardrails, evals) |
| `recommender-system-design` | Design a Recommender System | arch 1 | 9 | Already compliant | Done | Medium | done | Done in 4D: ArchViz (three-stage funnel and feedback loop) |
| `ml-gradient-descent` | Loss and Gradient Descent: How a Model Learns | chart 1 | 10 | Already compliant | Done | Medium | Chart (not built) | Pilot 4E: ChartView (data and fitted line, loss curve, bowl slice) |

## python-django (13)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `django-model-design` | Designing Django Models | arch 1 | 6 | Already compliant | Done | Low | Architecture (ArchViz) | Phase 4E: ClassCard next to the table card, through-model between |
| `django-testing` | Testing Django Applications | arch 2 | 9 | Already compliant | Done | Medium | Architecture (ArchViz) | Phase 4E P3: test-database table through each test, pipeline strip; test pyramid as stacked cards |
| `django-request-cycle` | The Django Request Cycle and Middleware | arch 2 | 9 | Already compliant | - | Medium | done | Flat architecture view (done) |
| `auth-sessions-jwt` | Authentication: Sessions, Tokens and JWT | arch 3 | 17 | Already compliant | - | High | done | Flat architecture view (done) |
| `drf-internals` | DRF Internals: Serializers, ViewSets, Routers and Permissions | arch 3 | 13 | Already compliant | - | Medium | done | Flat architecture view (done) |
| `python-internals` | Python Internals Interviewers Ask About | arch 2+seq 1 | 12 | Already compliant | Done | Medium | done | Done in 4E: default-list table, names and objects, GIL sequence |
| `python-asyncio` | Python asyncio: Tasks, Cancellation and Blocking | seq 1 | 6 | Already compliant | Done | Low | done | Done in 4C: SequenceView (loop, tasks, thread) |
| `django-class-based-views-forms` | Class-Based Views and Forms | arch 1 | 6 | Already compliant | Done | Low | done | Done in 4D: ArchViz (view, form, template, login check) |
| `django-caching` | Caching in Django | arch 2 | 15 | Already compliant | Done | High | Architecture (ArchViz) | Architecture diagram: browser, view, Redis, database, LocMem |
| `django-async-asgi` | Async Django and ASGI | arch 1 | 6 | Already compliant | Done | Low | done | Done in 4D: ArchViz (thread pool becomes event loop) |
| `django-signals-transactions` | Signals, Transactions and on_commit | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4D: ArchViz + orders table (race, rollback, on_commit) |
| `django-deployment-settings` | Production Settings and Deployment | arch 1 | 7 | Already compliant | Done | Low | done | Done in 4D: ArchViz (runserver to Gunicorn, nginx, static files) |
| `python-oop-data-model` | Python Classes and the Data Model: Dunder Methods, MRO and Dataclasses | iso 1 | 6 | Correct as is (keep) | Keep | Low | Keep or step strip | Keep: the diamond of classes was just redrawn on purpose |

## swe-core (4)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `behavioral-star` | Behavioral Interviews and STAR Stories | iso 2 | 8 | Needs visual migration | P3 | Low | Keep or step strip | Keep, optionally use the shared step-card strip |
| `interview-loop-formats` | How Interview Loops Are Structured, by Role | iso 1 | 8 | Needs visual migration | P3 | Low | Keep or step strip | Step-card strip per company |
| `coding-interview-method` | How to Run a Coding Round | iso 1 | 8 | Needs visual migration | P3 | Low | Keep or step strip | Step-card strip (seven numbered steps) |
| `resume-project-walkthrough` | Resume Bullets and Project Walkthroughs | iso 1 | 6 | Needs visual migration | P3 | Low | Keep or step strip | Step-card strip |

## system-design (39)

| Lesson | Title | Scene views | Steps | Class | Priority | Complexity | Fits view | Recommended |
|---|---|---|---|---|---|---|---|---|
| `caching-at-scale` | Caching: Cache-Aside, Staleness and Stampedes | net 1 | 12 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `rate-limiting` | Rate Limiting: Token Buckets, Windows and 429 | net 1 | 11 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `timeouts-retries` | Timeouts, Retries and Circuit Breakers | net 1 | 11 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `consensus-leader-election` | Consensus and Leader Election (Raft) | net 1 | 12 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-url-shortener` | Design a URL Shortener | net 1 | 12 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `request-path` | How a Request Travels: Where the Time Goes | net 1 | 11 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `scaling-stateless` | Scaling Out: Vertical, Horizontal and Stateless Servers | net 1 | 12 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `sd-interview-framework` | How to Answer a System Design Question | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `back-of-envelope-estimation` | Back-of-the-Envelope Estimation | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `latency-throughput-availability` | Latency, Throughput and Availability | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `cap-consistency-patterns` | CAP, Consistency Patterns and Quorums | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `dns-cdn-reverse-proxy` | DNS, CDN and the Reverse Proxy | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `microservices-communication` | Microservices, APIs and Communication | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `sd-forward-reverse-proxy` | Forward and Reverse Proxies | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `sd-sharding-partitioning` | Partitioning and Sharding in Practice | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `sd-realtime-updates` | Real-Time Updates: Polling, SSE and WebSockets | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `sd-sagas` | Sagas: Transactions Across Services | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `sd-api-design` | API Design: Resources, Methods and Retries | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `sd-id-generation` | Generating Unique IDs at Scale | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `sd-distributed-locks` | Distributed Locks and Fencing Tokens | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `design-news-feed` | Design a News Feed (Twitter Timeline) | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-web-crawler` | Design a Web Crawler | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-key-value-store` | Design a Distributed Key-Value Store (Dynamo) | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-chat-system` | Design a Chat System | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-notification-system` | Design a Notification System | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-autocomplete` | Design Search Autocomplete (Typeahead) | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `design-file-storage` | Design a File Sync Service (Dropbox) | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-video-streaming` | Design a Video Streaming Service (YouTube) | net 1 | 8 | Already compliant | - | Low | done | Blueprint network view (done) |
| `design-proximity-service` | Design a Proximity Service (Uber, Nearby) | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-payment-system` | Design a Payment System | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-leaderboard` | Design a Leaderboard (Sorted Sets) | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-search-engine` | Design Full-Text Search (Inverted Index) | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-distributed-cache` | Design a Distributed Cache | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `design-metrics-monitoring` | Design a Metrics and Alerting System | net 1 | 9 | Already compliant | - | Medium | done | Blueprint network view (done) |
| `load-balancing` | Load Balancing and Health Checks | arch 1 | 13 | Already compliant | Done | Medium | done | Flat architecture view (done) |
| `message-queues` | Message Queues and Background Workers | arch 1 | 12 | Already compliant | Done | Medium | done | Flat architecture view (done) |
| `sd-read-replicas` | Read Replicas and Replication Lag | arch 1 | 8 | Already compliant | Done | Low | done | Flat architecture view (done) |
| `sd-event-streaming` | Event Streaming with Kafka | arch 2 | 16 | Already compliant | Done | High | done | Flat architecture view (done) |
| `consistent-hashing` | Consistent Hashing: Adding Servers Without Reshuffling | iso 1 | 11 | Correct as is (keep) | Keep | Medium | Keep or step strip | Keep: ring of servers and keys |

## Shared visualization library (Phase 4C)

One renderer family, one look. Every view draws with the same cards, arrows, status notes and packets (`frontend/src/viz/stage/draw.tsx`), runs on the same `Player`, and reads the same step data (`set`, `flows`, `look`, `predict`, `hud`).

| View | Data marker | Built from | Used by |
|---|---|---|---|
| Architecture diagram | `scene.arch` | `ArchViz.tsx`: Card, FlowArrow, zones, packets, phone column layout | 50+ lessons |
| TableView | node `kind: "table"` in an arch scene | `TableCard` (DatabaseTable): columns, rows with insert, update, delete, read, dim; sort arrow; rows glide on reorder | `acid`, `django-orm` |
| SequenceView | `scene.seq` | `SeqViz.tsx`: participant Cards, lifelines, activation bars, request and reply arrows, self messages, packets | `python-asyncio` |
| StateDiagram | `scene.state` | Arch cards as states, labelled transitions, `StateTrail` history with refused-request chip | `lld-vending-machine` |
| PipelineView | `scene.pipe` | Arch cards as stages, `PipelineStrip` (done, running, retrying, failed, skipped) | validated on a scratch scene; no lesson migrated yet |
| Primitives | | `Card`, `StateIndicator`, `FlowArrow`, `TableCard`, `route`/`rounded`, `ArrowDefs`, `Packet`, `useNarrow` | all of the above |

Not built, because no lesson needs them yet: ArrayCell, TreeNode and MemoryBlock (the 100 data-structure lessons correctly keep blocks), a chart view, a class diagram view.

### Remaining migrations by the view they fit

| Fits view | Lessons |
|---|---|
| Keep or step strip | 6 |
| PipelineView | 4 |
| SequenceView | 3 |
| Chart (not built) | 3 |
| Architecture + class/tree (not built) | 2 |
| TableView (+ tree for B-tree) | 1 |
| TableView | 1 |
| StateDiagram | 1 |
| Unchanged (decision) | 1 |

## Older hand-built lab components (separate from the Player scenes)

23 lessons also carry an older interactive component from `frontend/src/viz/` (`lab` field). These are not isometric cubes, but they are not built from the shared scene parts either. Decide per lesson whether to fold them into the shared visual parts later.

| Lesson | Lab component | Domain |
|---|---|---|
| `er-modelling` | er | database |
| `keys` | fk | database |
| `normalization` | normalize | database |
| `denormalization` | denorm | database |
| `data-types` | types | database |
| `constraints` | constraints | database |
| `sql-vs-nosql` | sqlnosql | database |
| `explain` | plan | database |
| `indexing` | index | database |
| `acid` | atomic | database |
| `isolation` | isolation | database |
| `locks-mvcc` | lock | database |
| `replication` | replication | database |
| `sharding` | sharding | database |
| `consistency` | cache | database |
| `django-orm` | nplus1 | database |
| `drf-api` | pagination | database |
| `celery-async` | oncommit | database |
| `web-security` | security | database |
| `system-design` | sysdesign | database |
| `prod-ops` | migrate | database |
| `big-o-structures` | bigo | dsa |
| `coding-patterns` | algo | dsa |
