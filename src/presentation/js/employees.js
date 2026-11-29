const STORAGE_KEY = "sawasaEmployees";

const defaultEmployees = [
  {
    staffId: "EMP-001",
    name: "Elena Navarro",
    role: "Admin",
    status: "Active",
    lastReset: "Initial"
  },
  {
    staffId: "EMP-002",
    name: "Marco Reyes",
    role: "Cashier",
    status: "Active",
    lastReset: "Initial"
  }
];

let selectedRole = "All";

function getEmployees() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultEmployees));
    return [...defaultEmployees];
  }
  return JSON.parse(saved);
}

function saveEmployees(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function renderEmployees() {
  const tbody = document.getElementById("employeeTableBody");
  const searchInput = document.getElementById("employeeSearch");
  if (!tbody) return;

  const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
  const employees = getEmployees();

  const filtered = employees.filter((emp) => {
    const matchesRole =
      selectedRole === "All" ||
      emp.role.toLowerCase().includes(selectedRole.toLowerCase());

    const matchesSearch =
      !query ||
      emp.staffId.toLowerCase().includes(query) ||
      emp.name.toLowerCase().includes(query) ||
      emp.role.toLowerCase().includes(query);

    return matchesRole && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No matching employee records found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((emp) => {
      const actualIndex = employees.findIndex((item) => item.staffId === emp.staffId);
      const isActive = emp.status === "Active";
      const badgeClass = isActive ? "active" : "inactive";
      const toggleLabel = isActive ? "Deactivate" : "Activate";

      return `
        <tr>
          <td>${emp.staffId}</td>
          <td>${emp.name}</td>
          <td>${emp.role}</td>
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

function openModal(mode, index = null) {
  const modal = document.getElementById("employeeModal");
  const title = document.getElementById("modalTitle");
  const editingIndex = document.getElementById("editingIndex");
  const staffId = document.getElementById("staffId");
  const employeeName = document.getElementById("employeeName");
  const employeeRole = document.getElementById("employeeRole");
  const employeeStatus = document.getElementById("employeeStatus");

  if (mode === "edit" && index !== null) {
    const emp = getEmployees()[index];
    title.textContent = "Edit Employee";
    editingIndex.value = index;
    staffId.value = emp.staffId;
    employeeName.value = emp.name;
    employeeRole.value = emp.role;
    employeeStatus.value = emp.status;
  } else {
    title.textContent = "Add Employee";
    editingIndex.value = "";
    document.getElementById("employeeForm").reset();
    employeeStatus.value = "Active";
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
  const employees = getEmployees();
  const today = new Date().toISOString().split("T")[0];
  employees[index].lastReset = today;
  saveEmployees(employees);
  renderEmployees();
  alert(`Password reset recorded for ${employees[index].name} (${today}).`);
};

window.toggleStatus = function (index) {
  const employees = getEmployees();
  employees[index].status = employees[index].status === "Active" ? "Inactive" : "Active";
  saveEmployees(employees);
  renderEmployees();
};

document.addEventListener("DOMContentLoaded", () => {
  renderEmployees();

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

  document.getElementById("employeeForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const employees = getEmployees();
    const idx = document.getElementById("editingIndex").value;

    const record = {
      staffId: document.getElementById("staffId").value.trim(),
      name: document.getElementById("employeeName").value.trim(),
      role: document.getElementById("employeeRole").value,
      status: document.getElementById("employeeStatus").value,
      lastReset: idx !== "" ? employees[Number(idx)].lastReset : "Initial"
    };

    if (idx !== "") {
      employees[Number(idx)] = record;
    } else {
      employees.push(record);
    }

    saveEmployees(employees);
    renderEmployees();
    closeModal();
  });
});