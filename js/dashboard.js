/* =========================================================
   FOCUSLY — DASHBOARD MODULE
   File: js/dashboard.js

   Features:
   - Daily study progress
   - Study statistics
   - Weekly activity chart
   - Subject overview
   - Today's tasks
   - Upcoming events
   - Study streak
   - Automatic dashboard refresh
   ========================================================= */

(function (window, document) {
    "use strict";

    const CONFIG = {
        refreshInterval: 60000,
        subjectsLimit: 6,
        tasksLimit: 5,
        eventsLimit: 5
    };

    const state = {
        initialized: false,
        refreshTimer: null,
        chart: null,
        lastUpdated: null
    };

    /* =====================================================
       1. HELPERS
       ===================================================== */

    function $(selector, parent = document) {
        return parent.querySelector(selector);
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = String(text);
        }

        return element;
    }

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getCollection(key) {
        const storage = getStorage();

        if (!storage) {
            return [];
        }

        try {
            const value = storage.get(key);

            return Array.isArray(value) ? value : [];
        } catch (error) {
            console.error(
                "[Dashboard] Storage read failed:",
                key,
                error
            );

            return [];
        }
    }

    function getSettings() {
        const storage = getStorage();

        if (!storage) {
            return {};
        }

        try {
            return storage.getSettings() || {};
        } catch (error) {
            return {};
        }
    }

    function getAnalytics() {
        const storage = getStorage();

        if (!storage) {
            return {};
        }

        try {
            return storage.get("analytics") || {};
        } catch (error) {
            return {};
        }
    }

    function getProfile() {
        const storage = getStorage();

        if (!storage) {
            return {};
        }

        try {
            return storage.getProfile() || {};
        } catch (error) {
            return {};
        }
    }

    function safeNumber(value) {
        const number = Number(value);

        return Number.isFinite(number) ? number : 0;
    }

    function formatNumber(value) {
        return new Intl.NumberFormat("en-US").format(
            Math.max(0, safeNumber(value))
        );
    }

    function formatMinutes(value) {
        const minutes = Math.max(
            0,
            Math.floor(safeNumber(value))
        );

        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;

        return hours > 0
            ? `${hours}h ${remaining}m`
            : `${remaining}m`;
    }

    function getDateKey(date) {
        const year = date.getFullYear();

        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function parseDate(value) {
        if (!value) {
            return null;
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? null
            : date;
    }

    function startOfDay(date) {
        const result = new Date(date);

        result.setHours(0, 0, 0, 0);

        return result;
    }

    function isSameDay(first, second) {
        return (
            getDateKey(first) ===
            getDateKey(second)
        );
    }

    function updateText(selector, value) {
        const element = $(selector);

        if (element) {
            element.textContent = String(value);
        }
    }

    /* =====================================================
       2. STUDY DATA
       ===================================================== */

    function getSubjects() {
        return getCollection("subjects");
    }

    function getActiveSubjects() {
        return getSubjects().filter(function (subject) {
            return (
                subject.status !== "archived" &&
                subject.archived !== true
            );
        });
    }

    function getStudySessions() {
        return getCollection("studySessions");
    }

    function getSessionDate(session) {
        return parseDate(
            session.completedAt ||
            session.endTime ||
            session.date ||
            session.createdAt
        );
    }

    function getSessionMinutes(session) {
        return Math.max(
            0,
            safeNumber(
                session.durationMinutes ||
                session.studyMinutes ||
                session.duration
            )
        );
    }

    function getTodaySessions() {
        const today = new Date();

        return getStudySessions().filter(function (session) {
            const date = getSessionDate(session);

            return date && isSameDay(date, today);
        });
    }

    function getTodayStudyMinutes() {
        return getTodaySessions().reduce(
            function (total, session) {
                return total + getSessionMinutes(session);
            },
            0
        );
    }

    function getTotalStudyMinutes() {
        return getStudySessions().reduce(
            function (total, session) {
                return total + getSessionMinutes(session);
            },
            0
        );
    }

    /* =====================================================
       3. WEEKLY STUDY DATA
       ===================================================== */

    function getWeeklyData() {
        const today = startOfDay(new Date());

        const day = today.getDay();

        const difference = day === 0
            ? -6
            : 1 - day;

        const monday = new Date(today);

        monday.setDate(
            today.getDate() + difference
        );

        const sessions = getStudySessions();

        const result = [];

        for (let index = 0; index < 7; index++) {
            const date = new Date(monday);

            date.setDate(
                monday.getDate() + index
            );

            const minutes = sessions.reduce(
                function (total, session) {
                    const sessionDate =
                        getSessionDate(session);

                    if (
                        sessionDate &&
                        isSameDay(sessionDate, date)
                    ) {
                        return (
                            total +
                            getSessionMinutes(session)
                        );
                    }

                    return total;
                },
                0
            );

            result.push({
                date,
                dateKey: getDateKey(date),
                day: date.toLocaleDateString(
                    "en-US",
                    {
                        weekday: "short"
                    }
                ),
                minutes
            });
        }

        return result;
    }

    /* =====================================================
       4. TASK DATA
       ===================================================== */

    function getTasks() {
        return getCollection("tasks");
    }

    function isTaskCompleted(task) {
        return (
            task.completed === true ||
            task.status === "completed" ||
            task.status === "done"
        );
    }

    function getPendingTasks() {
        return getTasks().filter(function (task) {
            return !isTaskCompleted(task);
        });
    }

    function getCompletedTasks() {
        return getTasks().filter(isTaskCompleted);
    }

    function getTaskDate(task) {
        return parseDate(
            task.dueDate ||
            task.deadline ||
            task.date
        );
    }

    function getUpcomingTasks() {
        const today = startOfDay(new Date());

        return getPendingTasks()
            .map(function (task) {
                return {
                    ...task,
                    parsedDueDate: getTaskDate(task)
                };
            })
            .filter(function (task) {
                return (
                    !task.parsedDueDate ||
                    startOfDay(task.parsedDueDate) >= today
                );
            })
            .sort(function (a, b) {
                if (!a.parsedDueDate) {
                    return 1;
                }

                if (!b.parsedDueDate) {
                    return -1;
                }

                return (
                    a.parsedDueDate -
                    b.parsedDueDate
                );
            })
            .slice(0, CONFIG.tasksLimit);
    }

    function getTaskDueLabel(task) {
        if (!task.parsedDueDate) {
            return "No deadline";
        }

        const today = startOfDay(new Date());

        const dueDate = startOfDay(
            task.parsedDueDate
        );

        const difference = Math.round(
            (dueDate - today) / 86400000
        );

        if (difference < 0) {
            return "Overdue";
        }

        if (difference === 0) {
            return "Due today";
        }

        if (difference === 1) {
            return "Due tomorrow";
        }

        return "Due " +
            dueDate.toLocaleDateString(
                "en-US",
                {
                    month: "short",
                    day: "numeric"
                }
            );
    }

    /* =====================================================
       5. UPCOMING EVENTS
       ===================================================== */

    function getUpcomingEvents() {
        const today = startOfDay(new Date());

        return getCollection("calendarEvents")
            .map(function (event) {
                return {
                    ...event,
                    parsedDate: parseDate(
                        event.date ||
                        event.startDate ||
                        event.start ||
                        event.dueDate
                    )
                };
            })
            .filter(function (event) {
                return (
                    event.parsedDate &&
                    startOfDay(event.parsedDate) >= today
                );
            })
            .sort(function (a, b) {
                return a.parsedDate - b.parsedDate;
            })
            .slice(0, CONFIG.eventsLimit);
    }

    /* =====================================================
       6. STUDY STREAK
       ===================================================== */

    function calculateStreak() {
        const analytics = getAnalytics();

        if (
            Number.isFinite(
                Number(analytics.currentStreak)
            ) &&
            Number(analytics.currentStreak) > 0
        ) {
            return Number(analytics.currentStreak);
        }

        const studiedDays = new Set();

        getStudySessions().forEach(function (session) {
            const date = getSessionDate(session);

            if (date) {
                studiedDays.add(getDateKey(date));
            }
        });

        let streak = 0;

        const current = startOfDay(new Date());

        if (!studiedDays.has(getDateKey(current))) {
            current.setDate(
                current.getDate() - 1
            );
        }

        while (
            studiedDays.has(getDateKey(current))
        ) {
            streak++;

            current.setDate(
                current.getDate() - 1
            );
        }

        return streak;
    }

    /* =====================================================
       7. DASHBOARD STATISTICS
       ===================================================== */

    function calculateStatistics() {
        const settings = getSettings();

        const subjects = getActiveSubjects();

        const tasks = getTasks();

        const sessions = getStudySessions();

        const todayMinutes =
            getTodayStudyMinutes();

        const totalMinutes =
            getTotalStudyMinutes();

        const dailyGoal = Math.max(
            1,
            safeNumber(
                settings.dailyStudyGoal || 240
            )
        );

        const goalPercentage = Math.min(
            100,
            Math.round(
                (todayMinutes / dailyGoal) * 100
            )
        );

        return {
            todayStudyMinutes: todayMinutes,

            totalStudyMinutes: totalMinutes,

            totalSessions: sessions.length,

            totalSubjects: subjects.length,

            totalTasks: tasks.length,

            completedTasks:
                getCompletedTasks().length,

            pendingTasks:
                getPendingTasks().length,

            dailyGoal,

            goalPercentage,

            streak: calculateStreak()
        };
    }

    /* =====================================================
       8. DAILY PROGRESS
       ===================================================== */

    function updateDailyProgress(stats) {
        updateText(
            "#dashboard-progress",
            stats.goalPercentage + "%"
        );

        const circle = $(
            ".hero-progress-circle"
        );

        if (circle) {
            circle.style.setProperty(
                "--progress",
                stats.goalPercentage + "%"
            );

            circle.setAttribute(
                "role",
                "progressbar"
            );

            circle.setAttribute(
                "aria-valuenow",
                String(stats.goalPercentage)
            );

            circle.setAttribute(
                "aria-valuemin",
                "0"
            );

            circle.setAttribute(
                "aria-valuemax",
                "100"
            );
        }
    }

    /* =====================================================
       9. STATISTICS DISPLAY
       ===================================================== */

    function updateStatistics() {
        const stats = calculateStatistics();

        updateText(
            "#dashboard-study-time",
            formatMinutes(stats.todayStudyMinutes)
        );

        updateText(
            "#dashboard-subject-count",
            formatNumber(stats.totalSubjects)
        );

        updateText(
            "#dashboard-task-count",
            formatNumber(stats.completedTasks)
        );

        updateText(
            "#dashboard-streak",
            stats.streak + " Days"
        );

        updateDailyProgress(stats);

        return stats;
    }

    /* =====================================================
       10. WEEKLY CHART
       ===================================================== */

    function renderWeeklyChart() {
        const canvas = $(
            "#dashboard-study-chart"
        );

        if (!canvas) {
            return;
        }

        const weeklyData = getWeeklyData();

        const labels = weeklyData.map(
            item => item.day
        );

        const values = weeklyData.map(
            item => item.minutes
        );

        if (
            typeof window.Chart !== "function"
        ) {
            console.warn(
                "[Dashboard] Chart.js is unavailable."
            );

            return;
        }

        if (state.chart) {
            state.chart.destroy();

            state.chart = null;
        }

        state.chart = new window.Chart(
            canvas.getContext("2d"),
            {
                type: "bar",

                data: {
                    labels,

                    datasets: [
                        {
                            label: "Study Minutes",

                            data: values,

                            backgroundColor: [
                                "#8B7CF6",
                                "#6D8FF5",
                                "#48A9E8",
                                "#36B8B0",
                                "#55BE91",
                                "#F0B45C",
                                "#F184A5"
                            ],

                            borderRadius: 8,

                            borderSkipped: false,

                            maxBarThickness: 34
                        }
                    ]
                },

                options: {
                    responsive: true,

                    maintainAspectRatio: false,

                    animation: {
                        duration: 700
                    },

                    plugins: {
                        legend: {
                            display: false
                        },

                        tooltip: {
                            callbacks: {
                                label: function (context) {
                                    return (
                                        formatMinutes(
                                            context.raw
                                        )
                                    );
                                }
                            }
                        }
                    },

                    scales: {
                        y: {
                            beginAtZero: true,

                            ticks: {
                                precision: 0
                            },

                            grid: {
                                color: "rgba(120, 130, 150, 0.12)"
                            }
                        },

                        x: {
                            grid: {
                                display: false
                            }
                        }
                    }
                }
            }
        );
    }

    /* =====================================================
       11. SUBJECT OVERVIEW
       ===================================================== */

    function renderSubjects() {
        const container = $(
            "#dashboard-subjects-list"
        );

        if (!container) {
            return;
        }

        const subjects = getActiveSubjects().slice(
            0,
            CONFIG.subjectsLimit
        );

        container.innerHTML = "";

        if (subjects.length === 0) {
            const empty = createElement(
                "div",
                "empty-state compact"
            );

            const icon = createElement("i");

            icon.setAttribute(
                "data-lucide",
                "book-open"
            );

            const message = createElement(
                "p",
                "",
                "No subjects added yet."
            );

            const button = createElement(
                "button",
                "text-button",
                "Add Your First Subject"
            );

            button.type = "button";

            button.dataset.page = "subjects";

            empty.append(
                icon,
                message,
                button
            );

            container.appendChild(empty);

            refreshIcons();

            return;
        }

        subjects.forEach(function (subject) {
            const card = createElement(
                "div",
                "dashboard-subject-card"
            );

            const title = createElement(
                "h4",
                "dashboard-subject-title",
                subject.name ||
                subject.title ||
                "Untitled Subject"
            );

            const description = createElement(
                "p",
                "dashboard-subject-description",
                subject.description ||
                "Study subject"
            );

            const progress = Math.min(
                100,
                Math.max(
                    0,
                    safeNumber(subject.progress)
                )
            );

            const progressWrapper = createElement(
                "div",
                "dashboard-subject-progress"
            );

            const progressBar = createElement(
                "div",
                "dashboard-subject-progress-bar"
            );

            const progressText = createElement(
                "span",
                "dashboard-subject-progress-text",
                progress + "%"
            );

            progressBar.style.width =
                progress + "%";

            progressWrapper.appendChild(
                progressBar
            );

            card.append(
                title,
                description,
                progressWrapper,
                progressText
            );

            card.dataset.subjectId =
                subject.id || "";

            card.addEventListener(
                "click",
                function () {
                    navigateTo("subjects");
                }
            );

            container.appendChild(card);
        });
    }

    /* =====================================================
       12. TODAY'S TASKS
       ===================================================== */

    function renderTasks() {
        const container = $(
            "#dashboard-tasks-list"
        );

        if (!container) {
            return;
        }

        const tasks = getUpcomingTasks();

        container.innerHTML = "";

        if (tasks.length === 0) {
            const empty = createElement(
                "div",
                "empty-state compact"
            );

            const icon = createElement("i");

            icon.setAttribute(
                "data-lucide",
                "check-check"
            );

            const message = createElement(
                "p",
                "",
                "You're all caught up!"
            );

            empty.append(
                icon,
                message
            );

            container.appendChild(empty);

            refreshIcons();

            return;
        }

        tasks.forEach(function (task) {
            const card = createElement(
                "div",
                "dashboard-task-card"
            );

            const content = createElement(
                "div",
                "dashboard-task-content"
            );

            const title = createElement(
                "h4",
                "dashboard-task-title",
                task.title ||
                task.name ||
                "Untitled Task"
            );

            const due = createElement(
                "span",
                "dashboard-task-due",
                getTaskDueLabel(task)
            );

            const priority = createElement(
                "span",
                "dashboard-task-priority",
                task.priority || "Normal"
            );

            content.append(
                title,
                due
            );

            card.append(
                content,
                priority
            );

            card.dataset.taskId =
                task.id || "";

            container.appendChild(card);
        });
    }

    /* =====================================================
       13. UPCOMING EVENTS DISPLAY
       ===================================================== */

    function renderUpcomingEvents() {
        const container = $(
            "#dashboard-upcoming-list"
        );

        if (!container) {
            return;
        }

        const events = getUpcomingEvents();

        container.innerHTML = "";

        if (events.length === 0) {
            const empty = createElement(
                "div",
                "empty-state compact"
            );

            const icon = createElement("i");

            icon.setAttribute(
                "data-lucide",
                "calendar-days"
            );

            const message = createElement(
                "p",
                "",
                "Nothing scheduled yet."
            );

            empty.append(
                icon,
                message
            );

            container.appendChild(empty);

            refreshIcons();

            return;
        }

        events.forEach(function (event) {
            const card = createElement(
                "div",
                "dashboard-event-card"
            );

            const title = createElement(
                "h4",
                "dashboard-event-title",
                event.title ||
                event.name ||
                "Untitled Event"
            );

            const date = createElement(
                "span",
                "dashboard-event-date",
                event.parsedDate.toLocaleDateString(
                    "en-US",
                    {
                        month: "short",
                        day: "numeric",
                        year: "numeric"
                    }
                )
            );

            card.append(
                title,
                date
            );

            container.appendChild(card);
        });
    }

    /* =====================================================
       14. WELCOME MESSAGE AND DATE
       ===================================================== */

    function updateWelcomeMessage() {
        const profile = getProfile();

        const name = String(
            profile.name || ""
        ).trim();

        const nameElement = $(
            "#dashboard-user-name"
        );

        if (nameElement) {
            nameElement.textContent =
                name || "Student";
        }

        const dateElement = $(
            "#dashboard-current-date"
        );

        if (dateElement) {
            dateElement.textContent =
                new Date().toLocaleDateString(
                    "en-US",
                    {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                        year: "numeric"
                    }
                );
        }
    }

    /* =====================================================
       15. NAVIGATION HELPER
       ===================================================== */

    function navigateTo(page) {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.navigateTo === "function"
        ) {
            window.FocuslyApp.navigateTo(page);

            return;
        }

        const button = document.querySelector(
            `[data-page="${page}"]`
        );

        if (button) {
            button.click();
        }
    }

    /* =====================================================
       16. ICON REFRESH
       ===================================================== */

    function refreshIcons() {
        if (
            window.lucide &&
            typeof window.lucide.createIcons === "function"
        ) {
            window.lucide.createIcons();
        }
    }

    /* =====================================================
       17. DASHBOARD UPDATE
       ===================================================== */

    function updateDashboard() {
        try {
            updateStatistics();

            updateWelcomeMessage();

            renderWeeklyChart();

            renderSubjects();

            renderTasks();

            renderUpcomingEvents();

            state.lastUpdated = new Date();

            document.dispatchEvent(
                new CustomEvent(
                    "focusly:dashboard-updated",
                    {
                        detail: {
                            updatedAt: state.lastUpdated
                        }
                    }
                )
            );

            return true;

        } catch (error) {
            console.error(
                "[Dashboard] Update failed:",
                error
            );

            return false;
        }
    }

    /* =====================================================
       18. AUTO REFRESH
       ===================================================== */

    function startAutoRefresh() {
        stopAutoRefresh();

        state.refreshTimer = window.setInterval(
            function () {
                if (!document.hidden) {
                    updateDashboard();
                }
            },
            CONFIG.refreshInterval
        );
    }

    function stopAutoRefresh() {
        if (state.refreshTimer !== null) {
            window.clearInterval(
                state.refreshTimer
            );

            state.refreshTimer = null;
        }
    }

    /* =====================================================
       19. EVENT LISTENERS
       ===================================================== */

    function initializeEvents() {

        /*
         * Storage dispatches this event on WINDOW,
         * so listen on WINDOW rather than DOCUMENT.
         */

        window.addEventListener(
            "focusly:storage-updated",
            function () {
                updateDashboard();
            }
        );

        document.addEventListener(
            "focusly:page-changed",
            function (event) {
                if (
                    event.detail &&
                    event.detail.page === "dashboard"
                ) {
                    updateDashboard();
                }
            }
        );

        document.addEventListener(
            "visibilitychange",
            function () {
                if (!document.hidden) {
                    updateDashboard();
                }
            }
        );

        window.addEventListener(
            "focus",
            updateDashboard
        );

        window.addEventListener(
            "pageshow",
            updateDashboard
        );
    }

    /* =====================================================
       20. INITIALIZATION
       ===================================================== */

    function initialize() {
        if (state.initialized) {
            return true;
        }

        if (!getStorage()) {
            console.warn(
                "[Dashboard] FocuslyStorage is unavailable."
            );

            return false;
        }

        updateDashboard();

        initializeEvents();

        startAutoRefresh();

        state.initialized = true;

        console.info(
            "[Dashboard] Initialized successfully."
        );

        return true;
    }

    /* =====================================================
       21. PUBLIC API
       ===================================================== */

    const FocuslyDashboard = {

        initialize,

        update: updateDashboard,

        getStatistics: calculateStatistics,

        getWeeklyData,

        getTodayStudyMinutes,

        getTotalStudyMinutes,

        getUpcomingTasks,

        getUpcomingEvents,

        calculateStreak,

        getState: function () {
            return {
                ...state
            };
        },

        destroy: function () {
            stopAutoRefresh();

            if (state.chart) {
                state.chart.destroy();

                state.chart = null;
            }

            state.initialized = false;
        }
    };

    window.FocuslyDashboard =
        FocuslyDashboard;

    /* =====================================================
       22. START
       ===================================================== */

    function startDashboard() {
        initialize();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            startDashboard,
            {
                once: true
            }
        );
    } else {
        startDashboard();
    }

})(window, document);