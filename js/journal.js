/* =========================================================
FOCUSLY — STUDY JOURNAL
File: js/journal.js
Storage: FocuslyStorage
Features:

- Create, edit and delete journal entries
- Daily reflection and mood tracking
- Wins, learning, challenges and gratitude
- Search and date filters
- Word counter and statistics
- Entry details modal
- Responsive and dark-mode friendly UI
  ========================================================= */

(function (window, document) {
"use strict";

const STORAGE_KEY = "journal";

const state = {
    entries: [],
    search: "",
    filter: "all",
    selectedDate: getToday(),
    editingId: null,
    initialized: false
};

const $ = (selector, root = document) =>
    root.querySelector(selector);

const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

/* =====================================================
   HELPERS
===================================================== */

function getToday() {
    const date = new Date();

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

function createId() {
    return "journal_" +
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9);
}

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );
}

function parseDate(value) {
    if (!value) return null;

    const parts = String(value).split("-").map(Number);

    if (
        parts.length !== 3 ||
        parts.some(Number.isNaN)
    ) {
        return null;
    }

    const date = new Date(
        parts[0],
        parts[1] - 1,
        parts[2]
    );

    if (
        date.getFullYear() !== parts[0] ||
        date.getMonth() !== parts[1] - 1 ||
        date.getDate() !== parts[2]
    ) {
        return null;
    }

    date.setHours(0, 0, 0, 0);

    return date;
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

function countWords(value) {
    const text = String(value || "").trim();

    if (!text) return 0;

    return text.split(/\s+/).filter(Boolean).length;
}

function notify(message, type = "success") {
    if (
        window.FocuslyApp &&
        typeof window.FocuslyApp.showToast === "function"
    ) {
        window.FocuslyApp.showToast(message, type);
    } else {
        console.log("[Focusly Journal]", message);
    }
}

function getMoodLabel(mood) {
    const moods = {
        happy: "😊 Happy",
        motivated: "🚀 Motivated",
        calm: "😌 Calm",
        neutral: "🙂 Neutral",
        tired: "😴 Tired"
    };

    return moods[mood] || moods.neutral;
}

/* =====================================================
   DATA NORMALIZATION
===================================================== */

function normalizeEntry(entry = {}) {
    const validDate = parseDate(entry.date);

    return {
        id: String(entry.id || createId()),

        date: validDate
            ? entry.date
            : getToday(),

        title: String(entry.title || ""),
        content: String(entry.content || ""),
        mood: String(entry.mood || "neutral"),
        wins: String(entry.wins || ""),
        learned: String(entry.learned || ""),
        challenges: String(entry.challenges || ""),
        gratitude: String(entry.gratitude || ""),

        createdAt:
            entry.createdAt || new Date().toISOString(),

        updatedAt:
            entry.updatedAt || new Date().toISOString()
    };
}

function loadEntries() {
    try {
        if (!window.FocuslyStorage) {
            throw new Error("FocuslyStorage is unavailable.");
        }

        const saved = window.FocuslyStorage.get(STORAGE_KEY);

        state.entries = Array.isArray(saved)
            ? saved.map(normalizeEntry)
            : [];

        return true;

    } catch (error) {
        console.error(
            "[Focusly Journal] Loading failed:",
            error
        );

        state.entries = [];

        notify(
            "Journal data could not be loaded.",
            "error"
        );

        return false;
    }
}

function saveEntries(entries = state.entries) {
    try {
        if (!window.FocuslyStorage) {
            throw new Error("FocuslyStorage is unavailable.");
        }

        window.FocuslyStorage.set(
            STORAGE_KEY,
            entries
        );

        return true;

    } catch (error) {
        console.error(
            "[Focusly Journal] Saving failed:",
            error
        );

        notify(
            "Unable to save your journal entry.",
            "error"
        );

        return false;
    }
}

/* =====================================================
   ENTRY HELPERS
===================================================== */

function getEntryById(id) {
    return state.entries.find(entry =>
        entry.id === id
    ) || null;
}

function getEntryByDate(date, excludeId = null) {
    return state.entries.find(entry =>
        entry.date === date &&
        entry.id !== excludeId
    ) || null;
}

function getEntriesForDate(date) {
    return state.entries.filter(entry =>
        entry.date === date
    );
}

function getCurrentMonthEntries() {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();

    return state.entries.filter(entry => {
        const date = parseDate(entry.date);

        return date &&
            date.getMonth() === month &&
            date.getFullYear() === year;
    });
}

function getRecentEntries() {
    return [...state.entries].sort((a, b) => {
        const dateDifference =
            b.date.localeCompare(a.date);

        if (dateDifference !== 0) {
            return dateDifference;
        }

        return b.updatedAt.localeCompare(a.updatedAt);
    });
}

/* =====================================================
   STATISTICS
===================================================== */

function getStats() {
    const today = getToday();

    const totalWords = state.entries.reduce(
        (total, entry) => {
            return total + countWords([
                entry.title,
                entry.content,
                entry.wins,
                entry.learned,
                entry.challenges,
                entry.gratitude
            ].join(" "));
        },
        0
    );

    const activeDays = new Set(
        state.entries.map(entry => entry.date)
    );

    return {
        total: state.entries.length,

        today: getEntriesForDate(today).length,

        month: getCurrentMonthEntries().length,

        words: totalWords,

        activeDays: activeDays.size
    };
}

/* =====================================================
   SEARCH AND FILTER
===================================================== */

function getFilteredEntries() {
    let entries = getRecentEntries();

    if (state.filter === "today") {
        entries = entries.filter(entry =>
            entry.date === getToday()
        );
    }

    if (state.filter === "month") {
        const currentMonthIds = new Set(
            getCurrentMonthEntries().map(entry => entry.id)
        );

        entries = entries.filter(entry =>
            currentMonthIds.has(entry.id)
        );
    }

    const query = state.search.trim().toLowerCase();

    if (query) {
        entries = entries.filter(entry => {
            const searchableText = [
                entry.title,
                entry.content,
                entry.mood,
                entry.wins,
                entry.learned,
                entry.challenges,
                entry.gratitude
            ].join(" ").toLowerCase();

            return searchableText.includes(query);
        });
    }

    return entries;
}

/* =====================================================
   INTERFACE
===================================================== */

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
                    --jn-border: var(--border-color, #E8EAF0);

                    color: var(--jn-text);
                    padding: 8px 0 35px;
                    width: 100%;
                    min-width: 0;
                }

                .journal-app *,
                .journal-app *::before,
                .journal-app *::after {
                    box-sizing: border-box;
                }

                .journal-app button,
                .journal-app input,
                .journal-app textarea,
                .journal-app select {
                    font-family: inherit;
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
                    line-height: 1.6;
                }

                .jn-btn {
                    border: 0;
                    border-radius: 11px;
                    padding: 11px 16px;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                    transition:
                        transform .2s ease,
                        opacity .2s ease,
                        box-shadow .2s ease;
                }

                .jn-btn:hover {
                    transform: translateY(-2px);
                }

                .jn-btn:focus-visible,
                .jn-small-btn:focus-visible,
                .jn-mood:focus-visible {
                    outline: 3px solid rgba(81,70,229,.3);
                    outline-offset: 2px;
                }

                .jn-primary {
                    background: var(--jn-primary);
                    color: #FFFFFF;
                    box-shadow: 0 5px 14px rgba(81,70,229,.16);
                }

                .jn-light {
                    background: var(--jn-bg);
                    color: var(--jn-text);
                    border: 1px solid var(--jn-border);
                }

                .jn-stats {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                    margin-bottom: 20px;
                }

                .jn-stat {
                    background: var(--jn-card);
                    border: 1px solid var(--jn-border);
                    border-radius: 16px;
                    padding: 17px;
                    min-width: 0;
                    transition: transform .2s ease;
                }

                .jn-stat:hover {
                    transform: translateY(-2px);
                }

                .jn-stat span {
                    color: var(--jn-muted);
                    font-size: 12px;
                }

                .jn-stat strong {
                    display: block;
                    margin-top: 9px;
                    font-size: 24px;
                    overflow-wrap: anywhere;
                }

                .jn-editor {
                    background: var(--jn-card);
                    border: 1px solid var(--jn-border);
                    border-radius: 18px;
                    padding: 20px;
                    margin-bottom: 22px;
                }

                .jn-editor-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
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
                    min-width: 0;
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
                    min-width: 0;
                    padding: 12px;
                    border-radius: 11px;
                    border: 1px solid var(--jn-border);
                    background: var(--jn-card);
                    color: var(--jn-text);
                    font-size: 13px;
                    outline: none;
                    transition: border-color .2s ease, box-shadow .2s ease;
                }

                .jn-input:focus,
                .jn-textarea:focus,
                .jn-select:focus {
                    border-color: var(--jn-primary);
                    box-shadow: 0 0 0 3px rgba(81,70,229,.10);
                }

                .jn-textarea {
                    min-height: 100px;
                    resize: vertical;
                    line-height: 1.7;
                }

                .jn-main-textarea {
                    min-height: 180px;
                }

                .jn-mood-list {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                }

                .jn-mood {
                    border: 1px solid var(--jn-border);
                    background: var(--jn-bg);
                    color: var(--jn-text);
                    padding: 10px 13px;
                    border-radius: 12px;
                    cursor: pointer;
                    font-size: 12px;
                    transition: .2s ease;
                }

                .jn-mood:hover {
                    border-color: var(--jn-primary);
                }

                .jn-mood.active {
                    background: rgba(81,70,229,.12);
                    border-color: var(--jn-primary);
                    color: var(--jn-primary);
                    font-weight: 700;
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
                    border: 1px solid var(--jn-border);
                    border-radius: 17px;
                    padding: 17px;
                    min-width: 0;
                    transition:
                        transform .2s ease,
                        box-shadow .2s ease;
                }

                .jn-entry:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 8px 24px rgba(20,25,50,.06);
                }

                .jn-entry-top {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    flex-wrap: wrap;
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
                    overflow-wrap: anywhere;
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
                    border-top: 1px solid var(--jn-border);
                }

                .jn-entry-actions {
                    display: flex;
                    flex-wrap: wrap;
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
                    transition: background .2s ease;
                }

                .jn-small-btn:hover {
                    background: rgba(81,70,229,.12);
                }

                .jn-delete-btn:hover {
                    background: rgba(220,60,60,.12);
                    color: #D94A4A;
                }

                .jn-empty {
                    text-align: center;
                    padding: 42px 15px;
                    border: 1px dashed var(--jn-border);
                    border-radius: 17px;
                    background: var(--jn-card);
                    grid-column: 1 / -1;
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
                    box-shadow: 0 20px 60px rgba(0,0,0,.2);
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

                .jn-view-section {
                    margin: 18px 0;
                }

                .jn-view-section h4 {
                    font-size: 13px;
                    margin: 0 0 7px;
                }

                .jn-view-section p {
                    font-size: 13px;
                    line-height: 1.8;
                    white-space: pre-wrap;
                    overflow-wrap: anywhere;
                    color: var(--jn-muted);
                    margin: 0;
                }

                @media(max-width: 900px) {
                    .jn-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                }

                @media(max-width: 700px) {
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

                    .jn-editor {
                        padding: 15px;
                    }

                    .jn-stat {
                        padding: 14px;
                    }

                    .jn-stat strong {
                        font-size: 21px;
                    }
                }

                @media(max-width: 380px) {
                    .jn-stats {
                        gap: 8px;
                    }

                    .jn-stat {
                        padding: 11px;
                    }

                    .jn-stat span {
                        font-size: 11px;
                    }

                    .jn-stat strong {
                        font-size: 19px;
                    }

                    .jn-editor-actions .jn-btn {
                        flex: 1;
                    }
                }

                @media(prefers-reduced-motion: reduce) {
                    .journal-app *,
                    .journal-app *::before,
                    .journal-app *::after {
                        animation-duration: .01ms !important;
                        transition-duration: .01ms !important;
                        scroll-behavior: auto !important;
                    }
                }
            </style>

            <div class="jn-header">
                <div>
                    <h2>📖 Study Journal</h2>
                    <p>Reflect on your day and celebrate your progress.</p>
                </div>

                <button
                    type="button"
                    class="jn-btn jn-primary"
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

                    <span aria-hidden="true" style="font-size:24px">
                        ✍️
                    </span>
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
                            <button type="button" class="jn-mood"
                                data-mood="happy">😊 Happy</button>

                            <button type="button" class="jn-mood"
                                data-mood="motivated">🚀 Motivated</button>

                            <button type="button" class="jn-mood"
                                data-mood="calm">😌 Calm</button>

                            <button type="button" class="jn-mood"
                                data-mood="neutral">🙂 Neutral</button>

                            <button type="button" class="jn-mood"
                                data-mood="tired">😴 Tired</button>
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
                            <label for="jn-wins">🏆 Today's Wins</label>

                            <textarea
                                class="jn-textarea"
                                id="jn-wins"
                                maxlength="3000"
                                placeholder="What did you accomplish?"
                            ></textarea>
                        </div>

                        <div class="jn-field">
                            <label for="jn-learned">💡 What I Learned</label>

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
                            <label for="jn-gratitude">💚 Gratitude Notes</label>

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

                        <button
                            type="button"
                            class="jn-btn jn-light"
                            data-action="clear">
                            Clear Form
                        </button>

                        <button
                            type="submit"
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
                    aria-label="Search journal entries"
                >

                <select
                    class="jn-select jn-filter"
                    id="jn-filter"
                    aria-label="Filter journal entries">

                    <option value="all">All Entries</option>
                    <option value="today">Today</option>
                    <option value="month">This Month</option>

                </select>

            </div>

            <div class="jn-list" id="jn-list"></div>

            <div
                class="jn-modal"
                id="jn-view-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="jn-view-title">

                <div class="jn-modal-box">

                    <div style="
                        display:flex;
                        justify-content:space-between;
                        align-items:center;
                        gap:10px
                    ">
                        <h3 id="jn-view-title"></h3>

                        <button
                            type="button"
                            class="jn-small-btn"
                            data-action="close-view"
                            aria-label="Close journal entry">
                            ✕
                        </button>
                    </div>

                    <p
                        id="jn-view-date"
                        style="color:var(--jn-muted);font-size:11px">
                    </p>

                    <div id="jn-view-content"></div>

                    <div class="jn-modal-actions">
                        <button
                            type="button"
                            class="jn-btn jn-light"
                            data-action="close-view">
                            Close
                        </button>
                    </div>

                </div>
            </div>

        </div>
    `;

    $("#jn-date").value = state.selectedDate;

    $("#jn-editor-date").textContent =
        formatDate(state.selectedDate);

    return true;
}

/* =====================================================
   FORM HELPERS
===================================================== */

function getSelectedMood() {
    const selected = $(".jn-mood.active");

    return selected
        ? selected.dataset.mood
        : "neutral";
}

function setSelectedMood(mood) {
    $$(".jn-mood").forEach(button => {
        const active =
            button.dataset.mood === mood;

        button.classList.toggle("active", active);

        button.setAttribute(
            "aria-pressed",
            active ? "true" : "false"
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

function resetFormFields() {
    $("#jn-form").reset();

    setSelectedMood("neutral");

    updateWordCount();
}

function clearForm(options = {}) {
    state.editingId = null;

    state.selectedDate =
        options.date || getToday();

    resetFormFields();

    $("#jn-date").value = state.selectedDate;

    $("#jn-editor-title").textContent =
        state.selectedDate === getToday()
            ? "Today's Reflection"
            : "New Journal Entry";

    $("#jn-editor-date").textContent =
        formatDate(state.selectedDate);

    $("#jn-save-button").textContent =
        "Save Journal Entry";
}

function fillForm(entry) {
    if (!entry) return;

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

/* =====================================================
   WORD COUNT
===================================================== */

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

    const counter = $("#jn-word-count");

    if (counter) {
        counter.textContent = `${total} words`;
    }
}

/* =====================================================
   SAVE ENTRY
===================================================== */

function saveEntry(event) {
    event.preventDefault();

    const data = getFormData();

    if (!parseDate(data.date)) {
        notify("Please select a valid journal date.", "error");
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

    const existing = state.editingId
        ? getEntryById(state.editingId)
        : null;

    const duplicate = getEntryByDate(
        data.date,
        state.editingId
    );

    if (duplicate) {
        const confirmed = window.confirm(
            "A journal entry already exists for this date. Replace it?"
        );

        if (!confirmed) return;
    }

    const now = new Date().toISOString();

    const entry = normalizeEntry({
        ...data,

        id: existing
            ? existing.id
            : createId(),

        createdAt: existing
            ? existing.createdAt
            : now,

        updatedAt: now
    });

    let updatedEntries;

    if (existing) {
        updatedEntries = state.entries.map(item =>
            item.id === existing.id
                ? entry
                : item
        );
    } else {
        updatedEntries = [...state.entries];
    }

    if (duplicate) {
        updatedEntries = updatedEntries.filter(item =>
            item.id !== duplicate.id
        );
    }

    if (!existing) {
        updatedEntries.unshift(entry);
    }

    if (!saveEntries(updatedEntries)) {
        return;
    }

    state.entries = updatedEntries;

    clearForm();

    renderAll();

    notify(
        existing
            ? "Journal entry updated."
            : duplicate
                ? "Journal entry replaced."
                : "Journal entry saved."
    );
}

/* =====================================================
   DELETE ENTRY
===================================================== */

function deleteEntry(id) {
    const entry = getEntryById(id);

    if (!entry) return false;

    const confirmed = window.confirm(
        "Permanently delete this journal entry?"
    );

    if (!confirmed) return false;

    const updatedEntries = state.entries.filter(item =>
        item.id !== id
    );

    if (!saveEntries(updatedEntries)) {
        return false;
    }

    state.entries = updatedEntries;

    if (state.editingId === id) {
        clearForm();
    }

    renderAll();

    notify("Journal entry deleted.");

    return true;
}

/* =====================================================
   VIEW ENTRY
===================================================== */

function viewEntry(id) {
    const entry = getEntryById(id);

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

    const content = $("#jn-view-content");

    content.innerHTML = `
        <div style="
            margin:15px 0;
            padding:10px;
            background:var(--jn-bg);
            border-radius:10px;
            font-size:12px
        ">
            Mood: ${escapeHTML(getMoodLabel(entry.mood))}
        </div>

        ${sections
            .filter(section => section[1])
            .map(section => `
                <section class="jn-view-section">
                    <h4>${escapeHTML(section[0])}</h4>

                    <p>${escapeHTML(section[1])}</p>
                </section>
            `).join("")}

    `;

    $("#jn-view-modal").classList.add("open");

    document.body.style.overflow = "hidden";
}

function closeView() {
    const modal = $("#jn-view-modal");

    if (!modal) return;

    modal.classList.remove("open");

    document.body.style.overflow = "";
}

/* =====================================================
   RENDER STATISTICS
===================================================== */

function renderStats() {
    const stats = getStats();

    $("#jn-total").textContent = stats.total;
    $("#jn-month").textContent = stats.month;
    $("#jn-days").textContent = stats.activeDays;
    $("#jn-words").textContent = stats.words;
}

/* =====================================================
   RENDER HISTORY
===================================================== */

function renderEntries() {
    const container = $("#jn-list");

    if (!container) return;

    const entries = getFilteredEntries();

    if (!entries.length) {
        const hasSearch =
            state.search.trim().length > 0;

        container.innerHTML = `
            <div class="jn-empty">

                <div style="font-size:35px">📔</div>

                <h3>
                    ${hasSearch
                        ? "No Matching Entries"
                        : "No Journal Entries Found"}
                </h3>

                <p>
                    ${hasSearch
                        ? "Try a different search term."
                        : "Start writing your first journal entry."}
                </p>

            </div>
        `;

        return;
    }

    container.innerHTML = entries.map(entry => `
        <article class="jn-entry">

            <div class="jn-entry-top">
                <span class="jn-date">
                    ${escapeHTML(formatDate(entry.date))}
                </span>

                <span class="jn-mood-tag">
                    ${escapeHTML(getMoodLabel(entry.mood))}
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
                    entry.challenges ||
                    entry.gratitude ||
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

                    <button
                        type="button"
                        class="jn-small-btn"
                        data-action="view"
                        data-id="${escapeHTML(entry.id)}">
                        View
                    </button>

                    <button
                        type="button"
                        class="jn-small-btn"
                        data-action="edit"
                        data-id="${escapeHTML(entry.id)}">
                        Edit
                    </button>

                    <button
                        type="button"
                        class="jn-small-btn jn-delete-btn"
                        data-action="delete"
                        data-id="${escapeHTML(entry.id)}">
                        Delete
                    </button>

                </div>

            </div>

        </article>
    `).join("");
}

/* =====================================================
   RENDER ALL
===================================================== */

function renderAll() {
    renderStats();
    renderEntries();
}

/* =====================================================
   ACTION HANDLER
===================================================== */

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

        case "edit":
            fillForm(getEntryById(id));
            break;

        case "delete":
            deleteEntry(id);
            break;
    }
}

/* =====================================================
   EVENT BINDING
===================================================== */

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

        if (
            actionElement &&
            container.contains(actionElement)
        ) {
            handleAction(
                actionElement.dataset.action,
                actionElement
            );

            return;
        }

        const moodButton = event.target.closest("[data-mood]");

        if (
            moodButton &&
            container.contains(moodButton)
        ) {
            setSelectedMood(moodButton.dataset.mood);
        }
    });

    $("#jn-form").addEventListener(
        "submit",
        saveEntry
    );

    $("#jn-search").addEventListener(
        "input",
        event => {
            state.search = event.target.value;
            renderEntries();
        }
    );

    $("#jn-filter").addEventListener(
        "change",
        event => {
            state.filter = event.target.value;
            renderEntries();
        }
    );

    $("#jn-date").addEventListener(
        "change",
        event => {
            const selectedDate = event.target.value;

            if (!parseDate(selectedDate)) {
                notify("Please select a valid date.", "error");
                return;
            }

            const existing = getEntryByDate(selectedDate);

            if (existing) {
                fillForm(existing);
            } else {
                clearForm({
                    date: selectedDate
                });
            }
        }
    );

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

    $("#jn-view-modal").addEventListener(
        "click",
        event => {
            if (event.target.id === "jn-view-modal") {
                closeView();
            }
        }
    );

    document.addEventListener(
        "keydown",
        handleKeyboard
    );
}

function handleKeyboard(event) {
    if (event.key === "Escape") {
        const modal = $("#jn-view-modal");

        if (modal && modal.classList.contains("open")) {
            closeView();
        }
    }
}

/* =====================================================
   INITIALIZATION
===================================================== */

function init() {
    if (state.initialized) {
        return;
    }

    if (!window.FocuslyStorage) {
        console.warn(
            "[Focusly Journal] Waiting for FocuslyStorage..."
        );

        setTimeout(init, 300);

        return;
    }

    if (!createInterface()) {
        return;
    }

    loadEntries();

    bindEvents();

    setSelectedMood("neutral");

    renderAll();

    updateWordCount();

    state.initialized = true;

    console.log(
        "[Focusly Journal] Initialized successfully."
    );
}

/* =====================================================
   PUBLIC API
===================================================== */

window.FocuslyJournal = {
    init,

    refresh: renderAll,

    getEntries: () => [...state.entries],

    getStats,

    getEntryByDate,

    getEntryById,

    deleteEntry,

    getFilteredEntries
};

/* =====================================================
   STARTUP
===================================================== */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        init,
        { once: true }
    );
} else {
    init();
}

})(window, document);