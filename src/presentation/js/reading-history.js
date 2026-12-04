const AUDIT_STORAGE_KEY = "sawasaReadingAudits";
const METERS_SOURCE_KEY = "sawasaMeterReadings";
const AUDIT_API_BASE = "http://localhost:5500/api/reading-audits";
const SUPERVISOR_PIN = "SUP-2026";

let auditRoute = "assigned";
let currentAudits = [];

function isAdministratorUser() {
  try {
    const savedUser = JSON.parse(localStorage.getItem("sawasaUser") || "null");
    const role = String(savedUser?.role || "").trim().toLowerCase();
    return role === "administrator" || role === "admin";
  } catch {
    return false;
  }
}

function fromDbAudit(row) {
  return {
    id: row.id,
    accountNo: row.account_no,
    customerName: row.customer_name,
    period: row.period || "2026-11",
    readDate: row.read_date || "",
    zone: row.zone || "Unassigned Zone",
    classification: row.classification || "residential",
    assignedToMe: row.assigned_to_me !== false,
    previousReading: Number(row.previous_reading ?? 0),
    currentReading: Number(row.current_reading ?? 0),
    consumption: Number(row.consumption ?? 0),
    flag: row.flag || "Normal",
    correctionStatus: row.correction_status || "Original",
    correctionReason: row.correction_reason || ""
  };
}

function toDbAuditPayload(rec) {
  return {
    account_no: rec.accountNo,
    customer_name: rec.customerName,
    period: rec.period,
    read_date: rec.readDate || null,
    zone: rec.zone,
    classification: rec.classification,
    assigned_to_me: rec.assignedToMe,
    previous_reading: Number(rec.previousReading ?? 0),
    current_reading: Number(rec.currentReading ?? 0),
    consumption: Number(rec.consumption ?? 0),
    flag: rec.flag,
    correction_status: rec.correctionStatus,
    correction_reason: rec.correctionReason || ""
  };
}

function saveLocalAudits(list) {
  localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(list));
}

function getLocalAuditsWithFallback() {
  let audits = JSON.parse(localStorage.getItem(AUDIT_STORAGE_KEY) || "[]");

  const submittedMeters = JSON.parse(localStorage.getItem(METERS_SOURCE_KEY) || "[]").filter(
    (m) => m.status === "Submitted" && m.currentReading !== null
  );

  submittedMeters.forEach((m) => {
    const exists = audits.some((a) => a.accountNo === m.accountNo && a.period === "2026-11");
    if (!exists) {
      const consumption = Number(m.consumption ?? (Number(m.currentReading) - Number(m.previousReading || 0)));
      const isHigh = consumption > Number(m.threeMonthAvg || 25) * 1.4 || consumption > 30;
      audits.unshift({
        id: null,
        accountNo: m.accountNo,
        customerName: m.customerName,
        period: "2026-11",
        readDate: m.readDate || "Nov 2026",
        zone: m.zone,
        classification: (m.classification || "residential").toLowerCase(),
        assignedToMe: Boolean(m.assignedToMe),
        previousReading: Number(m.previousReading || 0),
        currentReading: Number(m.currentReading || 0),
        consumption,
        flag: isHigh ? "High" : "Normal",
        correctionStatus: isHigh ? "Pending (New)" : "Original",
        correctionReason: ""
      });
    }
  });

  return audits;
}

async function loadAuditRecords() {
  try {
    const res = await fetch(AUDIT_API_BASE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    currentAudits = rows.map(fromDbAudit);
    saveLocalAudits(currentAudits);
  } catch (err) {
    console.warn("Reading audits API offline, using localStorage cache:", err.message);
    currentAudits = getLocalAuditsWithFallback();
  }
  renderAuditTable();
}

async function updateAuditApi(id, rec) {
  if (!id) return null;
  const res = await fetch(`${AUDIT_API_BASE}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbAuditPayload(rec))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbAudit(await res.json());
}

function renderAuditTable() {
  const tbody = document.getElementById("auditTableBody");
  const selectedPeriod = document.getElementById("billingPeriodFilter")?.value || "";
  const selectedZone = document.getElementById("zoneFilter")?.value || "All";
  const highOnly = Boolean(document.getElementById("highConsumptionOnly")?.checked);
  if (!tbody) return;

  const isAdmin = isAdministratorUser();

  const filtered = currentAudits.filter((rec) => {
    const matchesRoute = auditRoute === "assigned" ? rec.assignedToMe : true;
    const matchesPeriod = !selectedPeriod || rec.period === selectedPeriod;
    const matchesZone = selectedZone === "All" || rec.zone === selectedZone;
    const matchesHigh = !highOnly || rec.flag === "High";
    return matchesRoute && matchesPeriod && matchesZone && matchesHigh;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No reading audit records match the selected filters.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((rec) => {
      const flagHtml =
        rec.flag === "High"
          ? `<span class="flag-badge flag-high">⚠ High</span>`
          : `<span class="flag-badge flag-normal">✓ Normal</span>`;

      let statusHtml = `<span>${rec.correctionStatus}</span>`;
      if (rec.correctionStatus === "Pending (New)") {
        statusHtml = `<span class="status-pending-new">⚠ Pending (New)</span>`;
      } else if (rec.correctionStatus === "Approved") {
        statusHtml = `<span class="status-approved">✓ Approved</span>`;
      } else if (rec.correctionStatus === "Rejected") {
        statusHtml = `<span class="status-rejected">✕ Rejected</span>`;
      }

      const showReviewButtons = isAdmin && rec.correctionStatus === "Pending (New)";

      return `
        <tr>
          <td>
            <div class="cell-main">${rec.accountNo}</div>
            <div class="cell-sub">${rec.period} · ${rec.readDate}</div>
          </td>
          <td>${rec.customerName}</td>
          <td>
            <div>${rec.zone}</div>
            <div class="cell-sub">${rec.classification}</div>
          </td>
          <td>
            <div class="cell-main">${rec.previousReading} → ${rec.currentReading} m³</div>
            <div class="cell-sub">${rec.consumption} m³ used</div>
          </td>
          <td>${flagHtml}</td>
          <td>${statusHtml}</td>
          <td>
            <div class="action-btns">
              ${
                showReviewButtons
                  ? `
                    <button type="button" class="btn-audit btn-approve" onclick="setAuditDecision('${rec.accountNo}', '${rec.period}', 'Approved')">✓ Approve</button>
                    <button type="button" class="btn-audit btn-reject" onclick="setAuditDecision('${rec.accountNo}', '${rec.period}', 'Rejected')">✕ Reject</button>
                  `
                  : ""
              }
              <button type="button" class="btn-audit btn-correct" onclick="openCorrectionModal('${rec.accountNo}', '${rec.period}')">✎ Correct</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.setAuditDecision = async function (accountNo, period, decision) {
  if (!isAdministratorUser()) {
    alert("Only Administrators can approve or reject reading audits.");
    return;
  }

  const idx = currentAudits.findIndex((r) => r.accountNo === accountNo && r.period === period);
  if (idx === -1) return;

  const updated = {
    ...currentAudits[idx],
    correctionStatus: decision
  };

  try {
    if (updated.id) {
      currentAudits[idx] = (await updateAuditApi(updated.id, updated)) || updated;
    } else {
      currentAudits[idx] = updated;
    }
  } catch (err) {
    console.warn("Audit decision API error, saving locally:", err.message);
    currentAudits[idx] = updated;
  }

  saveLocalAudits(currentAudits);
  renderAuditTable();
};

window.openCorrectionModal = function (accountNo, period) {
  const rec = currentAudits.find((r) => r.accountNo === accountNo && r.period === period);
  if (!rec) return;

  document.getElementById("correctionAccountNo").value = `${rec.accountNo}::${rec.period}`;
  document.getElementById("correctionModalMeta").innerHTML = `
    Customer: <strong>${rec.customerName}</strong> (${rec.period})<br />
    Previous Reading: ${rec.previousReading} · Recorded Current: ${rec.currentReading}
  `;
  document.getElementById("correctedReadingInput").value = rec.currentReading;
  document.getElementById("correctionReasonInput").value = rec.correctionReason || "";
  document.getElementById("supervisorPinInput").value = "";

  document.getElementById("correctionModal").classList.add("open");
};

function closeCorrectionModal() {
  document.getElementById("correctionModal").classList.remove("open");
}

document.addEventListener("DOMContentLoaded", () => {
  loadAuditRecords();

  document.getElementById("billingPeriodFilter")?.addEventListener("change", renderAuditTable);
  document.getElementById("zoneFilter")?.addEventListener("change", renderAuditTable);
  document.getElementById("highConsumptionOnly")?.addEventListener("change", renderAuditTable);

  document.querySelectorAll("#auditRouteTabs .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#auditRouteTabs .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      auditRoute = btn.dataset.route;
      renderAuditTable();
    });
  });

  document.getElementById("cancelCorrectionBtn")?.addEventListener("click", closeCorrectionModal);

  document.getElementById("correctionForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawKey = document.getElementById("correctionAccountNo").value;
    const [accountNo, period] = rawKey.split("::");
    const correctedVal = Number(document.getElementById("correctedReadingInput").value);
    const reason = document.getElementById("correctionReasonInput").value.trim();
    const pinVal = (document.getElementById("supervisorPinInput")?.value || "").trim();

    const idx = currentAudits.findIndex((r) => r.accountNo === accountNo && r.period === period);
    if (idx === -1) return;

    if (correctedVal < currentAudits[idx].previousReading) {
      alert(`Corrected reading cannot be lower than previous reading (${currentAudits[idx].previousReading}).`);
      return;
    }

    let nextStatus = "Pending (New)";
    if (pinVal) {
      if (pinVal === SUPERVISOR_PIN) {
        nextStatus = "Approved";
      } else {
        alert("Invalid Supervisor Authorization PIN. Enter SUP-2026 for immediate apply, or leave blank to submit for Admin approval.");
        return;
      }
    }

    const updatedConsumption = correctedVal - currentAudits[idx].previousReading;
    const updatedRecord = {
      ...currentAudits[idx],
      currentReading: correctedVal,
      consumption: updatedConsumption,
      flag: updatedConsumption > 30 ? "High" : "Normal",
      correctionStatus: nextStatus,
      correctionReason: reason
    };

    try {
      if (updatedRecord.id) {
        currentAudits[idx] = (await updateAuditApi(updatedRecord.id, updatedRecord)) || updatedRecord;
      } else {
        currentAudits[idx] = updatedRecord;
      }
    } catch (err) {
      console.warn("Correction update API error, saving locally:", err.message);
      currentAudits[idx] = updatedRecord;
    }

    saveLocalAudits(currentAudits);
    renderAuditTable();
    closeCorrectionModal();
  });
});