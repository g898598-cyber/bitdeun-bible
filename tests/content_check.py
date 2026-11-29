"""콘텐츠 정합성 검사 — 주석 절 번호, 오늘의 말씀 참조, 퀴즈 정답, 선배 어록."""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = json.load(open(os.path.join(ROOT, "data", "index.json"), encoding="utf-8"))
BOOKS = {b["id"]: b for b in IDX["books"]}
problems = []


def read_js(path):
    return open(os.path.join(ROOT, path), encoding="utf-8").read()


def chapters_of(b):
    return json.load(open(os.path.join(ROOT, "data", "bible", f"{b}.json"), encoding="utf-8"))["chapters"]


# 주석 키/절 번호 검사
keys = []
for f in ["assets/js/commentary-ot.js", "assets/js/commentary-nt.js"]:
    src = read_js(f)
    keys += re.findall(r'^\s{2}"([a-z0-9]+)"\s*:\s*\{', src, flags=re.M)
src_all = read_js("assets/js/commentary-ot.js") + read_js("assets/js/commentary-nt.js")
entries = re.split(r'^\s{2}"([a-z0-9]+)"\s*:\s*\{', src_all, flags=re.M)
pairs = list(zip(entries[1::2], entries[2::2]))
print("주석 장 수:", len(pairs))
for key, body in pairs:
    m = re.match(r"^([a-z0-9]+?)(\d+)$", key)
    if not m:
        problems.append(f"주석 키 형식: {key}")
        continue
    b, c = m.group(1), int(m.group(2))
    if b not in BOOKS:
        problems.append(f"없는 책: {key}")
        continue
    if c > BOOKS[b]["chapters"]:
        problems.append(f"장 범위 초과: {key}")
        continue
    vs = len(chapters_of(b)[c - 1])
    for field in ("easy", "points", "apply", "notes", "background", "oneLine", "title"):
        if field + ":" not in body:
            problems.append(f"{key}: '{field}' 없음")
    for v in re.findall(r"\{ v: (\d+)", body):
        if int(v) < 1 or int(v) > vs:
            problems.append(f"{key}: 주석 절 번호 {v} (1~{vs})")

# 오늘의 말씀
today = json.load(open(os.path.join(ROOT, "data", "today.json"), encoding="utf-8"))["items"]
print("오늘의 말씀:", len(today))
for it in today:
    vs = len(chapters_of(it["book"])[it["chapter"] - 1])
    a, b2 = (int(x) for x in it["range"].split("-")) if "-" in it["range"] else (int(it["range"]), int(it["range"]))
    if b2 > vs:
        problems.append(f"오늘의 말씀 {it['ref']} 범위 초과 (최대 {vs})")
    for f in ("title", "easy", "prayer", "action"):
        if not it[f].strip():
            problems.append(f"오늘의 말씀 {it['ref']} {f} 비어 있음")
    if re.search(r"[\u4e00-\u9fff\u3040-\u30ff]", it["easy"] + it["title"]):
        problems.append(f"오늘의 말씀 {it['ref']} 한자/가나 혼입")

# 상황별
moods = json.load(open(os.path.join(ROOT, "data", "moods.json"), encoding="utf-8"))["moods"]
print("상황별 묵상:", len(moods))
for m in moods:
    if len(m["verses"]) != 3:
        problems.append(f"무드 {m['key']} 말씀 수 {len(m['verses'])}")

# 퀴즈
quiz_src = read_js("assets/js/data.js")
quiz_block = quiz_src.split("window.SMD_QUIZ = [")[1].split("];")[0]
qs = re.findall(r'\{ q: "(.*?)", a: (\d), o: \[(.*?)\], e: "(.*?)" \}', quiz_block)
print("퀴즈:", len(qs))
seen = set()
for q, a, o, e in qs:
    if q in seen:
        problems.append(f"퀴즈 중복: {q}")
    seen.add(q)
    opts = re.findall(r'"(.*?)"', o)
    if len(opts) != 4:
        problems.append(f"퀴즈 보기 4개 아님: {q}")
    if int(a) > 3:
        problems.append(f"퀴즈 정답 인덱스: {q}")
    if not e:
        problems.append(f"퀴즈 해설 없음: {q}")

# 선배
hero_src = read_js("assets/js/heroes.js")
heroes = re.findall(r'name: "(.*?)"', hero_src)
print("믿음의 선배:", len(heroes))
for f in ("quote", "source", "ministry", "point"):
    cnt = hero_src.count(f + ":")
    if cnt != len(heroes):
        problems.append(f"선배 {f} 개수 {cnt} != {len(heroes)}")

# 성경 인물 인용이 실제 본문에 있는지 (성경 출처만)
bible_checks = [
    ("창세기 22:8", "gen", 22, 8, "번제할 어린 양은 하나님이 자기를 위하여 친히 준비하시리라"),
    ("신명기 6:5", "deu", 6, 5, "마음을 다하고 성품을 다하고 힘을 다하여"),
    ("시편 27:1", "psa", 27, 1, "여호와는 나의 빛이요 나의 구원이시니"),
    ("잠언 1:7", "pro", 1, 7, "여호와를 경외하는 것이 지식의 근본"),
    ("이사야 6:8", "isa", 6, 8, "내가 여기 있나이다 나를 보내소서"),
    ("예레미야 20:9", "jer", 20, 9, "나의 중심이 불붙는 것 같아서 골수에 사무치니"),
    ("다니엘 3:17", "dan", 3, 17, "우리를 극렬히 타는 풀무 가운데서 능히 건져내시겠고"),
    ("마태복음 16:16", "mat", 16, 16, "주는 그리스도시요 살아 계신 하나님의 아들이시니이다"),
    ("요한일서 4:19", "1jn", 4, 19, "그가 먼저 우리를 사랑하셨음이라"),
    ("갈라디아서 2:20", "gal", 2, 20, "내 안에 그리스도께서 사신 것이라"),
    ("사도행전 7:60", "act", 7, 60, "이 죄를 저들에게 돌리지 마옵소서"),
]
for label, b, c, v, phrase in bible_checks:
    text = chapters_of(b)[c - 1][v - 1]
    if phrase.replace(" ", "") not in text.replace(" ", ""):
        problems.append(f"성경 인용 불일치 {label}: '{phrase}' / 실제: {text[:60]}")

print("\n문제", len(problems), "건")
for p in problems:
    print("-", p)
sys.exit(1 if problems else 0)
