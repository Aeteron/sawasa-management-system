const CUSTOMERS_STORAGE_KEY = "sawasaCustomerDirectory";

const sampleInvoices = [
  { invoiceNo: "ADHAFN-DJAJH-FHAFJH", amount: 5000, status: "Due in 7D", dueDate: "Nov, 19, 2026" },
  { invoiceNo: "FDHAHD-DJAHD-KGAJKD", amount: 9500, status: "Paid", dueDate: "Oct, 19, 2026" },
  { invoiceNo: "FDHAHD-DJAHD-KGAJKD", amount: 9500, status: "Paid", dueDate: "Sep, 19, 2026" },
  { invoiceNo: "FDHAHD-DJAHD-KGAJKD", amount: 9500, status: "Paid", dueDate: "Aug, 19, 2026" },
  { invoiceNo: "FDHAHD-DJAHD-KGAJKD", amount: 9500, status: "Paid", dueDate: "July, 19, 2026" },
  { invoiceNo: "FDHAHD-DJAHD-KGAJKD", amount: 9500, status: "Paid", dueDate: "Jun, 19, 2026" }
];

const defaultMembers = [
  { accountId: "4410", firstName: "May", lastName: "Ibana", address: "Purok-1 Sawa na siya", contact: "09616416541", status: "Active", totalDue: 5000, invoices: sampleInvoices },
  { accountId: "5456", firstName: "Hindi", lastName: "Ikaw", address: "Purok-1 standby lang", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "1265", firstName: "Move", lastName: "On", address: "Purok-1 laging pangalawa", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "8455", firstName: "Pero", lastName: "Ikawbamahalniya?", address: "Purok-1 Di pinili", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "1984", firstName: "never", lastName: "Priority", address: "Purok-1 second option", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "7998", firstName: "Reserve", lastName: "Lang", address: "Purok-1 backburner", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "5659", firstName: "Hindi", lastName: "Pinansin", address: "Purok-1 Iniwan", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "9842", firstName: "Hindi", lastName: "Sineryoso", address: "Purok-1 Rebound", contact: "09616416541", status: "Active", totalDue: 0, invoices: sampleInvoices.slice(1) },
  { accountId: "2948", firstName: "trial", lastName: "Card", address: "Purok-1 Hindi inibig", contact: "09616416541", status: "Inactive", totalDue: 0, invoices: [] },
  { accountId: "3449", firstName: "Study", lastName: "First", address: "Purok-1 Iniwan", contact: "09616416541", status: "Inactive", totalDue: 0, invoices: [] }
];

let activeMemberId = null;

function getMembers() {
  const saved = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(defaultMembers));
    return structuredClone(defaultMembers);
  }
  return JSON.parse(saved);
}

function saveMembers(list) {
  localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(list));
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

  const members = getMembers();
  updateMemberStats(members);

  const filtered = members.filter((m) => {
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
          <td>${m.accountId}</td>
          <td>${m.firstName}</td>
          <td>${m.lastName}</td>
          <td>${m.address}</td>
          <td>${m.contact}</td>
          <td><span class="${statusClass}">${m.status}</span></td>
        </tr>
      `;
    })
    .join("");
}

window.openMemberDetail = function (accountId) {
  activeMemberId = accountId;
  const members = getMembers();
  const member = members.find((m) => m.accountId === accountId);
  if (!member) return;

  document.getElementById("memberListView").style.display = "none";
  document.getElementById("memberDetailView").style.display = "block";
  document.getElementById("customerBreadcrumb").textContent = "Members Dashboard";

  document.getElementById("selectedMemberFullName").textContent = `${member.firstName} ${member.lastName}`.trim();
  document.getElementById("selectedTotalDue").textContent = `₱ ${Number(member.totalDue || 0).toLocaleString("en-PH")}`;

  const duePill = document.getElementById("selectedDuePill");
  if (duePill) {
    duePill.textContent = Number(member.totalDue || 0) > 0 ? "Pending" : "Cleared";
  }

  const statusEl = document.getElementById("selectedMemberStatus");
  statusEl.textContent = member.status;
  statusEl.style.color = member.status === "Active" ? "#16a34a" : "#dc2626";

  renderMemberInvoices();
};

function renderMemberInvoices() {
  const tbody = document.getElementById("memberInvoicesBody");
  const invQuery = (document.getElementById("invoiceSearchInput")?.value || "").trim().toLowerCase();
  if (!tbody || !activeMemberId) return;

  const member = getMembers().find((m) => m.accountId === activeMemberId);
  const invoices = (member?.invoices || []).filter(
    (inv) => !invQuery || inv.invoiceNo.toLowerCase().includes(invQuery) || inv.dueDate.toLowerCase().includes(invQuery)
  );

  if (invoices.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; color: var(--muted); padding: 1.25rem;">
          No billing invoices recorded for this account.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = invoices
    .map((inv) => {
      const isPaid = inv.status.toLowerCase() === "paid";
      const badgeHtml = isPaid
        ? `<span class="inv-badge-paid">✓ ${inv.status}</span>`
        : `<span class="inv-badge-due">! ${inv.status}</span>`;

      return `
        <tr>
          <td>${inv.invoiceNo}</td>
          <td>₱ ${Number(inv.amount).toLocaleString("en-PH")}</td>
          <td>${badgeHtml}</td>
          <td>${inv.dueDate}</td>
        </tr>
      `;
    })
    .join("");
}

function openRegisterModal() {
  document.getElementById("registerCustomerForm")?.reset();
  document.getElementById("regInitialReading").value = 0;
  document.getElementById("registerCustomerModal").classList.add("open");
}

function closeRegisterModal() {
  document.getElementById("registerCustomerModal").classList.remove("open");
}

document.addEventListener("DOMContentLoaded", () => {
  renderMembersTable();

  document.getElementById("memberSearchInput")?.addEventListener("input", renderMembersTable);
  document.getElementById("memberStatusFilter")?.addEventListener("change", renderMembersTable);
  document.getElementById("invoiceSearchInput")?.addEventListener("input", renderMemberInvoices);

  document.getElementById("openRegisterBtn")?.addEventListener("click", openRegisterModal);
  document.getElementById("openRegisterFromDetailBtn")?.addEventListener("click", openRegisterModal);
  document.getElementById("cancelRegisterBtn")?.addEventListener("click", closeRegisterModal);

  document.getElementById("backToMembersBtn")?.addEventListener("click", () => {
    activeMemberId = null;
    document.getElementById("memberDetailView").style.display = "none";
    document.getElementById("memberListView").style.display = "block";
    document.getElementById("customerBreadcrumb").textContent = "Customer Service/Customer Management";
    renderMembersTable();
  });

  document.getElementById("registerCustomerForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const members = getMembers();

    const fullName = document.getElementById("regFullName").value.trim();
    const parts = fullName.split(/\s+/);
    const firstName = parts[0] || fullName;
    const lastName = parts.slice(1).join(" ") || "—";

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
      totalDue: 0,
      invoices: []
    };

    members.unshift(newCustomer);
    saveMembers(members);
    renderMembersTable();
    closeRegisterModal();
    alert(`Customer registered with Account ID: ${generatedId}`);
  });
});