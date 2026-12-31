# CPU Scheduling Simulator

See how an operating system decides which process runs next. Enter your processes, pick an algorithm, and play the run
one time unit at a time. For every choice the page says why that process was picked.

**Live:** https://harsh1prajapati.github.io/cpu-scheduling-simulator/

![Round robin with a switch cost, stopped halfway through the run](screenshot.png)

## What it does

- Eight algorithms: FCFS, SJF, SRTF, HRRN, priority (with and without preemption), round robin and a three-level
  feedback queue
- A timeline with one lane per process, showing when it ran and when it waited
- Play, pause, step or drag through time, with the CPU, the ready queue and the reason for the last choice
- Finish, turnaround, waiting and response time for each process
- All eight algorithms side by side on the same processes
- An optional cost for every context switch, so you can see why a very short time slice is a bad idea
- A link that opens the same run for someone else

## Run it

There is nothing to install or build. The page uses JavaScript modules, so it needs a web server:

```bash
git clone https://github.com/Harsh1Prajapati/cpu-scheduling-simulator.git
cd cpu-scheduling-simulator
npm start
```

## How it is built

| File | What it is for |
|---|---|
| `engine.js` | The scheduler. Plain functions with no link to the page. |
| `app.js` | The page: input, timeline, player and tables. |
| `tests/engine.test.js` | Tests, run with `npm test` (Node.js 20 or newer). |

The tests compare the results with worked examples from two operating system textbooks (Silberschatz and Stallings).
They also run 400 random workloads through every algorithm and check rules that must always hold: each process gets
exactly its burst, the CPU is never idle while work is waiting, and nothing beats SRTF on average waiting time.

### Choices where textbooks differ

- A tie goes to the process that arrived first, then to the one listed first.
- When a time slice ends at the moment a new process arrives, the new one joins the queue first.
- An interrupted process goes to the back of its queue.
- In the feedback queue the first two levels use one and two time slices, and the last one runs to the end.

Fonts: Archivo and JetBrains Mono, both under the SIL Open Font License.
