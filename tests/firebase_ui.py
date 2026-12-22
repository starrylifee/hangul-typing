"""End-to-end test against a throwaway demo project on two local Firebase emulators.
Start Auth at 127.0.0.1:19098 and Firestore at 127.0.0.1:18568 with firestore.rules.
Supply the three compat scripts in out/implementation/compat. No live credentials.
"""

from renewal_ui import OUT, ROOT, expect, sync_playwright, type_lines, clock_for_typing
from pathlib import Path
from urllib.parse import urlsplit, unquote
from uuid import uuid4
from socket import create_connection

# Isolated origin, project, auth and Firestore listeners. Never navigates to the app host.
LOCAL = "http://127.0.0.1:16371/"
ASSETS = OUT.parent / "compat"
PROJECT = "demo-typing-rewards"
cfg = f"var FB_CONFIG = {{ projectId: '{PROJECT}',apiKey:'test-only',authDomain:'localhost', appId:'1:234:web:567'}};"
hook = """
;(() => {
  const init = firebase.initializeApp.bind(firebase);
  firebase.initializeApp = (cfg, name) => {
    if(cfg.projectId!=='demo-typing-rewards') throw new Error('Expected local project');
    const app = init(cfg,name);
    app.auth().useEmulator('http://127.0.0.1:19098',{ disableWarnings:true });
    app.firestore().useEmulator('127.0.0.1',18568);
    return app;
  };
})();
"""
blocked = []
calls = []
errors = []


def serve(route):
    r = route.request
    u = urlsplit(r.url)
    path = unquote(u.path)
    if u.scheme == "http" and u.hostname == "127.0.0.1" and u.port in (19098, 18568):
        return route.continue_()
    if u.hostname == "www.gstatic.com" and "/firebasejs/10.14.1/" in path:
        file = ASSETS / Path(path).name
        code = file.read_bytes()
        if file.name == "firebase-firestore-compat.js":
            code += b"\n" + hook.encode()
        return route.fulfill(body=code, content_type="text/javascript")
    if r.url.startswith(LOCAL):
        if path == "/js/fb-config.js":
            return route.fulfill(body=cfg, content_type="text/javascript")
        if path.startswith("/api/"):
            calls.append([path, r.post_data_json["action"]])
            return route.fulfill(json={"status": "ok", "students": []})
        file = (ROOT / path.lstrip("/")).resolve()
        if (
            ROOT in file.parents
            and file.is_file()
            and file.suffix in [".html", ".js", ".css", ".jpg", ".png", ".ico", ".woff2", ".svg"]
        ):
            return route.fulfill(path=file)
    blocked.append(u.hostname)
    return route.abort()


def load(b, suffix="index.html", context=None):
    c = context or b.new_context(
        viewport={"width": 1366, "height": 768},
        service_workers="block",
        timezone_id="Asia/Seoul",
        locale="ko-KR",
    )
    c.grant_permissions(["local-network-access"], origin=LOCAL.rstrip("/"))
    p = c.new_page()
    p.route("**/*", serve)
    p.on("pageerror", lambda e: errors.append(str(e).split("http")[0][:120]))
    p.on("dialog", lambda d: d.accept())
    p.set_default_timeout(9000)
    p.goto(LOCAL + suffix)
    p.evaluate("document.fonts.ready")
    return p


def check_student(p, code, nick, pin, number):
    p.locator("#btn-login").click()
    for k, v in zip(["code", "nick", "pin", "no"], [code, nick, pin, str(number)]):
        p.locator("#cloud-" + k).fill(v)
    p.locator("#cloud-ok").click()
    p.wait_for_function(
        "!document.querySelector('#cloud-modal').open || !document.querySelector('#cloud-ok').disabled"
    )
    if p.locator("#cloud-modal").is_visible():
        return p.locator("#cloud-msg").inner_text()
    return ""


for port in (19098, 18568):
    with create_connection(("127.0.0.1", port), timeout=2):
        pass
for module in ("app", "auth", "firestore"):
    assert (ASSETS / f"firebase-{module}-compat.js").is_file(), "Missing Firebase v10.14.1 browser SDK"
with sync_playwright() as pw:
    b = pw.chromium.launch()
    try:
        tr = load(b, "teacher.html")
        assert not errors, errors
        tr.evaluate(
            "async email=>{await firebase.auth().createUserWithEmailAndPassword(email,'local-fixture');return true;}",
            "t" + uuid4().hex + "@example.test",
        )
        tr.locator("#newclass-modal").wait_for()
        tr.locator("#newclass-name").fill("가상 학급")
        tr.locator("#newclass-ok").click()
        tr.locator("#backup-later").click()
        code = tr.locator("#class-code").inner_text()
        assert code.isnumeric() and len(code) == 6
        tr.locator("[data-tab=goal]").click()
        tr.locator("#goal-min").fill("1")
        tr.locator("#btn-save-goal").click()
        expect(tr.locator("#goal-now")).to_contain_text("1분")
        tr.locator("[data-tab=students]").click()
        print("PASS local class creation, goal save and actual Firestore listeners")
        s = load(b)
        msg = check_student(s, code, "가상가", "1111", 1)
        assert not msg, msg
        expect(tr.locator("#stu-rows tr")).to_have_count(1)
        clock_for_typing(s)
        s.evaluate("APP.startPractice('word',2)")
        type_lines(s, seconds=22)
        expect(s.locator("#result-sync")).to_contain_text("반에 도착했어요")
        expect(tr.locator(".status-cell")).to_have_text("목표 달성")
        expect(tr.locator("#stu-rows")).to_contain_text("2분 12초")
        assert sum(x[1] == "automatic" for x in calls) == 1, calls
        s.evaluate("CLOUD.sync()")
        assert sum(x[1] == "automatic" for x in calls) == 1, calls
        print("PASS compat SDK 10.14.1 anonymous join, PIN, one activity and atomic reward queue")
        tr.locator("#open-board").click()
        expect(tr.locator("#board-foot")).to_contain_text("1명")
        same = load(b, context=tr.context)
        msg = check_student(same, code, "가상가", "2222", 1)
        assert "핀 번호가 틀렸" in msg, msg
        assert same.evaluate(
            "firebase.auth().currentUser.isAnonymous===false && firebase.app('typing-student').auth().currentUser.isAnonymous"
        )
        same.locator("#cloud-nick").fill("가상나")
        same.locator("#cloud-ok").click()
        expect(same.locator("#cloud-msg")).to_contain_text("등록")
        same.locator("#cloud-no").fill("2")
        same.locator("#cloud-ok").click()
        expect(same.locator("#cloud-modal")).to_be_hidden()
        assert not tr.locator("#staff-private").count()
        same.evaluate("APP.startPractice('short',3)")
        clock_for_typing(same)
        type_lines(same, seconds=22)
        expect(tr.locator("#board-foot")).to_contain_text("2명")
        assert "가상" not in tr.locator("body").inner_text()
        print(
            "PASS separate teacher/student identities, duplicate numbers, a second student and board updates"
        )
        tr.locator("#board-cover").click()
        tr.locator("#board-return").click()
        tr.locator("[data-tab=game]").click()
        tr.locator("#game-on").uncheck()
        tr.locator("#btn-save-game").click()
        expect(tr.locator("#game-now")).to_contain_text("닫힘")
        s.locator("[data-page=games]").click()
        expect(s.locator("#game-blocked")).to_contain_text("선생님이 게임을 닫아")
        tr.locator("[data-tab=students]").click()
        tr.locator(".row-name").first.click()
        tr.locator("#td-pin").click()
        expect(tr.locator("#toast")).to_contain_text("핀을 초기화")
        s.locator("[data-page=home]").click()
        s.evaluate("APP.startPractice('word',2)")
        type_lines(s, seconds=16)
        expect(s.locator("#result-notice")).to_contain_text("핀 번호로 다시 연결")
        s.locator("#result-notice [data-do=rejoin]").click()
        s.locator("#cloud-pin").fill("4444")
        s.locator("#cloud-ok").click()
        expect(s.locator("#cloud-modal")).to_be_hidden()
        s.wait_for_function('CLOUD.state().sync==="saved"')
        expect(tr.locator(".row-name").first).to_contain_text("가상가")
        tr.locator(".row-name").last.click()
        tr.locator("#td-remove").click()
        expect(tr.locator("#stu-rows tr")).to_have_count(1)
        print(
            "PASS class closure, teacher reset, ownership loss, student reconnection and removal on emulator"
        )
        assert not errors, errors
        # Mimic the anonymous default app made by the previous version, then a
        # teacher login in another tab. Reconnecting must preserve the teacher account.
        old = load(b)
        uid = old.evaluate(
            "async()=>{await CLOUD.db(); return (await firebase.auth().signInAnonymously()).user.uid}"
        )
        old.reload()
        assert not check_student(old, code, "가상다", "3333", 3)
        assert old.evaluate("firebase.auth().currentUser.uid") == uid
        assert old.evaluate("firebase.apps.length") == 1
        email = "x" + uuid4().hex + "@example.test"
        old.evaluate(
            "async email=>{await firebase.auth().createUserWithEmailAndPassword(email,'local-fixture');return true;}",
            email,
        )
        old.evaluate("CLOUD.openModal()")
        old.locator("#cloud-pin").fill("3333")
        old.locator("#cloud-ok").click()
        expect(old.locator("#cloud-modal")).to_be_hidden()
        assert old.evaluate("firebase.auth().currentUser.email") == email
        assert old.evaluate("firebase.app('typing-student').auth().currentUser.isAnonymous")
        old.reload()
        old.wait_for_function("CLOUD.state().config==='ready' && CLOUD.state().sync==='idle'")
        assert old.evaluate("firebase.auth().currentUser.email") == email
        assert not errors, errors
        print(
            "PASS existing anonymous UID and teacher change in the default app, reload with separate identities"
        )
        assert not blocked, blocked
    finally:
        print("blocked", set(blocked), "page errors", errors[:4], "mock requests", calls[:6])
        b.close()
