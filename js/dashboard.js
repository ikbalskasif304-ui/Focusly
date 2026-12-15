/* =========================================================
   FOCUSLY — DASHBOARD ANALYSIS
   File: js/dashboard-analysis.js

   Features:
   - Weekly study comparison
   - Daily study activity
   - Subject-wise study time
   - Daily goal completion
   - Task completion rate
   - Automatic refresh
   ========================================================= */

(function (window, document) {
    "use strict";

    const CONFIG = {
        refreshInterval: 60000,
        daysToShow: 7,
        subjectsLimit: 5
    };

    const state = {
        initialized: false,
        refreshTimer: null
    };

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getCollection(key) {
        const storage = getStorage();

        if (!storage) return [];

        try {
            const result = storage.get(key);
            return Array.isArray(result) ? result : [];
        } catch (error) {
            console.error(
                "[Dashboard Analysis] Storage error:",
                key,
                error
            );

            return [];
        }
    }

    function getSettings() {
        const storage = getStorage();

        if (!storage) return {};

        try {
            return storage.getSettings() || {};
        } catch (error) {
            return {};
        }
    }

    function safeNumber(value) {
        const number = Number(value);

        return Number.isFinite(number) ? number : 0;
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
        if (!value) return null;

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

    function getSessions() {
        return getCollection("studySessions");
    }

    function getTasks() {
        return getCollection("tasks");
    }

    function getSubjects() {
        return getCollection("subjects").filter(
            subject =>
                subject.status !== "archived" &&
                subject.archived !== true
        );
    }

    function isCompleted(task) {
        return (
            task.completed === true ||
            task.status === "completed" ||
            task.status === "done"
        );
    }

    function getCurrentWeekStart() {
        const today = startOfDay(new Date());

        const day = today.getDay();

        const difference = day === 0
            ? -6
            : 1 - day;

        today.setDate(
            today.getDate() + difference
        );

        return today;
    }

    function getPeriodMinutes(start, end) {
        return getSessions().reduce(
            (total, session) => {
                const date = getSessionDate(session);

                if (!date) return total;

                if (date < start || date >= end) {
                    return total;
                }

                return total + getSessionMinutes(session);
            },
            0
        );
    }

    function getWeeklyComparison() {
        const currentStart = getCurrentWeekStart();

        const currentEnd = new Date(currentStart);
        currentEnd.setDate(currentEnd.getDate() + 7);

        const previousStart = new Date(currentStart);
        previousStart.setDate(previousStart.getDate() - 7);

        const current = getPeriodMinutes(
            currentStart,
            currentEnd
        );

        const previous = getPeriodMinutes(
            previousStart,
            currentStart
        );

        let percentage = 0;

        if (previous > 0) {
            percentage = Math.round(
                ((current - previous) / previous) * 100
            );
        } else if (current > 0) {
            percentage = 100;
        }

        return {
            current,
            previous,
            percentage
        };
    }

    function getDailyActivity() {
        const today = startOfDay(new Date());

        const sessions = getSessions();

        const result = [];

        for (
            let index = CONFIG.daysToShow - 1;
            index >= 0;
            index--
        ) {
            const date = new Date(today);

            date.setDate(
                date.getDate() - index
            );

            const key = getDateKey(date);

            const minutes = sessions.reduce(
                (total, session) => {
                    const sessionDate =
                        getSessionDate(session);

                    if (
                        sessionDate &&
                        getDateKey(sessionDate) === key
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
                minutes,
                label: date.toLocaleDateString(
                    "en-US",
                    {
                        weekday: "short"
                    }
                )
            });
        }

        return result;
    }

    function getSubjectAnalysis() {
        const subjects = getSubjects();
        const sessions = getSessions();

        const result = subjects.map(subject => {
            const subjectName = String(
                subject.name ||
                subject.title ||
                ""
            ).trim();

            const subjectId = String(
                subject.id || ""
            );

            const minutes = sessions.reduce(
                (total, session) => {
                    const sessionSubjectId =
                        String(session.subjectId || "");

                    const sessionSubject =
                        String(session.subject || "")
                            .trim()
                            .toLowerCase();

                    const matches =
                        (
                            subjectId &&
                            sessionSubjectId === subjectId
                        ) ||
                        (
                            subjectName &&
                            sessionSubject ===
                            subjectName.toLowerCase()
                        );

                    if (!matches) return total;

                    return (
                        total +
                        getSessionMinutes(session)
                    );
                },
                0
            );

            return {
                name: subjectName || "Untitled Subject",
                minutes
            };
        });

        return result
            .filter(subject => subject.minutes > 0)
            .sort((a, b) => b.minutes - a.minutes)
            .slice(0, CONFIG.subjectsLimit);
    }

    function getGoalAnalysis() {
        const settings = getSettings();

        const dailyGoal = Math.max(
            1,
            safeNumber(settings.dailyStudyGoal || 240)
        );

        const today = startOfDay(new Date());

        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const studied = getPeriodMinutes(
            today,
            tomorrow
        );

        const percentage = Math.min(
            100,
            Math.round(
                (studied / dailyGoal) * 100
            )
        );

        return {
            dailyGoal,
            studied,
            percentage,
            remaining: Math.max(
                0,
                dailyGoal - studied
            )
        };
    }

    function getTaskAnalysis() {
        const tasks = getTasks();

        const completed = tasks.filter(
            isCompleted
        ).length;

        const total = tasks.length;

        const percentage = total > 0
            ? Math.round((completed / total) * 100)
            : 0;

        return {
            total,
            completed,
            pending: Math.max(0, total - completed),
            percentage
        };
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

    function addStyles() {
        if ($("#dashboard-analysis-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "dashboard-analysis-styles";

        style.textContent = `
            .analysis-card {
                margin: 0 0 24px;
                padding: 22px;
                border: 1px solid var(--border, #DCE6EA);
                border-radius: 18px;
                background: var(--surface, #FFFFFF);
                box-shadow: 0 5px 20px rgba(20, 47, 70, 0.045);
                min-width: 0;
            }

            .analysis-heading {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                margin-bottom: 20px;
                flex-wrap: wrap;
            }

            .analysis-heading h3 {
                margin: 0;
                font-size: 19px;
                color: var(--primaryText, #142F46);
            }

            .analysis-heading p {
                margin: 5px 0 0;
                color: var(--secondary, #526777);
                font-size: 13px;
            }

            .analysis-badge {
                padding: 7px 11px;
                border-radius: 20px;
                background: rgba(37, 183, 170, 0.12);
                color: #168C82;
                font-size: 12px;
                font-weight: 700;
            }

            .analysis-stats {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 12px;
                margin-bottom: 22px;
            }

            .analysis-stat {
                padding: 15px;
                border-radius: 13px;
                background: var(--bg, #F3F7F8);
                min-width: 0;
            }

            .analysis-stat span {
                display: block;
                color: var(--secondary, #526777);
                font-size: 12px;
                margin-bottom: 8px;
            }

            .analysis-stat strong {
                display: block;
                color: var(--primaryText, #142F46);
                font-size: 20px;
                overflow-wrap: anywhere;
            }

            .analysis-stat small {
                display: block;
                margin-top: 5px;
                color: var(--secondary, #526777);
                font-size: 11px;
            }

            .analysis-columns {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 24px;
            }

            .analysis-section h4 {
                margin: 0 0 16px;
                color: var(--primaryText, #142F46);
                font-size: 14px;
            }

            .analysis-bars {
                display: flex;
                align-items: flex-end;
                gap: 10px;
                height: 125px;
                padding-top: 10px;
            }

            .analysis-day {
                flex: 1;
                min-width: 0;
                display: flex;
                height: 100%;
                flex-direction: column;
                justify-content: flex-end;
                align-items: center;
                gap: 7px;
            }

            .analysis-bar-track {
                width: 100%;
                height: 92px;
                display: flex;
                align-items: flex-end;
                justify-content: center;
                border-radius: 7px;
                background: rgba(37, 183, 170, 0.07);
                overflow: hidden;
            }

            .analysis-bar {
                width: 100%;
                min-height: 3px;
                border-radius: 7px 7px 0 0;
                background: #25B7AA;
                transition: height 0.3s ease;
            }

            .analysis-day small {
                color: var(--secondary, #526777);
                font-size: 11px;
            }

            .analysis-subject-list {
                display: flex;
                flex-direction: column;
                gap: 14px;
            }

            .analysis-subject-row {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 5px 10px;
                align-items: center;
            }

            .analysis-subject-name {
                color: var(--primaryText, #142F46);
                font-size: 12px;
                overflow-wrap: anywhere;
            }

            .analysis-subject-time {
                color: var(--secondary, #526777);
                font-size: 11px;
            }

            .analysis-subject-track {
                grid-column: 1 / -1;
                height: 7px;
                border-radius: 10px;
                background: rgba(37, 183, 170, 0.12);
                overflow: hidden;
            }

            .analysis-subject-fill {
                height: 100%;
                border-radius: inherit;
                background: #25B7AA;
            }

            .analysis-progress-item {
                margin-top: 18px;
            }

            .analysis-progress-top {
                display: flex;
                justify-content: space-between;
                gap: 10px;
                margin-bottom: 8px;
                font-size: 12px;
                color: var(--secondary, #526777);
            }

            .analysis-progress-top strong {
                color: var(--primaryText, #142F46);
            }

            .analysis-progress-track {
                height: 9px;
                border-radius: 20px;
                background: rgba(37, 183, 170, 0.12);
                overflow: hidden;
            }

            .analysis-progress-fill {
                height: 100%;
                border-radius: inherit;
                background: #25B7AA;
            }

            .analysis-empty {
                padding: 18px 10px;
                color: var(--secondary, #526777);
                font-size: 12px;
                text-align: center;
                border-radius: 10px;
                background: var(--bg, #F3F7F8);
            }

            @media (max-width: 600px) {
                .analysis-card {
                    padding: 16px;
                }

                .analysis-stats {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .analysis-columns {
                    grid-template-columns: 1fr;
                    gap: 24px;
                }

                .analysis-stat strong {
                    font-size: 18px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function createCard() {
        if ($("#dashboard-analysis-card")) {
            return $("#dashboard-analysis-card");
        }

        const dashboard = $("#page-dashboard");

        if (!dashboard) return null;

        const hero = $(".dashboard-hero", dashboard);

        if (!hero) return null;

        const card = createElement(
            "article",
            "analysis-card"
        );

        card.id = "dashboard-analysis-card";

        const heading = createElement(
            "div",
            "analysis-heading"
        );

        const titleGroup = document.createElement("div");

        titleGroup.append(
            createElement("h3", "", "Study Analysis"),
            createElement(
                "p",
                "",
                "Your learning progress at a glance"
            )
        );

        const badge = createElement(
            "span",
            "analysis-badge",
            "LIVE OVERVIEW"
        );

        heading.append(titleGroup, badge);

        const stats = createElement(
            "div",
            "analysis-stats"
        );

        stats.id = "analysis-summary-stats";

        const columns = createElement(
            "div",
            "analysis-columns"
        );

        const activitySection = createElement(
            "section",
            "analysis-section"
        );

        activitySection.appendChild(
            createElement(
                "h4",
                "",
                "Daily Study Activity"
            )
        );

        const activity = createElement(
            "div",
            "analysis-bars"
        );

        activity.id = "analysis-daily-activity";

        activitySection.appendChild(activity);

        const subjectSection = createElement(
            "section",
            "analysis-section"
        );

        subjectSection.appendChild(
            createElement(
                "h4",
                "",
                "Subject-wise Study Time"
            )
        );

        const subjects = createElement(
            "div",
            "analysis-subject-list"
        );

        subjects.id = "analysis-subject-list";

        subjectSection.appendChild(subjects);

        columns.append(
            activitySection,
            subjectSection
        );

        const progressSection = createElement(
            "section",
            "analysis-section"
        );

        progressSection.style.marginTop = "24px";

        progressSection.appendChild(
            createElement(
                "h4",
                "",
                "Your Goals & Productivity"
            )
        );

        const progress = createElement(
            "div",
            ""
        );

        progress.id = "analysis-progress";

        progressSection.appendChild(progress);

        card.append(
            heading,
            stats,
            columns,
            progressSection
        );

        hero.insertAdjacentElement(
            "afterend",
            card
        );

        return card;
    }

    function renderStats() {
        const container = $("#analysis-summary-stats");

        if (!container) return;

        const comparison = getWeeklyComparison();
        const goal = getGoalAnalysis();
        const tasks = getTaskAnalysis();

        const stats = [
            {
                label: "This Week",
                value: formatMinutes(comparison.current),
                note: "Total study time"
            },
            {
                label: "Last Week",
                value: formatMinutes(comparison.previous),
                note: "Previous week"
            },
            {
                label: "Daily Goal",
                value: goal.percentage + "%",
                note: formatMinutes(goal.studied) +
                    " studied today"
            },
            {
                label: "Task Completion",
                value: tasks.percentage + "%",
                note: tasks.completed +
                    " of " + tasks.total + " tasks"
            }
        ];

        container.replaceChildren();

        stats.forEach(item => {
            const box = createElement(
                "div",
                "analysis-stat"
            );

            box.append(
                createElement("span", "", item.label),
                createElement("strong", "", item.value),
                createElement("small", "", item.note)
            );

            container.appendChild(box);
        });
    }

    function renderActivity() {
        const container = $("#analysis-daily-activity");

        if (!container) return;

        const data = getDailyActivity();

        const maximum = Math.max(
            1,
            ...data.map(item => item.minutes)
        );

        container.replaceChildren();

        data.forEach(item => {
            const day = createElement(
                "div",
                "analysis-day"
            );

            const track = createElement(
                "div",
                "analysis-bar-track"
            );

            const bar = createElement(
                "div",
                "analysis-bar"
            );

            const percentage = item.minutes > 0
                ? Math.max(
                    4,
                    (item.minutes / maximum) * 100
                )
                : 0;

            bar.style.height = percentage + "%";

            bar.title =
                item.label + ": " +
                formatMinutes(item.minutes);

            track.appendChild(bar);

            day.append(
                track,
                createElement("small", "", item.label)
            );

            container.appendChild(day);
        });
    }

    function renderSubjects() {
        const container = $("#analysis-subject-list");

        if (!container) return;

        const subjects = getSubjectAnalysis();

        container.replaceChildren();

        if (subjects.length === 0) {
            container.appendChild(
                createElement(
                    "div",
                    "analysis-empty",
                    "Complete a study session with a subject to see your subject analysis."
                )
            );

            return;
        }

        const maximum = Math.max(
            1,
            ...subjects.map(item => item.minutes)
        );

        subjects.forEach(subject => {
            const row = createElement(
                "div",
                "analysis-subject-row"
            );

            const percentage =
                (subject.minutes / maximum) * 100;

            const track = createElement(
                "div",
                "analysis-subject-track"
            );

            const fill = createElement(
                "div",
                "analysis-subject-fill"
            );

            fill.style.width = percentage + "%";

            track.appendChild(fill);

            row.append(
                createElement(
                    "span",
                    "analysis-subject-name",
                    subject.name
                ),
                createElement(
                    "span",
                    "analysis-subject-time",
                    formatMinutes(subject.minutes)
                ),
                track
            );

            container.appendChild(row);
        });
    }

    function renderProgress() {
        const container = $("#analysis-progress");

        if (!container) return;

        const goal = getGoalAnalysis();
        const tasks = getTaskAnalysis();
        const comparison = getWeeklyComparison();

        container.replaceChildren();

        const items = [
            {
                label: "Daily Study Goal",
                value: goal.percentage,
                detail:
                    formatMinutes(goal.studied) +
                    " / " +
                    formatMinutes(goal.dailyGoal)
            },
            {
                label: "Task Completion",
                value: tasks.percentage,
                detail:
                    tasks.completed +
                    " completed, " +
                    tasks.pending +
                    " pending"
            },
            {
                label: "Weekly Study Change",
                value: Math.min(
                    100,
                    Math.abs(comparison.percentage)
                ),
                detail:
                    comparison.percentage > 0
                        ? comparison.percentage +
                            "% more than last week"
                        : comparison.percentage < 0
                            ? Math.abs(comparison.percentage) +
                                "% less than last week"
                            : "No change from last week"
            }
        ];

        items.forEach(item => {
            const wrapper = createElement(
                "div",
                "analysis-progress-item"
            );

            const top = createElement(
                "div",
                "analysis-progress-top"
            );

            top.append(
                createElement("span", "", item.label),
                createElement(
                    "strong",
                    "",
                    item.detail
                )
            );

            const track = createElement(
                "div",
                "analysis-progress-track"
            );

            const fill = createElement(
                "div",
                "analysis-progress-fill"
            );

            fill.style.width =
                item.value + "%";

            track.appendChild(fill);

            wrapper.append(top, track);

            container.appendChild(wrapper);
        });
    }

    function update() {
        if (!$("#page-dashboard")) return false;

        if (!createCard()) return false;

        renderStats();
        renderActivity();
        renderSubjects();
        renderProgress();

        return true;
    }

    function startAutoRefresh() {
        stopAutoRefresh();

        state.refreshTimer = window.setInterval(
            function () {
                if (!document.hidden) {
                    update();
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

    function initializeEvents() {
        window.addEventListener(
            "focusly:storage-updated",
            update
        );

        document.addEventListener(
            "focusly:dashboard-updated",
            update
        );

        document.addEventListener(
            "focusly:page-changed",
            function (event) {
                if (
                    event.detail &&
                    event.detail.page === "dashboard"
                ) {
                    update();
                }
            }
        );

        document.addEventListener(
            "visibilitychange",
            function () {
                if (!document.hidden) {
                    update();
                }
            }
        );

        window.addEventListener(
            "focus",
            update
        );
    }

    function initialize() {
        if (state.initialized) return true;

        if (!getStorage()) {
            console.warn(
                "[Dashboard Analysis] Storage unavailable."
            );

            return false;
        }

        addStyles();

        if (!createCard()) {
            return false;
        }

        initializeEvents();

        update();

        startAutoRefresh();

        state.initialized = true;

        console.info(
            "[Dashboard Analysis] Initialized."
        );

        return true;
    }

    const DashboardAnalysis = {
        initialize,
        update,
        getWeeklyComparison,
        getDailyActivity,
        getSubjectAnalysis,
        getGoalAnalysis,
        getTaskAnalysis,

        destroy: function () {
            stopAutoRefresh();

            state.initialized = false;
        }
    };

    window.FocuslyDashboardAnalysis =
        DashboardAnalysis;

    function start() {
        initialize();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            start,
            { once: true }
        );
    } else {
        start();
    }

})(window, document);