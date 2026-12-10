/* =========================================
   FOCUSLY — SMART STUDY PLANNER
   Main JavaScript Application
========================================= */

"use strict";

/* =========================================
   1. STORAGE AND APP CONFIGURATION
========================================= */

const STORAGE_KEYS = {
    entries: "focusly_study_entries",
    goal: "focusly_weekly_goal",
    theme: "focusly_theme",
    language: "focusly_language",
    exam: "focusly_exam"
};

const DEFAULT_WEEKLY_GOAL = 10;

let studyEntries = [];
let weeklyGoal = DEFAULT_WEEKLY_GOAL;
let weeklyChart = null;
let subjectChart = null;

let currentTimerDuration = 25 * 60;
let timerRemaining = 25 * 60;
let timerInterval = null;
let timerRunning = false;

const CHART_COLORS = [
    "#356AE6",
    "#14B8A6",
    "#8B5CF6",
    "#F59E0B",
    "#EF4444",
    "#06B6D4",
    "#EC4899",
    "#84CC16"
];

/* =========================================
   2. DOM HELPERS
========================================= */

function getElement(id) {
    return document.getElementById(id);
}

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function parseLocalDate(dateString) {
    if (!dateString || typeof dateString !== "string") {
        return null;
    }

    const parts = dateString.split("-");

    if (parts.length !== 3) {
        return null;
    }

    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);

    const date = new Date(year, month - 1, day);

    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }

    return date;
}

function formatDate(dateString) {
    const date = parseLocalDate(dateString);

    if (!date) return "Invalid date";

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function showToast(message) {
    const container = getElement("toastContainer");

    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 3200);
}

function saveToStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error("Storage error:", error);
        showToast("Unable to save data. Browser storage may be full.");
        return false;
    }
}

function loadFromStorage(key, fallback) {
    try {
        const stored = localStorage.getItem(key);

        if (stored === null) {
            return fallback;
        }

        return JSON.parse(stored);
    } catch (error) {
        console.error("Storage loading error:", error);
        return fallback;
    }
}

/* =========================================
   3. INITIALIZE APPLICATION
========================================= */

function initializeApp() {
    loadStudyData();
    loadGoal();
    loadPreferences();

    updateDateHeader();
    updateDashboard();
    renderHistory();
    renderSubjects();
    renderCalendar();
    renderInsights();
    renderGoalPage();
    loadExam();
    initializeMotivation();
    initializeMobileNavigation();

    updateTimerDisplay();

    if (getElement("footerYear")) {
        getElement("footerYear").textContent =
            new Date().getFullYear();
    }

    setDefaultFormDate();
    attachEventListeners();
}

function loadStudyData() {
    const savedEntries = loadFromStorage(
        STORAGE_KEYS.entries,
        []
    );

    studyEntries = Array.isArray(savedEntries)
        ? savedEntries.filter(isValidStoredEntry)
        : [];
}

function isValidStoredEntry(entry) {
    if (!entry || typeof entry !== "object") {
        return false;
    }

    const date = parseLocalDate(entry.date);

    return Boolean(
        entry.id &&
        date &&
        typeof entry.subject === "string" &&
        entry.subject.trim() &&
        Number.isInteger(Number(entry.minutes)) &&
        Number(entry.minutes) >= 1 &&
        Number(entry.minutes) <= 1440 &&
        Number.isInteger(Number(entry.confidence)) &&
        Number(entry.confidence) >= 1 &&
        Number(entry.confidence) <= 5
    );
}

function loadGoal() {
    const savedGoal = Number(
        loadFromStorage(
            STORAGE_KEYS.goal,
            DEFAULT_WEEKLY_GOAL
        )
    );

    weeklyGoal =
        Number.isInteger(savedGoal) &&
        savedGoal >= 1 &&
        savedGoal <= 168
            ? savedGoal
            : DEFAULT_WEEKLY_GOAL;
}

function loadPreferences() {
    const theme = localStorage.getItem(STORAGE_KEYS.theme) || "light";
    const language = localStorage.getItem(STORAGE_KEYS.language) || "en";

    applyTheme(theme);

    if (getElement("themeSelect")) {
        getElement("themeSelect").value = theme;
    }

    if (getElement("languageSelect")) {
        getElement("languageSelect").value = language;
    }
}

function updateDateHeader() {
    const dateElement = getElement("currentDate");

    if (!dateElement) return;

    dateElement.textContent = new Date().toLocaleDateString(
        "en-IN",
        {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );
}

function setDefaultFormDate() {
    const dateInput = getElement("studyDate");

    if (!dateInput) return;

    dateInput.value = getLocalDateString();
    dateInput.max = getLocalDateString();
}

/* =========================================
   4. EVENT LISTENERS
========================================= */

function attachEventListeners() {

    // Navigation
    document.querySelectorAll("[data-page]").forEach(button => {
        button.addEventListener("click", () => {
            navigateTo(button.dataset.page);
        });
    });

    document.querySelectorAll("[data-open-page]").forEach(button => {
        button.addEventListener("click", () => {
            navigateTo(button.dataset.openPage);
        });
    });

    // Study form
    getElement("studyForm")?.addEventListener(
        "submit",
        handleStudyFormSubmit
    );

    getElement("resetStudyForm")?.addEventListener(
        "click",
        resetStudyForm
    );

    // History filters
    getElement("historySearch")?.addEventListener(
        "input",
        renderHistory
    );

    getElement("historyFrom")?.addEventListener(
        "change",
        renderHistory
    );

    getElement("historyTo")?.addEventListener(
        "change",
        renderHistory
    );

    getElement("clearHistoryFilters")?.addEventListener(
        "click",
        clearHistoryFilters
    );

    // Goal
    getElement("goalForm")?.addEventListener(
        "submit",
        handleGoalSubmit
    );

    // Theme
    getElement("themeToggle")?.addEventListener(
        "click",
        toggleTheme
    );

    getElement("themeSelect")?.addEventListener(
        "change",
        event => applyTheme(event.target.value)
    );

    // Language preference
    getElement("languageSelect")?.addEventListener(
        "change",
        event => {
            localStorage.setItem(
                STORAGE_KEYS.language,
                event.target.value
            );

            showToast(
                "Language preference saved. Full translations will be added in a later update."
            );
        }
    );

    // Timer
    getElement("timerStart")?.addEventListener(
        "click",
        startTimer
    );

    getElement("timerPause")?.addEventListener(
        "click",
        pauseTimer
    );

    getElement("timerReset")?.addEventListener(
        "click",
        resetTimer
    );

    document.querySelectorAll(".timer-mode-button").forEach(button => {
        button.addEventListener("click", () => {
            selectTimerMode(Number(button.dataset.minutes), button);
        });
    });

    // Exam
    getElement("examForm")?.addEventListener(
        "submit",
        saveExam
    );

    // Motivation
    getElement("newMotivation")?.addEventListener(
        "click",
        showNewMotivation
    );

    // Data management
    getElement("exportData")?.addEventListener(
        "click",
        exportData
    );

    getElement("clearData")?.addEventListener(
        "click",
        clearAllData
    );

    // History action delegation
    getElement("historyTableBody")?.addEventListener(
        "click",
        handleHistoryActions
    );

    // Mobile menu
    getElement("menuToggle")?.addEventListener(
        "click",
        openMobileSidebar
    );

    getElement("sidebarOverlay")?.addEventListener(
        "click",
        closeMobileSidebar
    );

    getElement("notificationButton")?.addEventListener(
        "click",
        () => {
            navigateTo("dashboard");
            showToast("Check your Smart Study Alerts on the dashboard.");
        }
    );
}

/* =========================================
   5. PAGE NAVIGATION
========================================= */

function navigateTo(pageId) {
    const targetPage = getElement(pageId);

    if (!targetPage || !targetPage.classList.contains("page")) {
        return;
    }

    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    targetPage.classList.add("active");

    document.querySelectorAll(".nav-item[data-page]").forEach(item => {
        item.classList.toggle(
            "active",
            item.dataset.page === pageId
        );
    });

    const heading = getElement("pageHeading");

    if (heading) {
        const activeButton = document.querySelector(
            `.nav-item[data-page="${pageId}"]`
        );

        heading.textContent = activeButton
            ? activeButton.textContent.trim()
            : pageId;
    }

    closeMobileSidebar();

    if (pageId === "dashboard") {
        updateDashboard();
    }

    if (pageId === "history") {
        renderHistory();
    }

    if (pageId === "subjects") {
        renderSubjects();
    }

    if (pageId === "calendar") {
        renderCalendar();
    }

    if (pageId === "insights") {
        renderInsights();
    }

    if (pageId === "goals") {
        renderGoalPage();
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

/* =========================================
   6. STUDY SESSION VALIDATION
========================================= */

function validateStudyEntry(data) {

    if (!data.date || !data.subject || !data.minutes || !data.confidence) {
        return "Please fill in all required fields.";
    }

    const date = parseLocalDate(data.date);

    if (!date) {
        return "Please enter a valid study date.";
    }

    const today = parseLocalDate(getLocalDateString());

    if (date > today) {
        return "Future study dates are not allowed.";
    }

    const subject = data.subject.trim();

    if (!subject) {
        return "Subject name cannot be empty.";
    }

    if (subject.length > 60) {
        return "Subject name is too long.";
    }

    const minutes = Number(data.minutes);

    if (
        !Number.isInteger(minutes) ||
        minutes < 1 ||
        minutes > 1440
    ) {
        return "Study minutes must be between 1 and 1440.";
    }

    const confidence = Number(data.confidence);

    if (
        !Number.isInteger(confidence) ||
        confidence < 1 ||
        confidence > 5
    ) {
        return "Please select a valid confidence level.";
    }

    if (data.startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.startTime)) {
        return "Please enter a valid start time.";
    }

    return null;
}

/* =========================================
   7. ADD AND EDIT STUDY SESSION
========================================= */

function handleStudyFormSubmit(event) {
    event.preventDefault();

    const data = {
        date: getElement("studyDate").value,
        subject: getElement("studySubject").value.trim(),
        minutes: Number(getElement("studyMinutes").value),
        confidence: Number(getElement("studyConfidence").value),
        startTime: getElement("studyStartTime").value,
        notes: getElement("studyNotes").value.trim()
    };

    const error = validateStudyEntry(data);

    const message = getElement("studyFormMessage");

    if (error) {
        if (message) {
            message.textContent = error;
            message.style.color = "#EF4444";
        }

        showToast(error);
        return;
    }

    const editId = getElement("editEntryId").value;

    if (editId) {
        const index = studyEntries.findIndex(
            entry => entry.id === editId
        );

        if (index === -1) {
            showToast("Study session could not be found.");
            return;
        }

        studyEntries[index] = {
            ...studyEntries[index],
            ...data
        };

        showToast("Study session updated successfully.");

    } else {
        studyEntries.push({
            id: createEntryId(),
            ...data,
            createdAt: new Date().toISOString()
        });

        showToast("Study session saved successfully.");
    }

    if (!saveToStorage(STORAGE_KEYS.entries, studyEntries)) {
        return;
    }

    resetStudyForm();
    refreshAllViews();
}

function createEntryId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
    }

    return "entry-" + Date.now() + "-" +
        Math.random().toString(36).slice(2);
}

function resetStudyForm() {
    const form = getElement("studyForm");

    if (!form) return;

    form.reset();

    getElement("editEntryId").value = "";
    getElement("saveStudyButton").textContent =
        "Save Study Session";

    getElement("studyFormMessage").textContent = "";

    setDefaultFormDate();
}

function editStudyEntry(id) {
    const entry = studyEntries.find(item => item.id === id);

    if (!entry) {
        showToast("Study session not found.");
        return;
    }

    getElement("editEntryId").value = entry.id;
    getElement("studyDate").value = entry.date;
    getElement("studySubject").value = entry.subject;
    getElement("studyMinutes").value = entry.minutes;
    getElement("studyConfidence").value = entry.confidence;
    getElement("studyStartTime").value = entry.startTime || "";
    getElement("studyNotes").value = entry.notes || "";

    getElement("saveStudyButton").textContent =
        "Update Study Session";

    navigateTo("tracker");
}

/* =========================================
   8. DELETE STUDY SESSION
========================================= */

function deleteStudyEntry(id) {
    const entry = studyEntries.find(item => item.id === id);

    if (!entry) return;

    const confirmed = confirm(
        `Delete the study record for "${entry.subject}"?`
    );

    if (!confirmed) return;

    studyEntries = studyEntries.filter(
        item => item.id !== id
    );

    saveToStorage(STORAGE_KEYS.entries, studyEntries);

    refreshAllViews();

    showToast("Study session deleted.");
}

function handleHistoryActions(event) {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const id = button.dataset.id;

    if (button.dataset.action === "edit") {
        editStudyEntry(id);
    }

    if (button.dataset.action === "delete") {
        deleteStudyEntry(id);
    }
}

/* =========================================
   9. REFRESH ALL APP VIEWS
========================================= */

function refreshAllViews() {
    updateDashboard();
    renderHistory();
    renderSubjects();
    renderCalendar();
    renderInsights();
    renderGoalPage();
}

/* =========================================
   10. WEEKLY DATE HELPERS
========================================= */

function getLastSevenDays() {
    const dates = [];
    const today = new Date();

    for (let index = 6; index >= 0; index--) {
        const date = new Date(
            today.getFullYear(),
            today.getMonth(),
            today.getDate() - index
        );

        dates.push(getLocalDateString(date));
    }

    return dates;
}

function getWeeklyEntries() {
    const dates = getLastSevenDays();

    return studyEntries.filter(
        entry => dates.includes(entry.date)
    );
}

function getTotalMinutes(entries) {
    return entries.reduce(
        (total, entry) => total + Number(entry.minutes),
        0
    );
}

function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return `${hours}h ${remainingMinutes}m`;
}

/* =========================================
   11. DASHBOARD UPDATE
========================================= */

function updateDashboard() {
    const weeklyEntries = getWeeklyEntries();

    const totalMinutes = getTotalMinutes(weeklyEntries);

    const subjects = new Set(
        weeklyEntries.map(entry => entry.subject.toLowerCase())
    );

    const totalSessions = weeklyEntries.length;

    const goalMinutes = weeklyGoal * 60;

    const percentage = Math.min(
        100,
        Math.round((totalMinutes / goalMinutes) * 100)
    );

    setText("totalHours", formatDuration(totalMinutes));
    setText("weeklyStudyTime", formatDuration(totalMinutes));
    setText("totalSessions", totalSessions);
    setText("activeSubjects", subjects.size);
    setText("goalPercentage", percentage + "%");

    setText("weeklyGoalLabel", `${weeklyGoal} hours`);

    const progressBar = getElement("weeklyProgressBar");

    if (progressBar) {
        requestAnimationFrame(() => {
            progressBar.style.width = percentage + "%";
        });
    }

    setText("weeklyProgressText", `${percentage}% completed`);

    const remainingMinutes = Math.max(
        0,
        goalMinutes - totalMinutes
    );

    setText(
        "remainingGoalText",
        `${formatDuration(remainingMinutes)} remaining`
    );

    renderWeeklyChart();
    renderSubjectChart();
    renderSmartAlerts();
    renderWeakestSubject();
    renderRecentActivity();
    renderYesterdayTimeline();
}

function setText(id, value) {
    const element = getElement(id);

    if (element) {
        element.textContent = String(value);
    }
}

/* =========================================
   12. WEEKLY BAR CHART
========================================= */

function renderWeeklyChart() {
    const container = getElement("weeklyChart");

    if (!container) return;

    const weeklyEntries = getWeeklyEntries();

    if (typeof Chart === "undefined") {
        container.innerHTML =
            '<div class="empty-chart">Chart library unavailable. Check your internet connection.</div>';
        return;
    }

    container.innerHTML = '<canvas id="weeklyChartCanvas"></canvas>';

    const labels = getLastSevenDays().map(dateString => {
        const date = parseLocalDate(dateString);

        return date.toLocaleDateString("en-IN", {
            weekday: "short"
        });
    });

    const values = getLastSevenDays().map(dateString => {
        return getTotalMinutes(
            weeklyEntries.filter(entry => entry.date === dateString)
        ) / 60;
    });

    if (weeklyChart) {
        weeklyChart.destroy();
    }

    weeklyChart = new Chart(
        getElement("weeklyChartCanvas"),
        {
            type: "bar",

            data: {
                labels,

                datasets: [{
                    label: "Study Hours",
                    data: values,
                    backgroundColor: "#356AE6",
                    borderRadius: 7,
                    maxBarThickness: 28
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        display: false
                    },

                    tooltip: {
                        callbacks: {
                            label: context =>
                                `${context.parsed.y.toFixed(2)} hours`
                        }
                    }
                },

                scales: {
                    y: {
                        beginAtZero: true,

                        ticks: {
                            color: "#94A3B8",
                            font: {
                                size: 9
                            }
                        },

                        grid: {
                            color: "rgba(148,163,184,0.13)"
                        }
                    },

                    x: {
                        ticks: {
                            color: "#94A3B8",
                            font: {
                                size: 9
                            }
                        },

                        grid: {
                            display: false
                        }
                    }
                }
            }
        }
    );
}

/* =========================================
   13. SUBJECT DOUGHNUT CHART
========================================= */

function renderSubjectChart() {
    const container = getElement("subjectChart");
    const legend = getElement("subjectLegend");

    if (!container || !legend) return;

    const weeklyEntries = getWeeklyEntries();

    const subjectTotals = {};

    weeklyEntries.forEach(entry => {
        const subject = entry.subject;

        subjectTotals[subject] =
            (subjectTotals[subject] || 0) +
            Number(entry.minutes);
    });

    const subjects = Object.keys(subjectTotals);

    if (!subjects.length) {
        container.innerHTML =
            '<div class="empty-chart">Add study sessions to see your subject distribution.</div>';

        legend.innerHTML = "";

        if (subjectChart) {
            subjectChart.destroy();
            subjectChart = null;
        }

        return;
    }

    if (typeof Chart === "undefined") {
        container.innerHTML =
            '<div class="empty-chart">Chart library unavailable.</div>';
        return;
    }

    container.innerHTML = '<canvas id="subjectChartCanvas"></canvas>';

    if (subjectChart) {
        subjectChart.destroy();
    }

    subjectChart = new Chart(
        getElement("subjectChartCanvas"),
        {
            type: "doughnut",

            data: {
                labels: subjects,

                datasets: [{
                    data: subjects.map(
                        subject => subjectTotals[subject]
                    ),

                    backgroundColor: subjects.map(
                        (_, index) =>
                            CHART_COLORS[index % CHART_COLORS.length]
                    ),

                    borderWidth: 2,
                    borderColor: "transparent",
                    hoverOffset: 7
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: true,
                cutout: "68%",

                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        }
    );

    legend.innerHTML = subjects.map((subject, index) => `
        <div class="legend-item">
            <span
                class="legend-dot"
                style="background:${CHART_COLORS[index % CHART_COLORS.length]}"
            ></span>
            <span>${escapeHTML(subject)}</span>
        </div>
    `).join("");
}

/* =========================================
   14. SMART STUDY ALERTS
========================================= */

function renderSmartAlerts() {
    const container = getElement("smartAlerts");

    if (!container) return;

    const alerts = [];

    const weeklyMinutes = getTotalMinutes(getWeeklyEntries());

    const remainingMinutes = Math.max(
        0,
        weeklyGoal * 60 - weeklyMinutes
    );

    // Weekly goal alert
    if (remainingMinutes === 0) {
        alerts.push({
            title: "Weekly goal achieved!",
            message: "Excellent work! You have completed your weekly study goal.",
            symbol: "✓"
        });
    } else {
        alerts.push({
            title: "Weekly goal reminder",
            message: `You have ${formatDuration(remainingMinutes)} left to reach your weekly goal.`,
            symbol: "◎"
        });
    }

    // Subject inactivity alert
    const subjectLastDates = {};

    studyEntries.forEach(entry => {
        const subject = entry.subject;

        if (
            !subjectLastDates[subject] ||
            entry.date > subjectLastDates[subject]
        ) {
            subjectLastDates[subject] = entry.date;
        }
    });

    const today = parseLocalDate(getLocalDateString());

    const inactiveSubjects = Object.entries(subjectLastDates)
        .filter(([, lastDate]) => {
            const date = parseLocalDate(lastDate);

            const difference = Math.floor(
                (today - date) / 86400000
            );

            return difference >= 7;
        });

    if (inactiveSubjects.length) {
        const names = inactiveSubjects
            .map(([subject]) => subject)
            .slice(0, 3)
            .join(", ");

        alerts.push({
            title: "Subject needs attention",
            message: `You have not recorded study activity in ${names} for at least 7 days.`,
            symbol: "!"
        });
    } else if (studyEntries.length) {
        alerts.push({
            title: "Keep your routine active",
            message: "Continue studying your subjects regularly to maintain consistency.",
            symbol: "✧"
        });
    } else {
        alerts.push({
            title: "Start your learning journey",
            message: "Add your first study session to receive personalized study alerts.",
            symbol: "✦"
        });
    }

    container.innerHTML = alerts.map(alert => `
        <div class="alert-item">
            <div class="alert-symbol">${escapeHTML(alert.symbol)}</div>

            <div>
                <strong>${escapeHTML(alert.title)}</strong>
                <p>${escapeHTML(alert.message)}</p>
            </div>
        </div>
    `).join("");
}

/* =========================================
   15. WEAKEST SUBJECT
========================================= */

function renderWeakestSubject() {
    const container = getElement("weakestSubject");

    if (!container) return;

    const weeklyEntries = getWeeklyEntries();

    if (!weeklyEntries.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span>✦</span>
                <p>Add study sessions with confidence ratings to discover which subject needs more attention.</p>
            </div>
        `;

        return;
    }

    const subjectConfidence = {};

    weeklyEntries.forEach(entry => {
        if (!subjectConfidence[entry.subject]) {
            subjectConfidence[entry.subject] = {
                total: 0,
                count: 0
            };
        }

        subjectConfidence[entry.subject].total +=
            Number(entry.confidence);

        subjectConfidence[entry.subject].count++;
    });

    const weakest = Object.entries(subjectConfidence)
        .map(([subject, data]) => ({
            subject,
            average: data.total / data.count
        }))
        .sort((a, b) => a.average - b.average)[0];

    if (!weakest) return;

    container.innerHTML = `
        <div class="weakest-subject-card">
            <h4>${escapeHTML(weakest.subject)}</h4>

            <p>
                Average confidence:
                <strong>${weakest.average.toFixed(1)}/5</strong>
            </p>

            <p>
                Consider reviewing this subject and practicing the topics
                that feel difficult.
            </p>
        </div>
    `;
}

/* =========================================
   16. RECENT ACTIVITY
========================================= */

function renderRecentActivity() {
    const tbody = getElement("recentActivity");

    if (!tbody) return;

    const recent = [...studyEntries]
        .sort((a, b) => {
            return (
                b.date.localeCompare(a.date) ||
                (b.createdAt || "").localeCompare(a.createdAt || "")
            );
        })
        .slice(0, 5);

    if (!recent.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="table-empty">
                    No study sessions yet. Add your first session!
                </td>
            </tr>
        `;

        return;
    }

    tbody.innerHTML = recent.map(entry => `
        <tr>
            <td><strong>${escapeHTML(entry.subject)}</strong></td>
            <td>${formatDate(entry.date)}</td>
            <td>${formatDuration(entry.minutes)}</td>
            <td>
                <span class="confidence-badge">
                    ${entry.confidence}/5
                </span>
            </td>
        </tr>
    `).join("");
}

/* =========================================
   17. YESTERDAY'S TIMELINE
========================================= */

function renderYesterdayTimeline() {
    const container = getElement("yesterdayTimeline");

    if (!container) return;

    const yesterday = new Date();

    yesterday.setDate(yesterday.getDate() - 1);

    const yesterdayString = getLocalDateString(yesterday);

    const entries = studyEntries
        .filter(entry => entry.date === yesterdayString)
        .sort((a, b) => {
            return (a.startTime || "").localeCompare(
                b.startTime || ""
            );
        });

    if (!entries.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span>◷</span>
                <p>No study sessions were recorded yesterday.</p>
            </div>
        `;

        return;
    }

    container.innerHTML = entries.map(entry => `
        <div class="timeline-item">
            <strong>${escapeHTML(entry.subject)}</strong>

            <p>
                ${entry.startTime
                    ? escapeHTML(entry.startTime) + " · "
                    : ""}
                ${formatDuration(entry.minutes)}
                · Confidence ${entry.confidence}/5
            </p>
        </div>
    `).join("");
}

/* =========================================
   18. STUDY HISTORY AND FILTERS
========================================= */

function renderHistory() {
    const tbody = getElement("historyTableBody");

    if (!tbody) return;

    const search = (
        getElement("historySearch")?.value || ""
    ).trim().toLowerCase();

    const from = getElement("historyFrom")?.value || "";
    const to = getElement("historyTo")?.value || "";

    let filtered = [...studyEntries];

    if (search) {
        filtered = filtered.filter(entry =>
            entry.subject.toLowerCase().includes(search)
        );
    }

    if (from) {
        filtered = filtered.filter(
            entry => entry.date >= from
        );
    }

    if (to) {
        filtered = filtered.filter(
            entry => entry.date <= to
        );
    }

    filtered.sort((a, b) => b.date.localeCompare(a.date));

    if (!filtered.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="table-empty">
                    No matching study sessions found.
                </td>
            </tr>
        `;
    } else {
        tbody.innerHTML = filtered.map(entry => `
            <tr>
                <td><strong>${escapeHTML(entry.subject)}</strong></td>
                <td>${formatDate(entry.date)}</td>
                <td>${formatDuration(entry.minutes)}</td>
                <td>
                    <span class="confidence-badge">
                        ${entry.confidence}/5
                    </span>
                </td>

                <td>
                    <button
                        class="action-button edit-button"
                        data-action="edit"
                        data-id="${escapeHTML(entry.id)}"
                    >
                        Edit
                    </button>

                    <button
                        class="action-button delete-button"
                        data-action="delete"
                        data-id="${escapeHTML(entry.id)}"
                    >
                        Delete
                    </button>
                </td>
            </tr>
        `).join("");
    }

    setText(
        "historyCount",
        `${filtered.length} study sessions`
    );
}

function clearHistoryFilters() {
    getElement("historySearch").value = "";
    getElement("historyFrom").value = "";
    getElement("historyTo").value = "";

    renderHistory();
}

/* =========================================
   19. WEEKLY GOAL
========================================= */

function handleGoalSubmit(event) {
    event.preventDefault();

    const value = Number(
        getElement("weeklyGoalInput").value
    );

    if (
        !Number.isInteger(value) ||
        value < 1 ||
        value > 168
    ) {
        setText(
            "goalMessage",
            "Please enter a goal between 1 and 168 hours."
        );

        return;
    }

    weeklyGoal = value;

    saveToStorage(STORAGE_KEYS.goal, weeklyGoal);

    setText("goalMessage", "Weekly goal saved successfully!");

    updateDashboard();
    renderGoalPage();

    showToast("Weekly goal updated.");
}

function renderGoalPage() {
    if (getElement("weeklyGoalInput")) {
        getElement("weeklyGoalInput").value = weeklyGoal;
    }

    const container = getElement("goalProgressDisplay");

    if (!container) return;

    const totalMinutes = getTotalMinutes(getWeeklyEntries());

    const targetMinutes = weeklyGoal * 60;

    const percentage = Math.min(
        100,
        Math.round((totalMinutes / targetMinutes) * 100)
    );

    container.innerHTML = `
        <div class="weekly-summary">
            <div>
                <h2>${formatDuration(totalMinutes)}</h2>
                <span>Studied this week</span>
            </div>

            <div class="goal-summary">
                <span>Weekly target</span>
                <strong>${weeklyGoal} hours</strong>
            </div>
        </div>

        <div class="progress-track">
            <div
                class="progress-fill"
                style="width:${percentage}%"
            ></div>
        </div>

        <div class="progress-caption">
            <span>${percentage}% completed</span>
            <span>${formatDuration(Math.max(0, targetMinutes - totalMinutes))} remaining</span>
        </div>
    `;
}

/* =========================================
   20. SUBJECTS PAGE
========================================= */

function renderSubjects() {
    const container = getElement("subjectsList");

    if (!container) return;

    const subjects = {};

    studyEntries.forEach(entry => {
        if (!subjects[entry.subject]) {
            subjects[entry.subject] = {
                minutes: 0,
                sessions: 0,
                confidence: 0
            };
        }

        subjects[entry.subject].minutes += Number(entry.minutes);
        subjects[entry.subject].sessions++;
        subjects[entry.subject].confidence += Number(entry.confidence);
    });

    const subjectNames = Object.keys(subjects);

    if (!subjectNames.length) {
        container.innerHTML = `
            <div class="empty-state">
                <p>Your subjects will appear here after adding study sessions.</p>
            </div>
        `;

        return;
    }

    container.innerHTML = subjectNames.map(subject => {
        const data = subjects[subject];

        const average =
            data.confidence / data.sessions;

        return `
            <div class="subject-card">
                <h4>${escapeHTML(subject)}</h4>

                <p>
                    Total study time:
                    <strong>${formatDuration(data.minutes)}</strong>
                </p>

                <p>Sessions: ${data.sessions}</p>

                <p>
                    Average confidence:
                    ${average.toFixed(1)}/5
                </p>
            </div>
        `;
    }).join("");
}

/* =========================================
   21. STUDY CALENDAR
========================================= */

function renderCalendar() {
    const container = getElement("studyCalendar");

    if (!container) return;

    const today = new Date();

    const year = today.getFullYear();
    const month = today.getMonth();

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const studiedDates = new Set(
        studyEntries.map(entry => entry.date)
    );

    let html = `
        <h3 style="margin-bottom:18px;">
            ${today.toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric"
            })}
        </h3>

        <div class="calendar-grid">
    `;

    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .forEach(day => {
            html += `
                <div class="calendar-weekday">
                    ${day}
                </div>
            `;
        });

    for (let i = 0; i < firstDay; i++) {
        html += "<div></div>";
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dateString = getLocalDateString(
            new Date(year, month, day)
        );

        const hasStudy = studiedDates.has(dateString);

        const isToday = day === today.getDate();

        html += `
            <div class="
                calendar-day
                ${hasStudy ? "has-study" : ""}
                ${isToday ? "today" : ""}
            ">
                <strong>${day}</strong>
                ${hasStudy ? "<span>●</span>" : ""}
            </div>
        `;
    }

    html += "</div>";

    container.innerHTML = html;
}

/* =========================================
   22. SMART INSIGHTS
========================================= */

function renderInsights() {
    const container = getElement("insightsContent");

    if (!container) return;

    if (!studyEntries.length) {
        container.innerHTML = `
            <div class="panel empty-state">
                <span>✧</span>
                <p>Add study sessions to unlock your personalized insights.</p>
            </div>
        `;

        return;
    }

    const totalMinutes = getTotalMinutes(studyEntries);

    const subjectTotals = {};

    studyEntries.forEach(entry => {
        subjectTotals[entry.subject] =
            (subjectTotals[entry.subject] || 0) +
            Number(entry.minutes);
    });

    const subjects = Object.entries(subjectTotals)
        .sort((a, b) => b[1] - a[1]);

    const bestSubject = subjects[0];

    const leastStudied = subjects[subjects.length - 1];

    const today = getLocalDateString();

    const todayMinutes = getTotalMinutes(
        studyEntries.filter(entry => entry.date === today)
    );

    const yesterday = new Date();

    yesterday.setDate(yesterday.getDate() - 1);

    const yesterdayString = getLocalDateString(yesterday);

    const yesterdayMinutes = getTotalMinutes(
        studyEntries.filter(entry => entry.date === yesterdayString)
    );

    let comparison = "No study recorded yesterday.";

    if (yesterdayMinutes > 0) {
        const difference = todayMinutes - yesterdayMinutes;

        comparison = difference > 0
            ? `You studied ${formatDuration(difference)} more today.`
            : difference < 0
                ? `You studied ${formatDuration(Math.abs(difference))} less today.`
                : "Your study time is the same as yesterday.";
    }

    container.innerHTML = `
        <div class="insight-card">
            <h4>Total Recorded Study Time</h4>
            <span class="insight-value">
                ${formatDuration(totalMinutes)}
            </span>
            <p>Your total study time across all saved records.</p>
        </div>

        <div class="insight-card">
            <h4>Most Studied Subject</h4>
            <span class="insight-value">
                ${escapeHTML(bestSubject[0])}
            </span>
            <p>${formatDuration(bestSubject[1])} recorded.</p>
        </div>

        <div class="insight-card">
            <h4>Least Studied Subject</h4>
            <span class="insight-value">
                ${escapeHTML(leastStudied[0])}
            </span>
            <p>${formatDuration(leastStudied[1])} recorded.</p>
        </div>

        <div class="insight-card">
            <h4>Today's Study Progress</h4>
            <span class="insight-value">
                ${formatDuration(todayMinutes)}
            </span>
            <p>${escapeHTML(comparison)}</p>
        </div>
    `;
}

/* =========================================
   23. THEME MANAGEMENT
========================================= */

function applyTheme(theme) {
    const selectedTheme =
        theme === "dark" ? "dark" : "light";

    document.body.classList.toggle(
        "dark-mode",
        selectedTheme === "dark"
    );

    localStorage.setItem(
        STORAGE_KEYS.theme,
        selectedTheme
    );

    if (getElement("themeSelect")) {
        getElement("themeSelect").value = selectedTheme;
    }

    const button = getElement("themeToggle");

    if (button) {
        button.textContent =
            selectedTheme === "dark" ? "☀" : "☾";
    }
}

function toggleTheme() {
    const isDark =
        document.body.classList.contains("dark-mode");

    applyTheme(isDark ? "light" : "dark");
}

/* =========================================
   24. FOCUS TIMER
========================================= */

function selectTimerMode(minutes, button) {
    pauseTimer();

    currentTimerDuration = minutes * 60;
    timerRemaining = currentTimerDuration;

    document.querySelectorAll(".timer-mode-button")
        .forEach(item => item.classList.remove("active"));

    button.classList.add("active");

    updateTimerDisplay();
}

function startTimer() {
    if (timerRunning) return;

    if (timerRemaining <= 0) {
        timerRemaining = currentTimerDuration;
    }

    timerRunning = true;

    setText("timerStatus", "Stay focused. You've got this!");

    timerInterval = setInterval(() => {
        timerRemaining--;

        updateTimerDisplay();

        if (timerRemaining <= 0) {
            pauseTimer();

            setText("timerStatus", "Session complete! Great work.");

            showToast("Focus timer completed!");

            if ("Notification" in window &&
                Notification.permission === "granted") {
                new Notification("Focusly", {
                    body: "Your focus session is complete!"
                });
            }
        }
    }, 1000);
}

function pauseTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    timerRunning = false;
}

function resetTimer() {
    pauseTimer();

    timerRemaining = currentTimerDuration;

    setText("timerStatus", "Ready to focus?");

    updateTimerDisplay();
}

function updateTimerDisplay() {
    const minutes = Math.floor(timerRemaining / 60);

    const seconds = timerRemaining % 60;

    setText(
        "timerDisplay",
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    );
}

/* =========================================
   25. EXAM COUNTDOWN
========================================= */

function saveExam(event) {
    event.preventDefault();

    const name = getElement("examName").value.trim();
    const date = getElement("examDate").value;

    const parsedDate = parseLocalDate(date);

    if (!name || !parsedDate) {
        showToast("Please enter a valid exam name and date.");
        return;
    }

    if (parsedDate < parseLocalDate(getLocalDateString())) {
        showToast("Exam date cannot be in the past.");
        return;
    }

    const exam = {
        name,
        date
    };

    saveToStorage(STORAGE_KEYS.exam, exam);

    renderExamCountdown(exam);

    showToast("Exam countdown saved.");
}

function loadExam() {
    const exam = loadFromStorage(STORAGE_KEYS.exam, null);

    if (!exam) return;

    if (getElement("examName")) {
        getElement("examName").value = exam.name || "";
    }

    if (getElement("examDate")) {
        getElement("examDate").value = exam.date || "";
    }

    renderExamCountdown(exam);
}

function renderExamCountdown(exam) {
    const container = getElement("examCountdownDisplay");

    if (!container) return;

    const examDate = parseLocalDate(exam.date);

    if (!examDate) {
        container.innerHTML = "";
        return;
    }

    const today = parseLocalDate(getLocalDateString());

    const days = Math.ceil(
        (examDate - today) / 86400000
    );

    let message;

    if (days === 0) {
        message = "Your exam is today!";
    } else if (days === 1) {
        message = "Only one day remaining!";
    } else {
        message = `${days} days remaining`;
    }

    container.innerHTML = `
        <div class="exam-countdown-card">
            <h3>${escapeHTML(exam.name)}</h3>

            <div class="exam-countdown-number">
                ${days === 0 ? "TODAY" : days}
            </div>

            <p>${escapeHTML(message)}</p>
        </div>
    `;
}

/* =========================================
   26. DAILY MOTIVATION
========================================= */

const MOTIVATIONS = [
    {
        category: "DAILY MOTIVATION",
        text: "Every small step you take today builds a stronger tomorrow."
    },
    {
        category: "NEVER GIVE UP",
        text: "Progress takes patience. Keep learning and keep moving forward."
    },
    {
        category: "FOCUS ON YOUR GOAL",
        text: "Give your attention to what matters most, one task at a time."
    },
    {
        category: "STUDY MOTIVATION",
        text: "Consistency can turn small study sessions into meaningful progress."
    },
    {
        category: "SUCCESS MINDSET",
        text: "Success grows from preparation, persistence and a willingness to learn."
    },
    {
        category: "EXAM MOTIVATION",
        text: "Prepare with confidence. Your effort today supports your future."
    },
    {
        category: "PERSONAL GROWTH",
        text: "Learn something new today and become a little stronger tomorrow."
    },
    {
        category: "POSITIVE THINKING",
        text: "A positive mindset helps you find opportunities in every challenge."
    }
];

function initializeMotivation() {
    const savedIndex = Number(
        localStorage.getItem("focusly_motivation_index")
    );

    const index = Number.isInteger(savedIndex) &&
        savedIndex >= 0 &&
        savedIndex < MOTIVATIONS.length
            ? savedIndex
            : new Date().getDate() % MOTIVATIONS.length;

    showMotivation(index);
}

function showMotivation(index) {
    const item = MOTIVATIONS[index];

    setText("motivationCategory", item.category);
    setText("motivationText", item.text);

    localStorage.setItem(
        "focusly_motivation_index",
        String(index)
    );
}

function showNewMotivation() {
    const current = Number(
        localStorage.getItem("focusly_motivation_index") || 0
    );

    const next = (current + 1) % MOTIVATIONS.length;

    showMotivation(next);
}

/* =========================================
   27. DATA EXPORT
========================================= */

function exportData() {
    const backup = {
        app: "Focusly",
        exportedAt: new Date().toISOString(),
        weeklyGoal,
        studyEntries,
        exam: loadFromStorage(STORAGE_KEYS.exam, null)
    };

    const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        {
            type: "application/json"
        }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        `focusly-backup-${getLocalDateString()}.json`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);

    setText("dataMessage", "Backup exported successfully.");

    showToast("Your Focusly backup has been downloaded.");
}

/* =========================================
   28. CLEAR ALL DATA
========================================= */

function clearAllData() {
    const confirmed = confirm(
        "Are you sure you want to delete all Focusly study records, goals and exam information? This action cannot be undone."
    );

    if (!confirmed) return;

    Object.values(STORAGE_KEYS).forEach(key => {
        localStorage.removeItem(key);
    });

    localStorage.removeItem("focusly_motivation_index");

    studyEntries = [];

    weeklyGoal = DEFAULT_WEEKLY_GOAL;

    resetTimer();

    if (getElement("studyForm")) {
        resetStudyForm();
    }

    if (getElement("goalForm")) {
        getElement("goalForm").reset();
    }

    if (getElement("examForm")) {
        getElement("examForm").reset();
    }

    if (weeklyChart) {
        weeklyChart.destroy();
        weeklyChart = null;
    }

    if (subjectChart) {
        subjectChart.destroy();
        subjectChart = null;
    }

    loadPreferences();

    refreshAllViews();

    renderExamCountdown({
        name: "",
        date: ""
    });

    initializeMotivation();

    setText("dataMessage", "All saved data has been cleared.");

    showToast("All Focusly data has been cleared.");
}

/* =========================================
   29. MOBILE SIDEBAR
========================================= */

function openMobileSidebar() {
    getElement("sidebar")?.classList.add("open");

    getElement("sidebarOverlay")?.classList.add("active");
}

function closeMobileSidebar() {
    getElement("sidebar")?.classList.remove("open");

    getElement("sidebarOverlay")?.classList.remove("active");
}

/* =========================================
   30. MOBILE BOTTOM NAVIGATION
========================================= */

function initializeMobileNavigation() {
    if (getElement("mobileBottomNav")) return;

    const nav = document.createElement("nav");

    nav.id = "mobileBottomNav";
    nav.setAttribute("aria-label", "Mobile navigation");

    nav.innerHTML = `
        <button data-mobile-page="dashboard">
            <span>▦</span>
            <small>Home</small>
        </button>

        <button data-mobile-page="tracker">
            <span>＋</span>
            <small>Track</small>
        </button>

        <button data-mobile-page="history">
            <span>◷</span>
            <small>History</small>
        </button>

        <button data-mobile-page="goals">
            <span>◎</span>
            <small>Goals</small>
        </button>

        <button data-mobile-page="settings">
            <span>⚙</span>
            <small>Settings</small>
        </button>
    `;

    const style = document.createElement("style");

    style.textContent = `
        #mobileBottomNav {
            display: none;
        }

        @media (max-width: 760px) {
            #mobileBottomNav {
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                z-index: 80;
                min-height: 62px;
                padding: 6px 5px calc(6px + env(safe-area-inset-bottom));
                display: flex;
                justify-content: space-around;
                align-items: center;
                background: var(--surface);
                border-top: 1px solid var(--border);
                box-shadow: 0 -5px 20px rgba(23,43,77,0.07);
            }

            #mobileBottomNav button {
                flex: 1;
                min-width: 0;
                height: 49px;
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                gap: 3px;
                border: 0;
                border-radius: 9px;
                background: transparent;
                color: var(--secondary);
            }

            #mobileBottomNav button span {
                font-size: 18px;
            }

            #mobileBottomNav button small {
                font-size: 8px;
                font-weight: 700;
            }

            #mobileBottomNav button.active {
                color: var(--primary);
                background: rgba(53,106,230,0.09);
            }
        }
    `;

    document.head.appendChild(style);

    document.body.appendChild(nav);

    nav.addEventListener("click", event => {
        const button = event.target.closest("[data-mobile-page]");

        if (!button) return;

        navigateTo(button.dataset.mobilePage);
    });

    updateMobileNavigation("dashboard");
}

function updateMobileNavigation(pageId) {
    document.querySelectorAll("[data-mobile-page]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.mobilePage === pageId
        );
    });
}

/* =========================================
   31. NAVIGATION SYNC
========================================= */

const originalNavigateTo = navigateTo;

navigateTo = function(pageId) {
    originalNavigateTo(pageId);
    updateMobileNavigation(pageId);
};

/* =========================================
   32. APPLICATION START
========================================= */

document.addEventListener("DOMContentLoaded", initializeApp);
