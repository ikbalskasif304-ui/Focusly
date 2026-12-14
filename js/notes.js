/* =========================================================
   FOCUSLY — PREMIUM NOTES & DIGITAL NOTEBOOK
   File: js/notes.js

   Features:
   - Create, Edit and Delete Notes
   - Subject and Chapter Organization
   - Rich Text Editor
   - Automatic Saving
   - Search and Filtering
   - Pin and Unpin Notes
   - Word and Character Counter
   - LocalStorage Persistence
========================================================= */

(function () {
    "use strict";

    const STORAGE = window.FocuslyStorage;

    const state = {
        initialized: false,
        notes: [],
        subjects: [],
        chapters: [],
        selectedNoteId: null,
        searchQuery: "",
        subjectFilter: "all",
        sortBy: "updated"
    };

    let autoSaveTimer = null;
    let editorOpen = false;

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    const $$ = (selector, parent = document) =>
        [...parent.querySelectorAll(selector)];

    /* =====================================================
       UTILITIES
    ===================================================== */

    function createId() {
        return `note_${Date.now()}_${Math.random()
            .toString(36).slice(2, 9)}`;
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

    function formatDate(value) {
        if (!value) return "Unknown date";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unknown date";
        }

        return date.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function formatDateTime(value) {
        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return date.toLocaleString("en-IN", {
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function notify(message, type = "success") {
        if (window.FocuslyApp?.showToast) {
            window.FocuslyApp.showToast(message, type);
        } else {
            console.log(`[Focusly ${type}] ${message}`);
        }
    }

    function getSubjectName(subjectId) {
        return state.subjects.find(
            subject => subject.id === subjectId
        )?.name || "Uncategorized";
    }

    function getChapterName(chapterId) {
        if (!chapterId) return "";

        return state.chapters.find(
            chapter => chapter.id === chapterId
        )?.title || "";
    }

    /* =====================================================
       STORAGE
    ===================================================== */

    function loadData() {
        if (!STORAGE) return;

        const notes = STORAGE.get("notes") || [];
        const subjects = STORAGE.get("subjects") || [];
        const chapters = STORAGE.get("chapters") || [];

        state.notes = Array.isArray(notes) ? notes : [];
        state.subjects = Array.isArray(subjects) ? subjects : [];
        state.chapters = Array.isArray(chapters) ? chapters : [];
    }

    function saveNotes() {
        if (!STORAGE) return false;

        try {
            STORAGE.set("notes", state.notes);
            return true;
        } catch (error) {
            console.error("Notes could not be saved.", error);
            notify("Unable to save note. Check available storage.", "error");
            return false;
        }
    }

    /* =====================================================
       SAFE RICH TEXT SANITIZER
    ===================================================== */

    const ALLOWED_TAGS = new Set([
        "P",
        "BR",
        "B",
        "STRONG",
        "I",
        "EM",
        "U",
        "S",
        "H1",
        "H2",
        "H3",
        "BLOCKQUOTE",
        "UL",
        "OL",
        "LI",
        "PRE",
        "CODE",
        "A"
    ]);

    function sanitizeHTML(html) {
        const parser = new DOMParser();

        const documentFragment = parser.parseFromString(
            String(html || ""),
            "text/html"
        );

        function cleanNode(node) {
            [...node.childNodes].forEach(child => {
                if (child.nodeType === Node.TEXT_NODE) {
                    return;
                }

                if (child.nodeType !== Node.ELEMENT_NODE) {
                    child.remove();
                    return;
                }

                const tag = child.tagName;

                if (!ALLOWED_TAGS.has(tag)) {
                    const fragment = document.createDocumentFragment();

                    while (child.firstChild) {
                        fragment.appendChild(child.firstChild);
                    }

                    child.replaceWith(fragment);
                    return;
                }

                [...child.attributes].forEach(attribute => {
                    const name = attribute.name.toLowerCase();

                    if (
                        tag === "A" &&
                        name === "href"
                    ) {
                        const value = attribute.value.trim();

                        if (
                            !/^https?:\/\//i.test(value) &&
                            !/^mailto:/i.test(value)
                        ) {
                            child.removeAttribute("href");
                        }
                    } else if (
                        tag === "A" &&
                        name === "title"
                    ) {
                        // Keep link title.
                    } else {
                        child.removeAttribute(attribute.name);
                    }
                });

                if (tag === "A") {
                    child.setAttribute("rel", "noopener noreferrer");
                    child.setAttribute("target", "_blank");
                }

                cleanNode(child);
            });
        }

        cleanNode(documentFragment.body);

        return documentFragment.body.innerHTML;
    }

    /* =====================================================
       NOTE STATISTICS
    ===================================================== */

    function getPlainText(html) {
        const parser = new DOMParser();

        const parsed = parser.parseFromString(
            String(html || ""),
            "text/html"
        );

        return parsed.body.textContent || "";
    }

    function getWordCount(html) {
        const text = getPlainText(html).trim();

        if (!text) return 0;

        return text.split(/\s+/).filter(Boolean).length;
    }

    function getCharacterCount(html) {
        return getPlainText(html).length;
    }

    function getReadingTime(html) {
        const words = getWordCount(html);

        return Math.max(1, Math.ceil(words / 200));
    }

    /* =====================================================
       NOTE CRUD
    ===================================================== */

    function createNote(data = {}) {
        const title = String(data.title || "").trim();

        if (!title) {
            notify("Please enter a note title.", "error");
            return false;
        }

        const now = new Date().toISOString();

        const note = {
            id: createId(),
            title,
            content: sanitizeHTML(data.content || ""),
            subjectId: data.subjectId || "",
            chapterId: data.chapterId || "",
            pinned: false,
            createdAt: now,
            updatedAt: now
        };

        state.notes.unshift(note);

        if (!saveNotes()) {
            state.notes = state.notes.filter(
                item => item.id !== note.id
            );
            return false;
        }

        state.selectedNoteId = note.id;

        render();

        return note;
    }

    function updateNote(noteId, data = {}) {
        const note = state.notes.find(
            item => item.id === noteId
        );

        if (!note) return false;

        const title = String(data.title ?? note.title).trim();

        if (!title) {
            notify("Note title cannot be empty.", "error");
            return false;
        }

        const oldNote = { ...note };

        note.title = title;

        if (data.content !== undefined) {
            note.content = sanitizeHTML(data.content);
        }

        if (data.subjectId !== undefined) {
            note.subjectId = data.subjectId;
        }

        if (data.chapterId !== undefined) {
            note.chapterId = data.chapterId;
        }

        note.updatedAt = new Date().toISOString();

        if (!saveNotes()) {
            Object.assign(note, oldNote);
            return false;
        }

        return true;
    }

    function deleteNote(noteId) {
        const note = state.notes.find(
            item => item.id === noteId
        );

        if (!note) return false;

        if (!confirm(`Delete "${note.title}"? This cannot be undone.`)) {
            return false;
        }

        const previousNotes = [...state.notes];

        state.notes = state.notes.filter(
            item => item.id !== noteId
        );

        if (!saveNotes()) {
            state.notes = previousNotes;
            return false;
        }

        if (state.selectedNoteId === noteId) {
            state.selectedNoteId = null;
            closeEditor();
        }

        render();
        notify("Note deleted successfully.");

        return true;
    }

    function togglePin(noteId) {
        const note = state.notes.find(
            item => item.id === noteId
        );

        if (!note) return false;

        note.pinned = !note.pinned;
        note.updatedAt = new Date().toISOString();

        saveNotes();
        render();

        notify(
            note.pinned ? "Note pinned." : "Note unpinned."
        );

        return true;
    }

    /* =====================================================
       SUBJECT AND CHAPTER OPTIONS
    ===================================================== */

    function getActiveSubjects() {
        return state.subjects.filter(
            subject => !subject.archived
        );
    }

    function getChaptersForSubject(subjectId) {
        return state.chapters.filter(
            chapter => chapter.subjectId === subjectId
        );
    }

    function buildSubjectOptions(selectedId = "") {
        return `
            <option value="">No Subject</option>

            ${getActiveSubjects().map(subject => `
                <option
                    value="${escapeHTML(subject.id)}"
                    ${subject.id === selectedId ? "selected" : ""}>
                    ${escapeHTML(subject.name)}
                </option>
            `).join("")}
        `;
    }

    function buildChapterOptions(subjectId, selectedId = "") {
        const chapters = getChaptersForSubject(subjectId);

        return `
            <option value="">No Chapter</option>

            ${chapters.map(chapter => `
                <option
                    value="${escapeHTML(chapter.id)}"
                    ${chapter.id === selectedId ? "selected" : ""}>
                    ${escapeHTML(chapter.title)}
                </option>
            `).join("")}
        `;
    }

    /* =====================================================
       FILTERING
    ===================================================== */

    function getFilteredNotes() {
        let notes = [...state.notes];

        if (state.subjectFilter !== "all") {
            if (state.subjectFilter === "uncategorized") {
                notes = notes.filter(note => !note.subjectId);
            } else {
                notes = notes.filter(
                    note => note.subjectId === state.subjectFilter
                );
            }
        }

        if (state.searchQuery) {
            const query = state.searchQuery.toLowerCase();

            notes = notes.filter(note => {
                const searchableText = [
                    note.title,
                    getPlainText(note.content),
                    getSubjectName(note.subjectId),
                    getChapterName(note.chapterId)
                ].join(" ").toLowerCase();

                return searchableText.includes(query);
            });
        }

        if (state.sortBy === "updated") {
            notes.sort((a, b) =>
                new Date(b.updatedAt) - new Date(a.updatedAt)
            );
        }

        if (state.sortBy === "created") {
            notes.sort((a, b) =>
                new Date(b.createdAt) - new Date(a.createdAt)
            );
        }

        if (state.sortBy === "alphabetical") {
            notes.sort((a, b) =>
                a.title.localeCompare(b.title)
            );
        }

        notes.sort((a, b) =>
            Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
        );

        return notes;
    }

    /* =====================================================
       PAGE CONTAINER
    ===================================================== */

    function getContainer() {
        return (
            $("#notes-container") ||
            $("#page-notes .page-content") ||
            $("#page-notes .page-body") ||
            $("#page-notes [data-notes-container]") ||
            $("#page-notes")
        );
    }

    /* =====================================================
       STYLE INJECTION
    ===================================================== */

    function injectStyles() {
        if ($("#focusly-notes-styles")) return;

        const style = document.createElement("style");

        style.id = "focusly-notes-styles";

        style.textContent = `
            .fs-notes {
                width: 100%;
                color: var(--text-primary, #263449);
            }

            .fs-notes-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 15px;
                margin-bottom: 22px;
            }

            .fs-notes-header h2 {
                margin: 0 0 6px;
                font-size: clamp(23px, 3vw, 31px);
            }

            .fs-notes-header p {
                margin: 0;
                color: var(--text-muted, #7b8494);
            }

            .fs-notes-primary {
                background: var(--primary, #5146E5);
                color: white;
                border: none;
                border-radius: 11px;
                padding: 12px 18px;
                font-weight: 700;
                cursor: pointer;
            }

            .fs-notes-toolbar {
                display: flex;
                gap: 10px;
                flex-wrap: wrap;
                margin-bottom: 20px;
            }

            .fs-notes-toolbar input,
            .fs-notes-toolbar select {
                min-height: 43px;
                border: 1px solid var(--border-color, #e5e7eb);
                background: var(--card-bg, #fff);
                color: inherit;
                border-radius: 10px;
                padding: 0 12px;
                font: inherit;
            }

            .fs-notes-toolbar input {
                flex: 1;
                min-width: 170px;
            }

            .fs-notes-layout {
                display: grid;
                grid-template-columns: repeat(
                    auto-fill,
                    minmax(min(100%, 260px), 1fr)
                );
                gap: 16px;
            }

            .fs-note-card {
                position: relative;
                background: var(--card-bg, #fff);
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 17px;
                padding: 19px;
                cursor: pointer;
                transition: transform .2s ease, box-shadow .2s ease;
                min-width: 0;
            }

            .fs-note-card:hover {
                transform: translateY(-3px);
                box-shadow: var(--shadow-md, 0 8px 25px #00000010);
            }

            .fs-note-card h3 {
                margin: 0 0 10px;
                font-size: 17px;
                overflow-wrap: anywhere;
            }

            .fs-note-preview {
                color: var(--text-muted, #7b8494);
                font-size: 13px;
                line-height: 1.7;
                height: 65px;
                overflow: hidden;
                margin-bottom: 15px;
                overflow-wrap: anywhere;
            }

            .fs-note-labels {
                display: flex;
                gap: 7px;
                flex-wrap: wrap;
                margin-bottom: 12px;
            }

            .fs-note-tag {
                padding: 5px 9px;
                background: var(--bg-secondary, #f1f2f8);
                border-radius: 7px;
                font-size: 11px;
            }

            .fs-note-footer {
                display: flex;
                justify-content: space-between;
                gap: 8px;
                color: var(--text-muted, #7b8494);
                font-size: 11px;
            }

            .fs-note-card-actions {
                display: flex;
                justify-content: flex-end;
                gap: 7px;
                margin-top: 13px;
            }

            .fs-note-action {
                width: 33px;
                height: 33px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 9px;
                background: transparent;
                color: inherit;
                cursor: pointer;
            }

            .fs-note-empty {
                grid-column: 1 / -1;
                text-align: center;
                padding: 55px 20px;
                border: 1px dashed var(--border-color, #dfe2e9);
                border-radius: 18px;
            }

            .fs-note-empty-icon {
                font-size: 45px;
                margin-bottom: 12px;
            }

            .fs-note-empty h3 {
                margin: 0 0 8px;
            }

            .fs-note-empty p {
                color: var(--text-muted, #7b8494);
            }

            /* EDITOR */

            .fs-note-editor-overlay {
                position: fixed;
                inset: 0;
                z-index: 10040;
                background: #11182799;
                display: grid;
                place-items: center;
                padding: 12px;
            }

            .fs-note-editor {
                width: min(100%, 1000px);
                height: min(92vh, 850px);
                background: var(--card-bg, #fff);
                color: var(--text-primary, #263449);
                border-radius: 19px;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                box-shadow: 0 20px 60px #0003;
            }

            .fs-note-editor-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                padding: 15px 19px;
                border-bottom: 1px solid var(--border-color, #e5e7eb);
            }

            .fs-note-editor-header strong {
                font-size: 16px;
            }

            .fs-note-editor-close {
                width: 35px;
                height: 35px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 9px;
                background: transparent;
                color: inherit;
                cursor: pointer;
            }

            .fs-note-editor-meta {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 12px;
                padding: 15px 20px;
            }

            .fs-note-editor-meta label {
                display: block;
                font-size: 12px;
                font-weight: 700;
                margin-bottom: 6px;
            }

            .fs-note-editor-meta input,
            .fs-note-editor-meta select {
                width: 100%;
                box-sizing: border-box;
                min-height: 40px;
                border: 1px solid var(--border-color, #e5e7eb);
                background: var(--bg-primary, #fff);
                color: inherit;
                border-radius: 9px;
                padding: 8px 10px;
                font: inherit;
            }

            .fs-note-title-input {
                border: 0 !important;
                border-bottom: 1px solid var(--border-color, #e5e7eb) !important;
                border-radius: 0 !important;
                font-size: 23px !important;
                font-weight: 800;
                padding: 13px 20px !important;
                outline: none;
            }

            .fs-note-toolbar {
                display: flex;
                flex-wrap: wrap;
                gap: 5px;
                padding: 10px 18px;
                border-top: 1px solid var(--border-color, #e5e7eb);
                border-bottom: 1px solid var(--border-color, #e5e7eb);
            }

            .fs-note-toolbar button {
                min-width: 35px;
                height: 35px;
                border: 1px solid transparent;
                border-radius: 8px;
                background: transparent;
                color: inherit;
                cursor: pointer;
                font-weight: 700;
            }

            .fs-note-toolbar button:hover {
                background: var(--bg-secondary, #f1f2f8);
                border-color: var(--border-color, #e5e7eb);
            }

            .fs-note-writing-area {
                flex: 1;
                overflow-y: auto;
                padding: 25px clamp(17px, 5vw, 65px);
                background: var(--card-bg, #fff);
                outline: none;
                line-height: 1.85;
                font-size: 15px;
                overflow-wrap: anywhere;
            }

            .fs-note-writing-area:empty::before {
                content: "Start writing your notes here...";
                color: var(--text-muted, #9ca3af);
                pointer-events: none;
            }

            .fs-note-writing-area h1,
            .fs-note-writing-area h2,
            .fs-note-writing-area h3 {
                line-height: 1.35;
            }

            .fs-note-writing-area blockquote {
                margin: 15px 0;
                padding: 10px 16px;
                border-left: 4px solid var(--primary, #5146E5);
                background: var(--bg-secondary, #f5f5fa);
            }

            .fs-note-editor-footer {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 10px;
                padding: 12px 18px;
                border-top: 1px solid var(--border-color, #e5e7eb);
                font-size: 12px;
                color: var(--text-muted, #7b8494);
            }

            .fs-note-editor-footer button {
                border: 0;
                border-radius: 9px;
                padding: 9px 14px;
                background: var(--primary, #5146E5);
                color: white;
                cursor: pointer;
                font-weight: 700;
            }

            .fs-save-status {
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .fs-save-dot {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #22a06b;
            }

            @media(max-width: 600px) {
                .fs-note-editor-overlay {
                    padding: 0;
                }

                .fs-note-editor {
                    height: 100%;
                    width: 100%;
                    border-radius: 0;
                }

                .fs-note-editor-meta {
                    grid-template-columns: 1fr;
                    gap: 9px;
                }

                .fs-note-title-input {
                    font-size: 20px !important;
                }

                .fs-note-writing-area {
                    padding: 20px 17px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       CREATE PAGE INTERFACE
    ===================================================== */

    function createInterface(container) {
        container.innerHTML = `
            <section class="fs-notes">

                <header class="fs-notes-header">
                    <div>
                        <h2>My Notebook</h2>
                        <p>Your personal space for ideas and learning.</p>
                    </div>

                    <button class="fs-notes-primary"
                        data-action="new-note">
                        + New Note
                    </button>
                </header>

                <div class="fs-notes-toolbar">

                    <input
                        id="fs-notes-search"
                        type="search"
                        placeholder="Search notes..."
                        aria-label="Search notes">

                    <select id="fs-notes-subject-filter">
                        <option value="all">All Subjects</option>
                        <option value="uncategorized">Uncategorized</option>

                        ${buildSubjectOptions()}
                    </select>

                    <select id="fs-notes-sort">
                        <option value="updated">Recently Updated</option>
                        <option value="created">Recently Created</option>
                        <option value="alphabetical">Alphabetical</option>
                    </select>

                </div>

                <div class="fs-notes-layout" id="fs-notes-grid"></div>

            </section>
        `;

        bindPageEvents(container);
    }

    /* =====================================================
       RENDER NOTES
    ===================================================== */

    function renderNotes() {
        const grid = $("#fs-notes-grid");

        if (!grid) return;

        const notes = getFilteredNotes();

        if (!notes.length) {
            grid.innerHTML = `
                <div class="fs-note-empty">
                    <div class="fs-note-empty-icon">📓</div>
                    <h3>Your notebook is ready</h3>
                    <p>Create your first note and start organizing your learning.</p>

                    <button class="fs-notes-primary"
                        data-action="new-note">
                        Create Your First Note
                    </button>
                </div>
            `;

            return;
        }

        grid.innerHTML = notes.map(note => {
            const text = getPlainText(note.content);
            const preview = text.slice(0, 140);

            const subjectName = getSubjectName(note.subjectId);
            const chapterName = getChapterName(note.chapterId);

            return `
                <article
                    class="fs-note-card"
                    data-note-card="${escapeHTML(note.id)}">

                    <div style="
                        display:flex;
                        justify-content:space-between;
                        gap:10px;
                        align-items:center;
                        margin-bottom:10px">

                        <span class="fs-note-tag">
                            ${note.pinned ? "📌 Pinned" : "📄 Note"}
                        </span>

                        <span class="fs-note-footer">
                            ${getWordCount(note.content)} words
                        </span>

                    </div>

                    <h3>${escapeHTML(note.title)}</h3>

                    <div class="fs-note-preview">
                        ${escapeHTML(preview || "No content yet...")}
                    </div>

                    <div class="fs-note-labels">
                        <span class="fs-note-tag">
                            📚 ${escapeHTML(subjectName)}
                        </span>

                        ${
                            chapterName
                                ? `<span class="fs-note-tag">
                                    📖 ${escapeHTML(chapterName)}
                                   </span>`
                                : ""
                        }
                    </div>

                    <div class="fs-note-footer">
                        <span>Updated ${formatDate(note.updatedAt)}</span>
                        <span>${getReadingTime(note.content)} min read</span>
                    </div>

                    <div class="fs-note-card-actions">

                        <button class="fs-note-action"
                            data-action="pin-note"
                            data-id="${escapeHTML(note.id)}"
                            title="${note.pinned ? "Unpin" : "Pin"}">
                            ${note.pinned ? "📌" : "📍"}
                        </button>

                        <button class="fs-note-action"
                            data-action="edit-note"
                            data-id="${escapeHTML(note.id)}"
                            title="Edit note">
                            ✎
                        </button>

                        <button class="fs-note-action"
                            data-action="delete-note"
                            data-id="${escapeHTML(note.id)}"
                            title="Delete note">
                            ×
                        </button>

                    </div>

                </article>
            `;
        }).join("");
    }

    function render() {
        renderNotes();
    }

    /* =====================================================
       EDITOR
    ===================================================== */

    function openEditor(note = null) {
        closeEditor();

        const editing = Boolean(note);

        state.selectedNoteId = note?.id || null;
        editorOpen = true;

        const overlay = document.createElement("div");

        overlay.className = "fs-note-editor-overlay";
        overlay.id = "fs-note-editor-overlay";

        overlay.innerHTML = `
            <section class="fs-note-editor">

                <header class="fs-note-editor-header">
                    <strong>📓 Focusly Notebook</strong>

                    <button class="fs-note-editor-close"
                        data-action="close-editor"
                        aria-label="Close editor">
                        ×
                    </button>
                </header>

                <input
                    class="fs-note-title-input"
                    id="fs-note-title"
                    type="text"
                    maxlength="120"
                    placeholder="Untitled Note"
                    value="${escapeHTML(note?.title || "")}">

                <div class="fs-note-editor-meta">

                    <div>
                        <label for="fs-note-subject">Subject</label>

                        <select id="fs-note-subject">
                            ${buildSubjectOptions(note?.subjectId || "")}
                        </select>
                    </div>

                    <div>
                        <label for="fs-note-chapter">Chapter</label>

                        <select id="fs-note-chapter">
                            ${buildChapterOptions(
                                note?.subjectId || "",
                                note?.chapterId || ""
                            )}
                        </select>
                    </div>

                </div>

                <div class="fs-note-toolbar" role="toolbar"
                    aria-label="Text formatting">

                    <button type="button" data-format="bold"
                        title="Bold"><b>B</b></button>

                    <button type="button" data-format="italic"
                        title="Italic"><i>I</i></button>

                    <button type="button" data-format="underline"
                        title="Underline"><u>U</u></button>

                    <button type="button" data-format="strikeThrough"
                        title="Strikethrough"><s>S</s></button>

                    <button type="button" data-format="formatBlock"
                        data-value="H1"
                        title="Heading 1">H1</button>

                    <button type="button" data-format="formatBlock"
                        data-value="H2"
                        title="Heading 2">H2</button>

                    <button type="button" data-format="formatBlock"
                        data-value="H3"
                        title="Heading 3">H3</button>

                    <button type="button" data-format="formatBlock"
                        data-value="P"
                        title="Paragraph">P</button>

                    <button type="button" data-format="insertUnorderedList"
                        title="Bullet List">☷</button>

                    <button type="button" data-format="insertOrderedList"
                        title="Numbered List">1.</button>

                    <button type="button" data-format="formatBlock"
                        data-value="BLOCKQUOTE"
                        title="Quote">❝</button>

                    <button type="button" data-format="removeFormat"
                        title="Clear Formatting">Tx</button>

                </div>

                <div
                    class="fs-note-writing-area"
                    id="fs-note-content"
                    contenteditable="true"
                    role="textbox"
                    aria-label="Write your note"
                    aria-multiline="true">
                    ${sanitizeHTML(note?.content || "")}
                </div>

                <footer class="fs-note-editor-footer">

                    <div>
                        <span id="fs-note-word-count">0 words</span>
                        ·
                        <span id="fs-note-char-count">0 characters</span>
                    </div>

                    <div class="fs-save-status">
                        <span class="fs-save-dot"></span>
                        <span id="fs-note-save-status">All changes saved</span>
                    </div>

                    <button type="button"
                        data-action="save-note">
                        Save Note
                    </button>

                </footer>

            </section>
        `;

        document.body.appendChild(overlay);

        bindEditorEvents(overlay);

        updateEditorStats();

        $("#fs-note-title", overlay)?.focus();

        if (!editing) {
            $("#fs-note-save-status", overlay).textContent =
                "New note · Not saved yet";
        }
    }

    function closeEditor() {
        if (autoSaveTimer) {
            clearTimeout(autoSaveTimer);
            autoSaveTimer = null;
        }

        $("#fs-note-editor-overlay")?.remove();

        editorOpen = false;
        state.selectedNoteId = null;
    }

    /* =====================================================
       EDITOR SAVE SYSTEM
    ===================================================== */

    function getEditorData() {
        const title = $("#fs-note-title")?.value.trim() || "";

        const contentElement = $("#fs-note-content");

        const content = sanitizeHTML(
            contentElement?.innerHTML || ""
        );

        return {
            title,
            content,
            subjectId: $("#fs-note-subject")?.value || "",
            chapterId: $("#fs-note-chapter")?.value || ""
        };
    }

    function saveEditorNote(showMessage = true) {
        if (!editorOpen) return false;

        const data = getEditorData();

        if (!data.title && !getPlainText(data.content).trim()) {
            if (showMessage) {
                notify("Write a title or some content first.", "error");
            }

            return false;
        }

        if (!data.title) {
            data.title = "Untitled Note";
        }

        let result;

        if (state.selectedNoteId) {
            result = updateNote(state.selectedNoteId, data);
        } else {
            result = createNote(data);
        }

        if (!result) return false;

        if (!state.selectedNoteId && result.id) {
            state.selectedNoteId = result.id;
        }

        const status = $("#fs-note-save-status");

        if (status) {
            status.textContent = "All changes saved";
        }

        renderNotes();

        if (showMessage) {
            notify("Note saved successfully.");
        }

        return true;
    }

    function scheduleAutoSave() {
        if (!editorOpen) return;

        const status = $("#fs-note-save-status");

        if (status) {
            status.textContent = "Saving changes...";
        }

        if (autoSaveTimer) {
            clearTimeout(autoSaveTimer);
        }

        autoSaveTimer = setTimeout(() => {
            saveEditorNote(false);
        }, 900);
    }

    /* =====================================================
       EDITOR STATISTICS
    ===================================================== */

    function updateEditorStats() {
        const content = $("#fs-note-content")?.innerHTML || "";

        const words = getWordCount(content);
        const characters = getCharacterCount(content);

        const wordElement = $("#fs-note-word-count");
        const charElement = $("#fs-note-char-count");

        if (wordElement) {
            wordElement.textContent = `${words} words`;
        }

        if (charElement) {
            charElement.textContent = `${characters} characters`;
        }
    }

    /* =====================================================
       EDITOR EVENTS
    ===================================================== */

    function bindEditorEvents(overlay) {
        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                saveEditorNote(false);
                closeEditor();
                return;
            }

            const button = event.target.closest("[data-action]");

            if (button) {
                switch (button.dataset.action) {
                    case "close-editor":
                        saveEditorNote(false);
                        closeEditor();
                        break;

                    case "save-note":
                        saveEditorNote(true);
                        break;
                }
            }

            const formatButton = event.target.closest("[data-format]");

            if (formatButton) {
                applyFormatting(
                    formatButton.dataset.format,
                    formatButton.dataset.value
                );
            }
        });

        const titleInput = $("#fs-note-title", overlay);
        const content = $("#fs-note-content", overlay);

        titleInput.addEventListener("input", () => {
            scheduleAutoSave();
        });

        content.addEventListener("input", () => {
            updateEditorStats();
            scheduleAutoSave();
        });

        content.addEventListener("blur", () => {
            scheduleAutoSave();
        });

        $("#fs-note-subject", overlay).addEventListener(
            "change",
            event => {
                const chapterSelect = $("#fs-note-chapter", overlay);

                chapterSelect.innerHTML = buildChapterOptions(
                    event.target.value
                );

                scheduleAutoSave();
            }
        );

        $("#fs-note-chapter", overlay).addEventListener(
            "change",
            scheduleAutoSave
        );

        content.addEventListener("paste", event => {
            event.preventDefault();

            const clipboard = event.clipboardData;

            if (!clipboard) return;

            const plainText = clipboard.getData("text/plain");

            document.execCommand(
                "insertText",
                false,
                plainText
            );

            updateEditorStats();
            scheduleAutoSave();
        });
    }

    function applyFormatting(command, value = null) {
        const editor = $("#fs-note-content");

        if (!editor) return;

        editor.focus();

        try {
            document.execCommand(
                command,
                false,
                value
            );
        } catch (error) {
            console.warn("Formatting command unavailable.", error);
        }

        updateEditorStats();
        scheduleAutoSave();
    }

    /* =====================================================
       PAGE EVENTS
    ===================================================== */

    function bindPageEvents(container) {
        if (container.dataset.notesEventsBound === "true") {
            return;
        }

        container.dataset.notesEventsBound = "true";

        container.addEventListener("click", event => {
            const button = event.target.closest("[data-action]");

            if (button) {
                const action = button.dataset.action;
                const id = button.dataset.id;

                switch (action) {
                    case "new-note":
                        openEditor();
                        return;

                    case "edit-note": {
                        const note = state.notes.find(
                            item => item.id === id
                        );

                        if (note) openEditor(note);
                        return;
                    }

                    case "delete-note":
                        deleteNote(id);
                        return;

                    case "pin-note":
                        togglePin(id);
                        return;
                }
            }

            const card = event.target.closest("[data-note-card]");

            if (
                card &&
                !event.target.closest("button")
            ) {
                const note = state.notes.find(
                    item => item.id === card.dataset.noteCard
                );

                if (note) openEditor(note);
            }
        });

        container.addEventListener("input", event => {
            if (event.target.id === "fs-notes-search") {
                state.searchQuery = event.target.value.trim();
                renderNotes();
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "fs-notes-subject-filter") {
                state.subjectFilter = event.target.value;
                renderNotes();
            }

            if (event.target.id === "fs-notes-sort") {
                state.sortBy = event.target.value;
                renderNotes();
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
                "FocuslyStorage must load before notes.js."
            );

            return false;
        }

        const container = getContainer();

        if (!container) {
            console.warn(
                "Notes container not found. " +
                "Expected #page-notes or #notes-container."
            );

            return false;
        }

        loadData();
        injectStyles();
        createInterface(container);
        render();

        state.initialized = true;

        console.log("Focusly Notes initialized.");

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

        if (!editorOpen) {
            render();
        }
    }

    window.FocuslyNotes = {
        init: initialize,
        refresh,

        createNote,
        updateNote,
        deleteNote,
        togglePin,

        openEditor,
        closeEditor,

        getNotes: () => [...state.notes],

        getWordCount,
        getCharacterCount,
        getReadingTime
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