const CONNECTIONS_STORAGE_KEY = "sawasaConnectionApplications";
const CUSTOMERS_STORAGE_KEY = "sawasaCustomerDirectory";
const CONNECTIONS_API_BASE = "http://localhost:5500/api/connections";

let selectedAppType = "All";
let currentApps = [];

async function getConnectionFeesFromSettings() {
  let cached = JSON.parse(localStorage.getItem("sawasaSystemSettings") || "null");

  try {
    const res = await fetch("http://localhost:5500/api/settings");
    if (res.ok) {
      const row = await res.json();
      cached = {
        ...(cached || {}),
        currencySymbol: row.currency_symbol ?? "₱",
        reconnectionFee: Number(row.reconnection_fee ?? 500),
        newConnectionFee: Number(row.new_connection_fee ?? 2500)
      };
      localStorage.setItem("sawasaSystemSettings", JSON.stringify(cached));
    }
  } catch {
    // Use localStorage cache if server is offline
  }

  return {
    currencySymbol: cached?.currencySymbol || "₱",
    reconnectionFee: Number(cached?.reconnectionFee ?? 500),
    newConnectionFee: Number(cached?.newConnectionFee ?? 2500)
  };
}

function fromDbApp(row) {
  return {
    id: row.id,
    appNo: row.app_no,
    dateApplied: row.date_applied || (row.created_at ? new Date(row.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""),
    type: row.app_type,
    applicantName: row.applicant_name,
    address: row.address,
    zone: row.zone || "",
    phone: row.phone || "",
    email: row.email || "",
    meterNo: row.meter_no || "",
    pipeSize: row.pipe_size || "",
    initialReading: Number(row.initial_reading ?? 0),
    inspector: row.inspector || "",
    installDate: row.install_date ? String(row.install_date).slice(0, 10) : "",
    serviceFee: Number(row.service_fee ?? 0),
    feeStatus: row.fee_status || "Unpaid",
    status: row.status || "Pending",
    remarks: row.remarks || "",
    linkedCustomerId: row.linked_customer_id || null
  };
}

function toDbAppPayload(app) {
  return {
    app_no: app.appNo,
    date_applied: app.dateApplied,
    app_type: app.type,
    applicant_name: app.applicantName,
    address: app.address,
    zone: app.zone || null,
    phone: app.phone || null,
    email: app.email || null,
    meter_no: app.meterNo || null,
    pipe_size: app.pipeSize || null,
    initial_reading: Number(app.initialReading ?? 0),
    inspector: app.inspector || null,
    install_date: app.installDate || null,
    service_fee: Number(app.serviceFee ?? 0),
    fee_status: app.feeStatus || "Unpaid",
    status: app.status || "Pending",
    remarks: app.remarks || null,
    linked_customer_id: app.linkedCustomerId || null
  };
}

function fromDbCustomerRow(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    firstName: row.first_name,
    lastName: row.last_name,
    address: row.address,
    zone: row.zone || "",
    classification: row.classification || "Residential",
    contact: row.primary_contact || "",
    email: row.email || "",
    meterSerial: row.meter_serial || "",
    pipeSize: row.pipe_size || "",
    initialReading: Number(row.initial_reading || 0),
    status: row.status || "Active",
    statusReason: row.status_reason || "",
    totalDue: Number(row.total_due || 0),
    bills: [],
    readings: [],
    payments: [],
    complaints: []
  };
}

function saveLocalApps(list) {
  localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(list));
}

function getLocalApps() {
  const saved = localStorage.getItem(CONNECTIONS_STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

function syncCustomerToLocalStorage(app, dbCustomer = null) {
  const members = JSON.parse(localStorage.getItem(CUSTOMERS_STORAGE_KEY) || "[]");

  if (dbCustomer) {
    const mapped = fromDbCustomerRow(dbCustomer);
    const existingIdx = members.findIndex((m) => m.accountId === mapped.accountId);
    if (existingIdx !== -1) {
      members[existingIdx] = { ...members[existingIdx], ...mapped };
    } else {
      members.unshift(mapped);
    }
    localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(members));
    return mapped.accountId;
  }

  // Offline fallback registration when backend API is unreachable
  if (app.linkedCustomerId) return app.linkedCustomerId;

  const parts = String(app.applicantName || "Customer").trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] || "Customer";
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "—";

  const existingIdx = members.findIndex(
    (m) =>
      (app.meterNo && m.meterSerial === app.meterNo) ||
      (`${m.firstName} ${m.lastName}`.toLowerCase() === String(app.applicantName).toLowerCase())
  );

  if (existingIdx !== -1 && app.type === "Reconnection") {
    members[existingIdx].status = "Active";
    if (app.meterNo) members[existingIdx].meterSerial = app.meterNo;
    localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(members));
    return members[existingIdx].accountId;
  }

  const generatedId = `LWD-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  members.unshift({
    id: null,
    accountId: generatedId,
    firstName,
    lastName,
    address: app.address,
    zone: app.zone || "",
    classification: "Residential",
    contact: app.phone || "",
    email: app.email || "",
    meterSerial: app.meterNo || "",
    pipeSize: app.pipeSize || "",
    initialReading: Number(app.initialReading || 0),
    status: "Active",
    statusReason: `Installed via ${app.appNo}`,
    totalDue: 0,
    bills: [],
    readings: [],
    payments: [],
    complaints: []
  });
  localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(members));
  return generatedId;
}

async function loadApplications() {
  try {
    const res = await fetch(CONNECTIONS_API_BASE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    currentApps = rows.map(fromDbApp);
    saveLocalApps(currentApps);
  } catch (err) {
    console.warn("Connections API offline, using localStorage cache:", err.message);
    currentApps = getLocalApps();
  }
  renderApplicationsTable();
}

async function createApplicationApi(app) {
  const res = await fetch(CONNECTIONS_API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbAppPayload(app))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbApp(await res.json());
}

async function updateApplicationApi(id, app) {
  if (!id) return null;
  const res = await fetch(`${CONNECTIONS_API_BASE}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbAppPayload(app))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json(); // { application, customer, autoRegistered }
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

  const filtered = currentApps.filter((app) => {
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
      const actualIndex = currentApps.findIndex((item) => item.appNo === app.appNo);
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
      } else if (app.status === "Installed") {
        statusHtml = `<span class="app-status-badge status-installed">✓ Installed</span>`;
      } else if (app.status === "Cancelled") {
        statusHtml = `<span class="app-status-badge status-cancelled">✕ Cancelled</span>`;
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
            <div class="cell-small">${app.zone} · ${app.address}</div>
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
  const app = currentApps[index];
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

  const savedMembers = JSON.parse(localStorage.getItem(CUSTOMERS_STORAGE_KEY) || "[]");
  const disconnectedFromDir = savedMembers.filter((m) => m.status === "Disconnected");

  select.innerHTML =
    `<option value="">-- Choose Disconnected Customer --</option>` +
    disconnectedFromDir
      .map(
        (c) =>
          `<option value="${c.accountId}" data-name="${c.firstName} ${c.lastName}" data-address="${c.address}" data-zone="${c.zone || "Zone B - San Isidro"}" data-phone="${c.contact || ""}" data-meter="${c.meterSerial || ""}">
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
  loadApplications();

  document.getElementById("appSearchInput")?.addEventListener("input", renderApplicationsTable);

  document.querySelectorAll("#appTypeTabs .type-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("#appTypeTabs .type-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      selectedAppType = pill.dataset.type;
      renderApplicationsTable();
    });
  });

  document.getElementById("cancelUpdateModalBtn")?.addEventListener("click", () => {
    document.getElementById("updateAppModal").classList.remove("open");
  });

  document.getElementById("updateAppForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const idx = Number(document.getElementById("updateAppIndex").value);
    const existing = currentApps[idx];
    if (!existing) return;

    const updatedApp = {
      ...existing,
      status: document.getElementById("updStatus").value,
      inspector: document.getElementById("updInspector").value.trim(),
      meterNo: document.getElementById("updMeterNo").value.trim(),
      pipeSize: document.getElementById("updPipeSize").value.trim() || existing.pipeSize,
      initialReading: Number(document.getElementById("updInitialReading").value || 0),
      installDate: document.getElementById("updInstallDate").value,
      feeStatus: document.getElementById("updFeeStatus").value,
      remarks: document.getElementById("updRemarks").value.trim()
    };

    try {
      if (updatedApp.id) {
        const resData = await updateApplicationApi(updatedApp.id, updatedApp);
        const savedApp = fromDbApp(resData.application);
        currentApps[idx] = savedApp;

        if (savedApp.status === "Installed" && (resData.autoRegistered || resData.customer)) {
          const accId = syncCustomerToLocalStorage(savedApp, resData.customer);
          alert(`Application marked Installed. Customer registered/updated in Customer Management (${accId}).`);
        }
      } else {
        if (updatedApp.status === "Installed" && !updatedApp.linkedCustomerId) {
          updatedApp.linkedCustomerId = syncCustomerToLocalStorage(updatedApp, null);
          alert(`Application marked Installed. Customer registered in Customer Management (${updatedApp.linkedCustomerId}).`);
        }
        currentApps[idx] = updatedApp;
      }
    } catch (err) {
      console.warn("Application update API error, saving locally:", err.message);
      if (updatedApp.status === "Installed" && !updatedApp.linkedCustomerId) {
        updatedApp.linkedCustomerId = syncCustomerToLocalStorage(updatedApp, null);
      }
      currentApps[idx] = updatedApp;
    }

    saveLocalApps(currentApps);
    renderApplicationsTable();
    document.getElementById("updateAppModal").classList.remove("open");
  });

 // Open Reconnection Modal
  document.getElementById("openReconnectionBtn")?.addEventListener("click", async () => {
    populateDisconnectedCustomers();
    document.getElementById("reconnectionForm")?.reset();

    const fees = await getConnectionFeesFromSettings();
    const noticeBox = document.getElementById("reconFeeNoticeBox");
    if (noticeBox) {
      noticeBox.innerHTML = `Standard Reconnection Fee: <strong>${fees.currencySymbol}${fees.reconnectionFee.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>`;
    }

    document.getElementById("reconnectionModal").classList.add("open");
  });

  document.getElementById("cancelReconModalBtn")?.addEventListener("click", () => {
    document.getElementById("reconnectionModal").classList.remove("open");
  });

  // Submit Reconnection Form
  document.getElementById("reconnectionForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const select = document.getElementById("reconCustomerSelect");
    const chosenOption = select.options[select.selectedIndex];
    if (!select.value) return;

    const fees = await getConnectionFeesFromSettings();

    const newRecon = {
      appNo: generateNextAppNo(currentApps),
      dateApplied: getTodayFormatted(),
      type: "Reconnection",
      applicantName: chosenOption.dataset.name || "Disconnected Customer",
      address: chosenOption.dataset.address || "Poblacion",
      zone: chosenOption.dataset.zone || "Zone B - San Isidro",
      phone: chosenOption.dataset.phone || "",
      email: "",
      meterNo: chosenOption.dataset.meter || "",
      pipeSize: "1/2 inch",
      initialReading: 0,
      inspector: "",
      installDate: "",
      serviceFee: fees.reconnectionFee,
      feeStatus: "Unpaid",
      status: "Pending",
      remarks: document.getElementById("reconRemarks").value.trim(),
      linkedCustomerId: null
    };

    try {
      const created = await createApplicationApi(newRecon);
      currentApps.unshift(created);
    } catch (err) {
      console.warn("Connection create API error, saving locally:", err.message);
      currentApps.unshift(newRecon);
    }

    saveLocalApps(currentApps);
    renderApplicationsTable();
    document.getElementById("reconnectionModal").classList.remove("open");
  });

  // Open New Application Modal
  document.getElementById("openNewAppBtn")?.addEventListener("click", async () => {
    document.getElementById("newApplicationForm")?.reset();
    await populateZoneSelect("newServiceZone", "", "-- Select Service Zone --");

    const fees = await getConnectionFeesFromSettings();
    const newFeeBox = document.getElementById("newConnFeeNoticeBox");
    if (newFeeBox) {
      newFeeBox.innerHTML = `Standard New Connection Fee: <strong>${fees.currencySymbol}${fees.newConnectionFee.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>`;
    }

    document.getElementById("newApplicationModal").classList.add("open");
  });

  document.getElementById("cancelNewAppModalBtn")?.addEventListener("click", () => {
    document.getElementById("newApplicationModal").classList.remove("open");
  });

  // Submit New Application Form
  document.getElementById("newApplicationForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const fees = await getConnectionFeesFromSettings();

    const newApp = {
      appNo: generateNextAppNo(currentApps),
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
      serviceFee: fees.newConnectionFee,
      feeStatus: "Unpaid",
      status: "Pending",
      remarks: document.getElementById("newAppRemarks").value.trim(),
      linkedCustomerId: null
    };

    try {
      const created = await createApplicationApi(newApp);
      currentApps.unshift(created);
    } catch (err) {
      console.warn("Connection create API error, saving locally:", err.message);
      currentApps.unshift(newApp);
    }

    saveLocalApps(currentApps);
    renderApplicationsTable();
    document.getElementById("newApplicationModal").classList.remove("open");
  });
});