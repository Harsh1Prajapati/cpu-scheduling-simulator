import assert from "node:assert/strict";
import { test } from "node:test";
import { ALGORITHMS, findProblem, simulate } from "../engine.js";

const make = (...rows) => rows.map(([arrival, burst, priority = 0], i) => ({ name: `P${i + 1}`, arrival, burst, priority }));
const completions = (processes, options) => simulate(processes, options).results.map((p) => p.completion);
const waiting = (processes, options) => simulate(processes, options).summary.waiting;

// The worked example in Stallings, "Operating Systems", chapter on uniprocessor scheduling.
const stallings = make([0, 3], [2, 6], [4, 4], [6, 5], [8, 2]);
for (const [algorithm, quantum, expected] of [
  ["fcfs", 1, [3, 9, 13, 18, 20]],
  ["sjf", 1, [3, 9, 15, 20, 11]],
  ["srtf", 1, [3, 15, 8, 20, 10]],
  ["hrrn", 1, [3, 9, 13, 20, 15]],
  ["rr", 1, [4, 18, 17, 20, 15]],
  ["rr", 4, [3, 17, 11, 20, 19]],
]) {
  test(`${algorithm} (slice ${quantum}) gives the textbook finish times`, () => {
    assert.deepEqual(completions(stallings, { algorithm, quantum }), expected);
  });
}

// Worked examples in Silberschatz, "Operating System Concepts", chapter on CPU scheduling.
test("average waiting times match the textbook", () => {
  assert.equal(waiting(make([0, 24], [0, 3], [0, 3]), { algorithm: "fcfs" }), 17);
  assert.equal(waiting(make([0, 3], [0, 3], [0, 24]), { algorithm: "fcfs" }), 3);
  assert.equal(waiting(make([0, 6], [0, 8], [0, 7], [0, 3]), { algorithm: "sjf" }), 7);
  assert.equal(waiting(make([0, 8], [1, 4], [2, 9], [3, 5]), { algorithm: "srtf" }), 6.5);
  assert.equal(waiting(make([0, 24], [0, 3], [0, 3]), { algorithm: "rr", quantum: 4 }), 17 / 3);
  assert.equal(waiting(make([0, 10, 3], [0, 1, 1], [0, 2, 4], [0, 1, 5], [0, 5, 2]), { algorithm: "prio" }), 8.2);
});

test("a better priority interrupts only in the preemptive version", () => {
  const work = make([0, 5, 2], [1, 2, 1]);
  assert.deepEqual(completions(work, { algorithm: "prio" }), [5, 7]);
  assert.deepEqual(completions(work, { algorithm: "priop" }), [7, 3]);
});

test("feedback queues move long jobs down and let new ones in", () => {
  const { slices } = simulate(make([0, 8], [3, 1]), { algorithm: "mlfq", quantum: 2 });
  assert.deepEqual(slices.map((s) => [s.name, s.start, s.end]), [["P1", 0, 3], ["P2", 3, 4], ["P1", 4, 9]]);
});

test("idle time and switch cost are counted", () => {
  const { summary, slices } = simulate(make([2, 2], [3, 2]), { algorithm: "fcfs", switchCost: 1 });
  assert.deepEqual(slices.map((s) => s.kind), ["idle", "run", "switch", "run"]);
  assert.deepEqual([summary.length, summary.switches], [7, 1]);
  assert.equal(summary.utilisation, 4 / 7);
});

test("every decision is explained", () => {
  const { decisions } = simulate(make([0, 8], [1, 4]), { algorithm: "srtf" });
  assert.equal(decisions[1].why, "P1 is interrupted. P2 has the least left to run: 4 (P1 7).");
});

test("wrong input is refused with a reason", () => {
  assert.match(findProblem([]), /at least one/);
  assert.match(findProblem(make([0, 0])), /P1: burst/);
  assert.match(findProblem(make([0.5, 1])), /P1: arrival/);
  assert.match(findProblem(make([0, 1]), { quantum: 0 }), /time slice/);
  assert.throws(() => simulate(make([-1, 2])), RangeError);
  assert.throws(() => simulate(make([0, 2]), { algorithm: "none" }), /Unknown algorithm/);
});

test("the basics hold for 400 random workloads", () => {
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 400; round++) {
    const work = make(...Array.from({ length: 1 + random(7) }, () => [random(15), 1 + random(9), random(5)]));
    const quantum = 1 + random(4);
    const switchCost = random(3);
    const averages = {};
    for (const algorithm of Object.keys(ALGORITHMS)) {
      const { ticks, results, slices } = simulate(work, { algorithm, quantum, switchCost });
      for (const p of results) {
        const ran = ticks.flatMap((tick, t) => (tick.kind === "run" && tick.name === p.name ? [t] : []));
        assert.equal(ran.length, p.burst, "each process gets exactly its burst");
        assert.ok(ran[0] >= p.arrival, "nothing runs before it arrives");
        assert.equal(ran.at(-1) + 1, p.completion);
        assert.ok(p.waiting >= 0 && p.response <= p.waiting + p.burst);
        if (!ALGORITHMS[algorithm].preemptive) assert.equal(ran.at(-1) - ran[0] + 1, p.burst, "runs in one go");
      }
      assert.ok(ticks.every((tick) => tick.kind !== "idle" || tick.queue.length === 0), "never idle while work waits");
      assert.equal(slices.at(-1).end, ticks.length);
      averages[algorithm] = simulate(work, { algorithm, quantum }).summary.waiting;
    }
    // With no switch cost, no algorithm can beat SRTF on average waiting time.
    assert.ok(Object.values(averages).every((value) => value >= averages.srtf - 1e-9));
  }
});
