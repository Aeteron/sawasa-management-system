const COMPLAINTS_STORAGE_KEY = "sawasaComplaintsTickets";

const defaultTickets = [
  {
    ticketNo: "CMP-2026-0002",
    createdAt: "Nov 13, 2026, 03:45 PM",
    category: "Low Water Pressure",
    severity: "high priority",
    reporterName: "May Ibana",
    contactPhone: "09616416541",
    address: "Purok-1 Poblacion",
    zone: "Zone A - Poblacion",
    issueDetails: "Low water pressure reported during peak morning hours.",
    assignedTeam: "Distribution Engineering",
    status: "Open"
  },
  {
    ticketNo: "CMP-2026-0001",
    createdAt: "Nov 12, 2026, 04:30 PM",
    category: "Water Leak Report",
    severity: "urgent priority",
    reporterName: "Move On",
    contactPhone: "09616416541",
    address: "9 Narra Lane",
    zone: "Zone B - San Isidro",
    issueDetails: "Service line leak near main gate valve; crew dispatched.",
    assignedTeam: "Maintenance Crew Alpha",
    status: "In Progress"
  },
  {
    ticketNo: "CMP-2026-0003",
    createdAt: "Nov 5, 2026, 10:10 PM",
    category: "Meter Issue",
    severity: "low priority",
    reporterName: "Hindi Ikaw",
    contactPhone: "09616416541",
    address: "Purok-1 Libertad",
    zone: "Zone C - Libertad",
    issueDetails: "Fogged meter glass replaced and verified.",
    assignedTeam: "Meter Servicing Unit",
    status: "Resolved"
  }
];

let selectedTicketStatus = "All";

function getTickets() {
  const saved = localStorage.getItem(COMPLAINTS_STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(COMPLAINTS_STORAGE_KEY, JSON.stringify(defaultTickets));
    return structuredClone(defaultTickets);
  }
  return JSON.parse(saved);
}

function saveTickets(list) {
  localStorage.setItem(COMPLAINTS_STORAGE_KEY, JSON.stringify(list));
}

function renderTicketsTable() {
  const tbody = document.getElementById("complaintsTableBody");
  const query = (document.getElementById("complaintSearchInput")?.value || "").trim().toLowerCase();
  const categoryFilter = document.getElementById("complaintCategoryFilter")?.value || "All";
  if (!tbody) return;

  const tickets = getTickets();

  const filtered = tickets.filter((t) => {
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
      const actualIndex = tickets.findIndex((item) => item.ticketNo === t.ticketNo);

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
  const tickets = getTickets();
  const ticket = tickets[index];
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

function getFormattedTimestamp() {
  return new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

document.addEventListener("DOMContentLoaded", () => {
  renderTicketsTable();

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
  document.getElementById("openLogComplaintBtn")?.addEventListener("click", () => {
    populateExistingCustomers();
    document.getElementById("logComplaintForm")?.reset();
    document.getElementById("logComplaintModal").classList.add("open");
  });

  document.getElementById("linkCustomerSelect")?.addEventListener("change", (e) => {
    const opt = e.target.options[e.target.selectedIndex];
    if (!e.target.value) return;
    document.getElementById("logReporterName").value = opt.dataset.name || "";
    document.getElementById("logContactPhone").value = opt.dataset.phone || "";
    document.getElementById("logAddressSite").value = opt.dataset.address || "";
  });

  document.getElementById("cancelLogModalBtn")?.addEventListener("click", () => {
    document.getElementById("logComplaintModal").classList.remove("open");
  });

  document.getElementById("logComplaintForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const tickets = getTickets();
    const nextNum = String(tickets.length + 1).padStart(4, "0");

    const newTicket = {
      ticketNo: `CMP-2026-${nextNum}`,
      createdAt: getFormattedTimestamp(),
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

    tickets.unshift(newTicket);
    saveTickets(tickets);
    renderTicketsTable();
    document.getElementById("logComplaintModal").classList.remove("open");
  });

  // Update Ticket Modal
  document.getElementById("cancelUpdateTicketBtn")?.addEventListener("click", () => {
    document.getElementById("updateTicketModal").classList.remove("open");
  });

  document.getElementById("updateTicketForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const tickets = getTickets();
    const idx = Number(document.getElementById("updateTicketIndex").value);
    if (!tickets[idx]) return;

    tickets[idx] = {
      ...tickets[idx],
      category: document.getElementById("updTicketCategory").value,
      severity: document.getElementById("updTicketSeverity").value,
      status: document.getElementById("updTicketStatus").value,
      assignedTeam: document.getElementById("updTicketTeam").value.trim(),
      issueDetails: document.getElementById("updTicketDetails").value.trim()
    };

    saveTickets(tickets);
    renderTicketsTable();
    document.getElementById("updateTicketModal").classList.remove("open");
  });
});