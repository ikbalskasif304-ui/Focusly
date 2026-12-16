/* =========================================================
   FOCUSLY — PREMIUM DASHBOARD MODULE
   File: js/dashboard.js

   Features:
   - Daily study goal and progress
   - Study statistics
   - Focus session count
   - Completed task count
   - Weekly study activity chart
   - Chapter-based subject progress
   - Upcoming and overdue tasks
   - Upcoming calendar events
   - Study streak calculation
   - Welcome information
   - Quick navigation
   - Automatic dashboard refresh
   - Storage and visibility event handling
   - Error handling and accessibility
   ========================================================= */

(function (window, document) {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
       ===================================================== */

    const CONFIG = {
        refreshInterval: 60000,
        subjectsLimit: 6,
        tasksLimit: 5,
        eventsLimit: 5,
        defaultDailyGoal: 240,
        chartColors: [
            "#8B7CF6",
            "#6D8FF5",
            "#48A9E8",
            "#36B8B0",
            "#55BE91",
            "#F0B45C",
            "#F184A5"
        ]
    };

    /* =====================================================
       2. STATE
       ===================================================== */

    const state = {
        initialized: false,
        eventsInitialized: false,
        refreshTimer: null,
        chart: null,
        lastUpdated: null
    };

    /* =====================================================
       3. DOM HELPERS
       ===================================================== */

    function $(selector, parent = document) {
        return parent.querySelector(selector);
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined && text !== null) {
            element.textContent = String(text);
        }

        return element;
    }

    function updateText(selector, value) {
        const element = $(selector);

        if (element) {
            element.textContent = String(value);
        }
    }

    function refreshIcons() {
        if (
            window.lucide &&
            typeof window.lucide.createIcons === "function"
        ) {
            try {
                window.lucide.createIcons();
            } catch (error) {
                console.warn(
                    "[Dashboard] Icon refresh failed:",
                    error
                );
            }
        }
    }

    /* =====================================================
       4. STORAGE HELPERS
       ===================================================== */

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

            return Array.isArray(value)
                ? value
                : [];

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
            console.warn(
                "[Dashboard] Settings unavailable:",
                error
            );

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

    /* =====================================================
       5. GENERAL UTILITIES
       ===================================================== */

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

    function formatMinutes(value) {
        const minutes = Math.max(
            0,
            Math.floor(safeNumber(value))
        );

        const hours = Math.floor(minutes / 60);

        const remaining = minutes % 60;

        if (hours > 0) {
            return `${hours}h ${remaining}m`;
        }

        return `${remaining}m`;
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

        if (value instanceof Date) {
            return Number.isNaN(value.getTime())
                ? null
                : new Date(value);
        }

        /*
         * Date-only strings are parsed locally
         * to avoid timezone-related date shifts.
         */

        if (
            typeof value === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(value)
        ) {
            const parts = value.split("-").map(Number);

            const date = new Date(
                parts[0],
                parts[1] - 1,
                parts[2]
            );

            return Number.isNaN(date.getTime())
                ? null
                : date;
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
        if (!first || !second) {
            return false;
        }

        return (
            getDateKey(first) ===
            getDateKey(second)
        );
    }

    function getDayDifference(first, second) {
        const firstDay = startOfDay(first);

        const secondDay = startOfDay(second);

        return Math.round(
            (secondDay - firstDay) / 86400000
        );
    }

    /* =====================================================
       6. SUBJECT DATA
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

    function getSubjectProgress(subject) {
        let progress = 0;

        /*
         * Prefer the official Subjects module.
         * It calculates progress from completed chapters.
         */

        if (
            window.FocuslySubjects &&
            typeof window.FocuslySubjects.getSubjectStats ===
                "function"
        ) {
            try {
                const stats =
                    window.FocuslySubjects.getSubjectStats(
                        subject.id
                    );

                if (
                    stats &&
                    Number.isFinite(Number(stats.progress))
                ) {
                    progress = Number(stats.progress);
                }

            } catch (error) {
                console.warn(
                    "[Dashboard] Subject progress unavailable:",
                    error
                );
            }
        }

        /*
         * Fallback to stored manual progress.
         */

        if (progress === 0) {
            progress = safeNumber(subject.progress);
        }

        return Math.min(
            100,
            Math.max(0, Math.round(progress))
        );
    }

    /* =====================================================
       7. STUDY SESSION DATA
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
                session.durationMinutes ??
                session.studyMinutes ??
                session.duration ??
                0
            )
        );
    }

    function getTodaySessions() {
        const today = new Date();

        return getStudySessions().filter(
            function (session) {
                const date = getSessionDate(session);

                return (
                    date &&
                    isSameDay(date, today)
                );
            }
        );
    }

    function getTodayStudyMinutes() {
        return getTodaySessions().reduce(
            function (total, session) {
                return (
                    total +
                    getSessionMinutes(session)
                );
            },
            0
        );
    }

    function getTotalStudyMinutes() {
        return getStudySessions().reduce(
            function (total, session) {
                return (
                    total +
                    getSessionMinutes(session)
                );
            },
            0
        );
    }

    /* =====================================================
       8. WEEKLY STUDY DATA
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
                date: date,
                dateKey: getDateKey(date),

                day: date.toLocaleDateString(
                    "en-US",
                    {
                        weekday: "short"
                    }
                ),

                minutes: minutes
            });
        }

        return result;
    }

    /* =====================================================
       9. TASK DATA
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
            /*
             * Keep overdue tasks visible.
             * They should not disappear from the dashboard.
             */
            .sort(function (first, second) {
                if (
                    !first.parsedDueDate &&
                    !second.parsedDueDate
                ) {
                    return 0;
                }

                if (!first.parsedDueDate) {
                    return 1;
                }

                if (!second.parsedDueDate) {
                    return -1;
                }

                const firstDate = startOfDay(
                    first.parsedDueDate
                );

                const secondDate = startOfDay(
                    second.parsedDueDate
                );

                const firstOverdue =
                    firstDate < today;

                const secondOverdue =
                    secondDate < today;

                /*
                 * Overdue tasks appear first.
                 */

                if (firstOverdue && !secondOverdue) {
                    return -1;
                }

                if (!firstOverdue && secondOverdue) {
                    return 1;
                }

                return firstDate - secondDate;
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

        const difference = getDayDifference(
            today,
            dueDate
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
       10. CALENDAR EVENTS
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
            .sort(function (first, second) {
                return (
                    first.parsedDate -
                    second.parsedDate
                );
            })
            .slice(0, CONFIG.eventsLimit);
    }

    /* =====================================================
       11. STUDY STREAK
       ===================================================== */

    function calculateStreak() {
        const studiedDays = new Set();

        getStudySessions().forEach(
            function (session) {
                const date = getSessionDate(session);

                if (date) {
                    studiedDays.add(
                        getDateKey(date)
                    );
                }
            }
        );

        const today = startOfDay(new Date());

        const yesterday = new Date(today);

        yesterday.setDate(
            yesterday.getDate() - 1
        );

        let current = new Date(today);

        /*
         * If the user has not studied today,
         * continue checking from yesterday.
         */

        if (
            !studiedDays.has(getDateKey(today))
        ) {
            current = yesterday;
        }

        let streak = 0;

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
       12. DAILY GOAL
       ===================================================== */

    function getDailyGoal() {
        const settings = getSettings();

        const configuredGoal = safeNumber(
            settings.dailyStudyGoal
        );

        return Math.max(
            1,
            configuredGoal > 0
                ? configuredGoal
                : CONFIG.defaultDailyGoal
        );
    }

    /* =====================================================
       13. DASHBOARD STATISTICS
       ===================================================== */

    function calculateStatistics() {
        const subjects = getActiveSubjects();

        const tasks = getTasks();

        const sessions = getStudySessions();

        const todaySessions = getTodaySessions();

        const todayMinutes =
            getTodayStudyMinutes();

        const totalMinutes =
            getTotalStudyMinutes();

        const dailyGoal = getDailyGoal();

        const goalPercentage = Math.min(
            100,
            Math.round(
                (todayMinutes / dailyGoal) * 100
            )
        );

        const completedTasks =
            getCompletedTasks().length;

        const pendingTasks =
            getPendingTasks().length;

        return {
            todayStudyMinutes: todayMinutes,

            totalStudyMinutes: totalMinutes,

            totalSessions: sessions.length,

            todaySessions: todaySessions.length,

            totalSubjects: subjects.length,

            totalTasks: tasks.length,

            completedTasks: completedTasks,

            pendingTasks: pendingTasks,

            dailyGoal: dailyGoal,

            goalPercentage: goalPercentage,

            streak: calculateStreak()
        };
    }

    /* =====================================================
       14. DAILY PROGRESS DISPLAY
       ===================================================== */

    function updateDailyProgress(stats) {
        updateText(
            "#dashboard-progress",
            stats.goalPercentage + "%"
        );

        /*
         * The progressbar belongs to the outer track,
         * not the inner animated progress element.
         */

        const track = $(
            ".hero-progress-track"
        );

        const progressBar = $(
            ".hero-progress-circle"
        );

        if (track) {
            track.setAttribute(
                "role",
                "progressbar"
            );

            track.setAttribute(
                "aria-valuenow",
                String(stats.goalPercentage)
            );

            track.setAttribute(
                "aria-valuemin",
                "0"
            );

            track.setAttribute(
                "aria-valuemax",
                "100"
            );

            track.setAttribute(
                "aria-valuetext",
                `${stats.goalPercentage}% of daily study goal completed`
            );
        }

        if (progressBar) {
            progressBar.style.setProperty(
                "--progress",
                stats.goalPercentage + "%"
            );

            progressBar.style.width =
                stats.goalPercentage + "%";
        }

        const summary = $(
            ".dashboard-goal-summary"
        );

        if (summary) {
            summary.setAttribute(
                "title",
                `${formatMinutes(stats.todayStudyMinutes)} studied out of ${formatMinutes(stats.dailyGoal)} daily goal`
            );
        }
    }

    /* =====================================================
       15. STATISTICS DISPLAY
       ===================================================== */

    function updateStatistics() {
        const stats = calculateStatistics();

        /*
         * Today's study time.
         */

        updateText(
            "#dashboard-study-time",
            formatMinutes(stats.todayStudyMinutes)
        );

        /*
         * Today's completed focus sessions.
         */

        updateText(
            "#dashboard-focus-sessions",
            formatNumber(stats.todaySessions)
        );

        /*
         * Completed tasks.
         */

        updateText(
            "#dashboard-tasks-completed",
            formatNumber(stats.completedTasks)
        );

        /*
         * Daily overview statistics.
         */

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
       16. WEEKLY CHART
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
            function (item) {
                return item.day;
            }
        );

        const values = weeklyData.map(
            function (item) {
                return item.minutes;
            }
        );

        if (
            typeof window.Chart !== "function"
        ) {
            console.warn(
                "[Dashboard] Chart.js is unavailable."
            );

            return;
        }

        try {
            if (state.chart) {
                state.chart.destroy();

                state.chart = null;
            }

            const context = canvas.getContext("2d");

            if (!context) {
                return;
            }

            state.chart = new window.Chart(
                context,
                {
                    type: "bar",

                    data: {
                        labels: labels,

                        datasets: [
                            {
                                label: "Study Minutes",

                                data: values,

                                backgroundColor:
                                    CONFIG.chartColors,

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
                            duration: 500
                        },

                        interaction: {
                            intersect: false,
                            mode: "index"
                        },

                        plugins: {
                            legend: {
                                display: false
                            },

                            tooltip: {
                                callbacks: {
                                    label: function (context) {
                                        return (
                                            "Study time: " +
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
                                    precision: 0,

                                    callback: function (value) {
                                        return value + "m";
                                    }
                                },

                                grid: {
                                    color:
                                        "rgba(120, 130, 150, 0.12)"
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

        } catch (error) {
            console.error(
                "[Dashboard] Chart rendering failed:",
                error
            );

            state.chart = null;
        }
    }

    /* =====================================================
       17. SUBJECT EMPTY STATE
       ===================================================== */

    function renderSubjectEmptyState(container) {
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
    }

    /* =====================================================
       18. SUBJECT OVERVIEW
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
            renderSubjectEmptyState(container);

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

            const progress = getSubjectProgress(
                subject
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

            progressBar.setAttribute(
                "role",
                "progressbar"
            );

            progressBar.setAttribute(
                "aria-valuenow",
                String(progress)
            );

            progressBar.setAttribute(
                "aria-valuemin",
                "0"
            );

            progressBar.setAttribute(
                "aria-valuemax",
                "100"
            );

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

            card.setAttribute(
                "role",
                "button"
            );

            card.setAttribute(
                "tabindex",
                "0"
            );

            card.setAttribute(
                "aria-label",
                `Open ${subject.name || "subject"}`
            );

            card.addEventListener(
                "click",
                function () {
                    navigateTo("subjects");
                }
            );

            card.addEventListener(
                "keydown",
                function (event) {
                    if (
                        event.key === "Enter" ||
                        event.key === " "
                    ) {
                        event.preventDefault();

                        navigateTo("subjects");
                    }
                }
            );

            container.appendChild(card);
        });
    }

    /* =====================================================
       19. TASK EMPTY STATE
       ===================================================== */

    function renderTaskEmptyState(container) {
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

        const button = createElement(
            "button",
            "text-button",
            "Create a task"
        );

        button.type = "button";

        button.dataset.page = "tasks";

        empty.append(
            icon,
            message,
            button
        );

        container.appendChild(empty);
    }

    /* =====================================================
       20. UPCOMING TASKS DISPLAY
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
            renderTaskEmptyState(container);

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

            /*
             * Give overdue tasks a clear visual state.
             */

            if (
                task.parsedDueDate &&
                startOfDay(task.parsedDueDate) <
                    startOfDay(new Date())
            ) {
                card.classList.add("is-overdue");

                due.classList.add("is-overdue");
            }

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

            card.setAttribute(
                "role",
                "button"
            );

            card.setAttribute(
                "tabindex",
                "0"
            );

            card.setAttribute(
                "aria-label",
                `Open task: ${task.title || task.name || "Untitled Task"}`
            );

            card.addEventListener(
                "click",
                function () {
                    navigateTo("tasks");
                }
            );

            card.addEventListener(
                "keydown",
                function (event) {
                    if (
                        event.key === "Enter" ||
                        event.key === " "
                    ) {
                        event.preventDefault();

                        navigateTo("tasks");
                    }
                }
            );

            container.appendChild(card);
        });
    }

    /* =====================================================
       21. EVENT EMPTY STATE
       ===================================================== */

    function renderEventEmptyState(container) {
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

        const button = createElement(
            "button",
            "text-button",
            "Open calendar"
        );

        button.type = "button";

        button.dataset.page = "calendar";

        empty.append(
            icon,
            message,
            button
        );

        container.appendChild(empty);
    }

    /* =====================================================
       22. UPCOMING EVENTS DISPLAY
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
            renderEventEmptyState(container);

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

            card.dataset.eventId =
                event.id || "";

            card.setAttribute(
                "role",
                "button"
            );

            card.setAttribute(
                "tabindex",
                "0"
            );

            card.setAttribute(
                "aria-label",
                `Open calendar event: ${event.title || event.name || "Untitled Event"}`
            );

            card.addEventListener(
                "click",
                function () {
                    navigateTo("calendar");
                }
            );

            card.addEventListener(
                "keydown",
                function (keyboardEvent) {
                    if (
                        keyboardEvent.key === "Enter" ||
                        keyboardEvent.key === " "
                    ) {
                        keyboardEvent.preventDefault();

                        navigateTo("calendar");
                    }
                }
            );

            container.appendChild(card);
        });
    }

    /* =====================================================
       23. WELCOME MESSAGE AND DATE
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
       24. NAVIGATION
       ===================================================== */

    function navigateTo(page) {
        if (!page) {
            return;
        }

        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.navigateTo ===
                "function"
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
       25. DASHBOARD UPDATE
       ===================================================== */

    function updateDashboard() {
        try {
            if (!getStorage()) {
                return false;
            }

            const stats = updateStatistics();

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
                            updatedAt: state.lastUpdated,
                            statistics: stats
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
       26. AUTO REFRESH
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
       27. EVENT HANDLERS
       ===================================================== */

    function handleStorageUpdated() {
        updateDashboard();
    }

    function handlePageChanged(event) {
        if (
            event.detail &&
            event.detail.page === "dashboard"
        ) {
            updateDashboard();
        }
    }

    function handleVisibilityChange() {
        if (!document.hidden) {
            updateDashboard();
        }
    }

    function handleWindowFocus() {
        updateDashboard();
    }

    /* =====================================================
       28. EVENT INITIALIZATION
       ===================================================== */

    function initializeEvents() {
        if (state.eventsInitialized) {
            return;
        }

        /*
         * Storage update events are dispatched on WINDOW.
         */

        window.addEventListener(
            "focusly:storage-updated",
            handleStorageUpdated
        );

        document.addEventListener(
            "focusly:page-changed",
            handlePageChanged
        );

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        window.addEventListener(
            "focus",
            handleWindowFocus
        );

        window.addEventListener(
            "pageshow",
            handleWindowFocus
        );

        state.eventsInitialized = true;
    }

    /* =====================================================
       29. INITIALIZATION
       ===================================================== */

    function initialize() {
        if (state.initialized) {
            updateDashboard();

            return true;
        }

        if (!getStorage()) {
            console.warn(
                "[Dashboard] FocuslyStorage is unavailable."
            );

            return false;
        }

        initializeEvents();

        updateDashboard();

        startAutoRefresh();

        state.initialized = true;

        console.info(
            "[Dashboard] Initialized successfully."
        );

        return true;
    }

    /* =====================================================
       30. PUBLIC API
       ===================================================== */

    const FocuslyDashboard = {

        initialize: initialize,

        update: updateDashboard,

        getStatistics: calculateStatistics,

        getWeeklyData: getWeeklyData,

        getTodayStudyMinutes: getTodayStudyMinutes,

        getTotalStudyMinutes: getTotalStudyMinutes,

        getUpcomingTasks: getUpcomingTasks,

        getUpcomingEvents: getUpcomingEvents,

        getSubjects: getActiveSubjects,

        getSubjectProgress: getSubjectProgress,

        calculateStreak: calculateStreak,

        navigateTo: navigateTo,

        getState: function () {
            return {
                initialized: state.initialized,

                lastUpdated: state.lastUpdated,

                refreshActive:
                    state.refreshTimer !== null,

                chartAvailable:
                    state.chart !== null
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
       31. START DASHBOARD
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