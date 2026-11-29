const METER_READINGS_KEY = "sawasaMeterReadings";
const SETTINGS_KEY = "sawasaSystemSettings";

const defaultMeters = [
  {
    accountNo: "EMP-001",
    customerName: "Ako paba?",
    zone: "Zone A - Poblacion",
    classification: "Residential",
    assignedToMe: true,
    previousReading: 1277,
    threeMonthAvg: 19.3,
    currentReading: 1296,
    readDate: "Nov 11, 2026",
    consumption: 19,
    estBill: 472.0,
    fieldNote: "Regular monthly meter reading.",
    status: "Submitted"
  },
  {
    accountNo: "EMP-0012",
    customerName: "Sana ako nalang",
    zone: "Zone A - Poblacion",
    classification: "Residential",
    assignedToMe: true,
    previousReading: 1277,
    threeMonthAvg: 19.3,
    currentReading: null,
    readDate: "",
    consumption: null,
    estBill: null,
    fieldNote: "",
    status: "Pending"
  },
  {
    accountNo: "ACC-1003",
    customerName: "Pedro Reyes",
    zone: "Zone B - Libertad",
    classification: "Commercial",
    assignedToMe: false,
    previousReading: 2410,
    threeMonthAvg: 34.0,
    currentReading: null,
    readDate: "",
    consumption: null,
    estBill: null,
    fieldNote: "",
    status: "Pending"
  }
];

let routeFilter = "assigned";
let statusFilter = "All";

function getMeters() {
  const saved = localStorage.getItem(METER_READINGS_KEY);
  if (!saved) {
    localStorage.setItem(METER_READINGS_KEY, JSON.stringify(defaultMeters));
    return structuredClone(defaultMeters);
  }
  return JSON.parse(saved);
}

function saveMeters(list) {
  localStorage.setItem(METER_READINGS_KEY, JSON.stringify(list));
}

function calculateEstimatedBill(consumption, classification) {
  const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  const minAllowance = Number(settings.minAllowance) || 10;

  let minCharge = Number(settings.resMinCharge) || 220;
  let excessRate = Number(settings.resExcessRate) || 28;

  if (classification.toLowerCase() === "commercial") {
    minCharge = Number(settings.comMinCharge) || 440;
    excessRate = Number(settings.comExcessRate) || 45;
  } else if (classification.toLowerCase() === "institutional") {
    minCharge = Number(settings.instMinCharge) || 350;
    excessRate = Number(settings.instExcessRate) || 35;
  }

  if (consumption <= minAllowance) return minCharge;
  return minCharge + (consumption - minAllowance) * excessRate;
}

function updateSummaryCards(visibleMeters) {
  const assignedCount = visibleMeters.length;
  const pendingCount = visibleMeters.filter((m) => m.status === "Pending").length;
  const submittedCount = visibleMeters.filter((m) => m.status === "Submitted").length;

  document.getElementById("assignedCount").textContent = assignedCount;
  document.getElementById("pendingCount").textContent = pendingCount;
  document.getElementById("submittedCount").textContent = submittedCount;
}

function renderMeterTable() {
  const tbody = document.getElementById("meterTableBody");
  const searchVal = (document.getElementById("meterSearchInput")?.value || "").trim().toLowerCase();
  if (!tbody) return;

  const allMeters = getMeters();
  const routeMeters = allMeters.filter((m) => (routeFilter === "assigned" ? m.assignedToMe : true));

  updateSummaryCards(routeMeters);

  const filtered = routeMeters.filter((m) => {
    const matchesStatus = statusFilter === "All" || m.status === statusFilter;
    const matchesSearch =
      !searchVal ||
      m.accountNo.toLowerCase().includes(searchVal) ||
      m.customerName.toLowerCase().includes(searchVal) ||
      m.zone.toLowerCase().includes(searchVal) ||
      m.classification.toLowerCase().includes(searchVal);

    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No meter records found for the current filter.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((m) => {
      const isSubmitted = m.status === "Submitted";

      const currentReadingCell = isSubmitted
        ? `
          <div class="cell-main">${m.currentReading} m³</div>
          <div class="cell-sub">Read ${m.readDate}</div>
        `
        : `
          <input
            type="number"
            min="${m.previousReading}"
            class="reading-input"
            id="readingInput-${m.accountNo}"
            placeholder="e.g. ${m.previousReading + 15}"
            oninput="previewConsumption('${m.accountNo}', ${m.previousReading}, '${m.classification}')"
          />
        `;

      const consumptionCell = isSubmitted
        ? `
          <div class="cell-main">${m.consumption} m³</div>
          <div class="cell-sub">₱${Number(m.estBill).toFixed(2)}</div>
        `
        : `<div id="preview-${m.accountNo}" class="cell-sub">--</div>`;

      const noteCell = isSubmitted
        ? `<span>${m.fieldNote || "—"}</span>`
        : `
          <input
            type="text"
            class="note-input"
            id="noteInput-${m.accountNo}"
            placeholder="Optional note"
          />
        `;

      const statusCell = isSubmitted
        ? `<span class="status-submitted">✓ Submitted</span>`
        : `
          <button type="button" class="btn-submit-reading" onclick="submitReading('${m.accountNo}')">
            <span>⬆</span>
            <span>Submit</span>
          </button>
        `;

      return `
        <tr>
          <td>${m.accountNo}</td>
          <td>${m.customerName}</td>
          <td>
            <div>${m.zone}</div>
            <div class="cell-sub">${m.classification.toLowerCase()}</div>
          </td>
          <td>
            <div>${m.previousReading} m³</div>
            <div class="cell-sub">3-mo avg: ${m.threeMonthAvg} m³</div>
          </td>
          <td>${currentReadingCell}</td>
          <td>${consumptionCell}</td>
          <td>${noteCell}</td>
          <td>${statusCell}</td>
        </tr>
      `;
    })
    .join("");
}

window.previewConsumption = function (accountNo, prevReading, classification) {
  const input = document.getElementById(`readingInput-${accountNo}`);
  const previewEl = document.getElementById(`preview-${accountNo}`);
  if (!input || !previewEl) return;

  const currentVal = Number(input.value);
  if (!input.value || currentVal < prevReading) {
    previewEl.innerHTML = "--";
    return;
  }

  const consumption = currentVal - prevReading;
  const estBill = calculateEstimatedBill(consumption, classification);
  previewEl.innerHTML = `
    <div class="cell-main">${consumption} m³</div>
    <div class="cell-sub">₱${estBill.toFixed(2)}</div>
  `;
};

window.submitReading = function (accountNo) {
  const meters = getMeters();
  const idx = meters.findIndex((m) => m.accountNo === accountNo);
  if (idx === -1) return;

  const meter = meters[idx];
  const readingInput = document.getElementById(`readingInput-${accountNo}`);
  const noteInput = document.getElementById(`noteInput-${accountNo}`);
  const currentReading = Number(readingInput?.value);

  if (!readingInput?.value || currentReading < meter.previousReading) {
    alert(`Current reading must be at least ${meter.previousReading} m³.`);
    return;
  }

  const consumption = currentReading - meter.previousReading;
  const estBill = calculateEstimatedBill(consumption, meter.classification);
  const todayFormatted = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  meters[idx] = {
    ...meter,
    currentReading,
    readDate: todayFormatted,
    consumption,
    estBill,
    fieldNote: (noteInput?.value || "").trim() || "Regular monthly meter reading.",
    status: "Submitted"
  };

  saveMeters(meters);
  renderMeterTable();
};

document.addEventListener("DOMContentLoaded", () => {
  renderMeterTable();

  document.getElementById("meterSearchInput")?.addEventListener("input", renderMeterTable);

  document.querySelectorAll("#routeFilterTabs .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#routeFilterTabs .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      routeFilter = btn.dataset.route;
      renderMeterTable();
    });
  });

  document.querySelectorAll("#statusFilterTabs .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#statusFilterTabs .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      statusFilter = btn.dataset.status;
      renderMeterTable();
    });
  });
});