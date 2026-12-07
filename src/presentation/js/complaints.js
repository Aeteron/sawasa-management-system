const COMPLAINTS_STORAGE_KEY = "sawasaComplaintsTickets";
const COMPLAINTS_API_BASE = "http://localhost:5500/api/complaints";

let selectedTicketStatus = "All";
let currentTickets = [];
let selectedComplaintAccountId = null;

function formatTimestamp(val) {
  const dateObj = val ? new Date(val) : new Date();
  if (Number.isNaN(dateObj.getTime())) return String(val || "");
  return dateObj.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function fromDbTicket(row) {
  return {
    id: row.id,
    ticketNo: row.ticket_no,
    accountId: row.account_id || null,
    createdAt: formatTimestamp(row.created_at),
    category: row.category,
    severity: row.severity,
    reporterName: row.reporter_name,
    contactPhone: row.contact_phone || "",
    address: row.address || "",
    zone: row.zone || "",
    issueDetails: row.issue_details,
    assignedTeam: row.assigned_team || "",
    status: row.status || "Open"
  };
}

function toDbTicketPayload(ticket) {
  return {
    ticket_no: ticket.ticketNo,
    account_id: ticket.accountId || null,
    category: ticket.category,
    severity: ticket.severity,
    reporter_name: ticket.reporterName,
    contact_phone: ticket.contactPhone || null,
    address: ticket.address || null,
    zone: ticket.zone || null,
    issue_details: ticket.issueDetails,
    assigned_team: ticket.assignedTeam || null,
    status: ticket.status || "Open"
  };
}

function saveLocalTickets(list) {
  localStorage.setItem(COMPLAINTS_STORAGE_KEY, JSON.stringify(list));
}

function getLocalTickets() {
  const saved = localStorage.getItem(COMPLAINTS_STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

async function loadTickets() {
  try {
    const res = await fetch(COMPLAINTS_API_BASE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    currentTickets = rows.map(fromDbTicket);
    saveLocalTickets(currentTickets);
  } catch (err) {
    console.warn("Complaints API offline, using localStorage cache:", err.message);
    currentTickets = getLocalTickets();
  }
  renderTicketsTable();
}

async function createTicketApi(ticket) {
  const res = await fetch(COMPLAINTS_API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbTicketPayload(ticket))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbTicket(await res.json());
}

async function updateTicketApi(id, ticket) {
  if (!id) return null;
  const res = await fetch(`${COMPLAINTS_API_BASE}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbTicketPayload(ticket))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbTicket(await res.json());
}

function renderTicketsTable() {
  const tbody = document.getElementById("complaintsTableBody");
  const query = (document.getElementById("complaintSearchInput")?.value || "").trim().toLowerCase();
  const categoryFilter = document.getElementById("complaintCategoryFilter")?.value || "All";
  if (!tbody) return;

  const filtered = currentTickets.filter((t) => {
    const matchesStatus = selectedTicketStatus === "All" || t.status === selectedTicketStatus;
    const matchesCategory = categoryFilter === "All" || t.category === categoryFilter;
    const matchesSearch =
      !query ||
      t.ticketNo.toLowerCase().includes(query) ||
      t.reporterName.toLowerCase().includes(query) ||
      t.zone.toLowerCase().includes(query) ||
      t.issueDetails.toLowerCase().includes(query) ||
      t.assignedTeam.toLowerCase().includes(query);

    return matchesStatus && matchesCategory && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No complaint or inquiry tickets found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((t) => {
      const actualIndex = currentTickets.findIndex((item) => item.ticketNo === t.ticketNo);

      let badgeHtml = `<span class="ticket-status-badge st-open">⚠ Open</span>`;
      if (t.status === "In Progress") {
        badgeHtml = `<span class="ticket-status-badge st-progress">⚠ In progress</span>`;
      } else if (t.status === "Resolved") {
        badgeHtml = `<span class="ticket-status-badge st-resolved">✓ Resolved</span>`;
      } else if (t.status === "Closed") {
        badgeHtml = `<span class="ticket-status-badge st-closed">Closed</span>`;
      }

      return `
        <tr>
          <td>
            <div class="cell-strong">${t.ticketNo}</div>
            <div class="cell-sub">${t.createdAt}</div>
          </td>
          <td>
            <div class="cell-strong">${t.category}</div>
            <div class="cell-sub">${t.severity}</div>
          </td>
          <td>
            <div class="cell-strong">${t.reporterName}</div>
            <div class="cell-sub">${t.zone} · ${t.address}</div>
          </td>
          <td>${t.issueDetails}</td>
          <td style="text-align: center;"><strong>${t.assignedTeam}</strong></td>
          <td>${badgeHtml}</td>
          <td>
            <button type="button" class="btn-update-ticket" onclick="openUpdateTicketModal(${actualIndex})">
              <span>✎</span>
              <span>Update/Resolved</span>
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function populateExistingCustomers() {
  const select = document.getElementById("linkCustomerSelect");
  if (!select) return;

  const members = JSON.parse(localStorage.getItem("sawasaCustomerDirectory") || "[]");
  select.innerHTML =
    `<option value="">-- Walk-in / Non-registered Reporter --</option>` +
    members
      .map(
        (m) =>
          `<option value="${m.accountId}" data-name="${m.firstName} ${m.lastName}" data-phone="${m.contact || ""}" data-address="${m.address || ""}">
            ${m.accountId} - ${m.firstName} ${m.lastName}
          </option>`
      )
      .join("");
}

window.openUpdateTicketModal = function (index) {
  const ticket = currentTickets[index];
  if (!ticket) return;

  document.getElementById("updateTicketIndex").value = index;
  document.getElementById("updateTicketTitle").textContent = `Update Ticket (${ticket.ticketNo})`;
  document.getElementById("updateTicketSubtitle").textContent = `${ticket.category} · ${ticket.reporterName}`;

  document.getElementById("updTicketCategory").value = ticket.category;
  document.getElementById("updTicketSeverity").value = ticket.severity;
  document.getElementById("updTicketStatus").value = ticket.status;
  document.getElementById("updTicketTeam").value = ticket.assignedTeam;
  document.getElementById("updTicketDetails").value = ticket.issueDetails;

  document.getElementById("updateTicketModal").classList.add("open");
};

document.addEventListener("DOMContentLoaded", () => {
  loadTickets();

  document.getElementById("complaintSearchInput")?.addEventListener("input", renderTicketsTable);
  document.getElementById("complaintCategoryFilter")?.addEventListener("change", renderTicketsTable);

  document.querySelectorAll("#complaintStatusTabs .status-pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#complaintStatusTabs .status-pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedTicketStatus = btn.dataset.status;
      renderTicketsTable();
    });
  });

  // Log Complaint Modal
  document.getElementById("openLogComplaintBtn")?.addEventListener("click", async () => {
    populateExistingCustomers();
    selectedComplaintAccountId = null;
    document.getElementById("logComplaintForm")?.reset();
    await populateZoneSelect("logZoneSelect", "", "-- Select Zone --");
    document.getElementById("logComplaintModal").classList.add("open");
  });

  document.getElementById("linkCustomerSelect")?.addEventListener("change", (e) => {
    selectedComplaintAccountId = e.target.value || null;
    const opt = e.target.options[e.target.selectedIndex];
    if (!e.target.value) return;
    document.getElementById("logReporterName").value = opt.dataset.name || "";
    document.getElementById("logContactPhone").value = opt.dataset.phone || "";
    document.getElementById("logAddressSite").value = opt.dataset.address || "";
  });

  document.getElementById("cancelLogModalBtn")?.addEventListener("click", () => {
    document.getElementById("logComplaintModal").classList.remove("open");
  });

  document.getElementById("logComplaintForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nextNum = String(currentTickets.length + 1).padStart(4, "0");

    const newTicket = {
      id: null,
      ticketNo: `CMP-2026-${nextNum}`,
      accountId: selectedComplaintAccountId || null,
      createdAt: formatTimestamp(new Date()),
      category: document.getElementById("logCategorySelect").value,
      severity: document.getElementById("logSeveritySelect").value,
      reporterName: document.getElementById("logReporterName").value.trim(),
      contactPhone: document.getElementById("logContactPhone").value.trim(),
      address: document.getElementById("logAddressSite").value.trim(),
      zone: document.getElementById("logZoneSelect").value,
      issueDetails: document.getElementById("logLeakDetails").value.trim(),
      assignedTeam: document.getElementById("logDispatchTeam").value.trim(),
      status: "Open"
    };

    try {
      const created = await createTicketApi(newTicket);
      currentTickets.unshift(created);
    } catch (err) {
      console.warn("Complaints create API error, saving locally:", err.message);
      currentTickets.unshift(newTicket);
    }

    saveLocalTickets(currentTickets);
    renderTicketsTable();
    document.getElementById("logComplaintModal").classList.remove("open");
  });

  // Update Ticket Modal
  document.getElementById("cancelUpdateTicketBtn")?.addEventListener("click", () => {
    document.getElementById("updateTicketModal").classList.remove("open");
  });

  document.getElementById("updateTicketForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const idx = Number(document.getElementById("updateTicketIndex").value);
    const existing = currentTickets[idx];
    if (!existing) return;

    const updatedTicket = {
      ...existing,
      category: document.getElementById("updTicketCategory").value,
      severity: document.getElementById("updTicketSeverity").value,
      status: document.getElementById("updTicketStatus").value,
      assignedTeam: document.getElementById("updTicketTeam").value.trim(),
      issueDetails: document.getElementById("updTicketDetails").value.trim()
    };

    try {
      if (updatedTicket.id) {
        const saved = await updateTicketApi(updatedTicket.id, updatedTicket);
        currentTickets[idx] = saved || updatedTicket;
      } else {
        currentTickets[idx] = updatedTicket;
      }
    } catch (err) {
      console.warn("Complaints update API error, saving locally:", err.message);
      currentTickets[idx] = updatedTicket;
    }

    saveLocalTickets(currentTickets);
    renderTicketsTable();
    document.getElementById("updateTicketModal").classList.remove("open");
  });
});