/**
 * The scheduler itself. No page, no clock: give it processes and an
 * algorithm, get back everything that happened, one time unit at a time.
 */

/** Short facts about each algorithm. `uses` names the inputs that matter to it. */
export const ALGORITHMS = {
  fcfs: { name: "First come, first served", short: "FCFS", preemptive: false, uses: [] },
  sjf: { name: "Shortest job first", short: "SJF", preemptive: false, uses: [] },
  srtf: { name: "Shortest remaining time first", short: "SRTF", preemptive: true, uses: [] },
  hrrn: { name: "Highest response ratio next", short: "HRRN", preemptive: false, uses: [] },
  prio: { name: "Priority", short: "Priority", preemptive: false, uses: ["priority"] },
  priop: { name: "Priority, preemptive", short: "Priority-P", preemptive: true, uses: ["priority"] },
  rr: { name: "Round robin", short: "RR", preemptive: true, uses: ["quantum"] },
  mlfq: { name: "Multilevel feedback queue", short: "MLFQ", preemptive: true, uses: ["quantum"] },
};

export const LIMITS = { processes: 12, arrival: 200, burst: 60, priority: 99, quantum: 20, switchCost: 5 };

const responseRatio = (p, t) => (t - p.arrival + p.burst) / p.burst;

/**
 * How each algorithm chooses. The lowest `key` runs next. Without a key the
 * queue order decides. `quantum` is how long a process may run in one go.
 */
function policyFor(algorithm, quantum) {
  const others = (chosen, ready, show) => {
    const rest = ready.filter((p) => p !== chosen).map((p) => `${p.name} ${show(p)}`);
    return rest.length ? ` (${rest.join(", ")})` : "";
  };
  switch (algorithm) {
    case "fcfs":
      return { why: (p) => `${p.name} arrived first, at ${p.arrival}.` };
    case "sjf":
      return {
        key: (p) => p.burst,
        why: (p, ready) => `${p.name} has the shortest burst: ${p.burst}${others(p, ready, (o) => o.burst)}.`,
      };
    case "srtf":
      return {
        key: (p) => p.remaining,
        preempts: true,
        why: (p, ready) => `${p.name} has the least left to run: ${p.remaining}${others(p, ready, (o) => o.remaining)}.`,
      };
    case "hrrn":
      return {
        key: (p, t) => -responseRatio(p, t),
        why: (p, ready, t) =>
          `${p.name} has the highest response ratio: ${responseRatio(p, t).toFixed(2)}` +
          `${others(p, ready, (o) => responseRatio(o, t).toFixed(2))}.`,
      };
    case "prio":
    case "priop":
      return {
        key: (p) => p.priority,
        preempts: algorithm === "priop",
        why: (p, ready) => `${p.name} has the best priority: ${p.priority}${others(p, ready, (o) => o.priority)}.`,
      };
    case "rr":
      return { quantum: () => quantum, why: (p) => `${p.name} is at the front of the queue.` };
    case "mlfq":
      return {
        key: (p) => p.level,
        byQueue: true,
        preempts: true,
        quantum: (p) => [quantum, quantum * 2, Infinity][p.level],
        demote: (p) => (p.level = Math.min(p.level + 1, 2)),
        why: (p) => `${p.name} is first in queue ${p.level + 1}, the highest queue with work.`,
      };
    default:
      throw new Error(`Unknown algorithm: ${algorithm}`);
  }
}

/** Says what is wrong with the input, or returns null. */
export function findProblem(processes, { quantum = 2, switchCost = 0 } = {}) {
  const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  if (!processes.length) return "Add at least one process.";
  if (processes.length > LIMITS.processes) return `Use at most ${LIMITS.processes} processes.`;
  for (const p of processes) {
    if (!whole(p.arrival, 0, LIMITS.arrival)) return `${p.name}: arrival must be a whole number from 0 to ${LIMITS.arrival}.`;
    if (!whole(p.burst, 1, LIMITS.burst)) return `${p.name}: burst must be a whole number from 1 to ${LIMITS.burst}.`;
    if (!whole(p.priority, 0, LIMITS.priority)) return `${p.name}: priority must be a whole number from 0 to ${LIMITS.priority}.`;
  }
  if (!whole(quantum, 1, LIMITS.quantum)) return `The time slice must be a whole number from 1 to ${LIMITS.quantum}.`;
  if (!whole(switchCost, 0, LIMITS.switchCost)) return `The switch cost must be a whole number from 0 to ${LIMITS.switchCost}.`;
  return null;
}

/**
 * Runs every process to the end.
 *
 * Rules that textbooks leave open, and what is done here:
 *  - A tie goes to the process that arrived first, then to the one listed first.
 *  - When a process uses up its slice at the moment another arrives, the new
 *    one joins the queue first.
 *  - A process that is interrupted goes to the back of its queue.
 *  - A switch costs time only between two different processes, and the choice
 *    is not reconsidered while the switch is under way.
 */
export function simulate(input, { algorithm = "fcfs", quantum = 2, switchCost = 0 } = {}) {
  const problem = findProblem(input, { quantum, switchCost });
  if (problem) throw new RangeError(problem);

  const policy = policyFor(algorithm, quantum);
  const processes = input.map((p, index) => ({ ...p, index, remaining: p.burst, level: 0, firstRun: null, completion: null }));
  const ready = [];
  const ticks = [];
  const decisions = [];
  let time = 0;
  let finished = 0;
  let current = null;
  let used = 0;
  let switching = 0;
  let last = null;
  let switches = 0;

  const best = () => {
    if (!policy.key) return ready[0];
    return ready.reduce((a, b) => {
      const difference = policy.key(b, time) - policy.key(a, time);
      if (difference !== 0) return difference < 0 ? b : a;
      if (policy.byQueue) return a;
      return (b.arrival - a.arrival || b.index - a.index) < 0 ? b : a;
    });
  };

  while (finished < processes.length) {
    for (const p of processes) if (p.arrival === time) ready.push(p);

    let note = "";
    if (current && !switching) {
      if (policy.quantum && used >= policy.quantum(current)) {
        policy.demote?.(current);
        if (ready.length) note = `${current.name} used up its time slice. `;
        ready.push(current);
        current = null;
      } else if (policy.preempts && ready.length && policy.key(best(), time) < policy.key(current, time)) {
        note = `${current.name} is interrupted. `;
        ready.push(current);
        current = null;
      }
    }

    if (!current && ready.length) {
      const chosen = best();
      decisions.push({ time, name: chosen.name, why: note + policy.why(chosen, ready, time) });
      ready.splice(ready.indexOf(chosen), 1);
      current = chosen;
      used = 0;
      if (last && last !== chosen) {
        switches += 1;
        switching = switchCost;
      }
      last = chosen;
    }

    const queue = ready.map((p) => p.name);
    if (switching) {
      ticks.push({ kind: "switch", name: current.name, queue: [current.name, ...queue] });
      switching -= 1;
    } else if (current) {
      ticks.push({ kind: "run", name: current.name, queue, left: current.remaining });
      current.firstRun ??= time;
      current.remaining -= 1;
      used += 1;
      if (current.remaining === 0) {
        current.completion = time + 1;
        finished += 1;
        current = null;
      }
    } else {
      ticks.push({ kind: "idle", name: null, queue });
    }
    time += 1;
  }

  const results = processes.map(({ name, arrival, burst, priority, firstRun, completion }) => ({
    name,
    arrival,
    burst,
    priority,
    completion,
    turnaround: completion - arrival,
    waiting: completion - arrival - burst,
    response: firstRun - arrival,
  }));
  const average = (field) => results.reduce((total, p) => total + p[field], 0) / results.length;
  const busy = ticks.filter((tick) => tick.kind === "run").length;

  return {
    slices: toSlices(ticks),
    ticks,
    decisions,
    results,
    summary: {
      waiting: average("waiting"),
      turnaround: average("turnaround"),
      response: average("response"),
      utilisation: busy / time,
      length: time,
      switches,
    },
  };
}

/** Joins neighbouring time units that are the same into one block. */
function toSlices(ticks) {
  const slices = [];
  ticks.forEach(({ kind, name }, time) => {
    const previous = slices.at(-1);
    if (previous && previous.kind === kind && previous.name === name) previous.end = time + 1;
    else slices.push({ kind, name, start: time, end: time + 1 });
  });
  return slices;
}
