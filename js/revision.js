/* ============================================================
   FOCUSLY — REVISION CENTER
   File: js/revision.js
   Storage: FocuslyStorage (LocalStorage)
   ============================================================ */

(function () {
    "use strict";

    const FocuslyRevision = {
        revisions: [],
        subjects: [],
        chapters: [],
        filter: "all",
        searchQuery: "",
        sortBy: "dueDate",
        editingId: null,
        initialized: false,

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
            const revisions = FocuslyStorage.get("revision");
            const subjects = FocuslyStorage.get("subjects");
            const chapters = FocuslyStorage.get("chapters");

            this.revisions = Array.isArray(revisions) ? revisions : [];
            this.subjects = Array.isArray(subjects) ? subjects : [];
            this.chapters = Array.isArray(chapters) ? chapters : [];
        },

        saveData() {
            return FocuslyStorage.set("revision", this.revisions);
        },

        generateId() {
            return "revision_" +
                Date.now() + "_" +
                Math.random().toString(36).slice(2, 9);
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

        today() {
            const date = new Date();

            return [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0")
            ].join("-");
        },

        parseDate(value) {
            if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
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

        formatDate(value) {
            const date = this.parseDate(value);

            if (!date) return "No date";

            return date.toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
        },

        getSubjectName(subjectId) {
            const subject = this.subjects.find(
                item => item.id === subjectId
            );

            return subject ? subject.name : "General";
        },

        getChapterName(chapterId) {
            if (!chapterId) return "";

            const chapter = this.chapters.find(
                item => item.id === chapterId
            );

            return chapter ? chapter.title || chapter.name : "";
        },

        getStatus(revision) {
            if (revision.completed) return "completed";

            if (!revision.dueDate) return "pending";

            if (revision.dueDate < this.today()) return "overdue";

            if (revision.dueDate === this.today()) return "today";

            return "upcoming";
        },

        getStatusLabel(status) {
            const labels = {
                completed: "Completed",
                overdue: "Overdue",
                today: "Due Today",
                upcoming: "Upcoming",
                pending: "Pending"
            };

            return labels[status] || "Pending";
        },

        getFilteredRevisions() {
            let result = [...this.revisions];

            if (this.filter !== "all") {
                result = result.filter(revision => {
                    const status = this.getStatus(revision);

                    if (this.filter === "pending") {
                        return status !== "completed";
                    }

                    return status === this.filter;
                });
            }

            if (this.searchQuery) {
                const query = this.searchQuery.toLowerCase();

                result = result.filter(revision => {
                    return (
                        (revision.title || "").toLowerCase().includes(query) ||
                        (revision.notes || "").toLowerCase().includes(query) ||
                        this.getSubjectName(revision.subjectId)
                            .toLowerCase().includes(query) ||
                        this.getChapterName(revision.chapterId)
                            .toLowerCase().includes(query)
                    );
                });
            }

            if (this.sortBy === "dueDate") {
                result.sort((a, b) =>
                    (a.dueDate || "9999-12-31")
                        .localeCompare(b.dueDate || "9999-12-31")
                );
            } else if (this.sortBy === "priority") {
                const order = { high: 0, medium: 1, low: 2 };

                result.sort((a, b) =>
                    (order[a.priority] ?? 3) -
                    (order[b.priority] ?? 3)
                );
            } else if (this.sortBy === "newest") {
                result.sort((a, b) =>
                    (b.createdAt || 0) - (a.createdAt || 0)
                );
            } else if (this.sortBy === "name") {
                result.sort((a, b) =>
                    (a.title || "").localeCompare(b.title || "")
                );
            }

            return result;
        },

        createInterface() {
            const page = document.getElementById("page-revision");

            if (!page) return;

            let container = document.getElementById("revision-container");

            if (!container) {
                container = document.createElement("div");
                container.id = "revision-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fr-wrapper">

                    <header class="fr-heading">
                        <div>
                            <span class="fr-eyebrow">LEARN · RECALL · IMPROVE</span>
                            <h2>Revision Center</h2>
                            <p>Organize your revision schedule and strengthen your learning.</p>
                        </div>

                        <button class="fr-primary-btn" id="fr-add">
                            ＋ Add Revision
                        </button>
                    </header>

                    <div class="fr-stats">

                        <div class="fr-stat">
                            <span>📚</span>
                            <strong id="fr-total">0</strong>
                            <small>Total Topics</small>
                        </div>

                        <div class="fr-stat">
                            <span>📅</span>
                            <strong id="fr-today">0</strong>
                            <small>Due Today</small>
                        </div>

                        <div class="fr-stat">
                            <span>⚠️</span>
                            <strong id="fr-overdue">0</strong>
                            <small>Overdue</small>
                        </div>

                        <div class="fr-stat">
                            <span>✅</span>
                            <strong id="fr-completed">0</strong>
                            <small>Completed</small>
                        </div>

                    </div>

                    <div class="fr-progress-card">
                        <div class="fr-progress-heading">
                            <div>
                                <span class="fr-eyebrow">YOUR PROGRESS</span>
                                <h3>Revision Completion</h3>
                            </div>

                            <strong id="fr-percentage">0%</strong>
                        </div>

                        <div class="fr-progress-track">
                            <div id="fr-progress-fill"></div>
                        </div>

                        <p id="fr-progress-text">
                            Complete your first revision to see progress.
                        </p>
                    </div>

                    <div class="fr-toolbar">

                        <div class="fr-search">
                            <span>⌕</span>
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

                    <div class="fr-filters">
                        <button class="active" data-filter="all">All</button>
                        <button data-filter="today">Today</button>
                        <button data-filter="overdue">Overdue</button>
                        <button data-filter="upcoming">Upcoming</button>
                        <button data-filter="pending">Pending</button>
                        <button data-filter="completed">Completed</button>
                    </div>

                    <div id="fr-list" class="fr-list"></div>

                    <div class="fr-modal" id="fr-modal" hidden>

                        <div class="fr-backdrop" data-close></div>

                        <div class="fr-modal-box"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fr-modal-title">

                            <div class="fr-modal-heading">
                                <div>
                                    <span class="fr-eyebrow">REVISION DETAILS</span>
                                    <h3 id="fr-modal-title">Add Revision</h3>
                                </div>

                                <button type="button"
                                    class="fr-close"
                                    data-close>×</button>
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
                                        <input type="date" id="fr-date" required>
                                    </label>

                                    <label>
                                        Priority
                                        <select id="fr-priority">
                                            <option value="low">Low</option>
                                            <option value="medium" selected>Medium</option>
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
                                    <button type="button"
                                        class="fr-secondary-btn"
                                        data-close>Cancel</button>

                                    <button type="submit"
                                        class="fr-primary-btn"
                                        id="fr-save">
                                        Save Revision
                                    </button>
                                </div>

                            </form>

                        </div>
                    </div>

                </section>
            `;

            this.injectStyles();
            this.populateSubjects();
        },

        injectStyles() {
            if (document.getElementById("focusly-revision-styles")) return;

            const style = document.createElement("style");
            style.id = "focusly-revision-styles";

            style.textContent = `
                .fr-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .fr-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 15px;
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
                }

                .fr-heading p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 13px;
                    line-height: 1.5;
                }

                .fr-primary-btn,
                .fr-secondary-btn {
                    padding: 12px 16px;
                    border: 0;
                    border-radius: 10px;
                    font-size: 13px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fr-primary-btn {
                    color: #fff;
                    background: #5146e5;
                }

                .fr-secondary-btn {
                    color: inherit;
                    background: var(--bg-secondary, #f0f1f7);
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
                }

                .fr-stat > span {
                    grid-row: span 2;
                    font-size: 22px;
                }

                .fr-stat strong {
                    font-size: 21px;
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

                .fr-progress-track div {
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
                    min-height: 43px;
                    padding: 0 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fr-search span {
                    font-size: 20px;
                    color: var(--text-muted, #8490a3);
                }

                .fr-search input {
                    width: 100%;
                    border: 0;
                    outline: 0;
                    background: transparent;
                    color: inherit;
                    font: inherit;
                    font-size: 13px;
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
                    font-size: 13px;
                }

                .fr-filters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 17px;
                }

                .fr-filters button {
                    padding: 8px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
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
                    padding: 16px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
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

                .fr-status.completed {
                    color: #16866b;
                    background: #e4f7ef;
                }

                .fr-status.today {
                    color: #a16d13;
                    background: #fff3d8;
                }

                .fr-status.overdue {
                    color: #c34d52;
                    background: #ffebec;
                }

                .fr-status.upcoming,
                .fr-status.pending {
                    color: #3c65cb;
                    background: #eaf0ff;
                }

                .fr-priority.high {
                    color: #c34d52;
                    background: #ffebec;
                }

                .fr-priority.medium {
                    color: #a16d13;
                    background: #fff3d8;
                }

                .fr-priority.low {
                    color: #16866b;
                    background: #e4f7ef;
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
                    padding: 7px 10px;
                    border: 0;
                    border-radius: 7px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 11px;
                    cursor: pointer;
                }

                .fr-empty {
                    padding: 40px 15px;
                    border: 1px dashed var(--border-color, #dfe2eb);
                    border-radius: 14px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 12px;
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
                    width: min(100%, 540px);
                    max-height: 90vh;
                    overflow-y: auto;
                    padding: 23px;
                    border-radius: 18px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-primary, #243047);
                    box-shadow: 0 20px 70px rgba(0,0,0,.2);
                }

                .fr-modal-heading {
                    display: flex;
                    justify-content: space-between;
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
                    font-size: 12px;
                    font-weight: 700;
                }

                .fr-modal input,
                .fr-modal select,
                .fr-modal textarea {
                    width: 100%;
                    box-sizing: border-box;
                }

                .fr-modal textarea {
                    resize: vertical;
                }

                .fr-form-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 12px;
                }

                .fr-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 9px;
                    margin-top: 8px;
                }

                @media (max-width: 700px) {
                    .fr-heading {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fr-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .fr-toolbar {
                        flex-direction: column;
                    }

                    .fr-toolbar select {
                        width: 100%;
                    }
                }

                @media (max-width: 430px) {
                    .fr-stat {
                        padding: 11px;
                        column-gap: 8px;
                    }

                    .fr-stat > span {
                        font-size: 18px;
                    }

                    .fr-stat strong {
                        font-size: 18px;
                    }

                    .fr-card-top {
                        flex-direction: column;
                    }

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
            `;

            document.head.appendChild(style);
        },

        populateSubjects(selectedSubject = "") {
            const select = document.getElementById("fr-subject");

            if (!select) return;

            select.innerHTML = '<option value="">General</option>';

            this.subjects.forEach(subject => {
                if (!subject || !subject.id) return;

                const option = document.createElement("option");
                option.value = subject.id;
                option.textContent = subject.name || "Untitled Subject";

                select.appendChild(option);
            });

            select.value = selectedSubject;
            this.populateChapters();
        },

        populateChapters(selectedChapter = "") {
            const subjectId = document.getElementById("fr-subject")?.value;
            const select = document.getElementById("fr-chapter");

            if (!select) return;

            select.innerHTML = '<option value="">No Chapter</option>';

            this.chapters
                .filter(chapter => chapter.subjectId === subjectId)
                .forEach(chapter => {
                    if (!chapter.id) return;

                    const option = document.createElement("option");
                    option.value = chapter.id;
                    option.textContent =
                        chapter.title || chapter.name || "Untitled Chapter";

                    select.appendChild(option);
                });

            select.value = selectedChapter;
        },

        bindEvents() {
            const container = document.getElementById("revision-container");

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            container.addEventListener("click", event => {
                if (event.target.closest("#fr-add")) {
                    this.openModal();
                    return;
                }

                if (event.target.closest("[data-close]")) {
                    this.closeModal();
                    return;
                }

                const filterButton = event.target.closest("[data-filter]");

                if (filterButton) {
                    this.filter = filterButton.dataset.filter;

                    container.querySelectorAll(".fr-filters button")
                        .forEach(button => {
                            button.classList.toggle(
                                "active",
                                button === filterButton
                            );
                        });

                    this.render();
                    return;
                }

                const completeButton =
                    event.target.closest("[data-complete]");

                if (completeButton) {
                    this.toggleComplete(completeButton.dataset.complete);
                    return;
                }

                const editButton = event.target.closest("[data-edit]");

                if (editButton) {
                    this.editRevision(editButton.dataset.edit);
                    return;
                }

                const deleteButton = event.target.closest("[data-delete]");

                if (deleteButton) {
                    this.deleteRevision(deleteButton.dataset.delete);
                }
            });

            container.addEventListener("input", event => {
                if (event.target.id === "fr-search") {
                    this.searchQuery = event.target.value.trim();
                    this.render();
                }
            });

            container.addEventListener("change", event => {
                if (event.target.id === "fr-sort") {
                    this.sortBy = event.target.value;
                    this.render();
                }

                if (event.target.id === "fr-subject") {
                    this.populateChapters();
                }
            });

            container.addEventListener("submit", event => {
                if (event.target.id === "fr-form") {
                    event.preventDefault();
                    this.saveRevision();
                }
            });
        },

        openModal(revision = null) {
            const modal = document.getElementById("fr-modal");
            const form = document.getElementById("fr-form");

            if (!modal || !form) return;

            form.reset();

            this.editingId = revision ? revision.id : null;

            document.getElementById("fr-modal-title").textContent =
                revision ? "Edit Revision" : "Add Revision";

            document.getElementById("fr-save").textContent =
                revision ? "Update Revision" : "Save Revision";

            if (revision) {
                this.populateSubjects(revision.subjectId || "");

                document.getElementById("fr-title").value =
                    revision.title || "";

                document.getElementById("fr-date").value =
                    revision.dueDate || "";

                document.getElementById("fr-priority").value =
                    revision.priority || "medium";

                document.getElementById("fr-notes").value =
                    revision.notes || "";

                this.populateChapters(revision.chapterId || "");
            } else {
                this.populateSubjects();
                document.getElementById("fr-date").value = this.today();
            }

            modal.hidden = false;
            document.body.style.overflow = "hidden";

            document.getElementById("fr-title").focus();
        },

        closeModal() {
            const modal = document.getElementById("fr-modal");

            if (modal) modal.hidden = true;

            document.body.style.overflow = "";
            this.editingId = null;
        },

        saveRevision() {
            const title = document.getElementById("fr-title").value.trim();
            const dueDate = document.getElementById("fr-date").value;

            if (!title || !this.parseDate(dueDate)) {
                this.notify("Enter a valid topic name and revision date.", "error");
                return;
            }

            const now = Date.now();
            const previous = [...this.revisions];

            const data = {
                title,
                subjectId: document.getElementById("fr-subject").value,
                chapterId: document.getElementById("fr-chapter").value,
                dueDate,
                priority: document.getElementById("fr-priority").value,
                notes: document.getElementById("fr-notes").value.trim(),
                updatedAt: now
            };

            if (this.editingId) {
                const index = this.revisions.findIndex(
                    item => item.id === this.editingId
                );

                if (index === -1) return;

                this.revisions[index] = {
                    ...this.revisions[index],
                    ...data
                };
            } else {
                this.revisions.unshift({
                    id: this.generateId(),
                    ...data,
                    completed: false,
                    completedAt: null,
                    history: [],
                    createdAt: now
                });
            }

            if (this.saveData() === false) {
                this.revisions = previous;
                this.notify("Could not save revision. Storage may be full.", "error");
                return;
            }

            const wasEditing = Boolean(this.editingId);

            this.closeModal();
            this.render();

            this.notify(
                wasEditing
                    ? "Revision updated successfully."
                    : "Revision added successfully.",
                "success"
            );
        },

        editRevision(id) {
            const revision = this.revisions.find(item => item.id === id);

            if (revision) this.openModal(revision);
        },

        toggleComplete(id) {
            const index = this.revisions.findIndex(item => item.id === id);

            if (index === -1) return;

            const previous = [...this.revisions];
            const revision = this.revisions[index];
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

            if (this.saveData() === false) {
                this.revisions = previous;
                this.notify("Could not update revision.", "error");
                return;
            }

            this.render();

            this.notify(
                revision.completed
                    ? "Revision completed! Great progress."
                    : "Revision moved back to pending.",
                "success"
            );
        },

        deleteRevision(id) {
            const revision = this.revisions.find(item => item.id === id);

            if (!revision) return;

            if (!window.confirm(`Delete "${revision.title}"?`)) return;

            const previous = [...this.revisions];

            this.revisions = this.revisions.filter(
                item => item.id !== id
            );

            if (this.saveData() === false) {
                this.revisions = previous;
                this.notify("Could not delete revision.", "error");
                return;
            }

            this.render();
            this.notify("Revision deleted.", "success");
        },

        getStats() {
            const total = this.revisions.length;

            const completed = this.revisions.filter(
                item => item.completed
            ).length;

            const today = this.revisions.filter(
                item => this.getStatus(item) === "today"
            ).length;

            const overdue = this.revisions.filter(
                item => this.getStatus(item) === "overdue"
            ).length;

            return {
                total,
                completed,
                today,
                overdue,
                percentage: total
                    ? Math.round((completed / total) * 100)
                    : 0
            };
        },

        renderStats() {
            const stats = this.getStats();

            document.getElementById("fr-total").textContent = stats.total;
            document.getElementById("fr-today").textContent = stats.today;
            document.getElementById("fr-overdue").textContent = stats.overdue;
            document.getElementById("fr-completed").textContent = stats.completed;

            document.getElementById("fr-percentage").textContent =
                `${stats.percentage}%`;

            document.getElementById("fr-progress-fill").style.width =
                `${stats.percentage}%`;

            document.getElementById("fr-progress-text").textContent =
                stats.total
                    ? `${stats.completed} of ${stats.total} revision topics completed.`
                    : "Complete your first revision to see progress.";
        },

        renderRevisions() {
            const container = document.getElementById("fr-list");

            if (!container) return;

            const revisions = this.getFilteredRevisions();

            if (!revisions.length) {
                container.innerHTML = `
                    <div class="fr-empty">
                        <div style="font-size:34px">📖</div>
                        <strong>No revision topics found</strong>
                        <span>Add a topic or change your filters.</span>
                    </div>
                `;

                return;
            }

            container.innerHTML = revisions.map(revision => {
                const status = this.getStatus(revision);

                const chapterName =
                    this.getChapterName(revision.chapterId);

                return `
                    <article class="fr-card">

                        <div class="fr-card-top">

                            <div>
                                <h3>${this.escapeHTML(revision.title)}</h3>

                                <span class="fr-card-subtitle">
                                    ${this.escapeHTML(
                                        this.getSubjectName(revision.subjectId)
                                    )}
                                    ${chapterName
                                        ? " · " + this.escapeHTML(chapterName)
                                        : ""}
                                </span>
                            </div>

                            <span class="fr-status ${status}">
                                ${this.getStatusLabel(status)}
                            </span>

                        </div>

                        <div class="fr-card-meta">

                            <span class="fr-meta-item">
                                📅 ${this.formatDate(revision.dueDate)}
                            </span>

                            <span class="fr-priority ${revision.priority}">
                                ${this.escapeHTML(
                                    (revision.priority || "medium").toUpperCase()
                                )} PRIORITY
                            </span>

                        </div>

                        ${revision.notes ? `
                            <p class="fr-card-notes">
                                ${this.escapeHTML(revision.notes)}
                            </p>
                        ` : ""}

                        <div class="fr-card-footer">

                            <span class="fr-card-subtitle">
                                ${revision.completed
                                    ? "Completed " +
                                      this.formatDate(
                                          new Date(revision.completedAt)
                                              .toISOString()
                                              .slice(0, 10)
                                      )
                                    : "Keep learning and revising."}
                            </span>

                            <div class="fr-card-actions">

                                <button type="button"
                                    data-complete="${this.escapeHTML(revision.id)}">
                                    ${revision.completed ? "Reopen" : "Complete"}
                                </button>

                                <button type="button"
                                    data-edit="${this.escapeHTML(revision.id)}">
                                    Edit
                                </button>

                                <button type="button"
                                    data-delete="${this.escapeHTML(revision.id)}">
                                    Delete
                                </button>

                            </div>

                        </div>

                    </article>
                `;
            }).join("");
        },

        render() {
            this.renderStats();
            this.renderRevisions();
        },

        notify(message, type = "info") {
            if (
                window.FocuslyApp &&
                typeof FocuslyApp.showToast === "function"
            ) {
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
            this.populateSubjects();
            this.render();
        }
    };

    window.FocuslyRevision = FocuslyRevision;

    function initializeRevision() {
        if (FocuslyRevision.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (FocuslyRevision.init() || attempts >= 10) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initializeRevision);
    } else {
        initializeRevision();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (event.detail && event.detail.page === "revision") {
            FocuslyRevision.refresh();
        }
    });

})();