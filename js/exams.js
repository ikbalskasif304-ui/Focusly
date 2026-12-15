/* ============================================================
   FOCUSLY — EXAM CENTER
   File: js/exams.js

   Features:
   - Add, edit and delete exams
   - Subject integration
   - Exam countdown
   - Preparation status
   - Result tracking and percentage
   - Search, filters and sorting
   - Upcoming exam highlight
   - Statistics
   - LocalStorage persistence
   - Responsive interface
   - Accessible modal and keyboard controls
   ============================================================ */

(function () {
    "use strict";

    const STORAGE_KEY = "exams";
    const SUBJECT_STORAGE_KEY = "subjects";

    const EXAM_TYPES = {
        unit: "Unit Test",
        monthly: "Monthly Test",
        midterm: "Midterm",
        final: "Final Exam",
        mock: "Mock Test",
        other: "Other"
    };

    const STATUS_LABELS = {
        upcoming: "Upcoming",
        preparing: "Preparing",
        completed: "Completed",
        past: "Past"
    };

    const FocuslyExams = {
        exams: [],
        subjects: [],
        filter: "all",
        searchQuery: "",
        sortBy: "date",
        editingId: null,
        initialized: false,
        previousFocus: null,

        /* ====================================================
           INITIALIZATION
        ==================================================== */

        init() {
            if (this.initialized) return true;

            if (!window.FocuslyStorage) {
                console.warn("FocuslyStorage is unavailable.");
                return false;
            }

            if (!document.getElementById("page-exams")) {
                return false;
            }

            this.loadData();
            this.createInterface();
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
                const exams = window.FocuslyStorage.get(STORAGE_KEY);
                const subjects = window.FocuslyStorage.get(
                    SUBJECT_STORAGE_KEY
                );

                this.exams = Array.isArray(exams)
                    ? exams.filter(exam => this.isValidExam(exam))
                    : [];

                this.subjects = Array.isArray(subjects)
                    ? subjects.filter(subject =>
                        subject &&
                        subject.id !== undefined
                    )
                    : [];

            } catch (error) {
                console.error("Exam data loading failed:", error);

                this.exams = [];
                this.subjects = [];
            }
        },

        saveData() {
            try {
                return window.FocuslyStorage.set(
                    STORAGE_KEY,
                    this.exams
                ) !== false;

            } catch (error) {
                console.error("Exam data saving failed:", error);
                return false;
            }
        },

        isValidExam(exam) {
            return Boolean(
                exam &&
                typeof exam === "object" &&
                typeof exam.id === "string" &&
                typeof exam.title === "string" &&
                this.parseDate(exam.date)
            );
        },

        generateId() {
            return (
                "exam_" +
                Date.now() +
                "_" +
                Math.random().toString(36).slice(2, 9)
            );
        },

        /* ====================================================
           UTILITIES
        ==================================================== */

        escapeHTML(value) {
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
        },

        today() {
            const date = new Date();

            const year = date.getFullYear();

            const month = String(
                date.getMonth() + 1
            ).padStart(2, "0");

            const day = String(
                date.getDate()
            ).padStart(2, "0");

            return `${year}-${month}-${day}`;
        },

        parseDate(value) {
            if (
                typeof value !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(value)
            ) {
                return null;
            }

            const [year, month, day] = value
                .split("-")
                .map(Number);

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

            if (!date) return "Date not set";

            return date.toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric",
                ...options
            });
        },

        getSubjectName(subjectId) {
            if (!subjectId) return "General";

            const subject = this.subjects.find(
                item => String(item.id) === String(subjectId)
            );

            return subject
                ? subject.name || "Untitled Subject"
                : "General";
        },

        getExamType(type) {
            return EXAM_TYPES[type] || EXAM_TYPES.other;
        },

        /* ====================================================
           EXAM STATUS AND COUNTDOWN
        ==================================================== */

        getCountdown(exam) {
            const examDate = this.parseDate(exam.date);

            if (!examDate) return "Date unavailable";

            const today = this.parseDate(this.today());

            const difference = Math.round(
                (examDate - today) / 86400000
            );

            if (difference < 0) {
                return "Exam date passed";
            }

            if (difference === 0) {
                return "Exam is today!";
            }

            if (difference === 1) {
                return "1 day left";
            }

            return `${difference} days left`;
        },

        getStatus(exam) {
            if (
                exam.resultRecorded ||
                exam.status === "completed"
            ) {
                return "completed";
            }

            if (exam.date < this.today()) {
                return "past";
            }

            if (exam.status === "preparing") {
                return "preparing";
            }

            return "upcoming";
        },

        /* ====================================================
           SEARCH, FILTER AND SORT
        ==================================================== */

        getFilteredExams() {
            let result = [...this.exams];

            if (this.filter !== "all") {
                result = result.filter(exam => {
                    const status = this.getStatus(exam);

                    if (this.filter === "upcoming") {
                        return (
                            status === "upcoming" ||
                            status === "preparing"
                        );
                    }

                    return status === this.filter;
                });
            }

            if (this.searchQuery) {
                const query = this.searchQuery.toLowerCase();

                result = result.filter(exam => {
                    const searchable = [
                        exam.title,
                        exam.location,
                        exam.notes,
                        this.getSubjectName(exam.subjectId),
                        this.getExamType(exam.type)
                    ]
                        .join(" ")
                        .toLowerCase();

                    return searchable.includes(query);
                });
            }

            if (this.sortBy === "date") {
                result.sort((a, b) =>
                    a.date.localeCompare(b.date) ||
                    (a.time || "").localeCompare(b.time || "")
                );

            } else if (this.sortBy === "newest") {
                result.sort((a, b) =>
                    (b.createdAt || 0) - (a.createdAt || 0)
                );

            } else if (this.sortBy === "name") {
                result.sort((a, b) =>
                    a.title.localeCompare(b.title)
                );

            } else if (this.sortBy === "oldest") {
                result.sort((a, b) =>
                    (a.createdAt || 0) - (b.createdAt || 0)
                );
            }

            return result;
        },

        /* ====================================================
           INTERFACE
        ==================================================== */

        createInterface() {
            const page = document.getElementById("page-exams");

            if (!page) return;

            let container = document.getElementById(
                "exams-container"
            );

            if (!container) {
                container = document.createElement("div");
                container.id = "exams-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fe-wrapper">

                    <header class="fe-heading">

                        <div>
                            <span class="fe-eyebrow">
                                PREPARE WITH CONFIDENCE
                            </span>

                            <h2>Exam Center</h2>

                            <p>
                                Keep track of exams, preparation and results.
                            </p>
                        </div>

                        <button
                            type="button"
                            class="fe-primary-btn"
                            id="fe-add-exam"
                        >
                            ＋ Add Exam
                        </button>

                    </header>

                    <div class="fe-stats">

                        <article class="fe-stat-card">
                            <span>📚</span>
                            <div>
                                <strong id="fe-total">0</strong>
                                <small>Total Exams</small>
                            </div>
                        </article>

                        <article class="fe-stat-card">
                            <span>⏳</span>
                            <div>
                                <strong id="fe-upcoming">0</strong>
                                <small>Upcoming</small>
                            </div>
                        </article>

                        <article class="fe-stat-card">
                            <span>🎯</span>
                            <div>
                                <strong id="fe-preparing">0</strong>
                                <small>Preparing</small>
                            </div>
                        </article>

                        <article class="fe-stat-card">
                            <span>🏆</span>
                            <div>
                                <strong id="fe-completed">0</strong>
                                <small>Completed</small>
                            </div>
                        </article>

                    </div>

                    <section
                        class="fe-highlight"
                        id="fe-next-exam"
                        aria-live="polite"
                    ></section>

                    <div class="fe-toolbar">

                        <div class="fe-search">
                            <span aria-hidden="true">⌕</span>

                            <input
                                type="search"
                                id="fe-search"
                                placeholder="Search exams or subjects..."
                                aria-label="Search exams"
                            >
                        </div>

                        <select
                            id="fe-sort"
                            aria-label="Sort exams"
                        >
                            <option value="date">Sort by date</option>
                            <option value="newest">Newest first</option>
                            <option value="oldest">Oldest first</option>
                            <option value="name">Sort by name</option>
                        </select>

                    </div>

                    <div class="fe-filters" role="group"
                        aria-label="Filter exams">

                        <button
                            type="button"
                            class="active"
                            data-filter="all"
                            aria-pressed="true"
                        >
                            All
                        </button>

                        <button
                            type="button"
                            data-filter="upcoming"
                            aria-pressed="false"
                        >
                            Upcoming
                        </button>

                        <button
                            type="button"
                            data-filter="preparing"
                            aria-pressed="false"
                        >
                            Preparing
                        </button>

                        <button
                            type="button"
                            data-filter="completed"
                            aria-pressed="false"
                        >
                            Completed
                        </button>

                        <button
                            type="button"
                            data-filter="past"
                            aria-pressed="false"
                        >
                            Past
                        </button>

                    </div>

                    <div
                        id="fe-exam-list"
                        class="fe-exam-list"
                        aria-live="polite"
                    ></div>

                    <div
                        class="fe-modal"
                        id="fe-modal"
                        hidden
                    >

                        <div
                            class="fe-backdrop"
                            data-close
                        ></div>

                        <div
                            class="fe-modal-box"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fe-modal-title"
                        >

                            <div class="fe-modal-heading">

                                <div>
                                    <span class="fe-eyebrow">
                                        EXAM DETAILS
                                    </span>

                                    <h3 id="fe-modal-title">
                                        Add New Exam
                                    </h3>
                                </div>

                                <button
                                    type="button"
                                    class="fe-close"
                                    data-close
                                    aria-label="Close dialog"
                                >
                                    ×
                                </button>

                            </div>

                            <form id="fe-form">

                                <label>
                                    Exam Name *

                                    <input
                                        type="text"
                                        id="fe-title"
                                        maxlength="100"
                                        placeholder="e.g. Mathematics Final Exam"
                                        required
                                    >
                                </label>

                                <div class="fe-form-grid">

                                    <label>
                                        Subject

                                        <select id="fe-subject">
                                            <option value="">
                                                General
                                            </option>
                                        </select>
                                    </label>

                                    <label>
                                        Exam Type

                                        <select id="fe-type">
                                            <option value="unit">
                                                Unit Test
                                            </option>

                                            <option value="monthly">
                                                Monthly Test
                                            </option>

                                            <option value="midterm">
                                                Midterm
                                            </option>

                                            <option value="final">
                                                Final Exam
                                            </option>

                                            <option value="mock">
                                                Mock Test
                                            </option>

                                            <option value="other">
                                                Other
                                            </option>
                                        </select>
                                    </label>

                                </div>

                                <div class="fe-form-grid">

                                    <label>
                                        Exam Date *

                                        <input
                                            type="date"
                                            id="fe-date"
                                            required
                                        >
                                    </label>

                                    <label>
                                        Exam Time

                                        <input
                                            type="time"
                                            id="fe-time"
                                        >
                                    </label>

                                </div>

                                <div class="fe-form-grid">

                                    <label>
                                        Total Marks

                                        <input
                                            type="number"
                                            id="fe-total-marks"
                                            min="0"
                                            max="100000"
                                            step="any"
                                            placeholder="e.g. 100"
                                        >
                                    </label>

                                    <label>
                                        Preparation Status

                                        <select id="fe-status">
                                            <option value="upcoming">
                                                Not Started
                                            </option>

                                            <option value="preparing">
                                                Preparing
                                            </option>

                                            <option value="completed">
                                                Completed
                                            </option>
                                        </select>
                                    </label>

                                </div>

                                <label>
                                    Exam Location

                                    <input
                                        type="text"
                                        id="fe-location"
                                        maxlength="150"
                                        placeholder="Enter exam location"
                                    >
                                </label>

                                <label>
                                    Notes

                                    <textarea
                                        id="fe-notes"
                                        rows="3"
                                        maxlength="1000"
                                        placeholder="Syllabus, chapters or important details..."
                                    ></textarea>
                                </label>

                                <div class="fe-form-grid">

                                    <label>
                                        Result Obtained

                                        <input
                                            type="number"
                                            id="fe-obtained"
                                            min="0"
                                            max="100000"
                                            step="any"
                                            placeholder="Optional"
                                        >
                                    </label>

                                    <label>
                                        Result Status

                                        <select id="fe-result-status">
                                            <option value="no">
                                                Not announced
                                            </option>

                                            <option value="yes">
                                                Result available
                                            </option>
                                        </select>
                                    </label>

                                </div>

                                <div class="fe-form-actions">

                                    <button
                                        type="button"
                                        class="fe-secondary-btn"
                                        data-close
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="submit"
                                        class="fe-primary-btn"
                                        id="fe-save"
                                    >
                                        Save Exam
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

        /* ====================================================
           STYLES
        ==================================================== */

        injectStyles() {
            if (
                document.getElementById("focusly-exams-styles")
            ) {
                return;
            }

            const style = document.createElement("style");

            style.id = "focusly-exams-styles";

            style.textContent = `
                .fe-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .fe-wrapper *,
                .fe-wrapper *::before,
                .fe-wrapper *::after {
                    box-sizing: border-box;
                }

                .fe-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 15px;
                    margin-bottom: 22px;
                }

                .fe-eyebrow {
                    display: block;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.4px;
                    margin-bottom: 7px;
                }

                .fe-heading h2 {
                    margin: 0 0 7px;
                    font-size: clamp(22px, 3vw, 30px);
                    font-weight: 800;
                }

                .fe-heading p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 13px;
                    line-height: 1.6;
                }

                .fe-primary-btn,
                .fe-secondary-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 7px;
                    min-height: 42px;
                    padding: 11px 16px;
                    border: 0;
                    border-radius: 10px;
                    font: inherit;
                    font-size: 13px;
                    font-weight: 750;
                    cursor: pointer;
                    transition:
                        transform .2s ease,
                        box-shadow .2s ease,
                        background .2s ease;
                }

                .fe-primary-btn {
                    color: #fff;
                    background: linear-gradient(
                        135deg,
                        #6658e8,
                        #5146d5
                    );
                    box-shadow: 0 5px 14px rgba(81,70,213,.18);
                }

                .fe-primary-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 8px 20px rgba(81,70,213,.24);
                }

                .fe-secondary-btn {
                    color: inherit;
                    background: var(--bg-secondary, #f0f1f7);
                }

                .fe-stats {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                    margin-bottom: 17px;
                }

                .fe-stat-card {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    min-width: 0;
                    padding: 16px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow: 0 3px 12px rgba(30,40,70,.025);
                }

                .fe-stat-card > span {
                    display: grid;
                    place-items: center;
                    flex: 0 0 40px;
                    width: 40px;
                    height: 40px;
                    border-radius: 11px;
                    background: rgba(101,88,223,.09);
                    font-size: 21px;
                }

                .fe-stat-card strong,
                .fe-stat-card small {
                    display: block;
                }

                .fe-stat-card strong {
                    font-size: 21px;
                    font-weight: 850;
                }

                .fe-stat-card small {
                    margin-top: 3px;
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                }

                .fe-highlight {
                    padding: 19px;
                    margin-bottom: 18px;
                    border-radius: 15px;
                    background: linear-gradient(
                        120deg,
                        #5146e5,
                        #766ce9
                    );
                    color: white;
                    box-shadow: 0 7px 20px rgba(81,70,213,.12);
                }

                .fe-highlight.empty {
                    background: var(--card-bg, #fff);
                    border: 1px solid var(--border-color, #e7e9f1);
                    color: var(--text-primary, #243047);
                    box-shadow: none;
                }

                .fe-highlight-label {
                    display: block;
                    margin-bottom: 8px;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.3px;
                    opacity: .8;
                }

                .fe-highlight h3 {
                    margin: 0 0 7px;
                    font-size: 19px;
                    font-weight: 800;
                    overflow-wrap: anywhere;
                }

                .fe-highlight p {
                    margin: 0 0 12px;
                    font-size: 12px;
                    line-height: 1.6;
                    opacity: .9;
                }

                .fe-countdown {
                    display: inline-flex;
                    align-items: center;
                    padding: 7px 11px;
                    border: 1px solid rgba(255,255,255,.25);
                    border-radius: 8px;
                    background: rgba(255,255,255,.14);
                    font-size: 11px;
                    font-weight: 750;
                }

                .fe-highlight.empty .fe-countdown {
                    color: #6558df;
                    border-color: rgba(101,88,223,.2);
                    background: rgba(101,88,223,.08);
                }

                .fe-toolbar {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    margin-bottom: 15px;
                }

                .fe-search {
                    display: flex;
                    align-items: center;
                    flex: 1;
                    gap: 9px;
                    min-width: 0;
                    padding: 0 13px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, #fff);
                }

                .fe-search span {
                    color: var(--text-muted, #8490a3);
                    font-size: 20px;
                }

                .fe-search input {
                    width: 100%;
                    min-width: 0;
                    min-height: 43px;
                    border: 0;
                    outline: 0;
                    background: transparent;
                    color: inherit;
                    font: inherit;
                    font-size: 12px;
                }

                .fe-toolbar select {
                    min-height: 43px;
                    padding: 0 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, #fff);
                    color: inherit;
                    font: inherit;
                    font-size: 12px;
                }

                .fe-filters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 17px;
                }

                .fe-filters button {
                    min-height: 34px;
                    padding: 8px 13px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--card-bg, #fff);
                    color: var(--text-muted, #8490a3);
                    font: inherit;
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                    transition: .2s ease;
                }

                .fe-filters button.active,
                .fe-filters button:hover {
                    border-color: #6558df;
                    background: rgba(101,88,223,.09);
                    color: #6558df;
                }

                .fe-exam-list {
                    display: grid;
                    gap: 13px;
                }

                .fe-exam-card {
                    min-width: 0;
                    padding: 17px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow: 0 3px 12px rgba(30,40,70,.025);
                    transition:
                        transform .2s ease,
                        box-shadow .2s ease;
                }

                .fe-exam-card:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 7px 20px rgba(30,40,70,.07);
                }

                .fe-exam-top {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 13px;
                }

                .fe-exam-top h3 {
                    margin: 0 0 5px;
                    font-size: 15px;
                    font-weight: 800;
                    overflow-wrap: anywhere;
                }

                .fe-exam-subject {
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                }

                .fe-status {
                    flex-shrink: 0;
                    padding: 6px 10px;
                    border-radius: 8px;
                    font-size: 10px;
                    font-weight: 800;
                }

                .fe-status.upcoming {
                    color: #4c69ce;
                    background: rgba(76,105,206,.1);
                }

                .fe-status.preparing {
                    color: #b47a1f;
                    background: rgba(229,162,59,.13);
                }

                .fe-status.completed {
                    color: #159578;
                    background: rgba(32,169,148,.11);
                }

                .fe-status.past {
                    color: #d05b69;
                    background: rgba(208,91,105,.1);
                }

                .fe-exam-details {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 9px 15px;
                    margin-top: 15px;
                }

                .fe-detail {
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    line-height: 1.5;
                    overflow-wrap: anywhere;
                }

                .fe-exam-notes {
                    margin: 12px 0 0;
                    padding: 10px 12px;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    line-height: 1.6;
                    white-space: pre-wrap;
                    overflow-wrap: anywhere;
                }

                .fe-exam-footer {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    margin-top: 15px;
                    padding-top: 12px;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fe-exam-countdown {
                    color: #6558df;
                    font-size: 11px;
                    font-weight: 800;
                }

                .fe-exam-actions {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 7px;
                }

                .fe-exam-actions button {
                    min-height: 30px;
                    padding: 6px 11px;
                    border: 0;
                    border-radius: 7px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font: inherit;
                    font-size: 10px;
                    font-weight: 750;
                    cursor: pointer;
                }

                .fe-exam-actions button[data-delete-exam] {
                    color: #d65b69;
                }

                .fe-empty {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 8px;
                    padding: 35px 15px;
                    border: 1px dashed var(--border-color, #e7e9f1);
                    border-radius: 13px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 12px;
                }

                .fe-empty strong {
                    color: var(--text-primary, #243047);
                    font-size: 14px;
                }

                /* Modal */

                .fe-modal[hidden] {
                    display: none !important;
                }

                .fe-modal {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    display: grid;
                    place-items: center;
                    padding: 15px;
                }

                .fe-backdrop {
                    position: absolute;
                    inset: 0;
                    background: rgba(14,20,38,.58);
                    backdrop-filter: blur(4px);
                }

                .fe-modal-box {
                    position: relative;
                    z-index: 1;
                    width: min(100%, 560px);
                    max-height: min(90vh, 780px);
                    overflow-y: auto;
                    padding: 23px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 17px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-primary, #243047);
                    box-shadow: 0 20px 70px rgba(0,0,0,.2);
                    animation: feModalEnter .22s ease both;
                }

                @keyframes feModalEnter {
                    from {
                        opacity: 0;
                        transform: translateY(12px) scale(.98);
                    }

                    to {
                        opacity: 1;
                        transform: translateY(0) scale(1);
                    }
                }

                .fe-modal-heading {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 15px;
                    margin-bottom: 19px;
                }

                .fe-modal-heading h3 {
                    margin: 0;
                    font-size: 19px;
                    font-weight: 800;
                }

                .fe-close {
                    display: grid;
                    place-items: center;
                    flex: 0 0 35px;
                    width: 35px;
                    height: 35px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 23px;
                    cursor: pointer;
                }

                .fe-modal form {
                    display: grid;
                    gap: 14px;
                }

                .fe-modal label {
                    display: grid;
                    gap: 7px;
                    min-width: 0;
                    font-size: 12px;
                    font-weight: 750;
                }

                .fe-modal input,
                .fe-modal select,
                .fe-modal textarea {
                    display: block;
                    width: 100%;
                    min-width: 0;
                    min-height: 42px;
                    padding: 10px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: inherit;
                    font: inherit;
                    font-size: 13px;
                }

                .fe-modal textarea {
                    min-height: 85px;
                    resize: vertical;
                }

                .fe-form-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 12px;
                }

                .fe-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    flex-wrap: wrap;
                    gap: 9px;
                    margin-top: 8px;
                }

                .fe-wrapper button:focus-visible,
                .fe-wrapper input:focus-visible,
                .fe-wrapper select:focus-visible,
                .fe-wrapper textarea:focus-visible {
                    outline: 2px solid #6558df;
                    outline-offset: 3px;
                }

                @media (max-width: 900px) {
                    .fe-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                }

                @media (max-width: 700px) {
                    .fe-heading {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fe-toolbar {
                        align-items: stretch;
                        flex-direction: column;
                    }

                    .fe-toolbar select {
                        width: 100%;
                    }
                }

                @media (max-width: 430px) {
                    .fe-stat-card {
                        gap: 8px;
                        padding: 11px;
                    }

                    .fe-stat-card > span {
                        flex-basis: 32px;
                        width: 32px;
                        height: 32px;
                        font-size: 17px;
                    }

                    .fe-stat-card strong {
                        font-size: 18px;
                    }

                    .fe-stat-card small {
                        font-size: 9px;
                    }

                    .fe-exam-card {
                        padding: 13px;
                    }

                    .fe-exam-top {
                        flex-direction: column;
                    }

                    .fe-exam-footer {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fe-form-grid {
                        grid-template-columns: 1fr;
                    }

                    .fe-modal {
                        padding: 9px;
                    }

                    .fe-modal-box {
                        padding: 17px;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .fe-wrapper *,
                    .fe-wrapper *::before,
                    .fe-wrapper *::after {
                        animation-duration: .01ms !important;
                        animation-iteration-count: 1 !important;
                        transition-duration: .01ms !important;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        /* ====================================================
           SUBJECT INTEGRATION
        ==================================================== */

        populateSubjects() {
            const select = document.getElementById("fe-subject");

            if (!select) return;

            const previousValue = select.value;

            select.innerHTML = `
                <option value="">General</option>
            `;

            this.subjects.forEach(subject => {
                if (!subject || subject.id === undefined) return;

                const option = document.createElement("option");

                option.value = subject.id;
                option.textContent = subject.name || "Untitled Subject";

                select.appendChild(option);
            });

            if (
                previousValue &&
                [...select.options].some(
                    option => option.value === previousValue
                )
            ) {
                select.value = previousValue;
            }
        },

        /* ====================================================
           EVENT BINDING
        ==================================================== */

        bindEvents() {
            const container = document.getElementById(
                "exams-container"
            );

            if (
                !container ||
                container.dataset.eventsBound === "true"
            ) {
                return;
            }

            container.dataset.eventsBound = "true";

            container.addEventListener("click", event => {
                const target = event.target;

                if (target.closest("#fe-add-exam")) {
                    this.openModal();
                    return;
                }

                if (target.closest("[data-close]")) {
                    this.closeModal();
                    return;
                }

                const filterButton = target.closest("[data-filter]");

                if (filterButton) {
                    this.filter = filterButton.dataset.filter;

                    container
                        .querySelectorAll(".fe-filters button")
                        .forEach(button => {
                            const active = button === filterButton;

                            button.classList.toggle("active", active);

                            button.setAttribute(
                                "aria-pressed",
                                String(active)
                            );
                        });

                    this.renderExams();
                    return;
                }

                const editButton = target.closest(
                    "[data-edit-exam]"
                );

                if (editButton) {
                    this.editExam(editButton.dataset.editExam);
                    return;
                }

                const deleteButton = target.closest(
                    "[data-delete-exam]"
                );

                if (deleteButton) {
                    this.deleteExam(deleteButton.dataset.deleteExam);
                }
            });

            container.addEventListener("input", event => {
                if (event.target.id === "fe-search") {
                    this.searchQuery = event.target.value.trim();
                    this.renderExams();
                }
            });

            container.addEventListener("change", event => {
                if (event.target.id === "fe-sort") {
                    this.sortBy = event.target.value;
                    this.renderExams();
                }
            });

            container.addEventListener("submit", event => {
                if (event.target.id !== "fe-form") return;

                event.preventDefault();
                this.saveExam();
            });

            document.addEventListener("keydown", event => {
                const modal = document.getElementById("fe-modal");

                if (!modal || modal.hidden) return;

                if (event.key === "Escape") {
                    this.closeModal();
                }

                if (event.key === "Tab") {
                    this.trapModalFocus(event);
                }
            });
        },

        /* ====================================================
           MODAL
        ==================================================== */

        openModal(exam = null) {
            const modal = document.getElementById("fe-modal");
            const form = document.getElementById("fe-form");

            if (!modal || !form) return;

            this.previousFocus = document.activeElement;

            form.reset();

            this.editingId = exam ? exam.id : null;

            document.getElementById("fe-modal-title").textContent =
                exam ? "Edit Exam" : "Add New Exam";

            document.getElementById("fe-save").textContent =
                exam ? "Update Exam" : "Save Exam";

            if (exam) {
                document.getElementById("fe-title").value =
                    exam.title || "";

                document.getElementById("fe-subject").value =
                    exam.subjectId || "";

                document.getElementById("fe-type").value =
                    EXAM_TYPES[exam.type] ? exam.type : "other";

                document.getElementById("fe-date").value =
                    exam.date || "";

                document.getElementById("fe-time").value =
                    exam.time || "";

                document.getElementById("fe-total-marks").value =
                    exam.totalMarks ?? "";

                document.getElementById("fe-status").value =
                    ["upcoming", "preparing", "completed"].includes(
                        exam.status
                    )
                        ? exam.status
                        : "upcoming";

                document.getElementById("fe-location").value =
                    exam.location || "";

                document.getElementById("fe-notes").value =
                    exam.notes || "";

                document.getElementById("fe-obtained").value =
                    exam.obtainedMarks ?? "";

                document.getElementById("fe-result-status").value =
                    exam.resultRecorded ? "yes" : "no";

            } else {
                document.getElementById("fe-date").value = this.today();
            }

            modal.hidden = false;
            document.body.style.overflow = "hidden";

            window.setTimeout(() => {
                document.getElementById("fe-title")?.focus();
            }, 40);
        },

        closeModal() {
            const modal = document.getElementById("fe-modal");

            if (modal) {
                modal.hidden = true;
            }

            document.body.style.overflow = "";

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
            const modal = document.getElementById("fe-modal");

            if (!modal) return;

            const focusable = modal.querySelectorAll(
                'button:not([disabled]), input:not([disabled]), ' +
                'select:not([disabled]), textarea:not([disabled]), ' +
                '[tabindex]:not([tabindex="-1"])'
            );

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
           SAVE EXAM
        ==================================================== */

        saveExam() {
            const title = document.getElementById(
                "fe-title"
            ).value.trim();

            const date = document.getElementById(
                "fe-date"
            ).value;

            const totalValue = document.getElementById(
                "fe-total-marks"
            ).value;

            const obtainedValue = document.getElementById(
                "fe-obtained"
            ).value;

            const totalMarks = totalValue === ""
                ? null
                : Number(totalValue);

            const obtainedMarks = obtainedValue === ""
                ? null
                : Number(obtainedValue);

            const resultRecorded =
                document.getElementById(
                    "fe-result-status"
                ).value === "yes";

            if (!title || !this.parseDate(date)) {
                this.notify(
                    "Enter a valid exam name and date.",
                    "error"
                );
                return;
            }

            if (
                totalMarks !== null &&
                (
                    !Number.isFinite(totalMarks) ||
                    totalMarks < 0 ||
                    totalMarks > 100000
                )
            ) {
                this.notify("Enter valid total marks.", "error");
                return;
            }

            if (
                obtainedMarks !== null &&
                (
                    !Number.isFinite(obtainedMarks) ||
                    obtainedMarks < 0 ||
                    obtainedMarks > 100000
                )
            ) {
                this.notify("Enter valid obtained marks.", "error");
                return;
            }

            if (
                obtainedMarks !== null &&
                totalMarks !== null &&
                obtainedMarks > totalMarks
            ) {
                this.notify(
                    "Obtained marks cannot exceed total marks.",
                    "error"
                );
                return;
            }

            if (
                resultRecorded &&
                (
                    totalMarks === null ||
                    obtainedMarks === null
                )
            ) {
                this.notify(
                    "Enter total and obtained marks before recording a result.",
                    "error"
                );
                return;
            }

            const type = document.getElementById(
                "fe-type"
            ).value;

            const status = document.getElementById(
                "fe-status"
            ).value;

            const now = Date.now();

            const data = {
                title,

                subjectId: document.getElementById(
                    "fe-subject"
                ).value,

                type: EXAM_TYPES[type] ? type : "other",

                date,

                time: document.getElementById(
                    "fe-time"
                ).value,

                totalMarks,

                status: [
                    "upcoming",
                    "preparing",
                    "completed"
                ].includes(status)
                    ? status
                    : "upcoming",

                location: document.getElementById(
                    "fe-location"
                ).value.trim(),

                notes: document.getElementById(
                    "fe-notes"
                ).value.trim(),

                obtainedMarks,

                resultRecorded,

                updatedAt: now
            };

            const previous = this.exams.map(
                exam => ({ ...exam })
            );

            const wasEditing = Boolean(this.editingId);

            if (wasEditing) {
                const index = this.exams.findIndex(
                    exam => exam.id === this.editingId
                );

                if (index === -1) {
                    this.notify(
                        "This exam could not be found.",
                        "error"
                    );
                    return;
                }

                this.exams[index] = {
                    ...this.exams[index],
                    ...data
                };

            } else {
                this.exams.unshift({
                    id: this.generateId(),
                    ...data,
                    createdAt: now
                });
            }

            if (!this.saveData()) {
                this.exams = previous;

                this.notify(
                    "Could not save exam. Please check available storage.",
                    "error"
                );

                return;
            }

            this.closeModal();
            this.render();

            this.notify(
                wasEditing
                    ? "Exam updated successfully."
                    : "Exam added successfully.",
                "success"
            );
        },

        /* ====================================================
           EDIT EXAM
        ==================================================== */

        editExam(id) {
            const exam = this.exams.find(
                item => item.id === id
            );

            if (exam) {
                this.openModal(exam);
            }
        },

        /* ====================================================
           DELETE EXAM
        ==================================================== */

        deleteExam(id) {
            const exam = this.exams.find(
                item => item.id === id
            );

            if (!exam) return;

            if (!window.confirm(`Delete "${exam.title}"?`)) {
                return;
            }

            const previous = this.exams.map(
                item => ({ ...item })
            );

            this.exams = this.exams.filter(
                item => item.id !== id
            );

            if (!this.saveData()) {
                this.exams = previous;

                this.notify(
                    "Could not delete exam.",
                    "error"
                );

                return;
            }

            this.render();

            this.notify(
                "Exam deleted successfully.",
                "success"
            );
        },

        /* ====================================================
           STATISTICS
        ==================================================== */

        getStats() {
            const statuses = this.exams.map(
                exam => this.getStatus(exam)
            );

            return {
                total: this.exams.length,

                upcoming: statuses.filter(
                    status => status === "upcoming"
                ).length,

                preparing: statuses.filter(
                    status => status === "preparing"
                ).length,

                completed: statuses.filter(
                    status => status === "completed"
                ).length,

                past: statuses.filter(
                    status => status === "past"
                ).length
            };
        },

        renderStats() {
            const stats = this.getStats();

            const elements = {
                "fe-total": stats.total,
                "fe-upcoming": stats.upcoming,
                "fe-preparing": stats.preparing,
                "fe-completed": stats.completed
            };

            Object.entries(elements).forEach(([id, value]) => {
                const element = document.getElementById(id);

                if (element) {
                    element.textContent = value;
                }
            });
        },

        /* ====================================================
           NEXT EXAM HIGHLIGHT
        ==================================================== */

        renderHighlight() {
            const container = document.getElementById(
                "fe-next-exam"
            );

            if (!container) return;

            const nextExam = this.exams
                .filter(exam => {
                    return (
                        exam.date >= this.today() &&
                        this.getStatus(exam) !== "completed"
                    );
                })
                .sort((a, b) => {
                    return (
                        a.date.localeCompare(b.date) ||
                        (a.time || "").localeCompare(b.time || "")
                    );
                })[0];

            if (!nextExam) {
                container.classList.add("empty");

                container.innerHTML = `
                    <span class="fe-highlight-label">
                        YOUR NEXT EXAM
                    </span>

                    <h3>No upcoming exams</h3>

                    <p>
                        Add your next exam to start planning your preparation.
                    </p>
                `;

                return;
            }

            container.classList.remove("empty");

            container.innerHTML = `
                <span class="fe-highlight-label">
                    YOUR NEXT EXAM
                </span>

                <h3>
                    ${this.escapeHTML(nextExam.title)}
                </h3>

                <p>
                    ${this.escapeHTML(
                        this.getSubjectName(nextExam.subjectId)
                    )}

                    · ${this.formatDate(nextExam.date)}

                    ${nextExam.time
                        ? " · " + this.escapeHTML(nextExam.time)
                        : ""}
                </p>

                <span class="fe-countdown">
                    ${this.escapeHTML(
                        this.getCountdown(nextExam)
                    )}
                </span>
            `;
        },

        /* ====================================================
           EXAM LIST
        ==================================================== */

        renderExams() {
            const container = document.getElementById(
                "fe-exam-list"
            );

            if (!container) return;

            const exams = this.getFilteredExams();

            if (!exams.length) {
                container.innerHTML = `
                    <div class="fe-empty">
                        <div style="font-size:34px">📚</div>

                        <strong>No exams found</strong>

                        <span>
                            Add an exam or change your search and filters.
                        </span>
                    </div>
                `;

                return;
            }

            container.innerHTML = exams.map(exam => {
                const status = this.getStatus(exam);

                const statusLabel =
                    STATUS_LABELS[status] || "Upcoming";

                let resultHTML = "";

                if (
                    exam.resultRecorded &&
                    Number(exam.totalMarks) > 0
                ) {
                    const percentage = Math.round(
                        (
                            Number(exam.obtainedMarks) /
                            Number(exam.totalMarks)
                        ) * 100
                    );

                    resultHTML = `
                        <span class="fe-detail">
                            Result:
                            ${this.escapeHTML(exam.obtainedMarks)}
                            /
                            ${this.escapeHTML(exam.totalMarks)}
                            (${percentage}%)
                        </span>
                    `;
                }

                return `
                    <article class="fe-exam-card">

                        <div class="fe-exam-top">

                            <div>
                                <h3>
                                    ${this.escapeHTML(exam.title)}
                                </h3>

                                <span class="fe-exam-subject">
                                    ${this.escapeHTML(
                                        this.getSubjectName(exam.subjectId)
                                    )}
                                    ·
                                    ${this.escapeHTML(
                                        this.getExamType(exam.type)
                                    )}
                                </span>
                            </div>

                            <span class="fe-status ${status}">
                                ${statusLabel}
                            </span>

                        </div>

                        <div class="fe-exam-details">

                            <span class="fe-detail">
                                📅 ${this.formatDate(exam.date)}
                            </span>

                            ${exam.time ? `
                                <span class="fe-detail">
                                    ⏰ ${this.escapeHTML(exam.time)}
                                </span>
                            ` : ""}

                            ${exam.totalMarks !== null &&
                              exam.totalMarks !== undefined ? `
                                <span class="fe-detail">
                                    Marks:
                                    ${this.escapeHTML(exam.totalMarks)}
                                </span>
                            ` : ""}

                            ${exam.location ? `
                                <span class="fe-detail">
                                    📍 ${this.escapeHTML(exam.location)}
                                </span>
                            ` : ""}

                            ${resultHTML}

                        </div>

                        ${exam.notes ? `
                            <p class="fe-exam-notes">
                                ${this.escapeHTML(exam.notes)}
                            </p>
                        ` : ""}

                        <div class="fe-exam-footer">

                            <span class="fe-exam-countdown">
                                ${this.escapeHTML(
                                    this.getCountdown(exam)
                                )}
                            </span>

                            <div class="fe-exam-actions">

                                <button
                                    type="button"
                                    data-edit-exam="${this.escapeHTML(exam.id)}"
                                    aria-label="Edit ${this.escapeHTML(exam.title)}"
                                >
                                    Edit
                                </button>

                                <button
                                    type="button"
                                    data-delete-exam="${this.escapeHTML(exam.id)}"
                                    aria-label="Delete ${this.escapeHTML(exam.title)}"
                                >
                                    Delete
                                </button>

                            </div>

                        </div>

                    </article>
                `;
            }).join("");
        },

        /* ====================================================
           MAIN RENDER
        ==================================================== */

        render() {
            this.renderStats();
            this.renderHighlight();
            this.renderExams();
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
            this.populateSubjects();
            this.render();

            return true;
        }
    };

    /* ========================================================
       GLOBAL ACCESS
    ======================================================== */

    window.FocuslyExams = FocuslyExams;

    /* ========================================================
       SAFE INITIALIZATION
    ======================================================== */

    function initializeExams() {
        if (FocuslyExams.init()) return;

        let attempts = 0;

        const retry = window.setInterval(() => {
            attempts++;

            if (
                FocuslyExams.init() ||
                attempts >= 10
            ) {
                window.clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeExams,
            { once: true }
        );
    } else {
        initializeExams();
    }

    /* ========================================================
       PAGE NAVIGATION INTEGRATION
    ======================================================== */

    document.addEventListener(
        "focusly:page-changed",
        event => {
            if (
                event.detail &&
                event.detail.page === "exams"
            ) {
                FocuslyExams.refresh();
            }
        }
    );

})();