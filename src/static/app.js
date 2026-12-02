document.addEventListener("DOMContentLoaded", () => {
  const activitiesList = document.getElementById("activities-list");
  const messageDiv = document.getElementById("message");
  const searchInput = document.getElementById("activity-search");
  const categoryFilter = document.getElementById("category-filter");
  const sortSelect = document.getElementById("activity-sort");
  let activities = {};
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

  async function fetchActivities() {
    try {
      const response = await fetch("/activities");
      if (!response.ok) throw new Error("Failed to fetch activities");
      activities = await response.json();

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
      activitiesList.textContent =
        "Failed to load activities. Please try again later.";
      console.error("Error fetching activities:", error);
    }
  }

  function renderActivities() {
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
      description.textContent = details.description;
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
          const deleteButton = document.createElement("button");
          deleteButton.type = "button";
          deleteButton.className = "delete-btn";
          deleteButton.textContent = "❌";
          deleteButton.setAttribute("aria-label", `Unregister ${email}`);
          deleteButton.addEventListener("click", () =>
            handleUnregister(name, email)
          );
          participant.append(participantEmail, deleteButton);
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
        { method: "DELETE" }
      );
      const result = await response.json();

      if (response.ok) {
        showMessage(result.message, "success");
        await fetchActivities();
      } else {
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
        { method: "POST" }
      );
      const result = await response.json();

      if (response.ok) {
        showMessage(result.message, "success");
        await fetchActivities();
      } else {
        showMessage(result.detail || "An error occurred", "error");
      }
    } catch (error) {
      showMessage("Failed to sign up. Please try again.", "error");
      console.error("Error signing up:", error);
    }
  }

  fetchActivities();
});
