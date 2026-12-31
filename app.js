import { ALGORITHMS, LIMITS, findProblem, simulate } from "./engine.js";

const $ = (id) => document.getElementById(id);

const ABOUT = {
  fcfs: "Runs processes in the order they arrive and never stops one halfway. Simple and fair in order, but a single long job makes everyone behind it wait.",
  sjf: "When the CPU is free, takes the shortest job that is waiting. Lowers the average wait, but a real system can only guess how long a job will be.",
  srtf: "Like SJF, but a new job with less left to run takes over at once. No other algorithm gives a lower average wait. Long jobs can be pushed back again and again.",
  hrrn: "Takes the job with the highest (time waited + burst) ÷ burst. Short jobs go early, and a long job climbs the longer it waits, so nobody waits forever.",
  prio: "When the CPU is free, takes the waiting job with the best priority. A job that has started is left to finish.",
  priop: "A better priority takes over at once. Urgent work starts quickly, but a job with a poor priority can wait for as long as better ones keep coming.",
  rr: "Each job runs for one time slice, then goes to the back of the queue. Everyone gets a quick first turn. A very short slice spends its time on switching.",
  mlfq: "New jobs start in the top queue. A job that uses its whole slice drops one queue, where slices are twice as long. The last queue runs without a slice. Short jobs finish early, with no guess about their length.",
};

/** [arrival, burst, priority] for each process. */
const PRESETS = {
  "Mixed jobs": { rows: [[0, 3, 2], [2, 6, 3], [4, 4, 1], [6, 5, 4], [8, 2, 2]] },
  "One long job first": { rows: [[0, 24, 3], [1, 3, 2], [2, 3, 1]], algorithm: "fcfs" },
  "Low priority starves": { rows: [[0, 2, 1], [0, 5, 9], [2, 4, 2], [5, 4, 2], [9, 4, 1], [13, 4, 2]], algorithm: "priop" },
  "Gaps with no work": { rows: [[2, 3, 1], [4, 2, 2], [11, 4, 1], [12, 1, 3]], algorithm: "sjf" },
  "Slicing is expensive": { rows: [[0, 7, 1], [0, 6, 1], [0, 8, 1]], algorithm: "rr", quantum: 1, switchCost: 1 },
};

const state = { rows: [], algorithm: "srtf", quantum: 2, switchCost: 0, time: 0 };
let run = null;
let timer = 0;

/* ---------- link: #srtf.2.0.0-3-2.2-6-3 ---------- */

const toHash = () => [state.algorithm, state.quantum, state.switchCost, ...state.rows.map((row) => row.join("-"))].join(".");

function fromHash(hash) {
  const [algorithm, quantum, switchCost, ...rows] = hash.replace(/^#/, "").split(".");
  if (!ALGORITHMS[algorithm] || !rows.length) return false;
  const next = { algorithm, quantum: Number(quantum), switchCost: Number(switchCost), rows: rows.map((row) => row.split("-").map(Number)) };
  if (next.rows.some((row) => row.length !== 3) || findProblem(named(next.rows), next)) return false;
  Object.assign(state, next);
  return true;
}

const named = (rows) => rows.map(([arrival, burst, priority], i) => ({ name: `P${i + 1}`, arrival, burst, priority }));

/* ---------- input ---------- */

function drawRows() {
  const cell = (i, field, label, min, max) =>
    `<td class="${field === 2 ? "for-priority" : ""}"><input type="number" inputmode="numeric" min="${min}" max="${max}"
      data-row="${i}" data-field="${field}" aria-label="${label} of P${i + 1}" value="${state.rows[i][field] ?? ""}"></td>`;
  $("rows").innerHTML = state.rows
    .map((_, i) => `<tr><td>P${i + 1}</td>${cell(i, 0, "Arrival", 0, LIMITS.arrival)}${cell(i, 1, "Burst", 1, LIMITS.burst)}${cell(i, 2, "Priority", 0, LIMITS.priority)}
      <td><button type="button" class="remove" data-remove="${i}" aria-label="Remove P${i + 1}" ${state.rows.length === 1 ? "disabled" : ""}>×</button></td></tr>`)
    .join("");
  $("add").disabled = state.rows.length >= LIMITS.processes;
}

function readNumber(input) {
  const value = input.value.trim() === "" ? NaN : Number(input.value);
  const ok = Number.isInteger(value) && value >= Number(input.min) && value <= Number(input.max);
  input.setAttribute("aria-invalid", String(!ok));
  return value;
}

/** Runs the simulation again. `keepTime` holds the playhead where it is. */
function update({ keepTime = false } = {}) {
  stop();
  const processes = named(state.rows);
  const problem = findProblem(processes, state);
  $("problem").textContent = problem ?? "";
  const uses = ALGORITHMS[state.algorithm].uses;
  document.body.toggleAttribute("data-hide-priority", !uses.includes("priority"));
  document.body.toggleAttribute("data-hide-quantum", !uses.includes("quantum"));
  if (problem) return;

  run = simulate(processes, state);
  state.time = keepTime ? Math.min(state.time, run.summary.length) : run.summary.length;
  history.replaceState(null, "", `#${toHash()}`);
  drawAlgorithms();
  drawChart();
  drawResults();
  drawComparison(processes);
  drawMoment();
}

/* ---------- output ---------- */

function drawAlgorithms() {
  $("algorithms").innerHTML = Object.entries(ALGORITHMS)
    .map(([id, { name, short }]) => `<button type="button" role="radio" data-algorithm="${id}" title="${name}"
      aria-checked="${id === state.algorithm}" tabindex="${id === state.algorithm ? 0 : -1}">${short}</button>`)
    .join("");
  $("run-title").textContent = ALGORITHMS[state.algorithm].name;
  $("about").textContent = ABOUT[state.algorithm];
}

function drawChart() {
  const { slices, results, summary } = run;
  const at = (from, to) => `--from:${from};--to:${to}`;
  $("lanes").style.setProperty("--length", summary.length);
  $("lanes").innerHTML = results
    .map((p) => {
      const blocks = slices.filter((s) => s.name === p.name);
      const bars = blocks
        .map((s) => `<div class="bar ${s.kind === "switch" ? "switch" : ""}" style="${at(s.start, s.end)}">${s.kind === "run" && (s.end - s.start) / summary.length > 0.035 ? s.end - s.start : ""}</div>`)
        .join("");
      const waits = [];
      let free = p.arrival;
      for (const s of blocks) {
        if (s.start > free) waits.push(`<div class="wait" style="${at(free, s.start)}"></div>`);
        free = s.end;
      }
      return `<div class="lane"><b>${p.name}</b>${waits.join("")}${bars}</div>`;
    })
    .join("");

  $("lanes").setAttribute("role", "img");
  $("lanes").setAttribute("aria-label", slices.map((s) => `${s.start} to ${s.end}: ${s.kind === "run" ? s.name : s.kind === "idle" ? "idle" : `switching to ${s.name}`}`).join(", "));
  document.querySelector(".k-switch-item").hidden = state.switchCost === 0;
  drawAxis();
  $("time").max = summary.length;
}

function drawAxis() {
  const { length } = run.summary;
  const width = $("axis").clientWidth || 600;
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((n) => (width / length) * n >= 26) ?? 500;
  let labels = "";
  for (let t = 0; t <= length; t += step) labels += `<span style="left:${(t / length) * 100}%">${t}</span>`;
  $("axis").innerHTML = labels;
  // Grid lines get wider steps too, once single units would blur together.
  const gridStep = width / length >= 7 ? 1 : step;
  $("lanes").style.setProperty("--unit", `${(gridStep / length) * 100}%`);
}

const chip = (name, on) => `<span class="chip ${on ? "on" : ""}">${name}</span>`;

function drawMoment() {
  const { ticks, decisions, results, summary } = run;
  const t = state.time;
  $("time").value = t;
  $("clock").textContent = `t = ${t} / ${summary.length}`;
  const lanes = $("lanes").firstElementChild;
  $("future").style.left = `${lanes.offsetLeft + (t / summary.length) * lanes.clientWidth - 1}px`;
  $("play").textContent = timer ? "Pause" : t >= summary.length ? "Replay" : "Play";

  if (t >= summary.length) {
    $("now").textContent = "Finished";
    $("queue").textContent = "Empty";
    const slowest = results.reduce((a, b) => (b.waiting > a.waiting ? b : a));
    $("why").textContent =
      `All done at t = ${summary.length}. The average wait is ${format(summary.waiting)}. ` +
      (slowest.waiting ? `${slowest.name} waited longest, ${slowest.waiting} in all. ` : "Nobody had to wait. ") +
      `The CPU did useful work ${Math.round(summary.utilisation * 100)}% of the time.`;
    return;
  }
  const tick = ticks[t];
  $("now").innerHTML = tick.kind === "run" ? `${chip(tick.name, true)} ${tick.left} left to run` : tick.kind === "switch" ? `Switching to ${tick.name}` : "Idle";
  $("queue").innerHTML = tick.queue.length ? tick.queue.map((name) => chip(name)).join("") : "Empty";
  const latest = decisions.findLast((d) => d.time <= t);
  $("why").textContent = tick.kind === "idle" ? "Nothing has arrived that still needs to run." : latest.time === t ? latest.why : `Still running the choice made at t = ${latest.time}: ${latest.why}`;
}

const format = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

function drawResults() {
  const { results, summary } = run;
  const columns = [["arrival", "Arrives"], ["burst", "Burst"], ["completion", "Finishes"], ["turnaround", "Turnaround"], ["waiting", "Waiting"], ["response", "Response"]];
  const help = { turnaround: "finish − arrival", waiting: "turnaround − burst", response: "first run − arrival" };
  $("results").innerHTML =
    `<thead><tr><th scope="col">Process</th>${columns.map(([id, label]) => `<th scope="col" title="${help[id] ?? ""}">${label}</th>`).join("")}</tr></thead>` +
    `<tbody>${results.map((p) => `<tr><th scope="row">${p.name}</th>${columns.map(([id]) => `<td>${p[id]}</td>`).join("")}</tr>`).join("")}</tbody>` +
    `<tfoot><tr><th scope="row">Average</th><td></td><td></td><td></td>${["turnaround", "waiting", "response"].map((id) => `<td>${summary[id].toFixed(2)}</td>`).join("")}</tr></tfoot>`;
}

function drawComparison(processes) {
  const all = Object.keys(ALGORITHMS).map((id) => ({ id, ...simulate(processes, { ...state, algorithm: id }).summary }));
  const lowest = (field) => Math.min(...all.map((row) => row[field]));
  const top = Math.max(...all.map((row) => row.waiting), 0.001);
  const same = (a, b) => Math.abs(a - b) < 1e-9;
  const value = (row, field) => `<span class="${same(row[field], lowest(field)) ? "lowest" : ""}">${row[field].toFixed(2)}</span>`;
  $("compare").innerHTML =
    `<thead><tr><th scope="col">Algorithm</th><th scope="col">Waiting</th><th scope="col">Turnaround</th><th scope="col">Response</th><th scope="col">Switches</th><th scope="col">CPU used</th></tr></thead><tbody>` +
    all
      .map((row) => `<tr data-algorithm="${row.id}" class="${row.id === state.algorithm ? "current" : ""}">
        <th scope="row"><button type="button" data-algorithm="${row.id}">${ALGORITHMS[row.id].name}</button></th>
        <td><div class="meter"><i style="width:${(row.waiting / top) * 8}rem"></i>${value(row, "waiting")}</div></td>
        <td>${value(row, "turnaround")}</td><td>${value(row, "response")}</td><td>${row.switches}</td><td>${Math.round(row.utilisation * 100)}%</td></tr>`)
      .join("") +
    "</tbody>";
}

/* ---------- playing ---------- */

function stop() {
  clearInterval(timer);
  timer = 0;
}

function moveTo(time) {
  state.time = Math.max(0, Math.min(run.summary.length, time));
  if (state.time === run.summary.length) stop();
  drawMoment();
}

function play() {
  if (timer) stop();
  else {
    if (state.time >= run.summary.length) state.time = 0;
    // Long runs go faster, so that no run takes more than about 25 seconds.
    timer = setInterval(() => moveTo(state.time + 1), Math.min(700, 25000 / run.summary.length));
  }
  drawMoment();
}

/* ---------- events ---------- */

function choose(algorithm) {
  state.algorithm = algorithm;
  update();
}

function usePreset(name) {
  const { rows, algorithm = state.algorithm, quantum = 2, switchCost = 0 } = PRESETS[name];
  Object.assign(state, { rows: rows.map((row) => [...row]), algorithm, quantum, switchCost });
  redrawAll();
}

function redrawAll() {
  $("quantum").value = state.quantum;
  $("switch-cost").value = state.switchCost;
  drawRows();
  update();
}

$("preset").innerHTML = `<option value="">Your own</option>${Object.keys(PRESETS).map((name) => `<option>${name}</option>`).join("")}`;
$("preset").addEventListener("change", (event) => event.target.value && usePreset(event.target.value));

$("rows").addEventListener("input", ({ target }) => {
  state.rows[target.dataset.row][target.dataset.field] = readNumber(target);
  $("preset").value = "";
  update();
});
$("rows").addEventListener("click", ({ target }) => {
  if (target.dataset.remove === undefined) return;
  state.rows.splice(Number(target.dataset.remove), 1);
  $("preset").value = "";
  drawRows();
  update();
  $("add").focus();
});
$("add").addEventListener("click", () => {
  const latest = Math.max(...state.rows.map((row) => row[0] || 0));
  state.rows.push([Math.min(latest + 1, LIMITS.arrival), 4, 1]);
  $("preset").value = "";
  drawRows();
  update();
  $("rows").lastElementChild.querySelector("input").focus();
});
$("random").addEventListener("click", () => {
  const pick = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  state.rows = Array.from({ length: pick(4, 6) }, (_, i) => [i === 0 ? 0 : pick(0, 10), pick(1, 9), pick(1, 5)]);
  $("preset").value = "";
  drawRows();
  update();
});
for (const [id, field] of [["quantum", "quantum"], ["switch-cost", "switchCost"]]) {
  $(id).addEventListener("input", ({ target }) => {
    state[field] = readNumber(target);
    update();
  });
}

$("algorithms").addEventListener("click", ({ target }) => target.dataset.algorithm && choose(target.dataset.algorithm));
$("algorithms").addEventListener("keydown", (event) => {
  const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!move) return;
  event.preventDefault();
  const ids = Object.keys(ALGORITHMS);
  choose(ids[(ids.indexOf(state.algorithm) + move + ids.length) % ids.length]);
  $("algorithms").querySelector("[aria-checked=true]").focus();
});
$("compare").addEventListener("click", ({ target }) => {
  const row = target.closest("[data-algorithm]");
  if (!row) return;
  choose(row.dataset.algorithm);
  document.querySelector(".run").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});

$("play").addEventListener("click", play);
$("back").addEventListener("click", () => { stop(); moveTo(state.time - 1); });
$("forward").addEventListener("click", () => { stop(); moveTo(state.time + 1); });
$("time").addEventListener("input", ({ target }) => { stop(); moveTo(Number(target.value)); });

const timeUnder = (event) => {
  const box = $("lanes").firstElementChild.getBoundingClientRect();
  return Math.max(0, Math.min(run.summary.length, ((event.clientX - box.left) / box.width) * run.summary.length));
};
$("chart").addEventListener("pointerdown", (event) => { stop(); moveTo(Math.round(timeUnder(event))); });
$("chart").addEventListener("pointermove", (event) => {
  if (event.buttons === 1) moveTo(Math.round(timeUnder(event)));
  const t = timeUnder(event);
  const slice = run.slices.find((s) => t >= s.start && t < s.end);
  $("tip").hidden = !slice;
  if (!slice) return;
  $("tip").textContent = `${slice.kind === "run" ? slice.name : slice.kind === "idle" ? "Idle" : `Switch to ${slice.name}`}, ${slice.start} to ${slice.end}`;
  const box = $("chart").getBoundingClientRect();
  const half = $("tip").offsetWidth / 2 + 4;
  $("tip").style.left = `${Math.max(half, Math.min(box.width - half, event.clientX - box.left))}px`;
});
$("chart").addEventListener("pointerleave", () => ($("tip").hidden = true));

$("share").addEventListener("click", async () => {
  const label = $("share").textContent;
  try {
    await navigator.clipboard.writeText(location.href);
    $("share").textContent = "Link copied";
  } catch {
    $("share").textContent = "Copy it from the address bar";
  }
  setTimeout(() => ($("share").textContent = label), 2000);
});

const showTheme = () => ($("theme").textContent = document.documentElement.dataset.theme === "dark" ? "Light" : "Dark");
$("theme").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch { /* private window: the choice lasts until the page closes */ }
  showTheme();
});

addEventListener("resize", () => { if (run) { drawAxis(); drawMoment(); } });
addEventListener("hashchange", () => { if (fromHash(location.hash)) redrawAll(); });

showTheme();
if (fromHash(location.hash)) redrawAll();
else {
  $("preset").value = "Mixed jobs";
  usePreset("Mixed jobs");
}
document.fonts?.ready.then(() => run && drawMoment());
