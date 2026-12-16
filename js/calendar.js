/* ============================================================
   FOCUSLY — CALENDAR & PLANNER
   File: js/calendar.js
   Version: 4.0.0
   Storage key: calendarEvents
   ============================================================ */

(function () {
    "use strict";

    const STORAGE_KEY = "calendarEvents";
    const STYLE_ID = "focusly-calendar-styles";

    const EVENT_TYPES = {
        study: "Study Session",
        exam: "Exam",
        assignment: "Assignment",
        revision: "Revision",
        personal: "Personal"
    };

    const TYPE_COLORS = {
        study: "#6658e8",
        exam: "#e45f70",
        assignment: "#e5a23b",
        revision: "#20a994",
        personal: "#a16cdb"
    };

    const Calendar = {
        events: [],
        currentDate: new Date(),
        selectedDate: null,
        editingId: null,
        initialized: false,
        previousFocus: null,
        previousBodyOverflow: "",
        keydownHandler: null,

        /* ====================================================
           INITIALIZATION
        ==================================================== */

        init() {
            if (this.initialized) {
                return true;
            }

            if (!window.FocuslyStorage) {
                console.warn("Focusly Calendar: Storage unavailable.");
                return false;
            }

            const page = document.getElementById("page-calendar");

            if (!page) {
                return false;
            }

            this.selectedDate = this.toDateKey(new Date());

            this.loadData();
            this.createInterface();
            this.injectStyles();
            this.bindEvents();
            this.render();

            this.initialized = true;

            return true;
        },

        /* ====================================================
           STORAGE
        ==================================================== */

        loadData() {
            try {
                const saved = window.FocuslyStorage.get(STORAGE_KEY);

                if (!Array.isArray(saved)) {
                    this.events = [];
                    return;
                }

                this.events = saved
                    .map(event => this.normalizeEvent(event))
                    .filter(Boolean);

            } catch (error) {
                console.error("Calendar load error:", error);
                this.events = [];
            }
        },

        saveData() {
            try {
                const result = window.FocuslyStorage.set(
                    STORAGE_KEY,
                    this.events
                );

                return result !== false;

            } catch (error) {
                console.error("Calendar save error:", error);
                return false;
            }
        },

        normalizeEvent(event) {
            if (!event || typeof event !== "object") {
                return null;
            }

            const title = String(event.title || "").trim();
            const date = String(event.date || "");

            if (!title || !this.parseDate(date)) {
                return null;
            }

            const id = String(
                event.id || this.generateId()
            );

            const type = this.getEventType(event.type);

            const startTime = this.normalizeTime(event.startTime);
            const endTime = this.normalizeTime(event.endTime);

            if (
                startTime &&
                endTime &&
                endTime <= startTime
            ) {
                return null;
            }

            return {
                ...event,
                id,
                title: title.slice(0, 100),
                description: String(event.description || "").slice(0, 1000),
                type,
                date,
                startTime,
                endTime,
                location: String(event.location || "").slice(0, 150)
            };
        },

        generateId() {
            return (
                "event_" +
                Date.now() +
                "_" +
                Math.random().toString(36).slice(2, 10)
            );
        },

        normalizeTime(value) {
            if (!value) return "";

            const time = String(value);

            return /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
                ? time
                : "";
        },

        /* ====================================================
           DATE UTILITIES
        ==================================================== */

        toDateKey(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");

            return `${year}-${month}-${day}`;
        },

        parseDate(value) {
            if (
                typeof value !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(value)
            ) {
                return null;
            }

            const [year, month, day] = value.split("-").map(Number);

            const date = new Date(year, month - 1, day);

            if (
                date.getFullYear() !== year ||
                date.getMonth() !== month - 1 ||
                date.getDate() !== day
            ) {
                return null;
            }

            return date;
        },

        formatDate(value, options = {}) {
            const date = this.parseDate(value);

            if (!date) {
                return "Unknown date";
            }

            return date.toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric",
                ...options
            });
        },

        getMonthName(date) {
            return date.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric"
            });
        },

        isToday(dateKey) {
            return dateKey === this.toDateKey(new Date());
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

        getEventType(type) {
            return EVENT_TYPES[type] ? type : "study";
        },

        /* ====================================================
           INTERFACE
        ==================================================== */

        createInterface() {
            const page = document.getElementById("page-calendar");

            if (!page) return;

            let container = document.getElementById("calendar-container");

            if (!container) {
                container = document.createElement("div");
                container.id = "calendar-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fc-wrapper">

                    <header class="fc-heading">
                        <div>
                            <span class="fc-eyebrow">PLAN YOUR SUCCESS</span>
                            <h2>Calendar & Planner</h2>
                            <p>Organize your academic life, one day at a time.</p>
                        </div>

                        <button
                            type="button"
                            class="fc-primary-btn"
                            id="fc-add-event"
                        >
                            <span aria-hidden="true">＋</span>
                            Add Event
                        </button>
                    </header>

                    <div class="fc-summary">

                        <article class="fc-summary-card">
                            <div class="fc-summary-icon">📅</div>
                            <div>
                                <strong id="fc-total-events">0</strong>
                                <small>Total Events</small>
                            </div>
                        </article>

                        <article class="fc-summary-card">
                            <div class="fc-summary-icon">📌</div>
                            <div>
                                <strong id="fc-today-events">0</strong>
                                <small>Today's Events</small>
                            </div>
                        </article>

                        <article class="fc-summary-card">
                            <div class="fc-summary-icon">⏰</div>
                            <div>
                                <strong id="fc-upcoming-events">0</strong>
                                <small>Upcoming Events</small>
                            </div>
                        </article>

                    </div>

                    <div class="fc-main-grid">

                        <section class="fc-calendar-panel">

                            <div class="fc-calendar-header">

                                <button
                                    type="button"
                                    id="fc-prev-month"
                                    aria-label="Previous month"
                                >‹</button>

                                <h3 id="fc-month-title"></h3>

                                <button
                                    type="button"
                                    id="fc-next-month"
                                    aria-label="Next month"
                                >›</button>

                            </div>

                            <div class="fc-calendar-controls">
                                <button
                                    type="button"
                                    id="fc-today-button"
                                >
                                    Today
                                </button>
                            </div>

                            <div class="fc-weekdays" aria-hidden="true">
                                <span>Sun</span>
                                <span>Mon</span>
                                <span>Tue</span>
                                <span>Wed</span>
                                <span>Thu</span>
                                <span>Fri</span>
                                <span>Sat</span>
                            </div>

                            <div
                                id="fc-calendar-grid"
                                class="fc-calendar-grid"
                                aria-label="Monthly calendar"
                            ></div>

                            <div class="fc-legend">
                                ${Object.entries(EVENT_TYPES).map(([key, label]) => `
                                    <span>
                                        <i class="fc-dot ${key}"></i>
                                        ${label}
                                    </span>
                                `).join("")}
                            </div>

                        </section>

                        <aside class="fc-agenda-panel">

                            <div class="fc-agenda-heading">
                                <span class="fc-eyebrow">YOUR SCHEDULE</span>
                                <h3 id="fc-selected-date">Select a date</h3>
                            </div>

                            <div
                                id="fc-day-events"
                                aria-live="polite"
                            ></div>

                        </aside>

                    </div>

                    <section class="fc-upcoming-panel">

                        <div class="fc-section-heading">
                            <div>
                                <span class="fc-eyebrow">STAY PREPARED</span>
                                <h3>Upcoming Events</h3>
                            </div>
                        </div>

                        <div
                            id="fc-upcoming-list"
                            aria-live="polite"
                        ></div>

                    </section>

                    <div
                        class="fc-modal"
                        id="fc-event-modal"
                        hidden
                    >

                        <div
                            class="fc-modal-backdrop"
                            data-fc-close
                        ></div>

                        <div
                            class="fc-modal-content"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fc-modal-title"
                        >

                            <div class="fc-modal-header">
                                <div>
                                    <span class="fc-eyebrow">CALENDAR EVENT</span>
                                    <h3 id="fc-modal-title">Create Event</h3>
                                </div>

                                <button
                                    type="button"
                                    class="fc-close"
                                    data-fc-close
                                    aria-label="Close dialog"
                                >×</button>
                            </div>

                            <form id="fc-event-form">

                                <label>
                                    Event Title *
                                    <input
                                        type="text"
                                        id="fc-title"
                                        maxlength="100"
                                        placeholder="Enter event title"
                                        required
                                    >
                                </label>

                                <label>
                                    Description
                                    <textarea
                                        id="fc-description"
                                        rows="3"
                                        maxlength="1000"
                                        placeholder="Add event details..."
                                    ></textarea>
                                </label>

                                <div class="fc-form-row">

                                    <label>
                                        Event Type
                                        <select id="fc-type">
                                            <option value="study">Study Session</option>
                                            <option value="exam">Exam</option>
                                            <option value="assignment">Assignment</option>
                                            <option value="revision">Revision</option>
                                            <option value="personal">Personal</option>
                                        </select>
                                    </label>

                                    <label>
                                        Date *
                                        <input
                                            type="date"
                                            id="fc-date"
                                            required
                                        >
                                    </label>

                                </div>

                                <div class="fc-form-row">

                                    <label>
                                        Start Time
                                        <input
                                            type="time"
                                            id="fc-start-time"
                                        >
                                    </label>

                                    <label>
                                        End Time
                                        <input
                                            type="time"
                                            id="fc-end-time"
                                        >
                                    </label>

                                </div>

                                <label>
                                    Location (Optional)
                                    <input
                                        type="text"
                                        id="fc-location"
                                        maxlength="150"
                                        placeholder="Enter location"
                                    >
                                </label>

                                <div class="fc-form-actions">

                                    <button
                                        type="button"
                                        class="fc-secondary-btn"
                                        data-fc-close
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="submit"
                                        class="fc-primary-btn"
                                        id="fc-save-event"
                                    >
                                        Save Event
                                    </button>

                                </div>

                            </form>

                        </div>

                    </div>

                </section>
            `;
        },

        /* ====================================================
           COMPONENT STYLES
        ==================================================== */

        injectStyles() {
            if (document.getElementById(STYLE_ID)) {
                return;
            }

            const style = document.createElement("style");
            style.id = STYLE_ID;

            style.textContent = `

                .fc-wrapper {
                    padding: 8px 0 32px;
                    color: var(--text-primary, #243047);
                }

                .fc-wrapper *,
                .fc-wrapper *::before,
                .fc-wrapper *::after {
                    box-sizing: border-box;
                }

                .fc-heading {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 18px;
                    margin-bottom: 24px;
                }

                .fc-eyebrow {
                    display: block;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.4px;
                    margin-bottom: 7px;
                }

                .fc-heading h2 {
                    margin: 0 0 7px;
                    font-size: clamp(23px, 3vw, 31px);
                    font-weight: 800;
                    letter-spacing: -.7px;
                }

                .fc-heading p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 13px;
                    line-height: 1.6;
                }

                .fc-primary-btn,
                .fc-secondary-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 7px;
                    min-height: 42px;
                    padding: 11px 17px;
                    border: 0;
                    border-radius: 11px;
                    font: inherit;
                    font-size: 13px;
                    font-weight: 750;
                    cursor: pointer;
                    transition: transform .2s, box-shadow .2s;
                }

                .fc-primary-btn {
                    color: #fff;
                    background: linear-gradient(135deg, #6658e8, #5146d5);
                    box-shadow: 0 5px 14px rgba(81,70,213,.18);
                }

                .fc-primary-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 8px 20px rgba(81,70,213,.25);
                }

                .fc-secondary-btn {
                    color: var(--text-primary, #243047);
                    background: var(--bg-secondary, #f0f1f7);
                }

                .fc-summary {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 14px;
                    margin-bottom: 19px;
                }

                .fc-summary-card {
                    display: flex;
                    align-items: center;
                    gap: 13px;
                    min-width: 0;
                    padding: 17px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow: 0 3px 12px rgba(30,40,70,.025);
                }

                .fc-summary-icon {
                    display: grid;
                    place-items: center;
                    flex: 0 0 43px;
                    width: 43px;
                    height: 43px;
                    border-radius: 12px;
                    background: rgba(101,88,223,.09);
                    font-size: 21px;
                }

                .fc-summary-card strong,
                .fc-summary-card small {
                    display: block;
                }

                .fc-summary-card strong {
                    font-size: 23px;
                    font-weight: 800;
                }

                .fc-summary-card small {
                    margin-top: 3px;
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                }

                .fc-main-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1.55fr) minmax(260px, 1fr);
                    align-items: start;
                    gap: 17px;
                }

                .fc-calendar-panel,
                .fc-agenda-panel,
                .fc-upcoming-panel {
                    min-width: 0;
                    padding: 19px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 16px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow: 0 3px 14px rgba(30,40,70,.025);
                }

                .fc-calendar-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                }

                .fc-calendar-header h3 {
                    margin: 0;
                    text-align: center;
                    font-size: 17px;
                    font-weight: 800;
                }

                .fc-calendar-header button {
                    display: grid;
                    place-items: center;
                    flex: 0 0 36px;
                    width: 36px;
                    height: 36px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 23px;
                    cursor: pointer;
                    transition: .2s;
                }

                .fc-calendar-header button:hover {
                    color: #6558df;
                    border-color: #6558df;
                }

                .fc-calendar-controls {
                    display: flex;
                    justify-content: flex-end;
                    margin: 12px 0;
                }

                .fc-calendar-controls button {
                    padding: 7px 13px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: transparent;
                    color: inherit;
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fc-weekdays,
                .fc-calendar-grid {
                    display: grid;
                    grid-template-columns: repeat(7, minmax(0, 1fr));
                }

                .fc-weekdays span {
                    padding: 10px 2px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 10px;
                    font-weight: 800;
                }

                .fc-day {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: flex-start;
                    gap: 5px;
                    min-width: 0;
                    min-height: 72px;
                    padding: 8px 3px;
                    border: 1px solid transparent;
                    border-radius: 10px;
                    background: transparent;
                    color: inherit;
                    cursor: pointer;
                    transition: .2s;
                }

                .fc-day:hover {
                    background: rgba(101,88,223,.07);
                }

                .fc-day.muted {
                    opacity: .38;
                }

                .fc-day.today .fc-day-number {
                    background: #6558df;
                    color: #fff;
                }

                .fc-day.selected {
                    border-color: #6558df;
                    background: rgba(101,88,223,.08);
                }

                .fc-day-number {
                    display: grid;
                    place-items: center;
                    width: 29px;
                    height: 29px;
                    border-radius: 50%;
                    font-size: 12px;
                    font-weight: 750;
                }

                .fc-day-dots {
                    display: flex;
                    justify-content: center;
                    gap: 3px;
                    min-height: 6px;
                }

                .fc-day-dots i,
                .fc-dot {
                    display: inline-block;
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                }

                .fc-day-dots i.study,
                .fc-dot.study { background: ${TYPE_COLORS.study}; }

                .fc-day-dots i.exam,
                .fc-dot.exam { background: ${TYPE_COLORS.exam}; }

                .fc-day-dots i.assignment,
                .fc-dot.assignment { background: ${TYPE_COLORS.assignment}; }

                .fc-day-dots i.revision,
                .fc-dot.revision { background: ${TYPE_COLORS.revision}; }

                .fc-day-dots i.personal,
                .fc-dot.personal { background: ${TYPE_COLORS.personal}; }

                .fc-legend {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 11px;
                    margin-top: 16px;
                    padding-top: 13px;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fc-legend span {
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fc-agenda-heading {
                    margin-bottom: 18px;
                }

                .fc-agenda-heading h3,
                .fc-section-heading h3 {
                    margin: 0;
                    font-size: 17px;
                    font-weight: 800;
                }

                .fc-event-item {
                    display: flex;
                    align-items: flex-start;
                    gap: 10px;
                    padding: 13px 0;
                    border-bottom: 1px solid var(--border-color, #e7e9f1);
                }

                .fc-event-item:last-child {
                    border-bottom: 0;
                }

                .fc-event-color {
                    flex: 0 0 4px;
                    width: 4px;
                    min-height: 38px;
                    border-radius: 5px;
                }

                .fc-event-color.study { background: ${TYPE_COLORS.study}; }
                .fc-event-color.exam { background: ${TYPE_COLORS.exam}; }
                .fc-event-color.assignment { background: ${TYPE_COLORS.assignment}; }
                .fc-event-color.revision { background: ${TYPE_COLORS.revision}; }
                .fc-event-color.personal { background: ${TYPE_COLORS.personal}; }

                .fc-event-content {
                    flex: 1;
                    min-width: 0;
                }

                .fc-event-content strong,
                .fc-event-content small {
                    display: block;
                    overflow-wrap: anywhere;
                }

                .fc-event-content strong {
                    font-size: 13px;
                    font-weight: 750;
                }

                .fc-event-content small {
                    margin-top: 5px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fc-event-description {
                    margin-top: 8px;
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    line-height: 1.5;
                    overflow-wrap: anywhere;
                }

                .fc-event-actions {
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                }

                .fc-event-actions button {
                    padding: 5px 8px;
                    border: 0;
                    border-radius: 6px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 10px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fc-event-actions button:last-child {
                    color: #dc5364;
                }

                .fc-empty {
                    padding: 24px 12px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 12px;
                    line-height: 1.7;
                }

                .fc-upcoming-panel {
                    margin-top: 17px;
                }

                .fc-section-heading {
                    margin-bottom: 15px;
                }

                .fc-upcoming-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 0;
                    border-bottom: 1px solid var(--border-color, #e7e9f1);
                }

                .fc-upcoming-item:last-child {
                    border-bottom: 0;
                }

                .fc-date-box {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    flex: 0 0 47px;
                    width: 47px;
                    height: 49px;
                    border-radius: 11px;
                    background: rgba(101,88,223,.09);
                    color: #6558df;
                }

                .fc-date-box strong {
                    font-size: 18px;
                    font-weight: 800;
                }

                .fc-date-box small {
                    font-size: 10px;
                    font-weight: 700;
                }

                .fc-upcoming-info {
                    flex: 1;
                    min-width: 0;
                }

                .fc-upcoming-info strong,
                .fc-upcoming-info small {
                    display: block;
                    overflow-wrap: anywhere;
                }

                .fc-upcoming-info strong {
                    font-size: 13px;
                }

                .fc-upcoming-info small {
                    margin-top: 4px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fc-modal[hidden] {
                    display: none !important;
                }

                .fc-modal {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    display: grid;
                    place-items: center;
                    padding: 18px;
                }

                .fc-modal-backdrop {
                    position: absolute;
                    inset: 0;
                    background: rgba(15,20,40,.58);
                    backdrop-filter: blur(4px);
                }

                .fc-modal-content {
                    position: relative;
                    z-index: 1;
                    width: min(100%, 520px);
                    max-height: 90vh;
                    overflow-y: auto;
                    padding: 23px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 18px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow: 0 20px 60px rgba(0,0,0,.2);
                }

                .fc-modal-header {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 15px;
                    margin-bottom: 20px;
                }

                .fc-modal-header h3 {
                    margin: 0;
                    font-size: 20px;
                    font-weight: 800;
                }

                .fc-close {
                    display: grid;
                    place-items: center;
                    flex: 0 0 34px;
                    width: 34px;
                    height: 34px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 23px;
                    cursor: pointer;
                }

                #fc-event-form {
                    display: flex;
                    flex-direction: column;
                    gap: 14px;
                }

                #fc-event-form label {
                    display: flex;
                    flex-direction: column;
                    gap: 7px;
                    min-width: 0;
                    font-size: 12px;
                    font-weight: 750;
                }

                #fc-event-form input,
                #fc-event-form textarea,
                #fc-event-form select {
                    width: 100%;
                    min-width: 0;
                    padding: 11px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    outline: none;
                    background: var(--bg-secondary, #f7f7fb);
                    color: var(--text-primary, #243047);
                    font: inherit;
                    font-size: 12px;
                }

                #fc-event-form input:focus,
                #fc-event-form textarea:focus,
                #fc-event-form select:focus {
                    border-color: #6558df;
                    box-shadow: 0 0 0 3px rgba(101,88,223,.10);
                }

                #fc-event-form textarea {
                    resize: vertical;
                }

                .fc-form-row {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 12px;
                }

                .fc-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 10px;
                    margin-top: 7px;
                }

                .fc-wrapper button:focus-visible {
                    outline: 3px solid rgba(101,88,223,.35);
                    outline-offset: 2px;
                }

                @media (max-width: 850px) {
                    .fc-main-grid {
                        grid-template-columns: 1fr;
                    }
                }

                @media (max-width: 600px) {
                    .fc-heading {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fc-heading .fc-primary-btn {
                        width: 100%;
                    }

                    .fc-summary {
                        grid-template-columns: 1fr;
                        gap: 9px;
                    }

                    .fc-summary-card {
                        padding: 12px 14px;
                    }

                    .fc-summary-icon {
                        flex-basis: 38px;
                        width: 38px;
                        height: 38px;
                    }

                    .fc-calendar-panel,
                    .fc-agenda-panel,
                    .fc-upcoming-panel {
                        padding: 13px;
                    }

                    .fc-day {
                        min-height: 57px;
                        padding: 5px 1px;
                    }

                    .fc-day-number {
                        width: 26px;
                        height: 26px;
                        font-size: 11px;
                    }

                    .fc-legend {
                        gap: 8px;
                    }

                    .fc-legend span {
                        font-size: 9px;
                    }

                    .fc-modal {
                        padding: 10px;
                    }

                    .fc-modal-content {
                        padding: 17px;
                        max-height: 94vh;
                    }
                }

                @media (max-width: 380px) {
                    .fc-form-row {
                        grid-template-columns: 1fr;
                    }

                    .fc-event-item {
                        gap: 7px;
                    }

                    .fc-event-actions button {
                        padding: 5px;
                    }
                }

            `;

            document.head.appendChild(style);
        },

        /* ====================================================
           EVENT BINDING
        ==================================================== */

        bindEvents() {
            const container = document.getElementById("calendar-container");

            if (!container) return;

            container.addEventListener("click", event => {
                const target = event.target;

                if (target.closest("#fc-add-event")) {
                    this.openModal();
                    return;
                }

                if (target.closest("#fc-prev-month")) {
                    this.changeMonth(-1);
                    return;
                }

                if (target.closest("#fc-next-month")) {
                    this.changeMonth(1);
                    return;
                }

                if (target.closest("#fc-today-button")) {
                    this.goToToday();
                    return;
                }

                if (target.closest("[data-fc-close]")) {
                    this.closeModal();
                    return;
                }

                const dayButton = target.closest("[data-fc-date]");

                if (dayButton) {
                    this.selectDate(dayButton.dataset.fcDate);
                    this.render();
                    return;
                }

                const editButton = target.closest("[data-fc-edit]");

                if (editButton) {
                    this.editEvent(editButton.dataset.fcEdit);
                    return;
                }

                const deleteButton = target.closest("[data-fc-delete]");

                if (deleteButton) {
                    this.deleteEvent(deleteButton.dataset.fcDelete);
                }
            });

            container.addEventListener("submit", event => {
                if (event.target.id !== "fc-event-form") return;

                event.preventDefault();
                this.saveEvent();
            });

            this.keydownHandler = event => {
                const modal = document.getElementById("fc-event-modal");

                if (!modal || modal.hidden) return;

                if (event.key === "Escape") {
                    event.preventDefault();
                    this.closeModal();
                    return;
                }

                if (event.key === "Tab") {
                    this.trapModalFocus(event);
                }
            };

            document.addEventListener("keydown", this.keydownHandler);
        },

        /* ====================================================
           NAVIGATION
        ==================================================== */

        changeMonth(amount) {
            this.currentDate = new Date(
                this.currentDate.getFullYear(),
                this.currentDate.getMonth() + amount,
                1
            );

            this.renderCalendar();
        },

        goToToday() {
            const today = new Date();

            this.currentDate = new Date(
                today.getFullYear(),
                today.getMonth(),
                1
            );

            this.selectedDate = this.toDateKey(today);

            this.render();
        },

        selectDate(dateKey) {
            const date = this.parseDate(dateKey);

            if (!date) return;

            this.selectedDate = dateKey;

            this.currentDate = new Date(
                date.getFullYear(),
                date.getMonth(),
                1
            );
        },

        /* ====================================================
           EVENT QUERIES
        ==================================================== */

        getEventsForDate(dateKey) {
            return this.events
                .filter(event => event.date === dateKey)
                .sort((a, b) => {
                    return (a.startTime || "").localeCompare(
                        b.startTime || ""
                    );
                });
        },

        getUpcomingEvents(limit = 8) {
            const today = this.toDateKey(new Date());

            return this.events
                .filter(event => event.date >= today)
                .sort((a, b) => {
                    const dateCompare = a.date.localeCompare(b.date);

                    if (dateCompare !== 0) {
                        return dateCompare;
                    }

                    return (a.startTime || "").localeCompare(
                        b.startTime || ""
                    );
                })
                .slice(0, limit);
        },

        getEventById(id) {
            return this.events.find(
                event => event.id === String(id)
            ) || null;
        },

        /* ====================================================
           CALENDAR RENDERING
        ==================================================== */

        renderCalendar() {
            const grid = document.getElementById("fc-calendar-grid");
            const title = document.getElementById("fc-month-title");

            if (!grid || !title) return;

            const year = this.currentDate.getFullYear();
            const month = this.currentDate.getMonth();

            title.textContent = this.getMonthName(this.currentDate);

            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const previousMonthDays = new Date(year, month, 0).getDate();

            const todayKey = this.toDateKey(new Date());

            let html = "";

            for (let index = 0; index < 42; index++) {
                let day;
                let date;

                if (index < firstDay) {
                    day = previousMonthDays - firstDay + index + 1;
                    date = new Date(year, month - 1, day);

                } else if (index >= firstDay + daysInMonth) {
                    day = index - firstDay - daysInMonth + 1;
                    date = new Date(year, month + 1, day);

                } else {
                    day = index - firstDay + 1;
                    date = new Date(year, month, day);
                }

                const dateKey = this.toDateKey(date);
                const currentMonth = date.getMonth() === month;
                const today = dateKey === todayKey;
                const selected = dateKey === this.selectedDate;

                const dayEvents = this.getEventsForDate(dateKey);

                const dots = [
                    ...new Set(
                        dayEvents.map(item => this.getEventType(item.type))
                    )
                ].slice(0, 4);

                const eventLabel = dayEvents.length
                    ? `, ${dayEvents.length} events`
                    : "";

                html += `
                    <button
                        type="button"
                        class="fc-day
                            ${!currentMonth ? "muted" : ""}
                            ${today ? "today" : ""}
                            ${selected ? "selected" : ""}"
                        data-fc-date="${dateKey}"
                        aria-label="${this.escapeHTML(
                            this.formatDate(dateKey)
                        )}${eventLabel}"
                        aria-pressed="${selected}"
                    >

                        <span class="fc-day-number">${day}</span>

                        <span class="fc-day-dots">
                            ${dots.map(type => `
                                <i class="${type}"></i>
                            `).join("")}
                        </span>

                    </button>
                `;
            }

            grid.innerHTML = html;
        },

        /* ====================================================
           SUMMARY
        ==================================================== */

        renderStats() {
            const today = this.toDateKey(new Date());

            const total = this.events.length;

            const todayCount = this.events.filter(
                event => event.date === today
            ).length;

            const upcomingCount = this.events.filter(
                event => event.date >= today
            ).length;

            const totalElement = document.getElementById("fc-total-events");
            const todayElement = document.getElementById("fc-today-events");
            const upcomingElement = document.getElementById("fc-upcoming-events");

            if (totalElement) {
                totalElement.textContent = total;
            }

            if (todayElement) {
                todayElement.textContent = todayCount;
            }

            if (upcomingElement) {
                upcomingElement.textContent = upcomingCount;
            }
        },

        /* ====================================================
           SELECTED DAY
        ==================================================== */

        renderSelectedDay() {
            const heading = document.getElementById("fc-selected-date");
            const list = document.getElementById("fc-day-events");

            if (!heading || !list) return;

            if (!this.selectedDate) {
                this.selectedDate = this.toDateKey(new Date());
            }

            heading.textContent = this.formatDate(this.selectedDate, {
                weekday: "long",
                month: "short",
                day: "numeric"
            });

            const events = this.getEventsForDate(this.selectedDate);

            if (!events.length) {
                list.innerHTML = `
                    <div class="fc-empty">
                        No events scheduled for this day.<br>
                        Add an event to organize your schedule.
                    </div>
                `;

                return;
            }

            list.innerHTML = events.map(item => {
                const type = this.getEventType(item.type);

                const time = item.startTime
                    ? item.startTime +
                        (item.endTime ? " – " + item.endTime : "")
                    : "Time not set";

                return `
                    <article class="fc-event-item">

                        <div class="fc-event-color ${type}"></div>

                        <div class="fc-event-content">

                            <strong>
                                ${this.escapeHTML(item.title)}
                            </strong>

                            <small>
                                ${this.escapeHTML(EVENT_TYPES[type])}
                                · ${this.escapeHTML(time)}
                            </small>

                            ${item.location ? `
                                <small>
                                    ${this.escapeHTML(item.location)}
                                </small>
                            ` : ""}

                            ${item.description ? `
                                <div class="fc-event-description">
                                    ${this.escapeHTML(item.description)}
                                </div>
                            ` : ""}

                        </div>

                        <div class="fc-event-actions">

                            <button
                                type="button"
                                data-fc-edit="${this.escapeHTML(item.id)}"
                                aria-label="Edit ${this.escapeHTML(item.title)}"
                            >
                                Edit
                            </button>

                            <button
                                type="button"
                                data-fc-delete="${this.escapeHTML(item.id)}"
                                aria-label="Delete ${this.escapeHTML(item.title)}"
                            >
                                Delete
                            </button>

                        </div>

                    </article>
                `;
            }).join("");
        },

        /* ====================================================
           UPCOMING EVENTS
        ==================================================== */

        renderUpcoming() {
            const container = document.getElementById("fc-upcoming-list");

            if (!container) return;

            const upcoming = this.getUpcomingEvents(8);

            if (!upcoming.length) {
                container.innerHTML = `
                    <div class="fc-empty">
                        No upcoming events. Add an event to get started.
                    </div>
                `;

                return;
            }

            container.innerHTML = upcoming.map(item => {
                const date = this.parseDate(item.date);
                const type = this.getEventType(item.type);

                return `
                    <article class="fc-upcoming-item">

                        <div class="fc-date-box">
                            <strong>${date.getDate()}</strong>
                            <small>
                                ${date.toLocaleDateString(undefined, {
                                    month: "short"
                                })}
                            </small>
                        </div>

                        <div class="fc-event-color ${type}"></div>

                        <div class="fc-upcoming-info">

                            <strong>
                                ${this.escapeHTML(item.title)}
                            </strong>

                            <small>
                                ${this.escapeHTML(EVENT_TYPES[type])}
                                · ${this.escapeHTML(
                                    item.startTime || "Time not set"
                                )}
                            </small>

                            <small>
                                ${this.escapeHTML(
                                    this.formatDate(item.date, {
                                        weekday: "short",
                                        year: "numeric"
                                    })
                                )}
                            </small>

                        </div>

                    </article>
                `;
            }).join("");
        },

        /* ====================================================
           MAIN RENDER
        ==================================================== */

        render() {
            this.renderCalendar();
            this.renderStats();
            this.renderSelectedDay();
            this.renderUpcoming();
        },

        /* ====================================================
           MODAL
        ==================================================== */

        openModal(item = null) {
            const modal = document.getElementById("fc-event-modal");
            const form = document.getElementById("fc-event-form");

            if (!modal || !form) return;

            this.previousFocus = document.activeElement;
            this.previousBodyOverflow = document.body.style.overflow;

            form.reset();

            this.editingId = item ? String(item.id) : null;

            const titleInput = document.getElementById("fc-title");
            const descriptionInput = document.getElementById("fc-description");
            const typeInput = document.getElementById("fc-type");
            const dateInput = document.getElementById("fc-date");
            const startInput = document.getElementById("fc-start-time");
            const endInput = document.getElementById("fc-end-time");
            const locationInput = document.getElementById("fc-location");

            document.getElementById("fc-modal-title").textContent =
                item ? "Edit Event" : "Create Event";

            document.getElementById("fc-save-event").textContent =
                item ? "Update Event" : "Save Event";

            dateInput.value = item
                ? item.date
                : (this.selectedDate || this.toDateKey(new Date()));

            if (item) {
                titleInput.value = item.title || "";
                descriptionInput.value = item.description || "";
                typeInput.value = this.getEventType(item.type);
                startInput.value = item.startTime || "";
                endInput.value = item.endTime || "";
                locationInput.value = item.location || "";
            }

            modal.hidden = false;
            document.body.style.overflow = "hidden";

            window.setTimeout(() => {
                titleInput.focus();
            }, 30);
        },

        closeModal() {
            const modal = document.getElementById("fc-event-modal");

            if (!modal || modal.hidden) return;

            modal.hidden = true;

            document.body.style.overflow = this.previousBodyOverflow;

            this.editingId = null;

            if (
                this.previousFocus &&
                typeof this.previousFocus.focus === "function" &&
                document.contains(this.previousFocus)
            ) {
                this.previousFocus.focus();
            }

            this.previousFocus = null;
        },

        trapModalFocus(event) {
            const modal = document.getElementById("fc-event-modal");

            if (!modal) return;

            const focusable = [
                ...modal.querySelectorAll(
                    'button:not([disabled]),' +
                    'input:not([disabled]),' +
                    'select:not([disabled]),' +
                    'textarea:not([disabled]),' +
                    '[tabindex]:not([tabindex="-1"])'
                )
            ].filter(element => element.offsetParent !== null);

            if (!focusable.length) return;

            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (
                event.shiftKey &&
                document.activeElement === first
            ) {
                event.preventDefault();
                last.focus();

            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {
                event.preventDefault();
                first.focus();
            }
        },

        /* ====================================================
           EVENT SAVE
        ==================================================== */

        saveEvent() {
            const title = document.getElementById("fc-title").value.trim();
            const date = document.getElementById("fc-date").value;

            const startTime = this.normalizeTime(
                document.getElementById("fc-start-time").value
            );

            const endTime = this.normalizeTime(
                document.getElementById("fc-end-time").value
            );

            if (!title) {
                this.notify("Please enter an event title.", "error");
                document.getElementById("fc-title").focus();
                return;
            }

            if (!this.parseDate(date)) {
                this.notify("Please select a valid date.", "error");
                document.getElementById("fc-date").focus();
                return;
            }

            if (
                document.getElementById("fc-start-time").value &&
                !startTime
            ) {
                this.notify("Please enter a valid start time.", "error");
                return;
            }

            if (
                document.getElementById("fc-end-time").value &&
                !endTime
            ) {
                this.notify("Please enter a valid end time.", "error");
                return;
            }

            if (startTime && endTime && endTime <= startTime) {
                this.notify(
                    "End time must be later than start time.",
                    "error"
                );

                document.getElementById("fc-end-time").focus();
                return;
            }

            const wasEditing = Boolean(this.editingId);
            const now = Date.now();

            const data = {
                title: title.slice(0, 100),

                description: document
                    .getElementById("fc-description")
                    .value.trim()
                    .slice(0, 1000),

                type: this.getEventType(
                    document.getElementById("fc-type").value
                ),

                date,
                startTime,
                endTime,

                location: document
                    .getElementById("fc-location")
                    .value.trim()
                    .slice(0, 150),

                updatedAt: now
            };

            const previousEvents = this.events.map(
                event => ({ ...event })
            );

            if (wasEditing) {
                const index = this.events.findIndex(
                    event => event.id === this.editingId
                );

                if (index === -1) {
                    this.notify(
                        "This event could not be found.",
                        "error"
                    );

                    return;
                }

                this.events[index] = {
                    ...this.events[index],
                    ...data
                };

            } else {
                this.events.push({
                    id: this.generateId(),
                    ...data,
                    createdAt: now
                });
            }

            if (!this.saveData()) {
                this.events = previousEvents;

                this.notify(
                    "Unable to save event. Please check available storage.",
                    "error"
                );

                return;
            }

            this.selectDate(date);

            this.closeModal();
            this.render();
            this.emitUpdate(wasEditing ? "updated" : "created");

            this.notify(
                wasEditing
                    ? "Event updated successfully."
                    : "Event created successfully.",
                "success"
            );
        },

        /* ====================================================
           EDIT EVENT
        ==================================================== */

        editEvent(id) {
            const item = this.getEventById(id);

            if (item) {
                this.openModal(item);
            }
        },

        /* ====================================================
           DELETE EVENT
        ==================================================== */

        deleteEvent(id) {
            const item = this.getEventById(id);

            if (!item) return;

            const confirmed = window.confirm(
                `Delete "${item.title}"?`
            );

            if (!confirmed) return;

            const previousEvents = this.events.map(
                event => ({ ...event })
            );

            this.events = this.events.filter(
                event => event.id !== String(id)
            );

            if (!this.saveData()) {
                this.events = previousEvents;

                this.notify(
                    "Unable to delete event.",
                    "error"
                );

                return;
            }

            this.render();
            this.emitUpdate("deleted");

            this.notify(
                "Event deleted successfully.",
                "success"
            );
        },

        /* ====================================================
           DASHBOARD SYNCHRONIZATION
        ==================================================== */

        emitUpdate(action) {
            const detail = {
                source: "calendar",
                action,
                events: this.events.length,
                timestamp: Date.now()
            };

            document.dispatchEvent(
                new CustomEvent("focusly:calendar-updated", {
                    detail
                })
            );

            document.dispatchEvent(
                new CustomEvent("focusly:data-changed", {
                    detail
                })
            );

            document.dispatchEvent(
                new CustomEvent("focusly:calendar-changed", {
                    detail
                })
            );
        },

        /* ====================================================
           NOTIFICATIONS
        ==================================================== */

        notify(message, type = "info") {
            if (
                window.FocuslyApp &&
                typeof window.FocuslyApp.showToast === "function"
            ) {
                window.FocuslyApp.showToast(message, type);
                return;
            }

            document.dispatchEvent(
                new CustomEvent("focusly:toast", {
                    detail: {
                        message,
                        type
                    }
                })
            );
        },

        /* ====================================================
           REFRESH
        ==================================================== */

        refresh() {
            if (!this.initialized) {
                return this.init();
            }

            this.loadData();

            if (!this.parseDate(this.selectedDate)) {
                this.selectedDate = this.toDateKey(new Date());
            }

            this.render();

            return true;
        },

        /* ====================================================
           PUBLIC DATA ACCESS
        ==================================================== */

        getEvents() {
            return this.events.map(event => ({ ...event }));
        },

        getEventsCount() {
            return this.events.length;
        },

        getEventsForToday() {
            return this.getEventsForDate(
                this.toDateKey(new Date())
            );
        },

        getUpcomingCount() {
            const today = this.toDateKey(new Date());

            return this.events.filter(
                event => event.date >= today
            ).length;
        }

    };

    /* ========================================================
       PUBLIC API
    ======================================================== */

    window.FocuslyCalendar = Calendar;

    /* ========================================================
       AUTO INITIALIZATION
    ======================================================== */

    function initializeCalendar() {
        if (Calendar.init()) {
            return;
        }

        let attempts = 0;

        const retry = window.setInterval(() => {
            attempts++;

            if (Calendar.init() || attempts >= 10) {
                window.clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeCalendar,
            { once: true }
        );
    } else {
        initializeCalendar();
    }

    /* ========================================================
       PAGE NAVIGATION REFRESH
    ======================================================== */

    document.addEventListener("focusly:page-changed", event => {
        if (
            event.detail &&
            event.detail.page === "calendar"
        ) {
            Calendar.refresh();
        }
    });

})();