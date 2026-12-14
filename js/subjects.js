/* =========================================================
   FOCUSLY — SUBJECT MANAGEMENT
   File: js/subjects.js

   Features:
   - Create, Edit, Delete Subjects
   - Archive / Restore Subjects
   - Create, Edit, Delete Chapters
   - Subject-wise Study Statistics
   - Subject-wise Progress Tracking
   - Search and Filter Subjects
   - LocalStorage Database Integration
========================================================= */

(function () {
    "use strict";

    const STORAGE = window.FocuslyStorage;

    const SUBJECT_COLORS = [
        "#5146E5",
        "#27B7A5",
        "#FFB45B",
        "#E85D75",
        "#3987D8",
        "#8B5CF6",
        "#16A34A",
        "#D97706",
        "#0891B2",
        "#DB2777"
    ];

    const state = {
        subjects: [],
        chapters: [],
        selectedSubjectId: null,
        searchQuery: "",
        filter: "active",
        initialized: false
    };

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    const $$ = (selector, parent = document) =>
        [...parent.querySelectorAll(selector)];

    /* =====================================================
       UTILITIES
    ===================================================== */

    function createId(prefix = "item") {
        return `${prefix}_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 9)}`;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatDate(date) {
        if (!date) return "Not set";

        const parsed = new Date(date);

        if (Number.isNaN(parsed.getTime())) {
            return "Not set";
        }

        return parsed.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function formatMinutes(minutes) {
        const total = Math.max(0, Math.floor(minutes || 0));
        const hours = Math.floor(total / 60);
        const remaining = total % 60;

        if (hours === 0) {
            return `${remaining} min`;
        }

        return remaining
            ? `${hours}h ${remaining}m`
            : `${hours}h`;
    }

    function notify(message, type = "success") {
        if (window.FocuslyApp?.showToast) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        if (typeof window.showToast === "function") {
            window.showToast(message, type);
            return;
        }

        console.log(`[Focusly ${type}] ${message}`);
    }

    function confirmDelete(message) {
        return window.confirm(message);
    }

    function getSubjectName(subjectId) {
        return state.subjects.find(
            subject => subject.id === subjectId
        )?.name || "Unknown Subject";
    }

    /* =====================================================
       STORAGE
    ===================================================== */

    function loadData() {
        if (!STORAGE) {
            console.error(
                "FocuslyStorage is unavailable. Check script loading order."
            );
            return;
        }

        state.subjects = STORAGE.get("subjects") || [];
        state.chapters = STORAGE.get("chapters") || [];

        if (!Array.isArray(state.subjects)) {
            state.subjects = [];
        }

        if (!Array.isArray(state.chapters)) {
            state.chapters = [];
        }
    }

    function saveSubjects() {
        STORAGE.set("subjects", state.subjects);
    }

    function saveChapters() {
        STORAGE.set("chapters", state.chapters);
    }

    function getStudySessions() {
        const sessions = STORAGE.get("studySessions") || [];
        return Array.isArray(sessions) ? sessions : [];
    }

    /* =====================================================
       SUBJECT STATISTICS
    ===================================================== */

    function getSubjectStats(subjectId) {
        const subjectChapters = state.chapters.filter(
            chapter => chapter.subjectId === subjectId
        );

        const completedChapters = subjectChapters.filter(
            chapter => chapter.completed
        );

        const sessions = getStudySessions().filter(
            session =>
                session.subjectId === subjectId &&
                session.completed !== false
        );

        const totalMinutes = sessions.reduce((total, session) => {
            const minutes = Number(
                session.durationMinutes ??
                session.studyMinutes ??
                0
            );

            return total + (
                Number.isFinite(minutes) ? minutes : 0
            );
        }, 0);

        const chapterProgress = subjectChapters.length
            ? Math.round(
                completedChapters.length /
                subjectChapters.length * 100
            )
            : 0;

        const manualProgress = Number(
            state.subjects.find(s => s.id === subjectId)?.progress || 0
        );

        return {
            totalChapters: subjectChapters.length,
            completedChapters: completedChapters.length,
            totalMinutes,
            chapterProgress,
            progress: subjectChapters.length
                ? chapterProgress
                : Math.min(100, Math.max(0, manualProgress)),
            sessions: sessions.length
        };
    }

    /* =====================================================
       SUBJECT CRUD
    ===================================================== */

    function createSubject(data) {
        const name = String(data.name || "").trim();

        if (!name) {
            notify("Please enter a subject name.", "error");
            return false;
        }

        const duplicate = state.subjects.some(
            subject =>
                subject.name.toLowerCase() === name.toLowerCase() &&
                !subject.archived
        );

        if (duplicate) {
            notify("This subject already exists.", "error");
            return false;
        }

        const subject = {
            id: createId("subject"),
            name,
            description: String(data.description || "").trim(),
            color: data.color || SUBJECT_COLORS[0],
            icon: data.icon || "📚",
            targetHours: Number(data.targetHours) || 0,
            progress: 0,
            archived: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        state.subjects.push(subject);
        saveSubjects();

        render();

        notify("Subject created successfully.");

        return subject;
    }

    function updateSubject(subjectId, data) {
        const subject = state.subjects.find(
            item => item.id === subjectId
        );

        if (!subject) {
            notify("Subject not found.", "error");
            return false;
        }

        const name = String(data.name || "").trim();

        if (!name) {
            notify("Subject name cannot be empty.", "error");
            return false;
        }

        const duplicate = state.subjects.some(
            item =>
                item.id !== subjectId &&
                item.name.toLowerCase() === name.toLowerCase() &&
                !item.archived
        );

        if (duplicate) {
            notify("Another subject already has this name.", "error");
            return false;
        }

        Object.assign(subject, {
            name,
            description: String(data.description || "").trim(),
            color: data.color || subject.color,
            icon: data.icon || subject.icon,
            targetHours: Number(data.targetHours) || 0,
            updatedAt: new Date().toISOString()
        });

        saveSubjects();
        render();

        notify("Subject updated successfully.");

        return true;
    }

    function deleteSubject(subjectId) {
        const subject = state.subjects.find(
            item => item.id === subjectId
        );

        if (!subject) return false;

        const chapterCount = state.chapters.filter(
            chapter => chapter.subjectId === subjectId
        ).length;

        const message = chapterCount
            ? `Delete "${subject.name}" and its ${chapterCount} chapter(s)? This cannot be undone.`
            : `Delete "${subject.name}"? This cannot be undone.`;

        if (!confirmDelete(message)) return false;

        state.subjects = state.subjects.filter(
            item => item.id !== subjectId
        );

        state.chapters = state.chapters.filter(
            chapter => chapter.subjectId !== subjectId
        );

        saveSubjects();
        saveChapters();

        if (state.selectedSubjectId === subjectId) {
            state.selectedSubjectId = null;
        }

        render();

        notify("Subject deleted successfully.");

        return true;
    }

    function toggleArchive(subjectId) {
        const subject = state.subjects.find(
            item => item.id === subjectId
        );

        if (!subject) return false;

        subject.archived = !subject.archived;
        subject.updatedAt = new Date().toISOString();

        saveSubjects();
        render();

        notify(
            subject.archived
                ? "Subject archived."
                : "Subject restored."
        );

        return true;
    }

    /* =====================================================
       CHAPTER CRUD
    ===================================================== */

    function createChapter(subjectId, data) {
        const subject = state.subjects.find(
            item => item.id === subjectId
        );

        if (!subject || subject.archived) {
            notify("Please select an active subject.", "error");
            return false;
        }

        const title = String(data.title || "").trim();

        if (!title) {
            notify("Please enter a chapter name.", "error");
            return false;
        }

        const duplicate = state.chapters.some(
            chapter =>
                chapter.subjectId === subjectId &&
                chapter.title.toLowerCase() === title.toLowerCase()
        );

        if (duplicate) {
            notify("This chapter already exists.", "error");
            return false;
        }

        const chapter = {
            id: createId("chapter"),
            subjectId,
            title,
            description: String(data.description || "").trim(),
            completed: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        state.chapters.push(chapter);
        saveChapters();

        render();

        notify("Chapter added successfully.");

        return chapter;
    }

    function updateChapter(chapterId, data) {
        const chapter = state.chapters.find(
            item => item.id === chapterId
        );

        if (!chapter) return false;

        const title = String(data.title || "").trim();

        if (!title) {
            notify("Chapter name cannot be empty.", "error");
            return false;
        }

        chapter.title = title;
        chapter.description = String(
            data.description || ""
        ).trim();

        chapter.updatedAt = new Date().toISOString();

        saveChapters();
        render();

        notify("Chapter updated.");

        return true;
    }

    function toggleChapterComplete(chapterId) {
        const chapter = state.chapters.find(
            item => item.id === chapterId
        );

        if (!chapter) return false;

        chapter.completed = !chapter.completed;
        chapter.updatedAt = new Date().toISOString();

        saveChapters();

        const subject = state.subjects.find(
            item => item.id === chapter.subjectId
        );

        if (subject) {
            const stats = getSubjectStats(subject.id);
            subject.progress = stats.chapterProgress;
            subject.updatedAt = new Date().toISOString();
            saveSubjects();
        }

        render();

        notify(
            chapter.completed
                ? "Chapter completed!"
                : "Chapter marked as incomplete."
        );

        return true;
    }

    function deleteChapter(chapterId) {
        const chapter = state.chapters.find(
            item => item.id === chapterId
        );

        if (!chapter) return false;

        if (!confirmDelete(`Delete "${chapter.title}"?`)) {
            return false;
        }

        state.chapters = state.chapters.filter(
            item => item.id !== chapterId
        );

        saveChapters();

        render();

        notify("Chapter deleted.");

        return true;
    }

    /* =====================================================
       UI STYLES
    ===================================================== */

    function injectStyles() {
        if ($("#focusly-subject-styles")) return;

        const style = document.createElement("style");
        style.id = "focusly-subject-styles";

        style.textContent = `
            .fs-subjects {
                width: 100%;
                color: var(--text-primary, #263449);
            }

            .fs-subject-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
                flex-wrap: wrap;
                margin-bottom: 24px;
            }

            .fs-subject-header h2 {
                margin: 0 0 6px;
                font-size: clamp(22px, 3vw, 30px);
            }

            .fs-subject-header p {
                margin: 0;
                color: var(--text-muted, #7b8494);
            }

            .fs-primary-btn {
                border: 0;
                border-radius: 12px;
                padding: 12px 18px;
                background: var(--primary, #5146E5);
                color: white;
                font-weight: 700;
                cursor: pointer;
            }

            .fs-primary-btn:hover {
                filter: brightness(.94);
            }

            .fs-subject-stats {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 14px;
                margin-bottom: 22px;
            }

            .fs-stat-card {
                background: var(--card-bg, #fff);
                border: 1px solid var(--border-color, #e8eaf0);
                border-radius: 16px;
                padding: 17px;
            }

            .fs-stat-card span {
                display: block;
                color: var(--text-muted, #7b8494);
                font-size: 13px;
                margin-bottom: 8px;
            }

            .fs-stat-card strong {
                font-size: 24px;
            }

            .fs-subject-toolbar {
                display: flex;
                gap: 12px;
                flex-wrap: wrap;
                margin-bottom: 20px;
            }

            .fs-subject-toolbar input,
            .fs-subject-toolbar select {
                min-height: 44px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 11px;
                padding: 0 13px;
                background: var(--card-bg, #fff);
                color: inherit;
                font: inherit;
            }

            .fs-subject-toolbar input {
                flex: 1;
                min-width: 180px;
            }

            .fs-subject-grid {
                display: grid;
                grid-template-columns: repeat(
                    auto-fill,
                    minmax(min(100%, 245px), 1fr)
                );
                gap: 16px;
            }

            .fs-subject-card {
                background: var(--card-bg, #fff);
                border: 1px solid var(--border-color, #e8eaf0);
                border-radius: 18px;
                padding: 19px;
                cursor: pointer;
                transition: transform .2s ease, box-shadow .2s ease;
                min-width: 0;
            }

            .fs-subject-card:hover {
                transform: translateY(-3px);
                box-shadow: var(--shadow-md, 0 8px 25px #0000000d);
            }

            .fs-subject-card-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                margin-bottom: 16px;
            }

            .fs-subject-icon {
                width: 46px;
                height: 46px;
                display: grid;
                place-items: center;
                border-radius: 14px;
                font-size: 23px;
                background: var(--subject-color, #5146E5);
                background: color-mix(
                    in srgb,
                    var(--subject-color, #5146E5) 13%,
                    transparent
                );
            }

            .fs-subject-card h3 {
                margin: 0 0 6px;
                font-size: 17px;
                overflow-wrap: anywhere;
            }

            .fs-subject-card p {
                color: var(--text-muted, #7b8494);
                font-size: 13px;
                line-height: 1.5;
                min-height: 38px;
                margin: 0 0 16px;
                overflow-wrap: anywhere;
            }

            .fs-progress-track {
                height: 7px;
                border-radius: 20px;
                background: var(--border-color, #e9eaf0);
                overflow: hidden;
                margin: 9px 0;
            }

            .fs-progress-fill {
                height: 100%;
                border-radius: inherit;
                background: var(--subject-color, #5146E5);
                transition: width .3s ease;
            }

            .fs-subject-meta {
                display: flex;
                justify-content: space-between;
                gap: 8px;
                color: var(--text-muted, #7b8494);
                font-size: 12px;
            }

            .fs-subject-actions {
                display: flex;
                gap: 7px;
            }

            .fs-icon-btn {
                border: 1px solid var(--border-color, #e5e7eb);
                background: var(--card-bg, #fff);
                color: inherit;
                width: 34px;
                height: 34px;
                border-radius: 9px;
                cursor: pointer;
            }

            .fs-icon-btn:hover {
                background: var(--bg-secondary, #f5f6fa);
            }

            .fs-empty-state {
                padding: 45px 20px;
                text-align: center;
                border: 1px dashed var(--border-color, #dfe2e9);
                border-radius: 18px;
                grid-column: 1 / -1;
            }

            .fs-empty-state .fs-empty-icon {
                font-size: 42px;
                margin-bottom: 12px;
            }

            .fs-empty-state h3 {
                margin: 0 0 8px;
            }

            .fs-empty-state p {
                color: var(--text-muted, #7b8494);
            }

            .fs-detail-panel {
                margin-top: 22px;
                padding: 22px;
                background: var(--card-bg, #fff);
                border: 1px solid var(--border-color, #e8eaf0);
                border-radius: 18px;
            }

            .fs-detail-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 14px;
                flex-wrap: wrap;
                margin-bottom: 20px;
            }

            .fs-detail-header h3 {
                margin: 0 0 7px;
            }

            .fs-chapter-list {
                display: grid;
                gap: 10px;
                margin-top: 15px;
            }

            .fs-chapter-item {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 13px;
                border: 1px solid var(--border-color, #e8eaf0);
                border-radius: 12px;
            }

            .fs-chapter-item input {
                width: 18px;
                height: 18px;
                accent-color: var(--primary, #5146E5);
                flex-shrink: 0;
            }

            .fs-chapter-content {
                flex: 1;
                min-width: 0;
            }

            .fs-chapter-content strong {
                display: block;
                overflow-wrap: anywhere;
            }

            .fs-chapter-content small {
                color: var(--text-muted, #7b8494);
            }

            .fs-completed {
                text-decoration: line-through;
                opacity: .6;
            }

            .fs-form-overlay {
                position: fixed;
                inset: 0;
                z-index: 10050;
                display: grid;
                place-items: center;
                padding: 16px;
                background: #11182799;
            }

            .fs-form-modal {
                width: min(100%, 480px);
                max-height: 90vh;
                overflow-y: auto;
                background: var(--card-bg, #fff);
                color: var(--text-primary, #263449);
                border-radius: 20px;
                padding: 23px;
                box-shadow: 0 20px 60px #0003;
            }

            .fs-form-modal h3 {
                margin: 0 0 18px;
            }

            .fs-form-group {
                margin-bottom: 15px;
            }

            .fs-form-group label {
                display: block;
                font-size: 13px;
                font-weight: 700;
                margin-bottom: 7px;
            }

            .fs-form-group input,
            .fs-form-group textarea,
            .fs-form-group select {
                width: 100%;
                box-sizing: border-box;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 10px;
                padding: 11px 12px;
                font: inherit;
                background: var(--bg-primary, #fff);
                color: inherit;
            }

            .fs-form-group textarea {
                min-height: 85px;
                resize: vertical;
            }

            .fs-color-options {
                display: flex;
                flex-wrap: wrap;
                gap: 9px;
            }

            .fs-color-choice {
                width: 28px;
                height: 28px;
                border: 3px solid transparent;
                border-radius: 50%;
                cursor: pointer;
            }

            .fs-color-choice.selected {
                outline: 2px solid var(--text-primary, #263449);
                outline-offset: 3px;
            }

            .fs-modal-actions {
                display: flex;
                justify-content: flex-end;
                gap: 10px;
                margin-top: 20px;
            }

            .fs-secondary-btn {
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 11px;
                padding: 11px 16px;
                background: transparent;
                color: inherit;
                cursor: pointer;
            }

            .fs-muted {
                color: var(--text-muted, #7b8494);
            }

            @media (max-width: 600px) {
                .fs-subject-stats {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .fs-stat-card:last-child {
                    grid-column: 1 / -1;
                }

                .fs-detail-panel {
                    padding: 15px;
                }

                .fs-chapter-item {
                    align-items: flex-start;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       PAGE CONTAINER
    ===================================================== */

    function getContainer() {
        return (
            $("#subjects-container") ||
            $("#page-subjects .page-content") ||
            $("#page-subjects .page-body") ||
            $("#page-subjects [data-subjects-container]") ||
            $("#page-subjects")
        );
    }

    function createInterface(container) {
        container.innerHTML = `
            <section class="fs-subjects">

                <header class="fs-subject-header">
                    <div>
                        <h2>My Subjects</h2>
                        <p>Organize your learning, chapters and progress.</p>
                    </div>

                    <button
                        class="fs-primary-btn"
                        type="button"
                        data-action="add-subject">
                        + Add Subject
                    </button>
                </header>

                <div class="fs-subject-stats">
                    <div class="fs-stat-card">
                        <span>Total Subjects</span>
                        <strong id="fs-total-subjects">0</strong>
                    </div>

                    <div class="fs-stat-card">
                        <span>Total Chapters</span>
                        <strong id="fs-total-chapters">0</strong>
                    </div>

                    <div class="fs-stat-card">
                        <span>Total Study Time</span>
                        <strong id="fs-total-study-time">0 min</strong>
                    </div>
                </div>

                <div class="fs-subject-toolbar">
                    <input
                        type="search"
                        id="fs-subject-search"
                        placeholder="Search your subjects..."
                        aria-label="Search subjects">

                    <select id="fs-subject-filter"
                        aria-label="Filter subjects">
                        <option value="active">Active Subjects</option>
                        <option value="archived">Archived Subjects</option>
                        <option value="all">All Subjects</option>
                    </select>
                </div>

                <div class="fs-subject-grid" id="fs-subject-grid"></div>

                <div id="fs-subject-details"></div>

            </section>
        `;

        bindEvents(container);
    }

    /* =====================================================
       RENDER SUBJECTS
    ===================================================== */

    function renderStats() {
        const activeSubjects = state.subjects.filter(
            subject => !subject.archived
        );

        const totalMinutes = activeSubjects.reduce(
            (total, subject) =>
                total + getSubjectStats(subject.id).totalMinutes,
            0
        );

        $("#fs-total-subjects").textContent =
            activeSubjects.length;

        $("#fs-total-chapters").textContent =
            state.chapters.length;

        $("#fs-total-study-time").textContent =
            formatMinutes(totalMinutes);
    }

    function getFilteredSubjects() {
        return state.subjects.filter(subject => {
            const matchesSearch =
                subject.name.toLowerCase().includes(
                    state.searchQuery.toLowerCase()
                );

            const matchesFilter =
                state.filter === "all" ||
                (state.filter === "active" && !subject.archived) ||
                (state.filter === "archived" && subject.archived);

            return matchesSearch && matchesFilter;
        });
    }

    function renderSubjects() {
        const grid = $("#fs-subject-grid");
        if (!grid) return;

        const subjects = getFilteredSubjects();

        if (!subjects.length) {
            grid.innerHTML = `
                <div class="fs-empty-state">
                    <div class="fs-empty-icon">📚</div>
                    <h3>No subjects found</h3>
                    <p>
                        Create a subject to start organizing
                        your learning.
                    </p>
                    ${
                        state.filter !== "archived"
                            ? `<button class="fs-primary-btn"
                                data-action="add-subject">
                                Create Your First Subject
                               </button>`
                            : ""
                    }
                </div>
            `;

            return;
        }

        grid.innerHTML = subjects.map(subject => {
            const stats = getSubjectStats(subject.id);
            const color = escapeHTML(subject.color);
            const progress = stats.progress;

            return `
                <article
                    class="fs-subject-card"
                    data-subject-card="${escapeHTML(subject.id)}"
                    style="--subject-color:${color}">

                    <div class="fs-subject-card-top">
                        <div class="fs-subject-icon">
                            ${escapeHTML(subject.icon || "📚")}
                        </div>

                        <div class="fs-subject-actions">
                            <button class="fs-icon-btn"
                                type="button"
                                title="Edit subject"
                                data-action="edit-subject"
                                data-id="${escapeHTML(subject.id)}">
                                ✎
                            </button>

                            <button class="fs-icon-btn"
                                type="button"
                                title="${subject.archived ? "Restore" : "Archive"}"
                                data-action="archive-subject"
                                data-id="${escapeHTML(subject.id)}">
                                ${subject.archived ? "↩" : "▣"}
                            </button>

                            <button class="fs-icon-btn"
                                type="button"
                                title="Delete subject"
                                data-action="delete-subject"
                                data-id="${escapeHTML(subject.id)}">
                                ×
                            </button>
                        </div>
                    </div>

                    <h3>${escapeHTML(subject.name)}</h3>

                    <p>${escapeHTML(
                        subject.description || "No description added yet."
                    )}</p>

                    <div class="fs-subject-meta">
                        <span>Progress</span>
                        <strong>${progress}%</strong>
                    </div>

                    <div class="fs-progress-track">
                        <div class="fs-progress-fill"
                            style="width:${progress}%"></div>
                    </div>

                    <div class="fs-subject-meta">
                        <span>
                            ${stats.completedChapters}/${stats.totalChapters}
                            Chapters
                        </span>

                        <span>
                            ${formatMinutes(stats.totalMinutes)}
                        </span>
                    </div>

                </article>
            `;
        }).join("");
    }

    /* =====================================================
       SUBJECT DETAILS
    ===================================================== */

    function renderSubjectDetails() {
        const panel = $("#fs-subject-details");
        if (!panel) return;

        const subject = state.subjects.find(
            item => item.id === state.selectedSubjectId
        );

        if (!subject) {
            panel.innerHTML = "";
            return;
        }

        const stats = getSubjectStats(subject.id);

        const chapters = state.chapters.filter(
            chapter => chapter.subjectId === subject.id
        );

        panel.innerHTML = `
            <section class="fs-detail-panel">

                <div class="fs-detail-header">
                    <div>
                        <h3>
                            ${escapeHTML(subject.icon || "📚")}
                            ${escapeHTML(subject.name)}
                        </h3>

                        <div class="fs-muted">
                            Created ${formatDate(subject.createdAt)}
                        </div>
                    </div>

                    <div style="display:flex;gap:8px;flex-wrap:wrap">
                        ${
                            !subject.archived
                                ? `<button class="fs-primary-btn"
                                    data-action="add-chapter"
                                    data-id="${escapeHTML(subject.id)}">
                                    + Add Chapter
                                   </button>`
                                : ""
                        }

                        <button class="fs-secondary-btn"
                            data-action="close-details">
                            Close
                        </button>
                    </div>
                </div>

                <div class="fs-subject-stats">
                    <div class="fs-stat-card">
                        <span>Completed Chapters</span>
                        <strong>
                            ${stats.completedChapters}/${stats.totalChapters}
                        </strong>
                    </div>

                    <div class="fs-stat-card">
                        <span>Study Time</span>
                        <strong>${formatMinutes(stats.totalMinutes)}</strong>
                    </div>

                    <div class="fs-stat-card">
                        <span>Overall Progress</span>
                        <strong>${stats.progress}%</strong>
                    </div>
                </div>

                <h3>Chapter List</h3>

                <div class="fs-chapter-list">

                    ${
                        chapters.length
                            ? chapters.map(chapter => `
                                <div class="fs-chapter-item">

                                    <input
                                        type="checkbox"
                                        ${chapter.completed ? "checked" : ""}
                                        ${subject.archived ? "disabled" : ""}
                                        data-action="toggle-chapter"
                                        data-id="${escapeHTML(chapter.id)}"
                                        aria-label="Mark chapter complete">

                                    <div class="fs-chapter-content">
                                        <strong class="${
                                            chapter.completed
                                                ? "fs-completed"
                                                : ""
                                        }">
                                            ${escapeHTML(chapter.title)}
                                        </strong>

                                        <small>
                                            ${escapeHTML(
                                                chapter.description ||
                                                "No description"
                                            )}
                                        </small>
                                    </div>

                                    ${
                                        !subject.archived
                                            ? `
                                                <button class="fs-icon-btn"
                                                    data-action="edit-chapter"
                                                    data-id="${escapeHTML(chapter.id)}"
                                                    title="Edit chapter">
                                                    ✎
                                                </button>

                                                <button class="fs-icon-btn"
                                                    data-action="delete-chapter"
                                                    data-id="${escapeHTML(chapter.id)}"
                                                    title="Delete chapter">
                                                    ×
                                                </button>
                                            `
                                            : ""
                                    }

                                </div>
                            `).join("")
                            : `
                                <div class="fs-empty-state">
                                    <div class="fs-empty-icon">📖</div>
                                    <h3>No chapters yet</h3>
                                    <p>Add your first chapter to track progress.</p>
                                </div>
                            `
                    }

                </div>

            </section>
        `;
    }

    function render() {
        renderStats();
        renderSubjects();
        renderSubjectDetails();
    }

    /* =====================================================
       FORM MODAL
    ===================================================== */

    function closeForm() {
        $(".fs-form-overlay")?.remove();
    }

    function openSubjectForm(subject = null) {
        closeForm();

        const editing = Boolean(subject);

        const overlay = document.createElement("div");
        overlay.className = "fs-form-overlay";

        const selectedColor = subject?.color || SUBJECT_COLORS[0];

        overlay.innerHTML = `
            <form class="fs-form-modal" id="fs-subject-form">

                <h3>${editing ? "Edit Subject" : "Create New Subject"}</h3>

                <div class="fs-form-group">
                    <label for="fs-subject-name">Subject Name *</label>
                    <input
                        id="fs-subject-name"
                        name="name"
                        maxlength="60"
                        required
                        value="${escapeHTML(subject?.name || "")}"
                        placeholder="e.g. Mathematics">
                </div>

                <div class="fs-form-group">
                    <label for="fs-subject-description">Description</label>
                    <textarea
                        id="fs-subject-description"
                        name="description"
                        maxlength="250"
                        placeholder="What will you learn?">${escapeHTML(
                            subject?.description || ""
                        )}</textarea>
                </div>

                <div class="fs-form-group">
                    <label for="fs-subject-icon">Subject Icon / Emoji</label>
                    <input
                        id="fs-subject-icon"
                        name="icon"
                        maxlength="8"
                        value="${escapeHTML(subject?.icon || "📚")}"
                        placeholder="📚">
                </div>

                <div class="fs-form-group">
                    <label>Choose a Color</label>

                    <div class="fs-color-options">
                        ${SUBJECT_COLORS.map(color => `
                            <button
                                type="button"
                                class="fs-color-choice ${
                                    color === selectedColor ? "selected" : ""
                                }"
                                style="background:${color}"
                                data-action="choose-color"
                                data-color="${color}"
                                aria-label="Choose color ${color}">
                            </button>
                        `).join("")}
                    </div>

                    <input
                        type="hidden"
                        name="color"
                        value="${escapeHTML(selectedColor)}">
                </div>

                <div class="fs-form-group">
                    <label for="fs-subject-target">Weekly Target (Hours)</label>
                    <input
                        id="fs-subject-target"
                        type="number"
                        name="targetHours"
                        min="0"
                        max="168"
                        value="${Number(subject?.targetHours || 0)}">
                </div>

                <div class="fs-modal-actions">
                    <button type="button"
                        class="fs-secondary-btn"
                        data-action="cancel-form">
                        Cancel
                    </button>

                    <button type="submit" class="fs-primary-btn">
                        ${editing ? "Save Changes" : "Create Subject"}
                    </button>
                </div>

            </form>
        `;

        document.body.appendChild(overlay);

        overlay.addEventListener("click", event => {
            if (event.target === overlay) closeForm();
        });

        $("#fs-subject-name", overlay).focus();

        $("#fs-subject-form", overlay).addEventListener(
            "submit",
            event => {
                event.preventDefault();

                const formData = new FormData(event.currentTarget);

                const data = {
                    name: formData.get("name"),
                    description: formData.get("description"),
                    icon: formData.get("icon"),
                    color: formData.get("color"),
                    targetHours: formData.get("targetHours")
                };

                const success = editing
                    ? updateSubject(subject.id, data)
                    : createSubject(data);

                if (success) closeForm();
            }
        );
    }

    function openChapterForm(subjectId, chapter = null) {
        closeForm();

        const editing = Boolean(chapter);

        const overlay = document.createElement("div");
        overlay.className = "fs-form-overlay";

        overlay.innerHTML = `
            <form class="fs-form-modal" id="fs-chapter-form">

                <h3>${editing ? "Edit Chapter" : "Add New Chapter"}</h3>

                <div class="fs-form-group">
                    <label for="fs-chapter-title">Chapter Name *</label>

                    <input
                        id="fs-chapter-title"
                        name="title"
                        maxlength="100"
                        required
                        value="${escapeHTML(chapter?.title || "")}"
                        placeholder="Enter chapter name">
                </div>

                <div class="fs-form-group">
                    <label for="fs-chapter-description">Description</label>

                    <textarea
                        id="fs-chapter-description"
                        name="description"
                        maxlength="250"
                        placeholder="Optional chapter details">${escapeHTML(
                            chapter?.description || ""
                        )}</textarea>
                </div>

                <div class="fs-modal-actions">
                    <button type="button"
                        class="fs-secondary-btn"
                        data-action="cancel-form">
                        Cancel
                    </button>

                    <button type="submit" class="fs-primary-btn">
                        ${editing ? "Save Changes" : "Add Chapter"}
                    </button>
                </div>

            </form>
        `;

        document.body.appendChild(overlay);

        overlay.addEventListener("click", event => {
            if (event.target === overlay) closeForm();
        });

        $("#fs-chapter-title", overlay).focus();

        $("#fs-chapter-form", overlay).addEventListener(
            "submit",
            event => {
                event.preventDefault();

                const formData = new FormData(event.currentTarget);

                const data = {
                    title: formData.get("title"),
                    description: formData.get("description")
                };

                const success = editing
                    ? updateChapter(chapter.id, data)
                    : createChapter(subjectId, data);

                if (success) closeForm();
            }
        );
    }

    /* =====================================================
       EVENT HANDLING
    ===================================================== */

    function bindEvents(container) {
        if (container.dataset.subjectEventsBound === "true") {
            return;
        }

        container.dataset.subjectEventsBound = "true";

        container.addEventListener("click", event => {
            const button = event.target.closest("[data-action]");

            if (button && container.contains(button)) {
                const action = button.dataset.action;
                const id = button.dataset.id;

                switch (action) {
                    case "add-subject":
                        openSubjectForm();
                        return;

                    case "edit-subject": {
                        const subject = state.subjects.find(
                            item => item.id === id
                        );

                        if (subject) openSubjectForm(subject);
                        return;
                    }

                    case "delete-subject":
                        deleteSubject(id);
                        return;

                    case "archive-subject":
                        toggleArchive(id);
                        return;

                    case "add-chapter":
                        openChapterForm(id);
                        return;

                    case "edit-chapter": {
                        const chapter = state.chapters.find(
                            item => item.id === id
                        );

                        if (chapter) {
                            openChapterForm(chapter.subjectId, chapter);
                        }
                        return;
                    }

                    case "delete-chapter":
                        deleteChapter(id);
                        return;

                    case "close-details":
                        state.selectedSubjectId = null;
                        renderSubjectDetails();
                        return;

                    case "cancel-form":
                        closeForm();
                        return;

                    case "choose-color": {
                        const form = button.closest("form");
                        if (!form) return;

                        const colorInput = $('input[name="color"]', form);
                        if (colorInput) {
                            colorInput.value = button.dataset.color;
                        }

                        $$(".fs-color-choice", form).forEach(item => {
                            item.classList.toggle(
                                "selected",
                                item === button
                            );
                        });

                        return;
                    }
                }
            }

            const card = event.target.closest("[data-subject-card]");

            if (
                card &&
                !event.target.closest("button") &&
                !event.target.closest("input")
            ) {
                state.selectedSubjectId = card.dataset.subjectCard;
                renderSubjectDetails();
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "fs-subject-filter") {
                state.filter = event.target.value;
                renderSubjects();
                renderSubjectDetails();
            }

            if (event.target.dataset.action === "toggle-chapter") {
                toggleChapterComplete(event.target.dataset.id);
            }
        });

        container.addEventListener("input", event => {
            if (event.target.id === "fs-subject-search") {
                state.searchQuery = event.target.value.trim();
                renderSubjects();
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeForm();
            }
        });
    }

    /* =====================================================
       PUBLIC API
    ===================================================== */

    function initialize() {
        if (state.initialized) {
            refresh();
            return true;
        }

        if (!STORAGE) {
            console.error(
                "FocuslyStorage must load before subjects.js."
            );
            return false;
        }

        const container = getContainer();

        if (!container) {
            console.warn(
                "Subjects page container not found. " +
                "Expected #page-subjects or #subjects-container."
            );
            return false;
        }

        loadData();
        injectStyles();
        createInterface(container);
        render();

        state.initialized = true;

        console.log("Focusly Subjects initialized.");

        return true;
    }

    function refresh() {
        if (!STORAGE) return;

        loadData();

        const container = getContainer();

        if (!container) return;

        if (!state.initialized) {
            initialize();
            return;
        }

        render();
    }

    window.FocuslySubjects = {
        init: initialize,
        refresh,

        createSubject,
        updateSubject,
        deleteSubject,
        toggleArchive,

        createChapter,
        updateChapter,
        deleteChapter,
        toggleChapterComplete,

        getSubjects: () => [...state.subjects],
        getChapters: () => [...state.chapters],

        getSubjectStats,
        getSubjectName,

        openSubjectForm,
        openChapterForm
    };

    /* =====================================================
       AUTO INITIALIZATION
    ===================================================== */

    function start() {
        initialize();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }

})();