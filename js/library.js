/* ============================================================
   FOCUSLY — DIGITAL LIBRARY
   File: js/library.js

   Features:
   - Add, edit and delete resources
   - Books, PDFs, websites, notes and videos
   - Subject association
   - Search, filters and sorting
   - Favourite resources
   - Resource details
   - Safe external links
   - Local storage persistence
   - Rollback on failed storage operations
   - Responsive interface
   ============================================================ */

(function (window, document) {
    "use strict";

    const STORAGE_KEY = "library";
    const SUBJECT_KEY = "subjects";

    const CATEGORIES = [
        "Books",
        "PDF References",
        "Websites",
        "Study Notes",
        "Videos",
        "Other"
    ];

    const CATEGORY_ICONS = {
        "Books": "📚",
        "PDF References": "📄",
        "Websites": "🌐",
        "Study Notes": "📝",
        "Videos": "🎬",
        "Other": "📁"
    };

    const Library = {
        initialized: false,

        items: [],
        subjects: [],

        activeFilter: "all",
        searchQuery: "",
        activeSort: "newest",

        editingId: null,
        previousFocus: null,

        /* ====================================================
           INITIALIZATION
        ==================================================== */

        init() {
            if (this.initialized) {
                return true;
            }

            if (!window.FocuslyStorage) {
                console.warn(
                    "[Focusly Library] Storage unavailable."
                );

                return false;
            }

            if (!document.getElementById("page-library")) {
                return false;
            }

            this.loadData();
            this.createInterface();
            this.bindEvents();
            this.injectStyles();
            this.render();

            this.initialized = true;

            return true;
        },

        /* ====================================================
           STORAGE
        ==================================================== */

        loadData() {
            try {
                const savedItems =
                    window.FocuslyStorage.get(STORAGE_KEY);

                const savedSubjects =
                    window.FocuslyStorage.get(SUBJECT_KEY);

                this.items = Array.isArray(savedItems)
                    ? savedItems.filter(item =>
                        item &&
                        typeof item === "object" &&
                        item.id !== undefined &&
                        typeof item.title === "string"
                    )
                    : [];

                this.subjects = Array.isArray(savedSubjects)
                    ? savedSubjects.filter(subject =>
                        subject &&
                        subject.id !== undefined
                    )
                    : [];

            } catch (error) {
                console.error(
                    "[Focusly Library] Loading failed:",
                    error
                );

                this.items = [];
                this.subjects = [];
            }
        },

        saveData() {
            try {
                const result =
                    window.FocuslyStorage.set(
                        STORAGE_KEY,
                        this.items
                    );

                return result !== false;

            } catch (error) {
                console.error(
                    "[Focusly Library] Saving failed:",
                    error
                );

                return false;
            }
        },

        /* ====================================================
           UTILITIES
        ==================================================== */

        createId() {
            return (
                "library_" +
                Date.now().toString(36) +
                "_" +
                Math.random().toString(36).slice(2, 9)
            );
        },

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

        getSubjectName(subjectId) {
            if (
                subjectId === undefined ||
                subjectId === null ||
                subjectId === ""
            ) {
                return "General";
            }

            const subject = this.subjects.find(
                item => String(item.id) === String(subjectId)
            );

            return subject
                ? subject.name || "Untitled Subject"
                : "General";
        },

        getCategoryIcon(category) {
            return CATEGORY_ICONS[category] || "📁";
        },

        isSafeExternalURL(value) {
            if (!value) {
                return false;
            }

            try {
                const url = new URL(value);

                return (
                    url.protocol === "https:" ||
                    url.protocol === "http:"
                );

            } catch {
                return false;
            }
        },

        formatDate(value) {
            if (!value) {
                return "Unknown date";
            }

            const date = new Date(value);

            if (Number.isNaN(date.getTime())) {
                return "Unknown date";
            }

            return date.toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
        },

        /* ====================================================
           FILTERING AND SORTING
        ==================================================== */

        getFilteredItems() {
            let result = [...this.items];

            if (this.activeFilter === "favourites") {
                result = result.filter(
                    item => item.favorite === true
                );

            } else if (this.activeFilter !== "all") {
                result = result.filter(
                    item => item.category === this.activeFilter
                );
            }

            if (this.searchQuery) {
                const query = this.searchQuery.toLowerCase();

                result = result.filter(item => {
                    const searchable = [
                        item.title,
                        item.description,
                        item.category,
                        item.author,
                        item.subjectName,
                        item.url,
                        Array.isArray(item.tags)
                            ? item.tags.join(" ")
                            : item.tags
                    ]
                        .join(" ")
                        .toLowerCase();

                    return searchable.includes(query);
                });
            }

            result.sort((a, b) => {
                const dateA = new Date(
                    a.createdAt || 0
                ).getTime() || 0;

                const dateB = new Date(
                    b.createdAt || 0
                ).getTime() || 0;

                if (this.activeSort === "oldest") {
                    return dateA - dateB;
                }

                if (this.activeSort === "alphabetical") {
                    return String(a.title || "")
                        .localeCompare(String(b.title || ""));
                }

                if (this.activeSort === "favourites") {
                    return (
                        Number(Boolean(b.favorite)) -
                        Number(Boolean(a.favorite))
                    );
                }

                return dateB - dateA;
            });

            return result;
        },

        getStats() {
            return {
                total: this.items.length,

                favourites: this.items.filter(
                    item => item.favorite === true
                ).length,

                books: this.items.filter(
                    item => item.category === "Books"
                ).length,

                pdfs: this.items.filter(
                    item => item.category === "PDF References"
                ).length
            };
        },

        /* ====================================================
           INTERFACE
        ==================================================== */

        createInterface() {
            const page =
                document.getElementById("page-library");

            if (!page) {
                return;
            }

            let container =
                document.getElementById("library-container");

            if (!container) {
                container = document.createElement("div");
                container.id = "library-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fl-wrapper">

                    <header class="fl-header">

                        <div>
                            <span class="fl-eyebrow">
                                YOUR PERSONAL KNOWLEDGE SPACE
                            </span>

                            <h2>Digital Library</h2>

                            <p>
                                Keep your learning resources organized
                                in one place.
                            </p>
                        </div>

                        <button
                            type="button"
                            class="fl-primary-btn"
                            id="fl-add"
                        >
                            <span>＋</span>
                            Add Resource
                        </button>

                    </header>

                    <div class="fl-stats">

                        <article class="fl-stat-card">
                            <span>📚</span>
                            <div>
                                <strong id="fl-stat-total">0</strong>
                                <small>Total Resources</small>
                            </div>
                        </article>

                        <article class="fl-stat-card">
                            <span>⭐</span>
                            <div>
                                <strong id="fl-stat-favourites">0</strong>
                                <small>Favourites</small>
                            </div>
                        </article>

                        <article class="fl-stat-card">
                            <span>📖</span>
                            <div>
                                <strong id="fl-stat-books">0</strong>
                                <small>Books</small>
                            </div>
                        </article>

                        <article class="fl-stat-card">
                            <span>📄</span>
                            <div>
                                <strong id="fl-stat-pdfs">0</strong>
                                <small>PDF References</small>
                            </div>
                        </article>

                    </div>

                    <div class="fl-toolbar">

                        <div class="fl-search">
                            <span>⌕</span>

                            <input
                                type="search"
                                id="fl-search"
                                placeholder="Search resources..."
                                aria-label="Search library"
                            >
                        </div>

                        <select
                            id="fl-sort"
                            aria-label="Sort resources"
                        >
                            <option value="newest">
                                Recently Added
                            </option>

                            <option value="oldest">
                                Oldest First
                            </option>

                            <option value="alphabetical">
                                Alphabetical
                            </option>

                            <option value="favourites">
                                Favourites First
                            </option>
                        </select>

                    </div>

                    <div
                        class="fl-category-bar"
                        id="fl-categories"
                        role="group"
                        aria-label="Filter resources"
                    >

                        <button
                            type="button"
                            class="active"
                            data-filter="all"
                            aria-pressed="true"
                        >
                            All Resources
                        </button>

                        <button
                            type="button"
                            data-filter="favourites"
                            aria-pressed="false"
                        >
                            ⭐ Favourites
                        </button>

                        ${CATEGORIES.map(category => `
                            <button
                                type="button"
                                data-filter="${this.escapeHTML(category)}"
                                aria-pressed="false"
                            >
                                ${this.getCategoryIcon(category)}
                                ${this.escapeHTML(category)}
                            </button>
                        `).join("")}

                    </div>

                    <div class="fl-section-heading">

                        <div>
                            <span class="fl-eyebrow">
                                YOUR COLLECTION
                            </span>

                            <h3>Saved Resources</h3>
                        </div>

                        <span id="fl-result-count">
                            0 items
                        </span>

                    </div>

                    <div
                        id="fl-grid"
                        class="fl-grid"
                        aria-live="polite"
                    ></div>

                    <div class="fl-storage-note">
                        <span>🔒</span>

                        Your library records are stored locally
                        on this device. External files remain in
                        their original locations.
                    </div>

                    <!-- RESOURCE FORM -->

                    <div
                        id="fl-modal"
                        class="fl-modal"
                        hidden
                    >

                        <div
                            class="fl-modal-backdrop"
                            data-close-modal
                        ></div>

                        <div
                            class="fl-modal-card"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fl-modal-title"
                        >

                            <div class="fl-modal-header">

                                <div>
                                    <span class="fl-eyebrow">
                                        RESOURCE MANAGER
                                    </span>

                                    <h3 id="fl-modal-title">
                                        Add Resource
                                    </h3>
                                </div>

                                <button
                                    type="button"
                                    data-close-modal
                                    class="fl-close-btn"
                                    aria-label="Close"
                                >
                                    ×
                                </button>

                            </div>

                            <form id="fl-form">

                                <label>
                                    Resource Title *

                                    <input
                                        type="text"
                                        id="fl-title"
                                        maxlength="100"
                                        required
                                        placeholder="Enter resource title"
                                    >
                                </label>

                                <div class="fl-form-row">

                                    <label>
                                        Category *

                                        <select
                                            id="fl-category"
                                            required
                                        >
                                            ${CATEGORIES.map(category => `
                                                <option value="${this.escapeHTML(category)}">
                                                    ${this.escapeHTML(category)}
                                                </option>
                                            `).join("")}
                                        </select>
                                    </label>

                                    <label>
                                        Subject

                                        <select id="fl-subject">
                                            <option value="">
                                                General
                                            </option>

                                            ${this.subjects.map(subject => `
                                                <option value="${this.escapeHTML(subject.id)}">
                                                    ${this.escapeHTML(subject.name)}
                                                </option>
                                            `).join("")}
                                        </select>
                                    </label>

                                </div>

                                <label>
                                    Author / Creator

                                    <input
                                        type="text"
                                        id="fl-author"
                                        maxlength="100"
                                        placeholder="Optional"
                                    >
                                </label>

                                <label>
                                    Resource Link

                                    <input
                                        type="url"
                                        id="fl-url"
                                        maxlength="1000"
                                        placeholder="https://example.com"
                                    >
                                </label>

                                <label>
                                    Description

                                    <textarea
                                        id="fl-description"
                                        rows="3"
                                        maxlength="1000"
                                        placeholder="Write a short description..."
                                    ></textarea>
                                </label>

                                <label>
                                    Tags

                                    <input
                                        type="text"
                                        id="fl-tags"
                                        maxlength="200"
                                        placeholder="physics, chapter 2, exam"
                                    >
                                </label>

                                <div class="fl-form-actions">

                                    <button
                                        type="button"
                                        class="fl-secondary-btn"
                                        data-close-modal
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="submit"
                                        class="fl-primary-btn"
                                        id="fl-save"
                                    >
                                        Save Resource
                                    </button>

                                </div>

                            </form>

                        </div>
                    </div>

                    <!-- RESOURCE DETAILS -->

                    <div
                        id="fl-details-modal"
                        class="fl-modal"
                        hidden
                    >

                        <div
                            class="fl-modal-backdrop"
                            data-close-details
                        ></div>

                        <div
                            class="fl-modal-card"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="fl-detail-title"
                        >

                            <div class="fl-modal-header">

                                <div>
                                    <span class="fl-eyebrow">
                                        RESOURCE DETAILS
                                    </span>

                                    <h3 id="fl-detail-title">
                                        Resource
                                    </h3>
                                </div>

                                <button
                                    type="button"
                                    class="fl-close-btn"
                                    data-close-details
                                    aria-label="Close"
                                >
                                    ×
                                </button>

                            </div>

                            <div id="fl-detail-content"></div>

                        </div>
                    </div>

                </section>
            `;
        },

        /* ====================================================
           STYLES
        ==================================================== */

        injectStyles() {
            if (
                document.getElementById(
                    "focusly-library-styles"
                )
            ) {
                return;
            }

            const style = document.createElement("style");

            style.id = "focusly-library-styles";

            style.textContent = `
                .fl-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .fl-wrapper *,
                .fl-wrapper *::before,
                .fl-wrapper *::after {
                    box-sizing: border-box;
                }

                .fl-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 15px;
                    margin-bottom: 22px;
                }

                .fl-eyebrow {
                    display: block;
                    margin-bottom: 7px;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.2px;
                }

                .fl-header h2 {
                    margin: 0 0 7px;
                    font-size: clamp(23px, 3vw, 30px);
                    font-weight: 800;
                }

                .fl-header p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                    line-height: 1.6;
                }

                .fl-primary-btn,
                .fl-secondary-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 7px;
                    min-height: 40px;
                    padding: 11px 15px;
                    border: 0;
                    border-radius: 10px;
                    font: inherit;
                    font-size: 11px;
                    font-weight: 750;
                    cursor: pointer;
                    transition:
                        transform .2s,
                        box-shadow .2s,
                        background .2s;
                }

                .fl-primary-btn {
                    background: linear-gradient(
                        135deg,
                        #6658e8,
                        #5146d5
                    );
                    color: #fff;
                    box-shadow:
                        0 5px 14px rgba(81,70,213,.16);
                }

                .fl-primary-btn:hover {
                    transform: translateY(-2px);
                    box-shadow:
                        0 8px 18px rgba(81,70,213,.23);
                }

                .fl-secondary-btn {
                    border: 1px solid var(--border-color, #e7e9f1);
                    background: var(--bg-secondary, #f0f1f7);
                    color: var(--text-primary, #243047);
                }

                .fl-stats {
                    display: grid;
                    grid-template-columns:
                        repeat(4, minmax(0, 1fr));
                    gap: 12px;
                    margin-bottom: 18px;
                }

                .fl-stat-card {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    min-width: 0;
                    padding: 16px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 13px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow:
                        0 3px 12px rgba(30,40,70,.025);
                }

                .fl-stat-card > span {
                    display: grid;
                    place-items: center;
                    flex: 0 0 39px;
                    width: 39px;
                    height: 39px;
                    border-radius: 11px;
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 19px;
                }

                .fl-stat-card div {
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                    min-width: 0;
                }

                .fl-stat-card strong {
                    font-size: 20px;
                    font-weight: 800;
                }

                .fl-stat-card small {
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                }

                .fl-toolbar {
                    display: flex;
                    gap: 10px;
                    margin-bottom: 15px;
                }

                .fl-search {
                    display: flex;
                    align-items: center;
                    flex: 1;
                    gap: 9px;
                    min-width: 0;
                    padding: 0 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, #fff);
                }

                .fl-search span {
                    color: var(--text-muted, #8490a3);
                    font-size: 21px;
                }

                .fl-search input {
                    width: 100%;
                    min-width: 0;
                    min-height: 42px;
                    border: 0;
                    outline: 0;
                    background: transparent;
                    color: inherit;
                    font: inherit;
                    font-size: 12px;
                }

                .fl-toolbar select {
                    min-width: 150px;
                    padding: 10px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, #fff);
                    color: inherit;
                    font: inherit;
                    font-size: 11px;
                }

                .fl-category-bar {
                    display: flex;
                    gap: 8px;
                    overflow-x: auto;
                    padding: 2px 1px 12px;
                    margin-bottom: 18px;
                    scrollbar-width: thin;
                }

                .fl-category-bar button {
                    flex: 0 0 auto;
                    padding: 9px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--card-bg, #fff);
                    color: var(--text-secondary, #667085);
                    font: inherit;
                    font-size: 10px;
                    font-weight: 700;
                    cursor: pointer;
                    transition: .2s;
                }

                .fl-category-bar button:hover {
                    border-color: #6558df;
                    color: #6558df;
                }

                .fl-category-bar button.active {
                    border-color: #6558df;
                    background: rgba(101,88,223,.09);
                    color: #6558df;
                }

                .fl-section-heading {
                    display: flex;
                    align-items: flex-end;
                    justify-content: space-between;
                    gap: 12px;
                    margin-bottom: 14px;
                }

                .fl-section-heading h3 {
                    margin: 0;
                    font-size: 17px;
                    font-weight: 800;
                }

                .fl-section-heading > span {
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fl-grid {
                    display: grid;
                    grid-template-columns:
                        repeat(3, minmax(0, 1fr));
                    gap: 14px;
                }

                .fl-card {
                    display: flex;
                    flex-direction: column;
                    min-width: 0;
                    padding: 17px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
                    box-shadow:
                        0 3px 13px rgba(30,40,70,.025);
                    transition:
                        transform .2s,
                        box-shadow .2s,
                        border-color .2s;
                }

                .fl-card:hover {
                    transform: translateY(-3px);
                    border-color: rgba(101,88,223,.35);
                    box-shadow:
                        0 9px 24px rgba(30,40,70,.07);
                }

                .fl-card-top {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 10px;
                    margin-bottom: 13px;
                }

                .fl-card-icon {
                    display: grid;
                    place-items: center;
                    width: 43px;
                    height: 43px;
                    flex: 0 0 43px;
                    border-radius: 12px;
                    background: rgba(101,88,223,.09);
                    font-size: 21px;
                }

                .fl-card-actions {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                }

                .fl-icon-btn {
                    display: grid;
                    place-items: center;
                    width: 29px;
                    height: 29px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 8px;
                    background: transparent;
                    color: var(--text-muted, #8490a3);
                    font-size: 15px;
                    cursor: pointer;
                    transition: .2s;
                }

                .fl-icon-btn:hover,
                .fl-icon-btn.favorite {
                    border-color: #e5aa48;
                    color: #d99520;
                    background: rgba(229,170,72,.09);
                }

                .fl-card h4 {
                    margin: 0 0 8px;
                    font-size: 14px;
                    font-weight: 800;
                    line-height: 1.5;
                    overflow-wrap: anywhere;
                }

                .fl-card-description {
                    display: -webkit-box;
                    min-height: 38px;
                    margin: 0 0 13px;
                    overflow: hidden;
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    line-height: 1.7;
                    overflow-wrap: anywhere;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                }

                .fl-card-meta {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 6px;
                    margin-bottom: 14px;
                }

                .fl-tag {
                    padding: 5px 8px;
                    border-radius: 7px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: var(--text-secondary, #667085);
                    font-size: 9px;
                    font-weight: 700;
                }

                .fl-card-bottom {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    padding-top: 11px;
                    margin-top: auto;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fl-card-bottom > span {
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                }

                .fl-card-bottom button {
                    padding: 6px 0 6px 6px;
                    border: 0;
                    background: transparent;
                    color: #6558df;
                    font: inherit;
                    font-size: 10px;
                    font-weight: 800;
                    cursor: pointer;
                }

                .fl-empty {
                    grid-column: 1 / -1;
                    padding: 42px 18px;
                    border: 1px dashed var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 12px;
                    line-height: 1.7;
                }

                .fl-empty strong {
                    display: block;
                    margin-bottom: 5px;
                    color: var(--text-primary, #243047);
                    font-size: 14px;
                }

                .fl-storage-note {
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    margin-top: 20px;
                    padding: 12px 14px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    line-height: 1.6;
                }

                .fl-storage-note span {
                    font-size: 17px;
                }

                /* MODALS */

                .fl-modal[hidden] {
                    display: none !important;
                }

                .fl-modal {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    display: grid;
                    place-items: center;
                    padding: 16px;
                }

                .fl-modal-backdrop {
                    position: absolute;
                    inset: 0;
                    background: rgba(14,20,38,.58);
                    backdrop-filter: blur(4px);
                }

                .fl-modal-card {
                    position: relative;
                    z-index: 1;
                    width: min(100%, 520px);
                    max-height: min(90vh, 760px);
                    overflow-y: auto;
                    padding: 22px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 17px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-primary, #243047);
                    box-shadow: 0 20px 70px rgba(0,0,0,.2);
                    animation: flModalEnter .2s ease both;
                }

                @keyframes flModalEnter {
                    from {
                        opacity: 0;
                        transform: translateY(10px) scale(.98);
                    }

                    to {
                        opacity: 1;
                        transform: translateY(0) scale(1);
                    }
                }

                .fl-modal-header {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 14px;
                    margin-bottom: 19px;
                }

                .fl-modal-header h3 {
                    margin: 0;
                    font-size: 19px;
                    font-weight: 800;
                }

                .fl-close-btn {
                    display: grid;
                    place-items: center;
                    flex: 0 0 34px;
                    width: 34px;
                    height: 34px;
                    border: 0;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: inherit;
                    font-size: 22px;
                    cursor: pointer;
                }

                .fl-modal-card form {
                    display: grid;
                    gap: 13px;
                }

                .fl-modal-card label {
                    display: grid;
                    gap: 7px;
                    font-size: 11px;
                    font-weight: 750;
                }

                .fl-modal-card input,
                .fl-modal-card select,
                .fl-modal-card textarea {
                    width: 100%;
                    min-width: 0;
                    min-height: 41px;
                    padding: 11px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    outline: none;
                    background: var(--bg-secondary, #f5f6fa);
                    color: inherit;
                    font: inherit;
                    font-size: 12px;
                }

                .fl-modal-card input:focus,
                .fl-modal-card select:focus,
                .fl-modal-card textarea:focus {
                    border-color: #6558df;
                    box-shadow: 0 0 0 3px rgba(101,88,223,.1);
                }

                .fl-modal-card textarea {
                    resize: vertical;
                }

                .fl-form-row {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 10px;
                }

                .fl-form-actions {
                    display: flex;
                    justify-content: flex-end;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-top: 5px;
                }

                .fl-detail-body {
                    display: grid;
                    gap: 13px;
                    font-size: 12px;
                    line-height: 1.7;
                }

                .fl-detail-body p {
                    margin: 0;
                    overflow-wrap: anywhere;
                }

                .fl-detail-label {
                    display: block;
                    margin-bottom: 3px;
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                    font-weight: 800;
                    letter-spacing: .6px;
                    text-transform: uppercase;
                }

                .fl-detail-link {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: fit-content;
                    max-width: 100%;
                    padding: 10px 14px;
                    border-radius: 9px;
                    background: #5146e5;
                    color: #fff;
                    font-size: 11px;
                    font-weight: 750;
                    text-decoration: none;
                    overflow-wrap: anywhere;
                }

                .fl-wrapper button:focus-visible,
                .fl-wrapper input:focus-visible,
                .fl-wrapper select:focus-visible,
                .fl-wrapper textarea:focus-visible {
                    outline: 2px solid #6558df;
                    outline-offset: 3px;
                }

                @media (max-width: 900px) {
                    .fl-grid {
                        grid-template-columns:
                            repeat(2, minmax(0, 1fr));
                    }

                    .fl-stats {
                        grid-template-columns:
                            repeat(2, minmax(0, 1fr));
                    }
                }

                @media (max-width: 600px) {
                    .fl-header {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fl-toolbar {
                        flex-direction: column;
                    }

                    .fl-toolbar select {
                        width: 100%;
                    }

                    .fl-grid {
                        grid-template-columns: 1fr;
                    }

                    .fl-form-row {
                        grid-template-columns: 1fr;
                    }

                    .fl-modal-card {
                        padding: 17px;
                    }
                }

                @media (max-width: 360px) {
                    .fl-stats {
                        gap: 8px;
                    }

                    .fl-stat-card {
                        gap: 8px;
                        padding: 11px;
                    }

                    .fl-stat-card > span {
                        width: 33px;
                        height: 33px;
                        flex-basis: 33px;
                        font-size: 16px;
                    }

                    .fl-stat-card strong {
                        font-size: 17px;
                    }

                    .fl-stat-card small {
                        font-size: 8px;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .fl-wrapper *,
                    .fl-wrapper *::before,
                    .fl-wrapper *::after {
                        animation-duration: .01ms !important;
                        transition-duration: .01ms !important;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        /* ====================================================
           SUBJECT OPTIONS
        ==================================================== */

        populateSubjects(selectedId = "") {
            const select =
                document.getElementById("fl-subject");

            if (!select) {
                return;
            }

            select.innerHTML = `
                <option value="">General</option>

                ${this.subjects.map(subject => `
                    <option value="${this.escapeHTML(subject.id)}">
                        ${this.escapeHTML(subject.name || "Untitled Subject")}
                    </option>
                `).join("")}
            `;

            select.value = String(selectedId || "");
        },

        /* ====================================================
           MODAL MANAGEMENT
        ==================================================== */

        openForm(item = null) {
            const modal =
                document.getElementById("fl-modal");

            const form =
                document.getElementById("fl-form");

            if (!modal || !form) {
                return;
            }

            this.previousFocus = document.activeElement;

            this.editingId = item ? item.id : null;

            form.reset();

            this.populateSubjects(item?.subjectId || "");

            document.getElementById(
                "fl-modal-title"
            ).textContent = item
                ? "Edit Resource"
                : "Add Resource";

            document.getElementById(
                "fl-save"
            ).textContent = item
                ? "Update Resource"
                : "Save Resource";

            document.getElementById("fl-title").value =
                item?.title || "";

            document.getElementById("fl-category").value =
                CATEGORIES.includes(item?.category)
                    ? item.category
                    : "Books";

            document.getElementById("fl-author").value =
                item?.author || "";

            document.getElementById("fl-url").value =
                item?.url || "";

            document.getElementById("fl-description").value =
                item?.description || "";

            document.getElementById("fl-tags").value =
                Array.isArray(item?.tags)
                    ? item.tags.join(", ")
                    : item?.tags || "";

            modal.hidden = false;
            document.body.style.overflow = "hidden";

            window.setTimeout(() => {
                document.getElementById("fl-title")?.focus();
            }, 40);
        },

        closeForm() {
            const modal =
                document.getElementById("fl-modal");

            if (modal) {
                modal.hidden = true;
            }

            document.body.style.overflow = "";

            this.editingId = null;

            this.restoreFocus();
        },

        closeDetails() {
            const modal =
                document.getElementById("fl-details-modal");

            if (modal) {
                modal.hidden = true;
            }

            document.body.style.overflow = "";

            this.restoreFocus();
        },

        restoreFocus() {
            if (
                this.previousFocus &&
                document.contains(this.previousFocus) &&
                typeof this.previousFocus.focus === "function"
            ) {
                this.previousFocus.focus();
            }

            this.previousFocus = null;
        },

        /* ====================================================
           SAVE RESOURCE
        ==================================================== */

        handleSubmit(event) {
            event.preventDefault();

            const title =
                document.getElementById("fl-title").value.trim();

            const category =
                document.getElementById("fl-category").value;

            const urlValue =
                document.getElementById("fl-url").value.trim();

            if (!title) {
                this.notify(
                    "Please enter a resource title.",
                    "error"
                );

                return;
            }

            if (!CATEGORIES.includes(category)) {
                this.notify(
                    "Please select a valid category.",
                    "error"
                );

                return;
            }

            if (
                urlValue &&
                !this.isSafeExternalURL(urlValue)
            ) {
                this.notify(
                    "Please enter a valid HTTP or HTTPS link.",
                    "error"
                );

                return;
            }

            const subjectId =
                document.getElementById("fl-subject").value;

            const existing = this.items.find(
                item => item.id === this.editingId
            );

            if (this.editingId && !existing) {
                this.notify(
                    "This resource could not be found.",
                    "error"
                );

                return;
            }

            const now = new Date().toISOString();

            const updatedItem = {
                id: existing
                    ? existing.id
                    : this.createId(),

                title,

                category,

                subjectId,

                subjectName: this.getSubjectName(subjectId),

                author:
                    document.getElementById("fl-author")
                        .value.trim(),

                url: urlValue,

                description:
                    document.getElementById("fl-description")
                        .value.trim(),

                tags:
                    document.getElementById("fl-tags")
                        .value
                        .split(",")
                        .map(tag => tag.trim())
                        .filter(Boolean),

                favorite: existing
                    ? existing.favorite === true
                    : false,

                createdAt:
                    existing?.createdAt || now,

                updatedAt: now
            };

            const previousItems = [...this.items];

            if (existing) {
                this.items = this.items.map(item =>
                    item.id === existing.id
                        ? updatedItem
                        : item
                );

            } else {
                this.items = [
                    updatedItem,
                    ...this.items
                ];
            }

            if (!this.saveData()) {
                this.items = previousItems;

                this.notify(
                    "Unable to save resource. Please try again.",
                    "error"
                );

                return;
            }

            const wasEditing = Boolean(existing);

            this.closeForm();
            this.render();

            this.notify(
                wasEditing
                    ? "Resource updated successfully."
                    : "Resource added successfully.",
                "success"
            );
        },

        /* ====================================================
           FAVOURITES
        ==================================================== */

        toggleFavorite(id) {
            const index = this.items.findIndex(
                item => String(item.id) === String(id)
            );

            if (index === -1) {
                return;
            }

            const previousItems = [...this.items];

            this.items[index] = {
                ...this.items[index],
                favorite: !this.items[index].favorite,
                updatedAt: new Date().toISOString()
            };

            if (!this.saveData()) {
                this.items = previousItems;

                this.notify(
                    "Unable to update favourite.",
                    "error"
                );

                return;
            }

            this.render();
        },

        /* ====================================================
           EDIT AND DELETE
        ==================================================== */

        editItem(id) {
            const item = this.items.find(
                resource => String(resource.id) === String(id)
            );

            if (item) {
                this.openForm(item);
            }
        },

        deleteItem(id) {
            const item = this.items.find(
                resource => String(resource.id) === String(id)
            );

            if (!item) {
                return;
            }

            const confirmed = window.confirm(
                `Delete "${item.title}" from your library?`
            );

            if (!confirmed) {
                return;
            }

            const previousItems = [...this.items];

            this.items = this.items.filter(
                resource => String(resource.id) !== String(id)
            );

            if (!this.saveData()) {
                this.items = previousItems;

                this.notify(
                    "Unable to delete resource.",
                    "error"
                );

                return;
            }

            this.render();

            this.notify(
                "Resource deleted successfully.",
                "success"
            );
        },

        /* ====================================================
           RESOURCE DETAILS
        ==================================================== */

        showDetails(id) {
            const item = this.items.find(
                resource => String(resource.id) === String(id)
            );

            if (!item) {
                return;
            }

            const modal =
                document.getElementById("fl-details-modal");

            const content =
                document.getElementById("fl-detail-content");

            if (!modal || !content) {
                return;
            }

            this.previousFocus = document.activeElement;

            document.getElementById(
                "fl-detail-title"
            ).textContent = item.title;

            const safeLink =
                this.isSafeExternalURL(item.url);

            const tags = Array.isArray(item.tags)
                ? item.tags.join(", ")
                : item.tags || "No tags";

            content.innerHTML = `
                <div class="fl-detail-body">

                    <div>
                        <span class="fl-detail-label">
                            Category
                        </span>

                        <p>
                            ${this.escapeHTML(item.category)}
                        </p>
                    </div>

                    <div>
                        <span class="fl-detail-label">
                            Subject
                        </span>

                        <p>
                            ${this.escapeHTML(
                                this.getSubjectName(item.subjectId)
                            )}
                        </p>
                    </div>

                    <div>
                        <span class="fl-detail-label">
                            Author / Creator
                        </span>

                        <p>
                            ${this.escapeHTML(
                                item.author || "Not specified"
                            )}
                        </p>
                    </div>

                    <div>
                        <span class="fl-detail-label">
                            Description
                        </span>

                        <p>
                            ${this.escapeHTML(
                                item.description ||
                                "No description added."
                            )}
                        </p>
                    </div>

                    <div>
                        <span class="fl-detail-label">
                            Tags
                        </span>

                        <p>
                            ${this.escapeHTML(tags)}
                        </p>
                    </div>

                    <div>
                        <span class="fl-detail-label">
                            Date Added
                        </span>

                        <p>
                            ${this.escapeHTML(
                                this.formatDate(item.createdAt)
                            )}
                        </p>
                    </div>

                    ${safeLink ? `
                        <a
                            class="fl-detail-link"
                            href="${this.escapeHTML(item.url)}"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Open Resource ↗
                        </a>
                    ` : `
                        <p>
                            No external link is available.
                        </p>
                    `}

                </div>
            `;

            modal.hidden = false;
            document.body.style.overflow = "hidden";
        },

        /* ====================================================
           RENDERING
        ==================================================== */

        renderStats() {
            const stats = this.getStats();

            const elements = {
                "fl-stat-total": stats.total,
                "fl-stat-favourites": stats.favourites,
                "fl-stat-books": stats.books,
                "fl-stat-pdfs": stats.pdfs
            };

            Object.entries(elements).forEach(
                ([id, value]) => {
                    const element =
                        document.getElementById(id);

                    if (element) {
                        element.textContent = value;
                    }
                }
            );
        },

        render() {
            this.renderStats();

            const grid =
                document.getElementById("fl-grid");

            if (!grid) {
                return;
            }

            const items = this.getFilteredItems();

            const count =
                document.getElementById("fl-result-count");

            if (count) {
                count.textContent =
                    `${items.length} ${
                        items.length === 1 ? "item" : "items"
                    }`;
            }

            if (!items.length) {
                grid.innerHTML = `
                    <div class="fl-empty">
                        <div style="font-size:35px;margin-bottom:10px;">
                            📚
                        </div>

                        <strong>No resources found</strong>

                        Add your first resource or change
                        your search and filters.
                    </div>
                `;

                return;
            }

            grid.innerHTML = items.map(item => `
                <article class="fl-card">

                    <div class="fl-card-top">

                        <div class="fl-card-icon">
                            ${this.getCategoryIcon(item.category)}
                        </div>

                        <div class="fl-card-actions">

                            <button
                                type="button"
                                class="fl-icon-btn ${
                                    item.favorite ? "favorite" : ""
                                }"
                                data-action="favorite"
                                data-id="${this.escapeHTML(item.id)}"
                                aria-label="${
                                    item.favorite
                                        ? "Remove favourite"
                                        : "Add favourite"
                                }"
                                aria-pressed="${Boolean(item.favorite)}"
                                title="Favourite"
                            >
                                ${item.favorite ? "★" : "☆"}
                            </button>

                            <button
                                type="button"
                                class="fl-icon-btn"
                                data-action="edit"
                                data-id="${this.escapeHTML(item.id)}"
                                aria-label="Edit resource"
                                title="Edit"
                            >
                                ✎
                            </button>

                            <button
                                type="button"
                                class="fl-icon-btn"
                                data-action="delete"
                                data-id="${this.escapeHTML(item.id)}"
                                aria-label="Delete resource"
                                title="Delete"
                            >
                                ×
                            </button>

                        </div>

                    </div>

                    <h4>
                        ${this.escapeHTML(item.title)}
                    </h4>

                    <p class="fl-card-description">
                        ${this.escapeHTML(
                            item.description ||
                            "No description available."
                        )}
                    </p>

                    <div class="fl-card-meta">

                        <span class="fl-tag">
                            ${this.escapeHTML(item.category)}
                        </span>

                        <span class="fl-tag">
                            ${this.escapeHTML(
                                this.getSubjectName(item.subjectId)
                            )}
                        </span>

                    </div>

                    <div class="fl-card-bottom">

                        <span>
                            ${
                                item.favorite
                                    ? "⭐ Favourite"
                                    : "Saved Resource"
                            }
                        </span>

                        <button
                            type="button"
                            data-action="details"
                            data-id="${this.escapeHTML(item.id)}"
                        >
                            View Details →
                        </button>

                    </div>

                </article>
            `).join("");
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
           EVENT HANDLING
        ==================================================== */

        bindEvents() {
            const container =
                document.getElementById("library-container");

            if (
                !container ||
                container.dataset.eventsBound === "true"
            ) {
                return;
            }

            container.dataset.eventsBound = "true";

            document.getElementById("fl-add")
                ?.addEventListener("click", () => {
                    this.openForm();
                });

            document.getElementById("fl-form")
                ?.addEventListener("submit", event => {
                    this.handleSubmit(event);
                });

            document.getElementById("fl-search")
                ?.addEventListener("input", event => {
                    this.searchQuery =
                        event.target.value.trim();

                    this.render();
                });

            document.getElementById("fl-sort")
                ?.addEventListener("change", event => {
                    this.activeSort = event.target.value;
                    this.render();
                });

            container.addEventListener("click", event => {
                const target = event.target;

                if (!(target instanceof Element)) {
                    return;
                }

                if (target.closest("[data-close-modal]")) {
                    this.closeForm();
                    return;
                }

                if (target.closest("[data-close-details]")) {
                    this.closeDetails();
                    return;
                }

                const filterButton =
                    target.closest("[data-filter]");

                if (filterButton) {
                    this.activeFilter =
                        filterButton.dataset.filter;

                    container.querySelectorAll("[data-filter]")
                        .forEach(button => {
                            const active =
                                button === filterButton;

                            button.classList.toggle(
                                "active",
                                active
                            );

                            button.setAttribute(
                                "aria-pressed",
                                String(active)
                            );
                        });

                    this.render();
                    return;
                }

                const actionButton =
                    target.closest("[data-action]");

                if (!actionButton) {
                    return;
                }

                const id = actionButton.dataset.id;

                switch (actionButton.dataset.action) {
                    case "favorite":
                        this.toggleFavorite(id);
                        break;

                    case "edit":
                        this.openForm(
                            this.items.find(
                                item => String(item.id) === String(id)
                            )
                        );
                        break;

                    case "delete":
                        this.deleteItem(id);
                        break;

                    case "details":
                        this.showDetails(id);
                        break;
                }
            });

            document.addEventListener("keydown", event => {
                if (event.key !== "Escape") {
                    return;
                }

                const formModal =
                    document.getElementById("fl-modal");

                const detailsModal =
                    document.getElementById("fl-details-modal");

                if (formModal && !formModal.hidden) {
                    this.closeForm();

                } else if (
                    detailsModal &&
                    !detailsModal.hidden
                ) {
                    this.closeDetails();
                }
            });
        },

        /* ====================================================
           REFRESH
        ==================================================== */

        refresh() {
            if (!this.initialized) {
                return this.init();
            }

            this.loadData();

            this.populateSubjects(
                document.getElementById("fl-subject")?.value || ""
            );

            this.render();

            return true;
        }
    };

    window.FocuslyLibrary = Library;

    /* ========================================================
       STARTUP
    ======================================================== */

    function initializeLibrary() {
        if (Library.init()) {
            return;
        }

        let attempts = 0;

        const retry = window.setInterval(() => {
            attempts++;

            if (
                Library.init() ||
                attempts >= 10
            ) {
                window.clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeLibrary,
            { once: true }
        );

    } else {
        initializeLibrary();
    }

    /* ========================================================
       PAGE REFRESH
    ======================================================== */

    document.addEventListener(
        "focusly:page-changed",
        event => {
            if (
                event.detail &&
                event.detail.page === "library"
            ) {
                Library.refresh();
            }
        }
    );

})(window, document);