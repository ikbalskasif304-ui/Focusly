/* ============================================================
   FOCUSLY — FLASHCARDS CENTER
   Complete Flashcards & Spaced Repetition Module
   ============================================================ */

(function () {
    "use strict";

    const STORAGE_KEY = "flashcards";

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
        previousFocus: null
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const uid = () =>
        "fc_" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function today() {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        return date;
    }

    function dateKey(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function formatDate(value) {
        if (!value) return "Not scheduled";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Not scheduled";
        }

        return date.toLocaleDateString(undefined, {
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

        document.dispatchEvent(new CustomEvent("focusly:toast", {
            detail: { message, type }
        }));
    }

    /* =========================================================
       STORAGE
       ========================================================= */

    function loadCards() {
        try {
            const saved = window.FocuslyStorage.get(STORAGE_KEY);

            state.cards = Array.isArray(saved)
                ? saved.filter(card =>
                    card &&
                    typeof card.id === "string" &&
                    typeof card.front === "string" &&
                    typeof card.back === "string"
                )
                : [];
        } catch (error) {
            console.error("Flashcards load error:", error);
            state.cards = [];
        }
    }

    function saveCards() {
        try {
            if (!window.FocuslyStorage) {
                throw new Error("Storage unavailable");
            }

            return window.FocuslyStorage.set(
                STORAGE_KEY,
                state.cards
            ) !== false;
        } catch (error) {
            console.error("Flashcards save error:", error);
            notify("Unable to save flashcards.", "error");
            return false;
        }
    }

    /* =========================================================
       SUBJECTS
       ========================================================= */

    function getSubjects() {
        try {
            const subjects = window.FocuslyStorage.get("subjects");
            return Array.isArray(subjects) ? subjects : [];
        } catch {
            return [];
        }
    }

    function getSubjectName(id) {
        const subject = getSubjects().find(item =>
            String(item.id) === String(id)
        );

        return subject?.name || "General";
    }

    function subjectOptions(selected = "") {
        return getSubjects().map(subject => `
            <option
                value="${escapeHTML(subject.id)}"
                ${String(subject.id) === String(selected) ? "selected" : ""}
            >
                ${escapeHTML(subject.name)}
            </option>
        `).join("");
    }

    /* =========================================================
       REVIEW HELPERS
       ========================================================= */

    function isDue(card) {
        if (!card.nextReview) return true;

        const due = new Date(card.nextReview);

        if (Number.isNaN(due.getTime())) return true;

        due.setHours(0, 0, 0, 0);

        return due <= today();
    }

    function getDueCards() {
        return state.cards.filter(isDue);
    }

    function getNewCards() {
        return state.cards.filter(card => !card.lastReviewed);
    }

    function getReviewedCards() {
        return state.cards.filter(card => Boolean(card.lastReviewed));
    }

    function getFilteredCards() {
        let cards = [...state.cards];

        if (state.mode === "due") {
            cards = cards.filter(isDue);
        } else if (state.mode === "new") {
            cards = cards.filter(card => !card.lastReviewed);
        } else if (state.mode === "reviewed") {
            cards = cards.filter(card => Boolean(card.lastReviewed));
        }

        if (state.subject !== "all") {
            cards = cards.filter(card =>
                String(card.subjectId || "") === String(state.subject)
            );
        }

        if (state.search.trim()) {
            const query = state.search.trim().toLowerCase();

            cards = cards.filter(card => {
                const searchable = [
                    card.front,
                    card.back,
                    card.category,
                    getSubjectName(card.subjectId)
                ].join(" ").toLowerCase();

                return searchable.includes(query);
            });
        }

        return cards.sort((a, b) =>
            String(b.createdAt || "").localeCompare(
                String(a.createdAt || "")
            )
        );
    }

    function getStats() {
        return {
            total: state.cards.length,
            due: getDueCards().length,
            fresh: getNewCards().length,
            reviewed: getReviewedCards().length,
            subjects: new Set(
                state.cards.map(card => card.subjectId || "general")
            ).size
        };
    }

    /* =========================================================
       INTERFACE
       ========================================================= */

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
                        <span class="ffc-eyebrow">SMART LEARNING</span>
                        <h2>Flashcards Center</h2>
                        <p>
                            Learn actively. Review regularly.
                            Remember longer.
                        </p>
                    </div>

                    <button class="ffc-primary" data-action="add">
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
                            <span class="ffc-eyebrow">DAILY PRACTICE</span>
                            <h3>Study Session</h3>
                            <p>Test your memory with active recall.</p>
                        </div>

                        <button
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
                            <span class="ffc-eyebrow">YOUR COLLECTION</span>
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

                    <div class="ffc-tabs" role="group" aria-label="Card filters">

                        <button
                            class="ffc-tab active"
                            data-mode="all"
                            aria-pressed="true"
                        >
                            All Cards
                        </button>

                        <button
                            class="ffc-tab"
                            data-mode="due"
                            aria-pressed="false"
                        >
                            Due Today
                        </button>

                        <button
                            class="ffc-tab"
                            data-mode="new"
                            aria-pressed="false"
                        >
                            New Cards
                        </button>

                        <button
                            class="ffc-tab"
                            data-mode="reviewed"
                            aria-pressed="false"
                        >
                            Reviewed
                        </button>

                    </div>

                    <div id="ffc-card-list" class="ffc-grid"></div>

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
                                <span class="ffc-eyebrow">CARD DETAILS</span>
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

                                <button type="submit" class="ffc-primary">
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

    /* =========================================================
       STYLES
       ========================================================= */

    function injectStyles() {
        if ($("#focusly-flashcards-styles")) return;

        const style = document.createElement("style");

        style.id = "focusly-flashcards-styles";

        style.textContent = `
            .focusly-fc {
                --ffc-primary: #5146e5;
                --ffc-accent: #27b7a5;
                --ffc-muted: var(--text-muted, #81899c);
                --ffc-border: var(--border-color, #e8e9f1);
                --ffc-card: var(--bg-card, var(--surface, #fff));
                --ffc-bg: var(--bg-secondary, #f5f6fa);

                color: var(--text-primary, #20243a);
                padding: 8px 0 35px;
            }

            .focusly-fc * {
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
                transition: transform .2s, box-shadow .2s;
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
                font-size: 10px;
            }

            .ffc-study-panel,
            .ffc-library {
                padding: 19px;
                border: 1px solid var(--ffc-border);
                border-radius: 16px;
                background: var(--ffc-card);
                margin-bottom: 18px;
            }

            .ffc-section-heading {
                margin-bottom: 17px;
            }

            .ffc-section-heading h3 {
                margin: 0 0 5px;
                font-size: 18px;
                font-weight: 800;
            }

            .ffc-toolbar {
                display: grid;
                grid-template-columns: minmax(0, 1fr) 190px;
                gap: 10px;
                margin: 17px 0;
            }

            .ffc-toolbar input,
            .ffc-toolbar select,
            .ffc-modal input,
            .ffc-modal select,
            .ffc-modal textarea {
                width: 100%;
                min-width: 0;
                padding: 12px 13px;
                border: 1px solid var(--ffc-border);
                border-radius: 10px;
                background: var(--ffc-card);
                color: inherit;
                font: inherit;
                font-size: 12px;
            }

            .ffc-toolbar input:focus,
            .ffc-toolbar select:focus,
            .ffc-modal input:focus,
            .ffc-modal select:focus,
            .ffc-modal textarea:focus {
                border-color: var(--ffc-primary);
                outline: none;
                box-shadow: 0 0 0 3px rgba(81, 70, 229, .10);
            }

            .ffc-tabs {
                display: flex;
                gap: 8px;
                overflow-x: auto;
                padding-bottom: 13px;
                margin-bottom: 13px;
            }

            .ffc-tab {
                flex: 0 0 auto;
                padding: 9px 14px;
                border: 1px solid var(--ffc-border);
                border-radius: 22px;
                background: var(--ffc-card);
                color: inherit;
                font-size: 11px;
                font-weight: 700;
                cursor: pointer;
                white-space: nowrap;
            }

            .ffc-tab.active {
                background: var(--ffc-primary);
                border-color: var(--ffc-primary);
                color: #fff;
            }

            .ffc-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 13px;
            }

            .ffc-card {
                min-width: 0;
                padding: 16px;
                border: 1px solid var(--ffc-border);
                border-radius: 14px;
                background: var(--ffc-card);
                transition: transform .2s, box-shadow .2s;
            }

            .ffc-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 23px rgba(30, 35, 70, .06);
            }

            .ffc-card-top,
            .ffc-card-footer {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 9px;
            }

            .ffc-tag {
                display: inline-block;
                max-width: 70%;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                padding: 5px 9px;
                border-radius: 20px;
                background: rgba(101, 88, 223, .09);
                color: var(--ffc-primary);
                font-size: 10px;
                font-weight: 750;
            }

            .ffc-card h4 {
                margin: 13px 0 8px;
                font-size: 14px;
                line-height: 1.55;
                overflow-wrap: anywhere;
            }

            .ffc-answer {
                color: var(--ffc-muted);
                font-size: 12px;
                line-height: 1.7;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .ffc-card-footer {
                flex-wrap: wrap;
                margin-top: 14px;
                padding-top: 12px;
                border-top: 1px solid var(--ffc-border);
            }

            .ffc-card-meta {
                color: var(--ffc-muted);
                font-size: 10px;
                line-height: 1.6;
            }

            .ffc-card-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 5px;
            }

            .ffc-card-actions button {
                padding: 7px 9px;
                border: 0;
                border-radius: 7px;
                background: var(--ffc-bg);
                color: inherit;
                font-size: 10px;
                font-weight: 700;
                cursor: pointer;
            }

            .ffc-card-actions button:hover {
                background: rgba(81, 70, 229, .12);
                color: var(--ffc-primary);
            }

            .ffc-empty {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                text-align: center;
                padding: 30px 15px;
                border: 1px dashed var(--ffc-border);
                border-radius: 13px;
                color: var(--ffc-muted);
            }

            .ffc-empty-icon {
                font-size: 30px;
                margin-bottom: 9px;
            }

            .ffc-empty h3 {
                margin: 0 0 6px;
                color: var(--text-primary, #20243a);
                font-size: 15px;
            }

            .ffc-empty p {
                margin: 0 0 13px;
                font-size: 11px;
                line-height: 1.6;
            }

            .ffc-study-card {
                padding: 15px;
                border: 1px solid var(--ffc-border);
                border-radius: 13px;
                background: var(--ffc-bg);
            }

            .ffc-study-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                margin-bottom: 12px;
                font-size: 11px;
                font-weight: 750;
            }

            .ffc-progress {
                height: 6px;
                overflow: hidden;
                border-radius: 10px;
                background: var(--ffc-border);
                margin-bottom: 17px;
            }

            .ffc-progress > div {
                height: 100%;
                border-radius: inherit;
                background: linear-gradient(90deg, #6659ed, #27b7a5);
                transition: width .25s ease;
            }

            .ffc-flip-card {
                min-height: 205px;
                perspective: 1000px;
                cursor: pointer;
                outline: none;
            }

            .ffc-flip-inner {
                position: relative;
                min-height: 205px;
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
                border-radius: 14px;
                background: var(--ffc-card);
                text-align: center;
                backface-visibility: hidden;
                -webkit-backface-visibility: hidden;
            }

            .ffc-face small {
                color: var(--ffc-primary);
                font-size: 10px;
                font-weight: 800;
                letter-spacing: 1px;
            }

            .ffc-face h3 {
                margin: 0;
                font-size: 17px;
                line-height: 1.6;
                overflow-wrap: anywhere;
                white-space: pre-wrap;
            }

            .ffc-face-back {
                transform: rotateY(180deg);
            }

            .ffc-study-controls {
                display: flex;
                justify-content: center;
                flex-wrap: wrap;
                gap: 8px;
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
                border: 0;
                border-radius: 9px;
                font-size: 11px;
                font-weight: 800;
                cursor: pointer;
            }

            .ffc-modal[hidden] {
                display: none !important;
            }

            .ffc-modal {
                position: fixed;
                z-index: 9999;
                inset: 0;
                display: grid;
                place-items: center;
                padding: 15px;
            }

            .ffc-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(15, 20, 38, .58);
                backdrop-filter: blur(4px);
            }

            .ffc-modal-box {
                position: relative;
                width: min(100%, 490px);
                max-height: 90vh;
                overflow-y: auto;
                padding: 22px;
                border: 1px solid var(--ffc-border);
                border-radius: 17px;
                background: var(--ffc-card);
                color: inherit;
                box-shadow: 0 20px 60px rgba(0, 0, 0, .2);
            }

            .ffc-modal-heading {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                margin-bottom: 19px;
            }

            .ffc-modal-heading h3 {
                margin: 0;
                font-size: 19px;
            }

            .ffc-close {
                width: 34px;
                height: 34px;
                border: 0;
                border-radius: 9px;
                background: var(--ffc-bg);
                color: inherit;
                font-size: 22px;
                cursor: pointer;
            }

            .ffc-modal form {
                display: grid;
                gap: 13px;
            }

            .ffc-modal label {
                display: grid;
                gap: 7px;
                font-size: 11px;
                font-weight: 750;
            }

            .ffc-modal textarea {
                min-height: 95px;
                resize: vertical;
            }

            .ffc-modal-actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                margin-top: 7px;
            }

            .focusly-fc button:focus-visible,
            .focusly-fc input:focus-visible,
            .focusly-fc select:focus-visible,
            .focusly-fc textarea:focus-visible {
                outline: 2px solid var(--ffc-primary);
                outline-offset: 3px;
            }

            @media (max-width: 760px) {
                .ffc-stats {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .ffc-grid {
                    grid-template-columns: 1fr;
                }
            }

            @media (max-width: 520px) {
                .ffc-header,
                .ffc-section-heading {
                    align-items: flex-start;
                    flex-direction: column;
                }

                .ffc-toolbar {
                    grid-template-columns: 1fr;
                }

                .ffc-study-panel,
                .ffc-library {
                    padding: 14px;
                }

                .ffc-stat {
                    padding: 11px;
                    column-gap: 8px;
                }

                .ffc-stat-icon {
                    width: 34px;
                    height: 34px;
                    font-size: 17px;
                }

                .ffc-stat strong {
                    font-size: 19px;
                }

                .ffc-stat small {
                    font-size: 9px;
                }

                .ffc-modal-box {
                    padding: 16px;
                }

                .ffc-rating {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
            }

            @media (prefers-reduced-motion: reduce) {
                .focusly-fc *,
                .focusly-fc *::before,
                .focusly-fc *::after {
                    animation-duration: .01ms !important;
                    transition-duration: .01ms !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =========================================================
       RENDER
       ========================================================= */

    function renderStats() {
        const stats = getStats();

        const total = $("#ffc-total");
        const due = $("#ffc-due");
        const fresh = $("#ffc-new");
        const reviewed = $("#ffc-reviewed");

        if (total) total.textContent = stats.total;
        if (due) due.textContent = stats.due;
        if (fresh) fresh.textContent = stats.fresh;
        if (reviewed) reviewed.textContent = stats.reviewed;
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
                        Create a card or adjust your search and filters.
                    </p>
                    <button class="ffc-primary" data-action="add">
                        Create Flashcard
                    </button>
                </div>
            `;

            return;
        }

        container.innerHTML = cards.map(card => `
            <article class="ffc-card">

                <div class="ffc-card-top">
                    <span class="ffc-tag">
                        ${escapeHTML(
                            card.category ||
                            getSubjectName(card.subjectId)
                        )}
                    </span>

                    <span class="ffc-card-meta">
                        ${card.lastReviewed ? "Reviewed" : "New"}
                    </span>
                </div>

                <h4>${escapeHTML(card.front)}</h4>

                <div class="ffc-answer">
                    ${escapeHTML(card.back)}
                </div>

                <div class="ffc-card-footer">

                    <span class="ffc-card-meta">
                        ${escapeHTML(getSubjectName(card.subjectId))}
                        <br>
                        Next review: ${formatDate(card.nextReview)}
                    </span>

                    <div class="ffc-card-actions">

                        <button
                            data-action="study-one"
                            data-id="${escapeHTML(card.id)}"
                        >
                            Study
                        </button>

                        <button
                            data-action="edit"
                            data-id="${escapeHTML(card.id)}"
                        >
                            Edit
                        </button>

                        <button
                            data-action="delete"
                            data-id="${escapeHTML(card.id)}"
                        >
                            Delete
                        </button>

                    </div>

                </div>

            </article>
        `).join("");
    }

    function renderAll() {
        renderStats();
        renderCards();
        updateFilterButtons();
    }

    function updateFilterButtons() {
        $$(".ffc-tab").forEach(button => {
            const active = button.dataset.mode === state.mode;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    /* =========================================================
       MODAL
       ========================================================= */

    function openModal(card = null) {
        const modal = $("#ffc-modal");
        const form = $("#ffc-form");

        if (!modal || !form) return;

        state.previousFocus = document.activeElement;
        state.editingId = card ? card.id : null;

        form.reset();

        $("#ffc-modal-title").textContent =
            card ? "Edit Flashcard" : "Create Flashcard";

        $("#ffc-front").value = card?.front || "";
        $("#ffc-back").value = card?.back || "";
        $("#ffc-subject").value = card?.subjectId || "";
        $("#ffc-category").value = card?.category || "";

        modal.hidden = false;
        document.body.style.overflow = "hidden";

        setTimeout(() => $("#ffc-front")?.focus(), 40);
    }

    function closeModal() {
        const modal = $("#ffc-modal");

        if (!modal || modal.hidden) return;

        modal.hidden = true;
        document.body.style.overflow = "";

        if (
            state.previousFocus &&
            document.contains(state.previousFocus)
        ) {
            state.previousFocus.focus();
        }

        state.previousFocus = null;
        state.editingId = null;
    }

    function saveCard(event) {
        event.preventDefault();

        const front = $("#ffc-front").value.trim();
        const back = $("#ffc-back").value.trim();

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

        const card = {
            id: existing?.id || uid(),
            front,
            back,
            subjectId: $("#ffc-subject").value,
            category: $("#ffc-category").value.trim(),
            createdAt: existing?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            lastReviewed: existing?.lastReviewed || null,
            nextReview: existing?.nextReview || null,
            reviewCount: Number(existing?.reviewCount || 0),
            interval: Number(existing?.interval || 0),
            ease: Number(existing?.ease || 2.5)
        };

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

        notify(
            existing
                ? "Flashcard updated successfully."
                : "Flashcard created successfully."
        );
    }

    function deleteCard(id) {
        const card = state.cards.find(item => item.id === id);

        if (!card) return;

        if (!window.confirm("Delete this flashcard permanently?")) {
            return;
        }

        const previous = [...state.cards];

        state.cards = state.cards.filter(item => item.id !== id);

        if (!saveCards()) {
            state.cards = previous;
            return;
        }

        state.studyCards = state.studyCards.filter(item =>
            item.id !== id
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

        notify("Flashcard deleted.");
    }

    /* =========================================================
       STUDY SESSION
       ========================================================= */

    function startStudy(cards = null) {
        const selected = cards || getDueCards();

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

        if (!card) return;

        const progress =
            ((state.currentIndex + 1) / state.studyCards.length) * 100;

        container.innerHTML = `
            <div class="ffc-study-card">

                <div class="ffc-study-top">
                    <span>
                        Card ${state.currentIndex + 1}
                        of ${state.studyCards.length}
                    </span>

                    <button
                        class="ffc-secondary"
                        data-action="end-study"
                    >
                        End Session
                    </button>
                </div>

                <div
                    class="ffc-progress"
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow="${Math.round(progress)}"
                >
                    <div style="width:${progress}%"></div>
                </div>

                <div
                    class="ffc-flip-card ${state.isFlipped ? "flipped" : ""}"
                    data-action="flip"
                    role="button"
                    tabindex="0"
                    aria-label="Flip flashcard"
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
                        class="ffc-secondary"
                        data-action="previous"
                        ${state.currentIndex === 0 ? "disabled" : ""}
                    >
                        ← Previous
                    </button>

                    <button
                        class="ffc-secondary"
                        data-action="flip"
                    >
                        Flip Card
                    </button>

                    <button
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
                            style="background:#ffe2e2;color:#ad3030"
                            data-action="rate"
                            data-rating="again"
                        >
                            Again
                        </button>

                        <button
                            style="background:#fff0d6;color:#966000"
                            data-action="rate"
                            data-rating="hard"
                        >
                            Hard
                        </button>

                        <button
                            style="background:#dcf5e9;color:#08774c"
                            data-action="rate"
                            data-rating="good"
                        >
                            Good
                        </button>

                        <button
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

        if (rating) {
            rating.style.display = state.isFlipped ? "block" : "none";
        }
    }

    function moveCard(direction) {
        const next = state.currentIndex + direction;

        if (next < 0 || next >= state.studyCards.length) {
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

    /* =========================================================
       SPACED REPETITION
       ========================================================= */

    function rateCard(rating) {
        if (!state.isFlipped) {
            notify("Reveal the answer before rating this card.", "info");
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
                    : Math.max(3, Math.ceil(interval * ease * 1.3));

                ease += 0.1;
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

        if (!saveCards()) {
            Object.assign(original, previous);
            return;
        }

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

    /* =========================================================
       EVENT HANDLING
       ========================================================= */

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

    function bindEvents() {
        const container = $("#flashcards-container");

        if (!container || container.dataset.bound === "true") {
            return;
        }

        container.dataset.bound = "true";

        container.addEventListener("click", event => {
            const actionElement = event.target.closest("[data-action]");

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

            const tab = event.target.closest("[data-mode]");

            if (tab && container.contains(tab)) {
                state.mode = tab.dataset.mode;
                updateFilterButtons();
                renderCards();
            }
        });

        container.addEventListener("keydown", event => {
            if (
                event.target.matches(".ffc-flip-card") &&
                (event.key === "Enter" || event.key === " ")
            ) {
                event.preventDefault();
                flipCard();
            }

            if (
                event.key === "Escape" &&
                $("#ffc-modal") &&
                !$("#ffc-modal").hidden
            ) {
                closeModal();
            }
        });

        $("#ffc-form")?.addEventListener("submit", saveCard);

        $("#ffc-search")?.addEventListener("input", event => {
            state.search = event.target.value;
            renderCards();
        });

        $("#ffc-subject-filter")?.addEventListener("change", event => {
            state.subject = event.target.value;
            renderCards();
        });
    }

    /* =========================================================
       INITIALIZATION
       ========================================================= */

    function init() {
        if (state.initialized) {
            refresh();
            return true;
        }

        if (!window.FocuslyStorage) return false;

        if (!createInterface()) return false;

        loadCards();
        bindEvents();
        renderAll();
        renderStudy();

        state.initialized = true;

        console.log("Focusly Flashcards initialized.");

        return true;
    }

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        loadCards();

        const subjectFilter = $("#ffc-subject-filter");

        if (subjectFilter) {
            const current = state.subject;

            subjectFilter.innerHTML = `
                <option value="all">All Subjects</option>
                ${subjectOptions()}
            `;

            subjectFilter.value = current;

            if (subjectFilter.value !== current) {
                state.subject = "all";
                subjectFilter.value = "all";
            }
        }

        renderAll();
        renderStudy();

        return true;
    }

    /* =========================================================
       PUBLIC API
       ========================================================= */

    window.FocuslyFlashcards = {
        init,
        refresh,

        getCards: () => [...state.cards],

        getDueCards,

        getStats,

        startStudy
    };

    /* =========================================================
       AUTO INITIALIZATION
       ========================================================= */

    function initialize() {
        if (init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (init() || attempts >= 15) {
                clearInterval(retry);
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

    document.addEventListener("focusly:page-changed", event => {
        if (event.detail?.page === "flashcards") {
            refresh();
        }
    });

    document.addEventListener("focusly:subjects-updated", () => {
        if (state.initialized) {
            refresh();
        }
    });

})();