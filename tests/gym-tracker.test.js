// Runs the script of the gym tracker with a minimal fake DOM. No dependencies.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "../apps/gym-tracker/index.html"), "utf8");
const source = html.match(/<script>([\s\S]*)<\/script>/)[1];
const KEY = "gym-tracker:state-v2";

function fakeElement() {
  const classes = new Set();
  return {
    style: {}, dataset: {}, value: "", textContent: "", innerHTML: "", children: [],
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c))
    },
    setAttribute() {}, addEventListener() {}, click() {},
    appendChild(el) { this.children.push(el); },
    querySelector: () => fakeElement(),
    querySelectorAll: () => [fakeElement(), fakeElement()]
  };
}

// now = local time. Wednesday 2026-12-16 is "2026-W51__2".
function start({ store = {}, now = "2026-12-16T18:00:00" } = {}) {
  const clock = { now: new Date(now).getTime() };
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [clock.now])); }
    static now() { return clock.now; }
  }
  const els = {};
  const byId = id => (els[id] ??= fakeElement());
  byId("viewEdit").classList.add("hidden");
  const events = {};
  const alerts = [];
  const context = vm.createContext({
    structuredClone, Intl, Date: FakeDate, navigator: {}, window: { addEventListener() {} },
    console: { warn() {} },
    setInterval: () => 1, clearInterval() {},
    alert: m => alerts.push(m), confirm: () => true,
    localStorage: {
      getItem: k => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    document: {
      visibilityState: "visible", getElementById: byId, querySelector: byId,
      createElement: fakeElement, addEventListener: (name, fn) => { events[name] = fn; }
    }
  });
  vm.runInContext(source, context);
  return {
    store, els, alerts, clock,
    run: code => vm.runInContext(code, context),
    resume: () => events.visibilitychange(),
    importText: text => els.fileInput.onchange({ target: { files: [{ text: async () => text }] } })
  };
}
const names = app => app.run("planFor().exercises.map(e => e.name).join('|')");

test("a bad backup is refused and does not change the data", async () => {
  for (const bad of [
    "{}", "[]",
    '{"templates":{},"logs":{}}', // old version
    '{"version":2,"templates":{"D1":{}},"logs":{}}',
    '{"version":2,"templates":{},"logs":{"x":{}}}',
    '{"version":2,"templates":{},"logs":{"2026-W50__0":{"exercises":{"x":{"load":"80"}}}}}'
  ]) {
    const app = start();
    app.run("saveState()");
    const before = app.store[KEY];
    await app.importText(bad);
    assert.match(app.alerts[0], /Errore/);
    assert.equal(app.store[KEY], before);
  }
});

test("a backup without weekSchedule is repaired, and the app starts again", async () => {
  const app = start();
  await app.importText('{"version":2,"templates":{},"logs":{}}');
  assert.match(app.alerts[0], /correttamente/);
  assert.equal(start({ store: app.store }).run("planFor().tplId"), "REST");
});

test("the edit tab shows the imported data", async () => {
  const app = start();
  const backup = JSON.parse(app.run("JSON.stringify(state)"));
  backup.templates.D3.name = "Importato";
  await app.importText(JSON.stringify(backup));
  assert.match(app.els.editTemplateLabel.textContent, /Importato/);
});

test("unreadable data does not stop the app and is kept", () => {
  const app = start({ store: { [KEY]: "{broken" } });
  assert.equal(app.store[`${KEY}-corrupt`], "{broken");
  assert.equal(app.run("planFor().tplId"), "D3");
});

test("looking at a day does not store a log", () => {
  assert.equal(start().run("renderAll(); Object.keys(state.logs).length"), 0);
});

test("changes to the plan do not change past sessions", () => {
  const app = start();
  app.els.sessionNotes.value = "ok";
  app.els.sessionNotes.oninput();
  const before = names(app);
  app.clock.now += 7 * 86400000;
  app.run('state.templates.D3.exercises.shift(); state.weekSchedule[2] = "D1"');
  assert.equal(names(app), before);
  app.run("currentWeek = getISOWeekValue()");
  assert.equal(app.run("planFor().tplId"), "D1");
});

test("today follows the template but keeps exercises with data", () => {
  const app = start();
  app.run('state.logs[logKey()] = { exercises: { d3_1: { sets: [{ min: 10, done: true }] } }, plan: structuredClone(planFor()) }');
  app.run('state.templates.D3.exercises = [{ id: "new", name: "Nuovo", target: "" }]');
  assert.equal(names(app), "Nuovo|Pratica verticale (mini-blocchi)");
});

test("last time is the most recent day before the selected one, confirmed sets only", () => {
  const app = start();
  app.run(`for (const [k, kg] of [["2026-W50__0", 80], ["2026-W50__3", 90], ["2026-W51__0", 100], ["2026-W51__4", 110]])
    state.logs[k] = { exercises: { x: { sets: [{ kg, done: true }, { kg: 999, done: false }] } } };`);
  assert.equal(app.run('lastSetsOf("x").map(s => s.kg).join()'), "100");
  assert.equal(app.run('selectedDay = 0; lastSetsOf("x")[0].kg'), 90);
});

test("the target gives the number of sets", () => {
  const app = start();
  for (const [target, n] of [["4x5-6 (60-70%)", 4], ["3-4x6-10", 3], ["2-3 serie controllate", 2], ["libero", 3]]) {
    assert.equal(app.run(`targetSets(${JSON.stringify(target)})`), n);
  }
});

test("rising sets come back as suggestions and a tap confirms them", () => {
  const app = start();
  app.run(`const last = [[50, 6, 4], [70, 6, 3], [80, 5, 2]].map(([kg, reps, rir]) => cleanSet({ kg, reps, rir, done: true }));
    const sets = newEntry({ target: "4x5" }, last).sets;`);
  assert.equal(app.run('sets.map((_, i) => suggestion(sets, i, "kg", last)).join()'), "50,70,80,80");
  assert.equal(app.run("hasData({ sets })"), false);
  app.run("sets[2].kg = 82.5; confirmSet(sets, 2, FIELDS.sets, last)");
  assert.equal(app.run("JSON.stringify([sets[2].kg, sets[2].reps, sets[2].rir, sets[2].done])"), "[82.5,5,2,true]");
  assert.equal(app.run('suggestion(sets, 3, "kg", last)'), 82.5);
  // Without the first set, the others keep their own suggestion.
  app.run("sets.shift()");
  assert.equal(app.run('suggestion(sets, 0, "kg", last)'), 70);
});

test("without history, a row suggests the row above but not its RIR", () => {
  const app = start();
  app.run('const sets = newEntry({ target: "3x5" }, []).sets; Object.assign(sets[0], { kg: 50, reps: 5, rir: 4 })');
  assert.equal(app.run('["kg", "reps", "rir"].map(f => String(suggestion(sets, 2, f, []))).join()'), "50,5,null");
});

test("a new day moves the selection only when today was selected", () => {
  const app = start({ now: "2026-12-20T22:00:00" });
  app.clock.now += 86400000;
  app.resume();
  assert.equal(app.run("logKey()"), "2026-W52__0");
  app.run("selectedDay = 3");
  app.clock.now += 86400000;
  app.resume();
  assert.equal(app.run("logKey()"), "2026-W52__3");
});

test("+ after the end of the timer gives the full rest time", () => {
  const app = start();
  app.run("startTimer(); finishTimer(); adjustTimer(30)");
  assert.equal(app.els.timerDisplay.textContent, "02:30");
});

test("weeks go over the end of the year", () => {
  const app = start();
  assert.equal(app.run('shiftWeek("2026-W53", 1)'), "2027-W01");
  assert.equal(app.run('shiftWeek("2027-W01", -1)'), "2026-W53");
});

test("metrics of a session", () => {
  const app = start();
  app.run(`const S = (...rows) => rows.map(([kg, reps, rir]) => cleanSet({ kg, reps, rir, done: true }));
    const val = (m, sets) => { const v = METRICS[m].value(sets); return v == null ? "none" : roundTo(v, 1); };`);
  const sets = "S([50, 6, 4], [70, 6, 3], [80, 5, 2])";
  assert.equal(app.run(`val("strength", ${sets})`), 98.7);
  assert.equal(app.run(`val("max", ${sets})`), 80);
  assert.equal(app.run(`val("volume", ${sets})`), 1120);
  assert.equal(app.run(`val("reps", ${sets})`), "none");
  assert.equal(app.run('val("reps", S([null, 8, 2], [null, 6, 1]))'), 8);
  assert.equal(app.run('val("strength", S([null, 8, 2]))'), "none");
  assert.equal(app.run('val("time", [cleanSet({ min: 12.5, done: true })])'), 12.5);
});

test("the metrics depend on the data of the exercise", () => {
  const app = start();
  app.run(`const item = (type, set) => ({ type, sessions: [{ sets: [cleanSet({ ...set, done: true })] }] });`);
  assert.equal(app.run('defaultMetric(item("sets", { kg: 80, reps: 5 }))'), "strength");
  assert.equal(app.run('defaultMetric(item("sets", { kg: 8, reps: 15 }))'), "max");
  assert.equal(app.run('metricsFor(item("sets", { reps: 8 })).join()'), "reps");
  assert.equal(app.run('metricsFor(item("time", { min: 10 })).join()'), "time");
  assert.equal(app.run('metricsFor(item("sets", {})).length'), 0);
});

test("the history of an exercise is in date order and has confirmed sets only", () => {
  const app = start();
  app.run(`for (const [k, kg] of [["2026-W51__0", 90], ["2026-W49__0", 70], ["2026-W50__0", 80]])
    state.logs[k] = { exercises: { gone: { sets: [{ kg, done: true }, { kg: 999, done: false }] } },
      plan: { name: "x", exercises: [{ id: "gone", name: "Rimosso" }] } };`);
  assert.equal(app.run('trackedExercises().map(i => i.name + ":" + i.sessions.map(s => s.sets.map(x => x.kg).join()).join("-")).join()'), "Rimosso:70-80-90");
});

test("axis values are round and contain the data", () => {
  const app = start();
  for (const [min, max] of [[94, 101], [80, 80], [0.5, 0.5], [1, 3], [1120, 4800], [98.7, 98.9]]) {
    const t = JSON.parse(app.run(`JSON.stringify(axisTicks(${min}, ${max}))`));
    assert.ok(t[0] <= min && t.at(-1) >= max && t.length >= 2 && t.length <= 6, `${min}-${max}: ${t}`);
  }
});
