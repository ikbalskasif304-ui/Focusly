/* =========================================================
   FOCUSLY — TASKS & ASSIGNMENTS
   File: js/tasks.js
   Version: 4.0.0
   Storage: FocuslyStorage
========================================================= */

(function () {
    "use strict";

    const FocuslyTasks = {

        tasks: [],
        subjects: [],

        filter: "all",
        searchQuery: "",
        sortBy: "date",

        editingId: null,
        initialized: false,

        previousBodyOverflow: "",
        previousFocusElement: null,

        allowedStatuses: [
            "pending",
            "progress",
            "completed"
        ],

        allowedPriorities: [
            "high",
            "medium",
            "low"
        ],

        allowedTypes: [
            "assignment",
            "homework",
            "study",
            "project",
            "other"
        ],

        /* =================================================
           INITIALIZATION
        ================================================= */

        init() {
            if (this.initialized) {
                this.refresh();
                return true;
            }

            if (!window.FocuslyStorage) {
                console.warn(
                    "FocuslyStorage is unavailable."
                );

                return false;
            }

            const page = document.getElementById(
                "page-tasks"
            );

            if (!page) {
                return false;
            }

            this.loadData();

            this.createInterface();

            this.bindEvents();

            this.injectStyles();

            this.render();

            this.initialized = true;

            console.log(
                "Focusly Tasks v4.0.0 initialized."
            );

            return true;
        },

        /* =================================================
           DATA MANAGEMENT
        ================================================= */

        loadData() {
            try {
                const savedTasks =
                    window.FocuslyStorage.get("tasks");

                const savedSubjects =
                    window.FocuslyStorage.get("subjects");

                this.tasks = Array.isArray(savedTasks)
                    ? savedTasks.map(task => this.normalizeTask(task))
                    : [];

                this.subjects = Array.isArray(savedSubjects)
                    ? savedSubjects
                    : [];

            } catch (error) {
                console.error(
                    "Unable to load task data:",
                    error
                );

                this.tasks = [];
                this.subjects = [];
            }
        },

        normalizeTask(task) {
            const item = task && typeof task === "object"
                ? task
                : {};

            return {
                ...item,

                id: String(
                    item.id || this.generateId()
                ),

                title: String(
                    item.title || "Untitled Task"
                ),

                description: String(
                    item.description || ""
                ),

                subjectId: String(
                    item.subjectId || ""
                ),

                type: this.allowedTypes.includes(item.type)
                    ? item.type
                    : "assignment",

                dueDate: this.isValidDate(item.dueDate)
                    ? item.dueDate
                    : "",

                priority: this.allowedPriorities.includes(
                    item.priority
                )
                    ? item.priority
                    : "medium",

                status: this.allowedStatuses.includes(
                    item.status
                )
                    ? item.status
                    : "pending",

                createdAt: item.createdAt || Date.now(),

                updatedAt: item.updatedAt || item.createdAt || Date.now(),

                completedAt: item.completedAt || null
            };
        },

        saveData() {
            try {
                const result = window.FocuslyStorage.set(
                    "tasks",
                    this.tasks
                );

                return result !== false;

            } catch (error) {
                console.error(
                    "Task storage error:",
                    error
                );

                return false;
            }
        },

        createSnapshot() {
            return this.tasks.map(task => ({
                ...task
            }));
        },

        restoreSnapshot(snapshot) {
            this.tasks = snapshot;
        },

        /* =================================================
           UTILITIES
        ================================================= */

        generateId() {
            return (
                "task_" +
                Date.now() +
                "_" +
                Math.random().toString(36).slice(2, 10)
            );
        },

        escapeHTML(value) {
            return String(value ?? "").replace(
                /[&<>"']/g,
                char => ({
                    "&": "&amp;",
                    "<": "&lt;",
                    ">": "&gt;",
                    '"': "&quot;",
                    "'": "&#039;"
                })[char]
            );
        },

        isValidDate(value) {
            if (
                typeof value !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(value)
            ) {
                return false;
            }

            const date = new Date(
                value + "T00:00:00"
            );

            return (
                !Number.isNaN(date.getTime()) &&
                date.toISOString().slice(0, 10) === value
            );
        },

        getToday() {
            const now = new Date();

            return [
                now.getFullYear(),

                String(
                    now.getMonth() + 1
                ).padStart(2, "0"),

                String(
                    now.getDate()
                ).padStart(2, "0")

            ].join("-");
        },

        formatDate(value) {
            if (!this.isValidDate(value)) {
                return "No deadline";
            }

            const date = new Date(
                value + "T00:00:00"
            );

            return date.toLocaleDateString(
                "en-IN",
                {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                }
            );
        },

        getTimestamp(value) {
            if (!value) return 0;

            if (typeof value === "number") {
                return value;
            }

            const timestamp = new Date(value).getTime();

            return Number.isFinite(timestamp)
                ? timestamp
                : 0;
        },

        getSubjectName(subjectId) {
            if (!subjectId) {
                return "General";
            }

            const subject = this.subjects.find(
                item => String(item.id) === String(subjectId)
            );

            return subject?.name || "General";
        },

        getTypeLabel(type) {
            const labels = {
                assignment: "Assignment",
                homework: "Homework",
                study: "Study Task",
                project: "Project",
                other: "Other"
            };

            return labels[type] || "Task";
        },

        getPriorityLabel(priority) {
            const labels = {
                high: "High",
                medium: "Medium",
                low: "Low"
            };

            return labels[priority] || "Medium";
        },

        getStatusLabel(status) {
            const labels = {
                pending: "Pending",
                progress: "In Progress",
                completed: "Completed"
            };

            return labels[status] || "Pending";
        },

        notify(message, type = "info") {
            if (
                window.FocuslyApp &&
                typeof window.FocuslyApp.showToast === "function"
            ) {
                window.FocuslyApp.showToast(
                    message,
                    type
                );

                return;
            }

            document.dispatchEvent(
                new CustomEvent(
                    "focusly:toast",
                    {
                        detail: {
                            message,
                            type
                        }
                    }
                )
            );
        },

        emitChange(action, task = null) {
            document.dispatchEvent(
                new CustomEvent(
                    "focusly:tasks-updated",
                    {
                        detail: {
                            action,
                            task,
                            tasks: this.tasks,
                            stats: this.getStats()
                        }
                    }
                )
            );

            document.dispatchEvent(
                new CustomEvent(
                    "focusly:data-changed",
                    {
                        detail: {
                            collection: "tasks",
                            action
                        }
                    }
                )
            );
        },

        /* =================================================
           FILTERING
        ================================================= */

        getFilteredTasks() {
            let result = [...this.tasks];

            const today = this.getToday();

            switch (this.filter) {

                case "today":
                    result = result.filter(
                        task => task.dueDate === today
                    );
                    break;

                case "pending":
                    result = result.filter(
                        task => task.status === "pending"
                    );
                    break;

                case "progress":
                    result = result.filter(
                        task => task.status === "progress"
                    );
                    break;

                case "completed":
                    result = result.filter(
                        task => task.status === "completed"
                    );
                    break;

                case "overdue":
                    result = result.filter(
                        task =>
                            task.dueDate &&
                            task.dueDate < today &&
                            task.status !== "completed"
                    );
                    break;
            }

            if (this.searchQuery) {
                const query =
                    this.searchQuery.toLowerCase();

                result = result.filter(task => {

                    const subject = this.getSubjectName(
                        task.subjectId
                    );

                    const searchableText = [
                        task.title,
                        task.description,
                        subject,
                        this.getTypeLabel(task.type),
                        this.getPriorityLabel(task.priority),
                        this.getStatusLabel(task.status)
                    ]
                        .join(" ")
                        .toLowerCase();

                    return searchableText.includes(query);
                });
            }

            return this.sortTasks(result);
        },

        /* =================================================
           SORTING
        ================================================= */

        sortTasks(tasks) {
            const result = [...tasks];

            if (this.sortBy === "priority") {

                const order = {
                    high: 1,
                    medium: 2,
                    low: 3
                };

                result.sort(
                    (a, b) =>
                        (order[a.priority] || 4) -
                        (order[b.priority] || 4)
                );

            } else if (this.sortBy === "newest") {

                result.sort(
                    (a, b) =>
                        this.getTimestamp(b.createdAt) -
                        this.getTimestamp(a.createdAt)
                );

            } else if (this.sortBy === "oldest") {

                result.sort(
                    (a, b) =>
                        this.getTimestamp(a.createdAt) -
                        this.getTimestamp(b.createdAt)
                );

            } else if (this.sortBy === "title") {

                result.sort(
                    (a, b) =>
                        a.title.localeCompare(
                            b.title,
                            undefined,
                            {
                                sensitivity: "base"
                            }
                        )
                );

            } else {

                result.sort((a, b) => {

                    if (!a.dueDate && !b.dueDate) {
                        return 0;
                    }

                    if (!a.dueDate) return 1;

                    if (!b.dueDate) return -1;

                    return a.dueDate.localeCompare(
                        b.dueDate
                    );
                });
            }

            return result;
        },

        /* =================================================
           MAIN INTERFACE
        ================================================= */

        createInterface() {
            const page = document.getElementById(
                "page-tasks"
            );

            if (!page) return;

            let container = document.getElementById(
                "tasks-container"
            );

            if (!container) {
                container = document.createElement("div");

                container.id = "tasks-container";

                page.appendChild(container);
            }

            container.innerHTML = `

                <section class="ft-wrapper">

                    <header class="ft-heading">

                        <div class="ft-heading-content">

                            <span class="ft-eyebrow">
                                STAY ORGANIZED
                            </span>

                            <h2>
                                Tasks & Assignments
                            </h2>

                            <p>
                                Plan your work and stay on top of your studies.
                            </p>

                        </div>

                        <button
                            type="button"
                            class="ft-primary-btn"
                            id="ft-add-task">

                            <span aria-hidden="true">＋</span>
                            Add New Task

                        </button>

                    </header>


                    <section class="ft-stats">

                        <article class="ft-stat-card">

                            <span class="ft-stat-icon">
                                📋
                            </span>

                            <div>
                                <strong id="ft-total">0</strong>
                                <span>Total Tasks</span>
                            </div>

                        </article>


                        <article class="ft-stat-card">

                            <span class="ft-stat-icon">
                                ⏳
                            </span>

                            <div>
                                <strong id="ft-pending">0</strong>
                                <span>Pending</span>
                            </div>

                        </article>


                        <article class="ft-stat-card">

                            <span class="ft-stat-icon">
                                ⚡
                            </span>

                            <div>
                                <strong id="ft-progress">0</strong>
                                <span>In Progress</span>
                            </div>

                        </article>


                        <article class="ft-stat-card">

                            <span class="ft-stat-icon">
                                ✓
                            </span>

                            <div>
                                <strong id="ft-completed">0</strong>
                                <span>Completed</span>
                            </div>

                        </article>

                    </section>


                    <section class="ft-progress-panel">

                        <div class="ft-progress-info">

                            <div>
                                <strong>
                                    Task Completion
                                </strong>

                                <p>
                                    Your overall task progress
                                </p>
                            </div>

                            <strong id="ft-progress-percent">
                                0%
                            </strong>

                        </div>

                        <div
                            class="ft-progress-track"
                            role="progressbar"
                            aria-label="Task completion"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow="0"
                            id="ft-progress-track">

                            <div id="ft-progress-bar"></div>

                        </div>

                    </section>


                    <section class="ft-toolbar">

                        <div class="ft-search-box">

                            <span aria-hidden="true">⌕</span>

                            <input
                                type="search"
                                id="ft-search"
                                placeholder="Search tasks..."
                                aria-label="Search tasks"
                                autocomplete="off">

                        </div>


                        <select
                            id="ft-sort"
                            aria-label="Sort tasks">

                            <option value="date">
                                Sort by deadline
                            </option>

                            <option value="priority">
                                Sort by priority
                            </option>

                            <option value="newest">
                                Newest first
                            </option>

                            <option value="oldest">
                                Oldest first
                            </option>

                            <option value="title">
                                Alphabetical order
                            </option>

                        </select>

                    </section>


                    <nav
                        class="ft-filters"
                        aria-label="Task filters">

                        <button
                            type="button"
                            class="active"
                            data-filter="all">
                            All Tasks
                        </button>

                        <button
                            type="button"
                            data-filter="today">
                            Today
                        </button>

                        <button
                            type="button"
                            data-filter="pending">
                            Pending
                        </button>

                        <button
                            type="button"
                            data-filter="progress">
                            In Progress
                        </button>

                        <button
                            type="button"
                            data-filter="completed">
                            Completed
                        </button>

                        <button
                            type="button"
                            data-filter="overdue">
                            Overdue
                        </button>

                    </nav>


                    <div
                        id="ft-task-list"
                        class="ft-task-list"
                        aria-live="polite">
                    </div>


                    <!-- TASK MODAL -->

                    <div
                        id="ft-task-modal"
                        class="ft-modal"
                        hidden>

                        <div
                            class="ft-modal-backdrop"
                            data-close-modal>
                        </div>


                        <div
                            class="ft-modal-content"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="ft-modal-title"
                            tabindex="-1">


                            <div class="ft-modal-heading">

                                <div>

                                    <span class="ft-eyebrow">
                                        TASK MANAGER
                                    </span>

                                    <h3 id="ft-modal-title">
                                        Create New Task
                                    </h3>

                                </div>


                                <button
                                    type="button"
                                    class="ft-close-btn"
                                    data-close-modal
                                    aria-label="Close dialog">

                                    ×

                                </button>

                            </div>


                            <form id="ft-task-form">

                                <label>
                                    Task Title *

                                    <input
                                        type="text"
                                        id="ft-title"
                                        maxlength="100"
                                        placeholder="e.g. Complete Physics homework"
                                        required>
                                </label>


                                <label>
                                    Description

                                    <textarea
                                        id="ft-description"
                                        rows="3"
                                        maxlength="1000"
                                        placeholder="Add task details...">
                                    </textarea>
                                </label>


                                <div class="ft-form-grid">

                                    <label>
                                        Subject

                                        <select id="ft-subject">

                                            <option value="">
                                                General
                                            </option>

                                        </select>

                                    </label>


                                    <label>
                                        Task Type

                                        <select id="ft-type">

                                            <option value="assignment">
                                                Assignment
                                            </option>

                                            <option value="homework">
                                                Homework
                                            </option>

                                            <option value="study">
                                                Study Task
                                            </option>

                                            <option value="project">
                                                Project
                                            </option>

                                            <option value="other">
                                                Other
                                            </option>

                                        </select>

                                    </label>

                                </div>


                                <div class="ft-form-grid">

                                    <label>
                                        Deadline

                                        <input
                                            type="date"
                                            id="ft-date">
                                    </label>


                                    <label>
                                        Priority

                                        <select id="ft-priority">

                                            <option value="medium">
                                                Medium
                                            </option>

                                            <option value="high">
                                                High
                                            </option>

                                            <option value="low">
                                                Low
                                            </option>

                                        </select>

                                    </label>

                                </div>


                                <label>
                                    Status

                                    <select id="ft-status">

                                        <option value="pending">
                                            Pending
                                        </option>

                                        <option value="progress">
                                            In Progress
                                        </option>

                                        <option value="completed">
                                            Completed
                                        </option>

                                    </select>

                                </label>


                                <div class="ft-form-actions">

                                    <button
                                        type="button"
                                        class="ft-secondary-btn"
                                        data-close-modal>

                                        Cancel

                                    </button>


                                    <button
                                        type="submit"
                                        class="ft-primary-btn"
                                        id="ft-save-btn">

                                        Save Task

                                    </button>

                                </div>

                            </form>

                        </div>

                    </div>

                </section>

            `;

            this.populateSubjects();
        },

        /* =================================================
           SUBJECT OPTIONS
        ================================================= */

        populateSubjects() {
            const select = document.getElementById(
                "ft-subject"
            );

            if (!select) return;

            const previousValue = select.value;

            select.innerHTML = `
                <option value="">General</option>
            `;

            this.subjects.forEach(subject => {

                if (
                    !subject ||
                    !subject.id ||
                    subject.archived
                ) {
                    return;
                }

                const option = document.createElement(
                    "option"
                );

                option.value = subject.id;

                option.textContent =
                    subject.name || "Untitled Subject";

                select.appendChild(option);
            });

            if (
                [...select.options].some(
                    option => option.value === previousValue
                )
            ) {
                select.value = previousValue;
            }
        },

        /* =================================================
           EVENT HANDLING
        ================================================= */

        bindEvents() {
            const container = document.getElementById(
                "tasks-container"
            );

            if (
                !container ||
                container.dataset.eventsBound === "true"
            ) {
                return;
            }

            container.dataset.eventsBound = "true";


            container.addEventListener(
                "click",
                event => {

                    const target = event.target;

                    if (!(target instanceof Element)) {
                        return;
                    }


                    if (
                        target.closest("#ft-add-task")
                    ) {
                        this.openModal();
                        return;
                    }


                    const filterButton = target.closest(
                        "[data-filter]"
                    );

                    if (filterButton) {

                        this.setFilter(
                            filterButton.dataset.filter
                        );

                        return;
                    }


                    if (
                        target.closest("[data-close-modal]")
                    ) {
                        this.closeModal();
                        return;
                    }


                    const editButton = target.closest(
                        "[data-edit-task]"
                    );

                    if (editButton) {

                        this.editTask(
                            editButton.dataset.editTask
                        );

                        return;
                    }


                    const deleteButton = target.closest(
                        "[data-delete-task]"
                    );

                    if (deleteButton) {

                        this.deleteTask(
                            deleteButton.dataset.deleteTask
                        );

                    }

                }
            );


            container.addEventListener(
                "change",
                event => {

                    const target = event.target;

                    if (!(target instanceof Element)) {
                        return;
                    }


                    if (target.id === "ft-sort") {

                        this.sortBy = target.value;

                        this.render();

                        return;
                    }


                    const checkbox = target.closest(
                        "[data-complete-task]"
                    );

                    if (checkbox) {

                        this.toggleComplete(
                            checkbox.dataset.completeTask,
                            checkbox.checked
                        );

                    }

                }
            );


            container.addEventListener(
                "input",
                event => {

                    const target = event.target;

                    if (
                        target &&
                        target.id === "ft-search"
                    ) {

                        const cursorPosition =
                            target.selectionStart;

                        this.searchQuery =
                            target.value.trim();

                        this.render();

                        const searchInput =
                            document.getElementById("ft-search");

                        if (searchInput) {

                            searchInput.focus();

                            try {
                                searchInput.setSelectionRange(
                                    cursorPosition,
                                    cursorPosition
                                );
                            } catch (error) {
                                // Ignore unsupported input selection.
                            }

                        }

                    }

                }
            );


            container.addEventListener(
                "submit",
                event => {

                    if (
                        event.target.id === "ft-task-form"
                    ) {

                        event.preventDefault();

                        this.saveTask();

                    }

                }
            );


            document.addEventListener(
                "keydown",
                event => {

                    const modal = document.getElementById(
                        "ft-task-modal"
                    );

                    if (!modal || modal.hidden) {
                        return;
                    }

                    if (event.key === "Escape") {

                        event.preventDefault();

                        this.closeModal();

                        return;
                    }

                    if (event.key === "Tab") {
                        this.trapModalFocus(event);
                    }

                }
            );

        },

        /* =================================================
           FILTER CONTROLS
        ================================================= */

        setFilter(filter) {
            const allowedFilters = [
                "all",
                "today",
                "pending",
                "progress",
                "completed",
                "overdue"
            ];

            if (!allowedFilters.includes(filter)) {
                return;
            }

            this.filter = filter;

            const container = document.getElementById(
                "tasks-container"
            );

            if (container) {

                container.querySelectorAll(
                    ".ft-filters button"
                ).forEach(button => {

                    button.classList.toggle(
                        "active",
                        button.dataset.filter === filter
                    );

                });

            }

            this.render();
        },

        /* =================================================
           MODAL MANAGEMENT
        ================================================= */

        openModal(task = null) {
            const modal = document.getElementById(
                "ft-task-modal"
            );

            const form = document.getElementById(
                "ft-task-form"
            );

            if (!modal || !form) {
                return;
            }

            form.reset();

            this.editingId = task
                ? task.id
                : null;

            this.previousFocusElement =
                document.activeElement;

            const titleElement = document.getElementById(
                "ft-modal-title"
            );

            const saveButton = document.getElementById(
                "ft-save-btn"
            );

            titleElement.textContent = task
                ? "Edit Task"
                : "Create New Task";

            saveButton.textContent = task
                ? "Update Task"
                : "Save Task";


            if (task) {

                document.getElementById(
                    "ft-title"
                ).value = task.title || "";

                document.getElementById(
                    "ft-description"
                ).value = task.description || "";

                document.getElementById(
                    "ft-subject"
                ).value = task.subjectId || "";

                document.getElementById(
                    "ft-type"
                ).value = task.type || "assignment";

                document.getElementById(
                    "ft-date"
                ).value = task.dueDate || "";

                document.getElementById(
                    "ft-priority"
                ).value = task.priority || "medium";

                document.getElementById(
                    "ft-status"
                ).value = task.status || "pending";

            } else {

                document.getElementById(
                    "ft-status"
                ).value = "pending";

                document.getElementById(
                    "ft-priority"
                ).value = "medium";

            }


            this.previousBodyOverflow =
                document.body.style.overflow;

            modal.hidden = false;

            document.body.style.overflow = "hidden";

            requestAnimationFrame(() => {

                const titleInput = document.getElementById(
                    "ft-title"
                );

                if (titleInput) {
                    titleInput.focus();
                }

            });

        },

        closeModal() {
            const modal = document.getElementById(
                "ft-task-modal"
            );

            if (!modal || modal.hidden) {
                return;
            }

            modal.hidden = true;

            document.body.style.overflow =
                this.previousBodyOverflow;

            this.editingId = null;

            if (
                this.previousFocusElement &&
                typeof this.previousFocusElement.focus === "function"
            ) {

                this.previousFocusElement.focus();

            }

            this.previousFocusElement = null;
        },

        trapModalFocus(event) {
            const modal = document.getElementById(
                "ft-task-modal"
            );

            if (!modal) return;

            const focusable = [
                ...modal.querySelectorAll(
                    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                )
            ].filter(
                element =>
                    element.offsetParent !== null
            );

            if (!focusable.length) {
                return;
            }

            const first = focusable[0];

            const last = focusable[
                focusable.length - 1
            ];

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

        /* =================================================
           SAVE TASK
        ================================================= */

        saveTask() {
            const titleInput = document.getElementById(
                "ft-title"
            );

            const descriptionInput = document.getElementById(
                "ft-description"
            );

            const subjectInput = document.getElementById(
                "ft-subject"
            );

            const typeInput = document.getElementById(
                "ft-type"
            );

            const dateInput = document.getElementById(
                "ft-date"
            );

            const priorityInput = document.getElementById(
                "ft-priority"
            );

            const statusInput = document.getElementById(
                "ft-status"
            );


            const title = titleInput.value.trim();

            if (!title) {

                this.notify(
                    "Please enter a task title.",
                    "error"
                );

                titleInput.focus();

                return false;
            }


            const dueDate = dateInput.value;

            if (
                dueDate &&
                !this.isValidDate(dueDate)
            ) {

                this.notify(
                    "Please select a valid deadline.",
                    "error"
                );

                dateInput.focus();

                return false;
            }


            const status = this.allowedStatuses.includes(
                statusInput.value
            )
                ? statusInput.value
                : "pending";


            const now = Date.now();

            const taskData = {

                title,

                description:
                    descriptionInput.value.trim(),

                subjectId:
                    subjectInput.value,

                type: this.allowedTypes.includes(
                    typeInput.value
                )
                    ? typeInput.value
                    : "assignment",

                dueDate,

                priority: this.allowedPriorities.includes(
                    priorityInput.value
                )
                    ? priorityInput.value
                    : "medium",

                status,

                updatedAt: now

            };


            const isEditing = Boolean(
                this.editingId
            );

            const previousTasks =
                this.createSnapshot();

            let savedTask = null;


            if (isEditing) {

                const index = this.tasks.findIndex(
                    task => task.id === this.editingId
                );

                if (index === -1) {

                    this.notify(
                        "Task not found.",
                        "error"
                    );

                    return false;
                }

                const oldTask = this.tasks[index];

                let completedAt =
                    oldTask.completedAt || null;

                if (
                    status === "completed" &&
                    oldTask.status !== "completed"
                ) {

                    completedAt = now;

                }

                if (status !== "completed") {
                    completedAt = null;
                }

                savedTask = {
                    ...oldTask,
                    ...taskData,
                    completedAt
                };

                this.tasks[index] = savedTask;

            } else {

                savedTask = {
                    id: this.generateId(),
                    ...taskData,
                    createdAt: now,
                    completedAt:
                        status === "completed"
                            ? now
                            : null
                };

                this.tasks.unshift(savedTask);

            }


            if (!this.saveData()) {

                this.restoreSnapshot(
                    previousTasks
                );

                this.render();

                this.notify(
                    "Could not save task. Please try again.",
                    "error"
                );

                return false;
            }


            this.closeModal();

            this.render();

            this.emitChange(
                isEditing ? "updated" : "created",
                savedTask
            );

            this.notify(
                isEditing
                    ? "Task updated successfully."
                    : "New task created successfully.",
                "success"
            );

            return true;
        },

        /* =================================================
           EDIT TASK
        ================================================= */

        editTask(id) {
            const task = this.tasks.find(
                item => item.id === id
            );

            if (!task) {
                this.notify(
                    "Task not found.",
                    "error"
                );

                return;
            }

            this.openModal(task);
        },

        /* =================================================
           DELETE TASK
        ================================================= */

        deleteTask(id) {
            const task = this.tasks.find(
                item => item.id === id
            );

            if (!task) {
                return;
            }

            const confirmed = window.confirm(
                `Delete "${task.title}"? This action cannot be undone.`
            );

            if (!confirmed) {
                return;
            }

            const previousTasks =
                this.createSnapshot();

            this.tasks = this.tasks.filter(
                item => item.id !== id
            );

            if (!this.saveData()) {

                this.restoreSnapshot(
                    previousTasks
                );

                this.render();

                this.notify(
                    "Could not delete task.",
                    "error"
                );

                return;
            }

            this.render();

            this.emitChange(
                "deleted",
                task
            );

            this.notify(
                "Task deleted successfully.",
                "success"
            );
        },

        /* =================================================
           COMPLETE TASK
        ================================================= */

        toggleComplete(id, checked) {
            const task = this.tasks.find(
                item => item.id === id
            );

            if (!task) {
                return;
            }

            const previousTasks =
                this.createSnapshot();

            const now = Date.now();

            if (checked) {

                task.status = "completed";

                task.completedAt = now;

            } else {

                task.status = "pending";

                task.completedAt = null;

            }

            task.updatedAt = now;

            if (!this.saveData()) {

                this.restoreSnapshot(
                    previousTasks
                );

                this.render();

                this.notify(
                    "Could not update task status.",
                    "error"
                );

                return;
            }

            this.render();

            this.emitChange(
                checked ? "completed" : "reopened",
                task
            );

            this.notify(
                checked
                    ? "Task completed!"
                    : "Task moved to pending.",
                "success"
            );
        },

        /* =================================================
           STATISTICS
        ================================================= */

        getStats() {
            const total = this.tasks.length;

            const pending = this.tasks.filter(
                task => task.status === "pending"
            ).length;

            const progress = this.tasks.filter(
                task => task.status === "progress"
            ).length;

            const completed = this.tasks.filter(
                task => task.status === "completed"
            ).length;

            const overdue = this.tasks.filter(
                task =>
                    task.dueDate &&
                    task.dueDate < this.getToday() &&
                    task.status !== "completed"
            ).length;

            const today = this.tasks.filter(
                task =>
                    task.dueDate === this.getToday()
            ).length;

            return {

                total,

                pending,

                progress,

                completed,

                overdue,

                today,

                percentage: total
                    ? Math.round(
                        (completed / total) * 100
                    )
                    : 0

            };
        },

        /* =================================================
           RENDER STATISTICS
        ================================================= */

        renderStats() {
            const stats = this.getStats();

            const elements = {

                total: document.getElementById(
                    "ft-total"
                ),

                pending: document.getElementById(
                    "ft-pending"
                ),

                progress: document.getElementById(
                    "ft-progress"
                ),

                completed: document.getElementById(
                    "ft-completed"
                ),

                percent: document.getElementById(
                    "ft-progress-percent"
                ),

                bar: document.getElementById(
                    "ft-progress-bar"
                ),

                track: document.getElementById(
                    "ft-progress-track"
                )

            };


            Object.keys(elements).forEach(key => {

                if (
                    key === "bar" ||
                    key === "track"
                ) {
                    return;
                }

                if (elements[key]) {

                    if (key === "percent") {

                        elements[key].textContent =
                            stats.percentage + "%";

                    } else {

                        elements[key].textContent =
                            stats[key];

                    }

                }

            });


            if (elements.bar) {

                elements.bar.style.width =
                    stats.percentage + "%";

            }

            if (elements.track) {

                elements.track.setAttribute(
                    "aria-valuenow",
                    String(stats.percentage)
                );

            }
        },

        /* =================================================
           RENDER TASK LIST
        ================================================= */

        render() {
            const list = document.getElementById(
                "ft-task-list"
            );

            if (!list) {
                return;
            }

            this.renderStats();

            const tasks = this.getFilteredTasks();

            if (!tasks.length) {

                const hasSearch =
                    Boolean(this.searchQuery);

                const hasFilter =
                    this.filter !== "all";

                let message =
                    "Create your first task to get started.";

                if (hasSearch) {
                    message =
                        "Try another search keyword.";
                } else if (hasFilter) {
                    message =
                        "No tasks match this filter.";
                }

                list.innerHTML = `

                    <div class="ft-empty">

                        <div class="ft-empty-icon">
                            📝
                        </div>

                        <strong>
                            No tasks found
                        </strong>

                        <span>
                            ${this.escapeHTML(message)}
                        </span>

                        ${
                            hasSearch || hasFilter
                                ? `
                                    <button
                                        type="button"
                                        class="ft-secondary-btn"
                                        id="ft-clear-filters">

                                        Clear Filters

                                    </button>
                                `
                                : ""
                        }

                    </div>

                `;

                return;
            }


            list.innerHTML = tasks.map(task => {

                const isCompleted =
                    task.status === "completed";

                const isOverdue =
                    Boolean(
                        task.dueDate &&
                        task.dueDate < this.getToday() &&
                        !isCompleted
                    );

                const priority =
                    this.allowedPriorities.includes(
                        task.priority
                    )
                        ? task.priority
                        : "medium";

                const status =
                    this.getStatusLabel(task.status);

                const subject =
                    this.getSubjectName(
                        task.subjectId
                    );

                const safeId =
                    this.escapeHTML(task.id);

                return `

                    <article
                        class="ft-task-card ${
                            isCompleted
                                ? "is-completed"
                                : ""
                        } ${
                            isOverdue
                                ? "has-overdue"
                                : ""
                        }">


                        <input
                            class="ft-task-check"
                            type="checkbox"
                            data-complete-task="${safeId}"
                            ${
                                isCompleted
                                    ? "checked"
                                    : ""
                            }
                            aria-label="Mark task completed">


                        <div class="ft-task-main">

                            <div class="ft-task-title">

                                ${this.escapeHTML(
                                    task.title
                                )}

                            </div>


                            ${
                                task.description
                                    ? `

                                        <p class="ft-task-description">

                                            ${this.escapeHTML(
                                                task.description
                                            )}

                                        </p>

                                    `
                                    : ""
                            }


                            <div class="ft-task-meta">

                                <span class="ft-tag">
                                    ${this.escapeHTML(subject)}
                                </span>


                                <span class="ft-tag">
                                    ${this.escapeHTML(
                                        this.getTypeLabel(task.type)
                                    )}
                                </span>


                                <span class="ft-tag ft-priority-${priority}">
                                    ${this.getPriorityLabel(priority)} Priority
                                </span>


                                <span class="ft-tag ft-status-${task.status}">
                                    ${this.escapeHTML(status)}
                                </span>


                                ${
                                    task.dueDate
                                        ? `

                                            <span class="ft-tag ${
                                                isOverdue
                                                    ? "ft-overdue"
                                                    : ""
                                            }">

                                                ${
                                                    isOverdue
                                                        ? "Overdue · "
                                                        : "Due · "
                                                }

                                                ${this.formatDate(
                                                    task.dueDate
                                                )}

                                            </span>

                                        `
                                        : ""
                                }

                            </div>

                        </div>


                        <div class="ft-task-actions">

                            <button
                                type="button"
                                data-edit-task="${safeId}"
                                aria-label="Edit task">

                                Edit

                            </button>


                            <button
                                type="button"
                                data-delete-task="${safeId}"
                                aria-label="Delete task">

                                Delete

                            </button>

                        </div>

                    </article>

                `;

            }).join("");
        },

        /* =================================================
           CLEAR FILTERS
        ================================================= */

        clearFilters() {
            this.filter = "all";

            this.searchQuery = "";

            const search = document.getElementById(
                "ft-search"
            );

            if (search) {
                search.value = "";
            }

            this.setFilter("all");
        },

        /* =================================================
           REFRESH
        ================================================= */

        refresh() {
            if (!window.FocuslyStorage) {
                return false;
            }

            if (!this.initialized) {
                return this.init();
            }

            this.loadData();

            this.populateSubjects();

            const sort = document.getElementById(
                "ft-sort"
            );

            if (sort) {
                sort.value = this.sortBy;
            }

            const search = document.getElementById(
                "ft-search"
            );

            if (search) {
                search.value = this.searchQuery;
            }

            this.render();

            return true;
        },

        /* =================================================
           PUBLIC DATA METHODS
        ================================================= */

        getTasks() {
            return this.tasks.map(
                task => ({ ...task })
            );
        },

        getTaskById(id) {
            const task = this.tasks.find(
                item => item.id === id
            );

            return task
                ? { ...task }
                : null;
        },

        getTaskStats() {
            return this.getStats();
        },

        /* =================================================
           STYLES
           Existing appearance is preserved for now.
        ================================================= */

        injectStyles() {
            if (
                document.getElementById(
                    "focusly-tasks-styles"
                )
            ) {
                return;
            }

            const style = document.createElement(
                "style"
            );

            style.id = "focusly-tasks-styles";

            style.textContent = `

                .ft-wrapper {
                    width: 100%;
                    color: var(--text-primary, #243047);
                    padding: 8px 0 30px;
                }

                .ft-heading {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 20px;
                    margin-bottom: 25px;
                }

                .ft-eyebrow {
                    display: block;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.5px;
                    margin-bottom: 7px;
                }

                .ft-heading h2 {
                    font-size: clamp(22px, 3vw, 30px);
                    margin: 0 0 7px;
                }

                .ft-heading p,
                .ft-progress-info p {
                    color: var(--text-muted, #8490a3);
                    margin: 0;
                    font-size: 13px;
                }

                .ft-primary-btn,
                .ft-secondary-btn {
                    border: 0;
                    border-radius: 11px;
                    padding: 12px 17px;
                    font-size: 13px;
                    font-weight: 700;
                    cursor: pointer;
                    transition: transform .2s, opacity .2s;
                }

                .ft-primary-btn {
                    color: white;
                    background: #5146e5;
                }

                .ft-secondary-btn {
                    color: var(--text-primary, #243047);
                    background: var(--bg-secondary, #f0f1f7);
                }

                .ft-primary-btn:hover,
                .ft-secondary-btn:hover {
                    transform: translateY(-2px);
                }

                .ft-stats {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 14px;
                    margin-bottom: 18px;
                }

                .ft-stat-card {
                    display: flex;
                    align-items: center;
                    gap: 13px;
                    padding: 17px;
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
                    border: 1px solid var(--border-color, #e7e9f1);
                }

                .ft-stat-icon {
                    width: 42px;
                    height: 42px;
                    display: grid;
                    place-items: center;
                    border-radius: 12px;
                    background: var(--bg-secondary, #f1f2f8);
                    font-size: 19px;
                }

                .ft-stat-card strong {
                    display: block;
                    font-size: 22px;
                }

                .ft-stat-card div span {
                    display: block;
                    font-size: 11px;
                    color: var(--text-muted, #8490a3);
                    margin-top: 3px;
                }

                .ft-progress-panel {
                    padding: 19px;
                    margin-bottom: 20px;
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
                    border: 1px solid var(--border-color, #e7e9f1);
                }

                .ft-progress-info {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 12px;
                    margin-bottom: 13px;
                }

                .ft-progress-info strong {
                    font-size: 14px;
                }

                .ft-progress-track {
                    height: 9px;
                    background: var(--bg-secondary, #edf0f5);
                    border-radius: 20px;
                    overflow: hidden;
                }

                #ft-progress-bar {
                    width: 0;
                    height: 100%;
                    background: linear-gradient(90deg, #5146e5, #27b7a5);
                    border-radius: inherit;
                    transition: width .4s ease;
                }

                .ft-toolbar {
                    display: flex;
                    gap: 12px;
                    margin-bottom: 15px;
                }

                .ft-search-box {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    padding: 0 13px;
                    min-height: 43px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 11px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .ft-search-box span {
                    font-size: 21px;
                    color: var(--text-muted, #8490a3);
                }

                .ft-search-box input {
                    width: 100%;
                    border: 0;
                    outline: 0;
                    color: inherit;
                    background: transparent;
                    font: inherit;
                    font-size: 13px;
                }

                .ft-toolbar select,
                .ft-modal select,
                .ft-modal input,
                .ft-modal textarea {
                    min-width: 0;
                    padding: 11px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: inherit;
                    font: inherit;
                    font-size: 13px;
                }

                .ft-filters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 18px;
                }

                .ft-filters button {
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    padding: 8px 13px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                    cursor: pointer;
                }

                .ft-filters button.active {
                    background: #5146e5;
                    color: white;
                    border-color: #5146e5;
                }

                .ft-task-list {
                    display: grid;
                    gap: 12px;
                }

                .ft-task-card {
                    display: flex;
                    align-items: flex-start;
                    gap: 13px;
                    padding: 17px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .ft-task-check {
                    width: 21px;
                    height: 21px;
                    flex-shrink: 0;
                    margin-top: 2px;
                    accent-color: #5146e5;
                    cursor: pointer;
                }

                .ft-task-main {
                    flex: 1;
                    min-width: 0;
                }

                .ft-task-title {
                    font-size: 14px;
                    font-weight: 750;
                    overflow-wrap: anywhere;
                }

                .ft-task-card.is-completed .ft-task-title {
                    text-decoration: line-through;
                    opacity: .6;
                }

                .ft-task-description {
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                    line-height: 1.6;
                    margin: 6px 0 10px;
                    overflow-wrap: anywhere;
                }

                .ft-task-meta {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 7px;
                    align-items: center;
                }

                .ft-tag {
                    display: inline-block;
                    padding: 5px 9px;
                    border-radius: 20px;
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 10px;
                    color: var(--text-muted, #687386);
                }

                .ft-priority-high,
                .ft-overdue {
                    color: #dc5555;
                    background: #ffeded;
                }

                .ft-priority-medium {
                    color: #b17b16;
                    background: #fff5dc;
                }

                .ft-priority-low {
                    color: #16866b;
                    background: #e5f8f1;
                }

                .ft-task-actions {
                    display: flex;
                    gap: 6px;
                }

                .ft-task-actions button {
                    border: 0;
                    border-radius: 8px;
                    padding: 7px 9px;
                    cursor: pointer;
                    color: var(--text-muted, #8490a3);
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 12px;
                }

                .ft-empty {
                    text-align: center;
                    padding: 45px 15px;
                    border: 1px dashed var(--border-color, #dfe2eb);
                    border-radius: 15px;
                    color: var(--text-muted, #8490a3);
                }

                .ft-empty-icon {
                    font-size: 34px;
                    margin-bottom: 10px;
                }

                .ft-empty strong {
                    display: block;
                    color: var(--text-primary, #243047);
                    margin: 10px 0 5px;
                }

                .ft-empty span {
                    display: block;
                    margin-bottom: 12px;
                }

                .ft-modal[hidden] {
                    display: none !important;
                }

                .ft-modal {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    display: grid;
                    place-items: center;
                    padding: 15px;
                }

                .ft-modal-backdrop {
                    position: absolute;
                    inset: 0;
                    background: rgba(15, 20, 40, .58);
                    backdrop-filter: blur(4px);
                }

                .ft-modal-content {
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

                .ft-modal-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    margin-bottom: 20px;
                }

                .ft-modal-heading h3 {
                    margin: 0;
                    font-size: 20px;
                }

                .ft-close-btn {
                    width: 34px;
                    height: 34px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 22px;
                    cursor: pointer;
                }

                .ft-modal form {
                    display: grid;
                    gap: 14px;
                }

                .ft-modal label {
                    display: grid;
                    gap: 7px;
                    font-size: 12px;
                    font-weight: 700;
                }

                .ft-modal textarea {
                    resize: vertical;
                }

                .ft-form-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 12px;
                }

                .ft-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 9px;
                    margin-top: 8px;
                }

                @media (max-width: 700px) {

                    .ft-heading {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .ft-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .ft-toolbar {
                        flex-direction: column;
                    }

                    .ft-toolbar select {
                        width: 100%;
                    }

                }

                @media (max-width: 420px) {

                    .ft-stat-card {
                        padding: 12px;
                        gap: 8px;
                    }

                    .ft-stat-icon {
                        width: 34px;
                        height: 34px;
                        font-size: 15px;
                    }

                    .ft-stat-card strong {
                        font-size: 18px;
                    }

                    .ft-task-card {
                        padding: 12px;
                        gap: 9px;
                    }

                    .ft-task-actions {
                        flex-direction: column;
                    }

                    .ft-form-grid {
                        grid-template-columns: 1fr;
                    }

                    .ft-modal-content {
                        padding: 17px;
                    }

                }

            `;

            document.head.appendChild(style);
        }

    };


    /* =====================================================
       PUBLIC API
    ===================================================== */

    window.FocuslyTasks = FocuslyTasks;


    /* =====================================================
       CLEAR FILTER BUTTON
    ===================================================== */

    document.addEventListener(
        "click",
        event => {

            const button = event.target.closest(
                "#ft-clear-filters"
            );

            if (button) {
                FocuslyTasks.clearFilters();
            }

        }
    );


    /* =====================================================
       AUTO INITIALIZATION
    ===================================================== */

    function initializeTasks() {

        if (FocuslyTasks.init()) {
            return;
        }

        let attempts = 0;

        const retry = setInterval(() => {

            attempts++;

            if (
                FocuslyTasks.init() ||
                attempts >= 10
            ) {

                clearInterval(retry);

            }

        }, 300);

    }


    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeTasks
        );

    } else {

        initializeTasks();

    }


    /* =====================================================
       PAGE NAVIGATION
    ===================================================== */

    document.addEventListener(
        "focusly:page-changed",
        event => {

            if (
                event.detail &&
                event.detail.page === "tasks"
            ) {

                FocuslyTasks.refresh();

            }

        }
    );


})();