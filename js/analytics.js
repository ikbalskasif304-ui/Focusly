/* ============================================================
   FOCUSLY — ANALYTICS CENTER
   File: js/analytics.js
   Storage: FocuslyStorage (LocalStorage)
   ============================================================ */

(function () {
    "use strict";

    const FocuslyAnalytics = {
        initialized: false,
        period: "week",
        sessions: [],
        subjects: [],
        tasks: [],
        exams: [],
        revisions: [],
        habits: [],

        init() {
            if (this.initialized) return true;

            if (!window.FocuslyStorage) {
                console.warn("FocuslyStorage is not available.");
                return false;
            }

            this.loadData();
            this.createInterface();
            this.bindEvents();
            this.render();

            this.initialized = true;
            return true;
        },

        loadData() {
            const getArray = key => {
                const value = FocuslyStorage.get(key);
                return Array.isArray(value) ? value : [];
            };

            this.sessions = getArray("studySessions");
            this.subjects = getArray("subjects");
            this.tasks = getArray("tasks");
            this.exams = getArray("exams");
            this.revisions = getArray("revision");
            this.habits = getArray("habits");
        },

        escapeHTML(value) {
            return String(value ?? "").replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[char]);
        },

        getDateKey(date = new Date()) {
            const d = new Date(date);

            if (Number.isNaN(d.getTime())) return "";

            return [
                d.getFullYear(),
                String(d.getMonth() + 1).padStart(2, "0"),
                String(d.getDate()).padStart(2, "0")
            ].join("-");
        },

        parseDate(value) {
            if (!value) return null;

            if (typeof value === "number") {
                const date = new Date(value);
                return Number.isNaN(date.getTime()) ? null : date;
            }

            if (typeof value === "string") {
                const date = new Date(value);
                return Number.isNaN(date.getTime()) ? null : date;
            }

            return null;
        },

        getSessionDate(session) {
            const value =
                session.date ||
                session.startedAt ||
                session.startTime ||
                session.createdAt ||
                session.completedAt;

            return this.parseDate(value);
        },

        getSessionDuration(session) {
            const candidates = [
                session.durationSeconds,
                session.duration,
                session.studyTime,
                session.elapsedTime
            ];

            let value = candidates.find(item =>
                typeof item === "number" &&
                Number.isFinite(item) &&
                item > 0
            );

            if (!value) {
                if (
                    session.startedAt &&
                    session.endedAt
                ) {
                    const start = this.parseDate(session.startedAt);
                    const end = this.parseDate(session.endedAt);

                    if (start && end) {
                        value = Math.max(
                            0,
                            Math.floor((end - start) / 1000)
                        );
                    }
                }
            }

            if (!value) return 0;

            /*
             * Explicit durationSeconds is always seconds.
             * Other duration fields are treated as seconds
             * unless their names indicate minutes.
             */

            if (
                typeof session.studyTime === "number" &&
                session.studyTime > 0 &&
                !session.durationSeconds &&
                !session.duration
            ) {
                return session.studyTime * 60;
            }

            return value;
        },

        getSessionSubjectId(session) {
            return (
                session.subjectId ||
                session.subject ||
                session.subjectID ||
                ""
            );
        },

        getSubjectName(id) {
            const subject = this.subjects.find(item =>
                item.id === id
            );

            return subject ? subject.name : "General Study";
        },

        getTaskCompleted(task) {
            return (
                task.completed === true ||
                task.status === "completed" ||
                task.status === "done" ||
                Boolean(task.completedAt)
            );
        },

        getPeriodStart(period = this.period) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            if (period === "today") {
                return today;
            }

            if (period === "week") {
                const day = today.getDay();
                const difference = day === 0 ? 6 : day - 1;

                today.setDate(today.getDate() - difference);
                return today;
            }

            if (period === "month") {
                return new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    1
                );
            }

            if (period === "year") {
                return new Date(today.getFullYear(), 0, 1);
            }

            return new Date(0);
        },

        getFilteredSessions(period = this.period) {
            const start = this.getPeriodStart(period);
            const end = new Date();
            end.setHours(23, 59, 59, 999);

            return this.sessions.filter(session => {
                const date = this.getSessionDate(session);

                return date && date >= start && date <= end;
            });
        },

        getTotalSeconds(sessions) {
            return sessions.reduce(
                (total, session) =>
                    total + this.getSessionDuration(session),
                0
            );
        },

        formatDuration(seconds) {
            const totalMinutes = Math.floor(seconds / 60);
            const hours = Math.floor(totalMinutes / 60);
            const minutes = totalMinutes % 60;

            if (hours > 0) {
                return `${hours}h ${minutes}m`;
            }

            return `${minutes}m`;
        },

        formatLongDuration(seconds) {
            const totalMinutes = Math.floor(seconds / 60);
            const hours = Math.floor(totalMinutes / 60);
            const minutes = totalMinutes % 60;

            if (hours === 0) {
                return `${minutes} minutes`;
            }

            return `${hours} hours ${minutes} minutes`;
        },

        getDailyStudyData(days = 7) {
            const result = [];
            const today = new Date();

            for (let i = days - 1; i >= 0; i--) {
                const date = new Date(today);
                date.setHours(0, 0, 0, 0);
                date.setDate(date.getDate() - i);

                const key = this.getDateKey(date);

                const seconds = this.sessions.reduce(
                    (total, session) => {
                        const sessionDate = this.getSessionDate(session);

                        if (
                            sessionDate &&
                            this.getDateKey(sessionDate) === key
                        ) {
                            return total + this.getSessionDuration(session);
                        }

                        return total;
                    },
                    0
                );

                result.push({
                    date,
                    key,
                    seconds,
                    label: date.toLocaleDateString(undefined, {
                        weekday: "short"
                    })
                });
            }

            return result;
        },

        getSubjectStats(sessions) {
            const stats = {};

            sessions.forEach(session => {
                const id = this.getSessionSubjectId(session) || "general";
                const name = this.getSubjectName(id);
                const duration = this.getSessionDuration(session);

                if (!stats[id]) {
                    stats[id] = {
                        id,
                        name,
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
        },

        getStreak() {
            const studyDays = new Set(
                this.sessions
                    .map(session => {
                        const date = this.getSessionDate(session);
                        return date ? this.getDateKey(date) : null;
                    })
                    .filter(Boolean)
            );

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            let checkDate = new Date(today);
            let streak = 0;

            if (!studyDays.has(this.getDateKey(checkDate))) {
                checkDate.setDate(checkDate.getDate() - 1);
            }

            while (studyDays.has(this.getDateKey(checkDate))) {
                streak++;
                checkDate.setDate(checkDate.getDate() - 1);
            }

            return streak;
        },

        getMostStudiedSubject(sessions) {
            const subjects = this.getSubjectStats(sessions);

            return subjects.length ? subjects[0] : null;
        },

        getAverageDailySeconds(sessions) {
            if (!sessions.length) return 0;

            const uniqueDays = new Set(
                sessions
                    .map(session => {
                        const date = this.getSessionDate(session);
                        return date ? this.getDateKey(date) : null;
                    })
                    .filter(Boolean)
            );

            if (!uniqueDays.size) return 0;

            return Math.round(
                this.getTotalSeconds(sessions) / uniqueDays.size
            );
        },

        getTaskStats() {
            const total = this.tasks.length;

            const completed = this.tasks.filter(
                task => this.getTaskCompleted(task)
            ).length;

            const pending = Math.max(0, total - completed);

            return {
                total,
                completed,
                pending,
                percentage: total
                    ? Math.round((completed / total) * 100)
                    : 0
            };
        },

        getRevisionStats() {
            const total = this.revisions.length;

            const completed = this.revisions.filter(
                revision => revision.completed === true
            ).length;

            return {
                total,
                completed,
                pending: Math.max(0, total - completed),
                percentage: total
                    ? Math.round((completed / total) * 100)
                    : 0
            };
        },

        getDailyGoal() {
            const settings = FocuslyStorage.get("settings") || {};

            const candidates = [
                settings.dailyStudyGoal,
                settings.studyGoal,
                settings.dailyGoal
            ];

            const goal = candidates.find(value =>
                typeof value === "number" &&
                Number.isFinite(value) &&
                value > 0
            );

            return goal || 120;
        },

        getTodaySeconds() {
            const today = this.getDateKey();

            return this.sessions.reduce((total, session) => {
                const date = this.getSessionDate(session);

                if (date && this.getDateKey(date) === today) {
                    return total + this.getSessionDuration(session);
                }

                return total;
            }, 0);
        },

        createInterface() {
            const page = document.getElementById("page-analytics");

            if (!page) return;

            let container = document.getElementById("analytics-container");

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

                    <div class="fa-periods">
                        <button data-period="today">Today</button>
                        <button data-period="week" class="active">This Week</button>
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
                            <span>Completed sessions</span>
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
                            <span>Average study time</span>
                        </article>

                    </div>

                    <div class="fa-main-grid">

                        <article class="fa-panel fa-chart-panel">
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
                                <strong id="fa-goal-time">0m / 2h</strong>
                                <span id="fa-goal-message">Start your study session.</span>
                            </div>
                        </article>

                    </div>

                    <div class="fa-panel fa-subject-panel">

                        <div class="fa-panel-heading">
                            <div>
                                <span class="fa-eyebrow">SUBJECT PERFORMANCE</span>
                                <h3>Where You Spend Your Time</h3>
                            </div>
                        </div>

                        <div id="fa-subject-list"></div>

                    </div>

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

            this.injectStyles();
        },

        injectStyles() {
            if (document.getElementById("focusly-analytics-styles")) {
                return;
            }

            const style = document.createElement("style");
            style.id = "focusly-analytics-styles";

            style.textContent = `
                .fa-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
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

                .fa-heading button {
                    padding: 11px 15px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: inherit;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fa-periods {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 17px;
                }

                .fa-periods button {
                    padding: 9px 13px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    cursor: pointer;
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
                    padding: 17px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fa-icon {
                    font-size: 22px;
                }

                .fa-overview-card small {
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                }

                .fa-overview-card strong {
                    font-size: clamp(20px, 2vw, 26px);
                    overflow-wrap: anywhere;
                }

                .fa-overview-card > span:last-child {
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fa-main-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1.7fr) minmax(240px, 1fr);
                    gap: 15px;
                    margin-bottom: 16px;
                }

                .fa-panel {
                    min-width: 0;
                    padding: 19px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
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

                @media (max-width: 850px) {
                    .fa-overview {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .fa-main-grid {
                        grid-template-columns: 1fr;
                    }
                }

                @media (max-width: 600px) {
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

                @media (max-width: 380px) {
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
            `;

            document.head.appendChild(style);
        },

        bindEvents() {
            const container = document.getElementById("analytics-container");

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            container.addEventListener("click", event => {
                const periodButton = event.target.closest("[data-period]");

                if (periodButton) {
                    this.period = periodButton.dataset.period;

                    container.querySelectorAll("[data-period]")
                        .forEach(button => {
                            button.classList.toggle(
                                "active",
                                button === periodButton
                            );
                        });

                    this.render();
                    return;
                }

                if (event.target.closest("#fa-refresh")) {
                    this.refresh();
                }
            });

            window.addEventListener("resize", () => {
                if (this.initialized) {
                    this.drawWeeklyChart();
                }
            });
        },

        renderOverview() {
            const sessions = this.getFilteredSessions();
            const totalSeconds = this.getTotalSeconds(sessions);
            const average = this.getAverageDailySeconds(sessions);

            document.getElementById("fa-total-time").textContent =
                this.formatDuration(totalSeconds);

            document.getElementById("fa-total-sessions").textContent =
                sessions.length;

            document.getElementById("fa-streak").textContent =
                `${this.getStreak()} days`;

            document.getElementById("fa-average").textContent =
                this.formatDuration(average);

            const captions = {
                today: "Today's study time",
                week: "This week's study time",
                month: "This month's study time",
                year: "This year's study time",
                all: "All recorded study time"
            };

            document.getElementById("fa-time-caption").textContent =
                captions[this.period] || "Selected period";
        },

        renderGoal() {
            const goalSeconds = this.getDailyGoal() * 60;
            const todaySeconds = this.getTodaySeconds();

            const percentage = Math.min(
                100,
                Math.round((todaySeconds / goalSeconds) * 100)
            );

            const degrees = percentage * 3.6;

            const circle = document.getElementById("fa-goal-circle");

            circle.style.background = `
                conic-gradient(
                    #5146e5 0deg,
                    #27b7a5 ${degrees}deg,
                    var(--bg-secondary, #eceef5) ${degrees}deg,
                    var(--bg-secondary, #eceef5) 360deg
                )
            `;

            document.getElementById("fa-goal-percent").textContent =
                `${percentage}%`;

            document.getElementById("fa-goal-time").textContent =
                `${this.formatDuration(todaySeconds)} / ${this.formatDuration(goalSeconds)}`;

            document.getElementById("fa-goal-message").textContent =
                percentage >= 100
                    ? "Daily study goal achieved!"
                    : percentage >= 70
                        ? "Almost there. Keep going!"
                        : percentage >= 30
                            ? "Good progress. Stay consistent!"
                            : "Start your study session.";
        },

        renderSubjects() {
            const container = document.getElementById("fa-subject-list");
            const sessions = this.getFilteredSessions();
            const subjects = this.getSubjectStats(sessions);

            if (!subjects.length) {
                container.innerHTML = `
                    <div class="fa-empty">
                        No subject study data available for this period.
                    </div>
                `;
                return;
            }

            const maxSeconds = Math.max(
                ...subjects.map(subject => subject.seconds),
                1
            );

            container.innerHTML = subjects.map(subject => {
                const percentage = Math.round(
                    (subject.seconds / maxSeconds) * 100
                );

                return `
                    <div class="fa-subject-item">
                        <span class="fa-subject-name">
                            ${this.escapeHTML(subject.name)}
                        </span>

                        <div class="fa-subject-track">
                            <div style="width:${percentage}%"></div>
                        </div>

                        <span class="fa-subject-time">
                            ${this.formatDuration(subject.seconds)}
                        </span>
                    </div>
                `;
            }).join("");
        },

        renderTaskStats() {
            const stats = this.getTaskStats();

            document.getElementById("fa-task-percent").textContent =
                `${stats.percentage}%`;

            document.getElementById("fa-task-count").textContent =
                `${stats.completed} / ${stats.total} completed`;

            document.getElementById("fa-task-fill").style.width =
                `${stats.percentage}%`;

            document.getElementById("fa-task-completed").textContent =
                stats.completed;

            document.getElementById("fa-task-pending").textContent =
                stats.pending;
        },

        renderRevisionStats() {
            const stats = this.getRevisionStats();

            document.getElementById("fa-revision-percent").textContent =
                `${stats.percentage}%`;

            document.getElementById("fa-revision-count").textContent =
                `${stats.completed} / ${stats.total} completed`;

            document.getElementById("fa-revision-fill").style.width =
                `${stats.percentage}%`;

            document.getElementById("fa-revision-completed").textContent =
                stats.completed;

            document.getElementById("fa-revision-pending").textContent =
                stats.pending;
        },

        drawWeeklyChart() {
            const canvas = document.getElementById("fa-weekly-chart");

            if (!canvas) return;

            const rect = canvas.getBoundingClientRect();

            if (!rect.width || !rect.height) return;

            const ratio = window.devicePixelRatio || 1;
            const width = rect.width;
            const height = rect.height;

            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);

            const context = canvas.getContext("2d");

            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            context.clearRect(0, 0, width, height);

            const data = this.getDailyStudyData(7);

            const padding = {
                top: 18,
                right: 12,
                bottom: 32,
                left: 38
            };

            const chartWidth = width - padding.left - padding.right;
            const chartHeight = height - padding.top - padding.bottom;

            const maxValue = Math.max(
                ...data.map(item => item.seconds / 3600),
                1
            );

            const roundedMax = Math.ceil(maxValue);

            context.font = "10px Arial";
            context.textAlign = "right";
            context.textBaseline = "middle";

            for (let i = 0; i <= 4; i++) {
                const y = padding.top + chartHeight * (i / 4);
                const value = roundedMax * (1 - i / 4);

                context.beginPath();
                context.strokeStyle = getComputedStyle(document.body)
                    .getPropertyValue("--border-color")
                    .trim() || "#e7e9f1";

                context.lineWidth = 1;
                context.moveTo(padding.left, y);
                context.lineTo(width - padding.right, y);
                context.stroke();

                context.fillStyle = "#8490a3";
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

                const barHeight = chartHeight *
                    (hours / roundedMax);

                const x = padding.left +
                    step * index +
                    (step - barWidth) / 2;

                const y = padding.top +
                    chartHeight -
                    barHeight;

                context.fillStyle = "#6558df";

                const radius = Math.min(6, barWidth / 2);

                context.beginPath();
                context.roundRect(
                    x,
                    y,
                    barWidth,
                    Math.max(2, barHeight),
                    radius
                );
                context.fill();

                context.fillStyle = "#8490a3";
                context.textAlign = "center";
                context.textBaseline = "top";

                context.fillText(
                    item.label,
                    x + barWidth / 2,
                    height - padding.bottom + 10
                );
            });
        },

        renderInsights() {
            const container = document.getElementById("fa-insights");

            const sessions = this.getFilteredSessions();
            const totalSeconds = this.getTotalSeconds(sessions);
            const average = this.getAverageDailySeconds(sessions);
            const bestSubject = this.getMostStudiedSubject(sessions);
            const streak = this.getStreak();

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
                    text: `You studied for ${this.formatLongDuration(totalSeconds)} during the selected period.`
                });

                insights.push({
                    icon: "📊",
                    title: "Daily average",
                    text: `Your average study time on active days is ${this.formatLongDuration(average)}.`
                });

                if (bestSubject) {
                    insights.push({
                        icon: "🏆",
                        title: "Most studied subject",
                        text: `${bestSubject.name} is your most studied subject in the selected period.`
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

            const taskStats = this.getTaskStats();

            if (taskStats.total > 0) {
                insights.push({
                    icon: "✅",
                    title: "Task progress",
                    text: `You have completed ${taskStats.completed} out of ${taskStats.total} tasks.`
                });
            }

            container.innerHTML = insights.map(item => `
                <div class="fa-insight">
                    <span>${item.icon}</span>
                    <div>
                        <strong>${this.escapeHTML(item.title)}</strong>
                        <p>${this.escapeHTML(item.text)}</p>
                    </div>
                </div>
            `).join("");
        },

        render() {
            this.renderOverview();
            this.renderGoal();
            this.renderSubjects();
            this.renderTaskStats();
            this.renderRevisionStats();
            this.drawWeeklyChart();
            this.renderInsights();
        },

        refresh() {
            this.loadData();
            this.render();
        }
    };

    window.FocuslyAnalytics = FocuslyAnalytics;

    function initializeAnalytics() {
        if (FocuslyAnalytics.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (FocuslyAnalytics.init() || attempts >= 10) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initializeAnalytics);
    } else {
        initializeAnalytics();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (event.detail && event.detail.page === "analytics") {
            FocuslyAnalytics.refresh();
        }
    });

})();