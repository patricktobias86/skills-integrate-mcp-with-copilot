document.addEventListener("DOMContentLoaded", () => {
  const activitiesList = document.getElementById("activities-list");
  const messageDiv = document.getElementById("message");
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
  let activities = null;
  let fetchVersion = 0;
  let messageTimeout;

  function showMessage(message, type) {
    messageDiv.textContent = message;
    messageDiv.className = `message ${type}`;
    clearTimeout(messageTimeout);
    messageTimeout = setTimeout(
      () => messageDiv.classList.add("hidden"),
      5000
    );
  }

  function setUser(username) {
    loggedIn = Boolean(username);
    document.getElementById("current-user").textContent = username || "";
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

  async function fetchActivities() {
    const version = ++fetchVersion;
    try {
      const response = await fetch("/activities");
      if (!response.ok) throw new Error("Failed to fetch activities");
      const fetchedActivities = await response.json();
      if (version !== fetchVersion) return;
      activities = fetchedActivities;

      const selectedCategory = categoryFilter.value;
      categoryFilter.replaceChildren(new Option("All categories", ""));
      [...new Set(
        Object.values(activities).map((details) => details.category || "Other")
      )]
        .sort((a, b) => a.localeCompare(b))
        .forEach((category) => {
          categoryFilter.add(new Option(category, category));
        });
      categoryFilter.value = selectedCategory;
      renderActivities();
    } catch (error) {
      if (version !== fetchVersion) return;
      activities = null;
      activitiesList.textContent =
        "Failed to load activities. Please try again later.";
      console.error("Error fetching activities:", error);
    }
  }

  function renderActivities() {
    if (!activities) return;

    const query = searchInput.value.trim().toLowerCase();
    const matchingActivities = Object.entries(activities)
      .filter(([name, details]) => {
        const category = details.category || "Other";
        const matchesCategory =
          !categoryFilter.value || category === categoryFilter.value;
        const searchableValues = [
          name,
          details.description || "",
          details.schedule || "",
          category,
        ];
        return (
          matchesCategory &&
          searchableValues.some((value) =>
            value.toLowerCase().includes(query)
          )
        );
      })
      .sort(([nameA, detailsA], [nameB, detailsB]) => {
        if (sortSelect.value === "time") {
          const timeA = detailsA.start_time || "99:99";
          const timeB = detailsB.start_time || "99:99";
          return timeA.localeCompare(timeB) || nameA.localeCompare(nameB);
        }
        return nameA.localeCompare(nameB);
      });

    activitiesList.replaceChildren();
    if (matchingActivities.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.textContent = "No activities match your search and filters.";
      activitiesList.appendChild(emptyMessage);
      return;
    }

    matchingActivities.forEach(([name, details]) => {
      const activityCard = document.createElement("div");
      activityCard.className = "activity-card";
      const spotsLeft =
        details.max_participants - details.participants.length;

      const title = document.createElement("h4");
      title.textContent = name;
      activityCard.appendChild(title);

      const description = document.createElement("p");
      description.textContent = details.description || "";
      activityCard.appendChild(description);

      const category = document.createElement("p");
      const categoryLabel = document.createElement("strong");
      categoryLabel.textContent = "Category: ";
      category.append(
        categoryLabel,
        document.createTextNode(details.category || "Other")
      );
      activityCard.appendChild(category);

      const schedule = document.createElement("p");
      const scheduleLabel = document.createElement("strong");
      scheduleLabel.textContent = "Schedule: ";
      schedule.append(
        scheduleLabel,
        document.createTextNode(details.schedule || "To be announced")
      );
      activityCard.appendChild(schedule);

      const availability = document.createElement("p");
      const availabilityLabel = document.createElement("strong");
      availabilityLabel.textContent = "Availability: ";
      availability.append(
        availabilityLabel,
        document.createTextNode(`${spotsLeft} spots left`)
      );
      activityCard.appendChild(availability);

      if (loggedIn) {
        const registerButton = document.createElement("button");
        registerButton.type = "button";
        registerButton.className = "register-btn";
        registerButton.textContent = "Register student";

        const signupForm = document.createElement("form");
        signupForm.className = "signup-form hidden";
        const emailLabel = document.createElement("label");
        emailLabel.textContent = "Student email";
        const emailInput = document.createElement("input");
        emailInput.type = "email";
        emailInput.required = true;
        emailInput.placeholder = "your-email@mergington.edu";
        emailInput.autocomplete = "email";
        emailLabel.appendChild(emailInput);
        const submitButton = document.createElement("button");
        submitButton.type = "submit";
        submitButton.textContent = "Add student";
        signupForm.append(emailLabel, submitButton);

        registerButton.addEventListener("click", () => {
          signupForm.classList.toggle("hidden");
          if (!signupForm.classList.contains("hidden")) emailInput.focus();
        });

        signupForm.addEventListener("submit", (event) => {
          event.preventDefault();
          handleSignup(name, emailInput.value);
        });

        activityCard.append(registerButton, signupForm);
      }

      const participantsContainer = document.createElement("div");
      participantsContainer.className = "participants-container";
      if (details.participants.length > 0) {
        const participantsSection = document.createElement("div");
        participantsSection.className = "participants-section";
        const participantsHeading = document.createElement("h5");
        participantsHeading.textContent = "Participants:";
        const participantsList = document.createElement("ul");
        participantsList.className = "participants-list";

        details.participants.forEach((email) => {
          const participant = document.createElement("li");
          const participantEmail = document.createElement("span");
          participantEmail.className = "participant-email";
          participantEmail.textContent = email;
          participant.appendChild(participantEmail);
          if (loggedIn) {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "delete-btn";
            deleteButton.textContent = "❌";
            deleteButton.setAttribute("aria-label", `Unregister ${email}`);
            deleteButton.addEventListener("click", () =>
              handleUnregister(name, email)
            );
            participant.appendChild(deleteButton);
          }
          participantsList.appendChild(participant);
        });

        participantsSection.append(participantsHeading, participantsList);
        participantsContainer.appendChild(participantsSection);
      } else {
        const noParticipants = document.createElement("p");
        noParticipants.textContent = "No participants yet";
        participantsContainer.appendChild(noParticipants);
      }
      activityCard.appendChild(participantsContainer);
      activitiesList.appendChild(activityCard);
    });
  }

  searchInput.addEventListener("input", renderActivities);
  categoryFilter.addEventListener("change", renderActivities);
  sortSelect.addEventListener("change", renderActivities);

  async function handleUnregister(activity, email) {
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
        showMessage(result.message, "success");
        await fetchActivities();
      } else {
        if (response.status === 401) clearSession();
        showMessage(result.detail || "An error occurred", "error");
      }
    } catch (error) {
      showMessage("Failed to unregister. Please try again.", "error");
      console.error("Error unregistering:", error);
    }
  }

  async function handleSignup(activity, email) {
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
        showMessage(result.message, "success");
        await fetchActivities();
      } else {
        if (response.status === 401) clearSession();
        showMessage(result.detail || "An error occurred", "error");
      }
    } catch (error) {
      showMessage("Failed to sign up. Please try again.", "error");
      console.error("Error signing up:", error);
    }
  }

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
