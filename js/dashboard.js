/* =========================================================
   FOCUSLY — DASHBOARD MODULE
   File: js/dashboard.js

   Features:
   - Dashboard statistics
   - Daily study progress
   - Weekly activity
   - Subject overview
   - Upcoming tasks
   - Study session summary
   - Dynamic dashboard rendering

   Storage: FocuslyStorage
   ========================================================= */

(function (window, document) {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
       ===================================================== */

    const CONFIG = {
        refreshInterval: 60000,
        weekStartsOnMonday: true,
        upcomingTasksLimit: 5,
        subjectsLimit: 6
    };

    const state = {
        initialized: false,
        refreshTimer: null,
        lastUpdated: null
    };

    /* =====================================================
       2. HELPERS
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

    function getCollection(name) {
        const storage = getStorage();

        if (!storage) {
            return [];
        }

        try {
            const data = storage.get(name);

            return Array.isArray(data) ? data : [];
        } catch (error) {
            console.error(
                "[Dashboard] Could not read:",
                name,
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

    function safeNumber(value) {
        const number = Number(value);

        return Number.isFinite(number)
            ? number
            : 0;
    }

    function formatNumber(value) {
        return new Intl.NumberFormat("en-US").format(
            Math.max(0, safeNumber(value))
        );
    }

    function formatMinutes(minutes) {
        const total = Math.max(
            0,
            Math.floor(safeNumber(minutes))
        );

        const hours = Math.floor(total / 60);
        const remainingMinutes = total % 60;

        if (hours === 0) {
            return remainingMinutes + "m";
        }

        if (remainingMinutes === 0) {
            return hours + "h";
        }

        return hours + "h " + remainingMinutes + "m";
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

    function getTodayKey() {
        return getDateKey(new Date());
    }

    function getWeekDates() {
        const today = new Date();

        today.setHours(0, 0, 0, 0);

        const day = today.getDay();

        const difference = CONFIG.weekStartsOnMonday
            ? (day === 0 ? -6 : 1 - day)
            : -day;

        const monday = new Date(today);

        monday.setDate(
            today.getDate() + difference
        );

        const dates = [];

        for (let index = 0; index < 7; index++) {
            const date = new Date(monday);

            date.setDate(
                monday.getDate() + index
            );

            dates.push(date);
        }

        return dates;
    }

    function dispatchDashboardEvent(name, detail = {}) {
        document.dispatchEvent(
            new CustomEvent("focusly:dashboard-" + name, {
                detail
            })
        );
    }

    /* =====================================================
       3. SUBJECT DATA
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

    function getSubjectName(subjectId) {
        if (!subjectId) {
            return "General Study";
        }

        const subject = getSubjects().find(
            function (item) {
                return item.id === subjectId;
            }
        );

        return subject
            ? subject.name || subject.title || "Untitled Subject"
            : "General Study";
    }

    /* =====================================================
       4. STUDY SESSION DATA
       ===================================================== */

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
        const todayKey = getTodayKey();

        return getStudySessions().filter(
            function (session) {
                const date = getSessionDate(session);

                return (
                    date &&
                    getDateKey(date) === todayKey
                );
            }
        );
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

    function getWeeklyStudyData() {
        const dates = getWeekDates();
        const sessions = getStudySessions();

        return dates.map(function (date) {
            const dateKey = getDateKey(date);

            const minutes = sessions.reduce(
                function (total, session) {
                    const sessionDate =
                        getSessionDate(session);

                    if (
                        sessionDate &&
                        getDateKey(sessionDate) === dateKey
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

            return {
                date,
                dateKey,
                day: date.toLocaleDateString(
                    "en-US",
                    {
                        weekday: "short"
                    }
                ),
                minutes
            };
        });
    }

    /* =====================================================
       5. TASK DATA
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
        return getTasks().filter(
            function (task) {
                return !isTaskCompleted(task);
            }
        );
    }

    function getUpcomingTasks() {
        const today = new Date();

        today.setHours(0, 0, 0, 0);

        return getPendingTasks()
            .map(function (task) {
                return {
                    ...task,
                    parsedDueDate: parseDate(
                        task.dueDate ||
                        task.deadline ||
                        task.date
                    )
                };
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
            .slice(0, CONFIG.upcomingTasksLimit);
    }

    function getCompletedTasksCount() {
        return getTasks().filter(
            isTaskCompleted
        ).length;
    }

    /* =====================================================
       6. DASHBOARD STATISTICS
       ===================================================== */

    function calculateStatistics() {
        const sessions = getStudySessions();
        const subjects = getActiveSubjects();
        const tasks = getTasks();

        const todayMinutes =
            getTodayStudyMinutes();

        const totalMinutes =
            getTotalStudyMinutes();

        const completedTasks =
            getCompletedTasksCount();

        const pendingTasks =
            getPendingTasks().length;

        const settings = getSettings();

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
            totalStudyMinutes: totalMinutes,
            todayStudyMinutes: todayMinutes,
            totalSessions: sessions.length,
            totalSubjects: subjects.length,
            totalTasks: tasks.length,
            completedTasks,
            pendingTasks,
            dailyGoal,
            goalPercentage
        };
    }

    /* =====================================================
       7. STAT CARD RENDERING
       ===================================================== */

    function updateText(selectors, value) {
        const element = $(selectors);

        if (element) {
            element.textContent = String(value);
        }
    }

    function updateStatistics() {
        const stats = calculateStatistics();

        const analytics = getAnalytics();

        updateText(
            "#total-study-time, [data-stat='total-study-time']",
            formatMinutes(stats.totalStudyMinutes)
        );

        updateText(
            "#today-study-time, [data-stat='today-study-time']",
            formatMinutes(stats.todayStudyMinutes)
        );

        updateText(
            "#total-sessions, [data-stat='total-sessions']",
            formatNumber(stats.totalSessions)
        );

        updateText(
            "#total-subjects, [data-stat='total-subjects']",
            formatNumber(stats.totalSubjects)
        );

        updateText(
            "#pending-tasks, [data-stat='pending-tasks']",
            formatNumber(stats.pendingTasks)
        );

        updateText(
            "#completed-tasks, [data-stat='completed-tasks']",
            formatNumber(stats.completedTasks)
        );

        updateText(
            "#weekly-study-time, [data-stat='weekly-study-time']",
            formatMinutes(
                getWeeklyStudyData().reduce(
                    (total, day) => total + day.minutes,
                    0
                )
            )
        );

        updateText(
            "#current-streak, [data-stat='current-streak']",
            formatNumber(analytics.currentStreak || 0)
        );

        updateText(
            "#daily-goal-percentage",
            stats.goalPercentage + "%"
        );

        updateText(
            "#daily-goal-text",
            formatMinutes(stats.todayStudyMinutes) +
            " of " +
            formatMinutes(stats.dailyGoal)
        );

        updateProgressRing(stats.goalPercentage);

        dispatchDashboardEvent(
            "statistics-updated",
            stats
        );

        return stats;
    }

    /* =====================================================
       8. DAILY GOAL PROGRESS RING
       ===================================================== */

    function updateProgressRing(percentage) {
        const progress = Math.min(
            100,
            Math.max(0, safeNumber(percentage))
        );

        const rings = [
            "#weekly-progress-ring",
            "#daily-progress-ring",
            ".weekly-progress-ring",
            ".daily-progress-ring",
            "[data-progress-ring]"
        ];

        rings.forEach(function (selector) {
            const ring = $(selector);

            if (!ring) {
                return;
            }

            ring.style.setProperty(
                "--progress",
                progress + "%"
            );

            ring.style.setProperty(
                "--progress-value",
                progress
            );

            ring.setAttribute(
                "aria-valuenow",
                String(progress)
            );

            ring.setAttribute(
                "aria-valuemin",
                "0"
            );

            ring.setAttribute(
                "aria-valuemax",
                "100"
            );

            const circle = $(
                "circle.progress-ring-progress, circle:last-child",
                ring
            );

            if (circle) {
                const radius = safeNumber(
                    circle.getAttribute("r")
                );

                if (radius > 0) {
                    const circumference =
                        2 * Math.PI * radius;

                    circle.style.strokeDasharray =
                        String(circumference);

                    circle.style.strokeDashoffset =
                        String(
                            circumference *
                            (1 - progress / 100)
                        );
                }
            }
        });
    }

    /* =====================================================
       9. WEEKLY ACTIVITY CHART
       ===================================================== */

    function renderWeeklyChart() {
        const chartContainer = $(
            "#activity-chart, .activity-chart, [data-weekly-chart]"
        );

        if (!chartContainer) {
            return;
        }

        const weeklyData = getWeeklyStudyData();

        const maxMinutes = Math.max(
            60,
            ...weeklyData.map(
                day => day.minutes
            )
        );

        chartContainer.innerHTML = "";

        const chart = createElement(
            "div",
            "focusly-weekly-chart"
        );

        weeklyData.forEach(function (day) {
            const percentage = Math.min(
                100,
                (day.minutes / maxMinutes) * 100
            );

            const column = createElement(
                "div",
                "weekly-chart-column"
            );

            const value = createElement(
                "span",
                "weekly-chart-value",
                formatMinutes(day.minutes)
            );

            const barWrapper = createElement(
                "div",
                "weekly-chart-bar-wrapper"
            );

            const bar = createElement(
                "div",
                "weekly-chart-bar"
            );

            const label = createElement(
                "span",
                "weekly-chart-label",
                day.day
            );

            bar.style.height =
                Math.max(percentage, 2) + "%";

            bar.title =
                day.day + ": " +
                formatMinutes(day.minutes);

            barWrapper.appendChild(bar);

            column.appendChild(value);
            column.appendChild(barWrapper);
            column.appendChild(label);

            chart.appendChild(column);
        });

        chartContainer.appendChild(chart);
    }

    /* =====================================================
       10. SUBJECT OVERVIEW
       ===================================================== */

    function renderSubjects() {
        const container = $(
            "#dashboard-subjects, .dashboard-subjects, [data-dashboard-subjects]"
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
                "dashboard-empty-state"
            );

            const message = createElement(
                "p",
                "",
                "No subjects added yet."
            );

            const button = createElement(
                "button",
                "btn btn-primary",
                "Add Your First Subject"
            );

            button.type = "button";

            button.addEventListener(
                "click",
                function () {
                    if (window.FocuslyApp) {
                        window.FocuslyApp.navigateTo(
                            "subjects"
                        );
                    }
                }
            );

            empty.appendChild(message);
            empty.appendChild(button);

            container.appendChild(empty);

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
                subject.description || "Study subject"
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

            progressWrapper.appendChild(progressBar);

            card.appendChild(title);
            card.appendChild(description);
            card.appendChild(progressWrapper);
            card.appendChild(progressText);

            card.dataset.subjectId =
                subject.id || "";

            card.addEventListener(
                "click",
                function () {
                    if (window.FocuslyApp) {
                        window.FocuslyApp.navigateTo(
                            "subjects"
                        );
                    }
                }
            );

            container.appendChild(card);
        });
    }

    /* =====================================================
       11. UPCOMING TASKS
       ===================================================== */

    function getTaskDueLabel(task) {
        if (!task.parsedDueDate) {
            return "No deadline";
        }

        const today = new Date();

        today.setHours(0, 0, 0, 0);

        const dueDate = new Date(
            task.parsedDueDate
        );

        dueDate.setHours(0, 0, 0, 0);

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

    function renderUpcomingTasks() {
        const container = $(
            "#dashboard-tasks, .dashboard-tasks, [data-dashboard-tasks]"
        );

        if (!container) {
            return;
        }

        const tasks = getUpcomingTasks();

        container.innerHTML = "";

        if (tasks.length === 0) {
            const empty = createElement(
                "div",
                "dashboard-empty-state",
                "You're all caught up!"
            );

            container.appendChild(empty);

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

            content.appendChild(title);
            content.appendChild(due);

            card.appendChild(content);
            card.appendChild(priority);

            card.dataset.taskId = task.id || "";

            container.appendChild(card);
        });
    }

    /* =====================================================
       12. WELCOME MESSAGE
       ===================================================== */

    function updateWelcomeMessage() {
        const storage = getStorage();

        if (!storage) {
            return;
        }

        let profile = {};

        try {
            profile = storage.getProfile() || {};
        } catch (error) {
            return;
        }

        const name = String(
            profile.name || ""
        ).trim();

        const greetingElement = $(
            "#dashboard-greeting, [data-dashboard-greeting]"
        );

        if (!greetingElement) {
            return;
        }

        const hour = new Date().getHours();

        let greeting = "Good evening";

        if (hour < 12) {
            greeting = "Good morning";
        } else if (hour < 17) {
            greeting = "Good afternoon";
        }

        greetingElement.textContent =
            name
                ? greeting + ", " + name + "!"
                : greeting + "!";
    }

    /* =====================================================
       13. DASHBOARD UPDATE
       ===================================================== */

    function updateDashboard() {
        try {
            updateStatistics();

            renderWeeklyChart();

            renderSubjects();

            renderUpcomingTasks();

            updateWelcomeMessage();

            state.lastUpdated = new Date();

            dispatchDashboardEvent(
                "updated",
                {
                    updatedAt: state.lastUpdated
                }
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
       14. AUTO REFRESH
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
        if (state.refreshTimer) {
            clearInterval(state.refreshTimer);

            state.refreshTimer = null;
        }
    }

    /* =====================================================
       15. EVENT LISTENERS
       ===================================================== */

    function initializeEvents() {
        document.addEventListener(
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
    }

    /* =====================================================
       16. INITIALIZATION
       ===================================================== */

    function initialize() {
        if (state.initialized) {
            return;
        }

        if (!getStorage()) {
            console.warn(
                "[Dashboard] FocuslyStorage is unavailable."
            );

            return;
        }

        updateDashboard();

        initializeEvents();

        startAutoRefresh();

        state.initialized = true;

        console.info(
            "[Dashboard] Initialized successfully."
        );
    }

    /* =====================================================
       17. PUBLIC API
       ===================================================== */

    const FocuslyDashboard = {
        initialize,

        update: updateDashboard,

        getStatistics: calculateStatistics,

        getWeeklyData: getWeeklyStudyData,

        getTodayStudyMinutes,

        getTotalStudyMinutes,

        getUpcomingTasks,

        getState: function () {
            return {
                ...state
            };
        },

        destroy: function () {
            stopAutoRefresh();

            state.initialized = false;
        }
    };

    window.FocuslyDashboard = FocuslyDashboard;

    /* =====================================================
       18. START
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