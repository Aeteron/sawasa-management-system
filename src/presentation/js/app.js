const LOGIN_API = "http://localhost:5500/api/auth/login";
const EMPLOYEES_LOCAL_KEY = "sawasaEmployees";

function showLoginError(message) {
  const form = document.getElementById("loginForm");
  if (!form) return;

  let errEl = document.getElementById("loginErrorMsg");
  if (!errEl) {
    errEl = document.createElement("p");
    errEl.id = "loginErrorMsg";
    errEl.style.color = "#dc2626";
    errEl.style.fontSize = "0.9rem";
    errEl.style.marginTop = "0.75rem";
    form.appendChild(errEl);
  }
  errEl.textContent = message;
}

// 1. Handle Login Form submission
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const usernameInput = document.getElementById("username").value.trim();
    const passwordInput = document.getElementById("password").value;

    try {
      const res = await fetch(LOGIN_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: usernameInput,
          password: passwordInput
        })
      });

      const data = await res.json();
      if (!res.ok) {
        showLoginError(data.error || "Invalid credentials.");
        return;
      }

      localStorage.setItem("sawasaUser", JSON.stringify(data));
      window.location.href = "dashboard.html";
    } catch (err) {
      // Fallback to localStorage employees if backend server is offline
      console.warn("Login API offline, checking localStorage fallback:", err.message);
      const cached = JSON.parse(localStorage.getItem(EMPLOYEES_LOCAL_KEY) || "[]");
      const match = cached.find(
        (emp) =>
          emp.staffId?.toLowerCase() === usernameInput.toLowerCase() ||
          emp.name?.toLowerCase() === usernameInput.toLowerCase()
      );

      if (!match) {
        showLoginError("No matching employee found in local records.");
        return;
      }
      if (match.status && match.status !== "Active") {
        showLoginError("This employee account is inactive.");
        return;
      }

      const fallbackUser = {
        id: match.id ?? null,
        staffId: match.staffId,
        name: match.name,
        username: match.name,
        role: match.role || "Staff",
        status: match.status || "Active"
      };
      localStorage.setItem("sawasaUser", JSON.stringify(fallbackUser));
      window.location.href = "dashboard.html";
    }
  });
}

// 2. Show logged-in staff name in topbar
const userDisplay = document.getElementById("currentUser");
if (userDisplay) {
  const savedUser = JSON.parse(localStorage.getItem("sawasaUser"));
  userDisplay.textContent = savedUser ? (savedUser.name || savedUser.username) : "Guest Staff";
}

// 3. Load external sidebar component
async function loadSidebar() {
  const placeholder = document.getElementById("sidebar-container");
  if (!placeholder) return;

  try {
    const response = await fetch("components/sidebar.html");
    if (!response.ok) throw new Error("Failed to load sidebar.html");

    placeholder.innerHTML = await response.text();

    // Highlight active link based on current HTML filename
    const currentPage = window.location.pathname.split("/").pop() || "dashboard.html";
    document.querySelectorAll(".sawasa-sidebar .nav-link").forEach((link) => {
      if (link.dataset.page === currentPage) {
        link.classList.add("active");
      }
    });

    // Populate logged-in staff details in sidebar footer
    const savedUser = JSON.parse(localStorage.getItem("sawasaUser"));
    const nameEl = document.getElementById("sidebarStaffName");
    const metaEl = document.getElementById("sidebarStaffMeta");
    if (savedUser && nameEl && metaEl) {
      nameEl.textContent = savedUser.name || savedUser.username || "Staff User";
      metaEl.textContent = `${savedUser.role || "Staff"} · ${savedUser.staffId || "EMP-001"}`;
    }

    // Sign out & password button handlers
    const logoutLink = document.getElementById("sidebarLogoutBtn");
    if (logoutLink) {
      logoutLink.addEventListener("click", () => {
        localStorage.removeItem("sawasaUser");
      });
    }

    const pwBtn = document.getElementById("changePasswordBtn");
    if (pwBtn) {
      pwBtn.addEventListener("click", () => {
        alert("Password change modal/view can be connected here.");
      });
    }

    // Render Lucide icons
    if (window.lucide) {
      window.lucide.createIcons();
    }
  } catch (err) {
    console.error("Sidebar error:", err);
  }
}

document.addEventListener("DOMContentLoaded", loadSidebar);

async function syncSystemSettingsCache() {
  try {
    const res = await fetch("http://localhost:5500/api/settings");
    if (!res.ok) return;
    const row = await res.json();
    localStorage.setItem(
      "sawasaSystemSettings",
      JSON.stringify({
        districtName: row.district_name ?? "",
        tinHeader: row.tin_header ?? "",
        officeAddress: row.office_address ?? "",
        contactNumber: row.contact_number ?? "",
        officialEmail: row.official_email ?? "",
        currencySymbol: row.currency_symbol ?? "₱",
        minAllowance: row.min_allowance ?? 10,
        resMinCharge: row.res_min_charge ?? 220,
        resExcessRate: row.res_excess_rate ?? 28,
        comMinCharge: row.com_min_charge ?? 440,
        comExcessRate: row.com_excess_rate ?? 45,
        instMinCharge: row.inst_min_charge ?? 350,
        instExcessRate: row.inst_excess_rate ?? 35
      })
    );
  } catch {
    // Keep existing localStorage cache if server is offline
  }
}

document.addEventListener("DOMContentLoaded", syncSystemSettingsCache);