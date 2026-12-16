/* ============================================================
   FOCUSLY — REVISION CENTER
   File: js/revision.js
   Version: 5.0.0
   Storage key: revision
   ============================================================ */

(function (window, document) {
    "use strict";

    const STORAGE_KEY = "revision";
    const STYLE_ID = "focusly-revision-styles";

    const state = {
        revisions: [],
        subjects: [],
        chapters: [],
        filter: "all",
        search: "",
        sort: "dueDate",
        editingId: null,
        initialized: false,
        previousFocus: null,
        previousBodyOverflow: ""
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const storage = () => window.FocuslyStorage;

    const uid = () =>
        "revision_" +
        Date.now() +
        "_" +
        Math.random().toString(36).slice(2, 10);

    /* =====================================================
       UTILITIES
    ===================================================== */

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function todayKey() {
        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function parseDate(value) {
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
    }

    function formatDate(value) {
        const date = parseDate(value);

        if (!date) return "No date";

        return date.toLocaleDateString("en-US", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        document.dispatchEvent(
            new CustomEvent("focusly:toast", {
                detail: { message, type }
            })
        );
    }

    function safeGet(key) {
        try {
            if (!storage()) return [];

            const result = storage().get(key);
            return result ?? [];

        } catch (error) {
            console.error(`[Revision] Could not read ${key}:`, error);
            return [];
        }
    }

    function saveData() {
        try {
            if (!storage()) return false;

            return storage().set(
                STORAGE_KEY,
                state.revisions
            ) !== false;

        } catch (error) {
            console.error("[Revision] Save failed:", error);
            return false;
        }
    }

    function emitUpdate(action) {
        const detail = {
            source: "revision",
            action,
            total: state.revisions.length,
            completed: state.revisions.filter(
                item => item.completed
            ).length,
            timestamp: Date.now()
        };

        [
            "focusly:revision-updated",
            "focusly:data-changed"
        ].forEach(eventName => {
            document.dispatchEvent(
                new CustomEvent(eventName, { detail })
            );
        });
    }

    function normalizeRevision(item) {
        if (!item || typeof item !== "object") {
            return null;
        }

        const title = String(item.title || "").trim();

        if (!title) return null;

        const priority = ["low", "medium", "high"].includes(
            item.priority
        )
            ? item.priority
            : "medium";

        const dueDate = parseDate(item.dueDate)
            ? item.dueDate
            : "";

        return {
            ...item,
            id: String(item.id || uid()),
            title: title.slice(0, 120),
            subjectId: item.subjectId == null
                ? ""
                : String(item.subjectId),
            chapterId: item.chapterId == null
                ? ""
                : String(item.chapterId),
            dueDate,
            priority,
            notes: String(item.notes || "").slice(0, 2000),
            completed: Boolean(item.completed),
            completedAt: item.completedAt || null,
            history: Array.isArray(item.history)
                ? item.history.slice(-100)
                : [],
            createdAt: Number(item.createdAt) || Date.now(),
            updatedAt: Number(item.updatedAt) || null
        };
    }

    /* =====================================================
       DATA
    ===================================================== */

    function loadData() {
        if (!storage()) return false;

        const revisions = safeGet(STORAGE_KEY);
        const subjects = safeGet("subjects");
        const chapters = safeGet("chapters");

        state.revisions = Array.isArray(revisions)
            ? revisions.map(normalizeRevision).filter(Boolean)
            : [];

        state.subjects = Array.isArray(subjects)
            ? subjects.filter(item =>
                item && item.id !== undefined
            )
            : [];

        state.chapters = Array.isArray(chapters)
            ? chapters.filter(item =>
                item && item.id !== undefined
            )
            : [];

        return true;
    }

    function getSubjectName(subjectId) {
        if (!subjectId) return "General";

        const subject = state.subjects.find(item =>
            String(item.id) === String(subjectId)
        );

        return subject?.name || "General";
    }

    function getChapterName(chapterId) {
        if (!chapterId) return "";

        const chapter = state.chapters.find(item =>
            String(item.id) === String(chapterId)
        );

        return chapter?.title || chapter?.name || "";
    }

    function getStatus(revision) {
        if (revision.completed) return "completed";

        if (!revision.dueDate) return "pending";

        const today = todayKey();

        if (revision.dueDate < today) return "overdue";
        if (revision.dueDate === today) return "today";

        return "upcoming";
    }

    function getStatusLabel(status) {
        const labels = {
            completed: "Completed",
            overdue: "Overdue",
            today: "Due Today",
            upcoming: "Upcoming",
            pending: "Pending"
        };

        return labels[status] || "Pending";
    }

    /* =====================================================
       FILTER AND SORT
    ===================================================== */

    function getFilteredRevisions() {
        let result = [...state.revisions];

        if (state.filter !== "all") {
            result = result.filter(item => {
                const status = getStatus(item);

                if (state.filter === "pending") {
                    return status !== "completed";
                }

                return status === state.filter;
            });
        }

        if (state.search) {
            const query = state.search.toLowerCase();

            result = result.filter(item => {
                const searchable = [
                    item.title,
                    item.notes,
                    getSubjectName(item.subjectId),
                    getChapterName(item.chapterId)
                ].join(" ").toLowerCase();

                return searchable.includes(query);
            });
        }

        if (state.sort === "dueDate") {
            result.sort((a, b) =>
                (a.dueDate || "9999-12-31").localeCompare(
                    b.dueDate || "9999-12-31"
                )
            );

        } else if (state.sort === "priority") {
            const order = {
                high: 0,
                medium: 1,
                low: 2
            };

            result.sort((a, b) =>
                (order[a.priority] ?? 3) -
                (order[b.priority] ?? 3)
            );

        } else if (state.sort === "newest") {
            result.sort((a, b) =>
                Number(b.createdAt || 0) -
                Number(a.createdAt || 0)
            );

        } else if (state.sort === "name") {
            result.sort((a, b) =>
                a.title.localeCompare(b.title)
            );
        }

        return result;
    }

    /* =====================================================
       INTERFACE
    ===================================================== */

    function createInterface() {
        const page = $("#page-revision");

        if (!page) return false;

        let container = $("#revision-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "revision-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <section class="fr-wrapper">

                <header class="fr-heading">
                    <div>
                        <span class="fr-eyebrow">
                            LEARN · RECALL · IMPROVE
                        </span>

                        <h2>Revision Center</h2>

                        <p>
                            Organize your revision schedule and
                            strengthen your learning.
                        </p>
                    </div>

                    <button
                        type="button"
                        class="fr-primary-btn"
                        id="fr-add"
                    >
                        ＋ Add Revision
                    </button>
                </header>

                <div class="fr-stats">

                    <article class="fr-stat">
                        <span>📚</span>
                        <strong id="fr-total">0</strong>
                        <small>Total Topics</small>
                    </article>

                    <article class="fr-stat">
                        <span>📅</span>
                        <strong id="fr-today">0</strong>
                        <small>Due Today</small>
                    </article>

                    <article class="fr-stat">
                        <span>⚠️</span>
                        <strong id="fr-overdue">0</strong>
                        <small>Overdue</small>
                    </article>

                    <article class="fr-stat">
                        <span>✅</span>
                        <strong id="fr-completed">0</strong>
                        <small>Completed</small>
                    </article>

                </div>

                <article class="fr-progress-card">

                    <div class="fr-progress-heading">
                        <div>
                            <span class="fr-eyebrow">
                                YOUR PROGRESS
                            </span>

                            <h3>Revision Completion</h3>
                        </div>

                        <strong id="fr-percentage">0%</strong>
                    </div>

                    <div
                        class="fr-progress-track"
                        role="progressbar"
                        aria-label="Revision completion"
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow="0"
                        id="fr-progress-bar"
                    >
                        <div id="fr-progress-fill"></div>
                    </div>

                    <p id="fr-progress-text">
                        Complete your first revision to see progress.
                    </p>

                </article>

                <div class="fr-toolbar">

                    <div class="fr-search">
                        <span aria-hidden="true">⌕</span>

                        <input
                            type="search"
                            id="fr-search"
                            placeholder="Search topics, subjects..."
                            aria-label="Search revisions"
                        >
                    </div>

                    <select id="fr-sort" aria-label="Sort revisions">
                        <option value="dueDate">Sort by due date</option>
                        <option value="priority">Sort by priority</option>
                        <option value="newest">Newest first</option>
                        <option value="name">Sort by name</option>
                    </select>

                </div>

                <div
                    class="fr-filters"
                    role="group"
                    aria-label="Filter revisions"
                >
                    <button class="active"
                        data-filter="all"
                        aria-pressed="true">All</button>

                    <button data-filter="today"
                        aria-pressed="false">Today</button>

                    <button data-filter="overdue"
                        aria-pressed="false">Overdue</button>

                    <button data-filter="upcoming"
                        aria-pressed="false">Upcoming</button>

                    <button data-filter="pending"
                        aria-pressed="false">Pending</button>

                    <button data-filter="completed"
                        aria-pressed="false">Completed</button>
                </div>

                <div
                    id="fr-list"
                    class="fr-list"
                    aria-live="polite"
                ></div>

                <div class="fr-modal" id="fr-modal" hidden>

                    <div class="fr-backdrop" data-close></div>

                    <div
                        class="fr-modal-box"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="fr-modal-title"
                    >

                        <div class="fr-modal-heading">
                            <div>
                                <span class="fr-eyebrow">
                                    REVISION DETAILS
                                </span>

                                <h3 id="fr-modal-title">
                                    Add Revision
                                </h3>
                            </div>

                            <button
                                type="button"
                                class="fr-close"
                                data-close
                                aria-label="Close dialog"
                            >×</button>
                        </div>

                        <form id="fr-form">

                            <label>
                                Topic Name *

                                <input
                                    type="text"
                                    id="fr-title"
                                    maxlength="120"
                                    placeholder="e.g. Algebra — Linear Equations"
                                    required
                                >
                            </label>

                            <div class="fr-form-grid">

                                <label>
                                    Subject

                                    <select id="fr-subject">
                                        <option value="">General</option>
                                    </select>
                                </label>

                                <label>
                                    Chapter

                                    <select id="fr-chapter">
                                        <option value="">No Chapter</option>
                                    </select>
                                </label>

                            </div>

                            <div class="fr-form-grid">

                                <label>
                                    Revision Date *

                                    <input
                                        type="date"
                                        id="fr-date"
                                        required
                                    >
                                </label>

                                <label>
                                    Priority

                                    <select id="fr-priority">
                                        <option value="low">Low</option>
                                        <option value="medium" selected>
                                            Medium
                                        </option>
                                        <option value="high">High</option>
                                    </select>
                                </label>

                            </div>

                            <label>
                                Study Notes

                                <textarea
                                    id="fr-notes"
                                    rows="4"
                                    maxlength="2000"
                                    placeholder="Important points to remember..."
                                ></textarea>
                            </label>

                            <div class="fr-form-actions">

                                <button
                                    type="button"
                                    class="fr-secondary-btn"
                                    data-close
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    class="fr-primary-btn"
                                    id="fr-save"
                                >
                                    Save Revision
                                </button>

                            </div>

                        </form>
                    </div>
                </div>

            </section>
        `;

        injectStyles();
        populateSubjects();

        return true;
    }

    /* =====================================================
       COMPONENT STYLES
    ===================================================== */

    function injectStyles() {
        if ($("#" + STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `
            .fr-wrapper {
                padding: 8px 0 32px;
                color: var(--text-primary, #243047);
            }

            .fr-wrapper *,
            .fr-wrapper *::before,
            .fr-wrapper *::after {
                box-sizing: border-box;
            }

            .fr-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 16px;
                margin-bottom: 22px;
            }

            .fr-eyebrow {
                display: block;
                margin-bottom: 7px;
                color: #6558df;
                font-size: 10px;
                font-weight: 800;
                letter-spacing: 1.3px;
            }

            .fr-heading h2 {
                margin: 0 0 7px;
                font-size: clamp(22px, 3vw, 30px);
                font-weight: 800;
            }

            .fr-heading p {
                margin: 0;
                color: var(--text-muted, #8490a3);
                font-size: 13px;
                line-height: 1.6;
            }

            .fr-primary-btn,
            .fr-secondary-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                min-height: 40px;
                padding: 11px 16px;
                border: 0;
                border-radius: 10px;
                font: inherit;
                font-size: 12px;
                font-weight: 750;
                cursor: pointer;
                transition: transform .2s, box-shadow .2s;
            }

            .fr-primary-btn {
                color: #fff;
                background: linear-gradient(135deg, #6658e8, #5146d5);
                box-shadow: 0 5px 14px rgba(81,70,213,.16);
            }

            .fr-primary-btn:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 18px rgba(81,70,213,.22);
            }

            .fr-secondary-btn {
                color: var(--text-primary, #243047);
                background: var(--bg-secondary, #f0f1f7);
                border: 1px solid var(--border-color, #e7e9f1);
            }

            .fr-stats {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 12px;
                margin-bottom: 17px;
            }

            .fr-stat {
                display: grid;
                grid-template-columns: auto 1fr;
                align-items: center;
                column-gap: 11px;
                padding: 15px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 14px;
                background: var(--card-bg, var(--surface, #fff));
                min-width: 0;
            }

            .fr-stat > span {
                grid-row: span 2;
                display: grid;
                place-items: center;
                width: 38px;
                height: 38px;
                border-radius: 11px;
                background: rgba(101,88,223,.09);
                font-size: 19px;
            }

            .fr-stat strong {
                font-size: 21px;
                font-weight: 850;
            }

            .fr-stat small {
                color: var(--text-muted, #8490a3);
                font-size: 10px;
            }

            .fr-progress-card {
                padding: 18px;
                margin-bottom: 18px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 15px;
                background: var(--card-bg, var(--surface, #fff));
            }

            .fr-progress-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
            }

            .fr-progress-heading h3 {
                margin: 0;
                font-size: 15px;
            }

            .fr-progress-heading > strong {
                color: #6558df;
                font-size: 23px;
            }

            .fr-progress-track {
                height: 9px;
                margin-top: 16px;
                overflow: hidden;
                border-radius: 20px;
                background: var(--bg-secondary, #eceef5);
            }

            .fr-progress-track > div {
                width: 0;
                height: 100%;
                border-radius: inherit;
                background: linear-gradient(90deg, #5146e5, #27b7a5);
                transition: width .4s ease;
            }

            .fr-progress-card > p {
                margin: 10px 0 0;
                color: var(--text-muted, #8490a3);
                font-size: 11px;
            }

            .fr-toolbar {
                display: flex;
                gap: 12px;
                margin-bottom: 14px;
            }

            .fr-search {
                display: flex;
                flex: 1;
                align-items: center;
                gap: 9px;
                min-width: 0;
                min-height: 43px;
                padding: 0 12px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 10px;
                background: var(--card-bg, var(--surface, #fff));
            }

            .fr-search span {
                color: var(--text-muted, #8490a3);
                font-size: 20px;
            }

            .fr-search input {
                width: 100%;
                min-width: 0;
                border: 0;
                outline: 0;
                background: transparent;
                color: inherit;
                font: inherit;
                font-size: 12px;
            }

            .fr-toolbar select,
            .fr-modal input,
            .fr-modal select,
            .fr-modal textarea {
                min-width: 0;
                padding: 11px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 9px;
                background: var(--card-bg, var(--surface, #fff));
                color: inherit;
                font: inherit;
                font-size: 12px;
            }

            .fr-filters {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-bottom: 17px;
            }

            .fr-filters button {
                min-height: 33px;
                padding: 8px 12px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 20px;
                background: var(--card-bg, var(--surface, #fff));
                color: var(--text-muted, #8490a3);
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
            }

            .fr-filters button.active {
                color: white;
                background: #5146e5;
                border-color: #5146e5;
            }

            .fr-list {
                display: grid;
                gap: 12px;
            }

            .fr-card {
                min-width: 0;
                padding: 16px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 14px;
                background: var(--card-bg, var(--surface, #fff));
                transition: transform .2s, box-shadow .2s;
            }

            .fr-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 7px 20px rgba(30,40,70,.06);
            }

            .fr-card-top {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                gap: 12px;
            }

            .fr-card h3 {
                margin: 0 0 7px;
                font-size: 15px;
                overflow-wrap: anywhere;
            }

            .fr-card-subtitle {
                color: var(--text-muted, #8490a3);
                font-size: 11px;
            }

            .fr-status,
            .fr-priority {
                display: inline-block;
                padding: 6px 9px;
                border-radius: 20px;
                font-size: 10px;
                font-weight: 750;
                white-space: nowrap;
            }

            .fr-status.completed,
            .fr-priority.low {
                color: #16866b;
                background: #e4f7ef;
            }

            .fr-status.today,
            .fr-priority.medium {
                color: #a16d13;
                background: #fff3d8;
            }

            .fr-status.overdue,
            .fr-priority.high {
                color: #c34d52;
                background: #ffebec;
            }

            .fr-status.upcoming,
            .fr-status.pending {
                color: #3c65cb;
                background: #eaf0ff;
            }

            .fr-card-meta {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-top: 13px;
            }

            .fr-meta-item {
                padding: 6px 9px;
                border-radius: 8px;
                background: var(--bg-secondary, #f0f1f7);
                color: var(--text-muted, #687386);
                font-size: 10px;
            }

            .fr-card-notes {
                margin: 12px 0 0;
                color: var(--text-muted, #8490a3);
                font-size: 12px;
                line-height: 1.6;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .fr-card-footer {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                margin-top: 14px;
                padding-top: 12px;
                border-top: 1px solid var(--border-color, #e7e9f1);
            }

            .fr-card-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
            }

            .fr-card-actions button {
                min-height: 30px;
                padding: 7px 10px;
                border: 0;
                border-radius: 7px;
                background: var(--bg-secondary, #f0f1f7);
                color: inherit;
                font-size: 10px;
                font-weight: 700;
                cursor: pointer;
            }

            .fr-card-actions button[data-delete] {
                color: #d65b69;
            }

            .fr-empty {
                padding: 40px 15px;
                border: 1px dashed var(--border-color, #dfe2eb);
                border-radius: 14px;
                color: var(--text-muted, #8490a3);
                text-align: center;
                font-size: 12px;
                line-height: 1.6;
            }

            .fr-empty strong {
                display: block;
                margin: 9px 0 5px;
                color: var(--text-primary, #243047);
                font-size: 14px;
            }

            .fr-modal[hidden] {
                display: none !important;
            }

            .fr-modal {
                position: fixed;
                inset: 0;
                z-index: 9999;
                display: grid;
                place-items: center;
                padding: 15px;
            }

            .fr-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(15,20,40,.58);
                backdrop-filter: blur(4px);
            }

            .fr-modal-box {
                position: relative;
                z-index: 1;
                width: min(100%, 540px);
                max-height: 90vh;
                overflow-y: auto;
                padding: 23px;
                border: 1px solid var(--border-color, #e7e9f1);
                border-radius: 18px;
                background: var(--card-bg, var(--surface, #fff));
                color: var(--text-primary, #243047);
                box-shadow: 0 20px 70px rgba(0,0,0,.2);
            }

            .fr-modal-heading {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                gap: 12px;
                margin-bottom: 19px;
            }

            .fr-modal-heading h3 {
                margin: 0;
                font-size: 20px;
            }

            .fr-close {
                width: 34px;
                height: 34px;
                border: 0;
                border-radius: 9px;
                background: var(--bg-secondary, #f0f1f7);
                color: inherit;
                font-size: 22px;
                cursor: pointer;
            }

            .fr-modal form {
                display: grid;
                gap: 13px;
            }

            .fr-modal label {
                display: grid;
                gap: 7px;
                min-width: 0;
                font-size: 12px;
                font-weight: 700;
            }

            .fr-modal input,
            .fr-modal select,
            .fr-modal textarea {
                width: 100%;
            }

            .fr-modal textarea {
                min-height: 85px;
                resize: vertical;
            }

            .fr-form-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 12px;
            }

            .fr-form-actions {
                display: flex;
                justify-content: flex-end;
                flex-wrap: wrap;
                gap: 9px;
                margin-top: 8px;
            }

            .fr-wrapper button:focus-visible,
            .fr-wrapper input:focus-visible,
            .fr-wrapper select:focus-visible,
            .fr-wrapper textarea:focus-visible {
                outline: 2px solid #6558df;
                outline-offset: 3px;
            }

            @media(max-width: 800px) {
                .fr-stats {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
            }

            @media(max-width: 600px) {
                .fr-heading {
                    align-items: flex-start;
                    flex-direction: column;
                }

                .fr-toolbar {
                    flex-direction: column;
                }

                .fr-toolbar select {
                    width: 100%;
                }
            }

            @media(max-width: 430px) {
                .fr-stat {
                    padding: 11px;
                    column-gap: 8px;
                }

                .fr-stat > span {
                    width: 32px;
                    height: 32px;
                    font-size: 16px;
                }

                .fr-stat strong {
                    font-size: 18px;
                }

                .fr-card-top,
                .fr-card-footer {
                    align-items: flex-start;
                    flex-direction: column;
                }

                .fr-form-grid {
                    grid-template-columns: 1fr;
                }

                .fr-modal-box {
                    padding: 17px;
                }
            }

            @media(prefers-reduced-motion: reduce) {
                .fr-wrapper *,
                .fr-wrapper *::before,
                .fr-wrapper *::after {
                    animation-duration: .01ms !important;
                    transition-duration: .01ms !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       SUBJECT AND CHAPTER SELECTORS
    ===================================================== */

    function populateSubjects(selectedSubject = "") {
        const select = $("#fr-subject");

        if (!select) return;

        select.innerHTML =
            '<option value="">General</option>' +
            state.subjects.map(subject => `
                <option value="${escapeHTML(subject.id)}">
                    ${escapeHTML(subject.name || "Untitled Subject")}
                </option>
            `).join("");

        select.value = String(selectedSubject || "");

        populateChapters();
    }

    function populateChapters(selectedChapter = "") {
        const subjectId = $("#fr-subject")?.value || "";
        const select = $("#fr-chapter");

        if (!select) return;

        const chapters = state.chapters.filter(chapter =>
            String(chapter.subjectId || "") === String(subjectId)
        );

        select.innerHTML =
            '<option value="">No Chapter</option>' +
            chapters.map(chapter => `
                <option value="${escapeHTML(chapter.id)}">
                    ${escapeHTML(
                        chapter.title ||
                        chapter.name ||
                        "Untitled Chapter"
                    )}
                </option>
            `).join("");

        select.value = String(selectedChapter || "");
    }

    /* =====================================================
       MODAL
    ===================================================== */

    function openModal(revision = null) {
        const modal = $("#fr-modal");
        const form = $("#fr-form");

        if (!modal || !form) return;

        state.previousFocus = document.activeElement;
        state.previousBodyOverflow = document.body.style.overflow;
        state.editingId = revision ? String(revision.id) : null;

        form.reset();

        $("#fr-modal-title").textContent =
            revision ? "Edit Revision" : "Add Revision";

        $("#fr-save").textContent =
            revision ? "Update Revision" : "Save Revision";

        populateSubjects(revision?.subjectId || "");

        if (revision) {
            $("#fr-title").value = revision.title || "";
            $("#fr-date").value = revision.dueDate || "";

            $("#fr-priority").value =
                ["low", "medium", "high"].includes(revision.priority)
                    ? revision.priority
                    : "medium";

            $("#fr-notes").value = revision.notes || "";

            populateChapters(revision.chapterId || "");

        } else {
            $("#fr-date").value = todayKey();
        }

        modal.hidden = false;
        document.body.style.overflow = "hidden";

        window.setTimeout(() => {
            $("#fr-title")?.focus();
        }, 40);
    }

    function closeModal() {
        const modal = $("#fr-modal");

        if (!modal || modal.hidden) return;

        modal.hidden = true;

        document.body.style.overflow =
            state.previousBodyOverflow;

        state.editingId = null;

        if (
            state.previousFocus &&
            typeof state.previousFocus.focus === "function" &&
            document.contains(state.previousFocus)
        ) {
            state.previousFocus.focus();
        }

        state.previousFocus = null;
    }

    function trapModalFocus(event) {
        const modal = $("#fr-modal");

        if (!modal || modal.hidden) return;

        const focusable = $$(
            'button:not([disabled]), input:not([disabled]), ' +
            'select:not([disabled]), textarea:not([disabled]), ' +
            '[tabindex]:not([tabindex="-1"])',
            modal
        ).filter(element => element.offsetParent !== null);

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
    }

    /* =====================================================
       ADD AND EDIT
    ===================================================== */

    function saveRevision(event) {
        event.preventDefault();

        const title = $("#fr-title")?.value.trim() || "";
        const dueDate = $("#fr-date")?.value || "";

        if (!title) {
            notify("Please enter a revision topic.", "error");
            $("#fr-title")?.focus();
            return;
        }

        if (!parseDate(dueDate)) {
            notify("Please select a valid revision date.", "error");
            $("#fr-date")?.focus();
            return;
        }

        const priority = $("#fr-priority")?.value || "medium";

        if (!["low", "medium", "high"].includes(priority)) {
            notify("Select a valid priority.", "error");
            return;
        }

        const subjectId = $("#fr-subject")?.value || "";
        const chapterId = $("#fr-chapter")?.value || "";

        if (chapterId) {
            const chapterExists = state.chapters.some(chapter =>
                String(chapter.id) === String(chapterId) &&
                String(chapter.subjectId || "") === String(subjectId)
            );

            if (!chapterExists) {
                notify(
                    "Please select a valid chapter for this subject.",
                    "error"
                );
                return;
            }
        }

        const now = Date.now();

        const data = {
            title: title.slice(0, 120),
            subjectId,
            chapterId,
            dueDate,
            priority,
            notes: ($("#fr-notes")?.value || "")
                .trim()
                .slice(0, 2000),
            updatedAt: now
        };

        const previous = state.revisions.map(item => ({
            ...item,
            history: [...(item.history || [])]
        }));

        const wasEditing = Boolean(state.editingId);

        if (wasEditing) {
            const index = state.revisions.findIndex(
                item => String(item.id) === String(state.editingId)
            );

            if (index === -1) {
                notify("This revision could not be found.", "error");
                return;
            }

            state.revisions[index] = {
                ...state.revisions[index],
                ...data
            };

        } else {
            state.revisions.unshift({
                id: uid(),
                ...data,
                completed: false,
                completedAt: null,
                history: [],
                createdAt: now
            });
        }

        if (!saveData()) {
            state.revisions = previous;

            notify(
                "Could not save revision. Please check available storage.",
                "error"
            );
            return;
        }

        closeModal();
        render();
        emitUpdate(wasEditing ? "updated" : "created");

        notify(
            wasEditing
                ? "Revision updated successfully."
                : "Revision added successfully."
        );
    }

    /* =====================================================
       COMPLETE / REOPEN
    ===================================================== */

    function toggleComplete(id) {
        const index = state.revisions.findIndex(
            item => String(item.id) === String(id)
        );

        if (index === -1) return;

        const previous = state.revisions.map(item => ({
            ...item,
            history: [...(item.history || [])]
        }));

        const revision = state.revisions[index];
        const now = Date.now();

        revision.completed = !revision.completed;
        revision.completedAt = revision.completed ? now : null;
        revision.updatedAt = now;

        if (!Array.isArray(revision.history)) {
            revision.history = [];
        }

        revision.history.push({
            action: revision.completed ? "completed" : "reopened",
            date: now
        });

        revision.history = revision.history.slice(-100);

        if (!saveData()) {
            state.revisions = previous;

            notify("Could not update revision.", "error");
            return;
        }

        render();
        emitUpdate(revision.completed ? "completed" : "reopened");

        notify(
            revision.completed
                ? "Revision completed successfully."
                : "Revision moved back to pending."
        );
    }

    /* =====================================================
       DELETE
    ===================================================== */

    function deleteRevision(id) {
        const revision = state.revisions.find(
            item => String(item.id) === String(id)
        );

        if (!revision) return;

        if (!window.confirm(`Delete "${revision.title}"?`)) {
            return;
        }

        const previous = [...state.revisions];

        state.revisions = state.revisions.filter(
            item => String(item.id) !== String(id)
        );

        if (!saveData()) {
            state.revisions = previous;

            notify("Could not delete revision.", "error");
            return;
        }

        render();
        emitUpdate("deleted");

        notify("Revision deleted.");
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    function getStats() {
        const total = state.revisions.length;

        const completed = state.revisions.filter(
            item => getStatus(item) === "completed"
        ).length;

        const today = state.revisions.filter(
            item => getStatus(item) === "today"
        ).length;

        const overdue = state.revisions.filter(
            item => getStatus(item) === "overdue"
        ).length;

        const upcoming = state.revisions.filter(
            item => getStatus(item) === "upcoming"
        ).length;

        return {
            total,
            completed,
            today,
            overdue,
            upcoming,
            pending: total - completed,
            percentage: total
                ? Math.round(completed / total * 100)
                : 0
        };
    }

    function renderStats() {
        const stats = getStats();

        const values = {
            "fr-total": stats.total,
            "fr-today": stats.today,
            "fr-overdue": stats.overdue,
            "fr-completed": stats.completed,
            "fr-percentage": `${stats.percentage}%`
        };

        Object.entries(values).forEach(([id, value]) => {
            const element = document.getElementById(id);

            if (element) {
                element.textContent = value;
            }
        });

        const fill = $("#fr-progress-fill");
        const bar = $("#fr-progress-bar");

        if (fill) {
            fill.style.width = `${stats.percentage}%`;
        }

        if (bar) {
            bar.setAttribute(
                "aria-valuenow",
                String(stats.percentage)
            );
        }

        const progressText = $("#fr-progress-text");

        if (progressText) {
            progressText.textContent = stats.total
                ? `${stats.completed} of ${stats.total} revision topics completed.`
                : "Complete your first revision to see progress.";
        }
    }

    /* =====================================================
       RENDER REVISION LIST
    ===================================================== */

    function renderRevisions() {
        const container = $("#fr-list");

        if (!container) return;

        const revisions = getFilteredRevisions();

        if (!revisions.length) {
            container.innerHTML = `
                <div class="fr-empty">
                    <div style="font-size:34px">📖</div>
                    <strong>No revision topics found</strong>
                    <span>
                        Add a topic or change your filters.
                    </span>
                </div>
            `;
            return;
        }

        container.innerHTML = revisions.map(revision => {
            const status = getStatus(revision);
            const chapterName = getChapterName(revision.chapterId);

            const completedDate = revision.completedAt
                ? new Date(revision.completedAt).toLocaleDateString(
                    "en-US",
                    {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                    }
                )
                : "";

            const priority = ["low", "medium", "high"].includes(
                revision.priority
            )
                ? revision.priority
                : "medium";

            return `
                <article class="fr-card">

                    <div class="fr-card-top">

                        <div>
                            <h3>${escapeHTML(revision.title)}</h3>

                            <span class="fr-card-subtitle">
                                ${escapeHTML(
                                    getSubjectName(revision.subjectId)
                                )}

                                ${chapterName
                                    ? " · " + escapeHTML(chapterName)
                                    : ""}
                            </span>
                        </div>

                        <span class="fr-status ${status}">
                            ${getStatusLabel(status)}
                        </span>

                    </div>

                    <div class="fr-card-meta">

                        <span class="fr-meta-item">
                            📅 ${formatDate(revision.dueDate)}
                        </span>

                        <span class="fr-priority ${priority}">
                            ${priority.toUpperCase()} PRIORITY
                        </span>

                    </div>

                    ${revision.notes ? `
                        <p class="fr-card-notes">
                            ${escapeHTML(revision.notes)}
                        </p>
                    ` : ""}

                    <div class="fr-card-footer">

                        <span class="fr-card-subtitle">
                            ${revision.completed
                                ? `Completed ${escapeHTML(completedDate)}`
                                : "Keep learning and revising."}
                        </span>

                        <div class="fr-card-actions">

                            <button
                                type="button"
                                data-complete="${escapeHTML(revision.id)}"
                                aria-label="${
                                    revision.completed
                                        ? "Reopen revision"
                                        : "Complete revision"
                                }"
                            >
                                ${revision.completed ? "Reopen" : "Complete"}
                            </button>

                            <button
                                type="button"
                                data-edit="${escapeHTML(revision.id)}"
                            >
                                Edit
                            </button>

                            <button
                                type="button"
                                data-delete="${escapeHTML(revision.id)}"
                            >
                                Delete
                            </button>

                        </div>

                    </div>

                </article>
            `;
        }).join("");
    }

    function render() {
        renderStats();
        renderRevisions();
    }

    /* =====================================================
       EVENT HANDLING
    ===================================================== */

    function bindEvents() {
        const container = $("#revision-container");

        if (!container || container.dataset.eventsBound === "true") {
            return;
        }

        container.dataset.eventsBound = "true";

        container.addEventListener("click", event => {
            const target = event.target;

            if (!(target instanceof Element)) return;

            if (target.closest("#fr-add")) {
                openModal();
                return;
            }

            if (target.closest("[data-close]")) {
                closeModal();
                return;
            }

            const filterButton = target.closest("[data-filter]");

            if (filterButton) {
                state.filter = filterButton.dataset.filter;

                $$(".fr-filters button", container).forEach(button => {
                    const active = button === filterButton;

                    button.classList.toggle("active", active);
                    button.setAttribute(
                        "aria-pressed",
                        String(active)
                    );
                });

                renderRevisions();
                return;
            }

            const completeButton = target.closest("[data-complete]");

            if (completeButton) {
                toggleComplete(completeButton.dataset.complete);
                return;
            }

            const editButton = target.closest("[data-edit]");

            if (editButton) {
                const revision = state.revisions.find(
                    item => String(item.id) ===
                        String(editButton.dataset.edit)
                );

                if (revision) openModal(revision);
                return;
            }

            const deleteButton = target.closest("[data-delete]");

            if (deleteButton) {
                deleteRevision(deleteButton.dataset.delete);
            }
        });

        container.addEventListener("input", event => {
            if (event.target.id === "fr-search") {
                state.search = event.target.value.trim().toLowerCase();
                renderRevisions();
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "fr-sort") {
                const allowed = [
                    "dueDate",
                    "priority",
                    "newest",
                    "name"
                ];

                state.sort = allowed.includes(event.target.value)
                    ? event.target.value
                    : "dueDate";

                renderRevisions();
            }

            if (event.target.id === "fr-subject") {
                populateChapters();
            }
        });

        container.addEventListener("submit", event => {
            if (event.target.id === "fr-form") {
                saveRevision(event);
            }
        });

        document.addEventListener("keydown", handleModalKeydown);
    }

    function handleModalKeydown(event) {
        const modal = $("#fr-modal");

        if (!modal || modal.hidden) return;

        if (event.key === "Escape") {
            event.preventDefault();
            closeModal();
            return;
        }

        if (event.key === "Tab") {
            trapModalFocus(event);
        }
    }

    /* =====================================================
       REFRESH
    ===================================================== */

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        loadData();

        const selectedSubject = $("#fr-subject")?.value || "";

        populateSubjects(selectedSubject);
        render();

        return true;
    }

    /* =====================================================
       INITIALIZATION
    ===================================================== */

    function init() {
        if (state.initialized) return true;

        if (!storage()) {
            console.warn(
                "[Focusly Revision] Storage module is unavailable."
            );
            return false;
        }

        if (!$("#page-revision")) {
            return false;
        }

        if (!loadData()) return false;
        if (!createInterface()) return false;

        bindEvents();
        render();

        state.initialized = true;

        console.log("[Focusly] Revision Center initialized.");

        return true;
    }

    /* =====================================================
       PUBLIC API
    ===================================================== */

    window.FocuslyRevision = {
        init,
        refresh,

        getAll: () => state.revisions.map(item => ({
            ...item,
            history: [...(item.history || [])]
        })),

        getStats,

        getPending: () =>
            state.revisions
                .filter(item => !item.completed)
                .map(item => ({ ...item })),

        getCompleted: () =>
            state.revisions
                .filter(item => item.completed)
                .map(item => ({ ...item }))
    };

    /* =====================================================
       STARTUP
    ===================================================== */

    function initializeRevision() {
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
            initializeRevision,
            { once: true }
        );
    } else {
        initializeRevision();
    }

    /* =====================================================
       PAGE AND SUBJECT SYNCHRONIZATION
    ===================================================== */

    document.addEventListener(
        "focusly:page-changed",
        event => {
            if (
                event.detail &&
                event.detail.page === "revision"
            ) {
                refresh();
            }
        }
    );

    document.addEventListener(
        "focusly:subjects-updated",
        refresh
    );

})(window, document);