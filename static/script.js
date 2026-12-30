const byId = (id) => document.getElementById(id);

// Keeps the numbers already typed when the number of processes changes.
function drawInputs() {
    const count = Math.min(Math.max(parseInt(byId("numProcesses").value) || 1, 1), 20);
    const old = readProcesses();
    let rows = "<tr><th>Process</th><th>Arrival time</th><th>Burst time</th></tr>";
    for (let i = 0; i < count; i++) {
        const arrival = old[i]?.arrival ?? i;
        const burst = old[i]?.burst ?? "";
        rows += `
            <tr>
                <td>P${i + 1}</td>
                <td><input type="number" class="arrival" aria-label="Arrival time of P${i + 1}" min="0" value="${arrival}" required></td>
                <td><input type="number" class="burst" aria-label="Burst time of P${i + 1}" min="1" value="${burst}" required></td>
            </tr>`;
    }
    byId("processTable").innerHTML = rows;
}

function readProcesses() {
    const bursts = document.querySelectorAll(".burst");
    return [...document.querySelectorAll(".arrival")].map((input, i) => ({
        name: `P${i + 1}`,
        arrival: Number.isNaN(input.valueAsNumber) ? undefined : input.valueAsNumber,
        burst: Number.isNaN(bursts[i].valueAsNumber) ? undefined : bursts[i].valueAsNumber,
    }));
}

async function calculate(event) {
    event.preventDefault();
    byId("error").textContent = "";
    try {
        const response = await fetch("/schedule", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ processes: readProcesses(), type: byId("scheduleType").value }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        showResults(data);
    } catch (error) {
        byId("error").textContent = error.message || "Could not calculate. Please try again.";
    }
}

function showResults(data) {
    byId("results").hidden = false;

    let time = 0;
    byId("gantt").innerHTML = data.result
        .map((p) => {
            const idle = p.start > time ? `<div class="idle" style="flex:${p.start - time}">Idle<small>${time}–${p.start}</small></div>` : "";
            time = p.completion;
            return `${idle}<div style="flex:${p.burst}">${p.name}<small>${p.start}–${p.completion}</small></div>`;
        })
        .join("");

    byId("resultTable").innerHTML =
        "<tr><th>Process</th><th>Completion time</th><th>Turnaround time</th><th>Waiting time</th></tr>" +
        data.result
            .map((p) => `<tr><td>${p.name}</td><td>${p.completion}</td><td>${p.turnaround}</td><td>${p.waiting}</td></tr>`)
            .join("");
    byId("averages").textContent = `Average turnaround time: ${data.avg_tat}. Average waiting time: ${data.avg_wt}.`;
}

byId("numProcesses").addEventListener("input", drawInputs);
byId("form").addEventListener("submit", calculate);
drawInputs();
