const STORAGE_KEY = "sawasaEmployees";
const EMP_ZONES_CACHE_KEY = "sawasaSystemZones";
const API_BASE = "http://localhost:5500/api/employees";
const EMP_ZONES_API = "http://localhost:5500/api/zones";

const defaultEmployees = [
  {
    id: null,
    staffId: "EMP-001",
    name: "Elena Navarro",
    role: "Admin",
    assignedStation: "Main Office",
    status: "Active",
    lastReset: "Initial"
  },
  {
    id: null,
    staffId: "EMP-002",
    name: "Marco Reyes",
    role: "Cashier",
    assignedStation: "Main Cashier Station",
    status: "Active",
    lastReset: "Initial"
  }
];

let selectedRole = "All";
let currentEmployees = [];

function fromDbRow(row) {
  return {
    id: row.id,
    staffId: row.employee_code,
    name: row.full_name,
    role: row.role,
    assignedStation: row.assigned_station || "",
    status: row.status || "Active",
    lastReset: row.last_reset || "Initial"
  };
}

function toDbPayload(emp) {
  return {
    employee_code: emp.staffId,
    full_name: emp.name,
    role: emp.role,
    assigned_station: emp.assignedStation || null,
    status: emp.status,
    last_reset: emp.lastReset || "Initial"
  };
}

function saveLocalCache(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

async function loadAssignmentSuggestions(currentValue = "") {
  const selectEl = document.getElementById("assignedStation");
  if (!selectEl) return;

  let zones = [];
  try {
    const res = await fetch(EMP_ZONES_API);
    if (res.ok) {
      zones = await res.json();
    }
  } catch (_) {
    zones = JSON.parse(localStorage.getItem(EMP_ZONES_CACHE_KEY) || "[]");
  }

  const zoneNames = (Array.isArray(zones) ? zones : [])
    .map((z) => z.zone_name)
    .filter(Boolean);

  const stationPresets = [
    "Main Office",
    "Main Cashier Station",
    "Field Operations Station",
    "All Zones"
  ];

  const options = [...new Set([...zoneNames, ...stationPresets])];
  if (currentValue && !options.includes(currentValue)) {
    options.unshift(currentValue);
  }

  selectEl.innerHTML =
    `<option value="">Unassigned</option>` +
    options.map((label) => `<option value="${label}">${label}</option>`).join("");

  selectEl.value = currentValue || "";
}

async function loadEmployees() {
  try {
    const res = await fetch(API_BASE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    currentEmployees = rows.map(fromDbRow);
    saveLocalCache(currentEmployees);
  } catch (err) {
    console.warn("API offline, using localStorage:", err.message);
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      saveLocalCache(defaultEmployees);
      currentEmployees = [...defaultEmployees];
    } else {
      currentEmployees = JSON.parse(saved);
    }
  }
  renderEmployees();
}

async function createEmployeeApi(emp) {
  const res = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toDbPayload(emp))
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbRow(await res.json());
}

async function updateEmployeeApi(id, fields) {
  if (!id) return null;
  const res = await fetch(`${API_BASE}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return fromDbRow(await res.json());
}

function renderEmployees() {
  const tbody = document.getElementById("employeeTableBody");
  const searchInput = document.getElementById("employeeSearch");
  if (!tbody) return;

  const query = (searchInput ? searchInput.value : "").trim().toLowerCase();

  const filtered = currentEmployees.filter((emp) => {
    const matchesRole =
      selectedRole === "All" ||
      emp.role.toLowerCase().includes(selectedRole.toLowerCase());

    const matchesSearch =
      !query ||
      emp.staffId.toLowerCase().includes(query) ||
      emp.name.toLowerCase().includes(query) ||
      emp.role.toLowerCase().includes(query) ||
      String(emp.assignedStation || "").toLowerCase().includes(query);

    return matchesRole && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No matching employee records found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((emp) => {
      const actualIndex = currentEmployees.findIndex((item) => item.staffId === emp.staffId);
      const isActive = emp.status === "Active";
      const badgeClass = isActive ? "active" : "inactive";
      const toggleLabel = isActive ? "Deactivate" : "Activate";

      return `
        <tr>
          <td>${emp.staffId}</td>
          <td>${emp.name}</td>
          <td>${emp.role}</td>
          <td>${emp.assignedStation || "—"}</td>
          <td><span class="badge ${badgeClass}">${emp.status}</span></td>
          <td>${emp.lastReset}</td>
          <td>
            <div class="action-group">
              <button type="button" class="btn-sm" onclick="editEmployee(${actualIndex})">Edit</button>
              <button type="button" class="btn-sm" onclick="resetPassword(${actualIndex})">Reset PW</button>
              <button type="button" class="btn-sm btn-deactivate" onclick="toggleStatus(${actualIndex})">${toggleLabel}</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

async function openModal(mode, index = null) {
  const modal = document.getElementById("employeeModal");
  const title = document.getElementById("modalTitle");
  const editingIndex = document.getElementById("editingIndex");
  const staffId = document.getElementById("staffId");
  const employeeName = document.getElementById("employeeName");
  const employeeRole = document.getElementById("employeeRole");
  const assignedStation = document.getElementById("assignedStation");
  const employeeStatus = document.getElementById("employeeStatus");

  if (mode === "edit" && index !== null) {
    const emp = currentEmployees[index];
    title.textContent = "Edit Employee";
    editingIndex.value = index;
    staffId.value = emp.staffId;
    employeeName.value = emp.name;
    employeeRole.value = emp.role;
    employeeStatus.value = emp.status;
    await loadAssignmentSuggestions(emp.assignedStation || "");
  } else {
    title.textContent = "Add Employee";
    editingIndex.value = "";
    document.getElementById("employeeForm").reset();
    employeeStatus.value = "Active";
    await loadAssignmentSuggestions("");
    if (assignedStation) assignedStation.value = "";
  }

  modal.classList.add("open");
}

function closeModal() {
  document.getElementById("employeeModal").classList.remove("open");
}

window.editEmployee = function (index) {
  openModal("edit", index);
};

window.resetPassword = function (index) {
  const emp = currentEmployees[index];
  if (!emp) return;

  document.getElementById("resetPwIndex").value = index;
  document.getElementById("adminResetPwSubtitle").textContent =
    `Set a new password for ${emp.name} (${emp.staffId}) — no current password required.`;
  document.getElementById("adminResetPwForm").reset();
  document.getElementById("adminResetPwError").textContent = "";
  document.getElementById("adminResetPwModal").classList.add("open");
};

function closeAdminResetPwModal() {
  document.getElementById("adminResetPwModal")?.classList.remove("open");
}

window.toggleStatus = async function (index) {
  const emp = currentEmployees[index];
  if (!emp) return;
  const nextStatus = emp.status === "Active" ? "Inactive" : "Active";
  emp.status = nextStatus;

  try {
    const updated = await updateEmployeeApi(emp.id, { status: nextStatus });
    if (updated) currentEmployees[index] = updated;
  } catch (err) {
    console.warn("Saved status toggle locally only:", err.message);
  }

  saveLocalCache(currentEmployees);
  renderEmployees();
};

document.addEventListener("DOMContentLoaded", () => {
  loadAssignmentSuggestions();
  loadEmployees();

  document.getElementById("openAddModalBtn")?.addEventListener("click", () => openModal("add"));
  document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
  document.getElementById("employeeSearch")?.addEventListener("input", renderEmployees);

  document.querySelectorAll("#roleTabs .role-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#roleTabs .role-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      selectedRole = tab.dataset.role;
      renderEmployees();
    });
  });

  document.getElementById("employeeForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const idxVal = document.getElementById("editingIndex").value;

    const record = {
      id: idxVal !== "" ? currentEmployees[Number(idxVal)].id : null,
      staffId: document.getElementById("staffId").value.trim(),
      name: document.getElementById("employeeName").value.trim(),
      role: document.getElementById("employeeRole").value,
      assignedStation: (document.getElementById("assignedStation")?.value || "").trim(),
      status: document.getElementById("employeeStatus").value,
      lastReset: idxVal !== "" ? currentEmployees[Number(idxVal)].lastReset : "Initial"
    };

    try {
      if (idxVal !== "") {
        const idx = Number(idxVal);
        const updated = await updateEmployeeApi(record.id, {
          full_name: record.name,
          role: record.role,
          assigned_station: record.assignedStation || null,
          status: record.status,
          last_reset: record.lastReset
        });
        currentEmployees[idx] = updated || record;
      } else {
        const created = await createEmployeeApi(record);
        currentEmployees.unshift(created);
      }
    } catch (err) {
      console.warn("API error, saving employee locally:", err.message);
      if (idxVal !== "") {
        currentEmployees[Number(idxVal)] = record;
      } else {
        currentEmployees.unshift(record);
      }
    }

    saveLocalCache(currentEmployees);
    renderEmployees();
    closeModal();
  });

  document.getElementById("closeAdminResetPwBtn")?.addEventListener("click", closeAdminResetPwModal);

  document.getElementById("adminResetPwForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const index = Number(document.getElementById("resetPwIndex").value);
    const emp = currentEmployees[index];
    if (!emp) return;

    const newPw = document.getElementById("adminNewPassword").value;
    const confirmPw = document.getElementById("adminConfirmPassword").value;
    const errEl = document.getElementById("adminResetPwError");

    if (newPw.length < 4) {
      errEl.textContent = "Password must be at least 4 characters.";
      return;
    }
    if (newPw !== confirmPw) {
      errEl.textContent = "Passwords do not match.";
      return;
    }

    const today = new Date().toISOString().split("T")[0];
    emp.lastReset = today;

    try {
      const updated = await updateEmployeeApi(emp.id, {
        password_hash: newPw,
        last_reset: today
      });
      if (updated) currentEmployees[index] = updated;
    } catch (err) {
      console.warn("Saved password reset locally only:", err.message);
    }

    saveLocalCache(currentEmployees);
    renderEmployees();
    closeAdminResetPwModal();
    alert(`Password updated for ${emp.name} (${today}).`);
  });
});