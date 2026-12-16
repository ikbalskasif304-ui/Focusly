/* =========================================================
   FOCUSLY — STUDY HUB
   File: js/study_hub.js
   Version: 7.0.0

   MODULES
   1. Study Tracker
   2. Study History
   3. Goals & Targets
   4. Study Schedule
   5. Activity Heatmap
   6. Study Reports
   7. Daily Motivation
   8. Distraction Log

   Storage: FocuslyStorage
   Backend: None
   Database: LocalStorage
========================================================= */

(function (window, document) {
    "use strict";

    const VERSION = "7.0.0";

    const state = {
        subjects: [],
        sessions: [],
        goals: [],
        schedule: [],
        distractions: [],
        initialized: false,
        eventsBound: false
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    const DAYS = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday"
    ];

    const CATEGORIES = [
        "Environment",
        "Digital Device",
        "Unexpected Task",
        "Study Planning",
        "Other"
    ];

    const MOTIVATION_MESSAGES = [
        "Progress is built one focused step at a time.",
        "Start small. Stay consistent. Keep learning.",
        "Your effort today creates opportunities tomorrow.",
        "You do not need a perfect day to make progress.",
        "One meaningful study session is a good beginning.",
        "Focus on learning, not on being perfect.",
        "Every completed chapter is a step forward.",
        "Build your routine one day at a time.",
        "Consistency matters more than occasional perfection.",
        "Every study session is an investment in knowledge."
    ];

    /* =====================================================
       1. GENERAL HELPERS
    ===================================================== */

    function storage() {
        return window.FocuslyStorage || null;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[char]
        );
    }

    function createId() {
        if (
            window.crypto &&
            typeof window.crypto.randomUUID === "function"
        ) {
            return window.crypto.randomUUID();
        }

        return (
            "hub_" +
            Date.now().toString(36) +
            "_" +
            Math.random().toString(36).slice(2, 10)
        );
    }

    function todayKey(date = new Date()) {
        const value = new Date(date);

        if (Number.isNaN(value.getTime())) {
            return "";
        }

        return [
            value.getFullYear(),
            String(value.getMonth() + 1).padStart(2, "0"),
            String(value.getDate()).padStart(2, "0")
        ].join("-");
    }

    function parseDate(value) {
        if (!value) return null;

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? null
            : date;
    }

    function formatMinutes(value) {
        const minutes = Math.max(
            0,
            Math.round(Number(value) || 0)
        );

        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;

        if (hours && remaining) {
            return `${hours}h ${remaining}m`;
        }

        if (hours) return `${hours}h`;

        return `${remaining}m`;
    }

    function getMinutes(session) {
        return Math.max(
            0,
            Number(session?.durationMinutes) || 0
        );
    }

    function getSessionDate(session) {
        return (
            session?.completedAt ||
            session?.createdAt ||
            ""
        );
    }

    function totalMinutes(items) {
        return items.reduce(
            (total, item) => total + getMinutes(item),
            0
        );
    }

    function getSubjectName(id) {
        if (!id) return "General Study";

        const subject = state.subjects.find(
            item => String(item.id) === String(id)
        );

        return subject?.name || "General Study";
    }

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        console.log("[Focusly Study Hub]", message);
    }

    function setFeedback(id, message, error = false) {
        const element = document.getElementById(id);

        if (!element) return;

        element.textContent = message;
        element.classList.toggle("is-error", error);
    }

    function safeArray(value) {
        return Array.isArray(value) ? value : [];
    }

    function stat(title, value, description = "") {
        return `
            <article class="hub-stat-card">
                <span>${escapeHTML(title)}</span>
                <strong>${escapeHTML(value)}</strong>
                <small>${escapeHTML(description)}</small>
            </article>
        `;
    }

    function getTodaySessions() {
        const today = todayKey();

        return state.sessions.filter(item => {
            return todayKey(getSessionDate(item)) === today;
        });
    }

    function getWeekSessions() {
        const now = new Date();
        const start = new Date(now);

        start.setHours(0, 0, 0, 0);

        const day = start.getDay();

        start.setDate(
            start.getDate() - (day === 0 ? 6 : day - 1)
        );

        return state.sessions.filter(item => {
            const date = parseDate(getSessionDate(item));

            return date && date >= start && date <= now;
        });
    }

    function getSettings() {
        try {
            return storage().getSettings() || {};
        } catch (error) {
            console.error(error);
            return {};
        }
    }

    /* =====================================================
       2. PAGE DEFINITIONS
    ===================================================== */

    const PAGE_DEFINITIONS = [
        {
            id: "study-tracker",
            title: "Study Tracker",
            subtitle: "Record and review your study sessions."
        },
        {
            id: "study-history",
            title: "Study History",
            subtitle: "Explore your recorded learning sessions."
        },
        {
            id: "goals",
            title: "Goals & Targets",
            subtitle: "Set meaningful daily and weekly study goals."
        },
        {
            id: "study-schedule",
            title: "Study Schedule",
            subtitle: "Build a weekly study routine."
        },
        {
            id: "heatmap",
            title: "Activity Heatmap",
            subtitle: "See your study consistency over time."
        },
        {
            id: "reports",
            title: "Study Reports",
            subtitle: "Understand how you spend your study time."
        },
        {
            id: "motivation",
            title: "Daily Motivation",
            subtitle: "Stay encouraged and keep learning."
        },
        {
            id: "distractions",
            title: "Distraction Log",
            subtitle: "Recognize interruptions and plan improvements."
        }
    ];

    /* =====================================================
       3. STYLES
       Existing CSS files are not modified by this module.
    ===================================================== */

    function injectStyles() {
        if ($("#study-hub-styles")) return;

        const style = document.createElement("style");

        style.id = "study-hub-styles";

        style.textContent = `
            .hub-page {
                padding-bottom: 35px;
                width: 100%;
                min-width: 0;
            }

            .hub-page .page-heading {
                margin-bottom: 22px;
            }

            .hub-stat-grid {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 14px;
                margin-bottom: 20px;
            }

            .hub-stat-card {
                min-width: 0;
                padding: 18px;
                border-radius: 15px;
                background: var(--bg-card, #fff);
                border: 1px solid var(--border-color, #e8eaf0);
                box-shadow: 0 4px 15px rgba(30, 40, 80, .035);
                transition: transform .2s ease, box-shadow .2s ease;
            }

            .hub-stat-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 22px rgba(30, 40, 80, .07);
            }

            .hub-stat-card span,
            .hub-stat-card small {
                display: block;
                color: var(--text-muted, #777e91);
                font-size: 11px;
                line-height: 1.5;
            }

            .hub-stat-card strong {
                display: block;
                font-size: clamp(20px, 3vw, 27px);
                margin: 9px 0 5px;
                color: var(--text-primary, #20243a);
                overflow-wrap: anywhere;
            }

            .hub-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 18px;
                align-items: start;
            }

            .hub-panel {
                min-width: 0;
                padding: 21px;
                border-radius: 17px;
                background: var(--bg-card, #fff);
                border: 1px solid var(--border-color, #e8eaf0);
                margin-bottom: 17px;
                box-shadow: 0 4px 16px rgba(30, 40, 80, .035);
            }

            .hub-panel h3 {
                margin: 0 0 8px;
                font-size: 16px;
                color: var(--text-primary, #20243a);
            }

            .hub-panel > p {
                color: var(--text-muted, #777e91);
                font-size: 12px;
                line-height: 1.7;
            }

            .hub-form-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 13px;
            }

            .hub-field {
                min-width: 0;
                margin-bottom: 14px;
            }

            .hub-field.full {
                grid-column: 1 / -1;
            }

            .hub-field label {
                display: block;
                font-size: 12px;
                font-weight: 700;
                margin-bottom: 7px;
                color: var(--text-primary, #20243a);
            }

            .hub-input,
            .hub-select,
            .hub-textarea {
                width: 100%;
                min-width: 0;
                padding: 11px 12px;
                border: 1px solid var(--border-color, #ddd);
                border-radius: 10px;
                background: var(--bg-primary, #fff);
                color: var(--text-primary, #20243a);
                font: inherit;
                font-size: 12px;
                outline: none;
                box-sizing: border-box;
                transition: border-color .2s, box-shadow .2s;
            }

            .hub-input:focus,
            .hub-select:focus,
            .hub-textarea:focus {
                border-color: var(--primary-color, #5b5ce2);
                box-shadow: 0 0 0 3px rgba(91, 92, 226, .12);
            }

            .hub-textarea {
                min-height: 85px;
                resize: vertical;
            }

            .hub-button {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                border: 0;
                border-radius: 10px;
                padding: 11px 16px;
                min-height: 40px;
                background: var(--primary-color, #5b5ce2);
                color: #fff;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                transition: transform .2s, opacity .2s;
            }

            .hub-button:hover {
                transform: translateY(-1px);
                opacity: .93;
            }

            .hub-button:disabled {
                opacity: .55;
                cursor: not-allowed;
                transform: none;
            }

            .hub-button.secondary {
                background: var(--bg-primary, #f1f2f7);
                color: var(--text-primary, #20243a);
                border: 1px solid var(--border-color, #ddd);
            }

            .hub-button.danger {
                background: #fde8e8;
                color: #b42318;
            }

            .hub-actions {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 9px;
                margin-top: 12px;
            }

            .hub-feedback {
                min-height: 18px;
                font-size: 11px;
                color: #16845b;
                margin-top: 9px;
                line-height: 1.5;
            }

            .hub-feedback.is-error {
                color: #d04444;
            }

            .hub-list-item {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                padding: 14px 0;
                border-bottom: 1px solid var(--border-color, #eee);
            }

            .hub-list-item:last-child {
                border-bottom: 0;
            }

            .hub-list-item > div:first-child {
                min-width: 0;
            }

            .hub-list-item strong {
                display: block;
                font-size: 12px;
                overflow-wrap: anywhere;
                color: var(--text-primary, #20243a);
            }

            .hub-list-item p,
            .hub-list-item small {
                display: block;
                color: var(--text-muted, #777e91);
                font-size: 10px;
                line-height: 1.7;
                margin: 4px 0 0;
                overflow-wrap: anywhere;
            }

            .hub-list-item b {
                font-size: 12px;
                white-space: nowrap;
                color: var(--text-primary, #20243a);
            }

            .hub-outline-button {
                border: 1px solid var(--border-color, #ddd);
                background: transparent;
                color: var(--text-primary, #20243a);
                padding: 7px 10px;
                border-radius: 8px;
                font-size: 10px;
                cursor: pointer;
                white-space: nowrap;
            }

            .hub-outline-button:hover {
                border-color: var(--primary-color, #5b5ce2);
                color: var(--primary-color, #5b5ce2);
            }

            .hub-item-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                justify-content: flex-end;
            }

            .hub-empty {
                color: var(--text-muted, #777e91);
                font-size: 12px;
                padding: 15px 0;
                line-height: 1.7;
            }

            .hub-bar-row {
                margin: 17px 0;
            }

            .hub-bar-label {
                display: flex;
                justify-content: space-between;
                gap: 10px;
                font-size: 11px;
                margin-bottom: 8px;
            }

            .hub-bar-track {
                height: 10px;
                border-radius: 20px;
                background: var(--bg-primary, #eee);
                overflow: hidden;
            }

            .hub-bar-track span {
                display: block;
                height: 100%;
                border-radius: inherit;
                background: linear-gradient(90deg, #5b5ce2, #27b7a5);
                transition: width .4s ease;
            }

            .hub-heatmap {
                display: grid;
                grid-template-columns: repeat(26, minmax(5px, 1fr));
                gap: 5px;
                margin-top: 18px;
            }

            .heatmap-day {
                display: block;
                aspect-ratio: 1;
                min-width: 0;
                border-radius: 4px;
                background: var(--bg-primary, #eee);
            }

            .heat-level-1 { background: #c8c9f5; }
            .heat-level-2 { background: #999bed; }
            .heat-level-3 { background: #6c6ee5; }
            .heat-level-4 { background: #4244bd; }

            .hub-week-day {
                margin-bottom: 17px;
            }

            .hub-week-day h4 {
                font-size: 12px;
                margin: 0 0 6px;
                color: var(--text-primary, #20243a);
            }

            .hub-motivation {
                padding: 28px;
                border-radius: 18px;
                background: linear-gradient(135deg, #5b5ce2, #7979ed);
                color: white;
                margin-bottom: 18px;
                box-shadow: 0 10px 25px rgba(91, 92, 226, .18);
            }

            .hub-motivation h3 {
                font-size: clamp(20px, 4vw, 26px);
                line-height: 1.5;
                margin: 13px 0;
                color: white;
            }

            .hub-motivation p {
                font-size: 12px;
                opacity: .9;
            }

            .hub-motivation .hub-button.secondary {
                background: rgba(255,255,255,.16);
                border-color: rgba(255,255,255,.3);
                color: white;
            }

            .hub-legend {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 7px;
                margin-top: 15px;
                font-size: 10px;
                color: var(--text-muted, #777e91);
            }

            .hub-legend .heatmap-day {
                width: 12px;
                height: 12px;
                flex: 0 0 12px;
            }

            @media(max-width: 800px) {
                .hub-grid {
                    grid-template-columns: 1fr;
                }

                .hub-stat-grid {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
            }

            @media(max-width: 480px) {
                .hub-stat-grid {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 9px;
                }

                .hub-stat-card {
                    padding: 13px;
                }

                .hub-stat-card strong {
                    font-size: 20px;
                }

                .hub-form-grid {
                    grid-template-columns: 1fr;
                }

                .hub-field.full {
                    grid-column: auto;
                }

                .hub-panel {
                    padding: 15px;
                }

                .hub-heatmap {
                    gap: 3px;
                }

                .hub-motivation {
                    padding: 20px;
                }

                .hub-list-item {
                    align-items: flex-start;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       4. BUILD PAGE INTERFACE
    ===================================================== */

    function createInterface() {
        const content = $("#page-content");

        if (!content) {
            console.error(
                "[Study Hub] #page-content was not found."
            );
            return false;
        }

        injectStyles();

        PAGE_DEFINITIONS.forEach(page => {
            const pageId = `page-${page.id}`;

            if ($(`#${pageId}`)) return;

            const section = document.createElement("section");

            section.id = pageId;
            section.className = "page-section hub-page";
            section.dataset.section = page.id;

            section.innerHTML = `
                <div class="page-heading">
                    <div>
                        <span class="eyebrow">STUDY INSIGHTS</span>
                        <h2>${escapeHTML(page.title)}</h2>
                        <p>${escapeHTML(page.subtitle)}</p>
                    </div>
                </div>

                <div id="${page.id}-content"></div>
            `;

            content.appendChild(section);
        });

        buildTracker();
        buildHistory();
        buildGoals();
        buildSchedule();
        buildHeatmap();
        buildReports();
        buildMotivation();
        buildDistractions();

        return true;
    }

    /* =====================================================
       5. TRACKER MARKUP
    ===================================================== */

    function buildTracker() {
        const root = $("#study-tracker-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-stat-grid" id="tracker-summary"></div>

            <div class="hub-grid">

                <article class="hub-panel">
                    <h3>Record Study Session</h3>
                    <p>Add a completed study session to your history.</p>

                    <form id="study-session-form">

                        <div class="hub-field">
                            <label for="tracker-subject">Subject</label>
                            <select class="hub-select"
                                id="tracker-subject" required>
                                <option value="">Choose a subject</option>
                            </select>
                        </div>

                        <div class="hub-form-grid">
                            <div class="hub-field">
                                <label for="tracker-duration">
                                    Duration (minutes)
                                </label>
                                <input class="hub-input"
                                    id="tracker-duration"
                                    type="number"
                                    min="1"
                                    max="1440"
                                    value="30"
                                    required>
                            </div>

                            <div class="hub-field">
                                <label for="tracker-date">Study Date</label>
                                <input class="hub-input"
                                    id="tracker-date"
                                    type="date"
                                    required>
                            </div>
                        </div>

                        <div class="hub-field">
                            <label for="tracker-topic">Topic</label>
                            <input class="hub-input"
                                id="tracker-topic"
                                maxlength="150"
                                placeholder="What did you study?">
                        </div>

                        <div class="hub-field">
                            <label for="tracker-notes">Notes</label>
                            <textarea class="hub-textarea"
                                id="tracker-notes"
                                maxlength="1000"
                                placeholder="Optional learning notes..."></textarea>
                        </div>

                        <button class="hub-button" type="submit">
                            Save Study Session
                        </button>

                        <div class="hub-feedback"
                            id="tracker-feedback"
                            aria-live="polite"></div>
                    </form>
                </article>

                <article class="hub-panel">
                    <h3>Recent Sessions</h3>
                    <div id="tracker-recent"></div>
                </article>

            </div>
        `;
    }

    /* =====================================================
       6. HISTORY MARKUP
    ===================================================== */

    function buildHistory() {
        const root = $("#study-history-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-stat-grid" id="history-summary"></div>

            <article class="hub-panel">

                <div class="hub-form-grid">

                    <div class="hub-field">
                        <label for="history-subject-filter">
                            Filter by Subject
                        </label>

                        <select class="hub-select"
                            id="history-subject-filter">
                            <option value="all">All subjects</option>
                        </select>
                    </div>

                    <div class="hub-field">
                        <label>Export Records</label>
                        <button type="button"
                            class="hub-button secondary"
                            id="history-export">
                            Download CSV
                        </button>
                    </div>

                </div>

                <div id="history-list"></div>
            </article>
        `;
    }

    /* =====================================================
       7. GOALS MARKUP
    ===================================================== */

    function buildGoals() {
        const root = $("#goals-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-stat-grid" id="goals-progress"></div>

            <div class="hub-grid">

                <article class="hub-panel">
                    <h3>Study Targets</h3>

                    <form id="goals-form">

                        <div class="hub-field">
                            <label for="goal-daily">
                                Daily Goal (minutes)
                            </label>

                            <input class="hub-input"
                                id="goal-daily"
                                type="number"
                                min="1"
                                max="1440"
                                required>
                        </div>

                        <div class="hub-field">
                            <label for="goal-weekly">
                                Weekly Goal (minutes)
                            </label>

                            <input class="hub-input"
                                id="goal-weekly"
                                type="number"
                                min="1"
                                max="10080"
                                required>
                        </div>

                        <button class="hub-button" type="submit">
                            Save Targets
                        </button>

                        <div class="hub-feedback"
                            id="goals-feedback"
                            aria-live="polite"></div>
                    </form>
                </article>

                <article class="hub-panel">
                    <h3>Personal Goals</h3>

                    <form id="custom-goal-form">

                        <div class="hub-field">
                            <label for="custom-goal-title">
                                Goal Title
                            </label>

                            <input class="hub-input"
                                id="custom-goal-title"
                                maxlength="150"
                                required
                                placeholder="e.g. Complete Algebra chapter">
                        </div>

                        <div class="hub-field">
                            <label for="custom-goal-date">
                                Target Date
                            </label>

                            <input class="hub-input"
                                id="custom-goal-date"
                                type="date">
                        </div>

                        <button class="hub-button" type="submit">
                            Add Personal Goal
                        </button>

                    </form>

                    <div id="custom-goal-list"></div>
                </article>

            </div>
        `;
    }

    /* =====================================================
       8. SCHEDULE MARKUP
    ===================================================== */

    function buildSchedule() {
        const root = $("#study-schedule-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-grid">

                <article class="hub-panel">
                    <h3>Add Study Block</h3>

                    <form id="schedule-form">

                        <div class="hub-field">
                            <label for="schedule-title">
                                Study Activity
                            </label>

                            <input class="hub-input"
                                id="schedule-title"
                                maxlength="120"
                                required
                                placeholder="e.g. Mathematics practice">
                        </div>

                        <div class="hub-field">
                            <label for="schedule-subject">Subject</label>

                            <select class="hub-select"
                                id="schedule-subject">
                                <option value="">No subject selected</option>
                            </select>
                        </div>

                        <div class="hub-field">
                            <label for="schedule-day">Day</label>

                            <select class="hub-select"
                                id="schedule-day"
                                required>
                                ${DAYS.map(day => `
                                    <option value="${day}">
                                        ${day}
                                    </option>
                                `).join("")}
                            </select>
                        </div>

                        <div class="hub-form-grid">

                            <div class="hub-field">
                                <label for="schedule-start">
                                    Start Time
                                </label>

                                <input class="hub-input"
                                    id="schedule-start"
                                    type="time"
                                    required>
                            </div>

                            <div class="hub-field">
                                <label for="schedule-end">
                                    End Time
                                </label>

                                <input class="hub-input"
                                    id="schedule-end"
                                    type="time"
                                    required>
                            </div>

                        </div>

                        <button class="hub-button" type="submit">
                            Add to Schedule
                        </button>

                        <div class="hub-feedback"
                            id="schedule-feedback"
                            aria-live="polite"></div>

                    </form>
                </article>

                <article class="hub-panel">
                    <h3>Weekly Schedule</h3>
                    <div id="schedule-week"></div>
                </article>

            </div>
        `;
    }

    /* =====================================================
       9. HEATMAP MARKUP
    ===================================================== */

    function buildHeatmap() {
        const root = $("#heatmap-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-stat-grid" id="heatmap-summary"></div>

            <article class="hub-panel">

                <h3>Last 26 Weeks</h3>

                <p>
                    Each square represents one day of study activity.
                </p>

                <div class="hub-heatmap"
                    id="study-heatmap"></div>

                <div class="hub-legend">
                    <span>Less</span>
                    <span class="heatmap-day"></span>
                    <span class="heatmap-day heat-level-1"></span>
                    <span class="heatmap-day heat-level-2"></span>
                    <span class="heatmap-day heat-level-3"></span>
                    <span class="heatmap-day heat-level-4"></span>
                    <span>More</span>
                </div>

            </article>
        `;
    }

    /* =====================================================
       10. REPORT MARKUP
    ===================================================== */

    function buildReports() {
        const root = $("#reports-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-panel">

                <div class="hub-field">
                    <label for="report-period">
                        Report Period
                    </label>

                    <select class="hub-select" id="report-period">
                        <option value="7">Last 7 Days</option>
                        <option value="30" selected>Last 30 Days</option>
                        <option value="90">Last 90 Days</option>
                        <option value="all">All Time</option>
                    </select>
                </div>

                <div class="hub-stat-grid"
                    id="report-summary"></div>

                <p id="report-period-summary"
                    class="hub-empty"></p>

            </div>

            <article class="hub-panel">

                <h3>Study Time by Subject</h3>

                <div id="report-subjects"></div>

                <button type="button"
                    class="hub-button secondary"
                    id="report-download">
                    Export Study History
                </button>

            </article>
        `;
    }

    /* =====================================================
       11. MOTIVATION MARKUP
    ===================================================== */

    function buildMotivation() {
        const root = $("#motivation-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-motivation">

                <span>YOUR DAILY REMINDER</span>

                <h3 id="daily-motivation-text"></h3>

                <p id="daily-motivation-date"></p>

                <button type="button"
                    class="hub-button secondary"
                    id="motivation-new">
                    Show Another Message
                </button>

            </div>

            <div class="hub-stat-grid"
                id="motivation-stats"></div>
        `;
    }

    /* =====================================================
       12. DISTRACTION MARKUP
    ===================================================== */

    function buildDistractions() {
        const root = $("#distractions-content");

        if (!root || root.dataset.built) return;

        root.dataset.built = "true";

        root.innerHTML = `
            <div class="hub-stat-grid"
                id="distraction-summary"></div>

            <div class="hub-grid">

                <article class="hub-panel">

                    <h3>Log an Interruption</h3>

                    <p>
                        Reflect on what interrupted your study time
                        and what might help next time.
                    </p>

                    <form id="distraction-form">

                        <div class="hub-field">
                            <label for="distraction-title">
                                What distracted you?
                            </label>

                            <input class="hub-input"
                                id="distraction-title"
                                maxlength="150"
                                required
                                placeholder="Describe the interruption">
                        </div>

                        <div class="hub-field">
                            <label for="distraction-category">
                                Category
                            </label>

                            <select class="hub-select"
                                id="distraction-category">
                                ${CATEGORIES.map(category => `
                                    <option value="${category}">
                                        ${category}
                                    </option>
                                `).join("")}
                            </select>
                        </div>

                        <div class="hub-field">
                            <label for="distraction-frequency">
                                How Many Times?
                            </label>

                            <input class="hub-input"
                                id="distraction-frequency"
                                type="number"
                                min="1"
                                max="100"
                                value="1">
                        </div>

                        <div class="hub-field">
                            <label for="distraction-action">
                                What could help next time?
                            </label>

                            <textarea class="hub-textarea"
                                id="distraction-action"
                                maxlength="500"></textarea>
                        </div>

                        <button class="hub-button" type="submit">
                            Save Reflection
                        </button>

                        <div class="hub-feedback"
                            id="distraction-feedback"
                            aria-live="polite"></div>

                    </form>

                </article>

                <article class="hub-panel">
                    <h3>Recent Reflections</h3>
                    <div id="distraction-list"></div>
                </article>

            </div>
        `;
    }

    /* =====================================================
       13. LOAD DATA
    ===================================================== */

    function loadData() {
        const db = storage();

        if (!db) return false;

        try {
            state.subjects = safeArray(
                db.getAllItems("subjects")
            );

            state.sessions = safeArray(
                db.getAllItems("studySessions")
            );

            state.goals = safeArray(
                db.getAllItems("goals")
            );

            state.schedule = safeArray(
                db.getAllItems("studySchedule")
            );

            state.distractions = safeArray(
                db.getAllItems("distractions")
            );

            return true;

        } catch (error) {
            console.error(
                "[Study Hub] Could not load data:",
                error
            );

            return false;
        }
    }

    function addItem(collection, data) {
        const db = storage();

        if (!db || typeof db.addItem !== "function") {
            throw new Error("Storage service is unavailable.");
        }

        return db.addItem(collection, data);
    }

    function updateItem(collection, id, changes) {
        const db = storage();

        if (!db || typeof db.updateItem !== "function") {
            throw new Error("Storage service is unavailable.");
        }

        return db.updateItem(collection, id, changes);
    }

    function deleteItem(collection, id) {
        const db = storage();

        if (!db || typeof db.deleteItem !== "function") {
            throw new Error("Storage service is unavailable.");
        }

        return db.deleteItem(collection, id);
    }

    /* =====================================================
       14. SUBJECT SELECTORS
    ===================================================== */

    function renderSubjectSelectors() {
        const selectors = [
            $("#tracker-subject"),
            $("#schedule-subject")
        ];

        selectors.forEach(select => {
            if (!select) return;

            const previous = select.value;

            const placeholder =
                select.id === "tracker-subject"
                    ? "Choose a subject"
                    : "No subject selected";

            const options = state.subjects
                .filter(subject => !subject.archived)
                .map(subject => `
                    <option value="${escapeHTML(subject.id)}">
                        ${escapeHTML(subject.name)}
                    </option>
                `).join("");

            select.innerHTML = `
                <option value="">${placeholder}</option>
                ${options}
            `;

            if (
                Array.from(select.options).some(
                    option => option.value === previous
                )
            ) {
                select.value = previous;
            }
        });
    }

    /* =====================================================
       15. STUDY TRACKER
    ===================================================== */

    function renderTracker() {
        const today = getTodaySessions();
        const week = getWeekSessions();

        const summary = $("#tracker-summary");

        if (summary) {
            summary.innerHTML =
                stat(
                    "Today's Study",
                    formatMinutes(totalMinutes(today)),
                    `${today.length} sessions`
                ) +
                stat(
                    "This Week",
                    formatMinutes(totalMinutes(week)),
                    `${week.length} sessions`
                ) +
                stat(
                    "Total Sessions",
                    String(state.sessions.length),
                    "All recorded sessions"
                );
        }

        const target = $("#tracker-recent");

        if (!target) return;

        const recent = [...state.sessions]
            .sort((a, b) => {
                return (
                    new Date(getSessionDate(b)) -
                    new Date(getSessionDate(a))
                );
            })
            .slice(0, 8);

        if (!recent.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    No study sessions recorded yet.
                </p>
            `;
            return;
        }

        target.innerHTML = recent.map(item => {
            const date = parseDate(getSessionDate(item));

            return `
                <div class="hub-list-item">
                    <div>
                        <strong>
                            ${escapeHTML(
                                item.topic ||
                                getSubjectName(item.subjectId)
                            )}
                        </strong>

                        <p>
                            ${escapeHTML(
                                getSubjectName(item.subjectId)
                            )}
                            ·
                            ${date
                                ? escapeHTML(date.toLocaleDateString())
                                : "Date unavailable"}
                        </p>
                    </div>

                    <b>${formatMinutes(getMinutes(item))}</b>
                </div>
            `;
        }).join("");
    }

    function saveStudySession(event) {
        event.preventDefault();

        const subjectId = $("#tracker-subject")?.value;
        const duration = Number($("#tracker-duration")?.value);
        const topic = $("#tracker-topic")?.value.trim() || "";
        const notes = $("#tracker-notes")?.value.trim() || "";
        const date = $("#tracker-date")?.value;

        if (!subjectId) {
            setFeedback(
                "tracker-feedback",
                "Please choose a subject.",
                true
            );
            return;
        }

        if (
            !Number.isInteger(duration) ||
            duration < 1 ||
            duration > 1440
        ) {
            setFeedback(
                "tracker-feedback",
                "Enter a duration between 1 and 1440 minutes.",
                true
            );
            return;
        }

        if (!date || !parseDate(`${date}T12:00:00`)) {
            setFeedback(
                "tracker-feedback",
                "Please select a valid study date.",
                true
            );
            return;
        }

        try {
            const completedAt = new Date(
                `${date}T12:00:00`
            ).toISOString();

            storage().saveStudySession({
                subjectId,
                topic,
                notes,
                durationMinutes: duration,
                completedAt,
                source: "manual_tracker",
                completed: true
            });

            event.target.reset();

            $("#tracker-date").value = todayKey();

            $("#tracker-duration").value = 30;

            renderAll();

            setFeedback(
                "tracker-feedback",
                "Study session saved successfully."
            );

            window.dispatchEvent(
                new CustomEvent("focusly:study-session-saved")
            );

            window.dispatchEvent(
                new CustomEvent("focusly:data-changed", {
                    detail: {
                        collection: "studySessions"
                    }
                })
            );

        } catch (error) {
            console.error(error);

            setFeedback(
                "tracker-feedback",
                error.message || "Could not save study session.",
                true
            );
        }
    }

    /* =====================================================
       16. STUDY HISTORY
    ===================================================== */

    function renderHistory() {
        const filter = $("#history-subject-filter");

        if (filter) {
            const current = filter.value;

            filter.innerHTML =
                '<option value="all">All subjects</option>' +
                state.subjects
                    .filter(subject => !subject.archived)
                    .map(subject => `
                        <option value="${escapeHTML(subject.id)}">
                            ${escapeHTML(subject.name)}
                        </option>
                    `).join("");

            if (
                Array.from(filter.options).some(
                    option => option.value === current
                )
            ) {
                filter.value = current;
            }
        }

        const selected = filter?.value || "all";

        const sessions = [...state.sessions]
            .filter(item => {
                return (
                    selected === "all" ||
                    String(item.subjectId) === String(selected)
                );
            })
            .sort((a, b) => {
                return (
                    new Date(getSessionDate(b)) -
                    new Date(getSessionDate(a))
                );
            });

        const summary = $("#history-summary");

        if (summary) {
            summary.innerHTML =
                stat(
                    "Total Study Time",
                    formatMinutes(totalMinutes(sessions)),
                    "Selected records"
                ) +
                stat(
                    "Total Sessions",
                    String(sessions.length),
                    "Study sessions"
                ) +
                stat(
                    "Subjects",
                    String(
                        new Set(
                            sessions.map(item => item.subjectId)
                        ).size
                    ),
                    "Subjects studied"
                );
        }

        const list = $("#history-list");

        if (!list) return;

        if (!sessions.length) {
            list.innerHTML = `
                <p class="hub-empty">
                    No study history found.
                </p>
            `;
            return;
        }

        list.innerHTML = sessions.map(item => {
            const date = parseDate(getSessionDate(item));

            return `
                <div class="hub-list-item">
                    <div>
                        <strong>
                            ${escapeHTML(
                                item.topic ||
                                getSubjectName(item.subjectId)
                            )}
                        </strong>

                        <p>
                            ${escapeHTML(
                                getSubjectName(item.subjectId)
                            )}
                            ·
                            ${date
                                ? escapeHTML(date.toLocaleString())
                                : "Date unavailable"}
                        </p>

                        ${item.notes
                            ? `<small>${escapeHTML(item.notes)}</small>`
                            : ""}
                    </div>

                    <b>${formatMinutes(getMinutes(item))}</b>
                </div>
            `;
        }).join("");
    }

    function exportStudyHistory() {
        const rows = [
            [
                "Date",
                "Subject",
                "Topic",
                "Duration Minutes",
                "Notes"
            ]
        ];

        state.sessions.forEach(item => {
            rows.push([
                getSessionDate(item),
                getSubjectName(item.subjectId),
                item.topic || "",
                getMinutes(item),
                item.notes || ""
            ]);
        });

        const csv = rows.map(row => {
            return row.map(value => {
                return `"${String(value ?? "").replace(/"/g, '""')}"`;
            }).join(",");
        }).join("\r\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "focusly-study-history.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    /* =====================================================
       17. GOALS & TARGETS
    ===================================================== */

    function getDailyGoal() {
        const settings = getSettings();

        return Math.max(
            1,
            Number(settings.dailyStudyGoal) || 240
        );
    }

    function getWeeklyGoal() {
        const settings = getSettings();

        return Math.max(
            1,
            Number(settings.weeklyStudyGoal) || 1680
        );
    }

    function renderGoals() {
        const dailyGoal = getDailyGoal();
        const weeklyGoal = getWeeklyGoal();

        const todayMinutes = totalMinutes(
            getTodaySessions()
        );

        const weekMinutes = totalMinutes(
            getWeekSessions()
        );

        const target = $("#goals-progress");

        if (target) {
            const dailyPercent = Math.min(
                100,
                Math.round(todayMinutes / dailyGoal * 100)
            );

            const weeklyPercent = Math.min(
                100,
                Math.round(weekMinutes / weeklyGoal * 100)
            );

            target.innerHTML =
                stat(
                    "Daily Progress",
                    `${dailyPercent}%`,
                    `${formatMinutes(todayMinutes)} / ${formatMinutes(dailyGoal)}`
                ) +
                stat(
                    "Weekly Progress",
                    `${weeklyPercent}%`,
                    `${formatMinutes(weekMinutes)} / ${formatMinutes(weeklyGoal)}`
                ) +
                stat(
                    "Remaining Today",
                    formatMinutes(
                        Math.max(0, dailyGoal - todayMinutes)
                    ),
                    "To reach your daily goal"
                );
        }

        const dailyInput = $("#goal-daily");
        const weeklyInput = $("#goal-weekly");

        if (
            dailyInput &&
            document.activeElement !== dailyInput
        ) {
            dailyInput.value = dailyGoal;
        }

        if (
            weeklyInput &&
            document.activeElement !== weeklyInput
        ) {
            weeklyInput.value = weeklyGoal;
        }

        renderCustomGoals();
    }

    function saveGoals(event) {
        event.preventDefault();

        const daily = Number($("#goal-daily")?.value);
        const weekly = Number($("#goal-weekly")?.value);

        if (
            !Number.isInteger(daily) ||
            daily < 1 ||
            daily > 1440 ||
            !Number.isInteger(weekly) ||
            weekly < 1 ||
            weekly > 10080
        ) {
            setFeedback(
                "goals-feedback",
                "Enter valid daily and weekly goals.",
                true
            );
            return;
        }

        try {
            storage().updateSettings({
                dailyStudyGoal: daily,
                weeklyStudyGoal: weekly
            });

            renderGoals();

            setFeedback(
                "goals-feedback",
                "Your study targets have been saved."
            );

            window.dispatchEvent(
                new CustomEvent("focusly:settings-updated")
            );

        } catch (error) {
            setFeedback(
                "goals-feedback",
                error.message || "Could not save targets.",
                true
            );
        }
    }

    function renderCustomGoals() {
        const target = $("#custom-goal-list");

        if (!target) return;

        if (!state.goals.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    No personal goals added yet.
                </p>
            `;
            return;
        }

        const goals = [...state.goals].sort((a, b) => {
            return (
                Number(Boolean(a.completed)) -
                Number(Boolean(b.completed))
            );
        });

        target.innerHTML = goals.map(goal => `
            <div class="hub-list-item">

                <div>
                    <strong>${escapeHTML(goal.title)}</strong>

                    <p>
                        ${goal.dueDate
                            ? "Due: " + escapeHTML(goal.dueDate)
                            : "No deadline"}
                        ·
                        ${goal.completed
                            ? "Completed"
                            : "In progress"}
                    </p>
                </div>

                <div class="hub-item-actions">

                    <button type="button"
                        class="hub-outline-button"
                        data-action="toggle-goal"
                        data-id="${escapeHTML(goal.id)}">
                        ${goal.completed ? "Undo" : "Complete"}
                    </button>

                    <button type="button"
                        class="hub-outline-button"
                        data-action="delete-goal"
                        data-id="${escapeHTML(goal.id)}">
                        Delete
                    </button>

                </div>

            </div>
        `).join("");
    }

    function addCustomGoal(event) {
        event.preventDefault();

        const title = $("#custom-goal-title")?.value.trim();
        const dueDate = $("#custom-goal-date")?.value || "";

        if (!title) return;

        if (
            dueDate &&
            !parseDate(`${dueDate}T12:00:00`)
        ) {
            notify("Please enter a valid target date.", "error");
            return;
        }

        try {
            addItem("goals", {
                title,
                dueDate,
                completed: false
            });

            event.target.reset();

            renderAll();

            notify("Personal goal added.");

        } catch (error) {
            notify(
                error.message || "Could not add goal.",
                "error"
            );
        }
    }

    /* =====================================================
       18. STUDY SCHEDULE
    ===================================================== */

    function renderSchedule() {
        const target = $("#schedule-week");

        if (!target) return;

        if (!state.schedule.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    Your weekly study plan will appear here.
                </p>
            `;
            return;
        }

        target.innerHTML = DAYS.map(day => {
            const entries = state.schedule
                .filter(item => item.day === day)
                .sort((a, b) => {
                    return String(a.startTime).localeCompare(
                        String(b.startTime)
                    );
                });

            if (!entries.length) return "";

            return `
                <div class="hub-week-day">

                    <h4>${day}</h4>

                    ${entries.map(item => `
                        <div class="hub-list-item">

                            <div>
                                <strong>
                                    ${escapeHTML(item.title)}
                                </strong>

                                <p>
                                    ${escapeHTML(item.startTime)}
                                    –
                                    ${escapeHTML(item.endTime)}
                                </p>

                                <small>
                                    ${escapeHTML(
                                        getSubjectName(item.subjectId)
                                    )}
                                </small>
                            </div>

                            <button type="button"
                                class="hub-outline-button"
                                data-action="delete-schedule"
                                data-id="${escapeHTML(item.id)}">
                                Remove
                            </button>

                        </div>
                    `).join("")}

                </div>
            `;
        }).join("") || `
            <p class="hub-empty">
                No schedule entries available.
            </p>
        `;
    }

    function addSchedule(event) {
        event.preventDefault();

        const title = $("#schedule-title")?.value.trim();
        const day = $("#schedule-day")?.value;
        const startTime = $("#schedule-start")?.value;
        const endTime = $("#schedule-end")?.value;
        const subjectId = $("#schedule-subject")?.value || "";

        if (!title || !day || !startTime || !endTime) {
            setFeedback(
                "schedule-feedback",
                "Please complete all required fields.",
                true
            );
            return;
        }

        if (!DAYS.includes(day)) {
            setFeedback(
                "schedule-feedback",
                "Please select a valid day.",
                true
            );
            return;
        }

        if (endTime <= startTime) {
            setFeedback(
                "schedule-feedback",
                "End time must be later than start time.",
                true
            );
            return;
        }

        const conflict = state.schedule.some(item => {
            if (item.day !== day) return false;

            return (
                startTime < item.endTime &&
                endTime > item.startTime
            );
        });

        if (conflict) {
            setFeedback(
                "schedule-feedback",
                "This time overlaps with another study block.",
                true
            );
            return;
        }

        try {
            addItem("studySchedule", {
                title,
                day,
                startTime,
                endTime,
                subjectId
            });

            event.target.reset();

            renderAll();

            setFeedback(
                "schedule-feedback",
                "Study block added successfully."
            );

        } catch (error) {
            setFeedback(
                "schedule-feedback",
                error.message || "Could not save schedule.",
                true
            );
        }
    }

    /* =====================================================
       19. ACTIVITY HEATMAP
    ===================================================== */

    function renderHeatmap() {
        const target = $("#study-heatmap");

        if (!target) return;

        const activity = {};

        state.sessions.forEach(item => {
            const key = todayKey(getSessionDate(item));

            if (!key) return;

            activity[key] =
                (activity[key] || 0) + getMinutes(item);
        });

        const totalDays = 182;
        const now = new Date();

        let html = "";
        let activeDays = 0;
        let periodMinutes = 0;

        for (let index = totalDays - 1; index >= 0; index--) {
            const date = new Date(now);

            date.setHours(12, 0, 0, 0);
            date.setDate(date.getDate() - index);

            const key = todayKey(date);
            const minutes = activity[key] || 0;

            if (minutes > 0) activeDays++;

            periodMinutes += minutes;

            let level = 0;

            if (minutes >= 120) level = 4;
            else if (minutes >= 60) level = 3;
            else if (minutes >= 30) level = 2;
            else if (minutes > 0) level = 1;

            html += `
                <span
                    class="heatmap-day heat-level-${level}"
                    title="${key}: ${minutes} minutes"
                    aria-label="${key}: ${minutes} minutes">
                </span>
            `;
        }

        target.innerHTML = html;

        const summary = $("#heatmap-summary");

        if (summary) {
            summary.innerHTML =
                stat(
                    "Active Days",
                    String(activeDays),
                    "Last 26 weeks"
                ) +
                stat(
                    "Study Time",
                    formatMinutes(periodMinutes),
                    "Last 26 weeks"
                ) +
                stat(
                    "Average Daily Study",
                    formatMinutes(periodMinutes / totalDays),
                    "Last 182 days"
                );
        }
    }

    /* =====================================================
       20. STUDY REPORTS
    ===================================================== */

    function renderReports() {
        const period = $("#report-period")?.value || "30";

        const now = new Date();

        const sessions = state.sessions.filter(item => {
            if (period === "all") return true;

            const date = parseDate(getSessionDate(item));

            if (!date) return false;

            const start = new Date(
                now.getTime() -
                Number(period) * 86400000
            );

            return date >= start && date <= now;
        });

        const summary = $("#report-summary");

        if (summary) {
            summary.innerHTML =
                stat(
                    "Study Time",
                    formatMinutes(totalMinutes(sessions)),
                    "Selected period"
                ) +
                stat(
                    "Sessions",
                    String(sessions.length),
                    "Recorded sessions"
                ) +
                stat(
                    "Subjects",
                    String(
                        new Set(
                            sessions.map(item => item.subjectId)
                        ).size
                    ),
                    "Subjects studied"
                );
        }

        const groups = {};

        sessions.forEach(item => {
            const name = getSubjectName(item.subjectId);

            groups[name] =
                (groups[name] || 0) + getMinutes(item);
        });

        const target = $("#report-subjects");

        if (!target) return;

        const entries = Object.entries(groups)
            .sort((a, b) => b[1] - a[1]);

        if (!entries.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    Reports will appear after you record study sessions.
                </p>
            `;
            return;
        }

        const maximum = Math.max(
            1,
            ...entries.map(item => item[1])
        );

        target.innerHTML = entries.map(([name, minutes]) => `
            <div class="hub-bar-row">

                <div class="hub-bar-label">
                    <span>${escapeHTML(name)}</span>
                    <b>${formatMinutes(minutes)}</b>
                </div>

                <div class="hub-bar-track">
                    <span style="width:${Math.round(
                        minutes / maximum * 100
                    )}%"></span>
                </div>

            </div>
        `).join("");

        const periodSummary = $("#report-period-summary");

        if (periodSummary) {
            periodSummary.textContent =
                `${sessions.length} sessions · ` +
                `${formatMinutes(totalMinutes(sessions))} studied`;
        }
    }

    /* =====================================================
       21. DAILY MOTIVATION
    ===================================================== */

    function renderMotivation() {
        const message = $("#daily-motivation-text");
        const date = $("#daily-motivation-date");

        if (date) {
            date.textContent = new Date().toLocaleDateString(
                "en-US",
                {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric"
                }
            );
        }

        if (message && !message.dataset.initialized) {
            const index = new Date().getDate() %
                MOTIVATION_MESSAGES.length;

            message.textContent = MOTIVATION_MESSAGES[index];

            message.dataset.initialized = "true";
        }

        const stats = $("#motivation-stats");

        if (stats) {
            stats.innerHTML =
                stat(
                    "Today's Study",
                    formatMinutes(totalMinutes(getTodaySessions())),
                    "Your progress today"
                ) +
                stat(
                    "Weekly Study",
                    formatMinutes(totalMinutes(getWeekSessions())),
                    "This week"
                ) +
                stat(
                    "Total Sessions",
                    String(state.sessions.length),
                    "All time"
                );
        }
    }

    function showAnotherMotivation() {
        const message = $("#daily-motivation-text");

        if (!message) return;

        const alternatives = MOTIVATION_MESSAGES.filter(
            item => item !== message.textContent
        );

        const selected = alternatives[
            Math.floor(Math.random() * alternatives.length)
        ];

        message.textContent = selected;
    }

    /* =====================================================
       22. DISTRACTION LOG
    ===================================================== */

    function renderDistractions() {
        const target = $("#distraction-list");

        if (!target) return;

        const sorted = [...state.distractions].sort((a, b) => {
            return (
                new Date(b.createdAt) -
                new Date(a.createdAt)
            );
        });

        const total = sorted.reduce((sum, item) => {
            return sum + (Number(item.frequency) || 1);
        }, 0);

        const summary = $("#distraction-summary");

        if (summary) {
            summary.innerHTML =
                stat(
                    "Logged Entries",
                    String(sorted.length),
                    "Total reflections"
                ) +
                stat(
                    "Interruptions",
                    String(total),
                    "Recorded frequency"
                ) +
                stat(
                    "Categories",
                    String(
                        new Set(
                            sorted.map(item => item.category)
                        ).size
                    ),
                    "Different categories"
                );
        }

        if (!sorted.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    No distractions logged yet.
                </p>
            `;
            return;
        }

        target.innerHTML = sorted.map(item => `
            <div class="hub-list-item">

                <div>
                    <strong>${escapeHTML(item.title)}</strong>

                    <p>
                        ${escapeHTML(item.category || "Other")}
                        ·
                        ${Number(item.frequency) || 1} time(s)
                    </p>

                    ${item.action
                        ? `<small>Next time: ${escapeHTML(item.action)}</small>`
                        : ""}
                </div>

                <button type="button"
                    class="hub-outline-button"
                    data-action="delete-distraction"
                    data-id="${escapeHTML(item.id)}">
                    Delete
                </button>

            </div>
        `).join("");
    }

    function addDistraction(event) {
        event.preventDefault();

        const title =
            $("#distraction-title")?.value.trim();

        const category =
            $("#distraction-category")?.value || "Other";

        const frequency =
            Number($("#distraction-frequency")?.value) || 1;

        const action =
            $("#distraction-action")?.value.trim() || "";

        if (!title) {
            setFeedback(
                "distraction-feedback",
                "Please enter what distracted you.",
                true
            );
            return;
        }

        if (
            !Number.isInteger(frequency) ||
            frequency < 1 ||
            frequency > 100
        ) {
            setFeedback(
                "distraction-feedback",
                "Enter a frequency between 1 and 100.",
                true
            );
            return;
        }

        try {
            addItem("distractions", {
                title,
                category,
                frequency,
                action
            });

            event.target.reset();

            renderAll();

            setFeedback(
                "distraction-feedback",
                "Reflection saved successfully."
            );

        } catch (error) {
            setFeedback(
                "distraction-feedback",
                error.message || "Could not save reflection.",
                true
            );
        }
    }

    /* =====================================================
       23. ACTION HANDLER
    ===================================================== */

    function handleAction(event) {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (!id) return;

        try {
            if (action === "toggle-goal") {
                const goal = state.goals.find(
                    item => String(item.id) === String(id)
                );

                if (!goal) return;

                updateItem("goals", id, {
                    completed: !goal.completed
                });
            }

            else if (action === "delete-goal") {
                const confirmed = window.confirm(
                    "Delete this personal goal?"
                );

                if (!confirmed) return;

                deleteItem("goals", id);
            }

            else if (action === "delete-schedule") {
                deleteItem("studySchedule", id);
            }

            else if (action === "delete-distraction") {
                const confirmed = window.confirm(
                    "Delete this reflection?"
                );

                if (!confirmed) return;

                deleteItem("distractions", id);
            }

            else {
                return;
            }

            renderAll();

            notify("Changes saved.");

        } catch (error) {
            console.error(error);

            notify(
                error.message || "The action could not be completed.",
                "error"
            );
        }
    }

    /* =====================================================
       24. EVENT BINDING
    ===================================================== */

    function bindEvents() {
        if (state.eventsBound) return;

        const trackerForm = $("#study-session-form");
        const goalsForm = $("#goals-form");
        const customGoalForm = $("#custom-goal-form");
        const scheduleForm = $("#schedule-form");
        const distractionForm = $("#distraction-form");

        trackerForm?.addEventListener(
            "submit",
            saveStudySession
        );

        goalsForm?.addEventListener(
            "submit",
            saveGoals
        );

        customGoalForm?.addEventListener(
            "submit",
            addCustomGoal
        );

        scheduleForm?.addEventListener(
            "submit",
            addSchedule
        );

        distractionForm?.addEventListener(
            "submit",
            addDistraction
        );

        $("#history-subject-filter")?.addEventListener(
            "change",
            renderHistory
        );

        $("#report-period")?.addEventListener(
            "change",
            renderReports
        );

        $("#history-export")?.addEventListener(
            "click",
            exportStudyHistory
        );

        $("#report-download")?.addEventListener(
            "click",
            exportStudyHistory
        );

        $("#motivation-new")?.addEventListener(
            "click",
            showAnotherMotivation
        );

        document.addEventListener(
            "click",
            handleAction
        );

        window.addEventListener(
            "focusly:study-session-saved",
            renderAll
        );

        window.addEventListener(
            "focusly:settings-updated",
            renderGoals
        );

        window.addEventListener(
            "focusly:subjects-updated",
            renderAll
        );

        window.addEventListener(
            "focusly:data-changed",
            renderAll
        );

        window.addEventListener("storage", event => {
            if (
                event.key &&
                !event.key.includes("focusly_database")
            ) {
                return;
            }

            renderAll();
        });

        state.eventsBound = true;
    }

    /* =====================================================
       25. RENDER ALL
    ===================================================== */

    function renderAll() {
        if (!loadData()) return false;

        renderSubjectSelectors();

        renderTracker();
        renderHistory();
        renderGoals();
        renderSchedule();
        renderHeatmap();
        renderReports();
        renderMotivation();
        renderDistractions();

        if (
            window.lucide &&
            typeof window.lucide.createIcons === "function"
        ) {
            window.lucide.createIcons();
        }

        return true;
    }

    /* =====================================================
       26. INITIALIZATION
    ===================================================== */

    function init() {
        if (state.initialized) {
            return true;
        }

        if (!storage()) {
            console.warn(
                "[Study Hub] Waiting for FocuslyStorage..."
            );

            return false;
        }

        if (!createInterface()) {
            return false;
        }

        const dateInput = $("#tracker-date");

        if (dateInput && !dateInput.value) {
            dateInput.value = todayKey();
        }

        bindEvents();

        state.initialized = true;

        renderAll();

        console.log(
            `[Focusly] Study Hub v${VERSION} initialized.`
        );

        return true;
    }

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        return renderAll();
    }

    /* =====================================================
       27. PUBLIC API
    ===================================================== */

    window.FocuslyStudyHub = {
        version: VERSION,

        init,
        refresh,

        getSessions: () => [...state.sessions],

        getGoals: () => [...state.goals],

        getSchedule: () => [...state.schedule],

        getDistractions: () => [...state.distractions],

        getTodayStudyMinutes: () =>
            totalMinutes(getTodaySessions()),

        getWeeklyStudyMinutes: () =>
            totalMinutes(getWeekSessions()),

        getDailyGoal,

        getWeeklyGoal
    };

    /* =====================================================
       28. STARTUP
    ===================================================== */

    function startWithRetry(attempt = 0) {
        if (init()) return;

        if (attempt >= 15) {
            console.error(
                "[Study Hub] Initialization failed. " +
                "Check storage.js and page-content."
            );
            return;
        }

        window.setTimeout(() => {
            startWithRetry(attempt + 1);
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            () => startWithRetry(),
            { once: true }
        );
    } else {
        startWithRetry();
    }

})(window, document);