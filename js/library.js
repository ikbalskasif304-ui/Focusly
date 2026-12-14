/* ============================================================
   FOCUSLY — DIGITAL LIBRARY
   File: js/library.js
   Storage: FocuslyStorage (LocalStorage)
   ============================================================ */

(function () {
    "use strict";

    const FocuslyLibrary = {

        initialized: false,

        items: [],
        subjects: [],

        activeFilter: "all",
        searchQuery: "",
        activeSort: "newest",

        editingId: null,

        categories: [
            "Books",
            "PDF References",
            "Websites",
            "Study Notes",
            "Videos",
            "Other"
        ],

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
            const items = FocuslyStorage.get("library");
            const subjects = FocuslyStorage.get("subjects");

            this.items = Array.isArray(items) ? items : [];
            this.subjects = Array.isArray(subjects) ? subjects : [];
        },

        saveData() {
            const result = FocuslyStorage.set(
                "library",
                this.items
            );

            if (result === false) {
                this.notify("Unable to save library item.", "error");
                return false;
            }

            return true;
        },

        createId() {
            return "library_" +
                Date.now().toString(36) +
                Math.random().toString(36).slice(2, 8);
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

        getSubjectName(subjectId) {
            const subject = this.subjects.find(
                item => item.id === subjectId
            );

            return subject ? subject.name : "General";
        },

        getCategoryIcon(category) {
            const icons = {
                "Books": "📚",
                "PDF References": "📄",
                "Websites": "🌐",
                "Study Notes": "📝",
                "Videos": "🎬",
                "Other": "📁"
            };

            return icons[category] || "📁";
        },

        getFilteredItems() {
            let items = [...this.items];

            if (this.activeFilter === "favourites") {
                items = items.filter(item => item.favorite === true);
            } else if (this.activeFilter !== "all") {
                items = items.filter(
                    item => item.category === this.activeFilter
                );
            }

            if (this.searchQuery) {
                const query = this.searchQuery.toLowerCase();

                items = items.filter(item => {
                    const searchable = [
                        item.title,
                        item.description,
                        item.category,
                        item.author,
                        item.subjectName,
                        item.url,
                        item.tags
                    ].join(" ").toLowerCase();

                    return searchable.includes(query);
                });
            }

            items.sort((a, b) => {
                if (this.activeSort === "oldest") {
                    return new Date(a.createdAt) - new Date(b.createdAt);
                }

                if (this.activeSort === "alphabetical") {
                    return String(a.title).localeCompare(String(b.title));
                }

                if (this.activeSort === "favourites") {
                    return Number(b.favorite) - Number(a.favorite);
                }

                return new Date(b.createdAt) - new Date(a.createdAt);
            });

            return items;
        },

        getStats() {
            return {
                total: this.items.length,
                favourites: this.items.filter(item => item.favorite).length,
                books: this.items.filter(item => item.category === "Books").length,
                pdfs: this.items.filter(item => item.category === "PDF References").length,
                websites: this.items.filter(item => item.category === "Websites").length
            };
        },

        createInterface() {
            const page = document.getElementById("page-library");

            if (!page) return;

            let container = document.getElementById("library-container");

            if (!container) {
                container = document.createElement("div");
                container.id = "library-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fl-wrapper">

                    <header class="fl-header">
                        <div>
                            <span class="fl-eyebrow">YOUR PERSONAL KNOWLEDGE SPACE</span>
                            <h2>Digital Library</h2>
                            <p>Keep your learning resources organized in one place.</p>
                        </div>

                        <button class="fl-primary-btn" id="fl-add">
                            <span>＋</span> Add Resource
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
                                placeholder="Search books, notes, websites..."
                                aria-label="Search library"
                            >
                        </div>

                        <select id="fl-sort" aria-label="Sort library">
                            <option value="newest">Recently Added</option>
                            <option value="oldest">Oldest First</option>
                            <option value="alphabetical">Alphabetical</option>
                            <option value="favourites">Favourites First</option>
                        </select>

                    </div>

                    <div class="fl-category-bar" id="fl-categories">

                        <button class="active" data-filter="all">All Resources</button>
                        <button data-filter="favourites">⭐ Favourites</button>
                        <button data-filter="Books">📚 Books</button>
                        <button data-filter="PDF References">📄 PDFs</button>
                        <button data-filter="Websites">🌐 Websites</button>
                        <button data-filter="Study Notes">📝 Notes</button>
                        <button data-filter="Videos">🎬 Videos</button>
                        <button data-filter="Other">📁 Other</button>

                    </div>

                    <div class="fl-section-heading">
                        <div>
                            <span class="fl-eyebrow">YOUR COLLECTION</span>
                            <h3>Saved Resources</h3>
                        </div>

                        <span id="fl-result-count">0 items</span>
                    </div>

                    <div id="fl-grid" class="fl-grid"></div>

                    <div class="fl-storage-note">
                        <span>🔒</span>
                        Your library records are stored locally on this device.
                        External files remain in their original locations.
                    </div>

                    <div id="fl-modal" class="fl-modal" hidden>
                        <div class="fl-modal-backdrop" data-close-modal></div>

                        <div class="fl-modal-card" role="dialog" aria-modal="true"
                            aria-labelledby="fl-modal-title">

                            <div class="fl-modal-header">
                                <div>
                                    <span class="fl-eyebrow">RESOURCE MANAGER</span>
                                    <h3 id="fl-modal-title">Add Resource</h3>
                                </div>

                                <button type="button" data-close-modal
                                    class="fl-close-btn" aria-label="Close">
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
                                        <select id="fl-category" required>
                                            ${this.categories.map(category => `
                                                <option value="${this.escapeHTML(category)}">
                                                    ${this.escapeHTML(category)}
                                                </option>
                                            `).join("")}
                                        </select>
                                    </label>

                                    <label>
                                        Subject
                                        <select id="fl-subject">
                                            <option value="">General</option>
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
                                        placeholder="e.g. physics, chapter 2, exam"
                                    >
                                </label>

                                <div class="fl-form-actions">
                                    <button type="button"
                                        class="fl-secondary-btn"
                                        data-close-modal>
                                        Cancel
                                    </button>

                                    <button type="submit"
                                        class="fl-primary-btn">
                                        Save Resource
                                    </button>
                                </div>

                            </form>

                        </div>
                    </div>

                    <div id="fl-details-modal" class="fl-modal" hidden>
                        <div class="fl-modal-backdrop" data-close-details></div>

                        <div class="fl-modal-card" role="dialog" aria-modal="true">

                            <div class="fl-modal-header">
                                <div>
                                    <span class="fl-eyebrow">RESOURCE DETAILS</span>
                                    <h3 id="fl-detail-title">Resource</h3>
                                </div>

                                <button type="button" class="fl-close-btn"
                                    data-close-details aria-label="Close">
                                    ×
                                </button>
                            </div>

                            <div id="fl-detail-content"></div>

                        </div>
                    </div>

                </section>
            `;

            this.injectStyles();
        },

        injectStyles() {
            if (document.getElementById("focusly-library-styles")) {
                return;
            }

            const style = document.createElement("style");

            style.id = "focusly-library-styles";

            style.textContent = `
                .fl-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .fl-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 15px;
                    margin-bottom: 20px;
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
                }

                .fl-header p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                    line-height: 1.5;
                }

                .fl-primary-btn,
                .fl-secondary-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 7px;
                    padding: 11px 15px;
                    border: 0;
                    border-radius: 10px;
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                }

                .fl-primary-btn {
                    background: #5146e5;
                    color: #fff;
                }

                .fl-secondary-btn {
                    border: 1px solid var(--border-color, #e7e9f1);
                    background: transparent;
                    color: inherit;
                }

                .fl-stats {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                    margin-bottom: 18px;
                }

                .fl-stat-card {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 16px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 13px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fl-stat-card > span {
                    display: grid;
                    place-items: center;
                    width: 39px;
                    height: 39px;
                    flex-shrink: 0;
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
                    padding: 12px 0;
                    border: 0;
                    outline: none;
                    background: transparent;
                    color: inherit;
                    font: inherit;
                    font-size: 11px;
                }

                .fl-toolbar select {
                    max-width: 175px;
                    padding: 10px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    background: var(--card-bg, #fff);
                    color: inherit;
                    font-size: 10px;
                }

                .fl-category-bar {
                    display: flex;
                    gap: 8px;
                    overflow-x: auto;
                    padding: 3px 0 12px;
                    scrollbar-width: thin;
                }

                .fl-category-bar button {
                    flex-shrink: 0;
                    padding: 9px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    background: var(--card-bg, #fff);
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    cursor: pointer;
                }

                .fl-category-bar button.active {
                    border-color: #5146e5;
                    background: #5146e5;
                    color: #fff;
                }

                .fl-section-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 10px;
                    margin: 15px 0;
                }

                .fl-section-heading h3 {
                    margin: 0;
                    font-size: 17px;
                }

                .fl-section-heading > span {
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fl-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 13px;
                }

                .fl-card {
                    min-width: 0;
                    padding: 15px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                    transition: transform .2s ease, box-shadow .2s ease;
                }

                .fl-card:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 20px rgba(35, 40, 70, .07);
                }

                .fl-card-top {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 10px;
                    margin-bottom: 13px;
                }

                .fl-card-icon {
                    display: grid;
                    place-items: center;
                    width: 43px;
                    height: 43px;
                    border-radius: 12px;
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 22px;
                }

                .fl-card-actions {
                    display: flex;
                    gap: 5px;
                }

                .fl-icon-btn {
                    display: grid;
                    place-items: center;
                    width: 30px;
                    height: 30px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 8px;
                    background: transparent;
                    color: inherit;
                    cursor: pointer;
                }

                .fl-icon-btn.favorite {
                    color: #e4a11b;
                }

                .fl-card h4 {
                    margin: 0 0 7px;
                    font-size: 13px;
                    overflow-wrap: anywhere;
                }

                .fl-card-description {
                    min-height: 36px;
                    margin: 0 0 12px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    line-height: 1.6;
                    overflow-wrap: anywhere;
                }

                .fl-card-meta {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 6px;
                    margin-bottom: 12px;
                }

                .fl-tag {
                    padding: 5px 7px;
                    border-radius: 6px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                }

                .fl-card-bottom {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 8px;
                    padding-top: 11px;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fl-card-bottom span {
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                }

                .fl-card-bottom button {
                    padding: 7px 10px;
                    border: 0;
                    border-radius: 7px;
                    background: #5146e5;
                    color: #fff;
                    font-size: 9px;
                    cursor: pointer;
                }

                .fl-empty {
                    grid-column: 1 / -1;
                    padding: 40px 20px;
                    border: 1px dashed var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 12px;
                    line-height: 1.7;
                }

                .fl-storage-note {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    padding: 20px 10px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    line-height: 1.5;
                    text-align: center;
                }

                .fl-modal[hidden] {
                    display: none;
                }

                .fl-modal {
                    position: fixed;
                    inset: 0;
                    z-index: 10000;
                    display: grid;
                    place-items: center;
                    padding: 15px;
                }

                .fl-modal-backdrop {
                    position: absolute;
                    inset: 0;
                    background: rgba(15, 20, 35, .55);
                }

                .fl-modal-card {
                    position: relative;
                    z-index: 1;
                    width: min(520px, 100%);
                    max-height: 90vh;
                    overflow-y: auto;
                    padding: 20px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 16px;
                    background: var(--card-bg, #fff);
                    color: var(--text-primary, #243047);
                }

                .fl-modal-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    gap: 12px;
                    margin-bottom: 18px;
                }

                .fl-modal-header h3 {
                    margin: 0;
                    font-size: 19px;
                }

                .fl-close-btn {
                    width: 32px;
                    height: 32px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: transparent;
                    color: inherit;
                    font-size: 20px;
                    cursor: pointer;
                }

                .fl-modal-card form {
                    display: grid;
                    gap: 13px;
                }

                .fl-modal-card label {
                    display: grid;
                    gap: 7px;
                    font-size: 10px;
                    font-weight: 700;
                }

                .fl-modal-card input,
                .fl-modal-card select,
                .fl-modal-card textarea {
                    width: 100%;
                    min-width: 0;
                    padding: 11px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    outline: none;
                    background: var(--bg-secondary, #f5f6fa);
                    color: inherit;
                    font: inherit;
                    font-size: 11px;
                    box-sizing: border-box;
                }

                .fl-modal-card input:focus,
                .fl-modal-card select:focus,
                .fl-modal-card textarea:focus {
                    border-color: #6558df;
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
                    gap: 8px;
                    margin-top: 5px;
                }

                .fl-detail-body {
                    display: grid;
                    gap: 12px;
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
                    font-weight: 700;
                    text-transform: uppercase;
                }

                .fl-detail-link {
                    display: inline-block;
                    width: fit-content;
                    max-width: 100%;
                    padding: 10px 13px;
                    border-radius: 9px;
                    background: #5146e5;
                    color: #fff;
                    font-size: 11px;
                    text-decoration: none;
                    overflow-wrap: anywhere;
                }

                @media (max-width: 900px) {
                    .fl-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .fl-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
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
                        max-width: none;
                    }

                    .fl-grid {
                        grid-template-columns: 1fr;
                    }

                    .fl-form-row {
                        grid-template-columns: 1fr;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .fl-card {
                        transition: none;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        openForm(item = null) {
            this.editingId = item ? item.id : null;

            const modal = document.getElementById("fl-modal");
            const form = document.getElementById("fl-form");

            form.reset();

            document.getElementById("fl-modal-title").textContent =
                item ? "Edit Resource" : "Add Resource";

            document.getElementById("fl-title").value =
                item?.title || "";

            document.getElementById("fl-category").value =
                item?.category || "Books";

            document.getElementById("fl-subject").value =
                item?.subjectId || "";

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

            document.getElementById("fl-title").focus();
        },

        closeForm() {
            document.getElementById("fl-modal").hidden = true;
            this.editingId = null;
        },

        isSafeExternalURL(value) {
            if (!value) return false;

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

        handleSubmit(event) {
            event.preventDefault();

            const title = document.getElementById("fl-title").value.trim();

            if (!title) {
                this.notify("Please enter a resource title.", "error");
                return;
            }

            const urlValue = document.getElementById("fl-url").value.trim();

            if (urlValue && !this.isSafeExternalURL(urlValue)) {
                this.notify("Please enter a valid HTTP or HTTPS link.", "error");
                return;
            }

            const subjectId =
                document.getElementById("fl-subject").value;

            const existing = this.items.find(
                item => item.id === this.editingId
            );

            const item = {
                id: this.editingId || this.createId(),
                title,
                category: document.getElementById("fl-category").value,
                subjectId,
                subjectName: this.getSubjectName(subjectId),
                author: document.getElementById("fl-author").value.trim(),
                url: urlValue,
                description: document.getElementById("fl-description").value.trim(),
                tags: document.getElementById("fl-tags").value
                    .split(",")
                    .map(tag => tag.trim())
                    .filter(Boolean),
                favorite: existing ? existing.favorite === true : false,
                createdAt: existing?.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            if (existing) {
                this.items = this.items.map(oldItem =>
                    oldItem.id === existing.id ? item : oldItem
                );
            } else {
                this.items.unshift(item);
            }

            if (!this.saveData()) return;

            this.closeForm();
            this.render();
            this.notify(
                existing ? "Resource updated successfully." : "Resource added successfully.",
                "success"
            );
        },

        toggleFavorite(id) {
            const item = this.items.find(resource => resource.id === id);

            if (!item) return;

            item.favorite = !item.favorite;

            if (this.saveData()) {
                this.render();
            }
        },

        editItem(id) {
            const item = this.items.find(resource => resource.id === id);

            if (item) this.openForm(item);
        },

        deleteItem(id) {
            const item = this.items.find(resource => resource.id === id);

            if (!item) return;

            const confirmed = window.confirm(
                `Delete "${item.title}" from your library?`
            );

            if (!confirmed) return;

            this.items = this.items.filter(resource => resource.id !== id);

            if (this.saveData()) {
                this.render();
                this.notify("Resource deleted.", "success");
            }
        },

        showDetails(id) {
            const item = this.items.find(resource => resource.id === id);

            if (!item) return;

            document.getElementById("fl-detail-title").textContent =
                item.title;

            const content = document.getElementById("fl-detail-content");

            const safeLink = this.isSafeExternalURL(item.url);

            content.innerHTML = `
                <div class="fl-detail-body">

                    <div>
                        <span class="fl-detail-label">Category</span>
                        <p>${this.escapeHTML(item.category)}</p>
                    </div>

                    <div>
                        <span class="fl-detail-label">Subject</span>
                        <p>${this.escapeHTML(item.subjectName || "General")}</p>
                    </div>

                    <div>
                        <span class="fl-detail-label">Author / Creator</span>
                        <p>${this.escapeHTML(item.author || "Not specified")}</p>
                    </div>

                    <div>
                        <span class="fl-detail-label">Description</span>
                        <p>${this.escapeHTML(item.description || "No description added.")}</p>
                    </div>

                    <div>
                        <span class="fl-detail-label">Tags</span>
                        <p>${this.escapeHTML(
                            Array.isArray(item.tags)
                                ? item.tags.join(", ")
                                : item.tags || "No tags"
                        )}</p>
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
                        <p>No external link is available for this resource.</p>
                    `}

                </div>
            `;

            document.getElementById("fl-details-modal").hidden = false;
        },

        closeDetails() {
            document.getElementById("fl-details-modal").hidden = true;
        },

        renderStats() {
            const stats = this.getStats();

            document.getElementById("fl-stat-total").textContent = stats.total;
            document.getElementById("fl-stat-favourites").textContent = stats.favourites;
            document.getElementById("fl-stat-books").textContent = stats.books;
            document.getElementById("fl-stat-pdfs").textContent = stats.pdfs;
        },

        render() {
            this.renderStats();

            const grid = document.getElementById("fl-grid");

            if (!grid) return;

            const items = this.getFilteredItems();

            document.getElementById("fl-result-count").textContent =
                `${items.length} ${items.length === 1 ? "item" : "items"}`;

            if (!items.length) {
                grid.innerHTML = `
                    <div class="fl-empty">
                        <div style="font-size:35px;margin-bottom:10px;">📚</div>
                        <strong>No resources found</strong>
                        <br>
                        Add your first resource or change your search/filter.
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
                                class="fl-icon-btn ${item.favorite ? "favorite" : ""}"
                                data-action="favorite"
                                data-id="${this.escapeHTML(item.id)}"
                                aria-label="Toggle favourite"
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

                    <h4>${this.escapeHTML(item.title)}</h4>

                    <p class="fl-card-description">
                        ${this.escapeHTML(item.description || "No description available.")}
                    </p>

                    <div class="fl-card-meta">
                        <span class="fl-tag">
                            ${this.escapeHTML(item.category)}
                        </span>

                        <span class="fl-tag">
                            ${this.escapeHTML(item.subjectName || "General")}
                        </span>
                    </div>

                    <div class="fl-card-bottom">

                        <span>
                            ${item.favorite ? "⭐ Favourite" : "Saved Resource"}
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

        notify(message, type = "info") {
            if (window.FocuslyApp?.showToast) {
                FocuslyApp.showToast(message, type);
                return;
            }

            if (type === "error") {
                console.error(message);
            } else {
                console.log(message);
            }
        },

        bindEvents() {
            const container = document.getElementById("library-container");

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            document.getElementById("fl-add").addEventListener(
                "click",
                () => this.openForm()
            );

            document.getElementById("fl-form").addEventListener(
                "submit",
                event => this.handleSubmit(event)
            );

            document.getElementById("fl-search").addEventListener(
                "input",
                event => {
                    this.searchQuery = event.target.value.trim();
                    this.render();
                }
            );

            document.getElementById("fl-sort").addEventListener(
                "change",
                event => {
                    this.activeSort = event.target.value;
                    this.render();
                }
            );

            container.addEventListener("click", event => {

                if (event.target.closest("[data-close-modal]")) {
                    this.closeForm();
                    return;
                }

                if (event.target.closest("[data-close-details]")) {
                    this.closeDetails();
                    return;
                }

                const filterButton = event.target.closest("[data-filter]");

                if (filterButton) {
                    this.activeFilter = filterButton.dataset.filter;

                    container.querySelectorAll("[data-filter]")
                        .forEach(button => {
                            button.classList.toggle(
                                "active",
                                button === filterButton
                            );
                        });

                    this.render();
                    return;
                }

                const actionButton = event.target.closest("[data-action]");

                if (!actionButton) return;

                const id = actionButton.dataset.id;

                switch (actionButton.dataset.action) {
                    case "favorite":
                        this.toggleFavorite(id);
                        break;

                    case "edit":
                        this.editItem(id);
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
                if (event.key === "Escape") {
                    this.closeForm();
                    this.closeDetails();
                }
            });
        },

        refresh() {
            this.loadData();

            const subjectSelect = document.getElementById("fl-subject");

            if (subjectSelect) {
                const currentValue = subjectSelect.value;

                subjectSelect.innerHTML = `
                    <option value="">General</option>
                    ${this.subjects.map(subject => `
                        <option value="${this.escapeHTML(subject.id)}">
                            ${this.escapeHTML(subject.name)}
                        </option>
                    `).join("")}
                `;

                subjectSelect.value = currentValue;
            }

            this.render();
        }
    };

    window.FocuslyLibrary = FocuslyLibrary;

    function initializeLibrary() {
        if (FocuslyLibrary.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (
                FocuslyLibrary.init() ||
                attempts >= 10
            ) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeLibrary
        );
    } else {
        initializeLibrary();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (
            event.detail &&
            event.detail.page === "library"
        ) {
            FocuslyLibrary.refresh();
        }
    });

})();