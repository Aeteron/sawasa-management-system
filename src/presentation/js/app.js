// 1. Handle Login Form submission
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();
    const username = document.getElementById("username").value;

    // Save user info in browser memory
    localStorage.setItem("sawasaUser", JSON.stringify({ username }));

    // Redirect to dashboard
    window.location.href = "dashboard.html";
  });
}

// 2. Show logged-in staff name in topbar
const userDisplay = document.getElementById("currentUser");
if (userDisplay) {
  const savedUser = JSON.parse(localStorage.getItem("sawasaUser"));
  userDisplay.textContent = savedUser ? savedUser.username : "Guest Staff";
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
      nameEl.textContent = savedUser.username || "Staff User";
      metaEl.textContent = "Staff · EMP-001";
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