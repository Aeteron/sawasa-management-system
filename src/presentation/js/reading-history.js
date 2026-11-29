const AUDIT_STORAGE_KEY = "sawasaReadingAudits";
const METERS_SOURCE_KEY = "sawasaMeterReadings";

const defaultAuditRecords = [
  {
    accountNo: "EMP-001",
    customerName: "Ako paba?",
    period: "2026-11",
    readDate: "Nov 11, 2026",
    zone: "Zone A - Poblacion",
    classification: "residential",
    assignedToMe: true,
    previousReading: 1044,
    currentReading: 1085,
    consumption: 41,
    flag: "High",
    correctionStatus: "Pending (New)",
    correctionReason: ""
  },
  {
    accountNo: "EMP-0012",
    customerName: "Sana ako nalang",
    period: "2026-11",
    readDate: "Nov 12, 2026",
    zone: "Zone A - Poblacion",
    classification: "residential",
    assignedToMe: true,
    previousReading: 1277,
    currentReading: 1296,
    consumption: 19,
    flag: "Normal",
    correctionStatus: "Original",
    correctionReason: ""
  }
];

let auditRoute = "assigned";

function getAuditRecords() {
  let audits = JSON.parse(localStorage.getItem(AUDIT_STORAGE_KEY) || "null");
  if (!audits) {
    audits = structuredClone(defaultAuditRecords);
  }

  // Merge any newly submitted readings from Water Meter Reading page
  const submittedMeters = JSON.parse(localStorage.getItem(METERS_SOURCE_KEY) || "[]").filter(
    (m) => m.status === "Submitted" && m.currentReading !== null
  );

  submittedMeters.forEach((m) => {
    const exists = audits.some((a) => a.accountNo === m.accountNo && a.period === "2026-11");
    if (!exists) {
      const isHigh = Number(m.consumption) > Number(m.threeMonthAvg || 25) * 1.4;
      audits.unshift({
        accountNo: m.accountNo,
        customerName: m.customerName,
        period: "2026-11",
        readDate: m.readDate || "Nov 2026",
        zone: m.zone,
        classification: (m.classification || "residential").toLowerCase(),
        assignedToMe: Boolean(m.assignedToMe),
        previousReading: m.previousReading,
        currentReading: m.currentReading,
        consumption: m.consumption,
        flag: isHigh ? "High" : "Normal",
        correctionStatus: isHigh ? "Pending (New)" : "Original",
        correctionReason: ""
      });
    }
  });

  localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(audits));
  return audits;
}

function saveAuditRecords(list) {
  localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(list));
}

function renderAuditTable() {
  const tbody = document.getElementById("auditTableBody");
  const selectedPeriod = document.getElementById("billingPeriodFilter")?.value || "";
  const selectedZone = document.getElementById("zoneFilter")?.value || "All";
  const highOnly = Boolean(document.getElementById("highConsumptionOnly")?.checked);
  if (!tbody) return;

  const records = getAuditRecords();

  const filtered = records.filter((rec) => {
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

      const showReviewButtons = rec.correctionStatus === "Pending (New)";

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
                    <button type="button" class="btn-audit btn-approve" onclick="setAuditDecision('${rec.accountNo}', 'Approved')">✓ Approve</button>
                    <button type="button" class="btn-audit btn-reject" onclick="setAuditDecision('${rec.accountNo}', 'Rejected')">✕ Reject</button>
                  `
                  : ""
              }
              <button type="button" class="btn-audit btn-correct" onclick="openCorrectionModal('${rec.accountNo}')">✎ Correct</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.setAuditDecision = function (accountNo, decision) {
  const records = getAuditRecords();
  const idx = records.findIndex((r) => r.accountNo === accountNo);
  if (idx === -1) return;

  records[idx].correctionStatus = decision;
  saveAuditRecords(records);
  renderAuditTable();
};

window.openCorrectionModal = function (accountNo) {
  const records = getAuditRecords();
  const rec = records.find((r) => r.accountNo === accountNo);
  if (!rec) return;

  document.getElementById("correctionAccountNo").value = rec.accountNo;
  document.getElementById("correctionModalMeta").innerHTML = `
    Customer: ${rec.customerName} (${rec.period})<br />
    Previous Reading: ${rec.previousReading} · Recorded Current: ${rec.currentReading}
  `;
  document.getElementById("correctedReadingInput").value = rec.currentReading;
  document.getElementById("correctionReasonInput").value = rec.correctionReason || "";

  document.getElementById("correctionModal").classList.add("open");
};

function closeCorrectionModal() {
  document.getElementById("correctionModal").classList.remove("open");
}

document.addEventListener("DOMContentLoaded", () => {
  renderAuditTable();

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

  document.getElementById("correctionForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const accountNo = document.getElementById("correctionAccountNo").value;
    const correctedVal = Number(document.getElementById("correctedReadingInput").value);
    const reason = document.getElementById("correctionReasonInput").value.trim();

    const records = getAuditRecords();
    const idx = records.findIndex((r) => r.accountNo === accountNo);
    if (idx === -1) return;

    if (correctedVal < records[idx].previousReading) {
      alert(`Corrected reading cannot be lower than previous reading (${records[idx].previousReading}).`);
      return;
    }

    const updatedConsumption = correctedVal - records[idx].previousReading;
    records[idx] = {
      ...records[idx],
      currentReading: correctedVal,
      consumption: updatedConsumption,
      flag: updatedConsumption > 30 ? "High" : "Normal",
      correctionStatus: "Approved",
      correctionReason: reason
    };

    saveAuditRecords(records);
    renderAuditTable();
    closeCorrectionModal();
  });
});