from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

# Function to calculate scheduling results
def calculate_scheduling(processes, scheduling_type, time_quantum=2):
    if not processes:
        return [], 0, 0

    # Ensure processes have the required keys
    for p in processes:
        p["completion"] = 0
        p["turnaround"] = 0
        p["waiting"] = 0

    # ✅ Fixed FCFS (First Come First Serve)
    if scheduling_type == "FCFS":
        processes.sort(key=lambda x: x["arrival"])
        time = 0
        for p in processes:
            if time < p["arrival"]:
                time = p["arrival"]
            time += p["burst"]
            p["completion"] = time
            p["turnaround"] = p["completion"] - p["arrival"]
            p["waiting"] = p["turnaround"] - p["burst"]

    # ✅ Fixed SJF (Shortest Job First - Non-preemptive)
    elif scheduling_type == "SJF":
        processes.sort(key=lambda x: (x["arrival"], x["burst"]))
        time = 0
        for p in processes:
            if time < p["arrival"]:
                time = p["arrival"]
            time += p["burst"]
            p["completion"] = time
            p["turnaround"] = p["completion"] - p["arrival"]
            p["waiting"] = p["turnaround"] - p["burst"]

    # ✅ Compute Average TAT & WT
    total_tat = sum(p["turnaround"] for p in processes)
    total_wt = sum(p["waiting"] for p in processes)
    avg_tat = total_tat / len(processes)
    avg_wt = total_wt / len(processes)

    return processes, avg_tat, avg_wt


# Home route
@app.route("/")
def index():
    return render_template("index.html")


# API route for scheduling
@app.route("/schedule", methods=["POST"])
def schedule():
    data = request.json
    processes, avg_tat, avg_wt = calculate_scheduling(data["processes"], data["type"], data.get("time_quantum", 2))
    return jsonify({"result": processes, "avg_tat": avg_tat, "avg_wt": avg_wt})


# Run Flask App
if __name__ == "__main__":
    app.run(debug=True)
