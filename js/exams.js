/* ============================================================
   FOCUSLY — EXAM CENTER MODULE
   File: js/exams.js
   Storage: FocuslyStorage (LocalStorage)
   ============================================================ */

(function () {
    "use strict";

    const FocuslyExams = {
        exams: [],
        subjects: [],
        filter: "all",
        searchQuery: "",
        sortBy: "date",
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
            const exams = FocuslyStorage.get("exams");
            const subjects = FocuslyStorage.get("subjects");

            this.exams = Array.isArray(exams) ? exams : [];
            this.subjects = Array.isArray(subjects) ? subjects : [];
        },

        saveData() {
            return FocuslyStorage.set("exams", this.exams);
        },

        generateId() {
            return "exam_" +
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

            if (!date) return "Date not set";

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

        getCountdown(exam) {
            const examDate = this.parseDate(exam.date);

            if (!examDate) return "Date unavailable";

            const today = this.parseDate(this.today());

            const difference = Math.round(
                (examDate - today) / 86400000
            );

            if (difference < 0) {
                return "Exam completed";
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
            if (exam.resultRecorded) return "completed";

            if (exam.status === "completed") return "completed";

            if (exam.status === "preparing") return "preparing";

            if (exam.date < this.today()) return "past";

            return "upcoming";
        },

        getFilteredExams() {
            let result = [...this.exams];

            if (this.filter !== "all") {
                result = result.filter(exam => {
                    const status = this.getStatus(exam);

                    if (this.filter === "upcoming") {
                        return status === "upcoming" ||
                            status === "preparing";
                    }

                    if (this.filter === "preparing") {
                        return status === "preparing";
                    }

                    if (this.filter === "completed") {
                        return status === "completed";
                    }

                    if (this.filter === "past") {
                        return status === "past";
                    }

                    return true;
                });
            }

            if (this.searchQuery) {
                const query = this.searchQuery.toLowerCase();

                result = result.filter(exam => {
                    return (
                        (exam.title || "").toLowerCase().includes(query) ||
                        this.getSubjectName(exam.subjectId)
                            .toLowerCase().includes(query) ||
                        (exam.location || "").toLowerCase().includes(query)
                    );
                });
            }

            if (this.sortBy === "date") {
                result.sort((a, b) =>
                    (a.date || "").localeCompare(b.date || "")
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
            const page = document.getElementById("page-exams");

            if (!page) return;

            let container = document.getElementById("exams-container");

            if (!container) {
                container = document.createElement("div");
                container.id = "exams-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fe-wrapper">

                    <header class="fe-heading">
                        <div>
                            <span class="fe-eyebrow">PREPARE WITH CONFIDENCE</span>
                            <h2>Exam Center</h2>
                            <p>Keep track of exams, preparation and results.</p>
                        </div>

                        <button class="fe-primary-btn" id="fe-add-exam">
                            ＋ Add Exam
                        </button>
                    </header>

                    <div class="fe-stats">

                        <div class="fe-stat-card">
                            <span>📚</span>
                            <div>
                                <strong id="fe-total">0</strong>
                                <small>Total Exams</small>
                            </div>
                        </div>

                        <div class="fe-stat-card">
                            <span>⏳</span>
                            <div>
                                <strong id="fe-upcoming">0</strong>
                                <small>Upcoming</small>
                            </div>
                        </div>

                        <div class="fe-stat-card">
                            <span>🎯</span>
                            <div>
                                <strong id="fe-preparing">0</strong>
                                <small>Preparing</small>
                            </div>
                        </div>

                        <div class="fe-stat-card">
                            <span>🏆</span>
                            <div>
                                <strong id="fe-completed">0</strong>
                                <small>Completed</small>
                            </div>
                        </div>

                    </div>

                    <div class="fe-highlight" id="fe-next-exam"></div>

                    <div class="fe-toolbar">

                        <div class="fe-search">
                            <span>⌕</span>
                            <input
                                type="search"
                                id="fe-search"
                                placeholder="Search exams or subjects..."
                                aria-label="Search exams"
                            >
                        </div>

                        <select id="fe-sort" aria-label="Sort exams">
                            <option value="date">Sort by date</option>
                            <option value="newest">Newest first</option>
                            <option value="name">Sort by name</option>
                        </select>

                    </div>

                    <div class="fe-filters">
                        <button class="active" data-filter="all">All</button>
                        <button data-filter="upcoming">Upcoming</button>
                        <button data-filter="preparing">Preparing</button>
                        <button data-filter="completed">Completed</button>
                        <button data-filter="past">Past</button>
                    </div>

                    <div id="fe-exam-list" class="fe-exam-list"></div>

                    <div class="fe-modal" id="fe-modal" hidden>

                        <div class="fe-backdrop" data-close></div>

                        <div class="fe-modal-box"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fe-modal-title">

                            <div class="fe-modal-heading">
                                <div>
                                    <span class="fe-eyebrow">EXAM DETAILS</span>
                                    <h3 id="fe-modal-title">Add New Exam</h3>
                                </div>

                                <button type="button"
                                    class="fe-close"
                                    data-close>×</button>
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
                                            <option value="">General</option>
                                        </select>
                                    </label>

                                    <label>
                                        Exam Type
                                        <select id="fe-type">
                                            <option value="unit">Unit Test</option>
                                            <option value="monthly">Monthly Test</option>
                                            <option value="midterm">Midterm</option>
                                            <option value="final">Final Exam</option>
                                            <option value="mock">Mock Test</option>
                                            <option value="other">Other</option>
                                        </select>
                                    </label>

                                </div>

                                <div class="fe-form-grid">

                                    <label>
                                        Exam Date *
                                        <input type="date" id="fe-date" required>
                                    </label>

                                    <label>
                                        Exam Time
                                        <input type="time" id="fe-time">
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
                                            placeholder="e.g. 100"
                                        >
                                    </label>

                                    <label>
                                        Preparation Status
                                        <select id="fe-status">
                                            <option value="upcoming">Not Started</option>
                                            <option value="preparing">Preparing</option>
                                            <option value="completed">Completed</option>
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
                                            placeholder="Optional"
                                        >
                                    </label>

                                    <label>
                                        Result Status
                                        <select id="fe-result-status">
                                            <option value="no">Not announced</option>
                                            <option value="yes">Result available</option>
                                        </select>
                                    </label>

                                </div>

                                <div class="fe-form-actions">
                                    <button type="button"
                                        class="fe-secondary-btn"
                                        data-close>Cancel</button>

                                    <button type="submit"
                                        class="fe-primary-btn"
                                        id="fe-save">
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

        injectStyles() {
            if (document.getElementById("focusly-exams-styles")) return;

            const style = document.createElement("style");
            style.id = "focusly-exams-styles";

            style.textContent = `
                .fe-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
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
                }

                .fe-heading p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 13px;
                }

                .fe-primary-btn,
                .fe-secondary-btn {
                    border: 0;
                    border-radius: 10px;
                    padding: 12px 16px;
                    font-size: 13px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fe-primary-btn {
                    color: white;
                    background: #5146e5;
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
                    padding: 16px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fe-stat-card > span {
                    font-size: 22px;
                }

                .fe-stat-card strong,
                .fe-stat-card small {
                    display: block;
                }

                .fe-stat-card strong {
                    font-size: 21px;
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
                    background: linear-gradient(120deg, #5146e5, #766ce9);
                    color: white;
                }

                .fe-highlight.empty {
                    background: var(--card-bg, #fff);
                    border: 1px solid var(--border-color, #e7e9f1);
                    color: var(--text-primary, #243047);
                }

                .fe-highlight-label {
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.3px;
                    opacity: .8;
                }

                .fe-highlight h3 {
                    margin: 8px 0;
                    font-size: 19px;
                }

                .fe-highlight p {
                    margin: 0;
                    font-size: 12px;
                    opacity: .85;
                }

                .fe-countdown {
                    display: inline-block;
                    margin-top: 13px;
                    padding: 7px 11px;
                    border-radius: 8px;
                    background: rgba(255,255,255,.18);
                    font-size: 12px;
                    font-weight: 750;
                }

                .fe-toolbar {
                    display: flex;
                    gap: 12px;
                    margin-bottom: 14px;
                }

                .fe-search {
                    display: flex;
                    align-items: center;
                    flex: 1;
                    gap: 9px;
                    min-height: 43px;
                    padding: 0 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fe-search span {
                    font-size: 20px;
                    color: var(--text-muted, #8490a3);
                }

                .fe-search input {
                    width: 100%;
                    border: 0;
                    outline: 0;
                    background: transparent;
                    color: inherit;
                    font: inherit;
                    font-size: 13px;
                }

                .fe-toolbar select,
                .fe-modal input,
                .fe-modal select,
                .fe-modal textarea {
                    min-width: 0;
                    padding: 11px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: inherit;
                    font: inherit;
                    font-size: 13px;
                }

                .fe-filters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 17px;
                }

                .fe-filters button {
                    padding: 8px 13px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    cursor: pointer;
                }

                .fe-filters button.active {
                    color: white;
                    background: #5146e5;
                    border-color: #5146e5;
                }

                .fe-exam-list {
                    display: grid;
                    gap: 13px;
                }

                .fe-exam-card {
                    padding: 17px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fe-exam-top {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    gap: 12px;
                }

                .fe-exam-card h3 {
                    margin: 0 0 6px;
                    font-size: 15px;
                    overflow-wrap: anywhere;
                }

                .fe-exam-subject {
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                }

                .fe-status {
                    display: inline-block;
                    padding: 6px 9px;
                    border-radius: 20px;
                    font-size: 10px;
                    font-weight: 700;
                    white-space: nowrap;
                }

                .fe-status.upcoming {
                    color: #3c65cb;
                    background: #eaf0ff;
                }

                .fe-status.preparing {
                    color: #a16d13;
                    background: #fff3d8;
                }

                .fe-status.completed {
                    color: #16866b;
                    background: #e4f7ef;
                }

                .fe-status.past {
                    color: #777;
                    background: #eeeeee;
                }

                .fe-exam-details {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-top: 13px;
                }

                .fe-detail {
                    padding: 6px 9px;
                    border-radius: 8px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: var(--text-muted, #687386);
                    font-size: 10px;
                }

                .fe-exam-notes {
                    margin: 12px 0 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                    line-height: 1.6;
                    overflow-wrap: anywhere;
                }

                .fe-exam-footer {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 10px;
                    margin-top: 14px;
                    padding-top: 12px;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fe-exam-countdown {
                    font-size: 11px;
                    font-weight: 750;
                    color: #6558df;
                }

                .fe-exam-actions {
                    display: flex;
                    gap: 6px;
                }

                .fe-exam-actions button {
                    padding: 7px 10px;
                    border: 0;
                    border-radius: 7px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 11px;
                    cursor: pointer;
                }

                .fe-empty {
                    padding: 40px 15px;
                    text-align: center;
                    border: 1px dashed var(--border-color, #dfe2eb);
                    border-radius: 14px;
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                }

                .fe-empty strong {
                    display: block;
                    margin: 9px 0 5px;
                    color: var(--text-primary, #243047);
                    font-size: 14px;
                }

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
                    background: rgba(15,20,40,.58);
                    backdrop-filter: blur(4px);
                }

                .fe-modal-box {
                    position: relative;
                    width: min(100%, 560px);
                    max-height: 90vh;
                    overflow-y: auto;
                    padding: 23px;
                    border-radius: 18px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-primary, #243047);
                    box-shadow: 0 20px 70px rgba(0,0,0,.2);
                }

                .fe-modal-heading {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 19px;
                }

                .fe-modal-heading h3 {
                    margin: 0;
                    font-size: 20px;
                }

                .fe-close {
                    width: 34px;
                    height: 34px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 22px;
                    cursor: pointer;
                }

                .fe-modal form {
                    display: grid;
                    gap: 13px;
                }

                .fe-modal label {
                    display: grid;
                    gap: 7px;
                    font-size: 12px;
                    font-weight: 700;
                }

                .fe-modal input,
                .fe-modal select,
                .fe-modal textarea {
                    width: 100%;
                    box-sizing: border-box;
                }

                .fe-modal textarea {
                    resize: vertical;
                }

                .fe-form-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 12px;
                }

                .fe-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 9px;
                    margin-top: 8px;
                }

                @media (max-width: 700px) {
                    .fe-heading {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fe-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .fe-toolbar {
                        flex-direction: column;
                    }

                    .fe-toolbar select {
                        width: 100%;
                    }
                }

                @media (max-width: 430px) {
                    .fe-stat-card {
                        padding: 11px;
                        gap: 8px;
                    }

                    .fe-stat-card > span {
                        font-size: 18px;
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

                    .fe-modal-box {
                        padding: 17px;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        populateSubjects() {
            const select = document.getElementById("fe-subject");

            if (!select) return;

            select.innerHTML = '<option value="">General</option>';

            this.subjects.forEach(subject => {
                if (!subject || !subject.id) return;

                const option = document.createElement("option");
                option.value = subject.id;
                option.textContent = subject.name || "Untitled Subject";

                select.appendChild(option);
            });
        },

        bindEvents() {
            const container = document.getElementById("exams-container");

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            container.addEventListener("click", event => {
                if (event.target.closest("#fe-add-exam")) {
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

                    container.querySelectorAll(".fe-filters button")
                        .forEach(button => {
                            button.classList.toggle(
                                "active",
                                button === filterButton
                            );
                        });

                    this.render();
                    return;
                }

                const editButton = event.target.closest("[data-edit-exam]");

                if (editButton) {
                    this.editExam(editButton.dataset.editExam);
                    return;
                }

                const deleteButton = event.target.closest("[data-delete-exam]");

                if (deleteButton) {
                    this.deleteExam(deleteButton.dataset.deleteExam);
                }
            });

            container.addEventListener("input", event => {
                if (event.target.id === "fe-search") {
                    this.searchQuery = event.target.value.trim();
                    this.render();
                }
            });

            container.addEventListener("change", event => {
                if (event.target.id === "fe-sort") {
                    this.sortBy = event.target.value;
                    this.render();
                }
            });

            container.addEventListener("submit", event => {
                if (event.target.id === "fe-form") {
                    event.preventDefault();
                    this.saveExam();
                }
            });
        },

        openModal(exam = null) {
            const modal = document.getElementById("fe-modal");
            const form = document.getElementById("fe-form");

            if (!modal || !form) return;

            form.reset();

            this.editingId = exam ? exam.id : null;

            document.getElementById("fe-modal-title").textContent =
                exam ? "Edit Exam" : "Add New Exam";

            document.getElementById("fe-save").textContent =
                exam ? "Update Exam" : "Save Exam";

            if (exam) {
                document.getElementById("fe-title").value = exam.title || "";
                document.getElementById("fe-subject").value =
                    exam.subjectId || "";
                document.getElementById("fe-type").value =
                    exam.type || "other";
                document.getElementById("fe-date").value = exam.date || "";
                document.getElementById("fe-time").value = exam.time || "";
                document.getElementById("fe-total-marks").value =
                    exam.totalMarks ?? "";
                document.getElementById("fe-status").value =
                    exam.status || "upcoming";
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

            document.getElementById("fe-title").focus();
        },

        closeModal() {
            const modal = document.getElementById("fe-modal");

            if (modal) modal.hidden = true;

            document.body.style.overflow = "";
            this.editingId = null;
        },

        saveExam() {
            const title = document.getElementById("fe-title").value.trim();
            const date = document.getElementById("fe-date").value;

            const totalMarksValue =
                document.getElementById("fe-total-marks").value;

            const obtainedValue =
                document.getElementById("fe-obtained").value;

            const totalMarks = totalMarksValue === ""
                ? null
                : Number(totalMarksValue);

            const obtainedMarks = obtainedValue === ""
                ? null
                : Number(obtainedValue);

            const resultRecorded =
                document.getElementById("fe-result-status").value === "yes";

            if (!title || !this.parseDate(date)) {
                this.notify("Enter a valid exam name and date.", "error");
                return;
            }

            if (
                totalMarks !== null &&
                (!Number.isFinite(totalMarks) || totalMarks < 0)
            ) {
                this.notify("Enter valid total marks.", "error");
                return;
            }

            if (
                obtainedMarks !== null &&
                (!Number.isFinite(obtainedMarks) || obtainedMarks < 0)
            ) {
                this.notify("Enter valid obtained marks.", "error");
                return;
            }

            if (
                resultRecorded &&
                (totalMarks === null ||
                 obtainedMarks === null ||
                 obtainedMarks > totalMarks)
            ) {
                this.notify(
                    "Enter valid total and obtained marks before recording a result.",
                    "error"
                );
                return;
            }

            const now = Date.now();

            const data = {
                title,
                subjectId: document.getElementById("fe-subject").value,
                type: document.getElementById("fe-type").value,
                date,
                time: document.getElementById("fe-time").value,
                totalMarks,
                status: document.getElementById("fe-status").value,
                location: document.getElementById("fe-location").value.trim(),
                notes: document.getElementById("fe-notes").value.trim(),
                obtainedMarks,
                resultRecorded,
                updatedAt: now
            };

            const previous = [...this.exams];

            if (this.editingId) {
                const index = this.exams.findIndex(
                    item => item.id === this.editingId
                );

                if (index === -1) return;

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

            if (this.saveData() === false) {
                this.exams = previous;
                this.notify("Could not save exam. Storage may be full.", "error");
                return;
            }

            const wasEditing = Boolean(this.editingId);

            this.closeModal();
            this.render();

            this.notify(
                wasEditing
                    ? "Exam updated successfully."
                    : "Exam added successfully.",
                "success"
            );
        },

        editExam(id) {
            const exam = this.exams.find(item => item.id === id);

            if (exam) this.openModal(exam);
        },

        deleteExam(id) {
            const exam = this.exams.find(item => item.id === id);

            if (!exam) return;

            if (!window.confirm(`Delete "${exam.title}"?`)) return;

            const previous = [...this.exams];

            this.exams = this.exams.filter(item => item.id !== id);

            if (this.saveData() === false) {
                this.exams = previous;
                this.notify("Could not delete exam.", "error");
                return;
            }

            this.render();
            this.notify("Exam deleted.", "success");
        },

        getStats() {
            return {
                total: this.exams.length,

                upcoming: this.exams.filter(exam => {
                    const status = this.getStatus(exam);

                    return status === "upcoming";
                }).length,

                preparing: this.exams.filter(
                    exam => this.getStatus(exam) === "preparing"
                ).length,

                completed: this.exams.filter(
                    exam => this.getStatus(exam) === "completed"
                ).length
            };
        },

        renderStats() {
            const stats = this.getStats();

            document.getElementById("fe-total").textContent = stats.total;
            document.getElementById("fe-upcoming").textContent = stats.upcoming;
            document.getElementById("fe-preparing").textContent = stats.preparing;
            document.getElementById("fe-completed").textContent = stats.completed;
        },

        renderHighlight() {
            const container = document.getElementById("fe-next-exam");

            if (!container) return;

            const nextExam = this.exams
                .filter(exam =>
                    exam.date >= this.today() &&
                    this.getStatus(exam) !== "completed"
                )
                .sort((a, b) => a.date.localeCompare(b.date))[0];

            if (!nextExam) {
                container.classList.add("empty");

                container.innerHTML = `
                    <span class="fe-highlight-label">YOUR NEXT EXAM</span>
                    <h3>No upcoming exams</h3>
                    <p>Add your next exam to start planning your preparation.</p>
                `;

                return;
            }

            container.classList.remove("empty");

            container.innerHTML = `
                <span class="fe-highlight-label">YOUR NEXT EXAM</span>

                <h3>${this.escapeHTML(nextExam.title)}</h3>

                <p>
                    ${this.escapeHTML(this.getSubjectName(nextExam.subjectId))}
                    · ${this.formatDate(nextExam.date)}
                    ${nextExam.time
                        ? " · " + this.escapeHTML(nextExam.time)
                        : ""}
                </p>

                <span class="fe-countdown">
                    ${this.escapeHTML(this.getCountdown(nextExam))}
                </span>
            `;
        },

        renderExams() {
            const container = document.getElementById("fe-exam-list");

            if (!container) return;

            const exams = this.getFilteredExams();

            if (!exams.length) {
                container.innerHTML = `
                    <div class="fe-empty">
                        <div style="font-size:34px">📚</div>
                        <strong>No exams found</strong>
                        <span>Add an exam or change your filters.</span>
                    </div>
                `;

                return;
            }

            container.innerHTML = exams.map(exam => {
                const status = this.getStatus(exam);

                const statusLabels = {
                    upcoming: "Upcoming",
                    preparing: "Preparing",
                    completed: "Completed",
                    past: "Past"
                };

                let resultHTML = "";

                if (exam.resultRecorded) {
                    const percentage = exam.totalMarks > 0
                        ? Math.round(
                            (exam.obtainedMarks / exam.totalMarks) * 100
                        )
                        : 0;

                    resultHTML = `
                        <span class="fe-detail">
                            Result: ${exam.obtainedMarks}/${exam.totalMarks}
                            (${percentage}%)
                        </span>
                    `;
                }

                return `
                    <article class="fe-exam-card">

                        <div class="fe-exam-top">

                            <div>
                                <h3>${this.escapeHTML(exam.title)}</h3>

                                <span class="fe-exam-subject">
                                    ${this.escapeHTML(
                                        this.getSubjectName(exam.subjectId)
                                    )}
                                </span>
                            </div>

                            <span class="fe-status ${status}">
                                ${statusLabels[status]}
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
                                    Marks: ${exam.totalMarks}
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
                                ${this.escapeHTML(this.getCountdown(exam))}
                            </span>

                            <div class="fe-exam-actions">
                                <button type="button"
                                    data-edit-exam="${this.escapeHTML(exam.id)}">
                                    Edit
                                </button>

                                <button type="button"
                                    data-delete-exam="${this.escapeHTML(exam.id)}">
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
            this.renderHighlight();
            this.renderExams();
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

    window.FocuslyExams = FocuslyExams;

    function initializeExams() {
        if (FocuslyExams.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (FocuslyExams.init() || attempts >= 10) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initializeExams);
    } else {
        initializeExams();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (event.detail && event.detail.page === "exams") {
            FocuslyExams.refresh();
        }
    });

})();