const CUSTOMERS_STORAGE_KEY = "sawasaCustomerDirectory";
const CUSTOMERS_API_BASE = "http://localhost:5500/api/customers";

let activeMemberId = null;
let activeDetailTab = "bills";
let currentMembers = [];

function fromDbCustomer(row) {
  const normalizedBills = Array.isArray(row.bills)
    ? row.bills.map((b) => ({
        ...b,
        total: Number(b.total ?? b.total_amount ?? b.balance ?? 0),
        balance: Number(b.balance ?? 0)
      }))
    : [];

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
    bills: normalizedBills,
    readings: Array.isArray(row.readings) ? row.readings : [],
    payments: Array.isArray(row.payments) ? row.payments : [],
    complaints: Array.isArray(row.complaints) ? row.complaints : []
  };
}

function toDbCustomerPayload(member) {
  return {
    account_id: member.accountId,
    first_name: member.firstName,
    last_name: member.lastName,
    address: member.address,
    zone: member.zone || null,
    classification: member.classification || "Residential",
    primary_contact: member.contact || null,
    email: member.email || null,
    meter_serial: member.meterSerial || null,
    pipe_size: member.pipeSize || null,
    initial_reading: Number(member.initialReading || 0),
    status: member.status || "Active",
    status_reason: member.statusReason || null,
    total_due: Number(member.totalDue || 0)
  };
}


function splitFullName(fullName) {
  const clean = String(fullName || "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] || "Customer", lastName: "—" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" ")
  };
}

function formatFullName(member) {
  const first = (member.firstName || "").trim();
  const last = (member.lastName || "").trim();
  if (!last || last === "—") return first;
  return `${first} ${last}`.trim();
}

function saveLocalMembers(list) {
  localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(list));
}

function getLocalMembers() {
  const saved = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

async function loadMembers() {
  try {
    const res = await fetch(CUSTOMERS_API_BASE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    currentMembers = rows.map(fromDbCustomer);
    saveLocalMembers(currentMembers);
  } catch (err) {
    console.warn("Customers API offline, using localStorage cache:", err.message);
    currentMembers = getLocalMembers();
  }
  renderMembersTable();
}

async function createCustomerApi(member) {
  const res = await fetch(CUSTOMERS_API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbCustomerPayload(member))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbCustomer(await res.json());
}

async function updateCustomerApi(id, payload) {
  if (!id) return null;
  const res = await fetch(`${CUSTOMERS_API_BASE}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbCustomer(await res.json());
}

function updateMemberStats(members) {
  const total = members.length;
  const active = members.filter((m) => m.status === "Active").length;
  const disconnected = members.filter((m) => m.status === "Disconnected").length;
  const inactive = members.filter((m) => m.status === "Inactive").length;

  document.getElementById("statTotalMembers").textContent = total;
  document.getElementById("statActiveMembers").textContent = active;
  document.getElementById("statDisconnectedMembers").textContent = disconnected;
  document.getElementById("statInactiveMembers").textContent = inactive;
}

function renderMembersTable() {
  const tbody = document.getElementById("memberTableBody");
  const query = (document.getElementById("memberSearchInput")?.value || "").trim().toLowerCase();
  const statusFilter = document.getElementById("memberStatusFilter")?.value || "All";
  if (!tbody) return;

  updateMemberStats(currentMembers);

  const filtered = currentMembers.filter((m) => {
    const matchesStatus = statusFilter === "All" || m.status === statusFilter;
    const matchesSearch =
      !query ||
      m.accountId.toLowerCase().includes(query) ||
      m.firstName.toLowerCase().includes(query) ||
      m.lastName.toLowerCase().includes(query) ||
      m.address.toLowerCase().includes(query) ||
      m.contact.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No matching customer accounts found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((m) => {
      let statusClass = "status-text-active";
      if (m.status === "Inactive") statusClass = "status-text-inactive";
      if (m.status === "Disconnected") statusClass = "status-text-disconnected";

      return `
        <tr onclick="openMemberDetail('${m.accountId}')">
          <td class="mono-code">${m.accountId}</td>
          <td>${m.firstName}</td>
          <td>${m.lastName}</td>
          <td>${m.address}</td>
          <td>${m.contact}</td>
          <td>
            <div class="status-cell-wrap">
              <span class="${statusClass}">${m.status}</span>
              <button
                type="button"
                class="btn-edit-customer"
                onclick="event.stopPropagation(); openEditCustomerModal('${m.accountId}')"
              >✎ Edit</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function updateDetailTabCounts(member) {
  const billsCount = (member.bills || []).length;
  const readingsCount = (member.readings || []).length;
  const paymentsCount = (member.payments || []).length;
  const complaintsCount = (member.complaints || []).length;

  document.getElementById("tabBills").textContent = `Bills (${billsCount})`;
  document.getElementById("tabReadings").textContent = `Meter Readings (${readingsCount})`;
  document.getElementById("tabPayments").textContent = `Payments (${paymentsCount})`;
  document.getElementById("tabComplaints").textContent = `Complaints (${complaintsCount})`;
}

function renderDetailTabRecords(member) {
  const thead = document.getElementById("detailRecordsHead");
  const tbody = document.getElementById("detailRecordsBody");
  if (!thead || !tbody || !member) return;

  if (activeDetailTab === "bills") {
    thead.innerHTML = `
      <tr>
        <th>Bill No.</th>
        <th>Period</th>
        <th>Usage</th>
        <th>Total</th>
        <th>Balance</th>
        <th>Status</th>
      </tr>
    `;
    const rows = member.bills || [];
    tbody.innerHTML = rows.length
      ? rows.map((b) => {
          const originalTotal = Number(b.total ?? b.total_amount ?? b.balance ?? 0);
          const currentBalance = Number(b.balance ?? 0);
          return `
            <tr>
              <td class="mono-code">${b.billNo || b.bill_no || ""}</td>
              <td>${b.period || ""}</td>
              <td>${b.usage || ""}</td>
              <td>₱${originalTotal.toFixed(2)}</td>
              <td><strong>₱${currentBalance.toFixed(2)}</strong></td>
              <td>${b.status || ""}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:1.25rem;">No bills recorded for this account.</td></tr>`;
    return;
  }

  if (activeDetailTab === "readings") {
    thead.innerHTML = `
      <tr>
        <th>Reading Date</th>
        <th>Period</th>
        <th>Previous</th>
        <th>Current</th>
        <th>Consumption</th>
      </tr>
    `;
    const rows = member.readings || [];
    tbody.innerHTML = rows.length
      ? rows.map((r) => `
          <tr>
            <td>${r.date || ""}</td>
            <td>${r.period || ""}</td>
            <td>${r.previous ?? 0}</td>
            <td>${r.current ?? 0}</td>
            <td>${r.consumption || ""}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:1.25rem;">No meter readings recorded for this account.</td></tr>`;
    return;
  }

  if (activeDetailTab === "payments") {
    thead.innerHTML = `
      <tr>
        <th>Receipt No.</th>
        <th>Date</th>
        <th>Bill No.</th>
        <th>Amount Paid</th>
        <th>Method</th>
      </tr>
    `;
    const rows = member.payments || [];
    tbody.innerHTML = rows.length
      ? rows.map((p) => `
          <tr>
            <td class="mono-code">${p.receiptNo || ""}</td>
            <td>${p.date || ""}</td>
            <td class="mono-code">${p.billNo || ""}</td>
            <td>₱${Number(p.amount || 0).toFixed(2)}</td>
            <td>${p.method || ""}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:1.25rem;">No payments recorded for this account.</td></tr>`;
    return;
  }

  thead.innerHTML = `
    <tr>
      <th>Ticket No.</th>
      <th>Category</th>
      <th>Date</th>
      <th>Status</th>
    </tr>
  `;
  const rows = member.complaints || [];
  tbody.innerHTML = rows.length
    ? rows.map((c) => `
        <tr>
          <td class="mono-code">${c.ticketNo || ""}</td>
          <td>${c.category || ""}</td>
          <td>${c.date || ""}</td>
          <td>${c.status || ""}</td>
        </tr>
      `).join("")
    : `<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:1.25rem;">No complaints recorded for this account.</td></tr>`;
}

function renderMemberDetailView() {
  const member = currentMembers.find((m) => m.accountId === activeMemberId);
  if (!member) return;

  document.getElementById("memberListView").style.display = "none";
  document.getElementById("memberDetailView").style.display = "block";
  document.getElementById("customerBreadcrumb").textContent = `Customer Service/Customer Management/${member.accountId}`;

  document.getElementById("selectedMemberFullName").textContent = formatFullName(member);

  const pill = document.getElementById("selectedStatusPill");
  const statusLower = (member.status || "Active").toLowerCase();
  pill.textContent = `● ${statusLower}`;
  pill.className = "detail-status-pill";
  if (statusLower !== "active") {
    pill.classList.add(statusLower);
  }

  const metaParts = [
    member.accountId,
    member.meterSerial || "No Meter",
    member.zone || "Unassigned Zone"
  ];
  document.getElementById("selectedMemberMeta").textContent = metaParts.join(" · ");
  document.getElementById("selectedMemberAddress").textContent = member.address || "";

  const reasonEl = document.getElementById("selectedMemberReason");
  if (member.statusReason) {
    reasonEl.textContent = `Status Note: ${member.statusReason}`;
    reasonEl.style.display = "block";
  } else {
    reasonEl.textContent = "";
    reasonEl.style.display = "none";
  }

  updateDetailTabCounts(member);
  renderDetailTabRecords(member);
}

window.openMemberDetail = async function (accountId) {
  activeMemberId = accountId;
  activeDetailTab = "bills";
  document.querySelectorAll("#customerDetailTabs .detail-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === "bills");
  });
  renderMemberDetailView();

  const member = currentMembers.find((m) => m.accountId === accountId);
  if (!member) return;

  try {
    const res = await fetch(`${CUSTOMERS_API_BASE}/${encodeURIComponent(accountId)}/records`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const records = await res.json();

    member.bills = Array.isArray(records.bills) ? records.bills : [];
    member.readings = Array.isArray(records.readings) ? records.readings : [];
    member.payments = Array.isArray(records.payments) ? records.payments : [];
    member.complaints = Array.isArray(records.complaints) ? records.complaints : [];

    saveLocalMembers(currentMembers);
    if (activeMemberId === accountId) {
      renderMemberDetailView();
    }
  } catch (err) {
    console.warn("Could not load customer sub-records:", err.message);
  }
};

function closeMemberDetailView() {
  activeMemberId = null;
  document.getElementById("memberDetailView").style.display = "none";
  document.getElementById("memberListView").style.display = "block";
  document.getElementById("customerBreadcrumb").textContent = "Customer Service/Customer Management";
  renderMembersTable();
}

window.openEditCustomerModal = async function (accountId) {
  const member = currentMembers.find((m) => m.accountId === accountId);
  if (!member) return;

  document.getElementById("editCustomerModalTitle").textContent = `Update Customer (${member.accountId})`;
  document.getElementById("editCustomerAccountId").value = member.accountId;
  document.getElementById("editCustomerDbId").value = member.id ?? "";
  document.getElementById("editAccountName").value = formatFullName(member);
  document.getElementById("editAddress").value = member.address || "";
  await populateZoneSelect("editZone", member.zone || "", "-- Select Zone --");
  document.getElementById("editClassification").value = member.classification || "Residential";
  document.getElementById("editPhone").value = member.contact || "";
  document.getElementById("editMeterNumber").value = member.meterSerial || "";
  document.getElementById("editConnectionStatus").value = member.status || "Active";
  document.getElementById("editStatusReason").value = member.statusReason || "";

  document.getElementById("editCustomerModal").classList.add("open");
};

function closeEditCustomerModal() {
  document.getElementById("editCustomerModal").classList.remove("open");
}

async function openRegisterModal() {
  document.getElementById("registerCustomerForm")?.reset();
  document.getElementById("regInitialReading").value = 0;
  await populateZoneSelect("regZone", "", "-- Select Service Zone --");
  document.getElementById("registerCustomerModal").classList.add("open");
}

function closeRegisterModal() {
  document.getElementById("registerCustomerModal").classList.remove("open");
}

document.addEventListener("DOMContentLoaded", () => {
  loadMembers();

  document.getElementById("memberSearchInput")?.addEventListener("input", renderMembersTable);
  document.getElementById("memberStatusFilter")?.addEventListener("change", renderMembersTable);

  document.getElementById("openRegisterBtn")?.addEventListener("click", openRegisterModal);
  document.getElementById("cancelRegisterBtn")?.addEventListener("click", closeRegisterModal);

  document.getElementById("backToMembersBtn")?.addEventListener("click", closeMemberDetailView);

  document.getElementById("detailEditCustomerBtn")?.addEventListener("click", () => {
    if (activeMemberId) openEditCustomerModal(activeMemberId);
  });

  document.getElementById("closeEditModalBtn")?.addEventListener("click", closeEditCustomerModal);
  document.getElementById("cancelEditCustomerBtn")?.addEventListener("click", closeEditCustomerModal);

  document.querySelectorAll("#customerDetailTabs .detail-tab-btn").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      activeDetailTab = tabBtn.dataset.tab;
      document.querySelectorAll("#customerDetailTabs .detail-tab-btn").forEach((b) => {
        b.classList.toggle("active", b === tabBtn);
      });
      const member = currentMembers.find((m) => m.accountId === activeMemberId);
      if (member) renderDetailTabRecords(member);
    });
  });

  document.getElementById("editCustomerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const accountId = document.getElementById("editCustomerAccountId").value;
    const dbId = document.getElementById("editCustomerDbId").value;
    const idx = currentMembers.findIndex((m) => m.accountId === accountId);
    if (idx === -1) return;

    const existing = currentMembers[idx];
    const { firstName, lastName } = splitFullName(document.getElementById("editAccountName").value);

    const updatedMember = {
      ...existing,
      firstName,
      lastName,
      address: document.getElementById("editAddress").value.trim(),
      zone: document.getElementById("editZone").value.trim(),
      classification: document.getElementById("editClassification").value,
      contact: document.getElementById("editPhone").value.trim(),
      meterSerial: document.getElementById("editMeterNumber").value.trim(),
      status: document.getElementById("editConnectionStatus").value,
      statusReason: document.getElementById("editStatusReason").value.trim()
    };

    try {
      if (dbId) {
        const saved = await updateCustomerApi(dbId, toDbCustomerPayload(updatedMember));
        currentMembers[idx] = {
          ...saved,
          bills: existing.bills,
          readings: existing.readings,
          payments: existing.payments,
          complaints: existing.complaints
        };
      } else {
        currentMembers[idx] = updatedMember;
      }
    } catch (err) {
      console.warn("Customer update API error, saving locally:", err.message);
      currentMembers[idx] = updatedMember;
    }

    saveLocalMembers(currentMembers);
    renderMembersTable();
    if (activeMemberId === accountId) {
      renderMemberDetailView();
    }
    closeEditCustomerModal();
  });

  document.getElementById("registerCustomerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const { firstName, lastName } = splitFullName(document.getElementById("regFullName").value);
    const randomFour = Math.floor(1000 + Math.random() * 9000);
    const generatedId = `LWD-2026-${randomFour}`;

    const newCustomer = {
      accountId: generatedId,
      firstName,
      lastName,
      address: document.getElementById("regAddress").value.trim(),
      zone: document.getElementById("regZone").value.trim(),
      classification: document.getElementById("regClassification").value,
      contact: document.getElementById("regPhone").value.trim(),
      email: document.getElementById("regEmail").value.trim(),
      meterSerial: document.getElementById("regMeterSerial").value.trim(),
      pipeSize: document.getElementById("regPipeSize").value.trim(),
      initialReading: Number(document.getElementById("regInitialReading").value || 0),
      status: "Active",
      statusReason: "",
      totalDue: 0,
      bills: [],
      readings: [],
      payments: [],
      complaints: []
    };

    try {
      const created = await createCustomerApi(newCustomer);
      currentMembers.unshift(created);
    } catch (err) {
      console.warn("Customers API error, saving locally:", err.message);
      currentMembers.unshift(newCustomer);
    }

    saveLocalMembers(currentMembers);
    renderMembersTable();
    closeRegisterModal();
    alert(`Customer registered with Account ID: ${generatedId}`);
  });
});