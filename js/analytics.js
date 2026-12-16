/* ============================================================
   FOCUSLY — ANALYTICS CENTER
   File: js/analytics.js
   Version: 6.0.0
   Storage: FocuslyStorage / LocalStorage
   ============================================================ */

(function (window, document) {
    "use strict";

    const STORAGE_KEYS = {
        sessions: "studySessions",
        subjects: "subjects",
        tasks: "tasks",
        revisions: "revision",
        settings: "settings"
    };

    const PERIODS = ["today", "week", "month", "year", "all"];

    const state = {
        initialized: false,
        period: "week",
        sessions: [],
        subjects: [],
        tasks: [],
        revisions: [],
        resizeTimer: null,
        eventsBound: false
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    /* ============================================================
       STORAGE
    ============================================================ */

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getArray(key) {
        try {
            const storage = getStorage();

            if (!storage || typeof storage.get !== "function") {
                return [];
            }

            const value = storage.get(key);

            return Array.isArray(value) ? value : [];
        } catch (error) {
            console.error(`[Analytics] Cannot read ${key}:`, error);
            return [];
        }
    }

    function loadData() {
        if (!getStorage()) return false;

        state.sessions = getArray(STORAGE_KEYS.sessions);
        state.subjects = getArray(STORAGE_KEYS.subjects);
        state.tasks = getArray(STORAGE_KEYS.tasks);
        state.revisions = getArray(STORAGE_KEYS.revisions);

        return true;
    }

    function getSettings() {
        try {
            const storage = getStorage();

            if (storage && typeof storage.getSettings === "function") {
                return storage.getSettings() || {};
            }

            return storage?.get(STORAGE_KEYS.settings) || {};
        } catch (error) {
            console.error("[Analytics] Settings read failed:", error);
            return {};
        }
    }

    /* ============================================================
       GENERAL UTILITIES
    ============================================================ */

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        document.dispatchEvent(new CustomEvent("focusly:toast", {
            detail: { message, type }
        }));
    }

    function emitUpdate() {
        document.dispatchEvent(new CustomEvent(
            "focusly:analytics-updated",
            {
                detail: {
                    period: state.period,
                    timestamp: Date.now()
                }
            }
        ));
    }

    /* ============================================================
       DATE UTILITIES
    ============================================================ */

    function parseDate(value) {
        if (!value) return null;

        if (value instanceof Date) {
            return Number.isNaN(value.getTime())
                ? null
                : new Date(value);
        }

        if (typeof value === "number") {
            const date = new Date(value);

            return Number.isNaN(date.getTime())
                ? null
                : date;
        }

        if (typeof value !== "string") return null;

        const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

        if (match) {
            const year = Number(match[1]);
            const month = Number(match[2]);
            const day = Number(match[3]);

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

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? null
            : date;
    }

    function startOfDay(date = new Date()) {
        const result = new Date(date);
        result.setHours(0, 0, 0, 0);
        return result;
    }

    function endOfDay(date = new Date()) {
        const result = new Date(date);
        result.setHours(23, 59, 59, 999);
        return result;
    }

    function getDateKey(date = new Date()) {
        const d = parseDate(date);

        if (!d) return "";

        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0")
        ].join("-");
    }

    function getPeriodStart(period = state.period) {
        const today = startOfDay();

        switch (period) {
            case "today":
                return today;

            case "week": {
                const day = today.getDay();
                const offset = day === 0 ? 6 : day - 1;

                today.setDate(today.getDate() - offset);
                return today;
            }

            case "month":
                return new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    1
                );

            case "year":
                return new Date(today.getFullYear(), 0, 1);

            case "all":
            default:
                return new Date(0);
        }
    }

    function formatDate(date) {
        const parsed = parseDate(date);

        if (!parsed) return "Unknown date";

        return parsed.toLocaleDateString("en-US", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    /* ============================================================
       STUDY SESSION UTILITIES
    ============================================================ */

    function getSessionDate(session) {
        if (!session || typeof session !== "object") {
            return null;
        }

        const fields = [
            session.completedAt,
            session.endedAt,
            session.date,
            session.startedAt,
            session.startTime,
            session.createdAt
        ];

        for (const value of fields) {
            const date = parseDate(value);

            if (date) return date;
        }

        return null;
    }

    function getSessionDuration(session) {
        if (!session || typeof session !== "object") {
            return 0;
        }

        const minuteFields = [
            session.durationMinutes,
            session.studyMinutes,
            session.minutes
        ];

        for (const value of minuteFields) {
            const number = Number(value);

            if (
                value !== null &&
                value !== undefined &&
                value !== "" &&
                Number.isFinite(number) &&
                number >= 0
            ) {
                return number * 60;
            }
        }

        const secondFields = [
            session.durationSeconds,
            session.elapsedSeconds,
            session.duration,
            session.elapsedTime
        ];

        for (const value of secondFields) {
            const number = Number(value);

            if (
                value !== null &&
                value !== undefined &&
                value !== "" &&
                Number.isFinite(number) &&
                number >= 0
            ) {
                return number;
            }
        }

        if (
            typeof session.studyTime === "number" &&
            Number.isFinite(session.studyTime) &&
            session.studyTime >= 0
        ) {
            return session.studyTime * 60;
        }

        const start = parseDate(session.startedAt);
        const end = parseDate(session.endedAt);

        if (start && end && end >= start) {
            return Math.floor((end - start) / 1000);
        }

        return 0;
    }

    function getSessionSubjectId(session) {
        return String(
            session?.subjectId ??
            session?.subjectID ??
            session?.subject ??
            ""
        );
    }

    function getSubjectName(id) {
        if (!id || id === "general") {
            return "General Study";
        }

        const subject = state.subjects.find(item =>
            String(item.id) === String(id)
        );

        return subject?.name || "Unknown Subject";
    }

    function getFilteredSessions(period = state.period) {
        const start = getPeriodStart(period);
        const end = endOfDay();

        return state.sessions.filter(session => {
            const date = getSessionDate(session);

            return (
                date &&
                date >= start &&
                date <= end &&
                getSessionDuration(session) > 0
            );
        });
    }

    function getTotalSeconds(sessions = []) {
        return sessions.reduce(
            (total, session) =>
                total + getSessionDuration(session),
            0
        );
    }

    function formatDuration(seconds) {
        const totalMinutes = Math.floor(
            Math.max(0, Number(seconds) || 0) / 60
        );

        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        }

        return `${minutes}m`;
    }

    function formatLongDuration(seconds) {
        const totalMinutes = Math.floor(
            Math.max(0, Number(seconds) || 0) / 60
        );

        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        if (hours === 0) {
            return `${minutes} minutes`;
        }

        return `${hours} hours ${minutes} minutes`;
    }

    /* ============================================================
       DAILY STUDY DATA
    ============================================================ */

    function getDailyStudyData(days = 7) {
        const result = [];
        const today = startOfDay();

        const safeDays = Math.max(
            1,
            Math.min(366, Math.floor(Number(days) || 7))
        );

        for (let i = safeDays - 1; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);

            const key = getDateKey(date);

            const seconds = state.sessions.reduce(
                (total, session) => {
                    const sessionDate = getSessionDate(session);

                    if (
                        sessionDate &&
                        getDateKey(sessionDate) === key
                    ) {
                        return total + getSessionDuration(session);
                    }

                    return total;
                },
                0
            );

            result.push({
                date,
                key,
                seconds,
                label: date.toLocaleDateString("en-US", {
                    weekday: "short"
                })
            });
        }

        return result;
    }

    /* ============================================================
       SUBJECT ANALYSIS
    ============================================================ */

    function getSubjectStats(sessions = getFilteredSessions()) {
        const stats = {};

        sessions.forEach(session => {
            const id = getSessionSubjectId(session) || "general";
            const duration = getSessionDuration(session);

            if (!stats[id]) {
                stats[id] = {
                    id,
                    name: getSubjectName(id),
                    seconds: 0,
                    sessions: 0
                };
            }

            stats[id].seconds += duration;
            stats[id].sessions++;
        });

        return Object.values(stats).sort(
            (a, b) => b.seconds - a.seconds
        );
    }

    /* ============================================================
       STREAK AND DAILY AVERAGE
    ============================================================ */

    function getStudyDays() {
        const days = new Set();

        state.sessions.forEach(session => {
            const date = getSessionDate(session);

            if (!date || getSessionDuration(session) <= 0) {
                return;
            }

            days.add(getDateKey(date));
        });

        return days;
    }

    function getStreak() {
        const days = getStudyDays();
        const checkDate = startOfDay();

        if (!days.has(getDateKey(checkDate))) {
            checkDate.setDate(checkDate.getDate() - 1);
        }

        let streak = 0;

        while (days.has(getDateKey(checkDate))) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
        }

        return streak;
    }

    function getAverageDailySeconds(sessions = getFilteredSessions()) {
        const activeDays = new Set();

        sessions.forEach(session => {
            const date = getSessionDate(session);

            if (date && getSessionDuration(session) > 0) {
                activeDays.add(getDateKey(date));
            }
        });

        if (!activeDays.size) return 0;

        return Math.round(
            getTotalSeconds(sessions) / activeDays.size
        );
    }

    function getTodaySeconds() {
        const today = getDateKey();

        return state.sessions.reduce((total, session) => {
            const date = getSessionDate(session);

            if (
                date &&
                getDateKey(date) === today &&
                getSessionDuration(session) > 0
            ) {
                return total + getSessionDuration(session);
            }

            return total;
        }, 0);
    }

    /* ============================================================
       TASK AND REVISION STATISTICS
    ============================================================ */

    function isTaskCompleted(task) {
        return (
            task.completed === true ||
            task.status === "completed" ||
            task.status === "done" ||
            Boolean(task.completedAt)
        );
    }

    function getTaskStats() {
        const total = state.tasks.length;

        const completed = state.tasks.filter(
            isTaskCompleted
        ).length;

        return {
            total,
            completed,
            pending: Math.max(0, total - completed),
            percentage: total
                ? Math.round(completed / total * 100)
                : 0
        };
    }

    function getRevisionStats() {
        const total = state.revisions.length;

        const completed = state.revisions.filter(
            revision =>
                revision.completed === true ||
                revision.status === "completed"
        ).length;

        return {
            total,
            completed,
            pending: Math.max(0, total - completed),
            percentage: total
                ? Math.round(completed / total * 100)
                : 0
        };
    }

    /* ============================================================
       DAILY GOAL
    ============================================================ */

    function getDailyGoal() {
        const settings = getSettings();

        const candidates = [
            settings.dailyStudyGoal,
            settings.studyGoal,
            settings.dailyGoal
        ];

        const value = candidates
            .map(Number)
            .find(number =>
                Number.isFinite(number) && number > 0
            );

        return value || 240;
    }

    /* ============================================================
       INTERFACE
    ============================================================ */

    function createInterface() {
        const page = $("#page-analytics");

        if (!page) return false;

        let container = $("#analytics-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "analytics-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <section class="fa-wrapper">

                <header class="fa-heading">
                    <div>
                        <span class="fa-eyebrow">YOUR LEARNING JOURNEY</span>
                        <h2>Analytics Center</h2>
                        <p>Understand your progress and make every study session count.</p>
                    </div>

                    <button type="button" id="fa-refresh">
                        ↻ Refresh
                    </button>
                </header>

                <div class="fa-periods" role="group"
                    aria-label="Analytics time period">

                    <button data-period="today">Today</button>
                    <button data-period="week">This Week</button>
                    <button data-period="month">This Month</button>
                    <button data-period="year">This Year</button>
                    <button data-period="all">All Time</button>

                </div>

                <div class="fa-overview">

                    <article class="fa-overview-card">
                        <span class="fa-icon">⏱️</span>
                        <small>Study Time</small>
                        <strong id="fa-total-time">0m</strong>
                        <span id="fa-time-caption">Selected period</span>
                    </article>

                    <article class="fa-overview-card">
                        <span class="fa-icon">📖</span>
                        <small>Study Sessions</small>
                        <strong id="fa-total-sessions">0</strong>
                        <span>Recorded sessions</span>
                    </article>

                    <article class="fa-overview-card">
                        <span class="fa-icon">🔥</span>
                        <small>Current Streak</small>
                        <strong id="fa-streak">0 days</strong>
                        <span>Consecutive study days</span>
                    </article>

                    <article class="fa-overview-card">
                        <span class="fa-icon">🎯</span>
                        <small>Daily Average</small>
                        <strong id="fa-average">0m</strong>
                        <span>Average on active days</span>
                    </article>

                </div>

                <div class="fa-main-grid">

                    <article class="fa-panel">
                        <div class="fa-panel-heading">
                            <div>
                                <span class="fa-eyebrow">STUDY ACTIVITY</span>
                                <h3>Study Time Overview</h3>
                            </div>
                            <span class="fa-chart-label">Last 7 Days</span>
                        </div>

                        <div class="fa-chart-area">
                            <canvas id="fa-weekly-chart"
                                aria-label="Weekly study time chart"></canvas>
                        </div>
                    </article>

                    <article class="fa-panel">
                        <div class="fa-panel-heading">
                            <div>
                                <span class="fa-eyebrow">DAILY TARGET</span>
                                <h3>Today's Goal</h3>
                            </div>
                        </div>

                        <div class="fa-goal-circle" id="fa-goal-circle">
                            <div>
                                <strong id="fa-goal-percent">0%</strong>
                                <small>Completed</small>
                            </div>
                        </div>

                        <div class="fa-goal-info">
                            <strong id="fa-goal-time">0m / 4h</strong>
                            <span id="fa-goal-message">Start your study session.</span>
                        </div>
                    </article>

                </div>

                <article class="fa-panel fa-subject-panel">
                    <div class="fa-panel-heading">
                        <div>
                            <span class="fa-eyebrow">SUBJECT PERFORMANCE</span>
                            <h3>Where You Spend Your Time</h3>
                        </div>
                    </div>

                    <div id="fa-subject-list"></div>
                </article>

                <div class="fa-bottom-grid">

                    <article class="fa-panel">
                        <div class="fa-panel-heading">
                            <div>
                                <span class="fa-eyebrow">TASK MANAGEMENT</span>
                                <h3>Task Completion</h3>
                            </div>
                        </div>

                        <div class="fa-mini-progress">
                            <div class="fa-mini-progress-top">
                                <strong id="fa-task-percent">0%</strong>
                                <span id="fa-task-count">0 / 0 completed</span>
                            </div>

                            <div class="fa-progress-track">
                                <div id="fa-task-fill"></div>
                            </div>
                        </div>

                        <div class="fa-stat-row">
                            <span>Completed Tasks</span>
                            <strong id="fa-task-completed">0</strong>
                        </div>

                        <div class="fa-stat-row">
                            <span>Pending Tasks</span>
                            <strong id="fa-task-pending">0</strong>
                        </div>
                    </article>

                    <article class="fa-panel">
                        <div class="fa-panel-heading">
                            <div>
                                <span class="fa-eyebrow">REVISION TRACKER</span>
                                <h3>Revision Progress</h3>
                            </div>
                        </div>

                        <div class="fa-mini-progress">
                            <div class="fa-mini-progress-top">
                                <strong id="fa-revision-percent">0%</strong>
                                <span id="fa-revision-count">0 / 0 completed</span>
                            </div>

                            <div class="fa-progress-track">
                                <div id="fa-revision-fill"></div>
                            </div>
                        </div>

                        <div class="fa-stat-row">
                            <span>Completed Revisions</span>
                            <strong id="fa-revision-completed">0</strong>
                        </div>

                        <div class="fa-stat-row">
                            <span>Pending Revisions</span>
                            <strong id="fa-revision-pending">0</strong>
                        </div>
                    </article>

                </div>

                <article class="fa-panel fa-insight-panel">
                    <div>
                        <span class="fa-eyebrow">PERSONAL INSIGHTS</span>
                        <h3>Your Study Summary</h3>
                    </div>

                    <div id="fa-insights"></div>
                </article>

                <div class="fa-footer-note">
                    Your analytics are calculated from study data saved on this device.
                </div>

            </section>
        `;

        injectStyles();
        return true;
    }

    /* ============================================================
       STYLES
    ============================================================ */

    function injectStyles() {
        if ($("#focusly-analytics-styles")) return;

        const style = document.createElement("style");
        style.id = "focusly-analytics-styles";

        style.textContent = `
            .fa-wrapper {
                padding: 8px 0 30px;
                color: var(--text-primary, #243047);
            }

            .fa-wrapper *,
            .fa-wrapper *::before,
            .fa-wrapper *::after {
                box-sizing: border-box;
            }

            .fa-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 15px;
                margin-bottom: 22px;
            }

            .fa-eyebrow {
                display: block;
                margin-bottom: 7px;
                color: #6558df;
                font-size: 10px;
                font-weight: 800;
                letter-spacing: 1.3px;
            }

            .fa-heading h2 {
                margin: 0 0 7px;
                font-size: clamp(22px, 3vw, 30px);
            }

            .fa-heading p {
                margin: 0;
                color: var(--text-muted, #8490a3);
                font-size: 13px;
                line-height: 1.5;
            }

            .fa-heading button,
            .fa-periods button {
                border: 1px solid var(--border-color, #e7e9f1);
                background: var(--card-bg, var(--surface, #fff));
                color: var(--text-primary, #243047);
                cursor: pointer;
                font-weight: 700;
            }

            .fa-heading button {
                padding: 11px 15px;
                border-radius: 10px;
                font-size: 12px;
            }

            .fa-periods {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-bottom: 17px;
            }

            .fa-periods button {
                padding: 9px 13px;
                border-radius: 20px;
                color: var(--text-muted, #8490a3);
                font-size: 11px;
            }

            .fa-periods button.active {
                color: #fff;
                border-color: #5146e5;
                background: #5146e5;
            }

            .fa-overview {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 12px;
                margin-bottom: 16px;
            }

            .fa-overview-card {
                display: flex;
                flex-direction: column;
                align-items: flex-start;
                gap: 7px;
                min-width: 0;
                padding: 17px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 15px;
                background: var(--card-bg, var(--surface, #fff));
            }

            .fa-icon {
                font-size: 22px;
            }

            .fa-overview-card small,
            .fa-overview-card > span:last-child {
                color: var(--text-muted, #8490a3);
                font-size: 11px;
            }

            .fa-overview-card strong {
                font-size: clamp(20px, 2vw, 26px);
                overflow-wrap: anywhere;
            }

            .fa-panel {
                min-width: 0;
                padding: 19px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 15px;
                background: var(--card-bg, var(--surface, #fff));
            }

            .fa-main-grid {
                display: grid;
                grid-template-columns: minmax(0, 1.7fr) minmax(240px, 1fr);
                gap: 15px;
                margin-bottom: 16px;
            }

            .fa-panel-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                margin-bottom: 17px;
            }

            .fa-panel-heading h3,
            .fa-insight-panel h3 {
                margin: 0;
                font-size: 15px;
            }

            .fa-chart-label {
                padding: 6px 9px;
                border-radius: 8px;
                background: var(--bg-secondary, #f0f1f7);
                color: var(--text-muted, #8490a3);
                font-size: 10px;
            }

            .fa-chart-area {
                position: relative;
                width: 100%;
                height: 230px;
            }

            #fa-weekly-chart {
                display: block;
                width: 100%;
                height: 100%;
            }

            .fa-goal-circle {
                width: 175px;
                height: 175px;
                display: grid;
                place-items: center;
                margin: 12px auto;
                border-radius: 50%;
                background: conic-gradient(
                    #5146e5 0deg,
                    var(--bg-secondary, #eceef5) 0deg
                );
                position: relative;
            }

            .fa-goal-circle::before {
                content: "";
                position: absolute;
                width: 139px;
                height: 139px;
                border-radius: 50%;
                background: var(--card-bg, #fff);
            }

            .fa-goal-circle > div {
                z-index: 1;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 5px;
            }

            .fa-goal-circle strong {
                font-size: 27px;
            }

            .fa-goal-circle small {
                color: var(--text-muted, #8490a3);
                font-size: 11px;
            }

            .fa-goal-info {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 6px;
                margin-top: 12px;
                text-align: center;
            }

            .fa-goal-info strong {
                font-size: 15px;
            }

            .fa-goal-info span {
                color: var(--text-muted, #8490a3);
                font-size: 11px;
            }

            .fa-subject-panel {
                margin-bottom: 16px;
            }

            .fa-subject-item {
                display: grid;
                grid-template-columns: minmax(90px, 1fr) minmax(100px, 2fr) auto;
                align-items: center;
                gap: 12px;
                padding: 11px 0;
                border-bottom: 1px solid var(--border-color, #e7e9f1);
            }

            .fa-subject-item:last-child {
                border-bottom: 0;
            }

            .fa-subject-name {
                font-size: 12px;
                font-weight: 700;
                overflow-wrap: anywhere;
            }

            .fa-subject-track,
            .fa-progress-track {
                height: 8px;
                overflow: hidden;
                border-radius: 20px;
                background: var(--bg-secondary, #eceef5);
            }

            .fa-subject-track div,
            .fa-progress-track div {
                height: 100%;
                width: 0;
                border-radius: inherit;
                background: linear-gradient(90deg, #5146e5, #27b7a5);
                transition: width .4s ease;
            }

            .fa-subject-time {
                color: var(--text-muted, #8490a3);
                font-size: 10px;
                white-space: nowrap;
            }

            .fa-empty {
                padding: 25px 10px;
                color: var(--text-muted, #8490a3);
                text-align: center;
                font-size: 12px;
            }

            .fa-bottom-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 15px;
                margin-bottom: 16px;
            }

            .fa-mini-progress {
                margin-bottom: 16px;
            }

            .fa-mini-progress-top {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                margin-bottom: 9px;
            }

            .fa-mini-progress-top strong {
                color: #6558df;
                font-size: 22px;
            }

            .fa-mini-progress-top span {
                color: var(--text-muted, #8490a3);
                font-size: 10px;
            }

            .fa-stat-row {
                display: flex;
                justify-content: space-between;
                gap: 10px;
                padding: 10px 0;
                border-top: 1px solid var(--border-color, #e7e9f1);
                font-size: 12px;
            }

            .fa-stat-row span {
                color: var(--text-muted, #8490a3);
            }

            .fa-insight-panel {
                margin-bottom: 16px;
            }

            .fa-insight-panel h3 {
                margin-bottom: 15px;
            }

            .fa-insight {
                display: flex;
                align-items: flex-start;
                gap: 11px;
                padding: 12px;
                margin-top: 9px;
                border-radius: 10px;
                background: var(--bg-secondary, #f0f1f7);
            }

            .fa-insight > span {
                font-size: 19px;
            }

            .fa-insight strong {
                display: block;
                margin-bottom: 4px;
                font-size: 12px;
            }

            .fa-insight p {
                margin: 0;
                color: var(--text-muted, #8490a3);
                font-size: 11px;
                line-height: 1.5;
            }

            .fa-footer-note {
                padding: 12px;
                color: var(--text-muted, #8490a3);
                font-size: 10px;
                text-align: center;
            }

            .fa-wrapper button:focus-visible {
                outline: 2px solid #6558df;
                outline-offset: 3px;
            }

            @media(max-width: 850px) {
                .fa-overview {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .fa-main-grid {
                    grid-template-columns: 1fr;
                }
            }

            @media(max-width: 600px) {
                .fa-heading {
                    align-items: flex-start;
                    flex-direction: column;
                }

                .fa-bottom-grid {
                    grid-template-columns: 1fr;
                }

                .fa-chart-area {
                    height: 190px;
                }

                .fa-panel {
                    padding: 15px;
                }

                .fa-subject-item {
                    grid-template-columns: minmax(75px, 1fr) minmax(60px, 1.2fr) auto;
                    gap: 8px;
                }
            }

            @media(max-width: 380px) {
                .fa-overview-card {
                    padding: 12px;
                }

                .fa-overview-card strong {
                    font-size: 19px;
                }

                .fa-periods button {
                    padding: 8px 10px;
                    font-size: 10px;
                }
            }

            @media(prefers-reduced-motion: reduce) {
                .fa-wrapper *,
                .fa-wrapper *::before,
                .fa-wrapper *::after {
                    transition-duration: .01ms !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ============================================================
       RENDER OVERVIEW
    ============================================================ */

    function renderOverview() {
        const sessions = getFilteredSessions();

        $("#fa-total-time").textContent =
            formatDuration(getTotalSeconds(sessions));

        $("#fa-total-sessions").textContent =
            String(sessions.length);

        $("#fa-streak").textContent =
            `${getStreak()} days`;

        $("#fa-average").textContent =
            formatDuration(getAverageDailySeconds(sessions));

        const captions = {
            today: "Today's study time",
            week: "This week's study time",
            month: "This month's study time",
            year: "This year's study time",
            all: "All recorded study time"
        };

        $("#fa-time-caption").textContent =
            captions[state.period] || "Selected period";
    }

    /* ============================================================
       DAILY GOAL
    ============================================================ */

    function renderGoal() {
        const goalSeconds = getDailyGoal() * 60;
        const todaySeconds = getTodaySeconds();

        const percentage = Math.min(
            100,
            Math.round(todaySeconds / goalSeconds * 100)
        );

        const degrees = percentage * 3.6;
        const circle = $("#fa-goal-circle");

        if (circle) {
            circle.style.background = `
                conic-gradient(
                    #5146e5 0deg,
                    #27b7a5 ${degrees}deg,
                    var(--bg-secondary, #eceef5) ${degrees}deg,
                    var(--bg-secondary, #eceef5) 360deg
                )
            `;
        }

        $("#fa-goal-percent").textContent = `${percentage}%`;

        $("#fa-goal-time").textContent =
            `${formatDuration(todaySeconds)} / ${formatDuration(goalSeconds)}`;

        $("#fa-goal-message").textContent =
            percentage >= 100
                ? "Daily study goal achieved!"
                : percentage >= 70
                    ? "Almost there. Keep going!"
                    : percentage >= 30
                        ? "Good progress. Stay consistent!"
                        : "Start your study session.";
    }

    /* ============================================================
       SUBJECT ANALYSIS
    ============================================================ */

    function renderSubjects() {
        const container = $("#fa-subject-list");

        if (!container) return;

        const subjects = getSubjectStats(
            getFilteredSessions()
        );

        if (!subjects.length) {
            container.innerHTML = `
                <div class="fa-empty">
                    No subject study data available for this period.
                </div>
            `;
            return;
        }

        const maxSeconds = Math.max(
            ...subjects.map(item => item.seconds),
            1
        );

        container.innerHTML = subjects.map(subject => {
            const percentage = Math.round(
                subject.seconds / maxSeconds * 100
            );

            return `
                <div class="fa-subject-item">
                    <span class="fa-subject-name">
                        ${escapeHTML(subject.name)}
                    </span>

                    <div class="fa-subject-track">
                        <div style="width:${percentage}%"></div>
                    </div>

                    <span class="fa-subject-time">
                        ${formatDuration(subject.seconds)}
                    </span>
                </div>
            `;
        }).join("");
    }

    /* ============================================================
       TASK AND REVISION PROGRESS
    ============================================================ */

    function renderTaskStats() {
        const stats = getTaskStats();

        $("#fa-task-percent").textContent =
            `${stats.percentage}%`;

        $("#fa-task-count").textContent =
            `${stats.completed} / ${stats.total} completed`;

        $("#fa-task-fill").style.width =
            `${stats.percentage}%`;

        $("#fa-task-completed").textContent =
            stats.completed;

        $("#fa-task-pending").textContent =
            stats.pending;
    }

    function renderRevisionStats() {
        const stats = getRevisionStats();

        $("#fa-revision-percent").textContent =
            `${stats.percentage}%`;

        $("#fa-revision-count").textContent =
            `${stats.completed} / ${stats.total} completed`;

        $("#fa-revision-fill").style.width =
            `${stats.percentage}%`;

        $("#fa-revision-completed").textContent =
            stats.completed;

        $("#fa-revision-pending").textContent =
            stats.pending;
    }

    /* ============================================================
       WEEKLY CHART
    ============================================================ */

    function drawWeeklyChart() {
        const canvas = $("#fa-weekly-chart");

        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();

        if (!rect.width || !rect.height) return;

        const ratio = Math.max(
            1,
            Math.min(window.devicePixelRatio || 1, 3)
        );

        const width = rect.width;
        const height = rect.height;

        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);

        const context = canvas.getContext("2d");

        if (!context) return;

        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);

        const data = getDailyStudyData(7);

        const padding = {
            top: 18,
            right: 12,
            bottom: 32,
            left: 38
        };

        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;

        if (chartWidth <= 0 || chartHeight <= 0) return;

        const maxHours = Math.max(
            ...data.map(item => item.seconds / 3600),
            1
        );

        const roundedMax = Math.max(1, Math.ceil(maxHours));

        const styles = getComputedStyle(document.body);

        const gridColor =
            styles.getPropertyValue("--border-color").trim() ||
            "#e7e9f1";

        const textColor =
            styles.getPropertyValue("--text-muted").trim() ||
            "#8490a3";

        context.font = "10px Arial";
        context.textAlign = "right";
        context.textBaseline = "middle";

        for (let i = 0; i <= 4; i++) {
            const y = padding.top + chartHeight * (i / 4);
            const value = roundedMax * (1 - i / 4);

            context.beginPath();
            context.strokeStyle = gridColor;
            context.lineWidth = 1;
            context.moveTo(padding.left, y);
            context.lineTo(width - padding.right, y);
            context.stroke();

            context.fillStyle = textColor;

            context.fillText(
                `${value.toFixed(value % 1 ? 1 : 0)}h`,
                padding.left - 7,
                y
            );
        }

        const step = chartWidth / data.length;
        const barWidth = Math.min(25, step * 0.55);

        data.forEach((item, index) => {
            const hours = item.seconds / 3600;

            const barHeight =
                chartHeight * (hours / roundedMax);

            const x =
                padding.left +
                step * index +
                (step - barWidth) / 2;

            const y =
                padding.top +
                chartHeight -
                barHeight;

            const actualHeight = Math.max(2, barHeight);
            const radius = Math.min(
                6,
                barWidth / 2,
                actualHeight / 2
            );

            context.fillStyle = "#6558df";

            context.beginPath();
            context.moveTo(x + radius, y);
            context.lineTo(x + barWidth - radius, y);
            context.quadraticCurveTo(
                x + barWidth,
                y,
                x + barWidth,
                y + radius
            );
            context.lineTo(
                x + barWidth,
                y + actualHeight
            );
            context.lineTo(
                x,
                y + actualHeight
            );
            context.lineTo(x, y + radius);
            context.quadraticCurveTo(
                x,
                y,
                x + radius,
                y
            );
            context.closePath();
            context.fill();

            context.fillStyle = textColor;
            context.textAlign = "center";
            context.textBaseline = "top";

            context.fillText(
                item.label,
                x + barWidth / 2,
                height - padding.bottom + 10
            );
        });
    }

    /* ============================================================
       PERSONAL INSIGHTS
    ============================================================ */

    function renderInsights() {
        const container = $("#fa-insights");

        if (!container) return;

        const sessions = getFilteredSessions();
        const totalSeconds = getTotalSeconds(sessions);
        const average = getAverageDailySeconds(sessions);
        const subjects = getSubjectStats(sessions);
        const streak = getStreak();

        const insights = [];

        if (!sessions.length) {
            insights.push({
                icon: "📘",
                title: "Your learning journey starts here",
                text: "Complete a study session to begin building your personal analytics."
            });
        } else {
            insights.push({
                icon: "⏱️",
                title: "Your study time",
                text: `You studied for ${formatLongDuration(totalSeconds)} during the selected period.`
            });

            insights.push({
                icon: "📊",
                title: "Daily average",
                text: `Your average study time on active days is ${formatLongDuration(average)}.`
            });

            if (subjects.length) {
                insights.push({
                    icon: "🏆",
                    title: "Most studied subject",
                    text: `${subjects[0].name} is your most studied subject in the selected period.`
                });
            }

            insights.push({
                icon: "🔥",
                title: "Study streak",
                text: streak > 0
                    ? `You have studied for ${streak} consecutive day${streak === 1 ? "" : "s"}.`
                    : "Start a new study streak by completing a study session today."
            });
        }

        const taskStats = getTaskStats();

        if (taskStats.total > 0) {
            insights.push({
                icon: "✅",
                title: "Task progress",
                text: `You have completed ${taskStats.completed} out of ${taskStats.total} tasks.`
            });
        }

        const revisionStats = getRevisionStats();

        if (revisionStats.total > 0) {
            insights.push({
                icon: "📚",
                title: "Revision progress",
                text: `You have completed ${revisionStats.completed} out of ${revisionStats.total} revision topics.`
            });
        }

        container.innerHTML = insights.map(item => `
            <div class="fa-insight">
                <span>${item.icon}</span>
                <div>
                    <strong>${escapeHTML(item.title)}</strong>
                    <p>${escapeHTML(item.text)}</p>
                </div>
            </div>
        `).join("");
    }

    /* ============================================================
       RENDER ALL
    ============================================================ */

    function render() {
        if (!$("#analytics-container")) return false;

        renderOverview();
        renderGoal();
        renderSubjects();
        renderTaskStats();
        renderRevisionStats();
        renderInsights();

        window.requestAnimationFrame(drawWeeklyChart);

        return true;
    }

    /* ============================================================
       PERIOD FILTERS
    ============================================================ */

    function setPeriod(period) {
        if (!PERIODS.includes(period)) return false;

        state.period = period;

        const container = $("#analytics-container");

        if (container) {
            container.querySelectorAll("[data-period]")
                .forEach(button => {
                    const active =
                        button.dataset.period === period;

                    button.classList.toggle("active", active);
                    button.setAttribute(
                        "aria-pressed",
                        String(active)
                    );
                });
        }

        render();
        emitUpdate();

        return true;
    }

    /* ============================================================
       EVENT HANDLING
    ============================================================ */

    function bindEvents() {
        const container = $("#analytics-container");

        if (!container || state.eventsBound) return;

        state.eventsBound = true;

        container.addEventListener("click", event => {
            const target = event.target;

            if (!(target instanceof Element)) return;

            const periodButton = target.closest("[data-period]");

            if (periodButton) {
                setPeriod(periodButton.dataset.period);
                return;
            }

            if (target.closest("#fa-refresh")) {
                refresh();
                notify("Analytics refreshed.");
            }
        });

        window.addEventListener("resize", handleResize);

        [
            "focusly:tasks-updated",
            "focusly:revision-updated",
            "focusly:subjects-updated",
            "focusly:data-changed"
        ].forEach(eventName => {
            document.addEventListener(
                eventName,
                handleDataChange
            );
        });
    }

    function handleResize() {
        clearTimeout(state.resizeTimer);

        state.resizeTimer = setTimeout(() => {
            if (state.initialized) {
                drawWeeklyChart();
            }
        }, 150);
    }

    function handleDataChange() {
        if (!state.initialized) return;

        loadData();
        render();
    }

    /* ============================================================
       REFRESH
    ============================================================ */

    function refresh() {
        if (!loadData()) return false;

        if (!$("#analytics-container")) {
            return init();
        }

        render();
        return true;
    }

    /* ============================================================
       INITIALIZATION
    ============================================================ */

    function init() {
        if (state.initialized) {
            loadData();
            render();
            return true;
        }

        if (!getStorage()) {
            console.warn(
                "[Focusly Analytics] FocuslyStorage is unavailable."
            );
            return false;
        }

        if (!$("#page-analytics")) return false;

        if (!loadData()) return false;
        if (!createInterface()) return false;

        bindEvents();

        state.initialized = true;

        render();

        console.log("[Focusly] Analytics Center initialized.");

        return true;
    }

    /* ============================================================
       PUBLIC API
    ============================================================ */

    window.FocuslyAnalytics = {
        init,
        refresh,
        render,

        getPeriod: () => state.period,

        setPeriod,

        getStats() {
            const sessions = getFilteredSessions();

            return {
                period: state.period,
                totalSessions: sessions.length,
                totalSeconds: getTotalSeconds(sessions),
                averageDailySeconds:
                    getAverageDailySeconds(sessions),
                streak: getStreak(),
                todaySeconds: getTodaySeconds(),
                dailyGoal: getDailyGoal(),
                taskStats: getTaskStats(),
                revisionStats: getRevisionStats(),
                subjectStats: getSubjectStats(sessions)
            };
        },

        getDailyStudyData,
        getSubjectStats,
        getTaskStats,
        getRevisionStats,
        getStreak,
        getTodaySeconds,
        getDailyGoal,
        formatDuration
    };

    /* ============================================================
       STARTUP
    ============================================================ */

    function initializeAnalytics() {
        if (init()) return;

        let attempts = 0;

        const retry = window.setInterval(() => {
            attempts++;

            if (init() || attempts >= 10) {
                window.clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeAnalytics,
            { once: true }
        );
    } else {
        initializeAnalytics();
    }

    document.addEventListener(
        "focusly:page-changed",
        event => {
            if (
                event.detail &&
                event.detail.page === "analytics"
            ) {
                refresh();
                window.requestAnimationFrame(drawWeeklyChart);
            }
        }
    );

})(window, document);