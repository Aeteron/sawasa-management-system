const METER_READINGS_KEY = "sawasaMeterReadings";
const SETTINGS_KEY = "sawasaSystemSettings";
const METER_API_BASE = `${SAWASA_API_BASE}/meter-readings`;

let routeFilter = "assigned";
let statusFilter = "All";
let currentMeters = [];

function getLoggedInUser() {
  try {
    return JSON.parse(localStorage.getItem("sawasaUser") || "null");
  } catch (_) {
    return null;
  }
}

function getAssignedZoneFilter() {
  const user = getLoggedInUser();
  return String(
    user?.assignedStation || user?.assigned_station || user?.zone || ""
  ).trim();
}

function fromDbMeter(row) {
  return {
    id: row.id,
    accountNo: row.account_no,
    customerName: row.customer_name,
    zone: row.zone || "Unassigned Zone",
    classification: row.classification || "Residential",
    assignedToMe: row.assigned_to_me !== false,
    previousReading: Number(row.previous_reading ?? 0),
    threeMonthAvg: Number(row.three_month_avg ?? 0),
    currentReading: row.current_reading !== null && row.current_reading !== undefined ? Number(row.current_reading) : null,
    readDate: row.read_date || "",
    consumption: row.consumption !== null && row.consumption !== undefined ? Number(row.consumption) : null,
    estBill: row.est_bill !== null && row.est_bill !== undefined ? Number(row.est_bill) : null,
    fieldNote: row.field_note || "",
    status: row.status || "Pending"
  };
}

function toDbMeterPayload(meter) {
  return {
    account_no: meter.accountNo,
    customer_name: meter.customerName,
    zone: meter.zone,
    classification: meter.classification,
    assigned_to_me: meter.assignedToMe,
    previous_reading: Number(meter.previousReading ?? 0),
    three_month_avg: Number(meter.threeMonthAvg ?? 0),
    current_reading: meter.currentReading,
    read_date: meter.readDate || null,
    consumption: meter.consumption,
    est_bill: meter.estBill,
    field_note: meter.fieldNote || null,
    status: meter.status || "Pending"
  };
}

function saveLocalMeters(list) {
  localStorage.setItem(METER_READINGS_KEY, JSON.stringify(list));
}

function getLocalMeters() {
  const saved = localStorage.getItem(METER_READINGS_KEY);
  return saved ? JSON.parse(saved) : [];
}

async function loadMeters() {
  try {
    const res = await fetch(`${METER_API_BASE}?period=${encodeURIComponent(getActiveBillingPeriod())}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    currentMeters = rows.map(fromDbMeter);
    saveLocalMeters(currentMeters);
  } catch (err) {
    console.warn("Meter readings API offline, using localStorage cache:", err.message);
    currentMeters = getLocalMeters();
  }
  renderMeterTable();
}

async function submitReadingApi(meter) {
  if (!meter.id) return null;
  const res = await fetch(`${METER_API_BASE}/${meter.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbMeterPayload(meter))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbMeter(await res.json());
}

function calculateEstimatedBill(consumption, classification) {
  const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  const minAllowance = Number(settings.minAllowance) || 10;

  let minCharge = Number(settings.resMinCharge) || 220;
  let excessRate = Number(settings.resExcessRate) || 28;

  const cls = String(classification || "Residential").toLowerCase();
  if (cls === "commercial") {
    minCharge = Number(settings.comMinCharge) || 440;
    excessRate = Number(settings.comExcessRate) || 45;
  } else if (cls === "institutional") {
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

function getRouteMeters() {
  const noticeEl = document.getElementById("assignedZoneNotice");
  const assignedZone = getAssignedZoneFilter();
  const normalizedAssigned = assignedZone.toLowerCase();

  if (routeFilter !== "assigned") {
    if (noticeEl) {
      noticeEl.textContent = "Showing all active customer zones.";
    }
    return currentMeters;
  }

  if (!normalizedAssigned || normalizedAssigned === "all zones") {
    if (noticeEl) {
      noticeEl.textContent = assignedZone
        ? `Assigned to: ${assignedZone} (showing all zones).`
        : "No specific zone assigned to your account—showing available meters.";
    }
    return currentMeters.filter((m) => m.assignedToMe !== false);
  }

  if (noticeEl) {
    noticeEl.textContent = `Filtered to your assigned zone/station: ${assignedZone}`;
  }

  return currentMeters.filter(
    (m) => String(m.zone || "").trim().toLowerCase() === normalizedAssigned
  );
}

function renderMeterTable() {
  const tbody = document.getElementById("meterTableBody");
  const searchVal = (document.getElementById("meterSearchInput")?.value || "").trim().toLowerCase();
  if (!tbody) return;

  const routeMeters = getRouteMeters();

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
    const assignedZone = getAssignedZoneFilter();
    const emptyMsg =
      routeFilter === "assigned" && assignedZone && assignedZone.toLowerCase() !== "all zones"
        ? `No meters found in your assigned zone (${assignedZone}).`
        : "No meter records found for the current filter.";

    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          ${emptyMsg}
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

window.submitReading = async function (accountNo) {
  const idx = currentMeters.findIndex((m) => m.accountNo === accountNo);
  if (idx === -1) return;

  const meter = currentMeters[idx];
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

  const updatedMeter = {
    ...meter,
    currentReading,
    readDate: todayFormatted,
    consumption,
    estBill,
    fieldNote: (noteInput?.value || "").trim() || "Regular monthly meter reading.",
    status: "Submitted"
  };

  try {
    const saved = await submitReadingApi(updatedMeter);
    currentMeters[idx] = saved || updatedMeter;
  } catch (err) {
    console.warn("Meter reading submit API error, saving locally:", err.message);
    currentMeters[idx] = updatedMeter;
  }

  saveLocalMeters(currentMeters);
  renderMeterTable();
};

  function getActiveBillingPeriod() {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (settings.activeBillingPeriod) return settings.activeBillingPeriod;
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }

  function updateBillingPeriodLabels() {
    const period = getActiveBillingPeriod();
    const subtitle = document.getElementById("billingPeriodSubtitle");
    const pendingTitle = document.getElementById("pendingCardTitle");
    if (subtitle) subtitle.textContent = `Record monthly meter readings for billing period: ${period}`;
    if (pendingTitle) pendingTitle.textContent = `Pending Reading (${period})`;
  }

document.addEventListener("DOMContentLoaded", () => {
  updateBillingPeriodLabels();
  syncSystemSettingsCache().then(() => {
    updateBillingPeriodLabels();
    loadMeters();
  });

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