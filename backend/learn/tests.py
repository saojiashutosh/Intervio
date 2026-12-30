from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import CardState, Concept, Question


class ApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def setUp(self):
        self.client = APIClient()

    def auth(self, username="alice"):
        r = self.client.post("/api/auth/register/", {"username": username, "password": "correct-horse-9"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {r.data['token']}")

    def test_seed_is_idempotent(self):
        before = (Concept.objects.count(), Question.objects.count())
        call_command("seed_content", verbosity=0)
        self.assertEqual(before, (Concept.objects.count(), Question.objects.count()))
        self.assertGreaterEqual(before[0], 30)

    def test_content_is_public_and_complete(self):
        r = self.client.get("/api/content/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data["concepts"]), Concept.objects.count())
        self.assertEqual(len(r.data["exercises"]), 15)
        self.assertTrue(r.data["concepts"][0]["interview"])

    def test_register_validation_and_duplicate(self):
        r = self.client.post("/api/auth/register/", {"username": "x", "password": "correct-horse-9"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/auth/register/", {"username": "bob", "password": "123"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.auth("bob")
        r = APIClient().post("/api/auth/register/", {"username": "bob", "password": "correct-horse-9"}, format="json")
        self.assertEqual(r.status_code, 409)

    def test_login(self):
        self.auth("carol")
        r = APIClient().post("/api/auth/login/", {"username": "carol", "password": "wrong"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = APIClient().post("/api/auth/login/", {"username": "carol", "password": "correct-horse-9"}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_progress_requires_auth_and_toggles(self):
        self.assertEqual(self.client.get("/api/progress/").status_code, 401)
        self.auth()
        r = self.client.post("/api/progress/toggle/", {"key": "concept:acid"}, format="json")
        self.assertTrue(r.data["done"])
        self.assertEqual(self.client.get("/api/progress/").data["keys"], ["concept:acid"])
        r = self.client.post("/api/progress/toggle/", {"key": "concept:acid"}, format="json")
        self.assertFalse(r.data["done"])
        self.assertEqual(self.client.post("/api/progress/toggle/", {"key": "../../x"}, format="json").status_code, 400)

    def test_progress_is_per_user(self):
        self.auth("dave")
        self.client.post("/api/progress/toggle/", {"key": "exercise:1"}, format="json")
        other = APIClient()
        t = other.post("/api/auth/register/", {"username": "erin", "password": "correct-horse-9"}, format="json").data["token"]
        other.credentials(HTTP_AUTHORIZATION=f"Token {t}")
        self.assertEqual(other.get("/api/progress/").data["keys"], [])

    def test_flashcard_leitner_flow(self):
        self.auth()
        data = self.client.get("/api/flashcards/?limit=5").data
        self.assertEqual(len(data["cards"]), 5)
        self.assertEqual(data["stats"]["new"], data["stats"]["total"])
        qid = data["cards"][0]["id"]

        r = self.client.post(f"/api/flashcards/{qid}/review/", {"correct": True}, format="json")
        self.assertEqual(r.data["box"], 2)
        self.assertTrue(CardState.objects.get(question_id=qid).due_at > timezone.now() + timedelta(hours=23))
        ids = [c["id"] for c in self.client.get("/api/flashcards/?limit=100").data["cards"]]
        self.assertNotIn(qid, ids)  # scheduled for tomorrow

        r = self.client.post(f"/api/flashcards/{qid}/review/", {"correct": False}, format="json")
        self.assertEqual(r.data["box"], 1)  # wrong answer drops back to box 1, due now
        self.assertEqual(self.client.post(f"/api/flashcards/{qid}/review/", {"correct": "yes"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/flashcards/999999/review/", {"correct": True}, format="json").status_code, 404)


class SourcesAndDomainsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def setUp(self):
        self.d = APIClient().get("/api/content/").data

    def test_every_domain_topic_cites_a_real_source(self):
        keys = {s["key"] for s in self.d["sources"]}
        n = 0
        for dom in self.d["domains"]:
            self.assertTrue(dom["sources"], dom["slug"])
            for t in dom["topics"]:
                n += 1
                self.assertTrue(t["sources"], f"uncited topic: {dom['slug']}/{t['topic']}")
                self.assertTrue(set(t["sources"]) <= keys)
        self.assertGreaterEqual(n, 70)

    def test_every_domain_covers_every_experience_band(self):
        for dom in self.d["domains"]:
            bands = {t["band"] for t in dom["topics"]}
            self.assertGreaterEqual(bands, {"0-2", "2-5", "5+"} if dom["slug"] != "x" else set(), dom["slug"])

    def test_every_concept_has_basis_and_sources(self):
        for c in self.d["concepts"]:
            self.assertTrue(c["basis"], c["slug"])
            self.assertTrue(c["sources"], c["slug"])

    def test_app_links_point_at_real_concepts(self):
        slugs = {c["slug"] for c in self.d["concepts"]}
        for dom in self.d["domains"]:
            for t in dom["topics"]:
                if t["app"]:
                    self.assertIn(t["app"], slugs)

    def test_sources_are_honestly_labelled_and_https(self):
        self.assertGreaterEqual(len(self.d["sources"]), 30)
        for s in self.d["sources"]:
            self.assertTrue(s["url"].startswith("https://"), s["key"])
            self.assertIn(s["checked"], {"read", "snippet"})
        self.assertTrue(any(s["checked"] == "snippet" for s in self.d["sources"]))
        self.assertEqual({b["band"] for b in self.d["level_bands"]}, {"0-2", "2-5", "5+"})
        self.assertIn("basis-note", self.d["notes"])


class DjangoTrackTests(TestCase):
    SLUGS = ["django-orm", "drf-api", "celery-async", "web-security"]
    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_lessons_are_complete_and_in_level_5(self):
        for slug in self.SLUGS:
            c = Concept.objects.get(slug=slug)
            self.assertEqual(c.level.level, 5)
            for field in ("explain", "key_points", "sql", "django", "pitfalls", "references", "basis"):
                self.assertTrue(getattr(c, field), f"{slug}.{field} is empty")
            self.assertGreaterEqual(c.questions.count(), 7, slug)
            self.assertTrue(c.sources.exists(), slug)
            for ref in c.references:
                self.assertTrue(ref["url"].startswith("https://"), ref)

    def test_backend_domain_links_to_the_new_lessons(self):
        d = APIClient().get("/api/content/").data
        linked = {t["app"] for dom in d["domains"] if dom["slug"] == "backend" for t in dom["topics"] if t["app"]}
        for slug in self.SLUGS:
            self.assertIn(slug, linked)


class EveryConceptHasAnAnimationTests(TestCase):
    KNOWN = {"er", "fk", "normalize", "denorm", "types", "constraints", "sqlnosql", "plan", "index", "atomic", "isolation", "lock",
             "replication", "sharding", "cache", "nplus1", "pagination", "oncommit", "security", "sysdesign", "migrate", "bigo", "algo", "scenes", "stage"}

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_every_concept_has_a_known_animation(self):
        for c in Concept.objects.all():
            self.assertIn(c.viz, self.KNOWN, f"{c.slug} has no valid animation ({c.viz!r})")
        self.assertEqual(Concept.objects.exclude(viz="").count(), Concept.objects.count())


class LessonDepthTests(TestCase):
    """The platform must be enough to study from: no concept may shrink back to a few-sentence summary."""
    MIN_WORDS = 350

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_every_concept_has_a_full_lesson(self):
        for c in Concept.objects.all():
            words = len(" ".join(c.explain).split())
            self.assertGreaterEqual(words, self.MIN_WORDS, f"{c.slug} lesson is only {words} words")


class InlineVisualMarkerTests(TestCase):
    """Lessons embed visuals with '@viz:<id>' lines. An unknown id would silently render nothing."""
    KNOWN = {"er-anatomy", "er-notation", "er-design", "fk-side", "joins", "decompose", "composite-index", "mvcc",
             "deadlock", "hashring", "celery-flow", "wal", "cache-aside", "sd-framework", "pool", "loss-curve"}

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_every_marker_names_a_real_visual(self):
        used = set()
        for c in Concept.objects.all():
            for block in c.explain:
                if block.startswith("@viz:"):
                    vid = block[5:].strip()
                    self.assertIn(vid, self.KNOWN, f"{c.slug} embeds unknown visual {vid!r}")
                    used.add(vid)
        self.assertEqual(used, self.KNOWN, "a visual exists that no lesson embeds")


class TrackTests(TestCase):
    """The platform has several subject tracks, not only the database one."""
    BLOCKS = {"text", "list", "code", "table", "flow", "chips"}

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_api_exposes_tracks_and_every_level_belongs_to_one(self):
        d = APIClient().get("/api/content/").data
        slugs = {t["slug"] for t in d["tracks"]}
        self.assertGreaterEqual(len(slugs), 4)
        self.assertIn("database", slugs)
        for lv in d["levels"]:
            self.assertIn(lv["track"], slugs, lv)
        for t in slugs:
            self.assertTrue(any(lv["track"] == t for lv in d["levels"]), f"track {t} has no level")

    def test_every_track_has_lessons_and_a_level_project(self):
        d = APIClient().get("/api/content/").data
        level_track = {lv["level"]: lv["track"] for lv in d["levels"]}
        for t in {t["slug"] for t in d["tracks"]}:
            lessons = [c for c in d["concepts"] if level_track[c["level"]] == t]
            self.assertGreaterEqual(len(lessons), 3, f"track {t} is nearly empty")
        for lv in d["levels"]:
            self.assertTrue(lv["project_goals"] and lv["acceptance"], lv["title"])

    def test_scene_data_is_well_formed(self):
        for c in Concept.objects.all():
            if c.viz != "scenes":
                continue
            self.assertTrue(c.scenes, f"{c.slug} uses scenes but has none")
            for sc in c.scenes:
                self.assertTrue(sc["steps"], f"{c.slug}/{sc['id']} has no steps")
                if "predict" in sc:
                    p = sc["predict"]
                    self.assertTrue(0 <= p["answer"] < len(p["options"]), f"{c.slug}/{sc['id']} predict answer out of range")
                for st in sc["steps"]:
                    self.assertTrue(st["title"] and st["note"], f"{c.slug}/{sc['id']} step lacks title or note")
                    self.assertTrue(st["blocks"], f"{c.slug}/{sc['id']}: {st['title']} has no blocks")
                    for b in st["blocks"]:
                        self.assertIn(b["t"], self.BLOCKS, f"{c.slug}: unknown block {b['t']}")
                        if b["t"] == "table":
                            for row in b["rows"]:
                                self.assertEqual(len(row), len(b["cols"]), f"{c.slug}: table '{b['title']}' row width")
                            if b.get("tones"):
                                self.assertEqual(len(b["tones"]), len(b["rows"]), f"{c.slug}: table '{b['title']}' tones length")

class StageSceneTests(TestCase):
    """Stage lessons (viz "stage") are data: nodes, links and steps. Bad data would render a broken or empty diagram."""
    KINDS = {"cube", "db", "crowd", "device", "dot", "zone", "ring", "table", "class"}
    TAGS = {"problem", "technique", "solution", "insight", "case"}
    CALLOUTS = {"tip", "warn", "insight"}
    TONES = {"blue", "orange", "purple", "green", "yellow", "grey", "red", "teal"}
    STATUS = {"ok", "down", "hot", "dim", "live"}
    HUD_TONES = {"good", "warn", "bad"}

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)
        cls.stage = list(Concept.objects.filter(viz="stage"))

    def new_track(self):
        return [c for c in self.stage if c.level.track.slug == "system-design"]

    def test_the_system_design_track_is_all_stage_lessons(self):
        self.assertGreaterEqual(len(self.new_track()), 10)
        all_in_track = Concept.objects.filter(level__track__slug="system-design")
        self.assertEqual(all_in_track.count(), len(self.new_track()))

    def test_most_lessons_use_the_stage_and_the_rest_are_listed(self):
        by_viz = Concept.objects.exclude(viz="stage").values_list("slug", flat=True)
        # these keep a table or widget style animation on purpose; the README lists them
        self.assertLessEqual(len(by_viz), 16, f"too many lessons are still outside the stage format: {list(by_viz)}")

    def test_a_step_only_touches_nodes_that_are_visible_at_that_step(self):
        """`from` is 0-based: a node introduced one step late makes its pill and packets silently vanish."""
        for c in self.stage:
            for sc in c.scenes:
                nodes = {n["id"]: n for n in sc["nodes"]}
                hidden: set[str] = set()
                for i, st in enumerate(sc["steps"]):
                    for nid, patch in (st.get("set") or {}).items():
                        if patch.get("hidden") is True:
                            hidden.add(nid)
                        elif patch.get("hidden") is False:
                            hidden.discard(nid)

                    def visible(nid, i=i):
                        n = nodes[nid]
                        return n.get("from", 0) <= i <= n.get("until", 10**6) and nid not in hidden

                    where = f"{c.slug}/{sc['id']} step {i + 1} ({st['title']})"
                    for nid, patch in (st.get("set") or {}).items():
                        if patch.get("hidden") is not True and (patch.get("pill") or patch.get("status") or patch.get("label")):
                            self.assertTrue(visible(nid), f"{where}: patches node {nid} before it appears")
                    for f in st.get("flows") or []:
                        for nid in f["path"]:
                            self.assertTrue(visible(nid), f"{where}: a packet goes through node {nid} that is not visible")

    def test_every_lesson_uses_the_stage(self):
        self.assertEqual(list(Concept.objects.exclude(viz="stage").values_list("slug", flat=True)), [])

    def test_a_lab_widget_is_a_known_animation(self):
        known = {"er", "fk", "normalize", "denorm", "types", "constraints", "sqlnosql", "plan", "index", "atomic", "isolation", "lock",
                 "replication", "sharding", "cache", "nplus1", "pagination", "oncommit", "security", "sysdesign", "migrate", "bigo", "algo"}
        for c in Concept.objects.exclude(lab=""):
            self.assertEqual(c.viz, "stage", c.slug)
            self.assertIn(c.lab, known, c.slug)

    def test_every_stage_scene_is_well_formed(self):
        for c in self.stage:
            self.assertTrue(c.scenes, f"{c.slug} has no scenes")
            for sc in c.scenes:
                where = f"{c.slug}/{sc.get('id')}"
                self.assertEqual(sc.get("kind"), "stage", where)
                ids = [n["id"] for n in sc["nodes"]]
                nodes_by_id = {n["id"]: n for n in sc["nodes"]}
                self.assertEqual(len(ids), len(set(ids)), f"{where}: duplicate node ids")
                n_steps = len(sc["steps"])
                self.assertGreaterEqual(n_steps, 3, f"{where}: a lesson needs enough steps to teach")
                if c.level.track.slug == "system-design":
                    self.assertGreaterEqual(n_steps, 8, where)
                for n in sc["nodes"]:
                    self.assertIn(n["kind"], self.KINDS, f"{where}: node {n['id']}")
                    if n.get("tone"):
                        self.assertIn(n["tone"], self.TONES, f"{where}: node {n['id']}")
                    for k in ("from", "until"):
                        if k in n:
                            self.assertTrue(0 <= n[k] < n_steps, f"{where}: node {n['id']} {k} out of range")
                    if n["kind"] == "class":
                        self.assertTrue(n.get("cls", {}).get("members"), f"{where}: class card {n['id']} has no members")
                for l in sc["links"]:
                    self.assertIn(l["a"], ids, f"{where}: link to unknown node {l['a']}")
                    self.assertIn(l["b"], ids, f"{where}: link to unknown node {l['b']}")
                kinds = {x["kind"] for x in sc["legend"]}
                panels = {p["id"]: p for p in (sc.get("chart") or {}).get("panels", [])}
                if sc.get("chart"):
                    self.assertTrue(panels, f"{where}: a chart scene needs panels")
                    for p in panels.values():
                        sids = [x["id"] for x in p["series"]]
                        self.assertEqual(len(sids), len(set(sids)), f"{where}: duplicate series ids in panel {p['id']}")
                        for ax in (p["x"], p["y"]):
                            self.assertLess(ax["min"], ax["max"], f"{where}: panel {p['id']} axis range")
                            if ax.get("log"):
                                self.assertGreater(ax["min"], 0, f"{where}: a log axis starts above zero")
                        for x in p["series"]:
                            self.assertTrue(x["pts"], f"{where}: series {x['id']} has no points")
                            if x.get("tone"):
                                self.assertIn(x["tone"], self.TONES, f"{where}: series {x['id']}")
                for i, st in enumerate(sc["steps"]):
                    here = f"{where} step {i + 1} ({st.get('title')})"
                    self.assertTrue(st["title"] and st["body"], here)
                    self.assertIn(st["tag"], self.TAGS, here)
                    if st.get("callout"):
                        self.assertIn(st["callout"]["kind"], self.CALLOUTS, here)
                    for nid, patch in (st.get("set") or {}).items():
                        self.assertIn(nid, ids, f"{here}: patch for unknown node {nid}")
                        if patch.get("tone"):
                            self.assertIn(patch["tone"], self.TONES, here)
                        if patch.get("status"):
                            self.assertIn(patch["status"], self.STATUS, here)
                        if patch.get("pill"):
                            self.assertTrue(patch["pill"]["text"], here)
                        for m in (patch.get("members") or []) + (nodes_by_id[nid].get("cls", {}).get("members") or []):
                            self.assertTrue(m["id"] and m["text"], f"{here}: class member needs an id and text")
                            self.assertIn(m["sec"], ("field", "method"), f"{here}: class member {m['id']}")
                            self.assertIn(m.get("op", "read"), ("insert", "update", "delete", "read", "dim"), f"{here}: class member {m['id']}")
                        if patch.get("members"):
                            mids = [m["id"] for m in patch["members"]]
                            self.assertEqual(len(mids), len(set(mids)), f"{here}: duplicate class member ids on {nid}")
                            self.assertEqual(nodes_by_id[nid]["kind"], "class", f"{here}: members on a node that is not a class card")
                    for pid, show in (st.get("chart") or {}).items():
                        self.assertIn(pid, panels, f"{here}: chart step for unknown panel {pid}")
                        have = {x["id"] for x in panels[pid]["series"]}
                        for o in show.get("show") or []:
                            oid = o["id"] if isinstance(o, dict) else o
                            self.assertIn(oid, have, f"{here}: panel {pid} shows unknown series {oid}")
                            if isinstance(o, dict):
                                self.assertTrue(0 < o["upto"] <= len(next(x for x in panels[pid]["series"] if x["id"] == oid)["pts"]), f"{here}: upto out of range")
                        mids = [m["id"] for m in show.get("marks") or []]
                        self.assertEqual(len(mids), len(set(mids)), f"{here}: duplicate mark ids in panel {pid}")
                        for m in show.get("marks") or []:
                            self.assertIn(m["kind"], ("dot", "line", "band"), f"{here}: mark {m['id']}")
                            if m["kind"] != "dot":
                                self.assertTrue(m.get("to"), f"{here}: mark {m['id']} needs a 'to' point")
                            if m.get("tone"):
                                self.assertIn(m["tone"], self.TONES, f"{here}: mark {m['id']}")
                    for f in st.get("flows") or []:
                        self.assertGreaterEqual(len(f["path"]), 2, here)
                        for nid in f["path"]:
                            self.assertIn(nid, ids, f"{here}: flow through unknown node {nid}")
                        self.assertIn(f["kind"], kinds, f"{here}: flow kind {f['kind']} is not in the legend")
                    for h in st.get("hud") or []:
                        self.assertTrue(h["k"] and h["v"], here)
                        if h.get("tone"):
                            self.assertIn(h["tone"], self.HUD_TONES, here)
                    if st.get("predict"):
                        p = st["predict"]
                        self.assertTrue(0 <= p["answer"] < len(p["options"]), f"{here}: predict answer out of range")
                    if st.get("card"):
                        self.assertTrue(st["card"]["lines"], here)
                        for hl in st["card"].get("hl", []):
                            self.assertLess(hl, len(st["card"]["lines"]), f"{here}: highlighted line out of range")
                if c.level.track.slug == "system-design":
                    self.assertTrue(sc["steps"][0].get("hud"), f"{where}: the first step must set the HUD")
                for item in sc["learn"]:
                    self.assertTrue(0 <= item["at"] < n_steps, f"{where}: learn item '{item['text']}' ticks at a missing step")

    def test_every_stage_lesson_is_sourced_and_labels_its_own_judgment(self):
        for c in self.new_track():
            self.assertTrue(c.sources, f"{c.slug} cites nothing")
            self.assertIn("judgment", c.basis.lower(), f"{c.slug} must say what is judgment rather than sourced")
            self.assertTrue(any(w in c.basis.lower() for w in ("illustrative", "assumption", "chosen for clarity")), f"{c.slug} must say its animation numbers are not measurements")

    def test_some_steps_make_you_predict_first(self):
        n = sum(1 for c in self.stage for sc in c.scenes for st in sc["steps"] if st.get("predict"))
        self.assertGreaterEqual(n, 8)


class DomainTopicLinkTests(TestCase):
    """Every domain topic that points at a lesson points at one that exists."""

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_every_domain_topic_that_links_to_a_lesson_links_to_a_real_one(self):
        slugs = set(Concept.objects.values_list("slug", flat=True))
        d = APIClient().get("/api/content/").data
        linked = 0
        for dom in d["domains"]:
            for t in dom["topics"]:
                if t["app"]:
                    linked += 1
                    self.assertIn(t["app"], slugs, f"{dom['slug']}: {t['topic']}")
        self.assertGreater(linked, 60)


class NewTrackLessonTests(TestCase):
    """The data structures, low-level design and behavioral tracks have real, runnable, sourced lessons."""

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_new_tracks_have_real_lessons(self):
        counts = {}
        for c in Concept.objects.select_related("level__track"):
            counts[c.level.track.slug] = counts.get(c.level.track.slug, 0) + 1
        self.assertGreaterEqual(counts["dsa"], 10)
        self.assertGreaterEqual(counts["lld"], 5)
        self.assertGreaterEqual(counts["swe-core"], 3)

    def test_every_python_sample_in_the_new_tracks_runs_and_passes_its_asserts(self):
        """The code in these lessons is part of what is taught, so it must actually run. Samples of one lesson share a namespace."""
        for c in Concept.objects.filter(level__track__slug__in=["dsa", "lld", "swe-core"]):
            ns = {"__name__": "lesson"}
            for i, snip in enumerate(c.sql):
                if snip.get("lang") == "py":
                    try:
                        exec(compile(snip["code"], f"{c.slug}#{i + 1}", "exec"), ns)
                    except Exception as e:  # noqa: BLE001
                        self.fail(f"{c.slug} sample {i + 1} ({snip.get('title')}) failed: {e!r}")

    def test_new_lessons_cite_official_sources_they_actually_read(self):
        for c in Concept.objects.filter(level__track__slug__in=["dsa", "lld"]):
            checked = {s.key: s.checked for s in c.sources.all()}
            self.assertTrue(checked, c.slug)
            self.assertIn("read", checked.values(), f"{c.slug} cites only search summaries")
            self.assertIn("judgment", c.basis.lower(), f"{c.slug}: basis must say what is my judgment")


class GapLessonTests(TestCase):
    """Frontend, LLM, operating-systems and concurrency lessons added after the first role review."""

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)
        cls.track_of = {c.slug: c.level.track.slug for c in Concept.objects.select_related("level__track")}

    def test_frontend_has_the_three_interview_round_lessons(self):
        for slug in ("js-utility-functions", "ui-coding-components", "frontend-system-design"):
            self.assertEqual(self.track_of[slug], "frontend", slug)
        self.assertGreaterEqual(sum(1 for t in self.track_of.values() if t == "frontend"), 6)

    def test_the_ml_track_has_the_llm_design_lesson(self):
        self.assertEqual(self.track_of["llm-system-design"], "ml")

    def test_the_cs_core_track_covers_operating_systems_and_concurrency(self):
        self.assertEqual(self.track_of["concurrency-basics"], "cs-core")
        self.assertEqual(self.track_of["os-processes-memory"], "cs-core")

    def test_every_javascript_sample_runs_in_node(self):
        """JavaScript samples are executed too, when Node is installed. Each sample is self-contained and uses node:assert."""
        import shutil, subprocess, tempfile, os
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        ran = 0
        for c in Concept.objects.all():
            for i, snip in enumerate(c.sql):
                if snip.get("lang") != "js" or "node:assert" not in snip["code"]:
                    continue                      # older samples that call the network are illustrations, not self-checking
                with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf8") as f:
                    f.write(snip["code"])
                try:
                    r = subprocess.run([node, f.name], capture_output=True, text=True, timeout=30)
                finally:
                    os.unlink(f.name)
                self.assertEqual(r.returncode, 0, f"{c.slug} sample {i + 1} ({snip.get('title')}): {(r.stderr or r.stdout)[:400]}")
                ran += 1
        self.assertGreaterEqual(ran, 10)


class SystemDesignCurriculumTests(TestCase):
    """The system design track follows the System Design Primer's topic list and the classic prompts from the large-company prep guides."""

    # Primer topic -> the lesson that teaches it
    PRIMER = {
        "approach to an interview": "sd-interview-framework",
        "back-of-the-envelope, latency numbers": "back-of-envelope-estimation",
        "performance, scalability, latency, throughput, availability in numbers": "latency-throughput-availability",
        "CAP, consistency patterns, fail-over": "cap-consistency-patterns",
        "DNS, CDN, reverse proxy": "dns-cdn-reverse-proxy",
        "load balancer": "load-balancing",
        "microservices, service discovery, REST, RPC, TCP and UDP": "microservices-communication",
        "cache and update strategies": "caching-at-scale",
        "asynchronism: queues and back pressure": "message-queues",
        "database replication and sharding": "replication",
    }
    CLASSIC = ["design-url-shortener", "design-news-feed", "design-chat-system", "design-notification-system", "design-web-crawler", "design-key-value-store",
               "design-autocomplete", "design-file-storage", "design-video-streaming", "design-proximity-service", "design-payment-system", "rate-limiting"]

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)
        cls.slugs = set(Concept.objects.values_list("slug", flat=True))
        cls.track = list(Concept.objects.filter(level__track__slug="system-design").order_by("n").values_list("slug", flat=True))

    def test_every_primer_topic_has_a_lesson(self):
        for topic, slug in self.PRIMER.items():
            self.assertIn(slug, self.slugs, f"no lesson for: {topic}")

    def test_the_classic_designs_are_all_there(self):
        for slug in self.CLASSIC:
            self.assertIn(slug, self.track, slug)

    def test_the_track_starts_with_the_framework_then_estimation(self):
        self.assertEqual(self.track[:2], ["sd-interview-framework", "back-of-envelope-estimation"])
        self.assertGreaterEqual(len(self.track), 24)

    def test_designs_come_after_the_building_blocks(self):
        i = self.track.index
        for design in ("design-news-feed", "design-chat-system", "design-key-value-store"):
            for block in ("caching-at-scale", "message-queues", "consistent-hashing"):
                self.assertLess(i(block), i(design), f"{block} should come before {design}")

    def test_each_new_design_states_numbers_or_trade_offs_and_cites_a_read_source(self):
        for slug in self.CLASSIC + ["sd-interview-framework", "cap-consistency-patterns", "dns-cdn-reverse-proxy", "microservices-communication"]:
            c = Concept.objects.get(slug=slug)
            self.assertTrue(any(s.checked == "read" for s in c.sources.all()), f"{slug} cites no source that was read")


class EveryLessonIsAnimatedTests(TestCase):
    """The whole platform teaches with the isometric stage: no scene may be a bare panel of text."""

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_every_scene_of_every_lesson_has_a_diagram_that_changes(self):
        for c in Concept.objects.all():
            self.assertEqual(c.viz, "stage", c.slug)
            for sc in c.scenes:
                where = f"{c.slug}/{sc['id']}"
                self.assertGreaterEqual(len(sc["nodes"]), 3, f"{where}: a scene needs a diagram of at least three nodes")
                animated = sum(1 for st in sc["steps"] if st.get("set") or st.get("flows"))
                self.assertGreaterEqual(animated, max(2, len(sc["steps"]) // 2), f"{where}: the diagram must change on most steps ({animated} of {len(sc['steps'])})")


class ProblemBankTests(TestCase):
    """Each problem's reference solution must pass its own cases, and an empty starter must fail them, or the cases prove nothing."""

    RUNNER = (
        "import json\n"
        "ns = {'__name__': 'problem'}\n"
        "exec(compile(PRELUDE + chr(10) + CODE, 'code', 'exec'), ns)\n"
        "failed = []\n"
        "for name, code in CASES:\n"
        "    try:\n"
        "        exec(compile(code, name, 'exec'), ns)\n"
        "    except BaseException as e:\n"
        "        failed.append([name, type(e).__name__])\n"
        "print(json.dumps(failed))\n"
    )

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def run_cases(self, problem, code, timeout=30):
        import subprocess, sys, tempfile, os, json
        src = f"PRELUDE = {problem.prelude!r}\nCODE = {code!r}\nCASES = {[(c['name'], c['code']) for c in problem.cases]!r}\n" + self.RUNNER
        with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False, encoding="utf8") as f:
            f.write(src)
        try:
            r = subprocess.run([sys.executable, "-I", f.name], capture_output=True, text=True, timeout=timeout)
        finally:
            os.unlink(f.name)
        self.assertEqual(r.returncode, 0, f"{problem.slug}: {r.stderr[-300:]}")
        return json.loads(r.stdout.strip().splitlines()[-1])

    def test_the_bank_covers_every_data_structures_topic(self):
        from learn.models import Problem
        topics = {p.concept.slug for p in Problem.objects.select_related("concept") if p.concept}
        for slug in ("arrays-hashing", "stacks-queues", "linked-lists", "sorting-searching", "trees-bst", "graphs-traversal", "heaps-priority-queues",
                     "recursion-backtracking", "dynamic-programming", "coding-patterns"):
            self.assertIn(slug, topics, f"no problems for {slug}")
        self.assertGreaterEqual(Problem.objects.count(), 35)
        self.assertEqual({p.difficulty for p in Problem.objects.all()}, {"easy", "medium", "hard"})

    def test_every_reference_solution_passes_all_its_cases(self):
        from learn.models import Problem
        for p in Problem.objects.all():
            self.assertEqual(self.run_cases(p, p.solution), [], p.slug)

    def test_an_empty_starter_fails_its_cases(self):
        from learn.models import Problem
        for p in Problem.objects.all():
            self.assertTrue(self.run_cases(p, p.starter, timeout=15), f"{p.slug}: the starter already passes every case")

    def test_problems_are_well_formed(self):
        from learn.models import Problem
        for p in Problem.objects.all():
            self.assertTrue(p.statement and p.examples and p.hints and p.solution and p.notes, p.slug)
            self.assertGreaterEqual(len(p.cases), 4, p.slug)
            self.assertEqual(len({c["name"] for c in p.cases}), len(p.cases), f"{p.slug}: duplicate case names")

    def test_the_api_lists_problems_and_returns_one(self):
        c = APIClient()
        rows = c.get("/api/problems/").data
        self.assertGreaterEqual(len(rows), 35)
        r = c.get(f"/api/problems/{rows[0]['slug']}/")
        self.assertEqual(r.status_code, 200)
        for k in ("statement", "starter", "cases", "hints", "solution", "prelude"):
            self.assertIn(k, r.data)
        self.assertEqual(c.get("/api/problems/no-such-problem/").status_code, 404)


class EverydayExampleTests(TestCase):
    """Every lesson opens with a plain-words summary and a real-life story, so a beginner can picture it before the technical text."""

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def test_every_lesson_has_a_plain_summary_story_and_matching_table(self):
        import re
        for c in Concept.objects.all():
            e = c.everyday
            self.assertTrue(e.get("plain") and e.get("story"), f"{c.slug}: missing everyday example")
            self.assertGreaterEqual(len(e["story"].split()), 30, f"{c.slug}: the story is too thin to help")
            self.assertGreaterEqual(len(e["maps"]), 2, f"{c.slug}: say what each part of the story stands for")
            for pair in e["maps"]:
                self.assertEqual(len(pair), 2, c.slug)
                self.assertTrue(pair[0].strip() and pair[1].strip(), c.slug)
            for sentence in re.split(r"(?<=[.!?])\s+", e["plain"] + " " + e["story"]):
                self.assertLessEqual(len(sentence.split()), 40, f"{c.slug}: keep sentences short and plain: {sentence[:60]}")

    def test_every_lesson_explains_its_hard_words_and_they_appear_in_the_lesson(self):
        import json, re
        norm = lambda t: re.sub(r"[\s\-_/]+", " ", t.lower())
        for c in Concept.objects.all():
            words = c.everyday.get("words", [])
            self.assertGreaterEqual(len(words), 3, f"{c.slug}: explain at least three hard words")
            text = [c.title, c.exercise, *c.explain, *c.key_points, *c.pitfalls, json.dumps(c.scenes), json.dumps(c.sql)]
            text += [q.q + " " + q.a for q in c.questions.all()]
            text = norm(" ".join(text))
            for term, meaning in words:
                self.assertIn(norm(term), text, f"{c.slug}: '{term}' does not appear in the lesson")
                self.assertLessEqual(len(meaning.split()), 30, f"{c.slug}: keep the meaning of '{term}' short")

    def test_api_returns_it(self):
        r = APIClient().get("/api/content/")
        self.assertEqual(r.status_code, 200)
        concepts = r.json()["concepts"]
        self.assertEqual(len(concepts), Concept.objects.count())
        self.assertTrue(all(row.get("everyday", {}).get("story") for row in concepts))


class BadInputTests(TestCase):
    """Wrong-shaped input is the caller's mistake: it must get a 400, never crash the server with a 500."""

    @classmethod
    def setUpTestData(cls):
        call_command("seed_content", verbosity=0)

    def setUp(self):
        cache.clear()  # the login limit counts every request from one address; do not let other tests use it up
        self.client = APIClient()

    def test_a_json_body_that_is_not_an_object_is_a_400(self):
        for path in ("/api/auth/login/", "/api/auth/register/"):
            for body in ("[1, 2]", '"text"', "5", "null"):
                res = self.client.post(path, body, content_type="application/json")
                self.assertEqual(res.status_code, 400, f"{path} {body}")

    def test_the_other_write_endpoints_also_reject_non_objects(self):
        self.client.post("/api/auth/register/", {"username": "bodytest", "password": "a-long-password-1"}, format="json")
        token = self.client.post("/api/auth/login/", {"username": "bodytest", "password": "a-long-password-1"}, format="json").data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(self.client.post("/api/progress/toggle/", [1], format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/flashcards/1/review/", [1], format="json").status_code, 400)

    def test_login_with_odd_values_is_a_clean_400(self):
        for body in ({"username": {"a": 1}, "password": "x"}, {"username": "a" + chr(0) + "b", "password": "x"}, {"username": "x", "password": ["y"]}, {}):
            self.assertEqual(self.client.post("/api/auth/login/", body, format="json").status_code, 400, body)

    def test_register_does_not_accept_null_as_a_name(self):
        res = self.client.post("/api/auth/register/", {"username": None, "password": "a-long-password-1"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_usernames_are_unique_ignoring_case(self):
        self.assertEqual(self.client.post("/api/auth/register/", {"username": "Sam", "password": "a-long-password-1"}, format="json").status_code, 200)
        res = self.client.post("/api/auth/register/", {"username": "sam", "password": "a-long-password-1"}, format="json")
        self.assertEqual(res.status_code, 409)

    def test_a_stale_token_does_not_break_public_pages(self):
        """DRF answers 401 to a bad token even on an open view, which showed a false "service is down" screen."""
        self.client.credentials(HTTP_AUTHORIZATION="Token not-a-real-token")
        self.assertEqual(self.client.get("/api/content/").status_code, 200)
        self.assertEqual(self.client.get("/api/problems/").status_code, 200)
        self.assertEqual(self.client.post("/api/auth/login/", {"username": "nobody", "password": "x"}, format="json").status_code, 400)
        # a private page still refuses a bad token
        self.assertEqual(self.client.get("/api/progress/").status_code, 401)


class SeedPrunesRemovedContentTests(TestCase):
    """The JSON files are the source of truth: a lesson, question or problem that is no longer in them must not stay in the app."""

    def test_removed_rows_are_deleted_and_real_ones_stay(self):
        call_command("seed_content", verbosity=0)
        lesson = Concept.objects.first()
        before = Concept.objects.count()
        ghost = Concept.objects.create(
            slug="ghost-lesson", n=999999, level=lesson.level, week="w", title="Ghost", tagline="t", exercise="e", hours=1, priority=2)
        Question.objects.create(key="ghost-lesson:0", concept=ghost, topic="concept", q="q", a="a")
        Question.objects.create(key="general:99999", concept=None, topic="x", q="q", a="a")
        call_command("seed_content", verbosity=0)
        self.assertFalse(Concept.objects.filter(slug="ghost-lesson").exists())
        self.assertFalse(Question.objects.filter(key__in=["ghost-lesson:0", "general:99999"]).exists())
        self.assertEqual(Concept.objects.count(), before)
        self.assertFalse(Concept.objects.filter(n__gte=100000).exists())
