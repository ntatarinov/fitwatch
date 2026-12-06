// Похудение без потери мышц: средний вес по неделям, темп, дни силовых.
const test = require("node:test"), assert = require("node:assert/strict");
const W = require("../weightloss.js");

test("средний вес за 7 дней и изменение к прошлой неделе", () => {
  const items = [
    { day: "2026-11-24", value: 81.0 }, { day: "2026-11-26", value: 80.6 }, { day: "2026-11-29", value: 80.8 }, // прошлая неделя: 80,8
    { day: "2026-12-01", value: 80.4 }, { day: "2026-12-03", value: 80.0 }, { day: "2026-12-06", value: 79.9 }, // эта: 80,1
    { day: "2026-11-10", value: 90 }, // старше двух недель — не считается
  ];
  const w = W.weekly(items, "2026-12-06");
  assert.deepEqual(w, { avg: 80.1, n: 3, prev: 80.8, delta: -0.7, pct: -0.9 });
  assert.deepEqual(W.weekly([{ day: "2026-12-05", value: 70 }], "2026-12-06"), { avg: 70, n: 1, prev: null, delta: null, pct: null });
  assert.equal(W.weekly([{ day: "2026-11-01", value: 70 }], "2026-12-06"), null);
  assert.equal(W.weekly([], "2026-12-06"), null);
});

test("темп: больше 1 % в неделю — слишком быстро, 0,25–1 % — хорошо, около нуля — стоит, рост", () => {
  assert.equal(W.pace(-1.4).id, "fast");
  assert.equal(W.pace(-1).id, "good");
  assert.equal(W.pace(-0.5).id, "good");
  assert.equal(W.pace(-0.1).id, "flat");
  assert.equal(W.pace(0.2).id, "flat");
  assert.equal(W.pace(0.6).id, "up");
  assert.equal(W.pace(null), null);
});

test("силовые за 7 дней: записи и программы, без кардио и растяжки, один день — один раз", () => {
  const log = [{ date: "2026-12-06", p: "start" }, { date: "2026-12-05", p: "cardio" }, { date: "2026-12-04", p: "stretch" }, { date: "2026-12-03", p: "balance50" }, { date: "2026-11-20", p: "start" }];
  const sessions = [{ date: "2026-12-06" }, { date: "2026-12-02" }];
  assert.equal(W.strengthDays(log, sessions, "2026-12-06"), 3);
  assert.equal(W.strengthDays([], [], "2026-12-06"), 0);
});
