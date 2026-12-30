# CPU Scheduling Simulator

A Flask web app that shows how an operating system chooses which process to run next.
Enter the arrival and burst time of each process, choose an algorithm, and see the result.

## Features

- **First Come First Serve (FCFS):** runs processes in the order they arrive.
- **Shortest Job First (SJF, non-preemptive):** runs the shortest process that has arrived.
- Gantt chart with idle time
- Completion, turnaround and waiting time for each process, with averages

| Value | Formula |
|---|---|
| Turnaround time | Completion time − arrival time |
| Waiting time | Turnaround time − burst time |

## Run it

```bash
git clone https://github.com/Harsh1Prajapati/cpu-scheduling-simulator.git
cd cpu-scheduling-simulator
pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000.

To run the tests: `pip install pytest`, then `pytest`.

## Built with

Python, Flask, HTML, CSS and JavaScript.
