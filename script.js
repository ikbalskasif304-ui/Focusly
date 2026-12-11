/* =========================================================
   FOCUSLY — SMART STUDY PLANNER
   Complete JavaScript
   Version: 1.0.0
========================================================= */

"use strict";

/* =========================================================
   1. CONFIGURATION & APP STATE
========================================================= */

const APP_KEY = "focusly_app_data_v1";

const DEFAULT_DATA = {
    profile: {
        name: "Student",
        email: "",
        school: "",
        dailyGoal: 180
    },

    settings: {
        theme: "light",
        accent: "indigo",
        notifications: true,
        sound: false,
        dailyGoal: 180
    },

    subjects: [],
    sessions: [],
    tasks: [],
    goals: [],
    schedule: [],
    exams: [],
    revisions: [],
    chapters: [],
    journal: [],
    distractions: [],
    achievements: [],
    timer: {
        mode: "focus",
        remaining: 1500,
        running: false,
        startedAt: null
    }
};

let appData = loadData();

let timerInterval = null;
let timerRemaining = appData.timer.remaining || 1500;
let timerRunning = false;
let currentTimerMode = appData.timer.mode || "focus";

let currentCalendarDate = new Date();
let currentTaskFilter = "all";
let currentSearchTerm = "";

let charts = {};

/* =========================================================
   2. GENERAL HELPERS
========================================================= */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

function uid() {
    return (
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9)
    );
}

function todayKey(date = new Date()) {
    const d = new Date(date);

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(date, options = {}) {
    return new Date(date).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        ...options
    });
}

function formatTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    return [
        String(hours).padStart(2, "0"),
        String(minutes).padStart(2, "0"),
        String(secs).padStart(2, "0")
    ].join(":");
}

function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;

    if (hours === 0) return `${mins} min`;
    if (mins === 0) return `${hours} hr`;

    return `${hours} hr ${mins} min`;
}

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getElement(id) {
    return document.getElementById(id);
}

function setText(id, value) {
    const element = getElement(id);
    if (element) element.textContent = value;
}

function setHTML(id, value) {
    const element = getElement(id);
    if (element) element.innerHTML = value;
}

function showToast(message, type = "success") {
    const container =
        getElement("toast-container") ||
        getElement("toastContainer");

    if (!container) {
        console.log(message);
        return;
    }

    const toast = document.createElement("div");

    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add("show");
    }, 20);

    setTimeout(() => {
        toast.classList.remove("show");

        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function saveData() {
    try {
        localStorage.setItem(APP_KEY, JSON.stringify(appData));
    } catch (error) {
        console.error("Unable to save data:", error);
        showToast("Unable to save data on this device.", "error");
    }
}

function loadData() {
    try {
        const saved = localStorage.getItem(APP_KEY);

        if (!saved) {
            return structuredClone(DEFAULT_DATA);
        }

        const parsed = JSON.parse(saved);

        return {
            ...structuredClone(DEFAULT_DATA),
            ...parsed,

            profile: {
                ...DEFAULT_DATA.profile,
                ...(parsed.profile || {})
            },

            settings: {
                ...DEFAULT_DATA.settings,
                ...(parsed.settings || {})
            },

            timer: {
                ...DEFAULT_DATA.timer,
                ...(parsed.timer || {})
            }
        };
    } catch (error) {
        console.error("Unable to load saved data:", error);
        return structuredClone(DEFAULT_DATA);
    }
}

function updateApp() {
    saveData();

    renderDashboard();
    renderSubjects();
    renderTasks();
    renderGoals();
    renderHistory();
    renderCalendar();
    renderAnalytics();
    renderAchievements();
    renderSchedule();
    renderExams();
    renderRevisions();
    renderChapters();
    renderJournal();
    renderDistractions();
}

/* =========================================================
   3. DATE AND LIVE CLOCK
========================================================= */

function updateLiveClock() {
    const now = new Date();

    const time = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });

    const date = now.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
    });

    [
        "live-clock",
        "current-time",
        "dashboard-clock"
    ].forEach(id => setText(id, time));

    [
        "live-date",
        "current-date",
        "dashboard-date"
    ].forEach(id => setText(id, date));
}

setInterval(updateLiveClock, 1000);

/* =========================================================
   4. NAVIGATION
========================================================= */

function navigateTo(pageName) {
    if (!pageName) return;

    const sections = $$(".page-section");

    let target = getElement(pageName);

    if (!target) {
        target = $(`#${CSS.escape(pageName)}`);
    }

    if (!target) return;

    sections.forEach(section => {
        section.classList.remove("active");
        section.classList.remove("show");
    });

    target.classList.add("active");
    target.classList.add("show");

    $$("[data-page]").forEach(item => {
        const page = item.dataset.page;

        item.classList.toggle(
            "active",
            page === pageName
        );
    });

    $$("[data-section]").forEach(item => {
        item.classList.toggle(
            "active",
            item.dataset.section === pageName
        );
    });

    const sidebar = getElement("sidebar");

    if (sidebar) {
        sidebar.classList.remove("open");
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

    renderPage(pageName);
}

function renderPage(pageName) {
    switch (pageName) {
        case "dashboard":
            renderDashboard();
            break;

        case "subjects":
        case "my-subjects":
            renderSubjects();
            break;

        case "tasks":
        case "my-tasks":
            renderTasks();
            break;

        case "calendar":
            renderCalendar();
            break;

        case "history":
        case "study-history":
            renderHistory();
            break;

        case "analytics":
            renderAnalytics();
            break;

        case "goals":
            renderGoals();
            break;

        case "schedule":
            renderSchedule();
            break;

        case "exams":
            renderExams();
            break;

        case "revision":
        case "revision-planner":
            renderRevisions();
            break;

        case "chapters":
        case "chapter-manager":
            renderChapters();
            break;

        case "journal":
        case "study-journal":
            renderJournal();
            break;

        case "achievements":
            renderAchievements();
            break;

        case "distractions":
            renderDistractions();
            break;
    }
}

/* =========================================================
   5. SIDEBAR AND MOBILE NAVIGATION
========================================================= */

function toggleSidebar() {
    const sidebar = getElement("sidebar");

    if (sidebar) {
        sidebar.classList.toggle("open");
    }
}

function setupNavigation() {
    document.addEventListener("click", event => {
        const pageButton = event.target.closest("[data-page]");

        if (pageButton) {
            event.preventDefault();

            navigateTo(pageButton.dataset.page);
            return;
        }

        const sectionButton =
            event.target.closest("[data-section]");

        if (sectionButton) {
            event.preventDefault();

            navigateTo(sectionButton.dataset.section);
        }
    });

    const menuButton =
        getElement("mobile-menu-toggle") ||
        getElement("menu-toggle");

    if (menuButton) {
        menuButton.addEventListener("click", toggleSidebar);
    }
}

/* =========================================================
   6. SUBJECT MANAGEMENT
========================================================= */

function addSubject(subject) {
    const name = subject.name?.trim();

    if (!name) {
        showToast("Please enter a subject name.", "error");
        return;
    }

    const exists = appData.subjects.some(
        item => item.name.toLowerCase() === name.toLowerCase()
    );

    if (exists) {
        showToast("This subject already exists.", "error");
        return;
    }

    appData.subjects.push({
        id: uid(),
        name,
        color: subject.color || "#536DFE",
        description: subject.description || "",
        target: Number(subject.target) || 0,
        createdAt: new Date().toISOString()
    });

    saveData();
    renderSubjects();
    updateSubjectDropdowns();

    showToast("Subject added successfully.");
}

function deleteSubject(id) {
    const subject = appData.subjects.find(item => item.id === id);

    if (!subject) return;

    if (!confirm(`Delete "${subject.name}"?`)) return;

    appData.subjects = appData.subjects.filter(
        item => item.id !== id
    );

    saveData();
    renderSubjects();
    updateSubjectDropdowns();

    showToast("Subject deleted.");
}

function renderSubjects() {
    const containers = [
        getElement("subject-list"),
        getElement("subjects-grid"),
        getElement("subject-container")
    ].filter(Boolean);

    if (!containers.length) return;

    const html = appData.subjects.length
        ? appData.subjects.map(subject => `
            <article class="subject-card" data-id="${subject.id}">
                <div class="subject-color"
                     style="background:${escapeHTML(subject.color)}"></div>

                <div class="subject-info">
                    <h3>${escapeHTML(subject.name)}</h3>
                    <p>${escapeHTML(subject.description)}</p>
                    <small>
                        ${getSubjectStudyMinutes(subject.id)} minutes studied
                    </small>
                </div>

                <button
                    type="button"
                    class="icon-button"
                    data-action="delete-subject"
                    data-id="${subject.id}"
                    aria-label="Delete subject">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">No subjects added yet.</p>`;

    containers.forEach(container => {
        container.innerHTML = html;
    });
}

function updateSubjectDropdowns() {
    const dropdowns = [
        getElement("session-subject"),
        getElement("timer-subject"),
        getElement("task-subject"),
        getElement("revision-subject"),
        getElement("schedule-subject")
    ].filter(Boolean);

    dropdowns.forEach(select => {
        const selected = select.value;

        select.innerHTML = `
            <option value="">Select Subject</option>
            ${appData.subjects.map(subject => `
                <option value="${subject.id}">
                    ${escapeHTML(subject.name)}
                </option>
            `).join("")}
        `;

        select.value = selected;
    });
}

function getSubjectStudyMinutes(subjectId) {
    return appData.sessions
        .filter(session => session.subjectId === subjectId)
        .reduce((total, session) => total + Number(session.duration || 0), 0);
}

/* =========================================================
   7. STUDY SESSION MANAGEMENT
========================================================= */

function addStudySession(data) {
    const duration = Number(data.duration);

    if (!duration || duration <= 0) {
        showToast("Enter a valid study duration.", "error");
        return;
    }

    const session = {
        id: uid(),
        subjectId: data.subjectId || "",
        subjectName: getSubjectName(data.subjectId),
        title: data.title || "Study Session",
        duration,
        notes: data.notes || "",
        date: data.date || todayKey(),
        createdAt: new Date().toISOString()
    };

    appData.sessions.push(session);

    saveData();
    updateApp();

    showToast("Study session saved successfully.");
}

function getSubjectName(subjectId) {
    const subject = appData.subjects.find(
        item => item.id === subjectId
    );

    return subject ? subject.name : "General Study";
}

function deleteSession(id) {
    if (!confirm("Delete this study session?")) return;

    appData.sessions = appData.sessions.filter(
        session => session.id !== id
    );

    updateApp();

    showToast("Study session deleted.");
}

function getTodaySessions() {
    const today = todayKey();

    return appData.sessions.filter(
        session => session.date === today
    );
}

function getTodayStudyMinutes() {
    return getTodaySessions().reduce(
        (total, session) => total + Number(session.duration || 0),
        0
    );
}

function getTotalStudyMinutes() {
    return appData.sessions.reduce(
        (total, session) => total + Number(session.duration || 0),
        0
    );
}

function renderRecentSessions() {
    const containers = [
        getElement("recent-sessions"),
        getElement("session-history-preview")
    ].filter(Boolean);

    const sessions = [...appData.sessions]
        .sort((a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
        )
        .slice(0, 5);

    const html = sessions.length
        ? sessions.map(session => `
            <div class="session-item">
                <div>
                    <h4>${escapeHTML(session.subjectName)}</h4>
                    <p>${escapeHTML(session.title)}</p>
                    <small>${formatDate(session.date)}</small>
                </div>

                <strong>${formatDuration(session.duration)}</strong>

                <button
                    type="button"
                    data-action="delete-session"
                    data-id="${session.id}"
                    aria-label="Delete session">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `).join("")
        : `<p class="empty-state">No study sessions recorded yet.</p>`;

    containers.forEach(container => {
        container.innerHTML = html;
    });
}

/* =========================================================
   8. DASHBOARD
========================================================= */

function renderDashboard() {
    const todayMinutes = getTodayStudyMinutes();
    const totalMinutes = getTotalStudyMinutes();

    const dailyGoal =
        Number(appData.settings.dailyGoal) ||
        Number(appData.profile.dailyGoal) ||
        180;

    const completedTasks = appData.tasks.filter(
        task => task.completed
    ).length;

    const progress = Math.min(
        100,
        Math.round((todayMinutes / dailyGoal) * 100)
    );

    setText("today-study-time", formatDuration(todayMinutes));
    setText("total-study-time", formatDuration(totalMinutes));
    setText("today-goal", formatDuration(dailyGoal));
    setText("completed-tasks", completedTasks);
    setText("total-sessions", appData.sessions.length);

    setText("daily-progress", `${progress}%`);
    setText("weekly-progress", `${getWeeklyProgress()}%`);

    const progressBars = [
        getElement("daily-progress-bar"),
        getElement("goal-progress-bar")
    ].filter(Boolean);

    progressBars.forEach(bar => {
        bar.style.width = `${progress}%`;
    });

    renderRecentSessions();
    renderWeeklyChart();
    renderSubjectStatistics();
    renderMotivation();
    updateAchievements();
}

function getWeeklyProgress() {
    const goal = Number(appData.settings.dailyGoal) || 180;

    const minutes = getLastSevenDays().reduce(
        (total, day) => total + day.minutes,
        0
    );

    const weeklyGoal = goal * 7;

    return weeklyGoal
        ? Math.min(100, Math.round((minutes / weeklyGoal) * 100))
        : 0;
}

/* =========================================================
   9. FOCUS TIMER
========================================================= */

const TIMER_MODES = {
    focus: 1500,
    "short-break": 300,
    "long-break": 900
};

function setTimerMode(mode) {
    if (!TIMER_MODES[mode]) return;

    pauseTimer();

    currentTimerMode = mode;
    timerRemaining = TIMER_MODES[mode];

    appData.timer.mode = mode;
    appData.timer.remaining = timerRemaining;

    saveData();
    updateTimerDisplay();

    $$("[data-timer-mode]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.timerMode === mode
        );
    });
}

function updateTimerDisplay() {
    const display =
        getElement("study-timer") ||
        getElement("timer-display");

    if (display) {
        display.textContent = formatTime(timerRemaining);
    }

    const minutes = Math.floor(timerRemaining / 60);

    document.title =
        `${formatTime(timerRemaining)} | Focusly`;

    setText("timer-minutes", minutes);
}

function startTimer() {
    if (timerRunning) return;

    timerRunning = true;

    appData.timer.running = true;
    appData.timer.startedAt = Date.now();

    saveData();

    timerInterval = setInterval(() => {
        if (timerRemaining > 0) {
            timerRemaining--;
            appData.timer.remaining = timerRemaining;

            updateTimerDisplay();

            if (timerRemaining % 10 === 0) {
                saveData();
            }
        } else {
            finishTimer();
        }
    }, 1000);

    showToast("Timer started.");
}

function pauseTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    timerRunning = false;
    appData.timer.running = false;
    appData.timer.remaining = timerRemaining;

    saveData();
}

function resetTimer() {
    pauseTimer();

    timerRemaining = TIMER_MODES[currentTimerMode];

    appData.timer.remaining = timerRemaining;

    saveData();
    updateTimerDisplay();

    showToast("Timer reset.");
}

function finishTimer() {
    pauseTimer();

    const completedMode = currentTimerMode;

    if (completedMode === "focus") {
        const duration = Math.floor(
            TIMER_MODES.focus / 60
        );

        addStudySession({
            subjectId: getElement("timer-subject")?.value || "",
            title: "Focus Timer Session",
            duration,
            date: todayKey()
        });

        showToast("Focus session completed!");
    } else {
        showToast("Break completed!");
    }

    timerRemaining = TIMER_MODES[currentTimerMode];

    appData.timer.remaining = timerRemaining;

    saveData();
    updateTimerDisplay();

    if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Focusly", {
            body: "Your timer has finished."
        });
    }
}

function restoreTimer() {
    currentTimerMode = appData.timer.mode || "focus";
    timerRemaining = Number(appData.timer.remaining) ||
        TIMER_MODES[currentTimerMode];

    updateTimerDisplay();
}

/* =========================================================
   10. TASK MANAGEMENT
========================================================= */

function addTask(data) {
    const title = data.title?.trim();

    if (!title) {
        showToast("Please enter a task title.", "error");
        return;
    }

    appData.tasks.push({
        id: uid(),
        title,
        description: data.description || "",
        subjectId: data.subjectId || "",
        priority: data.priority || "medium",
        dueDate: data.dueDate || "",
        completed: false,
        createdAt: new Date().toISOString()
    });

    saveData();
    renderTasks();
    renderDashboard();

    showToast("Task added successfully.");
}

function toggleTask(id) {
    const task = appData.tasks.find(
        item => item.id === id
    );

    if (!task) return;

    task.completed = !task.completed;
    task.completedAt = task.completed
        ? new Date().toISOString()
        : null;

    saveData();
    renderTasks();
    renderDashboard();

    showToast(
        task.completed ? "Task completed!" : "Task reopened."
    );
}

function deleteTask(id) {
    appData.tasks = appData.tasks.filter(
        task => task.id !== id
    );

    saveData();
    renderTasks();
    renderDashboard();

    showToast("Task deleted.");
}

function renderTasks() {
    const containers = [
        getElement("task-list"),
        getElement("tasks-container")
    ].filter(Boolean);

    if (!containers.length) return;

    let tasks = [...appData.tasks];

    if (currentTaskFilter === "active") {
        tasks = tasks.filter(task => !task.completed);
    }

    if (currentTaskFilter === "completed") {
        tasks = tasks.filter(task => task.completed);
    }

    if (currentSearchTerm) {
        tasks = tasks.filter(task =>
            task.title.toLowerCase().includes(
                currentSearchTerm.toLowerCase()
            )
        );
    }

    tasks.sort((a, b) => {
        if (a.completed !== b.completed) {
            return Number(a.completed) - Number(b.completed);
        }

        return new Date(a.dueDate || "9999-12-31") -
            new Date(b.dueDate || "9999-12-31");
    });

    const html = tasks.length
        ? tasks.map(task => `
            <div class="task-item ${task.completed ? "completed" : ""}">
                <label class="task-check">
                    <input
                        type="checkbox"
                        ${task.completed ? "checked" : ""}
                        data-action="toggle-task"
                        data-id="${task.id}">
                    <span></span>
                </label>

                <div class="task-content">
                    <h4>${escapeHTML(task.title)}</h4>
                    <p>${escapeHTML(task.description)}</p>
                    <small>
                        ${task.dueDate ? formatDate(task.dueDate) : "No due date"}
                        · ${escapeHTML(task.priority)}
                    </small>
                </div>

                <button
                    type="button"
                    data-action="delete-task"
                    data-id="${task.id}"
                    aria-label="Delete task">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `).join("")
        : `<p class="empty-state">No tasks found.</p>`;

    containers.forEach(container => {
        container.innerHTML = html;
    });
}

function setTaskFilter(filter) {
    currentTaskFilter = filter;

    $$("[data-task-filter]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.taskFilter === filter
        );
    });

    renderTasks();
}

/* =========================================================
   11. GOALS
========================================================= */

function addGoal(data) {
    if (!data.title?.trim()) {
        showToast("Enter a goal title.", "error");
        return;
    }

    appData.goals.push({
        id: uid(),
        title: data.title.trim(),
        description: data.description || "",
        target: Number(data.target) || 1,
        progress: Number(data.progress) || 0,
        deadline: data.deadline || "",
        createdAt: new Date().toISOString()
    });

    saveData();
    renderGoals();

    showToast("Goal created.");
}

function updateGoalProgress(id, amount = 1) {
    const goal = appData.goals.find(
        item => item.id === id
    );

    if (!goal) return;

    goal.progress = Math.min(
        goal.target,
        goal.progress + amount
    );

    saveData();
    renderGoals();
}

function deleteGoal(id) {
    appData.goals = appData.goals.filter(
        goal => goal.id !== id
    );

    saveData();
    renderGoals();

    showToast("Goal deleted.");
}

function renderGoals() {
    const containers = [
        getElement("goal-list"),
        getElement("goals-container")
    ].filter(Boolean);

    const html = appData.goals.length
        ? appData.goals.map(goal => {
            const progress = Math.min(
                100,
                Math.round((goal.progress / goal.target) * 100)
            );

            return `
                <article class="goal-card">
                    <h3>${escapeHTML(goal.title)}</h3>
                    <p>${escapeHTML(goal.description)}</p>

                    <div class="goal-progress">
                        <div style="width:${progress}%"></div>
                    </div>

                    <p>${goal.progress} / ${goal.target} · ${progress}%</p>

                    <button
                        type="button"
                        data-action="goal-progress"
                        data-id="${goal.id}">
                        Update Progress
                    </button>

                    <button
                        type="button"
                        data-action="delete-goal"
                        data-id="${goal.id}">
                        Delete
                    </button>
                </article>
            `;
        }).join("")
        : `<p class="empty-state">No goals created yet.</p>`;

    containers.forEach(container => {
        container.innerHTML = html;
    });
}

/* =========================================================
   12. CALENDAR
========================================================= */

function renderCalendar() {
    const calendar =
        getElement("calendar-grid") ||
        getElement("calendar-days");

    if (!calendar) return;

    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const monthName = currentCalendarDate.toLocaleDateString(
        "en-US",
        { month: "long", year: "numeric" }
    );

    setText("calendar-month", monthName);
    setText("calendar-title", monthName);

    let html = "";

    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .forEach(day => {
            html += `<div class="calendar-weekday">${day}</div>`;
        });

    for (let i = 0; i < firstDay; i++) {
        html += `<div class="calendar-day empty"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const key = todayKey(date);

        const hasStudy = appData.sessions.some(
            session => session.date === key
        );

        const isToday = key === todayKey();

        html += `
            <button
                type="button"
                class="calendar-day
                    ${hasStudy ? "has-study" : ""}
                    ${isToday ? "today" : ""}"
                data-calendar-date="${key}">
                <span>${day}</span>
                ${hasStudy ? '<i class="fa-solid fa-circle"></i>' : ""}
            </button>
        `;
    }

    calendar.innerHTML = html;
}

function changeCalendarMonth(direction) {
    currentCalendarDate.setMonth(
        currentCalendarDate.getMonth() + direction
    );

    renderCalendar();
}

/* =========================================================
   13. STUDY HISTORY
========================================================= */

function renderHistory() {
    const containers = [
        getElement("history-list"),
        getElement("study-history-list")
    ].filter(Boolean);

    const sessions = [...appData.sessions].sort(
        (a, b) =>
            new Date(b.date) - new Date(a.date)
    );

    const html = sessions.length
        ? sessions.map(session => `
            <article class="history-item">
                <div>
                    <h3>${escapeHTML(session.subjectName)}</h3>
                    <p>${escapeHTML(session.title)}</p>
                    <small>${formatDate(session.date)}</small>
                </div>

                <strong>${formatDuration(session.duration)}</strong>

                <button
                    type="button"
                    data-action="delete-session"
                    data-id="${session.id}">
                    Delete
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">Your study history will appear here.</p>`;

    containers.forEach(container => {
        container.innerHTML = html;
    });
}

/* =========================================================
   14. WEEKLY STUDY DATA
========================================================= */

function getLastSevenDays() {
    const result = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date();

        date.setDate(date.getDate() - i);

        const key = todayKey(date);

        const minutes = appData.sessions
            .filter(session => session.date === key)
            .reduce(
                (total, session) =>
                    total + Number(session.duration || 0),
                0
            );

        result.push({
            date: key,
            label: date.toLocaleDateString("en-US", {
                weekday: "short"
            }),
            minutes
        });
    }

    return result;
}

/* =========================================================
   15. CHARTS
========================================================= */

function createChart(id, type, labels, datasets, options = {}) {
    const canvas = getElement(id);

    if (!canvas || typeof Chart === "undefined") return;

    if (charts[id]) {
        charts[id].destroy();
    }

    charts[id] = new Chart(canvas, {
        type,
        data: {
            labels,
            datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: type !== "line"
                }
            },

            ...options
        }
    });
}

function renderWeeklyChart() {
    const data = getLastSevenDays();

    const labels = data.map(item => item.label);
    const values = data.map(item => item.minutes);

    createChart(
        "weeklyStudyChart",
        "bar",
        labels,
        [{
            label: "Study Minutes",
            data: values,
            borderRadius: 8
        }]
    );
}

function renderSubjectStatistics() {
    const labels = appData.subjects.map(
        subject => subject.name
    );

    const values = appData.subjects.map(
        subject => getSubjectStudyMinutes(subject.id)
    );

    createChart(
        "subjectStatisticsChart",
        "doughnut",
        labels,
        [{
            label: "Study Time",
            data: values
        }]
    );

    createChart(
        "subject-statistics",
        "doughnut",
        labels,
        [{
            label: "Study Time",
            data: values
        }]
    );
}

function renderAnalytics() {
    const weeklyData = getLastSevenDays();

    createChart(
        "analyticsChart",
        "line",
        weeklyData.map(item => item.label),
        [{
            label: "Study Time",
            data: weeklyData.map(item => item.minutes),
            tension: 0.35,
            fill: true
        }]
    );

    createChart(
        "weekly-statistics",
        "bar",
        weeklyData.map(item => item.label),
        [{
            label: "Minutes Studied",
            data: weeklyData.map(item => item.minutes)
        }]
    );

    renderHeatmap();
}

/* =========================================================
   16. STUDY HEATMAP
========================================================= */

function renderHeatmap() {
    const container =
        getElement("study-heatmap") ||
        getElement("heatmap-container");

    if (!container) return;

    const days = 365;
    const today = new Date();

    let html = "";

    for (let i = days - 1; i >= 0; i--) {
        const date = new Date(today);

        date.setDate(today.getDate() - i);

        const key = todayKey(date);

        const minutes = appData.sessions
            .filter(session => session.date === key)
            .reduce(
                (total, session) =>
                    total + Number(session.duration || 0),
                0
            );

        let level = 0;

        if (minutes > 0) level = 1;
        if (minutes >= 30) level = 2;
        if (minutes >= 90) level = 3;
        if (minutes >= 180) level = 4;

        html += `
            <div
                class="heatmap-cell level-${level}"
                title="${key}: ${minutes} minutes">
            </div>
        `;
    }

    container.innerHTML = html;
}

/* =========================================================
   17. STUDY SCHEDULE
========================================================= */

function addSchedule(data) {
    if (!data.title?.trim()) {
        showToast("Enter a schedule title.", "error");
        return;
    }

    appData.schedule.push({
        id: uid(),
        title: data.title.trim(),
        subjectId: data.subjectId || "",
        date: data.date || todayKey(),
        startTime: data.startTime || "",
        endTime: data.endTime || "",
        notes: data.notes || ""
    });

    saveData();
    renderSchedule();

    showToast("Schedule added.");
}

function deleteSchedule(id) {
    appData.schedule = appData.schedule.filter(
        item => item.id !== id
    );

    saveData();
    renderSchedule();

    showToast("Schedule deleted.");
}

function renderSchedule() {
    const container =
        getElement("schedule-list") ||
        getElement("schedule-container");

    if (!container) return;

    const schedules = [...appData.schedule].sort(
        (a, b) =>
            new Date(a.date) - new Date(b.date)
    );

    container.innerHTML = schedules.length
        ? schedules.map(item => `
            <article class="schedule-item">
                <h3>${escapeHTML(item.title)}</h3>
                <p>${formatDate(item.date)}</p>
                <small>
                    ${escapeHTML(item.startTime)}
                    ${item.endTime ? ` - ${escapeHTML(item.endTime)}` : ""}
                </small>

                <button
                    type="button"
                    data-action="delete-schedule"
                    data-id="${item.id}">
                    Delete
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">No schedule added yet.</p>`;
}

/* =========================================================
   18. EXAMS
========================================================= */

function addExam(data) {
    if (!data.title?.trim()) {
        showToast("Enter an exam name.", "error");
        return;
    }

    appData.exams.push({
        id: uid(),
        title: data.title.trim(),
        subjectId: data.subjectId || "",
        date: data.date || "",
        description: data.description || ""
    });

    saveData();
    renderExams();

    showToast("Exam added.");
}

function deleteExam(id) {
    appData.exams = appData.exams.filter(
        exam => exam.id !== id
    );

    saveData();
    renderExams();
}

function renderExams() {
    const container =
        getElement("exam-list") ||
        getElement("exams-container");

    if (!container) return;

    container.innerHTML = appData.exams.length
        ? appData.exams.map(exam => {
            const daysLeft = exam.date
                ? Math.ceil(
                    (new Date(exam.date) - new Date()) /
                    86400000
                )
                : null;

            return `
                <article class="exam-card">
                    <h3>${escapeHTML(exam.title)}</h3>
                    <p>${formatDate(exam.date)}</p>

                    <strong>
                        ${daysLeft === null
                            ? "Date not set"
                            : daysLeft < 0
                                ? "Completed"
                                : `${daysLeft} days left`}
                    </strong>

                    <button
                        type="button"
                        data-action="delete-exam"
                        data-id="${exam.id}">
                        Delete
                    </button>
                </article>
            `;
        }).join("")
        : `<p class="empty-state">No upcoming exams.</p>`;
}

/* =========================================================
   19. REVISION PLANNER
========================================================= */

function addRevision(data) {
    if (!data.title?.trim()) {
        showToast("Enter a revision topic.", "error");
        return;
    }

    appData.revisions.push({
        id: uid(),
        title: data.title.trim(),
        subjectId: data.subjectId || "",
        date: data.date || todayKey(),
        completed: false
    });

    saveData();
    renderRevisions();

    showToast("Revision added.");
}

function toggleRevision(id) {
    const revision = appData.revisions.find(
        item => item.id === id
    );

    if (!revision) return;

    revision.completed = !revision.completed;

    saveData();
    renderRevisions();
}

function deleteRevision(id) {
    appData.revisions = appData.revisions.filter(
        item => item.id !== id
    );

    saveData();
    renderRevisions();
}

function renderRevisions() {
    const container =
        getElement("revision-list") ||
        getElement("revision-container");

    if (!container) return;

    container.innerHTML = appData.revisions.length
        ? appData.revisions.map(item => `
            <article class="revision-item">
                <label>
                    <input
                        type="checkbox"
                        ${item.completed ? "checked" : ""}
                        data-action="toggle-revision"
                        data-id="${item.id}">

                    <span>${escapeHTML(item.title)}</span>
                </label>

                <small>${formatDate(item.date)}</small>

                <button
                    type="button"
                    data-action="delete-revision"
                    data-id="${item.id}">
                    Delete
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">No revision topics added.</p>`;
}

/* =========================================================
   20. CHAPTER MANAGER
========================================================= */

function addChapter(data) {
    if (!data.title?.trim()) {
        showToast("Enter a chapter name.", "error");
        return;
    }

    appData.chapters.push({
        id: uid(),
        title: data.title.trim(),
        subjectId: data.subjectId || "",
        completed: false,
        notes: data.notes || ""
    });

    saveData();
    renderChapters();

    showToast("Chapter added.");
}

function toggleChapter(id) {
    const chapter = appData.chapters.find(
        item => item.id === id
    );

    if (!chapter) return;

    chapter.completed = !chapter.completed;

    saveData();
    renderChapters();
}

function deleteChapter(id) {
    appData.chapters = appData.chapters.filter(
        item => item.id !== id
    );

    saveData();
    renderChapters();
}

function renderChapters() {
    const container =
        getElement("chapter-list") ||
        getElement("chapters-container");

    if (!container) return;

    container.innerHTML = appData.chapters.length
        ? appData.chapters.map(chapter => `
            <article class="chapter-item">
                <label>
                    <input
                        type="checkbox"
                        ${chapter.completed ? "checked" : ""}
                        data-action="toggle-chapter"
                        data-id="${chapter.id}">

                    <span>${escapeHTML(chapter.title)}</span>
                </label>

                <button
                    type="button"
                    data-action="delete-chapter"
                    data-id="${chapter.id}">
                    Delete
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">No chapters added yet.</p>`;
}

/* =========================================================
   21. STUDY JOURNAL
========================================================= */

function addJournalEntry(data) {
    if (!data.title?.trim() && !data.content?.trim()) {
        showToast("Write something before saving.", "error");
        return;
    }

    appData.journal.push({
        id: uid(),
        title: data.title || "Study Journal",
        content: data.content || "",
        date: todayKey(),
        createdAt: new Date().toISOString()
    });

    saveData();
    renderJournal();

    showToast("Journal entry saved.");
}

function deleteJournalEntry(id) {
    appData.journal = appData.journal.filter(
        item => item.id !== id
    );

    saveData();
    renderJournal();
}

function renderJournal() {
    const container =
        getElement("journal-list") ||
        getElement("journal-container");

    if (!container) return;

    container.innerHTML = appData.journal.length
        ? [...appData.journal].reverse().map(entry => `
            <article class="journal-entry">
                <h3>${escapeHTML(entry.title)}</h3>
                <small>${formatDate(entry.date)}</small>
                <p>${escapeHTML(entry.content)}</p>

                <button
                    type="button"
                    data-action="delete-journal"
                    data-id="${entry.id}">
                    Delete
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">Your journal is empty.</p>`;
}

/* =========================================================
   22. ACHIEVEMENTS
========================================================= */

const ACHIEVEMENT_RULES = [
    {
        id: "first-session",
        title: "First Step",
        description: "Complete your first study session.",
        check: () => appData.sessions.length >= 1
    },
    {
        id: "five-sessions",
        title: "Getting Started",
        description: "Complete 5 study sessions.",
        check: () => appData.sessions.length >= 5
    },
    {
        id: "ten-hours",
        title: "Study Champion",
        description: "Study for 10 hours in total.",
        check: () => getTotalStudyMinutes() >= 600
    },
    {
        id: "daily-goal",
        title: "Daily Goal",
        description: "Reach your daily study goal.",
        check: () =>
            getTodayStudyMinutes() >=
            Number(appData.settings.dailyGoal)
    },
    {
        id: "first-task",
        title: "Task Master",
        description: "Complete your first task.",
        check: () => appData.tasks.some(task => task.completed)
    },
    {
        id: "five-subjects",
        title: "Multi Subject",
        description: "Add five subjects.",
        check: () => appData.subjects.length >= 5
    }
];

function updateAchievements() {
    ACHIEVEMENT_RULES.forEach(rule => {
        if (
            rule.check() &&
            !appData.achievements.includes(rule.id)
        ) {
            appData.achievements.push(rule.id);

            showToast(`Achievement unlocked: ${rule.title}`);
        }
    });

    saveData();
    renderAchievements();
}

function renderAchievements() {
    const containers = [
        getElement("achievement-list"),
        getElement("achievements-container")
    ].filter(Boolean);

    const html = ACHIEVEMENT_RULES.map(rule => {
        const unlocked = appData.achievements.includes(rule.id);

        return `
            <article class="achievement-card ${unlocked ? "unlocked" : "locked"}">
                <div class="achievement-icon">
                    <i class="fa-solid fa-trophy"></i>
                </div>

                <h3>${escapeHTML(rule.title)}</h3>
                <p>${escapeHTML(rule.description)}</p>

                <small>
                    ${unlocked ? "Unlocked" : "Locked"}
                </small>
            </article>
        `;
    }).join("");

    containers.forEach(container => {
        container.innerHTML = html;
    });
}

/* =========================================================
   23. MOTIVATION
========================================================= */

const MOTIVATIONAL_QUOTES = [
    "Small progress every day adds up to big results.",
    "Your future is created by what you do today.",
    "Focus on progress, not perfection.",
    "Every study session brings you one step closer.",
    "Consistency is more powerful than occasional intensity.",
    "Believe in your ability to learn and improve.",
    "One focused hour can make a meaningful difference.",
    "Start where you are. Use what you have. Do what you can.",
    "Learning is a journey, not a race.",
    "Make today a productive day."
];

function renderMotivation() {
    const quote =
        MOTIVATIONAL_QUOTES[
            new Date().getDate() % MOTIVATIONAL_QUOTES.length
        ];

    [
        "daily-motivation",
        "motivation-quote",
        "daily-quote"
    ].forEach(id => setText(id, quote));
}

function newMotivation() {
    const quote = MOTIVATIONAL_QUOTES[
        Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)
    ];

    [
        "daily-motivation",
        "motivation-quote",
        "daily-quote"
    ].forEach(id => setText(id, quote));
}

/* =========================================================
   24. DISTRACTION TRACKER
========================================================= */

function addDistraction(data) {
    const title = data.title?.trim();

    if (!title) {
        showToast("Enter a distraction name.", "error");
        return;
    }

    appData.distractions.push({
        id: uid(),
        title,
        duration: Number(data.duration) || 0,
        date: todayKey(),
        createdAt: new Date().toISOString()
    });

    saveData();
    renderDistractions();

    showToast("Distraction recorded.");
}

function deleteDistraction(id) {
    appData.distractions = appData.distractions.filter(
        item => item.id !== id
    );

    saveData();
    renderDistractions();
}

function renderDistractions() {
    const container =
        getElement("distraction-list") ||
        getElement("distractions-container");

    if (!container) return;

    container.innerHTML = appData.distractions.length
        ? [...appData.distractions].reverse().map(item => `
            <article class="distraction-item">
                <div>
                    <h3>${escapeHTML(item.title)}</h3>
                    <small>${formatDate(item.date)}</small>
                </div>

                <strong>${item.duration} min</strong>

                <button
                    type="button"
                    data-action="delete-distraction"
                    data-id="${item.id}">
                    Delete
                </button>
            </article>
        `).join("")
        : `<p class="empty-state">No distractions recorded.</p>`;
}

/* =========================================================
   25. PROFILE
========================================================= */

function saveProfile(data) {
    appData.profile.name = data.name || "Student";
    appData.profile.email = data.email || "";
    appData.profile.school = data.school || "";

    saveData();

    showToast("Profile updated.");
}

function loadProfile() {
    const fields = {
        "profile-name": appData.profile.name,
        "profile-email": appData.profile.email,
        "profile-school": appData.profile.school
    };

    Object.entries(fields).forEach(([id, value]) => {
        const element = getElement(id);

        if (element) element.value = value || "";
    });

    [
        "user-name",
        "profile-display-name"
    ].forEach(id => setText(id, appData.profile.name));
}

/* =========================================================
   26. THEME AND ACCENT SETTINGS
========================================================= */

function applyTheme(theme) {
    const selectedTheme =
        theme === "dark" ? "dark" : "light";

    document.documentElement.dataset.theme = selectedTheme;
    document.body.classList.toggle(
        "dark-mode",
        selectedTheme === "dark"
    );

    appData.settings.theme = selectedTheme;

    const select = getElement("theme-select");

    if (select) select.value = selectedTheme;

    saveData();
}

function applyAccent(accent) {
    const accents = {
        indigo: "#536DFE",
        emerald: "#10B981",
        amber: "#F59E0B"
    };

    const color = accents[accent] || accents.indigo;

    document.documentElement.style.setProperty(
        "--primary",
        color
    );

    document.documentElement.style.setProperty(
        "--accent",
        color
    );

    appData.settings.accent = accent;

    saveData();
}

function loadSettings() {
    applyTheme(appData.settings.theme);
    applyAccent(appData.settings.accent);

    const goalInput = getElement("daily-goal");

    if (goalInput) {
        goalInput.value = appData.settings.dailyGoal;
    }

    const notificationInput =
        getElement("notifications-toggle");

    if (notificationInput) {
        notificationInput.checked =
            appData.settings.notifications;
    }
}

function saveSettings() {
    const goalInput = getElement("daily-goal");

    if (goalInput) {
        appData.settings.dailyGoal =
            Math.max(1, Number(goalInput.value) || 180);
    }

    const notificationInput =
        getElement("notifications-toggle");

    if (notificationInput) {
        appData.settings.notifications =
            notificationInput.checked;
    }

    saveData();
    renderDashboard();

    showToast("Settings saved.");
}

/* =========================================================
   27. SEARCH
========================================================= */

function openSearch() {
    const overlay =
        getElement("search-overlay") ||
        getElement("search-modal");

    if (!overlay) return;

    overlay.classList.add("active");
    overlay.classList.add("show");

    const input =
        getElement("global-search") ||
        getElement("search-input");

    if (input) input.focus();
}

function closeSearch() {
    const overlay =
        getElement("search-overlay") ||
        getElement("search-modal");

    if (overlay) {
        overlay.classList.remove("active");
        overlay.classList.remove("show");
    }
}

function searchApp(query) {
    const term = query.trim().toLowerCase();

    const results = [];

    appData.subjects.forEach(item => {
        if (item.name.toLowerCase().includes(term)) {
            results.push({
                title: item.name,
                type: "Subject",
                page: "subjects"
            });
        }
    });

    appData.tasks.forEach(item => {
        if (item.title.toLowerCase().includes(term)) {
            results.push({
                title: item.title,
                type: "Task",
                page: "tasks"
            });
        }
    });

    appData.sessions.forEach(item => {
        if (
            item.title.toLowerCase().includes(term) ||
            item.subjectName.toLowerCase().includes(term)
        ) {
            results.push({
                title: item.title,
                type: "Study Session",
                page: "history"
            });
        }
    });

    const container =
        getElement("search-results") ||
        getElement("global-search-results");

    if (!container) return;

    container.innerHTML = results.length
        ? results.map(result => `
            <button
                type="button"
                class="search-result"
                data-action="search-navigate"
                data-page="${result.page}">
                <span>${escapeHTML(result.title)}</span>
                <small>${escapeHTML(result.type)}</small>
            </button>
        `).join("")
        : `<p class="empty-state">No results found.</p>`;
}

/* =========================================================
   28. NOTIFICATIONS
========================================================= */

function openNotifications() {
    const overlay =
        getElement("notification-overlay") ||
        getElement("notifications-overlay");

    if (overlay) {
        overlay.classList.add("active");
        overlay.classList.add("show");
    }
}

function closeNotifications() {
    const overlay =
        getElement("notification-overlay") ||
        getElement("notifications-overlay");

    if (overlay) {
        overlay.classList.remove("active");
        overlay.classList.remove("show");
    }
}

async function requestNotificationPermission() {
    if (!("Notification" in window)) {
        showToast("Notifications are not supported here.", "error");
        return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
        showToast("Notifications enabled.");
    } else {
        showToast("Notification permission not granted.", "error");
    }
}

/* =========================================================
   29. MODAL SYSTEM
========================================================= */

function openModal(title, content) {
    const modal =
        getElement("global-modal") ||
        getElement("modal");

    if (!modal) return;

    const modalTitle =
        getElement("modal-title");

    const modalBody =
        getElement("modal-body");

    if (modalTitle) modalTitle.textContent = title;
    if (modalBody) modalBody.innerHTML = content;

    modal.classList.add("active");
    modal.classList.add("show");
}

function closeModal() {
    const modal =
        getElement("global-modal") ||
        getElement("modal");

    if (modal) {
        modal.classList.remove("active");
        modal.classList.remove("show");
    }
}

/* =========================================================
   30. CONFIRMATION
========================================================= */

function confirmAction(message, callback) {
    const overlay =
        getElement("confirmation-overlay") ||
        getElement("confirm-overlay");

    if (!overlay) {
        if (confirm(message)) callback();
        return;
    }

    const messageElement =
        getElement("confirmation-message");

    if (messageElement) {
        messageElement.textContent = message;
    }

    overlay.classList.add("active");

    const confirmButton =
        getElement("confirm-action");

    if (confirmButton) {
        confirmButton.onclick = () => {
            callback();
            overlay.classList.remove("active");
        };
    }
}

/* =========================================================
   31. DATA EXPORT — JSON
========================================================= */

function exportJSON() {
    const data = JSON.stringify(appData, null, 2);

    downloadFile(
        data,
        `focusly-backup-${todayKey()}.json`,
        "application/json"
    );

    showToast("Backup downloaded.");
}

function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], {
        type: mimeType
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}

/* =========================================================
   32. DATA EXPORT — CSV
========================================================= */

function exportCSV() {
    const headers = [
        "Date",
        "Subject",
        "Title",
        "Duration",
        "Notes"
    ];

    const rows = appData.sessions.map(session => [
        session.date,
        session.subjectName,
        session.title,
        session.duration,
        session.notes
    ]);

    const csv = [
        headers,
        ...rows
    ].map(row =>
        row.map(value =>
            `"${String(value ?? "").replace(/"/g, '""')}"`
        ).join(",")
    ).join("\n");

    downloadFile(
        "\uFEFF" + csv,
        `focusly-study-history-${todayKey()}.csv`,
        "text/csv;charset=utf-8"
    );

    showToast("CSV exported.");
}

/* =========================================================
   33. DATA IMPORT
========================================================= */

function importJSON(file) {
    if (!file) return;

    const reader = new FileReader();

    reader.onload = event => {
        try {
            const imported = JSON.parse(event.target.result);

            if (
                !imported ||
                typeof imported !== "object" ||
                !Array.isArray(imported.sessions)
            ) {
                throw new Error("Invalid backup file.");
            }

            confirmAction(
                "Importing this backup will replace your current data. Continue?",
                () => {
                    appData = {
                        ...structuredClone(DEFAULT_DATA),
                        ...imported
                    };

                    saveData();
                    updateApp();
                    loadSettings();
                    loadProfile();
                    updateSubjectDropdowns();

                    showToast("Backup imported successfully.");
                }
            );
        } catch (error) {
            showToast("Invalid backup file.", "error");
            console.error(error);
        }
    };

    reader.readAsText(file);
}

/* =========================================================
   34. RESET APP DATA
========================================================= */

function resetAppData() {
    confirmAction(
        "Are you sure you want to reset all Focusly data? This cannot be undone.",
        () => {
            appData = structuredClone(DEFAULT_DATA);

            saveData();

            pauseTimer();
            timerRemaining = TIMER_MODES.focus;
            currentTimerMode = "focus";

            updateApp();
            loadSettings();
            loadProfile();
            updateSubjectDropdowns();
            updateTimerDisplay();

            showToast("All app data has been reset.");
        }
    );
}

/* =========================================================
   35. FORM HANDLERS
========================================================= */

function getFormData(form) {
    return Object.fromEntries(
        new FormData(form).entries()
    );
}

function setupForms() {
    const formHandlers = {
        "session-form": data => addStudySession(data),
        "subject-form": data => addSubject(data),
        "task-form": data => addTask(data),
        "goal-form": data => addGoal(data),
        "schedule-form": data => addSchedule(data),
        "exam-form": data => addExam(data),
        "revision-form": data => addRevision(data),
        "chapter-form": data => addChapter(data),
        "journal-form": data => addJournalEntry(data),
        "distraction-form": data => addDistraction(data)
    };

    Object.entries(formHandlers).forEach(([id, handler]) => {
        const form = getElement(id);

        if (!form) return;

        form.addEventListener("submit", event => {
            event.preventDefault();

            const data = getFormData(form);

            handler(data);

            form.reset();
        });
    });

    const profileForm = getElement("profile-form");

    if (profileForm) {
        profileForm.addEventListener("submit", event => {
            event.preventDefault();

            saveProfile(getFormData(profileForm));
        });
    }
}

/* =========================================================
   36. GLOBAL ACTION HANDLER
========================================================= */

function setupGlobalActions() {
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        switch (action) {
            case "delete-subject":
                deleteSubject(id);
                break;

            case "delete-session":
                deleteSession(id);
                break;

            case "toggle-task":
                toggleTask(id);
                break;

            case "delete-task":
                deleteTask(id);
                break;

            case "goal-progress":
                updateGoalProgress(id);
                break;

            case "delete-goal":
                deleteGoal(id);
                break;

            case "delete-schedule":
                deleteSchedule(id);
                break;

            case "delete-exam":
                deleteExam(id);
                break;

            case "toggle-revision":
                toggleRevision(id);
                break;

            case "delete-revision":
                deleteRevision(id);
                break;

            case "toggle-chapter":
                toggleChapter(id);
                break;

            case "delete-chapter":
                deleteChapter(id);
                break;

            case "delete-journal":
                deleteJournalEntry(id);
                break;

            case "delete-distraction":
                deleteDistraction(id);
                break;

            case "search-navigate":
                navigateTo(button.dataset.page);
                closeSearch();
                break;

            case "close-modal":
                closeModal();
                break;

            case "close-search":
                closeSearch();
                break;

            case "close-notifications":
                closeNotifications();
                break;

            case "new-motivation":
                newMotivation();
                break;

            case "export-json":
                exportJSON();
                break;

            case "export-csv":
                exportCSV();
                break;

            case "reset-data":
                resetAppData();
                break;

            case "open-search":
                openSearch();
                break;

            case "open-notifications":
                openNotifications();
                break;

            case "timer-start":
                startTimer();
                break;

            case "timer-pause":
                pauseTimer();
                break;

            case "timer-reset":
                resetTimer();
                break;

            case "timer-finish":
                finishTimer();
                break;

            case "calendar-previous":
                changeCalendarMonth(-1);
                break;

            case "calendar-next":
                changeCalendarMonth(1);
                break;

            case "save-settings":
                saveSettings();
                break;
        }
    });
}

/* =========================================================
   37. TIMER BUTTONS AND MODE SELECTORS
========================================================= */

function setupTimerControls() {
    const start = getElement("timer-start");
    const pause = getElement("timer-pause");
    const reset = getElement("timer-reset");
    const finish = getElement("timer-finish");

    start?.addEventListener("click", startTimer);
    pause?.addEventListener("click", pauseTimer);
    reset?.addEventListener("click", resetTimer);
    finish?.addEventListener("click", finishTimer);

    $$("[data-timer-mode]").forEach(button => {
        button.addEventListener("click", () => {
            setTimerMode(button.dataset.timerMode);
        });
    });
}

/* =========================================================
   38. FILTERS AND SEARCH INPUTS
========================================================= */

function setupFilters() {
    $$("[data-task-filter]").forEach(button => {
        button.addEventListener("click", () => {
            setTaskFilter(button.dataset.taskFilter);
        });
    });

    const taskSearch =
        getElement("task-search") ||
        getElement("session-search");

    taskSearch?.addEventListener("input", event => {
        currentSearchTerm = event.target.value;
        renderTasks();
    });

    const globalSearch =
        getElement("global-search") ||
        getElement("search-input");

    globalSearch?.addEventListener("input", event => {
        searchApp(event.target.value);
    });
}

/* =========================================================
   39. SETTINGS CONTROLS
========================================================= */

function setupSettings() {
    const themeSelect = getElement("theme-select");

    themeSelect?.addEventListener("change", event => {
        applyTheme(event.target.value);
    });

    $$("[data-accent]").forEach(button => {
        button.addEventListener("click", () => {
            applyAccent(button.dataset.accent);
        });
    });

    const saveButton = getElement("save-settings");

    saveButton?.addEventListener("click", saveSettings);

    const notificationButton =
        getElement("enable-notifications");

    notificationButton?.addEventListener(
        "click",
        requestNotificationPermission
    );
}

/* =========================================================
   40. DATA CENTER CONTROLS
========================================================= */

function setupDataCenter() {
    getElement("export-data")?.addEventListener(
        "click",
        exportJSON
    );

    getElement("export-csv")?.addEventListener(
        "click",
        exportCSV
    );

    getElement("reset-data")?.addEventListener(
        "click",
        resetAppData
    );

    const importInput = getElement("import-file");

    importInput?.addEventListener("change", event => {
        const file = event.target.files?.[0];

        if (file) {
            importJSON(file);
        }

        event.target.value = "";
    });
}

/* =========================================================
   41. KEYBOARD SHORTCUTS
========================================================= */

function setupKeyboardShortcuts() {
    document.addEventListener("keydown", event => {
        if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "k"
        ) {
            event.preventDefault();
            openSearch();
        }

        if (event.key === "Escape") {
            closeSearch();
            closeModal();
            closeNotifications();
        }
    });
}

/* =========================================================
   42. CALENDAR DATE CLICK
========================================================= */

function setupCalendarClicks() {
    document.addEventListener("click", event => {
        const day = event.target.closest("[data-calendar-date]");

        if (!day) return;

        const date = day.dataset.calendarDate;

        const sessions = appData.sessions.filter(
            session => session.date === date
        );

        const total = sessions.reduce(
            (sum, session) =>
                sum + Number(session.duration || 0),
            0
        );

        openModal(
            formatDate(date),
            `
                <p><strong>Total study time:</strong>
                    ${formatDuration(total)}
                </p>

                <h4>Sessions</h4>

                ${
                    sessions.length
                        ? sessions.map(session => `
                            <p>
                                ${escapeHTML(session.subjectName)}
                                — ${formatDuration(session.duration)}
                            </p>
                        `).join("")
                        : "<p>No study sessions on this date.</p>"
                }
            `
        );
    });
}

/* =========================================================
   43. ACCORDION SUPPORT
========================================================= */

function setupAccordions() {
    $$("[data-accordion]").forEach(button => {
        button.addEventListener("click", () => {
            const targetId = button.dataset.accordion;
            const target = getElement(targetId);

            if (!target) return;

            target.classList.toggle("open");
            button.classList.toggle("active");
        });
    });
}

/* =========================================================
   44. THEME INITIALIZATION
========================================================= */

function initializeTheme() {
    loadSettings();
}

/* =========================================================
   45. INITIAL RENDER
========================================================= */

function initialRender() {
    updateLiveClock();

    renderDashboard();
    renderSubjects();
    renderTasks();
    renderGoals();
    renderCalendar();
    renderHistory();
    renderAnalytics();
    renderSchedule();
    renderExams();
    renderRevisions();
    renderChapters();
    renderJournal();
    renderDistractions();
    renderAchievements();
    renderMotivation();

    updateSubjectDropdowns();
    loadProfile();

    restoreTimer();
}

/* =========================================================
   46. APPLICATION INITIALIZATION
========================================================= */

function initializeFocusly() {
    console.log("Focusly is initializing...");

    setupNavigation();
    setupForms();
    setupGlobalActions();

    setupTimerControls();
    setupFilters();
    setupSettings();
    setupDataCenter();

    setupKeyboardShortcuts();
    setupCalendarClicks();
    setupAccordions();

    initializeTheme();
    initialRender();

    console.log("Focusly initialized successfully.");
}

/* =========================================================
   47. START APPLICATION
========================================================= */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeFocusly
    );
} else {
    initializeFocusly();
}