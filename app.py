from flask import Flask, jsonify, render_template, request

app = Flask(__name__)


def schedule_processes(processes, algorithm):
    """Run every process to the end, one after another, and return them in that order."""
    waiting = sorted(processes, key=lambda p: p["arrival"])
    done = []
    time = 0
    while waiting:
        ready = [p for p in waiting if p["arrival"] <= time]
        if not ready:
            time = waiting[0]["arrival"]  # The CPU is idle until the next process arrives.
            continue
        # FCFS takes the first to arrive, SJF the shortest of those that have arrived.
        current = min(ready, key=lambda p: p["burst"]) if algorithm == "SJF" else ready[0]
        waiting.remove(current)
        start = time
        time += current["burst"]
        turnaround = time - current["arrival"]
        done.append(
            {**current, "start": start, "completion": time, "turnaround": turnaround, "waiting": turnaround - current["burst"]}
        )
    return done


def read_processes(data):
    processes = []
    for p in data.get("processes") or []:
        arrival, burst = p.get("arrival"), p.get("burst")
        if not isinstance(arrival, int) or not isinstance(burst, int) or arrival < 0 or burst < 1:
            raise ValueError("Arrival time must be 0 or more and burst time 1 or more, in whole numbers.")
        processes.append({"name": str(p.get("name", "")), "arrival": arrival, "burst": burst})
    if not processes:
        raise ValueError("Add at least one process.")
    return processes


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/schedule", methods=["POST"])
def schedule():
    data = request.get_json(silent=True) or {}
    if data.get("type") not in ("FCFS", "SJF"):
        return jsonify({"error": "Choose FCFS or SJF."}), 400
    try:
        processes = read_processes(data)
    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    result = schedule_processes(processes, data["type"])
    return jsonify(
        {
            "result": result,
            "avg_tat": round(sum(p["turnaround"] for p in result) / len(result), 2),
            "avg_wt": round(sum(p["waiting"] for p in result) / len(result), 2),
        }
    )


if __name__ == "__main__":
    app.run()
