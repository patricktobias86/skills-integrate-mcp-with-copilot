document.addEventListener("DOMContentLoaded", () => {
  const activitiesList = document.getElementById("activities-list");
  const activitySelect = document.getElementById("activity");
  const signupForm = document.getElementById("signup-form");
  const messageDiv = document.getElementById("message");
  const signupContainer = document.getElementById("signup-container");
  const userButton = document.getElementById("user-button");
  const userMenu = document.getElementById("user-menu-options");
  const loginButton = document.getElementById("login-button");
  const logoutButton = document.getElementById("logout-button");
  const loginDialog = document.getElementById("login-dialog");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const searchInput = document.getElementById("activity-search");
  const categoryFilter = document.getElementById("category-filter");
  const sortSelect = document.getElementById("activity-sort");
  let token = sessionStorage.getItem("teacherToken");
  let loggedIn = false;
  let fetchVersion = 0;
  let activities = null;

  function escapeHTML(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function setUser(username) {
    loggedIn = Boolean(username);
    document.getElementById("current-user").textContent = username || "";
    signupContainer.classList.toggle("hidden", !loggedIn);
    loginButton.classList.toggle("hidden", loggedIn);
    logoutButton.classList.toggle("hidden", !loggedIn);
    fetchActivities();
  }

  function clearSession() {
    token = null;
    sessionStorage.removeItem("teacherToken");
    setUser(null);
  }

  userButton.addEventListener("click", () => {
    const hidden = userMenu.classList.toggle("hidden");
    userButton.setAttribute("aria-expanded", String(!hidden));
  });

  loginButton.addEventListener("click", () => {
    loginError.classList.add("hidden");
    loginDialog.showModal();
  });
  document.getElementById("cancel-login").addEventListener("click", () => loginDialog.close());
  loginDialog.addEventListener("close", () => loginForm.reset());

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const response = await fetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: document.getElementById("username").value,
          password: document.getElementById("password").value,
        }),
      });
      if (!response.ok) throw new Error("Invalid username or password");
      const result = await response.json();
      token = result.token;
      sessionStorage.setItem("teacherToken", token);
      setUser(result.username);
      loginDialog.close();
    } catch (error) {
      loginError.textContent = error.message || "Login failed. Please try again.";
      loginError.classList.remove("hidden");
    }
  });

  logoutButton.addEventListener("click", async () => {
    try {
      const response = await fetch("/auth/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      });
      if (!response.ok && response.status !== 401) throw new Error("Logout failed");
      clearSession();
    } catch (error) {
      alert("Logout failed. Please try again.");
    }
  });
  // Function to fetch activities from API
  async function fetchActivities() {
    const version = ++fetchVersion;
    try {
      const response = await fetch("/activities");
      if (!response.ok) throw new Error("Failed to fetch activities");
      const fetchedActivities = await response.json();
      if (version !== fetchVersion) return;
      activities = fetchedActivities;

      const selectedActivity = activitySelect.value;
      const selectedCategory = categoryFilter.value;
      activitySelect.innerHTML = '<option value="">-- Select an activity --</option>';
      categoryFilter.innerHTML = '<option value="">All categories</option>';

      Object.keys(activities).sort((a, b) => a.localeCompare(b)).forEach((name) => {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        activitySelect.appendChild(option);
      });
      activitySelect.value = selectedActivity;

      [...new Set(Object.values(activities).map((details) => details.category).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b))
        .forEach((category) => {
          const option = document.createElement("option");
          option.value = category;
          option.textContent = category;
          categoryFilter.appendChild(option);
        });
      categoryFilter.value = selectedCategory;
      renderActivities();
    } catch (error) {
      if (version !== fetchVersion) return;
      activities = null;
      activitiesList.innerHTML =
        "<p>Failed to load activities. Please try again later.</p>";
      console.error("Error fetching activities:", error);
    }
  }

  function renderActivities() {
    if (!activities) return;

    const query = searchInput.value.trim().toLowerCase();
    const matchingActivities = Object.entries(activities)
      .filter(([name, details]) =>
        (!categoryFilter.value || details.category === categoryFilter.value) &&
        [name, details.description, details.schedule, details.category || ""]
          .some((value) => value.toLowerCase().includes(query))
      )
      .sort(([nameA, detailsA], [nameB, detailsB]) => {
        if (sortSelect.value === "time") {
          const timeA = detailsA.start_time || "99:99";
          const timeB = detailsB.start_time || "99:99";
          return timeA.localeCompare(timeB) || nameA.localeCompare(nameB);
        }
        return nameA.localeCompare(nameB);
      });

    activitiesList.innerHTML = "";
    if (matchingActivities.length === 0) {
      activitiesList.innerHTML = "<p>No activities match your search and filters.</p>";
      return;
    }

    matchingActivities.forEach(([name, details]) => {
      const activityCard = document.createElement("div");
      activityCard.className = "activity-card";

      const spotsLeft =
        details.max_participants - details.participants.length;

      // Create participants HTML with delete icons instead of bullet points
      const participantsHTML =
        details.participants.length > 0
          ? `<div class="participants-section">
              <h5>Participants:</h5>
              <ul class="participants-list">
                ${details.participants
                  .map(
                    (email) =>
                      `<li><span class="participant-email">${escapeHTML(email)}</span>${loggedIn ? `<button class="delete-btn" aria-label="Unregister ${escapeHTML(email)}" data-activity="${escapeHTML(name)}" data-email="${escapeHTML(email)}">❌</button>` : ""}</li>`
                  )
                  .join("")}
              </ul>
            </div>`
          : `<p><em>No participants yet</em></p>`;

      activityCard.innerHTML = `
          <h4>${escapeHTML(name)}</h4>
          <p>${escapeHTML(details.description)}</p>
          <p><strong>Category:</strong> ${escapeHTML(details.category || "Uncategorized")}</p>
          <p><strong>Schedule:</strong> ${escapeHTML(details.schedule)}</p>
          <p><strong>Availability:</strong> ${spotsLeft} spots left</p>
          <div class="participants-container">
            ${participantsHTML}
          </div>
        `;

      activitiesList.appendChild(activityCard);
    });

    // Add event listeners to delete buttons
    document.querySelectorAll(".delete-btn").forEach((button) => {
      button.addEventListener("click", handleUnregister);
    });
  }

  searchInput.addEventListener("input", renderActivities);
  categoryFilter.addEventListener("change", renderActivities);
  sortSelect.addEventListener("change", renderActivities);

  // Handle unregister functionality
  async function handleUnregister(event) {
    const button = event.target;
    const activity = button.getAttribute("data-activity");
    const email = button.getAttribute("data-email");

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/unregister?email=${encodeURIComponent(email)}`,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer " + token },
        }
      );

      const result = await response.json();

      if (response.ok) {
        messageDiv.textContent = result.message;
        messageDiv.className = "success";

        // Refresh activities list to show updated participants
        fetchActivities();
      } else {
        if (response.status === 401) clearSession();
        messageDiv.textContent = result.detail || "An error occurred";
        messageDiv.className = "error";
      }

      messageDiv.classList.remove("hidden");

      // Hide message after 5 seconds
      setTimeout(() => {
        messageDiv.classList.add("hidden");
      }, 5000);
    } catch (error) {
      messageDiv.textContent = "Failed to unregister. Please try again.";
      messageDiv.className = "error";
      messageDiv.classList.remove("hidden");
      console.error("Error unregistering:", error);
    }
  }

  // Handle form submission
  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const activity = document.getElementById("activity").value;

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/signup?email=${encodeURIComponent(email)}`,
        {
          method: "POST",
          headers: { Authorization: "Bearer " + token },
        }
      );

      const result = await response.json();

      if (response.ok) {
        messageDiv.textContent = result.message;
        messageDiv.className = "success";
        signupForm.reset();

        // Refresh activities list to show updated participants
        fetchActivities();
      } else {
        if (response.status === 401) clearSession();
        messageDiv.textContent = result.detail || "An error occurred";
        messageDiv.className = "error";
      }

      messageDiv.classList.remove("hidden");

      // Hide message after 5 seconds
      setTimeout(() => {
        messageDiv.classList.add("hidden");
      }, 5000);
    } catch (error) {
      messageDiv.textContent = "Failed to sign up. Please try again.";
      messageDiv.className = "error";
      messageDiv.classList.remove("hidden");
      console.error("Error signing up:", error);
    }
  });

  // Initialize app
  if (token) {
    fetch("/auth/session", { headers: { Authorization: "Bearer " + token } })
      .then(async (response) => {
        if (!response.ok) throw new Error("Session expired");
        setUser((await response.json()).username);
      })
      .catch(clearSession);
  } else {
    setUser(null);
  }
});
