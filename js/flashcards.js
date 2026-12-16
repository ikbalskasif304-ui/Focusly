/* ============================================================
   FOCUSLY — FLASHCARDS CENTER
   Version: 6.0.0
   Storage key: flashcards
   Features: Flashcards, Search, Filters, Spaced Repetition
   ============================================================ */

(function (window, document) {
    "use strict";

    const STORAGE_KEY = "flashcards";
    const STYLE_ID = "focusly-flashcards-styles";

    const state = {
        cards: [],
        studyCards: [],
        currentIndex: 0,
        isFlipped: false,
        mode: "all",
        search: "",
        subject: "all",
        editingId: null,
        initialized: false,
        previousFocus: null,
        previousBodyOverflow: ""
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const uid = () =>
        "fc_" + Date.now().toString(36) +
        "_" + Math.random().toString(36).slice(2, 10);

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function today() {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        return date;
    }

    function dateKey(date) {
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function parseDate(value) {
        if (!value) return null;

        if (typeof value === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(value)) {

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

        const date = new Date(value);

        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatDate(value) {
        const date = parseDate(value);

        if (!date) return "Not scheduled";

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

    function emitUpdate(action) {
        const detail = {
            source: "flashcards",
            action,
            total: state.cards.length,
            due: getDueCards().length,
            timestamp: Date.now()
        };

        [
            "focusly:flashcards-updated",
            "focusly:data-changed"
        ].forEach(name => {
            document.dispatchEvent(
                new CustomEvent(name, { detail })
            );
        });
    }

    /* ============================================================
       STORAGE
    ============================================================ */

    function storage() {
        return window.FocuslyStorage;
    }

    function normalizeCard(card) {
        if (!card || typeof card !== "object") return null;

        const front = String(card.front || "").trim();
        const back = String(card.back || "").trim();

        if (!front || !back) return null;

        const interval = Number(card.interval);
        const ease = Number(card.ease);

        return {
            ...card,
            id: String(card.id || uid()),
            front: front.slice(0, 2000),
            back: back.slice(0, 4000),
            subjectId: card.subjectId == null
                ? ""
                : String(card.subjectId),
            category: String(card.category || "").slice(0, 100),
            createdAt: card.createdAt || new Date().toISOString(),
            updatedAt: card.updatedAt || null,
            lastReviewed: card.lastReviewed || null,
            nextReview: card.nextReview || null,
            reviewCount: Math.max(
                0,
                Number(card.reviewCount) || 0
            ),
            interval: Number.isFinite(interval)
                ? Math.max(0, interval)
                : 0,
            ease: Number.isFinite(ease)
                ? Math.max(1.3, Math.min(3.5, ease))
                : 2.5
        };
    }

    function loadCards() {
        try {
            if (!storage()) return false;

            const saved = storage().get(STORAGE_KEY);

            state.cards = Array.isArray(saved)
                ? saved.map(normalizeCard).filter(Boolean)
                : [];

            return true;

        } catch (error) {
            console.error("[Flashcards] Load failed:", error);
            state.cards = [];
            return false;
        }
    }

    function saveCards() {
        try {
            if (!storage()) {
                notify("Storage is unavailable.", "error");
                return false;
            }

            const result = storage().set(
                STORAGE_KEY,
                state.cards
            );

            return result !== false;

        } catch (error) {
            console.error("[Flashcards] Save failed:", error);
            notify("Unable to save flashcards.", "error");
            return false;
        }
    }

    /* ============================================================
       SUBJECTS
    ============================================================ */

    function getSubjects() {
        try {
            const subjects = storage()?.get("subjects");

            return Array.isArray(subjects)
                ? subjects.filter(item =>
                    item && item.id !== undefined
                )
                : [];

        } catch (error) {
            console.error("[Flashcards] Subject load failed:", error);
            return [];
        }
    }

    function getSubjectName(id) {
        if (!id) return "General";

        const subject = getSubjects().find(item =>
            String(item.id) === String(id)
        );

        return subject?.name || "General";
    }

    function subjectOptions(selected = "") {
        return getSubjects().map(subject => `
            <option
                value="${escapeHTML(subject.id)}"
                ${String(subject.id) === String(selected)
                    ? "selected"
                    : ""}
            >
                ${escapeHTML(subject.name || "Untitled Subject")}
            </option>
        `).join("");
    }

    function refreshSubjectOptions() {
        const filter = $("#ffc-subject-filter");
        const select = $("#ffc-subject");

        if (filter) {
            const current = state.subject;

            filter.innerHTML = `
                <option value="all">All Subjects</option>
                ${subjectOptions()}
            `;

            filter.value = current;

            if (filter.value !== current) {
                state.subject = "all";
                filter.value = "all";
            }
        }

        if (select) {
            const current = select.value;

            select.innerHTML = `
                <option value="">General</option>
                ${subjectOptions()}
            `;

            select.value = current;
        }
    }

    /* ============================================================
       REVIEW SYSTEM
    ============================================================ */

    function isDue(card) {
        if (!card.nextReview) return true;

        const due = parseDate(card.nextReview);

        if (!due) return true;

        due.setHours(0, 0, 0, 0);

        return due <= today();
    }

    function getDueCards() {
        return state.cards.filter(isDue);
    }

    function getNewCards() {
        return state.cards.filter(card =>
            !card.lastReviewed
        );
    }

    function getReviewedCards() {
        return state.cards.filter(card =>
            Boolean(card.lastReviewed)
        );
    }

    function getFilteredCards() {
        let result = [...state.cards];

        if (state.mode === "due") {
            result = result.filter(isDue);

        } else if (state.mode === "new") {
            result = result.filter(card =>
                !card.lastReviewed
            );

        } else if (state.mode === "reviewed") {
            result = result.filter(card =>
                Boolean(card.lastReviewed)
            );
        }

        if (state.subject !== "all") {
            result = result.filter(card =>
                String(card.subjectId || "") ===
                String(state.subject)
            );
        }

        const query = state.search.trim().toLowerCase();

        if (query) {
            result = result.filter(card => {
                const searchable = [
                    card.front,
                    card.back,
                    card.category,
                    getSubjectName(card.subjectId)
                ].join(" ").toLowerCase();

                return searchable.includes(query);
            });
        }

        return result.sort((a, b) =>
            String(b.createdAt || "").localeCompare(
                String(a.createdAt || "")
            )
        );
    }

    function getStats() {
        const subjects = new Set(
            state.cards.map(card =>
                card.subjectId || "general"
            )
        );

        return {
            total: state.cards.length,
            due: getDueCards().length,
            fresh: getNewCards().length,
            reviewed: getReviewedCards().length,
            subjects: state.cards.length ? subjects.size : 0
        };
    }

    /* ============================================================
       INTERFACE
    ============================================================ */

    function createInterface() {
        const page = $("#page-flashcards");

        if (!page) return false;

        let container = $("#flashcards-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "flashcards-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <section class="focusly-fc">

                <header class="ffc-header">
                    <div>
                        <span class="ffc-eyebrow">
                            SMART LEARNING
                        </span>

                        <h2>Flashcards Center</h2>

                        <p>
                            Learn actively. Review regularly.
                            Remember longer.
                        </p>
                    </div>

                    <button
                        type="button"
                        class="ffc-primary"
                        data-action="add"
                    >
                        <span aria-hidden="true">＋</span>
                        Create Flashcard
                    </button>
                </header>

                <div class="ffc-stats">

                    <article class="ffc-stat">
                        <span class="ffc-stat-icon">🗂️</span>
                        <strong id="ffc-total">0</strong>
                        <small>Total Cards</small>
                    </article>

                    <article class="ffc-stat">
                        <span class="ffc-stat-icon">⏰</span>
                        <strong id="ffc-due">0</strong>
                        <small>Due Today</small>
                    </article>

                    <article class="ffc-stat">
                        <span class="ffc-stat-icon">✨</span>
                        <strong id="ffc-new">0</strong>
                        <small>New Cards</small>
                    </article>

                    <article class="ffc-stat">
                        <span class="ffc-stat-icon">🎯</span>
                        <strong id="ffc-reviewed">0</strong>
                        <small>Reviewed</small>
                    </article>

                </div>

                <section class="ffc-study-panel">

                    <div class="ffc-section-heading">
                        <div>
                            <span class="ffc-eyebrow">
                                DAILY PRACTICE
                            </span>

                            <h3>Study Session</h3>

                            <p>
                                Test your memory with active recall.
                            </p>
                        </div>

                        <button
                            type="button"
                            class="ffc-primary"
                            data-action="start-study"
                        >
                            ▶ Start Studying
                        </button>
                    </div>

                    <div id="ffc-study-area">
                        <div class="ffc-empty">
                            <div class="ffc-empty-icon">📚</div>
                            <h3>Ready to learn?</h3>
                            <p>
                                Start a session to practice your flashcards.
                            </p>
                        </div>
                    </div>

                </section>

                <section class="ffc-library">

                    <div class="ffc-section-heading">
                        <div>
                            <span class="ffc-eyebrow">
                                YOUR COLLECTION
                            </span>

                            <h3>My Flashcards</h3>

                            <p>
                                Create and organize your study material.
                            </p>
                        </div>
                    </div>

                    <div class="ffc-toolbar">

                        <input
                            id="ffc-search"
                            type="search"
                            placeholder="Search questions, answers or topics..."
                            aria-label="Search flashcards"
                        >

                        <select
                            id="ffc-subject-filter"
                            aria-label="Filter by subject"
                        >
                            <option value="all">All Subjects</option>
                            ${subjectOptions()}
                        </select>

                    </div>

                    <div
                        class="ffc-tabs"
                        role="group"
                        aria-label="Card filters"
                    >

                        <button
                            type="button"
                            class="ffc-tab active"
                            data-mode="all"
                            aria-pressed="true"
                        >
                            All Cards
                        </button>

                        <button
                            type="button"
                            class="ffc-tab"
                            data-mode="due"
                            aria-pressed="false"
                        >
                            Due Today
                        </button>

                        <button
                            type="button"
                            class="ffc-tab"
                            data-mode="new"
                            aria-pressed="false"
                        >
                            New Cards
                        </button>

                        <button
                            type="button"
                            class="ffc-tab"
                            data-mode="reviewed"
                            aria-pressed="false"
                        >
                            Reviewed
                        </button>

                    </div>

                    <div
                        id="ffc-card-list"
                        class="ffc-grid"
                        aria-live="polite"
                    ></div>

                </section>

                <div class="ffc-modal" id="ffc-modal" hidden>

                    <div
                        class="ffc-backdrop"
                        data-action="close-modal"
                    ></div>

                    <div
                        class="ffc-modal-box"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="ffc-modal-title"
                    >

                        <div class="ffc-modal-heading">
                            <div>
                                <span class="ffc-eyebrow">
                                    CARD DETAILS
                                </span>

                                <h3 id="ffc-modal-title">
                                    Create Flashcard
                                </h3>
                            </div>

                            <button
                                type="button"
                                class="ffc-close"
                                data-action="close-modal"
                                aria-label="Close dialog"
                            >
                                ×
                            </button>
                        </div>

                        <form id="ffc-form">

                            <label>
                                Question / Front *

                                <textarea
                                    id="ffc-front"
                                    maxlength="2000"
                                    required
                                    placeholder="Write your question..."
                                ></textarea>
                            </label>

                            <label>
                                Answer / Back *

                                <textarea
                                    id="ffc-back"
                                    maxlength="4000"
                                    required
                                    placeholder="Write the answer..."
                                ></textarea>
                            </label>

                            <label>
                                Subject

                                <select id="ffc-subject">
                                    <option value="">General</option>
                                    ${subjectOptions()}
                                </select>
                            </label>

                            <label>
                                Category / Topic

                                <input
                                    id="ffc-category"
                                    maxlength="100"
                                    placeholder="e.g. Biology, Algebra, History"
                                >
                            </label>

                            <div class="ffc-modal-actions">

                                <button
                                    type="button"
                                    class="ffc-secondary"
                                    data-action="close-modal"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    class="ffc-primary"
                                >
                                    Save Flashcard
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            </section>
        `;

        injectStyles();

        return true;
    }

    /* ============================================================
       STYLES
    ============================================================ */

    function injectStyles() {
        if ($("#" + STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `
            .focusly-fc {
                --ffc-primary: #5146e5;
                --ffc-accent: #19a995;
                --ffc-muted: var(--text-muted, #81899c);
                --ffc-border: var(--border-color, #e8e9f1);
                --ffc-card: var(--bg-card, var(--surface, #fff));
                --ffc-bg: var(--bg-secondary, #f5f6fa);

                color: var(--text-primary, #20243a);
                padding: 8px 0 35px;
            }

            .focusly-fc *,
            .focusly-fc *::before,
            .focusly-fc *::after {
                box-sizing: border-box;
            }

            .ffc-header,
            .ffc-section-heading {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
            }

            .ffc-header {
                margin-bottom: 22px;
            }

            .ffc-eyebrow {
                display: block;
                color: var(--ffc-primary);
                font-size: 10px;
                font-weight: 850;
                letter-spacing: 1.3px;
                margin-bottom: 7px;
            }

            .ffc-header h2 {
                margin: 0 0 7px;
                font-size: clamp(23px, 3vw, 30px);
                font-weight: 850;
                letter-spacing: -.6px;
            }

            .ffc-header p,
            .ffc-section-heading p {
                margin: 0;
                color: var(--ffc-muted);
                font-size: 12px;
                line-height: 1.6;
            }

            .ffc-primary,
            .ffc-secondary {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                min-height: 41px;
                padding: 10px 16px;
                border: 0;
                border-radius: 11px;
                font: inherit;
                font-size: 12px;
                font-weight: 750;
                cursor: pointer;
                transition:
                    transform .2s ease,
                    box-shadow .2s ease,
                    opacity .2s ease;
            }

            .ffc-primary {
                color: #fff;
                background: linear-gradient(135deg, #6659ed, #5146d5);
                box-shadow: 0 5px 14px rgba(81, 70, 229, .16);
            }

            .ffc-primary:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 20px rgba(81, 70, 229, .23);
            }

            .ffc-secondary {
                color: inherit;
                background: var(--ffc-bg);
                border: 1px solid var(--ffc-border);
            }

            .ffc-secondary:disabled {
                opacity: .45;
                cursor: not-allowed;
            }

            .focusly-fc button:focus-visible,
            .focusly-fc input:focus-visible,
            .focusly-fc select:focus-visible,
            .focusly-fc textarea:focus-visible {
                outline: 3px solid rgba(101, 88, 223, .35);
                outline-offset: 3px;
            }

            .ffc-stats {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 12px;
                margin-bottom: 18px;
            }

            .ffc-stat {
                display: grid;
                grid-template-columns: auto 1fr;
                align-items: center;
                column-gap: 12px;
                padding: 16px;
                border: 1px solid var(--ffc-border);
                border-radius: 15px;
                background: var(--ffc-card);
                min-width: 0;
                box-shadow: 0 4px 15px rgba(25, 30, 60, .035);
            }

            .ffc-stat-icon {
                grid-row: span 2;
                display: grid;
                place-items: center;
                width: 42px;
                height: 42px;
                border-radius: 12px;
                background: rgba(101, 88, 223, .09);
                font-size: 20px;
            }

            .ffc-stat strong {
                font-size: 22px;
                font-weight: 850;
            }

            .ffc-stat small {
                color: var(--ffc-muted);
                font-size: 11px;
            }

            .ffc-study-panel,
            .ffc-library {
                padding: 20px;
                margin-bottom: 18px;
                border: 1px solid var(--ffc-border);
                border-radius: 17px;
                background: var(--ffc-card);
                box-shadow: 0 5px 18px rgba(25, 30, 60, .035);
            }

            .ffc-section-heading {
                margin-bottom: 17px;
            }

            .ffc-section-heading h3 {
                margin: 0 0 5px;
                font-size: 17px;
                font-weight: 800;
            }

            .ffc-toolbar {
                display: grid;
                grid-template-columns: minmax(0, 1fr) 220px;
                gap: 10px;
                margin-bottom: 15px;
            }

            .ffc-toolbar input,
            .ffc-toolbar select,
            .ffc-modal input,
            .ffc-modal select,
            .ffc-modal textarea {
                width: 100%;
                min-height: 43px;
                padding: 10px 12px;
                border: 1px solid var(--ffc-border);
                border-radius: 10px;
                color: var(--text-primary, #20243a);
                background: var(--ffc-card);
                font: inherit;
                font-size: 12px;
            }

            .ffc-tabs {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-bottom: 16px;
            }

            .ffc-tab {
                min-height: 35px;
                padding: 8px 13px;
                border: 1px solid var(--ffc-border);
                border-radius: 20px;
                color: var(--ffc-muted);
                background: var(--ffc-bg);
                font: inherit;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
            }

            .ffc-tab.active {
                color: #fff;
                border-color: var(--ffc-primary);
                background: var(--ffc-primary);
            }

            .ffc-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 12px;
            }

            .ffc-card {
                min-width: 0;
                padding: 16px;
                border: 1px solid var(--ffc-border);
                border-radius: 14px;
                background: var(--ffc-card);
                transition:
                    transform .2s ease,
                    box-shadow .2s ease;
            }

            .ffc-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 20px rgba(25, 30, 60, .07);
            }

            .ffc-card h4 {
                margin: 0 0 9px;
                font-size: 14px;
                line-height: 1.55;
                overflow-wrap: anywhere;
            }

            .ffc-card-answer {
                margin: 0 0 12px;
                color: var(--ffc-muted);
                font-size: 12px;
                line-height: 1.65;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .ffc-card-meta {
                display: flex;
                flex-wrap: wrap;
                justify-content: space-between;
                gap: 7px;
                padding-top: 10px;
                border-top: 1px solid var(--ffc-border);
                color: var(--ffc-muted);
                font-size: 10px;
            }

            .ffc-card-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 7px;
                margin-top: 13px;
            }

            .ffc-card-actions button {
                min-height: 32px;
                padding: 7px 10px;
                border: 1px solid var(--ffc-border);
                border-radius: 8px;
                color: inherit;
                background: var(--ffc-bg);
                font: inherit;
                font-size: 10px;
                font-weight: 700;
                cursor: pointer;
            }

            .ffc-card-actions button:first-child {
                color: var(--ffc-primary);
                border-color: rgba(81, 70, 229, .2);
                background: rgba(81, 70, 229, .07);
            }

            .ffc-empty {
                display: grid;
                place-items: center;
                min-height: 160px;
                padding: 25px;
                text-align: center;
                border: 1px dashed var(--ffc-border);
                border-radius: 13px;
                color: var(--ffc-muted);
            }

            .ffc-empty-icon {
                margin-bottom: 8px;
                font-size: 30px;
            }

            .ffc-empty h3 {
                margin: 0 0 6px;
                color: var(--text-primary, #20243a);
                font-size: 15px;
            }

            .ffc-empty p {
                margin: 0;
                font-size: 12px;
                line-height: 1.6;
            }

            .ffc-study-card {
                padding: 16px;
                border: 1px solid var(--ffc-border);
                border-radius: 14px;
                background: var(--ffc-bg);
            }

            .ffc-study-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                margin-bottom: 12px;
                color: var(--ffc-muted);
                font-size: 11px;
                font-weight: 700;
            }

            .ffc-progress {
                height: 7px;
                margin-bottom: 18px;
                overflow: hidden;
                border-radius: 20px;
                background: var(--ffc-border);
            }

            .ffc-progress > div {
                height: 100%;
                border-radius: inherit;
                background: linear-gradient(90deg, #6659ed, #19b7a5);
                transition: width .25s ease;
            }

            .ffc-flip-card {
                min-height: 210px;
                perspective: 1000px;
                cursor: pointer;
                outline: none;
            }

            .ffc-flip-inner {
                position: relative;
                min-height: 210px;
                transform-style: preserve-3d;
                transition: transform .55s ease;
            }

            .ffc-flip-card.flipped .ffc-flip-inner {
                transform: rotateY(180deg);
            }

            .ffc-face {
                position: absolute;
                inset: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 13px;
                padding: 24px;
                border: 1px solid var(--ffc-border);
                border-radius: 15px;
                background: var(--ffc-card);
                text-align: center;
                backface-visibility: hidden;
                -webkit-backface-visibility: hidden;
            }

            .ffc-face small {
                color: var(--ffc-primary);
                font-size: 10px;
                font-weight: 850;
                letter-spacing: 1px;
            }

            .ffc-face h3 {
                max-width: 100%;
                margin: 0;
                font-size: 17px;
                line-height: 1.6;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .ffc-face-back {
                transform: rotateY(180deg);
                background: linear-gradient(
                    145deg,
                    var(--ffc-card),
                    rgba(25, 183, 165, .08)
                );
            }

            .ffc-study-controls {
                display: flex;
                justify-content: center;
                flex-wrap: wrap;
                gap: 9px;
                margin-top: 14px;
            }

            .ffc-rating {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 8px;
                margin-top: 12px;
            }

            .ffc-rating button {
                min-height: 39px;
                padding: 8px;
                border: 1px solid transparent;
                border-radius: 9px;
                font: inherit;
                font-size: 11px;
                font-weight: 800;
                cursor: pointer;
            }

            .ffc-rating button:disabled {
                opacity: .5;
                cursor: not-allowed;
            }

            .ffc-modal[hidden] {
                display: none !important;
            }

            .ffc-modal {
                position: fixed;
                inset: 0;
                z-index: 10000;
                display: grid;
                place-items: center;
                padding: 16px;
            }

            .ffc-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(15, 20, 40, .58);
                backdrop-filter: blur(4px);
            }

            .ffc-modal-box {
                position: relative;
                width: min(100%, 540px);
                max-height: min(90vh, 760px);
                overflow-y: auto;
                padding: 22px;
                border: 1px solid var(--ffc-border);
                border-radius: 17px;
                color: var(--text-primary, #20243a);
                background: var(--ffc-card);
                box-shadow: 0 20px 60px rgba(0, 0, 0, .2);
            }

            .ffc-modal-heading {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                margin-bottom: 18px;
            }

            .ffc-modal-heading h3 {
                margin: 0;
                font-size: 18px;
            }

            .ffc-close {
                width: 35px;
                height: 35px;
                border: 1px solid var(--ffc-border);
                border-radius: 9px;
                color: inherit;
                background: var(--ffc-bg);
                font-size: 22px;
                cursor: pointer;
            }

            .ffc-modal form {
                display: grid;
                gap: 14px;
            }

            .ffc-modal label {
                display: grid;
                gap: 7px;
                font-size: 12px;
                font-weight: 750;
            }

            .ffc-modal textarea {
                min-height: 95px;
                resize: vertical;
                line-height: 1.6;
            }

            .ffc-modal-actions {
                display: flex;
                justify-content: flex-end;
                flex-wrap: wrap;
                gap: 9px;
                margin-top: 5px;
            }

            @media (max-width: 760px) {
                .ffc-stats {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .ffc-grid {
                    grid-template-columns: 1fr;
                }

                .ffc-toolbar {
                    grid-template-columns: 1fr;
                }
            }

            @media (max-width: 520px) {
                .ffc-header,
                .ffc-section-heading {
                    align-items: flex-start;
                    flex-direction: column;
                }

                .ffc-header > button,
                .ffc-section-heading > button {
                    width: 100%;
                }

                .ffc-study-panel,
                .ffc-library {
                    padding: 14px;
                }

                .ffc-stat {
                    padding: 12px;
                    column-gap: 8px;
                }

                .ffc-stat-icon {
                    width: 35px;
                    height: 35px;
                    font-size: 17px;
                }

                .ffc-stat strong {
                    font-size: 19px;
                }

                .ffc-rating {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .ffc-modal-box {
                    padding: 16px;
                }
            }

            @media (prefers-reduced-motion: reduce) {
                .focusly-fc *,
                .focusly-fc *::before,
                .focusly-fc *::after {
                    scroll-behavior: auto !important;
                    animation-duration: .01ms !important;
                    transition-duration: .01ms !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ============================================================
       RENDER
    ============================================================ */

    function renderStats() {
        const stats = getStats();

        const values = {
            "ffc-total": stats.total,
            "ffc-due": stats.due,
            "ffc-new": stats.fresh,
            "ffc-reviewed": stats.reviewed
        };

        Object.entries(values).forEach(([id, value]) => {
            const element = document.getElementById(id);

            if (element) {
                element.textContent = String(value);
            }
        });
    }

    function renderCards() {
        const container = $("#ffc-card-list");

        if (!container) return;

        const cards = getFilteredCards();

        if (!cards.length) {
            container.innerHTML = `
                <div class="ffc-empty" style="grid-column:1/-1">
                    <div class="ffc-empty-icon">🗂️</div>
                    <h3>No flashcards found</h3>
                    <p>
                        Create a flashcard or change your search and filters.
                    </p>
                </div>
            `;
            return;
        }

        container.innerHTML = cards.map(card => `
            <article class="ffc-card">

                <h4>${escapeHTML(card.front)}</h4>

                <p class="ffc-card-answer">
                    ${escapeHTML(card.back)}
                </p>

                <div class="ffc-card-meta">
                    <span>
                        ${escapeHTML(getSubjectName(card.subjectId))}
                    </span>

                    <span>
                        ${card.category
                            ? escapeHTML(card.category)
                            : "General Topic"}
                    </span>
                </div>

                <div class="ffc-card-meta">
                    <span>
                        Reviews: ${Number(card.reviewCount || 0)}
                    </span>

                    <span>
                        Next: ${formatDate(card.nextReview)}
                    </span>
                </div>

                <div class="ffc-card-actions">

                    <button
                        type="button"
                        data-action="study-one"
                        data-id="${escapeHTML(card.id)}"
                    >
                        Study
                    </button>

                    <button
                        type="button"
                        data-action="edit"
                        data-id="${escapeHTML(card.id)}"
                    >
                        Edit
                    </button>

                    <button
                        type="button"
                        data-action="delete"
                        data-id="${escapeHTML(card.id)}"
                    >
                        Delete
                    </button>

                </div>

            </article>
        `).join("");
    }

    function updateFilterButtons() {
        $$(".ffc-tab").forEach(button => {
            const active = button.dataset.mode === state.mode;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function renderAll() {
        renderStats();
        renderCards();
        updateFilterButtons();
    }

    /* ============================================================
       MODAL
    ============================================================ */

    function openModal(card = null) {
        const modal = $("#ffc-modal");
        const form = $("#ffc-form");

        if (!modal || !form) return;

        state.previousFocus = document.activeElement;
        state.previousBodyOverflow = document.body.style.overflow;
        state.editingId = card ? card.id : null;

        form.reset();
        refreshSubjectOptions();

        $("#ffc-modal-title").textContent =
            card ? "Edit Flashcard" : "Create Flashcard";

        $("#ffc-front").value = card?.front || "";
        $("#ffc-back").value = card?.back || "";
        $("#ffc-subject").value = card?.subjectId || "";
        $("#ffc-category").value = card?.category || "";

        modal.hidden = false;
        document.body.style.overflow = "hidden";

        window.setTimeout(() => {
            $("#ffc-front")?.focus();
        }, 40);
    }

    function closeModal() {
        const modal = $("#ffc-modal");

        if (!modal || modal.hidden) return;

        modal.hidden = true;

        document.body.style.overflow =
            state.previousBodyOverflow;

        state.editingId = null;

        if (
            state.previousFocus &&
            document.contains(state.previousFocus)
        ) {
            state.previousFocus.focus();
        }

        state.previousFocus = null;
    }

    function trapModalFocus(event) {
        const modal = $("#ffc-modal");

        if (!modal || modal.hidden) return;

        const focusable = $$(
            'button:not([disabled]), input:not([disabled]), ' +
            'select:not([disabled]), textarea:not([disabled])',
            modal
        ).filter(element => element.offsetParent !== null);

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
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

    /* ============================================================
       CREATE / UPDATE
    ============================================================ */

    function saveCard(event) {
        event.preventDefault();

        const front = $("#ffc-front")?.value.trim() || "";
        const back = $("#ffc-back")?.value.trim() || "";

        if (!front || !back) {
            notify(
                "Please enter both a question and an answer.",
                "error"
            );
            return;
        }

        const existing = state.cards.find(card =>
            card.id === state.editingId
        );

        const now = new Date().toISOString();

        const card = normalizeCard({
            id: existing?.id || uid(),
            front,
            back,
            subjectId: $("#ffc-subject")?.value || "",
            category: $("#ffc-category")?.value.trim() || "",
            createdAt: existing?.createdAt || now,
            updatedAt: now,
            lastReviewed: existing?.lastReviewed || null,
            nextReview: existing?.nextReview || null,
            reviewCount: existing?.reviewCount || 0,
            interval: existing?.interval || 0,
            ease: existing?.ease || 2.5
        });

        if (!card) {
            notify("Please enter valid flashcard details.", "error");
            return;
        }

        const previous = [...state.cards];

        if (existing) {
            state.cards = state.cards.map(item =>
                item.id === existing.id ? card : item
            );
        } else {
            state.cards.unshift(card);
        }

        if (!saveCards()) {
            state.cards = previous;
            return;
        }

        closeModal();
        renderAll();
        emitUpdate(existing ? "updated" : "created");

        notify(
            existing
                ? "Flashcard updated successfully."
                : "Flashcard created successfully."
        );
    }

    /* ============================================================
       DELETE
    ============================================================ */

    function deleteCard(id) {
        const card = state.cards.find(item =>
            item.id === String(id)
        );

        if (!card) return;

        if (!window.confirm("Delete this flashcard permanently?")) {
            return;
        }

        const previous = [...state.cards];

        state.cards = state.cards.filter(item =>
            item.id !== String(id)
        );

        if (!saveCards()) {
            state.cards = previous;
            return;
        }

        state.studyCards = state.studyCards.filter(item =>
            item.id !== String(id)
        );

        if (state.currentIndex >= state.studyCards.length) {
            state.currentIndex = Math.max(
                0,
                state.studyCards.length - 1
            );
        }

        if (!state.studyCards.length) {
            state.currentIndex = 0;
            state.isFlipped = false;
        }

        renderAll();
        renderStudy();
        emitUpdate("deleted");

        notify("Flashcard deleted.");
    }

    /* ============================================================
       STUDY SESSION
    ============================================================ */

    function startStudy(cards = null) {
        const selected = Array.isArray(cards)
            ? cards
            : getDueCards();

        if (!selected.length) {
            notify(
                "No cards are due for review right now.",
                "info"
            );
            return;
        }

        state.studyCards = selected.map(card => ({ ...card }));
        state.currentIndex = 0;
        state.isFlipped = false;

        renderStudy();

        $("#ffc-study-area")?.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    function renderStudy() {
        const container = $("#ffc-study-area");

        if (!container) return;

        if (!state.studyCards.length) {
            container.innerHTML = `
                <div class="ffc-empty">
                    <div class="ffc-empty-icon">📚</div>
                    <h3>Ready to learn?</h3>
                    <p>
                        Start a session to practice your flashcards.
                    </p>
                </div>
            `;
            return;
        }

        const card = state.studyCards[state.currentIndex];

        if (!card) {
            endStudy();
            return;
        }

        const progress = Math.round(
            ((state.currentIndex + 1) /
                state.studyCards.length) * 100
        );

        container.innerHTML = `
            <div class="ffc-study-card">

                <div class="ffc-study-top">
                    <span>
                        Card ${state.currentIndex + 1}
                        of ${state.studyCards.length}
                    </span>

                    <button
                        type="button"
                        class="ffc-secondary"
                        data-action="end-study"
                    >
                        End Session
                    </button>
                </div>

                <div
                    class="ffc-progress"
                    role="progressbar"
                    aria-label="Study session progress"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow="${progress}"
                >
                    <div style="width:${progress}%"></div>
                </div>

                <div
                    class="ffc-flip-card ${state.isFlipped ? "flipped" : ""}"
                    data-action="flip"
                    role="button"
                    tabindex="0"
                    aria-label="Flip flashcard"
                    aria-pressed="${state.isFlipped}"
                >

                    <div class="ffc-flip-inner">

                        <div class="ffc-face">
                            <small>QUESTION</small>
                            <h3>${escapeHTML(card.front)}</h3>
                            <small>Tap to reveal the answer</small>
                        </div>

                        <div class="ffc-face ffc-face-back">
                            <small>ANSWER</small>
                            <h3>${escapeHTML(card.back)}</h3>
                            <small>Tap to return</small>
                        </div>

                    </div>

                </div>

                <div class="ffc-study-controls">

                    <button
                        type="button"
                        class="ffc-secondary"
                        data-action="previous"
                        ${state.currentIndex === 0 ? "disabled" : ""}
                    >
                        ← Previous
                    </button>

                    <button
                        type="button"
                        class="ffc-secondary"
                        data-action="flip"
                    >
                        ${state.isFlipped ? "Show Question" : "Flip Card"}
                    </button>

                    <button
                        type="button"
                        class="ffc-secondary"
                        data-action="next"
                        ${state.currentIndex === state.studyCards.length - 1
                            ? "disabled"
                            : ""}
                    >
                        Next →
                    </button>

                </div>

                <div
                    id="ffc-rating-area"
                    style="display:${state.isFlipped ? "block" : "none"}"
                >

                    <p style="text-align:center;font-size:12px">
                        How well did you remember?
                    </p>

                    <div class="ffc-rating">

                        <button
                            type="button"
                            style="background:#ffe2e2;color:#ad3030"
                            data-action="rate"
                            data-rating="again"
                        >
                            Again
                        </button>

                        <button
                            type="button"
                            style="background:#fff0d6;color:#966000"
                            data-action="rate"
                            data-rating="hard"
                        >
                            Hard
                        </button>

                        <button
                            type="button"
                            style="background:#dcf5e9;color:#08774c"
                            data-action="rate"
                            data-rating="good"
                        >
                            Good
                        </button>

                        <button
                            type="button"
                            style="background:#e6e5ff;color:#5146e5"
                            data-action="rate"
                            data-rating="easy"
                        >
                            Easy
                        </button>

                    </div>

                </div>

            </div>
        `;
    }

    function flipCard() {
        if (!state.studyCards.length) return;

        state.isFlipped = !state.isFlipped;

        const card = $(".ffc-flip-card");
        const rating = $("#ffc-rating-area");

        card?.classList.toggle("flipped", state.isFlipped);

        card?.setAttribute(
            "aria-pressed",
            String(state.isFlipped)
        );

        if (rating) {
            rating.style.display = state.isFlipped
                ? "block"
                : "none";
        }

        const flipButton = $(
            '.ffc-study-controls [data-action="flip"]'
        );

        if (flipButton) {
            flipButton.textContent = state.isFlipped
                ? "Show Question"
                : "Flip Card";
        }
    }

    function moveCard(direction) {
        const next = state.currentIndex + direction;

        if (
            next < 0 ||
            next >= state.studyCards.length
        ) {
            return;
        }

        state.currentIndex = next;
        state.isFlipped = false;

        renderStudy();
    }

    function endStudy() {
        state.studyCards = [];
        state.currentIndex = 0;
        state.isFlipped = false;

        renderStudy();
    }

    /* ============================================================
       SPACED REPETITION
    ============================================================ */

    function rateCard(rating) {
        if (!state.isFlipped) {
            notify(
                "Reveal the answer before rating this card.",
                "info"
            );
            return;
        }

        const current = state.studyCards[state.currentIndex];

        if (!current) return;

        const original = state.cards.find(card =>
            card.id === current.id
        );

        if (!original) return;

        const previous = { ...original };

        let interval = Number(original.interval || 0);
        let ease = Number(original.ease || 2.5);

        switch (rating) {
            case "again":
                interval = 0;
                ease = Math.max(1.3, ease - 0.2);
                break;

            case "hard":
                interval = Math.max(
                    1,
                    Math.ceil(interval === 0 ? 1 : interval * 1.2)
                );
                ease = Math.max(1.3, ease - 0.15);
                break;

            case "good":
                interval = interval === 0
                    ? 1
                    : Math.max(2, Math.ceil(interval * ease));
                break;

            case "easy":
                interval = interval === 0
                    ? 3
                    : Math.max(
                        3,
                        Math.ceil(interval * ease * 1.3)
                    );

                ease = Math.min(3.5, ease + 0.1);
                break;

            default:
                return;
        }

        const nextDate = today();
        nextDate.setDate(nextDate.getDate() + interval);

        original.interval = interval;
        original.ease = ease;
        original.reviewCount =
            Number(original.reviewCount || 0) + 1;

        original.lastReviewed = new Date().toISOString();
        original.nextReview = dateKey(nextDate);
        original.updatedAt = new Date().toISOString();

        if (!saveCards()) {
            Object.assign(original, previous);
            return;
        }

        emitUpdate("reviewed");

        state.currentIndex++;
        state.isFlipped = false;

        if (state.currentIndex >= state.studyCards.length) {
            state.studyCards = [];
            state.currentIndex = 0;

            renderStudy();
            renderAll();

            notify("Study session completed. Great work!");
            return;
        }

        renderStudy();
        renderAll();
    }

    /* ============================================================
       ACTION HANDLING
    ============================================================ */

    function handleAction(action, element) {
        const id = element.dataset.id;

        switch (action) {
            case "add":
                openModal();
                break;

            case "close-modal":
                closeModal();
                break;

            case "edit": {
                const card = state.cards.find(item =>
                    item.id === id
                );

                if (card) openModal(card);
                break;
            }

            case "delete":
                deleteCard(id);
                break;

            case "study-one": {
                const card = state.cards.find(item =>
                    item.id === id
                );

                if (card) startStudy([card]);
                break;
            }

            case "start-study":
                startStudy();
                break;

            case "flip":
                flipCard();
                break;

            case "previous":
                moveCard(-1);
                break;

            case "next":
                moveCard(1);
                break;

            case "rate":
                rateCard(element.dataset.rating);
                break;

            case "end-study":
                endStudy();
                break;
        }
    }

    /* ============================================================
       EVENT HANDLING
    ============================================================ */

    function bindEvents() {
        const container = $("#flashcards-container");

        if (!container || container.dataset.bound === "true") {
            return;
        }

        container.dataset.bound = "true";

        container.addEventListener("click", event => {
            const target = event.target;

            if (!(target instanceof Element)) return;

            const actionElement = target.closest("[data-action]");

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

            const tab = target.closest("[data-mode]");

            if (tab && container.contains(tab)) {
                const allowed = [
                    "all",
                    "due",
                    "new",
                    "reviewed"
                ];

                if (!allowed.includes(tab.dataset.mode)) return;

                state.mode = tab.dataset.mode;

                updateFilterButtons();
                renderCards();
            }
        });

        container.addEventListener("keydown", event => {
            const target = event.target;

            if (
                target instanceof Element &&
                target.matches(".ffc-flip-card") &&
                (event.key === "Enter" || event.key === " ")
            ) {
                event.preventDefault();
                flipCard();
            }

            const modal = $("#ffc-modal");

            if (!modal || modal.hidden) return;

            if (event.key === "Escape") {
                event.preventDefault();
                closeModal();
                return;
            }

            if (event.key === "Tab") {
                trapModalFocus(event);
            }
        });

        container.addEventListener("submit", event => {
            if (event.target.id === "ffc-form") {
                saveCard(event);
            }
        });

        container.addEventListener("input", event => {
            if (event.target.id === "ffc-search") {
                state.search = event.target.value;
                renderCards();
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "ffc-subject-filter") {
                state.subject = event.target.value || "all";
                renderCards();
            }
        });
    }

    /* ============================================================
       INITIALIZATION
    ============================================================ */

    function init() {
        if (state.initialized) {
            refresh();
            return true;
        }

        if (!storage()) {
            console.warn(
                "[Focusly Flashcards] Storage module unavailable."
            );
            return false;
        }

        if (!createInterface()) return false;

        loadCards();
        refreshSubjectOptions();
        bindEvents();

        renderAll();
        renderStudy();

        state.initialized = true;

        console.log("[Focusly] Flashcards Center initialized.");

        return true;
    }

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        loadCards();
        refreshSubjectOptions();

        renderAll();

        return true;
    }

    /* ============================================================
       PUBLIC API
    ============================================================ */

    window.FocuslyFlashcards = {
        init,
        refresh,

        getCards: () => state.cards.map(card => ({
            ...card
        })),

        getDueCards: () => getDueCards().map(card => ({
            ...card
        })),

        getStats,

        startStudy,

        endStudy
    };

    /* ============================================================
       AUTO INITIALIZATION
    ============================================================ */

    function initialize() {
        if (init()) return;

        let attempts = 0;

        const retry = window.setInterval(() => {
            attempts++;

            if (init() || attempts >= 15) {
                window.clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            { once: true }
        );
    } else {
        initialize();
    }

    /* ============================================================
       PAGE AND SUBJECT SYNCHRONIZATION
    ============================================================ */

    document.addEventListener(
        "focusly:page-changed",
        event => {
            if (event.detail?.page === "flashcards") {
                refresh();
            }
        }
    );

    document.addEventListener(
        "focusly:subjects-updated",
        () => {
            if (state.initialized) {
                refreshSubjectOptions();
                renderAll();
            }
        }
    );

})(window, document);