function generateTable() {
    const num = parseInt(document.getElementById("numProcesses").value);
    const table = document.getElementById("processTable");
    table.innerHTML = "<tr><th>Process</th><th>Arrival Time</th><th>Burst Time</th></tr>";

    for (let i = 0; i < num; i++) {
        table.innerHTML += `
            <tr>
                <td>P${i + 1}</td>
                <td><input type="number" id="at${i}" min="0" required></td>
                <td><input type="number" id="bt${i}" min="1" required></td>
            </tr>`;
    }
}

function calculate() {
    const num = parseInt(document.getElementById("numProcesses").value);
    const scheduleType = document.getElementById("scheduleType").value;

    let processes = [];
    for (let i = 0; i < num; i++) {
        processes.push({
            name: `P${i + 1}`,
            arrival: parseInt(document.getElementById(`at${i}`).value),
            burst: parseInt(document.getElementById(`bt${i}`).value)
        });
    }

    fetch("/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ processes, type: scheduleType })
    })
    .then(response => response.json())
    .then(data => {
        displayResults(data);
    })
    .catch(error => alert("Error processing request"));
}

function displayResults(data) {
    const resultTable = document.getElementById("resultTable");
    resultTable.innerHTML = "<tr><th>Process</th><th>CT</th><th>TAT</th><th>WT</th></tr>";

    data.result.forEach(p => {
        resultTable.innerHTML += `
            <tr>
                <td>${p.name}</td>
                <td>${p.completion}</td>
                <td>${p.turnaround}</td>
                <td>${p.waiting}</td>
            </tr>`;
    });

    document.getElementById("averages").innerText = `Avg TAT: ${data.avg_tat}, Avg WT: ${data.avg_wt}`;
}
