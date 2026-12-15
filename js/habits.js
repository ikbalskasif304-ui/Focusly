/* =========================================================
   FOCUSLY — HABIT TRACKER
   File: js/habits.js
   Storage: FocuslyStorage
   Version: 3.0
========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "habits";
    const PAGE_SELECTOR = "#page-habits";

    const state = {
        habits: [],
        filter: "all",
        search: "",
        editingId: null,
        initialized: false
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const uid = () =>
        "habit_" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9);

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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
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

        date.setHours(0, 0, 0, 0);
        return date;
    }

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(message, type);
        } else {
            console.log(`[Focusly] ${message}`);
        }
    }

    async function confirmAction(message) {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.confirmAction === "function"
        ) {
            return await window.FocuslyApp.confirmAction(message);
        }

        return window.confirm(message);
    }

    function getPage() {
        return $(PAGE_SELECTOR);
    }

    function getContainer() {
        const page = getPage();
        return page ? $("#habits-container", page) : null;
    }

    /* =====================================================
       DATA NORMALIZATION
    ===================================================== */

    function normalizeHabit(item) {
        const source = item && typeof item === "object"
            ? item
            : {};

        const validDays = [0, 1, 2, 3, 4, 5, 6];

        const targetDays = Array.isArray(source.targetDays)
            ? [...new Set(source.targetDays.map(Number))]
                .filter(day => validDays.includes(day))
            : validDays;

        const completedDates = Array.isArray(source.completedDates)
            ? [...new Set(source.completedDates)]
                .filter(date => Boolean(parseDate(date)))
            : [];

        const frequencies = [
            "daily",
            "weekdays",
            "weekends",
            "weekly"
        ];

        return {
            ...source,
            id: String(source.id || uid()),
            name: String(source.name || "Untitled Habit"),
            description: String(source.description || ""),
            category: String(source.category || "Personal"),
            frequency: frequencies.includes(source.frequency)
                ? source.frequency
                : "daily",
            targetDays: targetDays.length ? targetDays : validDays,
            color: String(source.color || "#6759D8"),
            icon: String(source.icon || "✨"),
            createdAt: source.createdAt || new Date().toISOString(),
            completedDates,
            archived: Boolean(source.archived)
        };
    }

    /* =====================================================
       STORAGE
    ===================================================== */

    function loadHabits() {
        try {
            if (!window.FocuslyStorage) {
                throw new Error("FocuslyStorage is unavailable.");
            }

            const saved = window.FocuslyStorage.get(STORAGE_KEY);

            state.habits = Array.isArray(saved)
                ? saved.map(normalizeHabit)
                : [];

            return true;
        } catch (error) {
            console.error("[Focusly Habits] Load error:", error);
            notify("Unable to load habit data.", "error");
            state.habits = [];
            return false;
        }
    }

    function saveHabits() {
        try {
            if (!window.FocuslyStorage) {
                throw new Error("FocuslyStorage is unavailable.");
            }

            window.FocuslyStorage.set(STORAGE_KEY, state.habits);
            return true;
        } catch (error) {
            console.error("[Focusly Habits] Save error:", error);
            notify("Unable to save habit data. Please try again.", "error");
            return false;
        }
    }

    function updateHabit(id, updater) {
        const index = state.habits.findIndex(item => item.id === id);

        if (index < 0) return false;

        const previous = state.habits[index];
        state.habits[index] = updater({ ...previous });

        if (!saveHabits()) {
            state.habits[index] = previous;
            return false;
        }

        return true;
    }

    /* =====================================================
       SCHEDULE
    ===================================================== */

    function isScheduled(habit, date = new Date()) {
        if (!habit || !(date instanceof Date)) return false;

        const day = date.getDay();

        switch (habit.frequency) {
            case "daily":
                return true;

            case "weekdays":
                return day >= 1 && day <= 5;

            case "weekends":
                return day === 0 || day === 6;

            case "weekly":
                return habit.targetDays.includes(day);

            default:
                return true;
        }
    }

    function isCompleted(habit, date = dateKey()) {
        return habit.completedDates.includes(date);
    }

    function getScheduledDates(habit, startDate, endDate) {
        const dates = [];
        const cursor = new Date(startDate);

        cursor.setHours(0, 0, 0, 0);

        const end = new Date(endDate);
        end.setHours(0, 0, 0, 0);

        while (cursor <= end) {
            if (isScheduled(habit, cursor)) {
                dates.push(dateKey(cursor));
            }

            cursor.setDate(cursor.getDate() + 1);
        }

        return dates;
    }

    /* =====================================================
       STREAKS
    ===================================================== */

    function getCurrentStreak(habit) {
        if (!habit) return 0;

        const completed = new Set(habit.completedDates);
        const cursor = new Date();

        cursor.setHours(0, 0, 0, 0);

        if (!completed.has(dateKey(cursor))) {
            cursor.setDate(cursor.getDate() - 1);
        }

        let streak = 0;

        for (let index = 0; index < 3650; index++) {
            if (!isScheduled(habit, cursor)) {
                cursor.setDate(cursor.getDate() - 1);
                continue;
            }

            if (completed.has(dateKey(cursor))) {
                streak++;
                cursor.setDate(cursor.getDate() - 1);
            } else {
                break;
            }
        }

        return streak;
    }

    function getBestStreak(habit) {
        if (!habit) return 0;

        const completed = [...new Set(habit.completedDates)]
            .map(parseDate)
            .filter(Boolean)
            .sort((a, b) => a - b);

        if (!completed.length) return 0;

        let best = 0;
        let current = 0;
        let previous = null;

        completed.forEach(date => {
            if (!isScheduled(habit, date)) return;

            if (!previous) {
                current = 1;
            } else {
                const next = new Date(previous);
                next.setDate(next.getDate() + 1);

                while (
                    next < date &&
                    !isScheduled(habit, next)
                ) {
                    next.setDate(next.getDate() + 1);
                }

                current = dateKey(next) === dateKey(date)
                    ? current + 1
                    : 1;
            }

            previous = date;
            best = Math.max(best, current);
        });

        return best;
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    function getWeeklyStats(habit) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const start = new Date(today);
        start.setDate(
            start.getDate() - ((start.getDay() + 6) % 7)
        );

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
                ? Math.round(completed.length / scheduled.length * 100)
                : 0
        };
    }

    function getStats() {
        const today = new Date();
        const todayKey = dateKey();

        const active = state.habits.filter(item => !item.archived);

        const scheduled = active.filter(item =>
            isScheduled(item, today)
        );

        const completed = scheduled.filter(item =>
            isCompleted(item, todayKey)
        );

        const streaks = active.map(getCurrentStreak);

        return {
            total: active.length,
            completedToday: completed.length,
            scheduledToday: scheduled.length,
            remaining: Math.max(0, scheduled.length - completed.length),
            percentage: scheduled.length
                ? Math.round(completed.length / scheduled.length * 100)
                : 0,
            averageStreak: streaks.length
                ? Math.round(
                    streaks.reduce((sum, value) => sum + value, 0) /
                    streaks.length
                )
                : 0
        };
    }

    function getFilteredHabits() {
        let habits = state.habits.filter(item => !item.archived);

        if (state.filter === "completed") {
            habits = habits.filter(item => isCompleted(item));
        }

        if (state.filter === "pending") {
            habits = habits.filter(item =>
                isScheduled(item) && !isCompleted(item)
            );
        }

        if (state.filter === "daily") {
            habits = habits.filter(item =>
                item.frequency === "daily"
            );
        }

        if (state.search.trim()) {
            const query = state.search.trim().toLowerCase();

            habits = habits.filter(item =>
                `${item.name} ${item.description} ${item.category}`
                    .toLowerCase()
                    .includes(query)
            );
        }

        return habits.sort((a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
        );
    }

    /* =====================================================
       INTERFACE
    ===================================================== */

    function createInterface() {
        const page = getPage();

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
                        --hb-primary: #6759D8;
                        --hb-secondary: #27B7A5;
                        --hb-card: var(--bg-card, #FFFFFF);
                        --hb-bg: var(--bg-primary, #F5F6FA);
                        --hb-text: var(--text-primary, #20243A);
                        --hb-muted: var(--text-muted, #777E91);
                        --hb-border: var(--border-color, #E8EAF0);
                        color: var(--hb-text);
                        padding: 8px 0 35px;
                    }

                    .habit-app *,
                    .habit-app *::before,
                    .habit-app *::after {
                        box-sizing: border-box;
                    }

                    .hb-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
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
                        font: inherit;
                        font-size: 12px;
                        font-weight: 700;
                        cursor: pointer;
                        transition: transform .2s, opacity .2s;
                    }

                    .hb-btn:hover {
                        transform: translateY(-2px);
                    }

                    .hb-btn:focus-visible,
                    .hb-input:focus-visible,
                    .hb-select:focus-visible,
                    .hb-textarea:focus-visible {
                        outline: 3px solid rgba(103,89,216,.22);
                        outline-offset: 2px;
                    }

                    .hb-primary {
                        background: var(--hb-primary);
                        color: #FFFFFF;
                    }

                    .hb-light {
                        background: var(--hb-bg);
                        color: var(--hb-text);
                        border: 1px solid var(--hb-border);
                    }

                    .hb-stats {
                        display: grid;
                        grid-template-columns: repeat(4, minmax(0, 1fr));
                        gap: 12px;
                        margin-bottom: 20px;
                    }

                    .hb-stat {
                        min-width: 0;
                        background: var(--hb-card);
                        border: 1px solid var(--hb-border);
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
                        font-weight: 800;
                    }

                    .hb-progress-panel {
                        background: var(--hb-card);
                        border: 1px solid var(--hb-border);
                        border-radius: 17px;
                        padding: 19px;
                        margin-bottom: 20px;
                    }

                    .hb-progress-top {
                        display: flex;
                        justify-content: space-between;
                        gap: 10px;
                        margin-bottom: 12px;
                        font-size: 13px;
                    }

                    .hb-progress-track {
                        height: 10px;
                        background: var(--hb-bg);
                        border-radius: 20px;
                        overflow: hidden;
                    }

                    .hb-progress-fill {
                        height: 100%;
                        width: 0;
                        background: linear-gradient(
                            90deg,
                            var(--hb-primary),
                            var(--hb-secondary)
                        );
                        border-radius: 20px;
                        transition: width .35s ease;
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
                        min-width: 0;
                        padding: 12px;
                        border: 1px solid var(--hb-border);
                        border-radius: 11px;
                        background: var(--hb-card);
                        color: var(--hb-text);
                        font: inherit;
                        font-size: 13px;
                    }

                    .hb-search {
                        flex: 1;
                        min-width: 180px;
                    }

                    .hb-filter {
                        width: 170px;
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
                        border: 1px solid var(--hb-border);
                        background: var(--hb-card);
                        color: var(--hb-text);
                        border-radius: 20px;
                        padding: 9px 14px;
                        font-size: 11px;
                        font-weight: 700;
                        cursor: pointer;
                    }

                    .hb-tab.active {
                        background: var(--hb-primary);
                        color: #FFFFFF;
                        border-color: var(--hb-primary);
                    }

                    .hb-list {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 13px;
                    }

                    .hb-card {
                        min-width: 0;
                        background: var(--hb-card);
                        border: 1px solid var(--hb-border);
                        border-radius: 17px;
                        padding: 17px;
                        transition: transform .2s, box-shadow .2s;
                    }

                    .hb-card:hover {
                        transform: translateY(-2px);
                        box-shadow: 0 9px 25px rgba(35, 35, 70, .07);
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
                        flex-shrink: 0;
                        border-radius: 13px;
                        display: grid;
                        place-items: center;
                        font-size: 21px;
                        background: var(--hb-bg);
                    }

                    .hb-category {
                        padding: 6px 9px;
                        border-radius: 20px;
                        background: var(--hb-bg);
                        color: var(--hb-muted);
                        font-size: 10px;
                    }

                    .hb-card h3 {
                        font-size: 16px;
                        margin: 14px 0 6px;
                        overflow-wrap: anywhere;
                    }

                    .hb-description {
                        font-size: 12px;
                        color: var(--hb-muted);
                        line-height: 1.6;
                        min-height: 20px;
                        overflow-wrap: anywhere;
                    }

                    .hb-streak {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 15px;
                        margin: 14px 0;
                        font-size: 11px;
                        color: var(--hb-muted);
                    }

                    .hb-streak strong {
                        color: var(--hb-text);
                    }

                    .hb-week {
                        display: grid;
                        grid-template-columns: repeat(7, minmax(0, 1fr));
                        gap: 5px;
                        margin: 14px 0;
                        text-align: center;
                    }

                    .hb-day {
                        min-width: 0;
                        color: var(--hb-muted);
                        font-size: 9px;
                    }

                    .hb-day-dot {
                        width: 27px;
                        height: 27px;
                        margin: 6px auto 0;
                        display: grid;
                        place-items: center;
                        border-radius: 50%;
                        background: var(--hb-bg);
                        color: var(--hb-muted);
                        font-size: 10px;
                    }

                    .hb-day-dot.done {
                        background: rgba(39,183,165,.16);
                        color: #159A87;
                        font-weight: 800;
                    }

                    .hb-day-dot.today {
                        outline: 2px solid var(--hb-primary);
                        outline-offset: 2px;
                    }

                    .hb-checkin {
                        width: 100%;
                        padding: 11px;
                        border: 0;
                        border-radius: 10px;
                        background: var(--hb-primary);
                        color: #FFFFFF;
                        font-size: 12px;
                        font-weight: 700;
                        cursor: pointer;
                    }

                    .hb-checkin.done {
                        background: rgba(39,183,165,.16);
                        color: #128675;
                    }

                    .hb-checkin:disabled {
                        opacity: .55;
                        cursor: not-allowed;
                    }

                    .hb-card-actions {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 7px;
                        margin-top: 12px;
                    }

                    .hb-small {
                        flex: 1;
                        min-width: 55px;
                        padding: 8px 9px;
                        border: 1px solid var(--hb-border);
                        border-radius: 9px;
                        background: var(--hb-bg);
                        color: var(--hb-text);
                        font-size: 10px;
                        font-weight: 700;
                        cursor: pointer;
                    }

                    .hb-small.danger {
                        color: #D34C5B;
                    }

                    .hb-empty {
                        grid-column: 1 / -1;
                        padding: 42px 20px;
                        text-align: center;
                        background: var(--hb-card);
                        border: 1px dashed var(--hb-border);
                        border-radius: 17px;
                    }

                    .hb-empty h3 {
                        margin: 12px 0 7px;
                    }

                    .hb-empty p {
                        color: var(--hb-muted);
                        font-size: 12px;
                        margin-bottom: 18px;
                    }

                    .hb-modal {
                        position: fixed;
                        inset: 0;
                        z-index: 9999;
                        display: none;
                        align-items: center;
                        justify-content: center;
                        padding: 16px;
                        background: rgba(15, 18, 35, .58);
                        backdrop-filter: blur(5px);
                    }

                    .hb-modal.open {
                        display: flex;
                    }

                    .hb-modal-content {
                        width: min(100%, 480px);
                        max-height: 90vh;
                        overflow-y: auto;
                        background: var(--hb-card);
                        color: var(--hb-text);
                        border-radius: 19px;
                        padding: 22px;
                        box-shadow: 0 20px 70px rgba(0,0,0,.2);
                    }

                    .hb-modal-head {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 12px;
                        margin-bottom: 18px;
                    }

                    .hb-modal-head h3 {
                        margin: 0;
                        font-size: 19px;
                    }

                    .hb-close {
                        width: 34px;
                        height: 34px;
                        border: 0;
                        border-radius: 10px;
                        background: var(--hb-bg);
                        color: var(--hb-text);
                        cursor: pointer;
                        font-size: 18px;
                    }

                    .hb-field {
                        margin-bottom: 14px;
                    }

                    .hb-field label {
                        display: block;
                        margin-bottom: 7px;
                        font-size: 12px;
                        font-weight: 700;
                    }

                    .hb-textarea {
                        min-height: 85px;
                        resize: vertical;
                    }

                    .hb-days {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 7px;
                    }

                    .hb-day-option {
                        padding: 8px 11px;
                        border: 1px solid var(--hb-border);
                        border-radius: 9px;
                        background: var(--hb-bg);
                        color: var(--hb-text);
                        cursor: pointer;
                        font-size: 11px;
                    }

                    .hb-day-option.selected {
                        background: var(--hb-primary);
                        border-color: var(--hb-primary);
                        color: #FFFFFF;
                    }

                    .hb-modal-actions {
                        display: flex;
                        justify-content: flex-end;
                        gap: 9px;
                        margin-top: 20px;
                    }

                    @media (max-width: 760px) {
                        .hb-stats {
                            grid-template-columns: repeat(2, minmax(0, 1fr));
                        }

                        .hb-list {
                            grid-template-columns: 1fr;
                        }

                        .hb-filter {
                            width: 100%;
                        }
                    }

                    @media (max-width: 420px) {
                        .hb-header h2 {
                            font-size: 21px;
                        }

                        .hb-header .hb-btn {
                            width: 100%;
                        }

                        .hb-stat {
                            padding: 13px;
                        }

                        .hb-stat strong {
                            font-size: 21px;
                        }

                        .hb-modal-content {
                            padding: 17px;
                        }
                    }

                    @media (prefers-reduced-motion: reduce) {
                        .habit-app *,
                        .habit-app *::before,
                        .habit-app *::after {
                            transition-duration: .01ms !important;
                            animation-duration: .01ms !important;
                        }
                    }
                </style>

                <div class="hb-header">
                    <div>
                        <h2>Habit Tracker</h2>
                        <p>Build consistent routines, one day at a time.</p>
                    </div>

                    <button type="button"
                        class="hb-btn hb-primary"
                        data-action="add">
                        + Create Habit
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
                            id="hb-progress-fill"></div>
                    </div>

                    <p id="hb-progress-message"
                        style="font-size:12px;color:var(--hb-muted);margin:12px 0 0">
                        Create your first habit to begin.
                    </p>
                </div>

                <div class="hb-toolbar">
                    <input type="search"
                        class="hb-input hb-search"
                        id="hb-search"
                        placeholder="Search habits...">

                    <select class="hb-select hb-filter" id="hb-filter">
                        <option value="all">All Habits</option>
                        <option value="completed">Completed Today</option>
                        <option value="pending">Pending Today</option>
                        <option value="daily">Daily Habits</option>
                    </select>
                </div>

                <div class="hb-tabs">
                    <button type="button" class="hb-tab active"
                        data-filter="all">All</button>

                    <button type="button" class="hb-tab"
                        data-filter="completed">Completed</button>

                    <button type="button" class="hb-tab"
                        data-filter="pending">Pending</button>

                    <button type="button" class="hb-tab"
                        data-filter="daily">Daily</button>
                </div>

                <div class="hb-list" id="hb-list"></div>

                <div class="hb-modal" id="hb-modal"
                    aria-hidden="true">

                    <div class="hb-modal-content"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="hb-modal-title">

                        <div class="hb-modal-head">
                            <h3 id="hb-modal-title">Create New Habit</h3>

                            <button type="button"
                                class="hb-close"
                                data-action="close"
                                aria-label="Close dialog">
                                ×
                            </button>
                        </div>

                        <form id="hb-form">
                            <div class="hb-field">
                                <label for="hb-name">Habit Name *</label>
                                <input class="hb-input"
                                    id="hb-name"
                                    maxlength="70"
                                    required
                                    placeholder="e.g. Read for 30 minutes">
                            </div>

                            <div class="hb-field">
                                <label for="hb-description">Description</label>
                                <textarea class="hb-textarea"
                                    id="hb-description"
                                    maxlength="250"
                                    placeholder="Add a short description..."></textarea>
                            </div>

                            <div class="hb-field">
                                <label for="hb-category">Category</label>
                                <select class="hb-select" id="hb-category">
                                    <option value="Study">Study</option>
                                    <option value="Health">Health</option>
                                    <option value="Personal">Personal</option>
                                    <option value="Reading">Reading</option>
                                    <option value="Productivity">Productivity</option>
                                    <option value="Other">Other</option>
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
                                <input class="hb-input"
                                    id="hb-icon"
                                    maxlength="8"
                                    value="✨"
                                    placeholder="🌱">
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

    /* =====================================================
       WEEKLY VIEW
    ===================================================== */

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
                    const todayClass = key === dateKey() ? "today" : "";

                    return `
                        <div class="hb-day">
                            ${day}
                            <div class="hb-day-dot
                                ${done ? "done" : ""}
                                ${todayClass}">
                                ${done ? "✓" : date.getDate()}
                            </div>
                        </div>
                    `;
                }).join("")}
            </div>
        `;
    }

    /* =====================================================
       RENDER HABITS
    ===================================================== */

    function renderHabits() {
        const container = $("#hb-list");
        if (!container) return;

        const habits = getFilteredHabits();

        if (!habits.length) {
            container.innerHTML = `
                <div class="hb-empty">
                    <div style="font-size:38px">🌱</div>
                    <h3>No Habits Found</h3>
                    <p>Create a habit or change your search and filters.</p>

                    <button type="button"
                        class="hb-btn hb-primary"
                        data-action="add">
                        Create Your First Habit
                    </button>
                </div>
            `;
            return;
        }

        const today = new Date();
        const todayKey = dateKey();

        container.innerHTML = habits.map(habit => {
            const completed = isCompleted(habit, todayKey);
            const scheduled = isScheduled(habit, today);
            const weekly = getWeeklyStats(habit);

            return `
                <article class="hb-card">
                    <div class="hb-card-top">
                        <div class="hb-icon"
                            style="color:${escapeHTML(habit.color)}">
                            ${escapeHTML(habit.icon)}
                        </div>

                        <span class="hb-category">
                            ${escapeHTML(habit.category)}
                        </span>
                    </div>

                    <h3>${escapeHTML(habit.name)}</h3>

                    <div class="hb-description">
                        ${escapeHTML(
                            habit.description || "No description added."
                        )}
                    </div>

                    <div class="hb-streak">
                        <span>
                            🔥 <strong>${getCurrentStreak(habit)}</strong>
                            Current Streak
                        </span>

                        <span>
                            🏆 <strong>${getBestStreak(habit)}</strong>
                            Best Streak
                        </span>
                    </div>

                    ${renderWeek(habit)}

                    <div style="
                        font-size:10px;
                        color:var(--hb-muted);
                        margin:12px 0">
                        This Week: ${weekly.completed}/${weekly.total}
                        (${weekly.percentage}%)
                    </div>

                    <button type="button"
                        class="hb-checkin ${completed ? "done" : ""}"
                        data-action="toggle"
                        data-id="${escapeHTML(habit.id)}"
                        ${!scheduled ? "disabled" : ""}>

                        ${
                            !scheduled
                                ? "Not Scheduled Today"
                                : completed
                                    ? "✓ Completed Today — Undo"
                                    : "Mark as Complete"
                        }
                    </button>

                    <div class="hb-card-actions">
                        <button type="button"
                            class="hb-small"
                            data-action="edit"
                            data-id="${escapeHTML(habit.id)}">
                            Edit
                        </button>

                        <button type="button"
                            class="hb-small"
                            data-action="archive"
                            data-id="${escapeHTML(habit.id)}">
                            Archive
                        </button>

                        <button type="button"
                            class="hb-small danger"
                            data-action="delete"
                            data-id="${escapeHTML(habit.id)}">
                            Delete
                        </button>
                    </div>
                </article>
            `;
        }).join("");
    }

    /* =====================================================
       RENDER STATISTICS
    ===================================================== */

    function renderStats() {
        const stats = getStats();

        const total = $("#hb-total");
        const completed = $("#hb-completed");
        const remaining = $("#hb-remaining");
        const streak = $("#hb-streak");
        const percentage = $("#hb-percentage");
        const fill = $("#hb-progress-fill");
        const message = $("#hb-progress-message");

        if (total) total.textContent = stats.total;
        if (completed) completed.textContent = stats.completedToday;
        if (remaining) remaining.textContent = stats.remaining;
        if (streak) streak.textContent = stats.averageStreak;

        if (percentage) {
            percentage.textContent = `${stats.percentage}%`;
        }

        if (fill) {
            fill.style.width = `${stats.percentage}%`;
        }

        if (message) {
            if (!stats.scheduledToday) {
                message.textContent =
                    "Create your first habit to begin.";
            } else if (stats.percentage === 100) {
                message.textContent =
                    "Excellent! All scheduled habits completed.";
            } else if (stats.percentage >= 50) {
                message.textContent =
                    "Great progress. Keep going!";
            } else {
                message.textContent =
                    "Every small step counts. Keep building consistency.";
            }
        }
    }

    function render() {
        renderStats();
        renderHabits();

        $$(".hb-tab").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.filter === state.filter
            );
        });

        const filter = $("#hb-filter");
        if (filter) filter.value = state.filter;

        const search = $("#hb-search");
        if (search && search.value !== state.search) {
            search.value = state.search;
        }
    }

    /* =====================================================
       MODAL
    ===================================================== */

    function openModal(habit = null) {
        const modal = $("#hb-modal");
        const form = $("#hb-form");

        if (!modal || !form) return;

        state.editingId = habit ? habit.id : null;

        form.reset();

        $("#hb-modal-title").textContent = habit
            ? "Edit Habit"
            : "Create New Habit";

        $("#hb-name").value = habit?.name || "";
        $("#hb-description").value = habit?.description || "";
        $("#hb-category").value = habit?.category || "Study";
        $("#hb-frequency").value = habit?.frequency || "daily";
        $("#hb-icon").value = habit?.icon || "✨";

        $$(".hb-day-option").forEach(button => {
            const day = Number(button.dataset.day);

            button.classList.toggle(
                "selected",
                habit
                    ? habit.targetDays.includes(day)
                    : [1, 2, 3, 4, 5].includes(day)
            );
        });

        updateDayPicker();

        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");

        window.setTimeout(() => $("#hb-name")?.focus(), 50);
    }

    function closeModal() {
        const modal = $("#hb-modal");
        if (!modal) return;

        modal.classList.remove("open");
        modal.setAttribute("aria-hidden", "true");
        state.editingId = null;
    }

    function updateDayPicker() {
        const frequency = $("#hb-frequency");
        const picker = $("#hb-day-picker");

        if (!frequency || !picker) return;

        picker.style.display =
            frequency.value === "weekly" ? "block" : "none";
    }

    /* =====================================================
       CREATE / UPDATE
    ===================================================== */

    function saveHabit(event) {
        event.preventDefault();

        const name = $("#hb-name")?.value.trim() || "";

        if (!name) {
            notify("Please enter a habit name.", "error");
            $("#hb-name")?.focus();
            return;
        }

        const frequency = $("#hb-frequency")?.value || "daily";

        const selectedDays = $$(".hb-day-option.selected")
            .map(button => Number(button.dataset.day));

        if (frequency === "weekly" && !selectedDays.length) {
            notify("Please select at least one day.", "error");
            return;
        }

        const existing = state.habits.find(item =>
            item.id === state.editingId
        );

        const habitData = normalizeHabit({
            ...(existing || {}),
            id: existing?.id || uid(),
            name,
            description: $("#hb-description")?.value.trim() || "",
            category: $("#hb-category")?.value || "Personal",
            frequency,
            targetDays: frequency === "weekly"
                ? selectedDays
                : [0, 1, 2, 3, 4, 5, 6],
            icon: $("#hb-icon")?.value.trim() || "✨",
            color: existing?.color || "#6759D8",
            createdAt: existing?.createdAt || new Date().toISOString(),
            completedDates: existing?.completedDates || [],
            archived: false
        });

        const previousHabits = [...state.habits];

        if (existing) {
            const index = state.habits.findIndex(item =>
                item.id === existing.id
            );

            state.habits[index] = habitData;
        } else {
            state.habits.unshift(habitData);
        }

        if (!saveHabits()) {
            state.habits = previousHabits;
            return;
        }

        closeModal();
        render();

        notify(
            existing
                ? "Habit updated successfully."
                : "New habit created successfully."
        );
    }

    /* =====================================================
       COMPLETE / UNCOMPLETE
    ===================================================== */

    function toggleHabit(id) {
        const habit = state.habits.find(item =>
            item.id === id && !item.archived
        );

        if (!habit) return;

        if (!isScheduled(habit)) {
            notify("This habit is not scheduled for today.", "error");
            return;
        }

        const today = dateKey();
        const wasCompleted = isCompleted(habit, today);

        const success = updateHabit(id, item => {
            item.completedDates = wasCompleted
                ? item.completedDates.filter(date => date !== today)
                : [...item.completedDates, today];

            return item;
        });

        if (!success) return;

        render();

        notify(
            wasCompleted
                ? "Today's completion has been undone."
                : "Great work! Habit completed for today."
        );
    }

    /* =====================================================
       EDIT / DELETE / ARCHIVE
    ===================================================== */

    function editHabit(id) {
        const habit = state.habits.find(item => item.id === id);

        if (habit) openModal(habit);
    }

    async function deleteHabit(id) {
        const habit = state.habits.find(item => item.id === id);
        if (!habit) return;

        const confirmed = await confirmAction(
            `Delete "${habit.name}" permanently? Its completion history will also be removed.`
        );

        if (!confirmed) return;

        const previousHabits = [...state.habits];

        state.habits = state.habits.filter(item =>
            item.id !== id
        );

        if (!saveHabits()) {
            state.habits = previousHabits;
            return;
        }

        render();
        notify("Habit deleted.");
    }

    function archiveHabit(id) {
        const habit = state.habits.find(item => item.id === id);
        if (!habit) return;

        const success = updateHabit(id, item => {
            item.archived = true;
            return item;
        });

        if (!success) return;

        render();
        notify("Habit archived.");
    }

    /* =====================================================
       EVENT HANDLERS
    ===================================================== */

    function getEventElement(event) {
        return event.target instanceof Element
            ? event.target
            : event.target?.parentElement;
    }

    function bindEvents() {
        const page = getPage();

        if (!page || page.dataset.habitsBound === "true") {
            return;
        }

        page.dataset.habitsBound = "true";

        page.addEventListener("click", event => {
            const target = getEventElement(event);
            if (!target) return;

            const actionButton = target.closest("[data-action]");

            if (actionButton && page.contains(actionButton)) {
                const action = actionButton.dataset.action;
                const id = actionButton.dataset.id;

                switch (action) {
                    case "add":
                        openModal();
                        break;

                    case "close":
                        closeModal();
                        break;

                    case "toggle":
                        toggleHabit(id);
                        break;

                    case "edit":
                        editHabit(id);
                        break;

                    case "delete":
                        deleteHabit(id);
                        break;

                    case "archive":
                        archiveHabit(id);
                        break;
                }

                return;
            }

            const dayButton = target.closest(".hb-day-option");

            if (dayButton && page.contains(dayButton)) {
                dayButton.classList.toggle("selected");
                return;
            }

            const tab = target.closest(".hb-tab");

            if (tab && page.contains(tab)) {
                state.filter = tab.dataset.filter || "all";

                const filter = $("#hb-filter");
                if (filter) filter.value = state.filter;

                render();
            }

            const modal = $("#hb-modal");

            if (modal && target === modal) {
                closeModal();
            }
        });

        page.addEventListener("input", event => {
            if (event.target.id === "hb-search") {
                state.search = event.target.value || "";
                renderHabits();
            }
        });

        page.addEventListener("change", event => {
            if (event.target.id === "hb-filter") {
                state.filter = event.target.value || "all";
                render();
            }

            if (event.target.id === "hb-frequency") {
                updateDayPicker();
            }
        });

        page.addEventListener("submit", event => {
            if (event.target.id === "hb-form") {
                saveHabit(event);
            }
        });

        if (!state.escapeBound) {
            state.escapeBound = true;

            document.addEventListener("keydown", event => {
                if (event.key === "Escape") {
                    closeModal();
                }
            });
        }
    }

    /* =====================================================
       PUBLIC API
    ===================================================== */

    function init() {
        if (state.initialized) {
            refresh();
            return true;
        }

        if (!window.FocuslyStorage) {
            console.warn(
                "[Focusly Habits] FocuslyStorage is not ready."
            );
            return false;
        }

        if (!getPage()) return false;
        if (!createInterface()) return false;

        loadHabits();
        bindEvents();
        render();

        state.initialized = true;
        return true;
    }

    function refresh() {
        if (!getPage()) return false;

        if (!getContainer()) {
            createInterface();
        }

        loadHabits();
        render();

        return true;
    }

    window.FocuslyHabits = {
        init,
        refresh,
        getHabits: () => state.habits.map(item => ({ ...item })),
        getStats,
        getCurrentStreak,
        getBestStreak,
        getWeeklyStats
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();