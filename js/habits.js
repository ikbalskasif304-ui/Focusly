/* =========================================================
   FOCUSLY - HABIT TRACKER
   File: js/habits.js
   Storage: LocalStorage through FocuslyStorage
========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "habits";

    const state = {
        habits: [],
        filter: "all",
        search: "",
        editingId: null
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const uid = () =>
        "habit_" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function dateKey(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function parseDate(value) {
        const parts = String(value).split("-").map(Number);

        if (parts.length !== 3 || parts.some(Number.isNaN)) {
            return null;
        }

        const date = new Date(parts[0], parts[1] - 1, parts[2]);
        date.setHours(0, 0, 0, 0);

        return Number.isNaN(date.getTime()) ? null : date;
    }

    function getToday() {
        return dateKey(new Date());
    }

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof FocuslyApp.showToast === "function"
        ) {
            FocuslyApp.showToast(message, type);
        } else {
            console.log(message);
        }
    }

    /* -----------------------------------------------------
       STORAGE
    ----------------------------------------------------- */

    function loadHabits() {
        try {
            const saved = FocuslyStorage.get(STORAGE_KEY);

            state.habits = Array.isArray(saved)
                ? saved.map(normalizeHabit)
                : [];

        } catch (error) {
            console.error("Habit loading error:", error);
            state.habits = [];
        }
    }

    function saveHabits() {
        try {
            FocuslyStorage.set(STORAGE_KEY, state.habits);
            return true;

        } catch (error) {
            console.error("Habit saving error:", error);
            notify("Unable to save habit data.", "error");
            return false;
        }
    }

    function normalizeHabit(habit) {
        const completedDates = Array.isArray(habit.completedDates)
            ? [...new Set(habit.completedDates)]
            : [];

        return {
            ...habit,
            id: habit.id || uid(),
            name: String(habit.name || "Untitled Habit"),
            description: String(habit.description || ""),
            category: String(habit.category || "Personal"),
            frequency: habit.frequency || "daily",
            targetDays: Array.isArray(habit.targetDays)
                ? habit.targetDays
                : [0, 1, 2, 3, 4, 5, 6],
            color: habit.color || "#5146E5",
            icon: habit.icon || "✨",
            createdAt: habit.createdAt || new Date().toISOString(),
            completedDates
        };
    }

    /* -----------------------------------------------------
       HABIT FREQUENCY
    ----------------------------------------------------- */

    function isScheduled(habit, date) {
        if (!habit || !date) return false;

        const day = date.getDay();

        if (habit.frequency === "daily") {
            return true;
        }

        if (habit.frequency === "weekdays") {
            return day >= 1 && day <= 5;
        }

        if (habit.frequency === "weekends") {
            return day === 0 || day === 6;
        }

        if (habit.frequency === "weekly") {
            return Array.isArray(habit.targetDays) &&
                habit.targetDays.includes(day);
        }

        return true;
    }

    function isCompleted(habit, date = getToday()) {
        return habit.completedDates.includes(date);
    }

    function getScheduledDates(habit, startDate, endDate) {
        const dates = [];
        const cursor = new Date(startDate);

        while (cursor <= endDate) {
            if (isScheduled(habit, cursor)) {
                dates.push(dateKey(cursor));
            }

            cursor.setDate(cursor.getDate() + 1);
        }

        return dates;
    }

    /* -----------------------------------------------------
       STREAK CALCULATION
    ----------------------------------------------------- */

    function getCurrentStreak(habit) {
        const dates = new Set(habit.completedDates);

        let cursor = new Date();
        cursor.setHours(0, 0, 0, 0);

        if (!dates.has(dateKey(cursor))) {
            cursor.setDate(cursor.getDate() - 1);
        }

        let streak = 0;

        for (let i = 0; i < 3650; i++) {
            if (!isScheduled(habit, cursor)) {
                cursor.setDate(cursor.getDate() - 1);
                continue;
            }

            if (dates.has(dateKey(cursor))) {
                streak++;
                cursor.setDate(cursor.getDate() - 1);
            } else {
                break;
            }
        }

        return streak;
    }

    function getBestStreak(habit) {
        const dates = [...new Set(habit.completedDates)]
            .map(parseDate)
            .filter(Boolean)
            .sort((a, b) => a - b);

        if (!dates.length) return 0;

        let best = 0;
        let current = 0;
        let previous = null;

        dates.forEach(date => {
            if (!isScheduled(habit, date)) return;

            if (!previous) {
                current = 1;
            } else {
                const cursor = new Date(previous);
                cursor.setDate(cursor.getDate() + 1);

                while (cursor < date && !isScheduled(habit, cursor)) {
                    cursor.setDate(cursor.getDate() + 1);
                }

                if (
                    dateKey(cursor) === dateKey(date) &&
                    (date - cursor) === 0
                ) {
                    current++;
                } else {
                    current = 1;
                }
            }

            previous = date;
            best = Math.max(best, current);
        });

        return best;
    }

    /* -----------------------------------------------------
       STATISTICS
    ----------------------------------------------------- */

    function getWeeklyStats(habit) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const start = new Date(today);
        const day = start.getDay();

        start.setDate(start.getDate() - ((day + 6) % 7));

        const end = new Date(start);
        end.setDate(end.getDate() + 6);

        const scheduled = getScheduledDates(habit, start, end);

        const completed = scheduled.filter(date =>
            isCompleted(habit, date)
        );

        return {
            total: scheduled.length,
            completed: completed.length,
            percentage: scheduled.length
                ? Math.round(
                    completed.length / scheduled.length * 100
                )
                : 0
        };
    }

    function getStats() {
        const today = getToday();

        const active = state.habits.filter(habit =>
            !habit.archived
        );

        const completedToday = active.filter(habit =>
            isScheduled(habit, new Date()) &&
            isCompleted(habit, today)
        ).length;

        const scheduledToday = active.filter(habit =>
            isScheduled(habit, new Date())
        ).length;

        const streaks = active.map(getCurrentStreak);

        const totalStreak = streaks.reduce(
            (sum, value) => sum + value,
            0
        );

        const averageStreak = active.length
            ? Math.round(totalStreak / active.length)
            : 0;

        return {
            total: active.length,
            completedToday,
            scheduledToday,
            remaining: Math.max(
                0,
                scheduledToday - completedToday
            ),
            percentage: scheduledToday
                ? Math.round(
                    completedToday / scheduledToday * 100
                )
                : 0,
            averageStreak
        };
    }

    /* -----------------------------------------------------
       FILTERING
    ----------------------------------------------------- */

    function getFilteredHabits() {
        let habits = state.habits.filter(habit =>
            !habit.archived
        );

        if (state.filter === "completed") {
            habits = habits.filter(habit =>
                isCompleted(habit)
            );
        }

        if (state.filter === "pending") {
            habits = habits.filter(habit =>
                isScheduled(habit, new Date()) &&
                !isCompleted(habit)
            );
        }

        if (state.filter === "daily") {
            habits = habits.filter(habit =>
                habit.frequency === "daily"
            );
        }

        if (state.search.trim()) {
            const query = state.search.toLowerCase();

            habits = habits.filter(habit =>
                `${habit.name} ${habit.description} ${habit.category}`
                    .toLowerCase()
                    .includes(query)
            );
        }

        return habits;
    }

    /* -----------------------------------------------------
       INTERFACE
    ----------------------------------------------------- */

    function createInterface() {
        const page = $("#page-habits");

        if (!page) return false;

        let container = $("#habits-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "habits-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <div class="habit-app">

                <style>
                    .habit-app {
                        --hb-primary: #5146E5;
                        --hb-secondary: #27B7A5;
                        --hb-card: var(--bg-card, #FFFFFF);
                        --hb-bg: var(--bg-primary, #F5F6FA);
                        --hb-text: var(--text-primary, #20243A);
                        --hb-muted: var(--text-muted, #777E91);
                        color: var(--hb-text);
                        padding: 8px 0 35px;
                    }

                    .habit-app * {
                        box-sizing: border-box;
                    }

                    .hb-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        flex-wrap: wrap;
                        gap: 15px;
                        margin-bottom: 22px;
                    }

                    .hb-header h2 {
                        margin: 0 0 6px;
                        font-size: 25px;
                        font-weight: 800;
                    }

                    .hb-header p {
                        margin: 0;
                        color: var(--hb-muted);
                        font-size: 13px;
                    }

                    .hb-btn {
                        border: 0;
                        border-radius: 11px;
                        padding: 11px 16px;
                        font-size: 12px;
                        font-weight: 700;
                        cursor: pointer;
                        transition: .2s;
                    }

                    .hb-btn:hover {
                        transform: translateY(-2px);
                    }

                    .hb-primary {
                        background: var(--hb-primary);
                        color: white;
                    }

                    .hb-light {
                        background: var(--hb-bg);
                        color: var(--hb-text);
                    }

                    .hb-stats {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 12px;
                        margin-bottom: 20px;
                    }

                    .hb-stat {
                        background: var(--hb-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 16px;
                        padding: 17px;
                    }

                    .hb-stat span {
                        color: var(--hb-muted);
                        font-size: 12px;
                    }

                    .hb-stat strong {
                        display: block;
                        margin-top: 9px;
                        font-size: 25px;
                    }

                    .hb-progress-panel {
                        background: var(--hb-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 17px;
                        padding: 19px;
                        margin-bottom: 20px;
                    }

                    .hb-progress-top {
                        display: flex;
                        justify-content: space-between;
                        gap: 10px;
                        margin-bottom: 12px;
                    }

                    .hb-progress-track {
                        height: 10px;
                        background: var(--hb-bg);
                        border-radius: 20px;
                        overflow: hidden;
                    }

                    .hb-progress-fill {
                        height: 100%;
                        background: linear-gradient(
                            90deg,
                            var(--hb-primary),
                            var(--hb-secondary)
                        );
                        border-radius: 20px;
                        transition: width .3s;
                    }

                    .hb-toolbar {
                        display: flex;
                        gap: 10px;
                        flex-wrap: wrap;
                        margin-bottom: 16px;
                    }

                    .hb-input,
                    .hb-select,
                    .hb-textarea {
                        width: 100%;
                        padding: 12px;
                        border: 1px solid var(--border-color, #DDD);
                        border-radius: 11px;
                        background: var(--hb-card);
                        color: var(--hb-text);
                        font: inherit;
                        outline: none;
                    }

                    .hb-search {
                        flex: 1;
                        min-width: 180px;
                    }

                    .hb-filter {
                        width: 160px;
                    }

                    .hb-tabs {
                        display: flex;
                        gap: 8px;
                        overflow-x: auto;
                        margin-bottom: 17px;
                        padding-bottom: 5px;
                    }

                    .hb-tab {
                        white-space: nowrap;
                        border: 1px solid var(--border-color, #DDD);
                        background: var(--hb-card);
                        color: var(--hb-text);
                        border-radius: 20px;
                        padding: 9px 14px;
                        font-size: 11px;
                        cursor: pointer;
                    }

                    .hb-tab.active {
                        background: var(--hb-primary);
                        color: white;
                        border-color: var(--hb-primary);
                    }

                    .hb-list {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 13px;
                    }

                    .hb-card {
                        background: var(--hb-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 17px;
                        padding: 17px;
                        min-width: 0;
                    }

                    .hb-card-top {
                        display: flex;
                        justify-content: space-between;
                        align-items: flex-start;
                        gap: 8px;
                    }

                    .hb-icon {
                        width: 43px;
                        height: 43px;
                        border-radius: 13px;
                        display: grid;
                        place-items: center;
                        font-size: 21px;
                        background: var(--hb-bg);
                    }

                    .hb-card h3 {
                        font-size: 16px;
                        margin: 14px 0 6px;
                    }

                    .hb-description {
                        font-size: 12px;
                        color: var(--hb-muted);
                        line-height: 1.6;
                        min-height: 20px;
                    }

                    .hb-streak {
                        display: flex;
                        gap: 15px;
                        margin: 14px 0;
                        font-size: 11px;
                        color: var(--hb-muted);
                    }

                    .hb-streak strong {
                        color: var(--hb-text);
                    }

                    .hb-checkin {
                        width: 100%;
                        padding: 11px;
                        border: 0;
                        border-radius: 10px;
                        background: var(--hb-primary);
                        color: white;
                        font-weight: 700;
                        cursor: pointer;
                    }

                    .hb-checkin.done {
                        background: #DDF7EC;
                        color: #087A50;
                    }

                    .hb-card-actions {
                        display: flex;
                        justify-content: flex-end;
                        gap: 7px;
                        margin-top: 12px;
                    }

                    .hb-small {
                        border: 0;
                        background: var(--hb-bg);
                        color: var(--hb-text);
                        padding: 7px 10px;
                        border-radius: 8px;
                        font-size: 11px;
                        cursor: pointer;
                    }

                    .hb-week {
                        display: grid;
                        grid-template-columns: repeat(7, 1fr);
                        gap: 6px;
                        margin-top: 14px;
                    }

                    .hb-day {
                        text-align: center;
                        font-size: 10px;
                        color: var(--hb-muted);
                    }

                    .hb-day-dot {
                        width: 24px;
                        height: 24px;
                        display: grid;
                        place-items: center;
                        border-radius: 50%;
                        margin: 6px auto 0;
                        background: var(--hb-bg);
                        font-size: 10px;
                    }

                    .hb-day-dot.done {
                        background: #DDF7EC;
                        color: #087A50;
                    }

                    .hb-empty {
                        text-align: center;
                        padding: 40px 15px;
                        background: var(--hb-card);
                        border: 1px dashed var(--border-color, #DDD);
                        border-radius: 17px;
                    }

                    .hb-empty p {
                        color: var(--hb-muted);
                        font-size: 12px;
                    }

                    .hb-modal {
                        display: none;
                        position: fixed;
                        inset: 0;
                        z-index: 9999;
                        background: rgba(0,0,0,.55);
                        align-items: center;
                        justify-content: center;
                        padding: 15px;
                    }

                    .hb-modal.open {
                        display: flex;
                    }

                    .hb-modal-box {
                        width: min(100%, 460px);
                        max-height: 90vh;
                        overflow-y: auto;
                        background: var(--hb-card);
                        color: var(--hb-text);
                        border-radius: 17px;
                        padding: 22px;
                    }

                    .hb-field {
                        margin-bottom: 14px;
                    }

                    .hb-field label {
                        display: block;
                        font-size: 12px;
                        font-weight: 700;
                        margin-bottom: 7px;
                    }

                    .hb-textarea {
                        min-height: 75px;
                        resize: vertical;
                    }

                    .hb-days {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 7px;
                    }

                    .hb-day-option {
                        border: 1px solid var(--border-color, #DDD);
                        background: var(--hb-bg);
                        color: var(--hb-text);
                        border-radius: 9px;
                        padding: 8px 10px;
                        font-size: 11px;
                        cursor: pointer;
                    }

                    .hb-day-option.selected {
                        background: var(--hb-primary);
                        color: white;
                    }

                    .hb-modal-actions {
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                        margin-top: 18px;
                    }

                    @media(max-width:700px) {
                        .hb-stats {
                            grid-template-columns: repeat(2, 1fr);
                        }

                        .hb-list {
                            grid-template-columns: 1fr;
                        }

                        .hb-filter {
                            width: 100%;
                        }

                        .hb-header h2 {
                            font-size: 22px;
                        }
                    }

                    @media(prefers-reduced-motion: reduce) {
                        .habit-app *,
                        .habit-app *::before,
                        .habit-app *::after {
                            animation-duration: .01ms !important;
                            transition-duration: .01ms !important;
                        }
                    }
                </style>

                <div class="hb-header">
                    <div>
                        <h2>🌱 Habit Tracker</h2>
                        <p>Build better habits, one day at a time.</p>
                    </div>

                    <button class="hb-btn hb-primary"
                        data-action="add">
                        + New Habit
                    </button>
                </div>

                <div class="hb-stats">
                    <div class="hb-stat">
                        <span>Active Habits</span>
                        <strong id="hb-total">0</strong>
                    </div>

                    <div class="hb-stat">
                        <span>Completed Today</span>
                        <strong id="hb-completed">0</strong>
                    </div>

                    <div class="hb-stat">
                        <span>Remaining Today</span>
                        <strong id="hb-remaining">0</strong>
                    </div>

                    <div class="hb-stat">
                        <span>Average Streak</span>
                        <strong id="hb-streak">0</strong>
                    </div>
                </div>

                <div class="hb-progress-panel">
                    <div class="hb-progress-top">
                        <strong>Today's Progress</strong>
                        <strong id="hb-percentage">0%</strong>
                    </div>

                    <div class="hb-progress-track">
                        <div class="hb-progress-fill"
                            id="hb-progress-fill"
                            style="width:0%">
                        </div>
                    </div>

                    <p id="hb-progress-message"
                        style="font-size:11px;color:var(--hb-muted);margin:10px 0 0">
                        Start completing your habits today.
                    </p>
                </div>

                <div class="hb-header">
                    <div>
                        <h2 style="font-size:19px">My Habits</h2>
                        <p>Track your daily routines.</p>
                    </div>
                </div>

                <div class="hb-toolbar">
                    <input
                        class="hb-input hb-search"
                        id="hb-search"
                        placeholder="Search habits..."
                    >

                    <select class="hb-select hb-filter"
                        id="hb-filter">

                        <option value="all">All Habits</option>
                        <option value="completed">Completed</option>
                        <option value="pending">Pending</option>
                        <option value="daily">Daily Habits</option>
                    </select>
                </div>

                <div class="hb-tabs">
                    <button class="hb-tab active"
                        data-filter="all">
                        All
                    </button>

                    <button class="hb-tab"
                        data-filter="completed">
                        Completed
                    </button>

                    <button class="hb-tab"
                        data-filter="pending">
                        Pending
                    </button>

                    <button class="hb-tab"
                        data-filter="daily">
                        Daily
                    </button>
                </div>

                <div class="hb-list" id="hb-list"></div>

                <div class="hb-modal" id="hb-modal">
                    <div class="hb-modal-box">
                        <h3 id="hb-modal-title">Create New Habit</h3>

                        <form id="hb-form">

                            <div class="hb-field">
                                <label for="hb-name">Habit Name</label>

                                <input
                                    class="hb-input"
                                    id="hb-name"
                                    maxlength="100"
                                    required
                                    placeholder="e.g. Read for 30 minutes"
                                >
                            </div>

                            <div class="hb-field">
                                <label for="hb-description">Description</label>

                                <textarea
                                    class="hb-textarea"
                                    id="hb-description"
                                    maxlength="500"
                                    placeholder="Add a short description..."
                                ></textarea>
                            </div>

                            <div class="hb-field">
                                <label for="hb-category">Category</label>

                                <select class="hb-select" id="hb-category">
                                    <option>Study</option>
                                    <option>Health</option>
                                    <option>Personal</option>
                                    <option>Reading</option>
                                    <option>Productivity</option>
                                    <option>Other</option>
                                </select>
                            </div>

                            <div class="hb-field">
                                <label for="hb-frequency">Frequency</label>

                                <select class="hb-select" id="hb-frequency">
                                    <option value="daily">Every Day</option>
                                    <option value="weekdays">Weekdays</option>
                                    <option value="weekends">Weekends</option>
                                    <option value="weekly">Selected Days</option>
                                </select>
                            </div>

                            <div class="hb-field"
                                id="hb-day-picker"
                                style="display:none">

                                <label>Select Days</label>

                                <div class="hb-days">
                                    <button type="button" class="hb-day-option"
                                        data-day="1">Mon</button>
                                    <button type="button" class="hb-day-option"
                                        data-day="2">Tue</button>
                                    <button type="button" class="hb-day-option"
                                        data-day="3">Wed</button>
                                    <button type="button" class="hb-day-option"
                                        data-day="4">Thu</button>
                                    <button type="button" class="hb-day-option"
                                        data-day="5">Fri</button>
                                    <button type="button" class="hb-day-option"
                                        data-day="6">Sat</button>
                                    <button type="button" class="hb-day-option"
                                        data-day="0">Sun</button>
                                </div>
                            </div>

                            <div class="hb-field">
                                <label for="hb-icon">Icon / Emoji</label>

                                <input
                                    class="hb-input"
                                    id="hb-icon"
                                    maxlength="8"
                                    value="✨"
                                    placeholder="🌱"
                                >
                            </div>

                            <div class="hb-modal-actions">
                                <button type="button"
                                    class="hb-btn hb-light"
                                    data-action="close">
                                    Cancel
                                </button>

                                <button type="submit"
                                    class="hb-btn hb-primary">
                                    Save Habit
                                </button>
                            </div>

                        </form>
                    </div>
                </div>

            </div>
        `;

        return true;
    }

    /* -----------------------------------------------------
       WEEKLY VIEW
    ----------------------------------------------------- */

    function renderWeek(habit) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const monday = new Date(today);
        monday.setDate(
            monday.getDate() - ((monday.getDay() + 6) % 7)
        );

        const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

        return `
            <div class="hb-week">
                ${days.map((day, index) => {
                    const date = new Date(monday);

                    date.setDate(date.getDate() + index);

                    const key = dateKey(date);
                    const done = isCompleted(habit, key);

                    return `
                        <div class="hb-day">
                            ${day}

                            <div class="hb-day-dot ${done ? "done" : ""}">
                                ${done ? "✓" : date.getDate()}
                            </div>
                        </div>
                    `;
                }).join("")}
            </div>
        `;
    }

    /* -----------------------------------------------------
       RENDER HABITS
    ----------------------------------------------------- */

    function renderHabits() {
        const container = $("#hb-list");

        if (!container) return;

        const habits = getFilteredHabits();

        if (!habits.length) {
            container.innerHTML = `
                <div class="hb-empty"
                    style="grid-column:1/-1">

                    <div style="font-size:35px">🌱</div>

                    <h3>No Habits Found</h3>

                    <p>Create a habit or change your filters.</p>

                    <button class="hb-btn hb-primary"
                        data-action="add">
                        Create Your First Habit
                    </button>
                </div>
            `;

            return;
        }

        const today = new Date();
        const todayKey = getToday();

        container.innerHTML = habits.map(habit => {
            const completed = isCompleted(habit, todayKey);
            const scheduled = isScheduled(habit, today);
            const weekly = getWeeklyStats(habit);

            return `
                <article class="hb-card">

                    <div class="hb-card-top">
                        <div class="hb-icon">
                            ${escapeHTML(habit.icon)}
                        </div>

                        <span style="
                            font-size:10px;
                            color:var(--hb-muted)
                        ">
                            ${escapeHTML(habit.category)}
                        </span>
                    </div>

                    <h3>${escapeHTML(habit.name)}</h3>

                    <div class="hb-description">
                        ${escapeHTML(habit.description)}
                    </div>

                    <div class="hb-streak">
                        <span>
                            🔥 <strong>${getCurrentStreak(habit)}</strong>
                            Current Streak
                        </span>

                        <span>
                            🏆 <strong>${getBestStreak(habit)}</strong>
                            Best
                        </span>
                    </div>

                    ${renderWeek(habit)}

                    <div style="
                        font-size:10px;
                        color:var(--hb-muted);
                        margin:12px 0
                    ">
                        This Week: ${weekly.completed}/${weekly.total}
                        (${weekly.percentage}%)
                    </div>

                    <button
                        class="hb-checkin ${completed ? "done" : ""}"
                        data-action="toggle"
                        data-id="${escapeHTML(habit.id)}"
                       