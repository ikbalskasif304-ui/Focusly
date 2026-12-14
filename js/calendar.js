/* ============================================================
   FOCUSLY — CALENDAR & PLANNER MODULE
   File: js/calendar.js
   Storage: FocuslyStorage (LocalStorage)
   ============================================================ */

(function () {
    "use strict";

    const FocuslyCalendar = {
        events: [],
        currentDate: new Date(),
        selectedDate: null,
        editingId: null,
        initialized: false,

        eventTypes: {
            study: "Study Session",
            exam: "Exam",
            assignment: "Assignment",
            revision: "Revision",
            personal: "Personal"
        },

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
            const data = FocuslyStorage.get("calendarEvents");
            this.events = Array.isArray(data) ? data : [];
        },

        saveData() {
            return FocuslyStorage.set("calendarEvents", this.events);
        },

        generateId() {
            return "event_" +
                Date.now() +
                "_" +
                Math.random().toString(36).slice(2, 8);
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

        toDateKey(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");

            return `${year}-${month}-${day}`;
        },

        parseDate(value) {
            if (!value) return null;

            const parts = value.split("-").map(Number);

            if (parts.length !== 3 || parts.some(Number.isNaN)) {
                return null;
            }

            return new Date(parts[0], parts[1] - 1, parts[2]);
        },

        formatDate(value, options = {}) {
            const date = this.parseDate(value);

            if (!date) return "Unknown date";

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

                        <button class="fc-primary-btn" id="fc-add-event">
                            ＋ Add Event
                        </button>
                    </header>

                    <div class="fc-summary">

                        <div class="fc-summary-card">
                            <span>📅</span>
                            <div>
                                <strong id="fc-total-events">0</strong>
                                <small>Total Events</small>
                            </div>
                        </div>

                        <div class="fc-summary-card">
                            <span>📌</span>
                            <div>
                                <strong id="fc-today-events">0</strong>
                                <small>Today's Events</small>
                            </div>
                        </div>

                        <div class="fc-summary-card">
                            <span>⏰</span>
                            <div>
                                <strong id="fc-upcoming-events">0</strong>
                                <small>Upcoming</small>
                            </div>
                        </div>

                    </div>

                    <div class="fc-main-grid">

                        <div class="fc-calendar-panel">

                            <div class="fc-calendar-header">
                                <button id="fc-prev-month"
                                    aria-label="Previous month">‹</button>

                                <h3 id="fc-month-title"></h3>

                                <button id="fc-next-month"
                                    aria-label="Next month">›</button>
                            </div>

                            <div class="fc-calendar-controls">
                                <button id="fc-today-button">Today</button>
                            </div>

                            <div class="fc-weekdays">
                                <span>Sun</span>
                                <span>Mon</span>
                                <span>Tue</span>
                                <span>Wed</span>
                                <span>Thu</span>
                                <span>Fri</span>
                                <span>Sat</span>
                            </div>

                            <div id="fc-calendar-grid"
                                class="fc-calendar-grid"></div>

                            <div class="fc-legend">
                                <span><i class="fc-dot study"></i> Study</span>
                                <span><i class="fc-dot exam"></i> Exam</span>
                                <span><i class="fc-dot assignment"></i> Assignment</span>
                                <span><i class="fc-dot revision"></i> Revision</span>
                                <span><i class="fc-dot personal"></i> Personal</span>
                            </div>

                        </div>

                        <aside class="fc-agenda-panel">

                            <div class="fc-agenda-heading">
                                <div>
                                    <span class="fc-eyebrow">YOUR SCHEDULE</span>
                                    <h3 id="fc-selected-date">Select a date</h3>
                                </div>
                            </div>

                            <div id="fc-day-events"></div>

                        </aside>

                    </div>

                    <div class="fc-upcoming-panel">
                        <div class="fc-section-heading">
                            <div>
                                <span class="fc-eyebrow">COMING UP</span>
                                <h3>Upcoming Events</h3>
                            </div>
                        </div>

                        <div id="fc-upcoming-list"></div>
                    </div>

                    <div class="fc-modal" id="fc-event-modal" hidden>

                        <div class="fc-modal-backdrop"
                            data-fc-close></div>

                        <div class="fc-modal-content"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fc-modal-title">

                            <div class="fc-modal-header">
                                <div>
                                    <span class="fc-eyebrow">CALENDAR EVENT</span>
                                    <h3 id="fc-modal-title">Create Event</h3>
                                </div>

                                <button type="button"
                                    class="fc-close"
                                    data-fc-close>×</button>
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
                                        <input type="date" id="fc-date" required>
                                    </label>

                                </div>

                                <div class="fc-form-row">

                                    <label>
                                        Start Time
                                        <input type="time" id="fc-start-time">
                                    </label>

                                    <label>
                                        End Time
                                        <input type="time" id="fc-end-time">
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
                                    <button type="button"
                                        class="fc-secondary-btn"
                                        data-fc-close>Cancel</button>

                                    <button type="submit"
                                        class="fc-primary-btn"
                                        id="fc-save-event">Save Event</button>
                                </div>

                            </form>

                        </div>

                    </div>

                </section>
            `;

            this.injectStyles();
        },

        injectStyles() {
            if (document.getElementById("focusly-calendar-styles")) return;

            const style = document.createElement("style");

            style.id = "focusly-calendar-styles";

            style.textContent = `
                .fc-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .fc-heading {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 15px;
                    margin-bottom: 23px;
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
                    font-size: clamp(22px, 3vw, 30px);
                }

                .fc-heading p {
                    margin: 0;
                    font-size: 13px;
                    color: var(--text-muted, #8490a3);
                }

                .fc-primary-btn,
                .fc-secondary-btn {
                    padding: 11px 16px;
                    border: 0;
                    border-radius: 10px;
                    font-size: 13px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fc-primary-btn {
                    background: #5146e5;
                    color: white;
                }

                .fc-secondary-btn {
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                }

                .fc-summary {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 13px;
                    margin-bottom: 18px;
                }

                .fc-summary-card {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 16px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fc-summary-card > span {
                    font-size: 23px;
                }

                .fc-summary-card strong,
                .fc-summary-card small {
                    display: block;
                }

                .fc-summary-card strong {
                    font-size: 21px;
                }

                .fc-summary-card small {
                    margin-top: 3px;
                    font-size: 11px;
                    color: var(--text-muted, #8490a3);
                }

                .fc-main-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1.6fr) minmax(260px, 1fr);
                    gap: 16px;
                    align-items: start;
                }

                .fc-calendar-panel,
                .fc-agenda-panel,
                .fc-upcoming-panel {
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 16px;
                    padding: 18px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fc-calendar-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .fc-calendar-header h3 {
                    font-size: 17px;
                    margin: 0;
                }

                .fc-calendar-header button {
                    width: 34px;
                    height: 34px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 23px;
                    cursor: pointer;
                }

                .fc-calendar-controls {
                    display: flex;
                    justify-content: flex-end;
                    margin: 12px 0;
                }

                .fc-calendar-controls button {
                    padding: 7px 13px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 8px;
                    background: transparent;
                    color: inherit;
                    font-size: 11px;
                    cursor: pointer;
                }

                .fc-weekdays,
                .fc-calendar-grid {
                    display: grid;
                    grid-template-columns: repeat(7, minmax(0, 1fr));
                }

                .fc-weekdays span {
                    padding: 10px 2px;
                    text-align: center;
                    font-size: 10px;
                    font-weight: 750;
                    color: var(--text-muted, #8490a3);
                }

                .fc-day {
                    min-height: 72px;
                    padding: 7px 4px;
                    border: 1px solid transparent;
                    border-radius: 9px;
                    background: transparent;
                    color: inherit;
                    text-align: center;
                    cursor: pointer;
                    transition: background .2s, border-color .2s;
                }

                .fc-day:hover {
                    background: var(--bg-secondary, #f0f1f7);
                }

                .fc-day-number {
                    display: block;
                    font-size: 12px;
                    font-weight: 650;
                }

                .fc-day.muted {
                    opacity: .3;
                }

                .fc-day.today .fc-day-number {
                    display: inline-grid;
                    place-items: center;
                    width: 25px;
                    height: 25px;
                    border-radius: 50%;
                    background: #5146e5;
                    color: white;
                }

                .fc-day.selected {
                    border-color: #5146e5;
                    background: rgba(81, 70, 229, .08);
                }

                .fc-day-dots {
                    display: flex;
                    justify-content: center;
                    flex-wrap: wrap;
                    gap: 3px;
                    margin-top: 7px;
                }

                .fc-day-dots i,
                .fc-dot {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    display: inline-block;
                }

                .fc-dot.study,
                .fc-day-dots .study {
                    background: #5146e5;
                }

                .fc-dot.exam,
                .fc-day-dots .exam {
                    background: #ed6565;
                }

                .fc-dot.assignment,
                .fc-day-dots .assignment {
                    background: #e9a43d;
                }

                .fc-dot.revision,
                .fc-day-dots .revision {
                    background: #27b7a5;
                }

                .fc-dot.personal,
                .fc-day-dots .personal {
                    background: #a16de0;
                }

                .fc-legend {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 10px;
                    margin-top: 17px;
                    padding-top: 14px;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fc-legend span {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                    font-size: 10px;
                    color: var(--text-muted, #8490a3);
                }

                .fc-agenda-heading h3,
                .fc-section-heading h3 {
                    margin: 0;
                    font-size: 17px;
                }

                .fc-agenda-heading {
                    margin-bottom: 16px;
                }

                .fc-event-item {
                    display: flex;
                    gap: 10px;
                    padding: 12px 0;
                    border-bottom: 1px solid var(--border-color, #e7e9f1);
                }

                .fc-event-item:last-child {
                    border-bottom: 0;
                }

                .fc-event-color {
                    width: 4px;
                    flex-shrink: 0;
                    border-radius: 5px;
                    background: #5146e5;
                }

                .fc-event-color.exam { background: #ed6565; }
                .fc-event-color.assignment { background: #e9a43d; }
                .fc-event-color.revision { background: #27b7a5; }
                .fc-event-color.personal { background: #a16de0; }

                .fc-event-content {
                    flex: 1;
                    min-width: 0;
                }

                .fc-event-content strong {
                    display: block;
                    font-size: 12px;
                    overflow-wrap: anywhere;
                }

                .fc-event-content small {
                    display: block;
                    margin-top: 5px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fc-event-actions {
                    display: flex;
                    gap: 5px;
                    align-items: flex-start;
                }

                .fc-event-actions button {
                    border: 0;
                    border-radius: 6px;
                    padding: 5px 7px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 10px;
                    cursor: pointer;
                }

                .fc-empty {
                    padding: 28px 10px;
                    text-align: center;
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                }

                .fc-upcoming-panel {
                    margin-top: 17px;
                }

                .fc-section-heading {
                    margin-bottom: 13px;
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
                    min-width: 47px;
                    padding: 8px 5px;
                    border-radius: 9px;
                    text-align: center;
                    background: var(--bg-secondary, #f0f1f7);
                }

                .fc-date-box strong {
                    display: block;
                    font-size: 17px;
                }

                .fc-date-box small {
                    display: block;
                    font-size: 9px;
                    color: var(--text-muted, #8490a3);
                }

                .fc-upcoming-info {
                    flex: 1;
                    min-width: 0;
                }

                .fc-upcoming-info strong {
                    display: block;
                    font-size: 12px;
                    overflow-wrap: anywhere;
                }

                .fc-upcoming-info small {
                    display: block;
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
                    padding: 15px;
                }

                .fc-modal-backdrop {
                    position: absolute;
                    inset: 0;
                    background: rgba(15, 20, 40, .58);
                    backdrop-filter: blur(4px);
                }

                .fc-modal-content {
                    position: relative;
                    width: min(100%, 530px);
                    max-height: 90vh;
                    overflow-y: auto;
                    padding: 23px;
                    border-radius: 18px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-primary, #243047);
                    box-shadow: 0 20px 70px rgba(0,0,0,.2);
                }

                .fc-modal-header {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 20px;
                }

                .fc-modal-header h3 {
                    margin: 0;
                    font-size: 20px;
                }

                .fc-close {
                    width: 34px;
                    height: 34px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 22px;
                    cursor: pointer;
                }

                .fc-modal form {
                    display: grid;
                    gap: 14px;
                }

                .fc-modal label {
                    display: grid;
                    gap: 7px;
                    font-size: 12px;
                    font-weight: 700;
                }

                .fc-modal input,
                .fc-modal textarea,
                .fc-modal select {
                    width: 100%;
                    min-width: 0;
                    box-sizing: border-box;
                    padding: 11px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: inherit;
                    font: inherit;
                    font-size: 13px;
                }

                .fc-modal textarea {
                    resize: vertical;
                }

                .fc-form-row {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 12px;
                }

                .fc-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 9px;
                    margin-top: 8px;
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

                    .fc-summary {
                        gap: 8px;
                    }

                    .fc-summary-card {
                        padding: 11px;
                        gap: 7px;
                    }

                    .fc-summary-card > span {
                        font-size: 18px;
                    }

                    .fc-summary-card strong {
                        font-size: 17px;
                    }

                    .fc-summary-card small {
                        font-size: 9px;
                    }

                    .fc-calendar-panel,
                    .fc-agenda-panel,
                    .fc-upcoming-panel {
                        padding: 12px;
                    }

                    .fc-day {
                        min-height: 55px;
                        padding: 5px 1px;
                    }

                    .fc-day-number {
                        font-size: 11px;
                    }

                    .fc-legend {
                        gap: 8px;
                    }

                    .fc-legend span {
                        font-size: 9px;
                    }

                    .fc-form-row {
                        grid-template-columns: 1fr;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        bindEvents() {
            const container = document.getElementById("calendar-container");

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            container.addEventListener("click", event => {
                if (event.target.closest("#fc-prev-month")) {
                    this.changeMonth(-1);
                    return;
                }

                if (event.target.closest("#fc-next-month")) {
                    this.changeMonth(1);
                    return;
                }

                if (event.target.closest("#fc-today-button")) {
                    this.currentDate = new Date();
                    this.selectDate(this.toDateKey(new Date()));
                    this.render();
                    return;
                }

                if (event.target.closest("#fc-add-event")) {
                    this.openModal();
                    return;
                }

                if (event.target.closest("[data-fc-close]")) {
                    this.closeModal();
                    return;
                }

                const dayButton = event.target.closest("[data-fc-date]");

                if (dayButton) {
                    this.selectDate(dayButton.dataset.fcDate);
                    this.render();
                    return;
                }

                const editButton = event.target.closest("[data-fc-edit]");

                if (editButton) {
                    this.editEvent(editButton.dataset.fcEdit);
                    return;
                }

                const deleteButton = event.target.closest("[data-fc-delete]");

                if (deleteButton) {
                    this.deleteEvent(deleteButton.dataset.fcDelete);
                }
            });

            container.addEventListener("submit", event => {
                if (event.target.id === "fc-event-form") {
                    event.preventDefault();
                    this.saveEvent();
                }
            });
        },

        changeMonth(amount) {
            this.currentDate = new Date(
                this.currentDate.getFullYear(),
                this.currentDate.getMonth() + amount,
                1
            );

            this.render();
        },

        selectDate(dateKey) {
            this.selectedDate = dateKey;
        },

        getEventsForDate(dateKey) {
            return this.events
                .filter(item => item.date === dateKey)
                .sort((a, b) =>
                    (a.startTime || "").localeCompare(b.startTime || "")
                );
        },

        getEventsForMonth(year, month) {
            return this.events.filter(event => {
                const date = this.parseDate(event.date);

                return date &&
                    date.getFullYear() === year &&
                    date.getMonth() === month;
            });
        },

        renderCalendar() {
            const grid = document.getElementById("fc-calendar-grid");
            if (!grid) return;

            const year = this.currentDate.getFullYear();
            const month = this.currentDate.getMonth();

            document.getElementById("fc-month-title").textContent =
                this.getMonthName(this.currentDate);

            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const daysInPreviousMonth = new Date(year, month, 0).getDate();

            const todayKey = this.toDateKey(new Date());

            let html = "";

            for (let index = 0; index < 42; index++) {
                let day;
                let date;

                if (index < firstDay) {
                    day = daysInPreviousMonth - firstDay + index + 1;
                    date = new Date(year, month - 1, day);
                } else if (index >= firstDay + daysInMonth) {
                    day = index - firstDay - daysInMonth + 1;
                    date = new Date(year, month + 1, day);
                } else {
                    day = index - firstDay + 1;
                    date = new Date(year, month, day);
                }

                const dateKey = this.toDateKey(date);
                const isCurrentMonth = date.getMonth() === month;
                const isToday = dateKey === todayKey;
                const isSelected = dateKey === this.selectedDate;

                const dayEvents = this.getEventsForDate(dateKey);

                const dots = [...new Set(
                    dayEvents.map(item => item.type || "study")
                )].slice(0, 4);

                html += `
                    <button
                        type="button"
                        class="fc-day
                            ${!isCurrentMonth ? "muted" : ""}
                            ${isToday ? "today" : ""}
                            ${isSelected ? "selected" : ""}"
                        data-fc-date="${dateKey}"
                        aria-label="${this.formatDate(dateKey)}"
                        aria-pressed="${isSelected}"
                    >
                        <span class="fc-day-number">${day}</span>

                        <span class="fc-day-dots">
                            ${dots.map(type =>
                                `<i class="${this.escapeHTML(type)}"></i>`
                            ).join("")}
                        </span>
                    </button>
                `;
            }

            grid.innerHTML = html;
        },

        renderStats() {
            const today = this.toDateKey(new Date());

            const total = this.events.length;

            const todayCount = this.events.filter(
                item => item.date === today
            ).length;

            const upcoming = this.events.filter(
                item => item.date >= today
            ).length;

            document.getElementById("fc-total-events").textContent = total;
            document.getElementById("fc-today-events").textContent = todayCount;
            document.getElementById("fc-upcoming-events").textContent = upcoming;
        },

        renderSelectedDay() {
            const heading = document.getElementById("fc-selected-date");
            const list = document.getElementById("fc-day-events");

            if (!heading || !list) return;

            if (!this.selectedDate) {
                this.selectedDate = this.toDateKey(new Date());
            }

            heading.textContent = this.formatDate(this.selectedDate, {
                weekday: "short",
                month: "short",
                day: "numeric"
            });

            const events = this.getEventsForDate(this.selectedDate);

            if (!events.length) {
                list.innerHTML = `
                    <div class="fc-empty">
                        No events scheduled for this day.
                    </div>
                `;
                return;
            }

            list.innerHTML = events.map(item => {
                const type = this.eventTypes[item.type]
                    ? item.type
                    : "study";

                const time = item.startTime
                    ? item.startTime + (item.endTime ? " – " + item.endTime : "")
                    : "Time not set";

                return `
                    <div class="fc-event-item">

                        <div class="fc-event-color ${type}"></div>

                        <div class="fc-event-content">
                            <strong>${this.escapeHTML(item.title)}</strong>

                            <small>
                                ${this.escapeHTML(this.eventTypes[type])}
                                · ${this.escapeHTML(time)}
                            </small>

                            ${item.location ? `
                                <small>${this.escapeHTML(item.location)}</small>
                            ` : ""}
                        </div>

                        <div class="fc-event-actions">
                            <button type="button"
                                data-fc-edit="${this.escapeHTML(item.id)}">
                                Edit
                            </button>

                            <button type="button"
                                data-fc-delete="${this.escapeHTML(item.id)}">
                                Delete
                            </button>
                        </div>

                    </div>
                `;
            }).join("");
        },

        renderUpcoming() {
            const container = document.getElementById("fc-upcoming-list");

            if (!container) return;

            const today = this.toDateKey(new Date());

            const upcoming = this.events
                .filter(item => item.date >= today)
                .sort((a, b) => {
                    const dateCompare = a.date.localeCompare(b.date);

                    if (dateCompare !== 0) return dateCompare;

                    return (a.startTime || "").localeCompare(b.startTime || "");
                })
                .slice(0, 8);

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
                const type = this.eventTypes[item.type]
                    ? item.type
                    : "study";

                return `
                    <div class="fc-upcoming-item">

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
                            <strong>${this.escapeHTML(item.title)}</strong>

                            <small>
                                ${this.escapeHTML(this.eventTypes[type])}
                                · ${this.escapeHTML(item.startTime || "Time not set")}
                            </small>
                        </div>

                    </div>
                `;
            }).join("");
        },

        render() {
            this.renderCalendar();
            this.renderStats();
            this.renderSelectedDay();
            this.renderUpcoming();
        },

        openModal(item = null) {
            const modal = document.getElementById("fc-event-modal");
            const form = document.getElementById("fc-event-form");

            if (!modal || !form) return;

            form.reset();

            this.editingId = item ? item.id : null;

            document.getElementById("fc-modal-title").textContent =
                item ? "Edit Event" : "Create Event";

            document.getElementById("fc-save-event").textContent =
                item ? "Update Event" : "Save Event";

            document.getElementById("fc-date").value =
                item ? item.date : (this.selectedDate || this.toDateKey(new Date()));

            if (item) {
                document.getElementById("fc-title").value = item.title || "";
                document.getElementById("fc-description").value =
                    item.description || "";
                document.getElementById("fc-type").value =
                    item.type || "study";
                document.getElementById("fc-start-time").value =
                    item.startTime || "";
                document.getElementById("fc-end-time").value =
                    item.endTime || "";
                document.getElementById("fc-location").value =
                    item.location || "";
            }

            modal.hidden = false;
            document.body.style.overflow = "hidden";

            document.getElementById("fc-title").focus();
        },

        closeModal() {
            const modal = document.getElementById("fc-event-modal");

            if (modal) modal.hidden = true;

            document.body.style.overflow = "";
            this.editingId = null;
        },

        saveEvent() {
            const title = document.getElementById("fc-title").value.trim();
            const date = document.getElementById("fc-date").value;
            const startTime = document.getElementById("fc-start-time").value;
            const endTime = document.getElementById("fc-end-time").value;

            if (!title || !date) {
                this.notify("Please enter an event title and date.", "error");
                return;
            }

            if (startTime && endTime && endTime <= startTime) {
                this.notify("End time must be later than start time.", "error");
                return;
            }

            const now = Date.now();

            const data = {
                title,
                description: document.getElementById("fc-description").value.trim(),
                type: document.getElementById("fc-type").value,
                date,
                startTime,
                endTime,
                location: document.getElementById("fc-location").value.trim(),
                updatedAt: now
            };

            const previousEvents = [...this.events];

            if (this.editingId) {
                const index = this.events.findIndex(
                    item => item.id === this.editingId
                );

                if (index === -1) return;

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

            if (this.saveData() === false) {
                this.events = previousEvents;
                this.notify("Unable to save event. Storage may be full.", "error");
                return;
            }

            this.selectedDate = date;

            this.closeModal();
            this.render();

            this.notify(
                this.editingId
                    ? "Event updated successfully."
                    : "Event created successfully.",
                "success"
            );
        },

        editEvent(id) {
            const item = this.events.find(event => event.id === id);

            if (item) this.openModal(item);
        },

        deleteEvent(id) {
            const item = this.events.find(event => event.id === id);

            if (!item) return;

            if (!window.confirm(`Delete "${item.title}"?`)) return;

            const previousEvents = [...this.events];

            this.events = this.events.filter(event => event.id !== id);

            if (this.saveData() === false) {
                this.events = previousEvents;
                this.notify("Unable to delete event.", "error");
                return;
            }

            this.render();
            this.notify("Event deleted.", "success");
        },

        notify(message, type = "info") {
            if (window.FocuslyApp &&
                typeof FocuslyApp.showToast === "function") {
                FocuslyApp.showToast(message, type);
                return;
            }

            document.dispatchEvent(new CustomEvent("focusly:toast", {
                detail: { message, type }
            }));
        },

        refresh() {
            if (!this.initialized) return this.init();

            this.loadData();
            this.render();
        }
    };

    window.FocuslyCalendar = FocuslyCalendar;

    function initializeCalendar() {
        if (FocuslyCalendar.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (FocuslyCalendar.init() || attempts >= 10) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initializeCalendar);
    } else {
        initializeCalendar();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (event.detail && event.detail.page === "calendar") {
            FocuslyCalendar.refresh();
        }
    });

})();