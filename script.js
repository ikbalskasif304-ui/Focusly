/* =========================================================
   FOCUSLY — SMART STUDY PLANNER
   Version: 1.0
   Storage: LocalStorage
========================================================= */

"use strict";

/* =========================
   1. CONFIGURATION
========================= */

const CONFIG = {
    appName: "Focusly",
    storageKey: "focusly_app_data",
    version: "1.0",
    defaultGoal: 4,
    maxHistory: 100
};

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

const today = () => new Date().toISOString().split("T")[0];

const createId = () =>
    `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;


/* =========================
   2. DEFAULT DATA
========================= */

const defaultData = {
    version: CONFIG.version,

    settings: {
        theme: "light",
        language: "en",
        dailyGoal: CONFIG.defaultGoal,
        notifications: true,
        sound: true
    },

    subjects: [
        { id: "sub1", name: "Mathematics", color: "#6366F1" },
        { id: "sub2", name: "Science", color: "#0EA5E9" },
        { id: "sub3", name: "English", color: "#F59E0B" },
        { id: "sub4", name: "Computer", color: "#10B981" }
    ],

    sessions: [],

    tasks: [],

    history: [],

    achievements: [],

    lastActive: today()
};


/* =========================
   3. STORAGE MANAGER
========================= */

const Storage = {

    load() {
        try {
            const saved = localStorage.getItem(CONFIG.storageKey);

            if (!saved) {
                return structuredClone(defaultData);
            }

            const parsed = JSON.parse(saved);

            return {
                ...structuredClone(defaultData),
                ...parsed,
                settings: {
                    ...defaultData.settings,
                    ...(parsed.settings || {})
                },
                subjects: parsed.subjects || [],
                sessions: parsed.sessions || [],
                tasks: parsed.tasks || [],
                history: parsed.history || [],
                achievements: parsed.achievements || []
            };

        } catch (error) {
            console.error("Storage loading failed:", error);
            return structuredClone(defaultData);
        }
    },

    save() {
        try {
            appData.lastActive = today();

            localStorage.setItem(
                CONFIG.storageKey,
                JSON.stringify(appData)
            );

            return true;

        } catch (error) {
            console.error("Storage saving failed:", error);

            showToast("Unable to save data. Storage may be full.", "error");

            return false;
        }
    },

    reset() {
        localStorage.removeItem(CONFIG.storageKey);
        appData = structuredClone(defaultData);
        this.save();
    }
};

let appData = Storage.load();


/* =========================
   4. TOAST NOTIFICATIONS
========================= */

function showToast(message, type = "success") {

    let container = $("#toast-container");

    if (!container) {
        container = document.createElement("div");
        container.id = "toast-container";

        Object.assign(container.style, {
            position: "fixed",
            bottom: "25px",
            right: "20px",
            zIndex: "99999"
        });

        document.body.appendChild(container);
    }

    const toast = document.createElement("div");

    toast.textContent = message;

    Object.assign(toast.style, {
        padding: "13px 20px",
        marginTop: "10px",
        borderRadius: "12px",
        background: type === "error" ? "#DC2626" : "#16A34A",
        color: "#fff",
        fontSize: "14px",
        boxShadow: "0 5px 20px rgba(0,0,0,.15)",
        animation: "focuslyToast .3s ease"
    });

    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 3000);
}


/* =========================
   5. DATE UTILITIES
========================= */

function formatDate(date) {

    return new Date(date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

function getWeekDates() {

    const dates = [];
    const current = new Date();

    const day = current.getDay();
    const difference = day === 0 ? -6 : 1 - day;

    current.setDate(current.getDate() + difference);

    for (let i = 0; i < 7; i++) {

        const date = new Date(current);

        date.setDate(current.getDate() + i);

        dates.push(date.toISOString().split("T")[0]);
    }

    return dates;
}


/* =========================
   6. STUDY SESSION MANAGER
========================= */

const SessionManager = {

    add(session) {

        if (!session.subject || !session.duration) {
            showToast("Please complete all required fields.", "error");
            return false;
        }

        const duration = Number(session.duration);

        if (!Number.isFinite(duration) || duration <= 0) {
            showToast("Enter a valid study duration.", "error");
            return false;
        }

        const newSession = {
            id: createId(),
            subject: session.subject,
            duration,
            date: session.date || today(),
            startTime: session.startTime || "",
            notes: session.notes || "",
            createdAt: new Date().toISOString()
        };

        appData.sessions.push(newSession);

        appData.history.push({
            id: createId(),
            action: "session_added",
            date: new Date().toISOString(),
            details: `${newSession.subject}: ${duration} minutes`
        });

        Storage.save();

        showToast("Study session added successfully!");

        Dashboard.render();

        return true;
    },

    update(id, updatedData) {

        const index = appData.sessions.findIndex(
            session => session.id === id
        );

        if (index === -1) return false;

        appData.sessions[index] = {
            ...appData.sessions[index],
            ...updatedData
        };

        Storage.save();

        Dashboard.render();

        showToast("Session updated successfully!");

        return true;
    },

    delete(id) {

        const confirmed = confirm(
            "Are you sure you want to delete this study session?"
        );

        if (!confirmed) return;

        appData.sessions = appData.sessions.filter(
            session => session.id !== id
        );

        Storage.save();

        Dashboard.render();

        showToast("Session deleted.");
    },

    getTodayMinutes() {

        return appData.sessions
            .filter(session => session.date === today())
            .reduce((total, session) => total + Number(session.duration), 0);
    },

    getTotalMinutes() {

        return appData.sessions.reduce(
            (total, session) => total + Number(session.duration),
            0
        );
    },

    getSubjectMinutes(subject) {

        return appData.sessions
            .filter(session => session.subject === subject)
            .reduce(
                (total, session) => total + Number(session.duration),
                0
            );
    }
};


/* =========================
   7. SUBJECT MANAGER
========================= */

const SubjectManager = {

    add(name, color = "#6366F1") {

        const subjectName = name.trim();

        if (!subjectName) {
            showToast("Enter a subject name.", "error");
            return;
        }

        const exists = appData.subjects.some(
            subject =>
                subject.name.toLowerCase() === subjectName.toLowerCase()
        );

        if (exists) {
            showToast("This subject already exists.", "error");
            return;
        }

        appData.subjects.push({
            id: createId(),
            name: subjectName,
            color
        });

        Storage.save();

        this.render();

        showToast("Subject added!");
    },

    delete(id) {

        const subject = appData.subjects.find(
            item => item.id === id
        );

        if (!subject) return;

        const used = appData.sessions.some(
            session => session.subject === subject.name
        );

        if (used) {
            showToast(
                "This subject has study history and cannot be deleted.",
                "error"
            );
            return;
        }

        if (!confirm("Delete this subject?")) return;

        appData.subjects = appData.subjects.filter(
            item => item.id !== id
        );

        Storage.save();

        this.render();

        showToast("Subject deleted.");
    },

    render() {

        const container = $("#subject-list");

        if (!container) return;

        container.replaceChildren();

        appData.subjects.forEach(subject => {

            const item = document.createElement("div");

            item.className = "subject-item";

            const name = document.createElement("span");

            name.textContent = subject.name;

            name.style.color = subject.color;

            const remove = document.createElement("button");

            remove.textContent = "Delete";

            remove.addEventListener("click", () => {
                this.delete(subject.id);
            });

            item.append(name, remove);

            container.appendChild(item);
        });

        const select = $("#session-subject");

        if (select) {

            const current = select.value;

            select.replaceChildren();

            appData.subjects.forEach(subject => {

                const option = document.createElement("option");

                option.value = subject.name;
                option.textContent = subject.name;

                select.appendChild(option);
            });

            if (appData.subjects.some(s => s.name === current)) {
                select.value = current;
            }
        }
    }
};


/* =========================
   8. TASK MANAGER
========================= */

const TaskManager = {

    add(title, date = today()) {

        title = title.trim();

        if (!title) {
            showToast("Enter a task name.", "error");
            return;
        }

        appData.tasks.push({
            id: createId(),
            title,
            date,
            completed: false,
            createdAt: new Date().toISOString()
        });

        Storage.save();

        this.render();

        showToast("Task added successfully!");
    },

    toggle(id) {

        const task = appData.tasks.find(
            item => item.id === id
        );

        if (!task) return;

        task.completed = !task.completed;

        Storage.save();

        this.render();

        Dashboard.render();
    },

    delete(id) {

        appData.tasks = appData.tasks.filter(
            task => task.id !== id
        );

        Storage.save();

        this.render();

        showToast("Task removed.");
    },

    render() {

        const container = $("#task-list");

        if (!container) return;

        container.replaceChildren();

        const sorted = [...appData.tasks].sort(
            (a, b) => a.date.localeCompare(b.date)
        );

        sorted.forEach(task => {

            const item = document.createElement("div");

            item.className = "task-item";

            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";
            checkbox.checked = task.completed;

            checkbox.addEventListener("change", () => {
                this.toggle(task.id);
            });

            const title = document.createElement("span");

            title.textContent = task.title;

            if (task.completed) {
                title.style.textDecoration = "line-through";
                title.style.opacity = "0.5";
            }

            const date = document.createElement("small");

            date.textContent = formatDate(task.date);

            const remove = document.createElement("button");

            remove.textContent = "×";

            remove.setAttribute("aria-label", "Delete task");

            remove.addEventListener("click", () => {
                this.delete(task.id);
            });

            item.append(checkbox, title, date, remove);

            container.appendChild(item);
        });
    }
};


/* =========================
   9. DASHBOARD
========================= */

const Dashboard = {

    render() {

        const todayMinutes = SessionManager.getTodayMinutes();

        const totalMinutes = SessionManager.getTotalMinutes();

        const goal = Number(appData.settings.dailyGoal) * 60;

        const progress = goal > 0
            ? Math.min((todayMinutes / goal) * 100, 100)
            : 0;

        this.updateText("#today-study-time", this.formatTime(todayMinutes));

        this.updateText("#total-study-time", this.formatTime(totalMinutes));

        this.updateText("#today-goal", `${Math.round(progress)}%`);

        this.updateText(
            "#completed-tasks",
            appData.tasks.filter(task => task.completed).length
        );

        this.updateText(
            "#total-sessions",
            appData.sessions.length
        );

        const bar = $("#daily-progress");

        if (bar) {
            bar.style.width = `${progress}%`;
            bar.setAttribute("aria-valuenow", progress);
        }

        this.renderRecentSessions();
        this.renderWeeklyProgress();
    },

    updateText(selector, value) {

        const element = $(selector);

        if (element) {
            element.textContent = value;
        }
    },

    formatTime(minutes) {

        const hours = Math.floor(minutes / 60);

        const remaining = minutes % 60;

        if (hours === 0) return `${remaining} min`;

        return `${hours}h ${remaining}m`;
    },

    renderRecentSessions() {

        const container = $("#recent-sessions");

        if (!container) return;

        container.replaceChildren();

        const recent = [...appData.sessions]
            .sort((a, b) =>
                new Date(b.createdAt) - new Date(a.createdAt)
            )
            .slice(0, 5);

        recent.forEach(session => {

            const item = document.createElement("div");

            item.className = "recent-session";

            const name = document.createElement("span");

            name.textContent = session.subject;

            const duration = document.createElement("span");

            duration.textContent = `${session.duration} min`;

            item.append(name, duration);

            container.appendChild(item);
        });
    },

    renderWeeklyProgress() {

        const container = $("#weekly-progress");

        if (!container) return;

        container.replaceChildren();

        const dates = getWeekDates();

        dates.forEach(date => {

            const minutes = appData.sessions
                .filter(session => session.date === date)
                .reduce(
                    (sum, session) => sum + Number(session.duration),
                    0
                );

            const day = document.createElement("div");

            day.className = "weekly-day";

            const label = document.createElement("span");

            label.textContent = new Date(date)
                .toLocaleDateString("en-US", { weekday: "short" });

            const value = document.createElement("span");

            value.textContent = `${minutes}m`;

            day.append(label, value);

            container.appendChild(day);
        });
    }
};


/* =========================
   10. STATISTICS
========================= */

const Statistics = {

    getWeeklyMinutes() {

        const dates = getWeekDates();

        return dates.map(date => ({

            date,

            minutes: appData.sessions
                .filter(session => session.date === date)
                .reduce(
                    (sum, session) => sum + Number(session.duration),
                    0
                )

        }));
    },

    getSubjectDistribution() {

        return appData.subjects.map(subject => ({

            name: subject.name,

            minutes: SessionManager.getSubjectMinutes(subject.name),

            color: subject.color

        }));
    },

    getCompletionRate() {

        if (appData.tasks.length === 0) return 0;

        const completed = appData.tasks.filter(
            task => task.completed
        ).length;

        return Math.round(
            (completed / appData.tasks.length) * 100
        );
    },

    render() {

        this.renderSubjectStats();

        this.renderWeeklyStats();
    },

    renderSubjectStats() {

        const container = $("#subject-statistics");

        if (!container) return;

        container.replaceChildren();

        this.getSubjectDistribution().forEach(subject => {

            const row = document.createElement("div");

            row.className = "stat-row";

            const label = document.createElement("span");

            label.textContent = subject.name;

            const value = document.createElement("span");

            value.textContent =
                `${Dashboard.formatTime(subject.minutes)}`;

            row.append(label, value);

            container.appendChild(row);
        });
    },

    renderWeeklyStats() {

        const container = $("#weekly-statistics");

        if (!container) return;

        container.replaceChildren();

        this.getWeeklyMinutes().forEach(day => {

            const row = document.createElement("div");

            row.className = "stat-row";

            const label = document.createElement("span");

            label.textContent = formatDate(day.date);

            const value = document.createElement("span");

            value.textContent = `${day.minutes} min`;

            row.append(label, value);

            container.appendChild(row);
        });
    }
};


/* =========================
   11. STUDY TIMER
========================= */

const StudyTimer = {

    seconds: 0,

    interval: null,

    running: false,

    start() {

        if (this.running) return;

        this.running = true;

        this.interval = setInterval(() => {

            this.seconds++;

            this.update();

        }, 1000);

        showToast("Study timer started.");
    },

    pause() {

        clearInterval(this.interval);

        this.running = false;

        showToast("Timer paused.");
    },

    reset() {

        clearInterval(this.interval);

        this.seconds = 0;

        this.running = false;

        this.update();
    },

    update() {

        const display = $("#study-timer");

        if (!display) return;

        const hours = Math.floor(this.seconds / 3600);

        const minutes = Math.floor((this.seconds % 3600) / 60);

        const seconds = this.seconds % 60;

        display.textContent = [
            hours,
            minutes,
            seconds
        ].map(value => String(value).padStart(2, "0")).join(":");
    },

    finish() {

        if (this.seconds < 60) {
            showToast("Study for at least one minute first.", "error");
            return;
        }

        const minutes = Math.round(this.seconds / 60);

        this.pause();

        const subject = $("#timer-subject")?.value;

        if (!subject) {
            showToast("Please select a subject.", "error");
            return;
        }

        SessionManager.add({
            subject,
            duration: minutes,
            date: today()
        });

        this.reset();
    }
};


/* =========================
   12. SETTINGS MANAGER
========================= */

const SettingsManager = {

    update(key, value) {

        const allowed = [
            "theme",
            "language",
            "dailyGoal",
            "notifications",
            "sound"
        ];

        if (!allowed.includes(key)) return;

        if (key === "dailyGoal") {

            value = Number(value);

            if (!Number.isFinite(value) || value < 1 || value > 24) {
                showToast("Daily goal must be between 1 and 24 hours.", "error");
                return;
            }
        }

        appData.settings[key] = value;

        Storage.save();

        if (key === "theme") {
            this.applyTheme();
        }

        Dashboard.render();

        showToast("Settings saved.");
    },

    applyTheme() {

        document.documentElement.setAttribute(
            "data-theme",
            appData.settings.theme
        );

        document.body.classList.toggle(
            "dark-mode",
            appData.settings.theme === "dark"
        );
    },

    initialize() {

        this.applyTheme();

        const themeSelect = $("#theme-select");

        if (themeSelect) {
            themeSelect.value = appData.settings.theme;
        }

        const goalInput = $("#daily-goal");

        if (goalInput) {
            goalInput.value = appData.settings.dailyGoal;
        }
    }
};


/* =========================
   13. SEARCH AND FILTER
========================= */

const SearchManager = {

    searchSessions(query) {

        query = query.toLowerCase().trim();

        return appData.sessions.filter(session =>
            session.subject.toLowerCase().includes(query) ||
            session.notes.toLowerCase().includes(query)
        );
    },

    filterByDate(date) {

        return appData.sessions.filter(
            session => session.date === date
        );
    },

    renderResults(results) {

        const container = $("#search-results");

        if (!container) return;

        container.replaceChildren();

        if (!results.length) {

            const empty = document.createElement("p");

            empty.textContent = "No study sessions found.";

            container.appendChild(empty);

            return;
        }

        results.forEach(session => {

            const item = document.createElement("div");

            item.className = "search-result";

            const name = document.createElement("strong");

            name.textContent = session.subject;

            const info = document.createElement("span");

            info.textContent =
                `${session.duration} minutes · ${formatDate(session.date)}`;

            item.append(name, info);

            container.appendChild(item);
        });
    }
};


/* =========================
   14. ACHIEVEMENT SYSTEM
========================= */

const AchievementManager = {

    check() {

        const total = SessionManager.getTotalMinutes();

        const achievements = [

            {
                id: "first_session",
                title: "First Step",
                condition: appData.sessions.length >= 1
            },

            {
                id: "five_hours",
                title: "Five Hour Champion",
                condition: total >= 300
            },

            {
                id: "ten_sessions",
                title: "Consistency Starter",
                condition: appData.sessions.length >= 10
            },

            {
                id: "daily_goal",
                title: "Daily Goal Achiever",
                condition: SessionManager.getTodayMinutes() >=
                    appData.settings.dailyGoal * 60
            }
        ];

        achievements.forEach(item => {

            const alreadyUnlocked = appData.achievements.some(
                achievement => achievement.id === item.id
            );

            if (item.condition && !alreadyUnlocked) {

                appData.achievements.push({
                    id: item.id,
                    title: item.title,
                    unlockedAt: new Date().toISOString()
                });

                showToast(`Achievement unlocked: ${item.title}!`);
            }
        });

        Storage.save();
    },

    render() {

        const container = $("#achievement-list");

        if (!container) return;

        container.replaceChildren();

        this.check();

        appData.achievements.forEach(achievement => {

            const item = document.createElement("div");

            item.className = "achievement-card";

            item.textContent = `🏆 ${achievement.title}`;

            container.appendChild(item);
        });
    }
};


/* =========================
   15. MOTIVATIONAL MESSAGES
========================= */

const Motivation = {

    messages: [

        "Small progress is still progress.",

        "Your future is created by what you do today.",

        "Stay focused. Your goals are worth it.",

        "Consistency is more powerful than motivation.",

        "Every study session takes you one step forward.",

        "Believe in your ability to learn.",

        "Great things take time. Keep going.",

        "Focus on progress, not perfection.",

        "Learn something new every day.",

        "Your effort today builds your tomorrow."

    ],

    show() {

        const element = $("#daily-motivation");

        if (!element) return;

        const date = new Date().getDate();

        const index = date % this.messages.length;

        element.textContent = this.messages[index];
    }
};


/* =========================
   16. EXPORT DATA
========================= */

const DataManager = {

    exportJSON() {

        const data = JSON.stringify(appData, null, 2);

        const blob = new Blob(
            [data],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download = `focusly-backup-${today()}.json`;

        link.click();

        URL.revokeObjectURL(url);

        showToast("Backup downloaded!");
    },

    importJSON(file) {

        if (!file) return;

        const reader = new FileReader();

        reader.onload = event => {

            try {

                const imported = JSON.parse(event.target.result);

                if (
                    !imported ||
                    !Array.isArray(imported.sessions) ||
                    !Array.isArray(imported.subjects) ||
                    !imported.settings
                ) {
                    throw new Error("Invalid backup structure.");
                }

                if (!confirm("Restore this backup? Current data will be replaced.")) {
                    return;
                }

                appData = {
                    ...structuredClone(defaultData),
                    ...imported
                };

                Storage.save();

                initializeApp();

                showToast("Backup restored successfully!");

            } catch (error) {

                console.error(error);

                showToast("Invalid backup file.", "error");
            }
        };

        reader.readAsText(file);
    },

    clearAll() {

        const confirmed = confirm(
            "This will permanently delete all Focusly data. Continue?"
        );

        if (!confirmed) return;

        Storage.reset();

        initializeApp();

        showToast("All data has been reset.");
    }
};


/* =========================
   17. NAVIGATION
========================= */

const Navigation = {

    initialize() {

        $$("[data-page]").forEach(button => {

            button.addEventListener("click", () => {

                const target = button.dataset.page;

                this.open(target);
            });
        });

        $$("[data-section]").forEach(button => {

            button.addEventListener("click", () => {

                const target = button.dataset.section;

                this.openSection(target);
            });
        });
    },

    open(page) {

        $$(".page").forEach(element => {
            element.classList.remove("active");
        });

        const target = document.getElementById(page);

        if (target) {
            target.classList.add("active");
        }

        $$("[data-page]").forEach(button => {

            button.classList.toggle(
                "active",
                button.dataset.page === page
            );
        });

        if (page === "dashboard") Dashboard.render();

        if (page === "statistics") Statistics.render();

        if (page === "subjects") SubjectManager.render();

        if (page === "tasks") TaskManager.render();

        if (page === "achievements") AchievementManager.render();

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    },

    openSection(section) {

        const target = document.getElementById(section);

        if (target) {

            target.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    }
};


/* =========================
   18. FORM EVENTS
========================= */

function initializeForms() {

    const sessionForm = $("#session-form");

    if (sessionForm) {

        sessionForm.addEventListener("submit", event => {

            event.preventDefault();

            const form = new FormData(sessionForm);

            const success = SessionManager.add({

                subject: form.get("subject"),

                duration: form.get("duration"),

                date: form.get("date"),

                startTime: form.get("startTime"),

                notes: form.get("notes")

            });

            if (success) {
                sessionForm.reset();
            }
        });
    }

    const subjectForm = $("#subject-form");

    if (subjectForm) {

        subjectForm.addEventListener("submit", event => {

            event.preventDefault();

            const name = $("#subject-name")?.value;

            const color = $("#subject-color")?.value || "#6366F1";

            SubjectManager.add(name, color);

            subjectForm.reset();
        });
    }

    const taskForm = $("#task-form");

    if (taskForm) {

        taskForm.addEventListener("submit", event => {

            event.preventDefault();

            const title = $("#task-title")?.value;

            const date = $("#task-date")?.value || today();

            TaskManager.add(title, date);

            taskForm.reset();
        });
    }

    const searchInput = $("#session-search");

    if (searchInput) {

        searchInput.addEventListener("input", event => {

            const results = SearchManager.searchSessions(
                event.target.value
            );

            SearchManager.renderResults(results);
        });
    }
}


/* =========================
   19. BUTTON EVENTS
========================= */

function initializeButtons() {

    $("#timer-start")?.addEventListener("click", () => {
        StudyTimer.start();
    });

    $("#timer-pause")?.addEventListener("click", () => {
        StudyTimer.pause();
    });

    $("#timer-reset")?.addEventListener("click", () => {
        StudyTimer.reset();
    });

    $("#timer-finish")?.addEventListener("click", () => {
        StudyTimer.finish();
    });

    $("#theme-select")?.addEventListener("change", event => {
        SettingsManager.update("theme", event.target.value);
    });

    $("#daily-goal")?.addEventListener("change", event => {
        SettingsManager.update("dailyGoal", event.target.value);
    });

    $("#export-data")?.addEventListener("click", () => {
        DataManager.exportJSON();
    });

    $("#import-file")?.addEventListener("change", event => {

        DataManager.importJSON(event.target.files[0]);

        event.target.value = "";
    });

    $("#reset-data")?.addEventListener("click", () => {
        DataManager.clearAll();
    });

    $("#mobile-menu-toggle")?.addEventListener("click", () => {

        $("#sidebar")?.classList.toggle("open");
    });
}


/* =========================
   20. APPLICATION INITIALIZER
========================= */

function initializeApp() {

    Storage.save();

    SettingsManager.initialize();

    SubjectManager.render();

    TaskManager.render();

    Dashboard.render();

    Statistics.render();

    Motivation.show();

    AchievementManager.render();

    Navigation.initialize();

    initializeForms();

    initializeButtons();

    console.log(
        `%c${CONFIG.appName} initialized successfully!`,
        "color:#6366F1;font-size:16px;font-weight:bold;"
    );
}


/* =========================
   21. APPLICATION START
========================= */

document.addEventListener("DOMContentLoaded", () => {

    initializeApp();

});


/* =========================
   22. AUTO SAVE
========================= */

window.addEventListener("beforeunload", () => {

    Storage.save();

});


/* =========================
   23. OFFLINE STATUS
========================= */

window.addEventListener("online", () => {

    showToast("You are back online!");

});

window.addEventListener("offline", () => {

    showToast("You are offline. Your saved data remains available.", "error");

});


/* =========================
   24. KEYBOARD SHORTCUTS
========================= */

document.addEventListener("keydown", event => {

    if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "s"
    ) {

        event.preventDefault();

        Storage.save();

        showToast("Data saved!");
    }

    if (event.key === "Escape") {

        $("#sidebar")?.classList.remove("open");
    }

});