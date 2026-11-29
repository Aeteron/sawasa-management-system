const CONNECTIONS_STORAGE_KEY = "sawasaConnectionApplications";

const defaultApplications = [
  {
    appNo: "APP-2026-0001",
    dateApplied: "Nov 12, 2026",
    type: "Reconnection",
    applicantName: "Ako pa ba?",
    address: "9 Narra Lane",
    zone: "Zone B - San Isidro",
    phone: "09616416541",
    email: "",
    meterNo: "MTR-51289",
    pipeSize: "1/2 inch",
    initialReading: 1277,
    inspector: "",
    installDate: "",
    serviceFee: 500,
    feeStatus: "Unpaid",
    status: "Pending",
    remarks: ""
  },
  {
    appNo: "APP-2026-0002",
    dateApplied: "Nov 12, 2026",
    type: "New Connection",
    applicantName: "Di pinili Hardware & Supply",
    address: "67 Rizal Ave.",
    zone: "Zone A - Poblacion",
    phone: "09171234567",
    email: "dipinili@example.com",
    meterNo: "",
    pipeSize: "3/4 inch",
    initialReading: 0,
    inspector: "Engr. R. Magno",
    installDate: "",
    serviceFee: 2500,
    feeStatus: "Paid",
    status: "Inspection",
    remarks: "Site inspection scheduled."
  },
  {
    appNo: "APP-2026-0003",
    dateApplied: "Nov 12, 2026",
    type: "New Connection",
    applicantName: "Gibiyaan Di pinili",
    address: "214 Molave St.",
    zone: "Zone B - San Isidro",
    phone: "09189876543",
    email: "",
    meterNo: "",
    pipeSize: "3/4 inch",
    initialReading: 0,
    inspector: "Engr. R. Magno",
    installDate: "2026-11-15",
    serviceFee: 2500,
    feeStatus: "Paid",
    status: "Approved",
    remarks: "Approved for service connection."
  }
];

let selectedAppType = "All";

function getApplications() {
  const saved = localStorage.getItem(CONNECTIONS_STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(defaultApplications));
    return structuredClone(defaultApplications);
  }
  return JSON.parse(saved);
}

function saveApplications(list) {
  localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(list));
}

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function renderApplicationsTable() {
  const tbody = document.getElementById("applicationsTableBody");
  const countEl = document.getElementById("appsCountDisplay");
  const query = (document.getElementById("appSearchInput")?.value || "").trim().toLowerCase();
  if (!tbody) return;

  const apps = getApplications();

  const filtered = apps.filter((app) => {
    const matchesType = selectedAppType === "All" || app.type === selectedAppType;
    const matchesSearch =
      !query ||
      app.appNo.toLowerCase().includes(query) ||
      app.applicantName.toLowerCase().includes(query) ||
      app.address.toLowerCase().includes(query) ||
      app.zone.toLowerCase().includes(query) ||
      (app.meterNo || "").toLowerCase().includes(query);

    return matchesType && matchesSearch;
  });

  if (countEl) {
    countEl.textContent = filtered.length === 1 ? "1 application" : `${filtered.length} applications`;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No water connection applications found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((app) => {
      const actualIndex = apps.findIndex((item) => item.appNo === app.appNo);
      const meterLine = app.meterNo
        ? `Meter: ${app.meterNo} · ${app.pipeSize}`
        : `Meter unassigned · ${app.pipeSize}`;
      const inspectorLine = app.inspector
        ? `Inspector: ${app.inspector}`
        : `Pending assignment`;

      const feeClass = app.feeStatus === "Paid" ? "fee-paid" : "fee-unpaid";

      let statusHtml = `<span class="app-status-badge status-pending">⚠ Pending</span>`;
      if (app.status === "Inspection") {
        statusHtml = `<span class="app-status-badge status-inspection">⚠ Inspection</span>`;
      } else if (app.status === "Approved") {
        statusHtml = `<span class="app-status-badge status-approved">✓ Approved</span>`;
      }

      return `
        <tr>
          <td>
            <div class="cell-strong">${app.appNo}</div>
            <div class="cell-small">${app.dateApplied}</div>
          </td>
          <td><strong>${app.type}</strong></td>
          <td>
            <div class="cell-strong">${app.applicantName}</div>
            <div class="cell-small">${app.zone} · ${app.address},<br />${app.zone}</div>
          </td>
          <td>
            <div>${meterLine}</div>
            <div class="cell-small">${inspectorLine}</div>
          </td>
          <td>
            <div class="cell-strong">${formatPeso(app.serviceFee)}</div>
            <div class="${feeClass}">${app.feeStatus}</div>
          </td>
          <td>${statusHtml}</td>
          <td>
            <button type="button" class="btn-update-install" onclick="openUpdateModal(${actualIndex})">
              <span>✎</span>
              <span>Update/Install</span>
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.openUpdateModal = function (index) {
  const apps = getApplications();
  const app = apps[index];
  if (!app) return;

  document.getElementById("updateAppIndex").value = index;
  document.getElementById("updateModalTitle").textContent = `Update Application (${app.appNo})`;
  document.getElementById("updateModalSubtitle").textContent = `${app.applicantName} · ${app.type.toLowerCase()}`;

  document.getElementById("updStatus").value = app.status || "Pending";
  document.getElementById("updInspector").value = app.inspector || "";
  document.getElementById("updMeterNo").value = app.meterNo || "";
  document.getElementById("updPipeSize").value = app.pipeSize || "";
  document.getElementById("updInitialReading").value = app.initialReading ?? 0;
  document.getElementById("updInstallDate").value = app.installDate || "";
  document.getElementById("updFeeStatus").value = app.feeStatus || "Unpaid";
  document.getElementById("updRemarks").value = app.remarks || "";

  document.getElementById("updateAppModal").classList.add("open");
};

function populateDisconnectedCustomers() {
  const select = document.getElementById("reconCustomerSelect");
  if (!select) return;

  const savedMembers = JSON.parse(localStorage.getItem("sawasaCustomerDirectory") || "[]");
  const disconnectedFromDir = savedMembers.filter((m) => m.status === "Disconnected");

  const fallbackDisconnected = [
    { accountId: "ACC-2041", firstName: "Carlos", lastName: "Mendoza", address: "Zone B - San Isidro", meterSerial: "MTR-44102" },
    { accountId: "ACC-2088", firstName: "Liza", lastName: "Bautista", address: "Zone A - Poblacion", meterSerial: "MTR-44918" }
  ];

  const optionsList = disconnectedFromDir.length ? disconnectedFromDir : fallbackDisconnected;

  select.innerHTML =
    `<option value="">-- Choose Disconnected Customer --</option>` +
    optionsList
      .map(
        (c) =>
          `<option value="${c.accountId}" data-name="${c.firstName} ${c.lastName}" data-address="${c.address}" data-meter="${c.meterSerial || "MTR-51300"}">
            ${c.accountId} - ${c.firstName} ${c.lastName} (${c.address})
          </option>`
      )
      .join("");
}

function generateNextAppNo(apps) {
  const nextNum = String(apps.length + 1).padStart(4, "0");
  return `APP-2026-${nextNum}`;
}

function getTodayFormatted() {
  return new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

document.addEventListener("DOMContentLoaded", () => {
  renderApplicationsTable();

  document.getElementById("appSearchInput")?.addEventListener("input", renderApplicationsTable);

  document.querySelectorAll("#appTypeTabs .type-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("#appTypeTabs .type-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      selectedAppType = pill.dataset.type;
      renderApplicationsTable();
    });
  });

  // Update Modal handlers
  document.getElementById("cancelUpdateModalBtn")?.addEventListener("click", () => {
    document.getElementById("updateAppModal").classList.remove("open");
  });

  document.getElementById("updateAppForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const apps = getApplications();
    const idx = Number(document.getElementById("updateAppIndex").value);
    if (!apps[idx]) return;

    apps[idx] = {
      ...apps[idx],
      status: document.getElementById("updStatus").value,
      inspector: document.getElementById("updInspector").value.trim(),
      meterNo: document.getElementById("updMeterNo").value.trim(),
      pipeSize: document.getElementById("updPipeSize").value.trim() || apps[idx].pipeSize,
      initialReading: Number(document.getElementById("updInitialReading").value || 0),
      installDate: document.getElementById("updInstallDate").value,
      feeStatus: document.getElementById("updFeeStatus").value,
      remarks: document.getElementById("updRemarks").value.trim()
    };

    saveApplications(apps);
    renderApplicationsTable();
    document.getElementById("updateAppModal").classList.remove("open");
  });

  // Reconnection Modal handlers
  document.getElementById("openReconnectionBtn")?.addEventListener("click", () => {
    populateDisconnectedCustomers();
    document.getElementById("reconnectionForm")?.reset();
    document.getElementById("reconnectionModal").classList.add("open");
  });

  document.getElementById("cancelReconModalBtn")?.addEventListener("click", () => {
    document.getElementById("reconnectionModal").classList.remove("open");
  });

  document.getElementById("reconnectionForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const select = document.getElementById("reconCustomerSelect");
    const chosenOption = select.options[select.selectedIndex];
    if (!select.value) return;

    const apps = getApplications();
    const newRecon = {
      appNo: generateNextAppNo(apps),
      dateApplied: getTodayFormatted(),
      type: "Reconnection",
      applicantName: chosenOption.dataset.name || "Disconnected Customer",
      address: chosenOption.dataset.address || "Poblacion",
      zone: "Zone B - San Isidro",
      phone: "09616416541",
      email: "",
      meterNo: chosenOption.dataset.meter || "MTR-51300",
      pipeSize: "1/2 inch",
      initialReading: 0,
      inspector: "",
      installDate: "",
      serviceFee: 500,
      feeStatus: "Unpaid",
      status: "Pending",
      remarks: document.getElementById("reconRemarks").value.trim()
    };

    apps.unshift(newRecon);
    saveApplications(apps);
    renderApplicationsTable();
    document.getElementById("reconnectionModal").classList.remove("open");
  });

  // New Application Modal handlers
  document.getElementById("openNewAppBtn")?.addEventListener("click", () => {
    document.getElementById("newApplicationForm")?.reset();
    document.getElementById("newApplicationModal").classList.add("open");
  });

  document.getElementById("cancelNewAppModalBtn")?.addEventListener("click", () => {
    document.getElementById("newApplicationModal").classList.remove("open");
  });

  document.getElementById("newApplicationForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const apps = getApplications();

    const newApp = {
      appNo: generateNextAppNo(apps),
      dateApplied: getTodayFormatted(),
      type: "New Connection",
      applicantName: document.getElementById("newApplicantName").value.trim(),
      address: document.getElementById("newInstallAddress").value.trim(),
      zone: document.getElementById("newServiceZone").value,
      phone: document.getElementById("newPhone").value.trim(),
      email: document.getElementById("newEmail").value.trim(),
      meterNo: "",
      pipeSize: document.getElementById("newPipeSize").value,
      initialReading: 0,
      inspector: "",
      installDate: "",
      serviceFee: 2500,
      feeStatus: "Unpaid",
      status: "Pending",
      remarks: document.getElementById("newAppRemarks").value.trim()
    };

    apps.unshift(newApp);
    saveApplications(apps);
    renderApplicationsTable();
    document.getElementById("newApplicationModal").classList.remove("open");
  });
});