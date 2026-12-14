/* =========================================================
   FOCUSLY - STUDY JOURNAL
   File: js/journal.js
   Storage: LocalStorage through FocuslyStorage
========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "journal";

    const state = {
        entries: [],
        search: "",
        filter: "all",
        selectedDate: getToday(),
        editingId: null
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const uid = () =>
        "journal_" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function getToday() {
        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function formatDate(value, options = {}) {
        const date = parseDate(value);

        if (!date) return "Unknown date";

        return date.toLocaleDateString(undefined, {
            day: "numeric",
            month: "long",
            year: "numeric",
            ...options
        });
    }

    function parseDate(value) {
        if (!value) return null;

        const parts = String(value).split("-").map(Number);

        if (parts.length !== 3 || parts.some(Number.isNaN)) {
            return null;
        }

        const date = new Date(parts[0], parts[1] - 1, parts[2]);

        if (Number.isNaN(date.getTime())) return null;

        date.setHours(0, 0, 0, 0);

        return date;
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

    function normalizeEntry(entry) {
        return {
            id: entry.id || uid(),
            date: entry.date || getToday(),
            title: String(entry.title || ""),
            content: String(entry.content || ""),
            mood: String(entry.mood || "neutral"),
            wins: String(entry.wins || ""),
            learned: String(entry.learned || ""),
            challenges: String(entry.challenges || ""),
            gratitude: String(entry.gratitude || ""),
            createdAt: entry.createdAt || new Date().toISOString(),
            updatedAt: entry.updatedAt || new Date().toISOString()
        };
    }

    function loadEntries() {
        try {
            const saved = FocuslyStorage.get(STORAGE_KEY);

            state.entries = Array.isArray(saved)
                ? saved.map(normalizeEntry)
                : [];

        } catch (error) {
            console.error("Journal loading error:", error);
            state.entries = [];
        }
    }

    function saveEntries() {
        try {
            FocuslyStorage.set(STORAGE_KEY, state.entries);
            return true;

        } catch (error) {
            console.error("Journal saving error:", error);
            notify("Unable to save journal entry.", "error");
            return false;
        }
    }

    /* -----------------------------------------------------
       DATE HELPERS
    ----------------------------------------------------- */

    function getEntryByDate(date) {
        return state.entries.find(entry =>
            entry.date === date
        );
    }

    function getEntriesForDate(date) {
        return state.entries.filter(entry =>
            entry.date === date
        );
    }

    function getCurrentMonthEntries() {
        const today = new Date();

        const month = today.getMonth();
        const year = today.getFullYear();

        return state.entries.filter(entry => {
            const date = parseDate(entry.date);

            return date &&
                date.getMonth() === month &&
                date.getFullYear() === year;
        });
    }

    function getRecentEntries() {
        return [...state.entries].sort((a, b) =>
            b.date.localeCompare(a.date)
        );
    }

    /* -----------------------------------------------------
       STATISTICS
    ----------------------------------------------------- */

    function getStats() {
        const today = getToday();
        const monthEntries = getCurrentMonthEntries();

        const todayEntries = getEntriesForDate(today);

        const totalWords = state.entries.reduce(
            (sum, entry) => {
                const text = [
                    entry.title,
                    entry.content,
                    entry.wins,
                    entry.learned,
                    entry.challenges,
                    entry.gratitude
                ].join(" ");

                return sum + countWords(text);
            },
            0
        );

        const uniqueDays = new Set(
            state.entries.map(entry => entry.date)
        );

        return {
            total: state.entries.length,
            today: todayEntries.length,
            month: monthEntries.length,
            words: totalWords,
            activeDays: uniqueDays.size
        };
    }

    function countWords(text) {
        const value = String(text || "").trim();

        if (!value) return 0;

        return value.split(/\s+/).filter(Boolean).length;
    }

    /* -----------------------------------------------------
       SEARCH AND FILTER
    ----------------------------------------------------- */

    function getFilteredEntries() {
        let entries = getRecentEntries();

        if (state.filter === "today") {
            entries = entries.filter(entry =>
                entry.date === getToday()
            );
        }

        if (state.filter === "month") {
            const ids = new Set(
                getCurrentMonthEntries().map(entry => entry.id)
            );

            entries = entries.filter(entry =>
                ids.has(entry.id)
            );
        }

        if (state.search.trim()) {
            const query = state.search.toLowerCase();

            entries = entries.filter(entry => {
                const content = [
                    entry.title,
                    entry.content,
                    entry.wins,
                    entry.learned,
                    entry.challenges,
                    entry.gratitude,
                    entry.mood
                ].join(" ").toLowerCase();

                return content.includes(query);
            });
        }

        return entries;
    }

    /* -----------------------------------------------------
       INTERFACE
    ----------------------------------------------------- */

    function createInterface() {
        const page = $("#page-journal");

        if (!page) return false;

        let container = $("#journal-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "journal-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <div class="journal-app">

                <style>
                    .journal-app {
                        --jn-primary: #5146E5;
                        --jn-secondary: #27B7A5;
                        --jn-card: var(--bg-card, #FFFFFF);
                        --jn-bg: var(--bg-primary, #F5F6FA);
                        --jn-text: var(--text-primary, #20243A);
                        --jn-muted: var(--text-muted, #777E91);
                        color: var(--jn-text);
                        padding: 8px 0 35px;
                    }

                    .journal-app * {
                        box-sizing: border-box;
                    }

                    .jn-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        flex-wrap: wrap;
                        gap: 15px;
                        margin-bottom: 22px;
                    }

                    .jn-header h2 {
                        font-size: 25px;
                        margin: 0 0 6px;
                        font-weight: 800;
                    }

                    .jn-header p {
                        margin: 0;
                        font-size: 13px;
                        color: var(--jn-muted);
                    }

                    .jn-btn {
                        border: 0;
                        border-radius: 11px;
                        padding: 11px 16px;
                        font-size: 12px;
                        font-weight: 700;
                        cursor: pointer;
                        transition: .2s;
                    }

                    .jn-btn:hover {
                        transform: translateY(-2px);
                    }

                    .jn-primary {
                        background: var(--jn-primary);
                        color: white;
                    }

                    .jn-light {
                        background: var(--jn-bg);
                        color: var(--jn-text);
                    }

                    .jn-stats {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 12px;
                        margin-bottom: 20px;
                    }

                    .jn-stat {
                        background: var(--jn-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 16px;
                        padding: 17px;
                    }

                    .jn-stat span {
                        color: var(--jn-muted);
                        font-size: 12px;
                    }

                    .jn-stat strong {
                        display: block;
                        margin-top: 9px;
                        font-size: 24px;
                    }

                    .jn-editor {
                        background: var(--jn-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 18px;
                        padding: 20px;
                        margin-bottom: 22px;
                    }

                    .jn-editor-heading {
                        display: flex;
                        justify-content: space-between;
                        flex-wrap: wrap;
                        gap: 10px;
                        margin-bottom: 17px;
                    }

                    .jn-editor-heading h3 {
                        margin: 0;
                        font-size: 17px;
                    }

                    .jn-editor-heading p {
                        font-size: 11px;
                        color: var(--jn-muted);
                        margin: 5px 0 0;
                    }

                    .jn-field {
                        margin-bottom: 15px;
                    }

                    .jn-field label {
                        display: block;
                        font-size: 12px;
                        font-weight: 700;
                        margin-bottom: 7px;
                    }

                    .jn-input,
                    .jn-textarea,
                    .jn-select {
                        width: 100%;
                        padding: 12px;
                        border-radius: 11px;
                        border: 1px solid var(--border-color, #DDD);
                        background: var(--jn-card);
                        color: var(--jn-text);
                        font: inherit;
                        outline: none;
                    }

                    .jn-textarea {
                        min-height: 100px;
                        resize: vertical;
                        line-height: 1.7;
                    }

                    .jn-main-textarea {
                        min-height: 180px;
                    }

                    .jn-input:focus,
                    .jn-textarea:focus,
                    .jn-select:focus {
                        border-color: var(--jn-primary);
                    }

                    .jn-mood-list {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 8px;
                    }

                    .jn-mood {
                        border: 1px solid var(--border-color, #DDD);
                        background: var(--jn-bg);
                        color: var(--jn-text);
                        padding: 10px 13px;
                        border-radius: 12px;
                        cursor: pointer;
                        font-size: 12px;
                    }

                    .jn-mood.active {
                        background: rgba(81,70,229,.12);
                        border-color: var(--jn-primary);
                    }

                    .jn-editor-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 13px;
                    }

                    .jn-editor-actions {
                        display: flex;
                        justify-content: flex-end;
                        flex-wrap: wrap;
                        gap: 9px;
                        margin-top: 15px;
                    }

                    .jn-toolbar {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 10px;
                        margin-bottom: 15px;
                    }

                    .jn-search {
                        flex: 1;
                        min-width: 180px;
                    }

                    .jn-filter {
                        width: 160px;
                    }

                    .jn-list {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 13px;
                    }

                    .jn-entry {
                        background: var(--jn-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 17px;
                        padding: 17px;
                        min-width: 0;
                    }

                    .jn-entry-top {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 8px;
                        margin-bottom: 12px;
                    }

                    .jn-date {
                        color: var(--jn-muted);
                        font-size: 11px;
                    }

                    .jn-mood-tag {
                        background: var(--jn-bg);
                        border-radius: 20px;
                        padding: 6px 9px;
                        font-size: 11px;
                    }

                    .jn-entry h3 {
                        font-size: 16px;
                        margin: 0 0 10px;
                    }

                    .jn-entry-content {
                        font-size: 12px;
                        line-height: 1.7;
                        color: var(--jn-muted);
                        white-space: pre-wrap;
                        overflow-wrap: anywhere;
                        max-height: 115px;
                        overflow: hidden;
                    }

                    .jn-entry-footer {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        flex-wrap: wrap;
                        gap: 8px;
                        margin-top: 15px;
                        padding-top: 12px;
                        border-top: 1px solid var(--border-color, #EEE);
                    }

                    .jn-entry-actions {
                        display: flex;
                        gap: 7px;
                    }

                    .jn-small-btn {
                        border: 0;
                        background: var(--jn-bg);
                        color: var(--jn-text);
                        border-radius: 8px;
                        padding: 7px 10px;
                        font-size: 11px;
                        cursor: pointer;
                    }

                    .jn-empty {
                        text-align: center;
                        padding: 42px 15px;
                        border: 1px dashed var(--border-color, #DDD);
                        border-radius: 17px;
                        background: var(--jn-card);
                    }

                    .jn-empty p {
                        color: var(--jn-muted);
                        font-size: 12px;
                    }

                    .jn-modal {
                        display: none;
                        position: fixed;
                        inset: 0;
                        z-index: 9999;
                        background: rgba(0,0,0,.55);
                        align-items: center;
                        justify-content: center;
                        padding: 15px;
                    }

                    .jn-modal.open {
                        display: flex;
                    }

                    .jn-modal-box {
                        width: min(100%, 600px);
                        max-height: 90vh;
                        overflow-y: auto;
                        padding: 22px;
                        border-radius: 18px;
                        background: var(--jn-card);
                        color: var(--jn-text);
                    }

                    .jn-modal-box h3 {
                        margin-top: 0;
                    }

                    .jn-modal-actions {
                        display: flex;
                        justify-content: flex-end;
                        gap: 9px;
                        margin-top: 18px;
                    }

                    @media(max-width:700px) {
                        .jn-stats {
                            grid-template-columns: repeat(2, 1fr);
                        }

                        .jn-list {
                            grid-template-columns: 1fr;
                        }

                        .jn-editor-grid {
                            grid-template-columns: 1fr;
                        }

                        .jn-filter {
                            width: 100%;
                        }

                        .jn-header h2 {
                            font-size: 22px;
                        }
                    }

                    @media(prefers-reduced-motion: reduce) {
                        .journal-app *,
                        .journal-app *::before,
                        .journal-app *::after {
                            animation-duration: .01ms !important;
                            transition-duration: .01ms !important;
                        }
                    }
                </style>

                <div class="jn-header">
                    <div>
                        <h2>📖 Study Journal</h2>
                        <p>Reflect on your day and celebrate your progress.</p>
                    </div>

                    <button class="jn-btn jn-primary"
                        data-action="new">
                        + New Entry
                    </button>
                </div>

                <div class="jn-stats">
                    <div class="jn-stat">
                        <span>Total Entries</span>
                        <strong id="jn-total">0</strong>
                    </div>

                    <div class="jn-stat">
                        <span>This Month</span>
                        <strong id="jn-month">0</strong>
                    </div>

                    <div class="jn-stat">
                        <span>Active Days</span>
                        <strong id="jn-days">0</strong>
                    </div>

                    <div class="jn-stat">
                        <span>Total Words</span>
                        <strong id="jn-words">0</strong>
                    </div>
                </div>

                <section class="jn-editor" id="jn-editor">

                    <div class="jn-editor-heading">
                        <div>
                            <h3 id="jn-editor-title">
                                Today's Reflection
                            </h3>

                            <p id="jn-editor-date"></p>
                        </div>

                        <span style="font-size:24px">✍️</span>
                    </div>

                    <form id="jn-form">

                        <div class="jn-field">
                            <label for="jn-date">Journal Date</label>

                            <input
                                type="date"
                                class="jn-input"
                                id="jn-date"
                                required
                            >
                        </div>

                        <div class="jn-field">
                            <label for="jn-title">Entry Title</label>

                            <input
                                type="text"
                                class="jn-input"
                                id="jn-title"
                                maxlength="150"
                                placeholder="Give your day a title..."
                            >
                        </div>

                        <div class="jn-field">
                            <label>How are you feeling today?</label>

                            <div class="jn-mood-list">
                                <button type="button"
                                    class="jn-mood"
                                    data-mood="happy">
                                    😊 Happy
                                </button>

                                <button type="button"
                                    class="jn-mood"
                                    data-mood="motivated">
                                    🚀 Motivated
                                </button>

                                <button type="button"
                                    class="jn-mood"
                                    data-mood="calm">
                                    😌 Calm
                                </button>

                                <button type="button"
                                    class="jn-mood"
                                    data-mood="neutral">
                                    🙂 Neutral
                                </button>

                                <button type="button"
                                    class="jn-mood"
                                    data-mood="tired">
                                    😴 Tired
                                </button>
                            </div>
                        </div>

                        <div class="jn-field">
                            <label for="jn-content">
                                Write About Your Day
                            </label>

                            <textarea
                                class="jn-textarea jn-main-textarea"
                                id="jn-content"
                                maxlength="12000"
                                placeholder="What happened today? What did you work on?"
                            ></textarea>
                        </div>

                        <div class="jn-editor-grid">

                            <div class="jn-field">
                                <label for="jn-wins">
                                    🏆 Today's Wins
                                </label>

                                <textarea
                                    class="jn-textarea"
                                    id="jn-wins"
                                    maxlength="3000"
                                    placeholder="What did you accomplish?"
                                ></textarea>
                            </div>

                            <div class="jn-field">
                                <label for="jn-learned">
                                    💡 What I Learned
                                </label>

                                <textarea
                                    class="jn-textarea"
                                    id="jn-learned"
                                    maxlength="3000"
                                    placeholder="What new things did you learn?"
                                ></textarea>
                            </div>

                            <div class="jn-field">
                                <label for="jn-challenges">
                                    🎯 Challenges & Improvements
                                </label>

                                <textarea
                                    class="jn-textarea"
                                    id="jn-challenges"
                                    maxlength="3000"
                                    placeholder="What was difficult? What can improve?"
                                ></textarea>
                            </div>

                            <div class="jn-field">
                                <label for="jn-gratitude">
                                    💚 Gratitude Notes
                                </label>

                                <textarea
                                    class="jn-textarea"
                                    id="jn-gratitude"
                                    maxlength="3000"
                                    placeholder="What are you grateful for today?"
                                ></textarea>
                            </div>

                        </div>

                        <div style="
                            display:flex;
                            justify-content:space-between;
                            flex-wrap:wrap;
                            gap:8px;
                            color:var(--jn-muted);
                            font-size:11px
                        ">
                            <span id="jn-word-count">0 words</span>
                            <span>Saved only on this device</span>
                        </div>

                        <div class="jn-editor-actions">

                            <button type="button"
                                class="jn-btn jn-light"
                                data-action="clear">
                                Clear Form
                            </button>

                            <button type="submit"
                                class="jn-btn jn-primary"
                                id="jn-save-button">
                                Save Journal Entry
                            </button>

                        </div>

                    </form>
                </section>

                <div class="jn-header">
                    <div>
                        <h2 style="font-size:19px">
                            Journal History
                        </h2>

                        <p>Revisit your previous reflections.</p>
                    </div>
                </div>

                <div class="jn-toolbar">

                    <input
                        type="search"
                        class="jn-input jn-search"
                        id="jn-search"
                        placeholder="Search journal entries..."
                    >

                    <select class="jn-select jn-filter"
                        id="jn-filter">

                        <option value="all">All Entries</option>
                        <option value="today">Today</option>
                        <option value="month">This Month</option>
                    </select>

                </div>

                <div class="jn-list" id="jn-list"></div>

                <div class="jn-modal" id="jn-view-modal">
                    <div class="jn-modal-box">

                        <div style="
                            display:flex;
                            justify-content:space-between;
                            gap:10px
                        ">
                            <h3 id="jn-view-title"></h3>

                            <button class="jn-small-btn"
                                data-action="close-view">
                                ✕
                            </button>
                        </div>

                        <p id="jn-view-date"
                            style="color:var(--jn-muted);font-size:11px">
                        </p>

                        <div id="jn-view-content"></div>

                    </div>
                </div>

            </div>
        `;

        $("#jn-date").value = state.selectedDate;
        $("#jn-editor-date").textContent =
            formatDate(state.selectedDate);

        return true;
    }

    /* -----------------------------------------------------
       FORM HELPERS
    ----------------------------------------------------- */

    function getSelectedMood() {
        const selected = $(".jn-mood.active");

        return selected
            ? selected.dataset.mood
            : "neutral";
    }

    function setSelectedMood(mood) {
        $$(".jn-mood").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.mood === mood
            );
        });
    }

    function getFormData() {
        return {
            date: $("#jn-date").value,
            title: $("#jn-title").value.trim(),
            content: $("#jn-content").value.trim(),
            mood: getSelectedMood(),
            wins: $("#jn-wins").value.trim(),
            learned: $("#jn-learned").value.trim(),
            challenges: $("#jn-challenges").value.trim(),
            gratitude: $("#jn-gratitude").value.trim()
        };
    }

    function clearForm() {
        $("#jn-form").reset();

        state.editingId = null;
        state.selectedDate = getToday();

        $("#jn-date").value = state.selectedDate;

        $("#jn-editor-title").textContent =
            "Today's Reflection";

        $("#jn-editor-date").textContent =
            formatDate(state.selectedDate);

        $("#jn-save-button").textContent =
            "Save Journal Entry";

        setSelectedMood("neutral");
        updateWordCount();
    }

    function fillForm(entry) {
        state.editingId = entry.id;
        state.selectedDate = entry.date;

        $("#jn-date").value = entry.date;
        $("#jn-title").value = entry.title;
        $("#jn-content").value = entry.content;
        $("#jn-wins").value = entry.wins;
        $("#jn-learned").value = entry.learned;
        $("#jn-challenges").value = entry.challenges;
        $("#jn-gratitude").value = entry.gratitude;

        setSelectedMood(entry.mood);

        $("#jn-editor-title").textContent =
            "Edit Journal Entry";

        $("#jn-editor-date").textContent =
            formatDate(entry.date);

        $("#jn-save-button").textContent =
            "Update Journal Entry";

        updateWordCount();

        $("#jn-editor").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    /* -----------------------------------------------------
       WORD COUNT
    ----------------------------------------------------- */

    function updateWordCount() {
        const data = getFormData();

        const total = countWords([
            data.title,
            data.content,
            data.wins,
            data.learned,
            data.challenges,
            data.gratitude
        ].join(" "));

        $("#jn-word-count").textContent =
            `${total} words`;
    }

    /* -----------------------------------------------------
       SAVE ENTRY
    ----------------------------------------------------- */

    function saveEntry(event) {
        event.preventDefault();

        const data = getFormData();

        if (!data.date) {
            notify("Please select a journal date.", "error");
            return;
        }

        const hasContent = [
            data.title,
            data.content,
            data.wins,
            data.learned,
            data.challenges,
            data.gratitude
        ].some(Boolean);

        if (!hasContent) {
            notify("Write something before saving.", "error");
            return;
        }

        const existing = state.entries.find(entry =>
            entry.id === state.editingId
        );

        const duplicate = state.entries.find(entry =>
            entry.date === data.date &&
            entry.id !== state.editingId
        );

        if (duplicate) {
            const confirmed = window.confirm(
                "A journal entry already exists for this date. Replace it?"
            );

            if (!confirmed) return;

            state.entries = state.entries.filter(entry =>
                entry.id !== duplicate.id
            );
        }

        const entry = normalizeEntry({
            ...data,

            id: existing ? existing.id : uid(),

            createdAt: existing
                ? existing.createdAt
                : new Date().toISOString(),

            updatedAt: new Date().toISOString()
        });

        if (existing) {
            state.entries = state.entries.map(item =>
                item.id === existing.id ? entry : item
            );
        } else {
            state.entries.unshift(entry);
        }

        if (!saveEntries()) return;

        clearForm();
        renderAll();

        notify(
            existing
                ? "Journal entry updated."
                : "Journal entry saved."
        );
    }

    /* -----------------------------------------------------
       DELETE ENTRY
    ----------------------------------------------------- */

    function deleteEntry(id) {
        const confirmed = window.confirm(
            "Permanently delete this journal entry?"
        );

        if (!confirmed) return;

        state.entries = state.entries.filter(entry =>
            entry.id !== id
        );

        if (state.editingId === id) {
            clearForm();
        }

        saveEntries();
        renderAll();

        notify("Journal entry deleted.");
    }

    /* -----------------------------------------------------
       VIEW ENTRY
    ----------------------------------------------------- */

    function viewEntry(id) {
        const entry = state.entries.find(item =>
            item.id === id
        );

        if (!entry) return;

        $("#jn-view-title").textContent =
            entry.title || "Untitled Journal Entry";

        $("#jn-view-date").textContent =
            formatDate(entry.date);

        const sections = [
            ["Daily Reflection", entry.content],
            ["Today's Wins", entry.wins],
            ["What I Learned", entry.learned],
            ["Challenges & Improvements", entry.challenges],
            ["Gratitude Notes", entry.gratitude]
        ];

        $("#jn-view-content").innerHTML = `
            <div style="
                margin:15px 0;
                padding:10px;
                background:var(--jn-bg);
                border-radius:10px;
                font-size:12px
            ">
                Mood: ${escapeHTML(entry.mood)}
            </div>

            ${sections.filter(section => section[1]).map(section => `
                <section style="margin:18px 0">
                    <h4 style="font-size:13px;margin-bottom:7px">
                        ${escapeHTML(section[0])}
                    </h4>

                    <div style="
                        font-size:13px;
                        line-height:1.8;
                        white-space:pre-wrap;
                        overflow-wrap:anywhere;
                        color:var(--jn-muted)
                    ">
                        ${escapeHTML(section[1])}
                    </div>
                </section>
            `).join("")}
        `;

        $("#jn-view-modal").classList.add("open");
    }

    function closeView() {
        $("#jn-view-modal").classList.remove("open");
    }

    /* -----------------------------------------------------
       RENDER STATISTICS
    ----------------------------------------------------- */

    function renderStats() {
        const stats = getStats();

        $("#jn-total").textContent = stats.total;
        $("#jn-month").textContent = stats.month;
        $("#jn-days").textContent = stats.activeDays;
        $("#jn-words").textContent = stats.words;
    }

    /* -----------------------------------------------------
       RENDER HISTORY
    ----------------------------------------------------- */

    function renderEntries() {
        const container = $("#jn-list");

        if (!container) return;

        const entries = getFilteredEntries();

        if (!entries.length) {
            container.innerHTML = `
                <div class="jn-empty"
                    style="grid-column:1/-1">

                    <div style="font-size:35px">📔</div>

                    <h3>No Journal Entries Found</h3>

                    <p>
                        Start writing your first journal entry.
                    </p>
                </div>
            `;

            return;
        }

        const moods = {
            happy: "😊 Happy",
            motivated: "🚀 Motivated",
            calm: "😌 Calm",
            neutral: "🙂 Neutral",
            tired: "😴 Tired"
        };

        container.innerHTML = entries.map(entry => `
            <article class="jn-entry">

                <div class="jn-entry-top">
                    <span class="jn-date">
                        ${formatDate(entry.date)}
                    </span>

                    <span class="jn-mood-tag">
                        ${escapeHTML(
                            moods[entry.mood] || "🙂 Neutral"
                        )}
                    </span>
                </div>

                <h3>
                    ${escapeHTML(entry.title || "Untitled Entry")}
                </h3>

                <div class="jn-entry-content">
                    ${escapeHTML(
                        entry.content ||
                        entry.learned ||
                        entry.wins ||
                        "No main reflection added."
                    )}
                </div>

                <div class="jn-entry-footer">

                    <span style="
                        color:var(--jn-muted);
                        font-size:10px
                    ">
                        ${countWords(entry.content)} words
                    </span>

                    <div class="jn-entry-actions">

                        <button class="jn-small-btn"
                            data-action="view"
                            data-id="${escapeHTML(entry.id)}">
                            View
                        </button>

                        <button class="jn-small-btn"
                            data-action="edit"
                            data-id="${escapeHTML(entry.id)}">
                            Edit
                        </button>

                        <button class="jn-small-btn"
                            data-action="delete"
                            data-id="${escapeHTML(entry.id)}">
                            Delete
                        </button>

                    </div>
                </div>

            </article>
        `).join("");
    }

    /* -----------------------------------------------------
       RENDER ALL
    ----------------------------------------------------- */

    function renderAll() {
        renderStats();
        renderEntries();
    }

    /* -----------------------------------------------------
       EVENT HANDLERS
    ----------------------------------------------------- */

    function handleAction(action, element) {
        const id = element.dataset.id;

        switch (action) {
            case "new":
                clearForm();

                $("#jn-editor").scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
                break;

            case "clear":
                clearForm();
                break;

            case "view":
                viewEntry(id);
                break;

            case "close-view":
                closeView();
                break;

            case "edit": {
                const entry = state.entries.find(item =>
                    item.id === id
                );

                if (entry) fillForm(entry);
                break;
            }

            case "delete":
                deleteEntry(id);
                break;
        }
    }

    function bindEvents() {
        const container = $("#journal-container");

        if (!container || container.dataset.bound === "true") {
            return;
        }

        container.dataset.bound = "true";

        container.addEventListener("click", event => {
            const actionElement = event.target.closest(
                "[data-action]"
            );

            if (actionElement &&
                container.contains(actionElement)) {

                handleAction(
                    actionElement.dataset.action,
                    actionElement
                );

                return;
            }

            const moodButton = event.target.closest("[data-mood]");

            if (moodButton) {
                setSelectedMood(moodButton.dataset.mood);
            }
        });

        $("#jn-form").addEventListener(
            "submit",
            saveEntry
        );

        $("#jn-search").addEventListener("input", event => {
            state.search = event.target.value;
            renderEntries();
        });

        $("#jn-filter").addEventListener("change", event => {
            state.filter = event.target.value;
            renderEntries();
        });

        $("#jn-date").addEventListener("change", event => {
            state.selectedDate = event.target.value;

            const existing = getEntryByDate(
                state.selectedDate
            );

            if (existing) {
                fillForm(existing);
            } else {
                state.editingId = null;

                $("#jn-editor-title").textContent =
                    "New Journal Entry";

                $("#jn-editor-date").textContent =
                    formatDate(state.selectedDate);

                $("#jn-save-button").textContent =
                    "Save Journal Entry";
            }
        });

        [
            "#jn-title",
            "#jn-content",
            "#jn-wins",
            "#jn-learned",
            "#jn-challenges",
            "#jn-gratitude"
        ].forEach(selector => {
            $(selector).addEventListener(
                "input",
                updateWordCount
            );
        });

        $("#jn-view-modal").addEventListener("click", event => {
            if (event.target.id === "jn-view-modal") {
                closeView();
            }
        });
    }

    /* -----------------------------------------------------
       INITIALIZATION
    ----------------------------------------------------- */

    function init() {
        if (!window.FocuslyStorage) {
            console.warn("FocuslyStorage is not ready.");

            setTimeout(init, 500);
            return;
        }

        if (!createInterface()) return;

        loadEntries();
        bindEvents();
        setSelectedMood("neutral");
        renderAll();
        updateWordCount();

        console.log("Focusly Journal initialized.");
    }

    /* -----------------------------------------------------
       PUBLIC API
    ----------------------------------------------------- */

    window.FocuslyJournal = {
        init,
        refresh: renderAll,
        getEntries: () => [...state.entries],
        getStats,
        getEntryByDate,
        deleteEntry
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();