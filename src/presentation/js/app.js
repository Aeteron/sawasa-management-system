const SAWASA_API_ORIGIN =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:5500"
    : "https://sawasa-management-system.onrender.com";

const API_BASE_URL = SAWASA_API_ORIGIN;
const SAWASA_API_BASE = `${SAWASA_API_ORIGIN}/api`;

const LOGIN_API = `${SAWASA_API_BASE}/auth/login`;
const CHANGE_PASSWORD_API = `${SAWASA_API_BASE}/auth/change-password`;
const SETTINGS_API = `${SAWASA_API_BASE}/settings`;
const ZONES_API = `${SAWASA_API_BASE}/zones`;
const EMPLOYEES_LOCAL_KEY = "sawasaEmployees";
const USER_LOCAL_KEY = "sawasaUser";

const ROLE_PERMISSIONS = {
  Admin: {
    defaultPage: "dashboard.html",
    allowedPages: [
      "dashboard.html",
      "employees.html",
      "settings.html",
      "cashiering.html",
      "payment-history.html",
      "billing.html",
      "reading-history.html",
      "customers.html",
      "connections.html",
      "complaints.html"
    ]
  },
  Cashier: {
    defaultPage: "cashiering.html",
    allowedPages: ["cashiering.html", "payment-history.html"]
  },
  "Meter Reader": {
    defaultPage: "billing.html",
    allowedPages: ["billing.html", "reading-history.html"]
  },
  "Customer Service": {
    defaultPage: "customers.html",
    allowedPages: ["customers.html", "connections.html", "complaints.html"]
  }
};

function safeJsonParse(rawValue, fallback) {
  if (!rawValue) return fallback;
  try {
    return JSON.parse(rawValue);
  } catch {
    return fallback;
  }
}

function getCurrentPageName(fallbackPage = "dashboard.html") {
  const page = window.location.pathname.split("/").pop();
  return page || fallbackPage;
}

function getRoleConfig(role) {
  const normalized = String(role || "").trim().toLowerCase();
  if (normalized === "admin" || normalized === "administrator") {
    return ROLE_PERMISSIONS.Admin;
  }
  if (normalized === "cashier") {
    return ROLE_PERMISSIONS.Cashier;
  }
  if (normalized === "meter reader") {
    return ROLE_PERMISSIONS["Meter Reader"];
  }
  if (normalized === "customer service") {
    return ROLE_PERMISSIONS["Customer Service"];
  }
  return ROLE_PERMISSIONS["Meter Reader"];
}

// Immediately enforce page access before the user interacts with restricted pages
(function enforcePageAccess() {
  const currentPage = getCurrentPageName("index.html");
  if (currentPage === "index.html") return;

  const savedUser = safeJsonParse(localStorage.getItem(USER_LOCAL_KEY), null);
  if (!savedUser || typeof savedUser !== "object") {
    window.location.replace("index.html");
    return;
  }

  const config = getRoleConfig(savedUser.role);
  if (!config.allowedPages.includes(currentPage)) {
    window.location.replace(config.defaultPage);
  }
})();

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

function initLoginForm() {
  const loginForm = document.getElementById("loginForm");
  if (!loginForm) return;

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const usernameInput = document.getElementById("username")?.value.trim() || "";
    const passwordInput = document.getElementById("password")?.value || "";

    if (!usernameInput || !passwordInput) {
      showLoginError("Please enter both username/staff ID and password.");
      return;
    }

    try {
      const res = await fetch(LOGIN_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: usernameInput,
          password: passwordInput
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showLoginError(data.error || "Invalid credentials.");
        return;
      }

      localStorage.setItem(USER_LOCAL_KEY, JSON.stringify(data));
      const roleConfig = getRoleConfig(data.role);
      window.location.href = roleConfig.defaultPage;
    } catch (err) {
      console.warn("Login API offline, checking localStorage fallback:", err.message);
      const cached = safeJsonParse(localStorage.getItem(EMPLOYEES_LOCAL_KEY), []);
      const list = Array.isArray(cached) ? cached : [];

      const match = list.find(
        (emp) =>
          emp &&
          (emp.staffId?.toLowerCase() === usernameInput.toLowerCase() ||
            emp.name?.toLowerCase() === usernameInput.toLowerCase())
      );

      if (!match) {
        showLoginError("Server is offline and no matching employee was found locally.");
        return;
      }
      if (match.status && match.status !== "Active") {
        showLoginError("This employee account is inactive.");
        return;
      }
      // Verify password if a local password field exists; otherwise require online login
      if (!match.password || match.password !== passwordInput) {
        showLoginError("Unable to verify password while offline. Please try again when online.");
        return;
      }

      const fallbackUser = {
        id: match.id ?? null,
        staffId: match.staffId,
        name: match.name,
        username: match.username || match.name,
        role: match.role || "Meter Reader",
        status: match.status || "Active"
      };
      localStorage.setItem(USER_LOCAL_KEY, JSON.stringify(fallbackUser));
      const roleConfig = getRoleConfig(fallbackUser.role);
      window.location.href = roleConfig.defaultPage;
    }
  });
}

function initTopbarUser() {
  const userDisplay = document.getElementById("currentUser");
  if (!userDisplay) return;

  const savedUser = safeJsonParse(localStorage.getItem(USER_LOCAL_KEY), null);
  userDisplay.textContent = savedUser
    ? savedUser.name || savedUser.username || "Staff User"
    : "Guest Staff";
}

async function loadSidebar() {
  const placeholder = document.getElementById("sidebar-container");
  if (!placeholder) return;

  try {
    const response = await fetch("components/sidebar.html");
    if (!response.ok) throw new Error(`Failed to load sidebar.html (HTTP ${response.status})`);

    placeholder.innerHTML = await response.text();

    const savedUser = safeJsonParse(localStorage.getItem(USER_LOCAL_KEY), null);
    const roleConfig = getRoleConfig(savedUser?.role);

    document.querySelectorAll(".sawasa-sidebar .nav-link").forEach((link) => {
      const targetPage = link.dataset.page;
      if (targetPage && !roleConfig.allowedPages.includes(targetPage)) {
        link.remove();
      }
    });

    document.querySelectorAll(".sawasa-sidebar .nav-group").forEach((group) => {
      if (group.querySelectorAll(".nav-link").length === 0) {
        group.remove();
      }
    });

    const currentPage = getCurrentPageName("dashboard.html");
    document.querySelectorAll(".sawasa-sidebar .nav-link").forEach((link) => {
      if (link.dataset.page === currentPage) {
        link.classList.add("active");
      }
    });

    const nameEl = document.getElementById("sidebarStaffName");
    const metaEl = document.getElementById("sidebarStaffMeta");
    if (savedUser && nameEl && metaEl) {
      nameEl.textContent = savedUser.name || savedUser.username || "Staff User";
      metaEl.textContent = `${savedUser.role || "Staff"} · ${savedUser.staffId || "EMP-001"}`;
    }

    const logoutLink = document.getElementById("sidebarLogoutBtn");
    if (logoutLink) {
      logoutLink.addEventListener("click", () => {
        localStorage.removeItem(USER_LOCAL_KEY);
      });
    }

    const pwBtn = document.getElementById("changePasswordBtn");
    if (pwBtn) {
      pwBtn.addEventListener("click", openSidebarPasswordModal);
    }

    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  } catch (err) {
    console.error("Sidebar error:", err);
  }
}

function openSidebarPasswordModal() {
  const savedUser = safeJsonParse(localStorage.getItem(USER_LOCAL_KEY), null);
  if (!savedUser) {
    alert("No active staff session found. Please sign in again.");
    return;
  }

  let modal = document.getElementById("sidebarChangePwModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "sidebarChangePwModal";
    modal.style.cssText =
      "position:fixed;inset:0;background:rgba(15,23,42,0.45);display:none;align-items:center;justify-content:center;padding:1rem;z-index:9999;";
    modal.innerHTML = `
      <div style="background:#ffffff;border-radius:12px;padding:1.5rem;width:100%;max-width:400px;border:1px solid #cbd5e1;box-shadow:0 20px 35px rgba(15,23,42,0.2);">
        <h2 style="font-size:1.15rem;margin-bottom:0.25rem;color:#0f172a;">Change Account Password</h2>
        <p id="sidebarPwStaffLabel" style="font-size:0.84rem;color:#64748b;margin-bottom:1rem;"></p>
        <form id="sidebarChangePwForm">
          <div style="margin-bottom:0.85rem;">
            <label for="sidebarCurrentPwInput" style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.35rem;color:#1e293b;">Current Password</label>
            <input type="password" id="sidebarCurrentPwInput" required placeholder="Enter your current password" style="width:100%;padding:0.6rem 0.75rem;border:1px solid #cbd5e1;border-radius:8px;font-size:0.9rem;" />
          </div>
          <div style="margin-bottom:0.85rem;">
            <label for="sidebarNewPwInput" style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.35rem;color:#1e293b;">New Password</label>
            <input type="password" id="sidebarNewPwInput" minlength="4" required placeholder="Enter new password (min. 4 chars)" style="width:100%;padding:0.6rem 0.75rem;border:1px solid #cbd5e1;border-radius:8px;font-size:0.9rem;" />
          </div>
          <div style="margin-bottom:0.75rem;">
            <label for="sidebarConfirmPwInput" style="display:block;font-size:0.85rem;font-weight:600;margin-bottom:0.35rem;color:#1e293b;">Confirm New Password</label>
            <input type="password" id="sidebarConfirmPwInput" minlength="4" required placeholder="Re-enter new password" style="width:100%;padding:0.6rem 0.75rem;border:1px solid #cbd5e1;border-radius:8px;font-size:0.9rem;" />
          </div>
          <p id="sidebarPwFeedback" style="font-size:0.82rem;margin-bottom:0.75rem;min-height:1.1em;"></p>
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
            <button type="button" id="sidebarCancelPwBtn" style="background:#e2e8f0;color:#1e293b;border:none;padding:0.55rem 0.9rem;border-radius:6px;font-weight:600;cursor:pointer;">Cancel</button>
            <button type="submit" style="background:#00a8e8;color:#ffffff;border:none;padding:0.55rem 1rem;border-radius:6px;font-weight:600;cursor:pointer;">Update Password</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById("sidebarCancelPwBtn").addEventListener("click", () => {
      modal.style.display = "none";
    });

    document.getElementById("sidebarChangePwForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const user = safeJsonParse(localStorage.getItem(USER_LOCAL_KEY), null);
      const currentPassword = document.getElementById("sidebarCurrentPwInput").value;
      const newPassword = document.getElementById("sidebarNewPwInput").value;
      const confirmPassword = document.getElementById("sidebarConfirmPwInput").value;
      const feedbackEl = document.getElementById("sidebarPwFeedback");

      if (!currentPassword) {
        feedbackEl.style.color = "#dc2626";
        feedbackEl.textContent = "Please enter your current password.";
        return;
      }
      if (newPassword.length < 4) {
        feedbackEl.style.color = "#dc2626";
        feedbackEl.textContent = "New password must be at least 4 characters.";
        return;
      }
      if (newPassword !== confirmPassword) {
        feedbackEl.style.color = "#dc2626";
        feedbackEl.textContent = "New passwords do not match.";
        return;
      }

      const headers = { "Content-Type": "application/json" };
      if (user?.token) {
        headers.Authorization = `Bearer ${user.token}`;
      }

      try {
        const res = await fetch(CHANGE_PASSWORD_API, {
          method: "POST",
          headers,
          body: JSON.stringify({
            id: user?.id ?? null,
            staffId: user?.staffId || user?.username || "",
            currentPassword,
            newPassword
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          feedbackEl.style.color = "#dc2626";
          feedbackEl.textContent = data.error || "Failed to update password.";
          return;
        }

        const cachedEmps = safeJsonParse(localStorage.getItem(EMPLOYEES_LOCAL_KEY), []);
        if (Array.isArray(cachedEmps)) {
          const empIdx = cachedEmps.findIndex(
            (emp) => emp?.staffId?.toLowerCase() === (user?.staffId || "").toLowerCase()
          );
          if (empIdx !== -1) {
            if (data.lastReset) {
              cachedEmps[empIdx].lastReset = data.lastReset;
            }
            if (cachedEmps[empIdx].password) {
              cachedEmps[empIdx].password = newPassword;
            }
            localStorage.setItem(EMPLOYEES_LOCAL_KEY, JSON.stringify(cachedEmps));
          }
        }

        feedbackEl.style.color = "#16a34a";
        feedbackEl.textContent = "Password updated! Use your new password next time you sign in.";
        setTimeout(() => {
          modal.style.display = "none";
          if (typeof loadEmployees === "function") loadEmployees();
        }, 1100);
      } catch {
        feedbackEl.style.color = "#dc2626";
        feedbackEl.textContent = "Server offline — could not update database password.";
      }
    });
  }

  document.getElementById("sidebarPwStaffLabel").textContent =
    `${savedUser.name || savedUser.username} (${savedUser.role || "Staff"} · ${savedUser.staffId || ""})`;
  document.getElementById("sidebarChangePwForm").reset();
  document.getElementById("sidebarPwFeedback").textContent = "";
  modal.style.display = "flex";
}

async function syncSystemSettingsCache() {
  try {
    const res = await fetch(SETTINGS_API);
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
        instExcessRate: row.inst_excess_rate ?? 35,
        activeBillingPeriod: row.active_billing_period ?? "2026-12",
        dueDateWindow: row.due_date_window ?? 15,
        gracePeriod: row.grace_period ?? 5,
        latePenaltyPct: row.late_penalty_pct ?? 10,
        reconnectionFee: row.reconnection_fee ?? 500,
        newConnectionFee: row.new_connection_fee ?? 2500,
        highConsumptionThreshold: row.high_consumption_threshold ?? 50
      })
    );
  } catch {
    // Keep existing localStorage cache if server is offline
  }
}

async function fetchSystemZones() {
  try {
    const res = await fetch(ZONES_API);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    const zones = Array.isArray(rows)
      ? rows.map((r) => (typeof r === "string" ? r : r?.zone_name)).filter(Boolean)
      : [];
    localStorage.setItem("sawasaSystemZones", JSON.stringify(rows));
    return zones;
  } catch {
    const cached = safeJsonParse(localStorage.getItem("sawasaSystemZones"), []);
    return Array.isArray(cached)
      ? cached.map((r) => (typeof r === "string" ? r : r?.zone_name)).filter(Boolean)
      : [];
  }
}

async function populateZoneSelect(selectId, currentValue = "", placeholderText = "-- Select Zone --") {
  const select = document.getElementById(selectId);
  if (!select) return;

  const zones = await fetchSystemZones();
  const options = [...zones];

  if (currentValue && !options.includes(currentValue)) {
    options.unshift(currentValue);
  }

  select.innerHTML = "";

  const placeholderOption = document.createElement("option");
  placeholderOption.value = "";
  placeholderOption.textContent = placeholderText;
  select.appendChild(placeholderOption);

  options.forEach((zoneName) => {
    const opt = document.createElement("option");
    opt.value = zoneName;
    opt.textContent = zoneName;
    select.appendChild(opt);
  });

  if (currentValue) {
    select.value = currentValue;
  }
}

  function initMobileNav() {
    const container = document.getElementById("sidebar-container");
    if (!container || document.getElementById("mobileTopbar")) return;

    const topbar = document.createElement("header");
    topbar.id = "mobileTopbar";
    topbar.className = "mobile-topbar";
    topbar.innerHTML = `
      <button type="button" class="mobile-menu-btn" id="mobileMenuBtn" aria-label="Open menu" aria-expanded="false">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>
      <div class="mobile-topbar-title">SAWASA</div>
    `;

    const backdrop = document.createElement("div");
    backdrop.className = "sidebar-backdrop";
    backdrop.id = "sidebarBackdrop";

    document.body.prepend(topbar);
    document.body.appendChild(backdrop);

    const menuBtn = document.getElementById("mobileMenuBtn");

    function setOpen(open) {
      container.classList.toggle("open", open);
      backdrop.classList.toggle("open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      document.body.style.overflow = open ? "hidden" : "";
    }

    menuBtn.addEventListener("click", () => setOpen(!container.classList.contains("open")));
    backdrop.addEventListener("click", () => setOpen(false));
    container.addEventListener("click", (e) => {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 768) setOpen(false);
    });
  }

document.addEventListener("DOMContentLoaded", () => {
  initLoginForm();
  initTopbarUser();
  initMobileNav();
  loadSidebar();
  syncSystemSettingsCache();
});
