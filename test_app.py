from app import app, schedule_processes


def make(*times):
    return [{"name": f"P{i}", "arrival": a, "burst": b} for i, (a, b) in enumerate(times, 1)]


def test_fcfs_runs_in_order_of_arrival():
    result = schedule_processes(make((2, 3), (0, 4)), "FCFS")
    assert [(p["name"], p["completion"], p["waiting"]) for p in result] == [("P2", 4, 0), ("P1", 7, 2)]


def test_sjf_picks_the_shortest_job_that_is_ready():
    result = schedule_processes(make((0, 7), (1, 5), (2, 1), (3, 2)), "SJF")
    assert [p["name"] for p in result] == ["P1", "P3", "P4", "P2"]


def test_idle_time_before_a_late_process():
    assert schedule_processes(make((5, 2)), "SJF")[0]["completion"] == 7


def test_wrong_input_is_refused():
    client = app.test_client()
    assert client.get("/").status_code == 200
    assert client.post("/schedule", json={"type": "SJF", "processes": [{"arrival": 0, "burst": 0}]}).status_code == 400
    assert client.post("/schedule", json={"type": "RR", "processes": []}).status_code == 400
