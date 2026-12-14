/* =========================================================
   FOCUSLY - FLASHCARDS CENTER
   File: js/flashcards.js
   Storage: LocalStorage through FocuslyStorage
========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "flashcards";

    const state = {
        cards: [],
        currentCard: 0,
        studyCards: [],
        isFlipped: false,
        mode: "all",
        search: "",
        selectedSubject: "all",
        editingId: null
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        [...root.querySelectorAll(selector)];

    const uid = () =>
        "fc_" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);

    const escapeHTML = (value) =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    const today = () => {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        return date;
    };

    const formatDate = (value) => {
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
    };

    /* -----------------------------------------------------
       STORAGE
    ----------------------------------------------------- */

    function loadCards() {
        try {
            const saved = window.FocuslyStorage
                ? FocuslyStorage.get(STORAGE_KEY)
                : [];

            state.cards = Array.isArray(saved) ? saved : [];
        } catch (error) {
            console.error("Flashcards loading error:", error);
            state.cards = [];
        }
    }

    function saveCards() {
        try {
            if (!window.FocuslyStorage) {
                throw new Error("FocuslyStorage is unavailable.");
            }

            FocuslyStorage.set(STORAGE_KEY, state.cards);
            return true;

        } catch (error) {
            console.error("Flashcards saving error:", error);
            notify("Unable to save flashcards.", "error");
            return false;
        }
    }

    /* -----------------------------------------------------
       NOTIFICATIONS
    ----------------------------------------------------- */

    function notify(message, type = "success") {
        if (window.FocuslyApp &&
            typeof FocuslyApp.showToast === "function") {

            FocuslyApp.showToast(message, type);
            return;
        }

        console.log(message);
    }

    /* -----------------------------------------------------
       SUBJECTS
    ----------------------------------------------------- */

    function getSubjects() {
        if (!window.FocuslyStorage) return [];

        const subjects = FocuslyStorage.get("subjects");

        return Array.isArray(subjects) ? subjects : [];
    }

    function getSubjectName(subjectId) {
        const subject = getSubjects().find(
            item => String(item.id) === String(subjectId)
        );

        return subject ? subject.name : "General";
    }

    function getSubjectOptions(selected = "") {
        return getSubjects().map(subject => `
            <option
                value="${escapeHTML(subject.id)}"
                ${String(subject.id) === String(selected) ? "selected" : ""}
            >
                ${escapeHTML(subject.name)}
            </option>
        `).join("");
    }

    /* -----------------------------------------------------
       CARD HELPERS
    ----------------------------------------------------- */

    function getDueCards() {
        const current = today();

        return state.cards.filter(card => {
            if (!card.nextReview) return true;

            const due = new Date(card.nextReview);
            due.setHours(0, 0, 0, 0);

            return due <= current;
        });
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
        let cards = [...state.cards];

        if (state.mode === "due") {
            const dueIds = new Set(
                getDueCards().map(card => card.id)
            );

            cards = cards.filter(card =>
                dueIds.has(card.id)
            );
        }

        if (state.mode === "new") {
            cards = cards.filter(card =>
                !card.lastReviewed
            );
        }

        if (state.mode === "reviewed") {
            cards = cards.filter(card =>
                Boolean(card.lastReviewed)
            );
        }

        if (state.selectedSubject !== "all") {
            cards = cards.filter(card =>
                String(card.subjectId || "") ===
                String(state.selectedSubject)
            );
        }

        if (state.search.trim()) {
            const query = state.search.toLowerCase();

            cards = cards.filter(card =>
                `${card.front} ${card.back} ${card.category || ""}`
                    .toLowerCase()
                    .includes(query)
            );
        }

        return cards;
    }

    /* -----------------------------------------------------
       STATISTICS
    ----------------------------------------------------- */

    function getStats() {
        return {
            total: state.cards.length,
            due: getDueCards().length,
            new: getNewCards().length,
            reviewed: getReviewedCards().length,
            subjects: new Set(
                state.cards.map(card => card.subjectId || "general")
            ).size
        };
    }

    /* -----------------------------------------------------
       INTERFACE
    ----------------------------------------------------- */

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
            <div class="fc-app">

                <style>
                    .fc-app {
                        --fc-primary: #5146E5;
                        --fc-secondary: #27B7A5;
                        --fc-bg: var(--bg-primary, #F5F6FA);
                        --fc-card: var(--bg-card, #FFFFFF);
                        --fc-text: var(--text-primary, #20243A);
                        --fc-muted: var(--text-muted, #777E91);
                        color: var(--fc-text);
                        padding: 8px 0 35px;
                    }

                    .fc-app * {
                        box-sizing: border-box;
                    }

                    .fc-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        flex-wrap: wrap;
                        gap: 15px;
                        margin-bottom: 22px;
                    }

                    .fc-title h2 {
                        margin: 0 0 6px;
                        font-size: 25px;
                        font-weight: 800;
                    }

                    .fc-title p {
                        margin: 0;
                        color: var(--fc-muted);
                        font-size: 13px;
                    }

                    .fc-btn {
                        border: 0;
                        border-radius: 12px;
                        padding: 11px 16px;
                        font-size: 13px;
                        font-weight: 700;
                        cursor: pointer;
                        transition: .2s;
                    }

                    .fc-btn:hover {
                        transform: translateY(-2px);
                    }

                    .fc-primary {
                        background: var(--fc-primary);
                        color: white;
                    }

                    .fc-secondary {
                        background: var(--fc-secondary);
                        color: white;
                    }

                    .fc-light {
                        background: var(--fc-bg);
                        color: var(--fc-text);
                    }

                    .fc-stats {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 12px;
                        margin-bottom: 22px;
                    }

                    .fc-stat {
                        background: var(--fc-card);
                        padding: 17px;
                        border-radius: 16px;
                        border: 1px solid var(--border-color, #E9EAF0);
                    }

                    .fc-stat span {
                        display: block;
                        color: var(--fc-muted);
                        font-size: 12px;
                    }

                    .fc-stat strong {
                        display: block;
                        margin-top: 9px;
                        font-size: 25px;
                    }

                    .fc-toolbar {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 10px;
                        margin-bottom: 17px;
                    }

                    .fc-input,
                    .fc-select,
                    .fc-textarea {
                        width: 100%;
                        padding: 12px 13px;
                        border-radius: 11px;
                        border: 1px solid var(--border-color, #DDD);
                        background: var(--fc-card);
                        color: var(--fc-text);
                        outline: none;
                        font: inherit;
                    }

                    .fc-search {
                        flex: 1;
                        min-width: 170px;
                    }

                    .fc-filter {
                        width: 170px;
                    }

                    .fc-tabs {
                        display: flex;
                        gap: 8px;
                        overflow-x: auto;
                        padding-bottom: 12px;
                        margin-bottom: 15px;
                    }

                    .fc-tab {
                        white-space: nowrap;
                        padding: 9px 14px;
                        border-radius: 20px;
                        background: var(--fc-card);
                        border: 1px solid var(--border-color, #DDD);
                        color: var(--fc-text);
                        font-size: 12px;
                        cursor: pointer;
                    }

                    .fc-tab.active {
                        background: var(--fc-primary);
                        color: white;
                        border-color: var(--fc-primary);
                    }

                    .fc-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 14px;
                    }

                    .fc-card {
                        background: var(--fc-card);
                        border: 1px solid var(--border-color, #E9EAF0);
                        border-radius: 17px;
                        padding: 17px;
                        min-width: 0;
                        transition: .2s;
                    }

                    .fc-card:hover {
                        transform: translateY(-3px);
                        box-shadow: 0 8px 25px rgba(0,0,0,.06);
                    }

                    .fc-card-top {
                        display: flex;
                        justify-content: space-between;
                        gap: 8px;
                        margin-bottom: 13px;
                    }

                    .fc-tag {
                        display: inline-block;
                        background: rgba(81,70,229,.10);
                        color: var(--fc-primary);
                        border-radius: 20px;
                        padding: 5px 9px;
                        font-size: 10px;
                        font-weight: 700;
                    }

                    .fc-card h3 {
                        font-size: 16px;
                        line-height: 1.5;
                        margin: 0 0 9px;
                    }

                    .fc-answer {
                        font-size: 13px;
                        color: var(--fc-muted);
                        line-height: 1.7;
                        white-space: pre-wrap;
                        overflow-wrap: anywhere;
                    }

                    .fc-card-footer {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 8px;
                        flex-wrap: wrap;
                        margin-top: 17px;
                        padding-top: 12px;
                        border-top: 1px solid var(--border-color, #EEE);
                    }

                    .fc-card-actions {
                        display: flex;
                        gap: 7px;
                    }

                    .fc-small-btn {
                        border: 0;
                        border-radius: 8px;
                        padding: 7px 10px;
                        font-size: 11px;
                        cursor: pointer;
                        background: var(--fc-bg);
                        color: var(--fc-text);
                    }

                    .fc-study-panel {
                        background: var(--fc-card);
                        border: 1px solid var(--border-color, #DDD);
                        border-radius: 20px;
                        padding: 22px;
                        margin-bottom: 22px;
                    }

                    .fc-study-top {
                        display: flex;
                        justify-content: space-between;
                        flex-wrap: wrap;
                        gap: 10px;
                        margin-bottom: 18px;
                    }

                    .fc-progress {
                        height: 7px;
                        background: var(--fc-bg);
                        border-radius: 20px;
                        overflow: hidden;
                        margin-bottom: 22px;
                    }

                    .fc-progress div {
                        height: 100%;
                        background: var(--fc-secondary);
                        transition: width .3s;
                    }

                    .fc-flip-card {
                        min-height: 230px;
                        perspective: 1000px;
                        cursor: pointer;
                    }

                    .fc-flip-inner {
                        position: relative;
                        min-height: 230px;
                        transform-style: preserve-3d;
                        transition: transform .55s;
                    }

                    .fc-flip-card.flipped .fc-flip-inner {
                        transform: rotateY(180deg);
                    }

                    .fc-face {
                        position: absolute;
                        inset: 0;
                        min-height: 230px;
                        padding: 25px;
                        border-radius: 18px;
                        display: flex;
                        flex-direction: column;
                        justify-content: center;
                        align-items: center;
                        text-align: center;
                        backface-visibility: hidden;
                        background: linear-gradient(135deg, #5146E5, #766CF4);
                        color: white;
                    }

                    .fc-face small {
                        opacity: .75;
                        font-size: 11px;
                        margin-bottom: 14px;
                    }

                    .fc-face h3 {
                        font-size: 21px;
                        line-height: 1.5;
                        overflow-wrap: anywhere;
                    }

                    .fc-face-back {
                        transform: rotateY(180deg);
                        background: linear-gradient(135deg, #159C91, #27B7A5);
                    }

                    .fc-study-controls {
                        display: flex;
                        justify-content: center;
                        flex-wrap: wrap;
                        gap: 9px;
                        margin-top: 20px;
                    }

                    .fc-rating {
                        display: flex;
                        justify-content: center;
                        flex-wrap: wrap;
                        gap: 8px;
                        margin-top: 15px;
                    }

                    .fc-rating button {
                        border: 0;
                        border-radius: 10px;
                        padding: 10px 13px;
                        cursor: pointer;
                        font-weight: 700;
                        font-size: 12px;
                    }

                    .fc-empty {
                        text-align: center;
                        padding: 45px 15px;
                        background: var(--fc-card);
                        border-radius: 18px;
                        border: 1px dashed var(--border-color, #DDD);
                    }

                    .fc-empty h3 {
                        margin: 12px 0 7px;
                    }

                    .fc-empty p {
                        color: var(--fc-muted);
                        font-size: 13px;
                    }

                    .fc-modal {
                        position: fixed;
                        inset: 0;
                        background: rgba(0,0,0,.55);
                        z-index: 9999;
                        display: none;
                        align-items: center;
                        justify-content: center;
                        padding: 15px;
                    }

                    .fc-modal.open {
                        display: flex;
                    }

                    .fc-modal-box {
                        width: min(100%, 480px);
                        max-height: 90vh;
                        overflow-y: auto;
                        background: var(--fc-card);
                        color: var(--fc-text);
                        border-radius: 18px;
                        padding: 22px;
                    }

                    .fc-modal-box h3 {
                        margin-top: 0;
                    }

                    .fc-form-group {
                        margin-bottom: 14px;
                    }

                    .fc-form-group label {
                        display: block;
                        font-size: 12px;
                        font-weight: 700;
                        margin-bottom: 7px;
                    }

                    .fc-textarea {
                        min-height: 100px;
                        resize: vertical;
                    }

                    .fc-modal-actions {
                        display: flex;
                        justify-content: flex-end;
                        gap: 9px;
                        margin-top: 18px;
                    }

                    @media(max-width:700px) {
                        .fc-stats {
                            grid-template-columns: repeat(2, 1fr);
                        }

                        .fc-grid {
                            grid-template-columns: 1fr;
                        }

                        .fc-filter {
                            width: 100%;
                        }

                        .fc-search {
                            flex-basis: 100%;
                        }

                        .fc-title h2 {
                            font-size: 22px;
                        }

                        .fc-face h3 {
                            font-size: 18px;
                        }
                    }

                    @media(prefers-reduced-motion: reduce) {
                        .fc-app *,
                        .fc-app *::before,
                        .fc-app *::after {
                            animation-duration: .01ms !important;
                            transition-duration: .01ms !important;
                        }
                    }
                </style>

                <div class="fc-header">
                    <div class="fc-title">
                        <h2>🧠 Flashcards</h2>
                        <p>Learn smarter, remember longer.</p>
                    </div>

                    <button class="fc-btn fc-primary"
                        data-action="add">
                        + Create Flashcard
                    </button>
                </div>

                <div class="fc-stats">
                    <div class="fc-stat">
                        <span>Total Cards</span>
                        <strong id="fc-total">0</strong>
                    </div>

                    <div class="fc-stat">
                        <span>Due Today</span>
                        <strong id="fc-due">0</strong>
                    </div>

                    <div class="fc-stat">
                        <span>New Cards</span>
                        <strong id="fc-new">0</strong>
                    </div>

                    <div class="fc-stat">
                        <span>Reviewed</span>
                        <strong id="fc-reviewed">0</strong>
                    </div>
                </div>

                <div class="fc-study-panel">

                    <div class="fc-study-top">
                        <div>
                            <strong>Study Session</strong>
                            <p style="font-size:12px;color:var(--fc-muted);margin:5px 0 0">
                                Practice your knowledge.
                            </p>
                        </div>

                        <button class="fc-btn fc-secondary"
                            data-action="start-study">
                            ▶ Start Studying
                        </button>
                    </div>

                    <div id="fc-study-area">
                        <div class="fc-empty">
                            <div style="font-size:35px">📚</div>
                            <h3>Ready to Learn?</h3>
                            <p>Start a study session to review your flashcards.</p>
                        </div>
                    </div>

                </div>

                <div class="fc-header">
                    <div class="fc-title">
                        <h2 style="font-size:19px">My Flashcards</h2>
                        <p>Manage your learning collection.</p>
                    </div>
                </div>

                <div class="fc-toolbar">
                    <input
                        class="fc-input fc-search"
                        id="fc-search"
                        placeholder="Search your flashcards..."
                    >

                    <select class="fc-select fc-filter"
                        id="fc-subject-filter">

                        <option value="all">All Subjects</option>
                        ${getSubjectOptions()}
                    </select>
                </div>

                <div class="fc-tabs">
                    <button class="fc-tab active"
                        data-mode="all">All Cards</button>

                    <button class="fc-tab"
                        data-mode="due">Due Today</button>

                    <button class="fc-tab"
                        data-mode="new">New Cards</button>

                    <button class="fc-tab"
                        data-mode="reviewed">Reviewed</button>
                </div>

                <div id="fc-card-list" class="fc-grid"></div>

                <div class="fc-modal" id="fc-modal">
                    <div class="fc-modal-box">
                        <h3 id="fc-modal-title">Create Flashcard</h3>

                        <form id="fc-form">

                            <div class="fc-form-group">
                                <label for="fc-front">Question / Front</label>
                                <textarea
                                    class="fc-textarea"
                                    id="fc-front"
                                    required
                                    maxlength="2000"
                                    placeholder="Write your question..."
                                ></textarea>
                            </div>

                            <div class="fc-form-group">
                                <label for="fc-back">Answer / Back</label>
                                <textarea
                                    class="fc-textarea"
                                    id="fc-back"
                                    required
                                    maxlength="4000"
                                    placeholder="Write the answer..."
                                ></textarea>
                            </div>

                            <div class="fc-form-group">
                                <label for="fc-subject">Subject</label>

                                <select class="fc-select"
                                    id="fc-subject">

                                    <option value="">General</option>
                                    ${getSubjectOptions()}
                                </select>
                            </div>

                            <div class="fc-form-group">
                                <label for="fc-category">Category / Topic</label>

                                <input
                                    class="fc-input"
                                    id="fc-category"
                                    maxlength="100"
                                    placeholder="e.g. Biology"
                                >
                            </div>

                            <div class="fc-modal-actions">
                                <button type="button"
                                    class="fc-btn fc-light"
                                    data-action="close-modal">
                                    Cancel
                                </button>

                                <button type="submit"
                                    class="fc-btn fc-primary">
                                    Save Flashcard
                                </button>
                            </div>

                        </form>
                    </div>
                </div>

            </div>
        `;

        return true;
    }

    /* -----------------------------------------------------
       RENDER STATISTICS
    ----------------------------------------------------- */

    function renderStats() {
        const stats = getStats();

        $("#fc-total").textContent = stats.total;
        $("#fc-due").textContent = stats.due;
        $("#fc-new").textContent = stats.new;
        $("#fc-reviewed").textContent = stats.reviewed;
    }

    /* -----------------------------------------------------
       RENDER CARD LIST
    ----------------------------------------------------- */

    function renderCards() {
        const container = $("#fc-card-list");

        if (!container) return;

        const cards = getFilteredCards();

        if (!cards.length) {
            container.innerHTML = `
                <div class="fc-empty"
                    style="grid-column:1/-1">

                    <div style="font-size:35px">🗂️</div>

                    <h3>No Flashcards Found</h3>

                    <p>
                        Create a flashcard or change your search filters.
                    </p>

                    <button class="fc-btn fc-primary"
                        data-action="add">
                        Create Your First Card
                    </button>
                </div>
            `;

            return;
        }

        container.innerHTML = cards.map(card => `
            <article class="fc-card">

                <div class="fc-card-top">
                    <span class="fc-tag">
                        ${escapeHTML(
                            card.category || getSubjectName(card.subjectId)
                        )}
                    </span>

                    <span style="font-size:11px;color:var(--fc-muted)">
                        ${card.lastReviewed ? "Reviewed" : "New"}
                    </span>
                </div>

                <h3>${escapeHTML(card.front)}</h3>

                <div class="fc-answer">
                    ${escapeHTML(card.back)}
                </div>

                <div class="fc-card-footer">

                    <span style="font-size:11px;color:var(--fc-muted)">
                        ${escapeHTML(getSubjectName(card.subjectId))}
                        <br>
                        Due: ${formatDate(card.nextReview)}
                    </span>

                    <div class="fc-card-actions">

                        <button class="fc-small-btn"
                            data-action="edit"
                            data-id="${escapeHTML(card.id)}">
                            Edit
                        </button>

                        <button class="fc-small-btn"
                            data-action="study-one"
                            data-id="${escapeHTML(card.id)}">
                            Study
                        </button>

                        <button class="fc-small-btn"
                            data-action="delete"
                            data-id="${escapeHTML(card.id)}">
                            Delete
                        </button>

                    </div>
                </div>

            </article>
        `).join("");
    }

    /* -----------------------------------------------------
       CREATE / EDIT CARD
    ----------------------------------------------------- */

    function openModal(card = null) {
        state.editingId = card ? card.id : null;

        $("#fc-modal-title").textContent = card
            ? "Edit Flashcard"
            : "Create Flashcard";

        $("#fc-front").value = card ? card.front : "";
        $("#fc-back").value = card ? card.back : "";
        $("#fc-subject").value = card
            ? card.subjectId || ""
            : "";

        $("#fc-category").value = card
            ? card.category || ""
            : "";

        $("#fc-modal").classList.add("open");
    }

    function closeModal() {
        $("#fc-modal").classList.remove("open");
        $("#fc-form").reset();
        state.editingId = null;
    }

    function saveCard(event) {
        event.preventDefault();

        const front = $("#fc-front").value.trim();
        const back = $("#fc-back").value.trim();

        if (!front || !back) {
            notify("Please fill in both question and answer.", "error");
            return;
        }

        const existing = state.cards.find(card =>
            card.id === state.editingId
        );

        const card = {
            id: existing ? existing.id : uid(),
            front,
            back,
            subjectId: $("#fc-subject").value,
            category: $("#fc-category").value.trim(),

            createdAt: existing
                ? existing.createdAt
                : new Date().toISOString(),

            lastReviewed: existing
                ? existing.lastReviewed || null
                : null,

            nextReview: existing
                ? existing.nextReview || null
                : null,

            reviewCount: existing
                ? Number(existing.reviewCount || 0)
                : 0,

            interval: existing
                ? Number(existing.interval || 0)
                : 0,

            ease: existing
                ? Number(existing.ease || 2.5)
                : 2.5
        };

        if (existing) {
            state.cards = state.cards.map(item =>
                item.id === existing.id ? card : item
            );
        } else {
            state.cards.unshift(card);
        }

        if (!saveCards()) return;

        closeModal();
        renderAll();

        notify(
            existing
                ? "Flashcard updated successfully."
                : "Flashcard created successfully."
        );
    }

    /* -----------------------------------------------------
       DELETE CARD
    ----------------------------------------------------- */

    function deleteCard(id) {
        const card = state.cards.find(item =>
            item.id === id
        );

        if (!card) return;

        const confirmed = window.confirm(
            "Are you sure you want to delete this flashcard?"
        );

        if (!confirmed) return;

        state.cards = state.cards.filter(item =>
            item.id !== id
        );

        saveCards();

        renderAll();

        notify("Flashcard deleted.");
    }

    /* -----------------------------------------------------
       STUDY SESSION
    ----------------------------------------------------- */

    function startStudy(cards = null) {
        const selected = cards || getDueCards();

        if (!selected.length) {
            notify("No cards available for this study session.", "info");
            return;
        }

        state.studyCards = selected.map(card => ({ ...card }));
        state.currentCard = 0;
        state.isFlipped = false;

        renderStudy();
    }

    function renderStudy() {
        const container = $("#fc-study-area");

        if (!container) return;

        if (!state.studyCards.length) {
            container.innerHTML = `
                <div class="fc-empty">
                    <div style="font-size:35px">🎉</div>
                    <h3>Session Completed!</h3>
                    <p>You have finished this study session.</p>

                    <button class="fc-btn fc-primary"
                        data-action="show-all">
                        View All Cards
                    </button>
                </div>
            `;

            return;
        }

        const card = state.studyCards[state.currentCard];

        if (!card) return;

        const progress =
            ((state.currentCard + 1) / state.studyCards.length) * 100;

        container.innerHTML = `
            <div class="fc-study-top">
                <span>
                    Card ${state.currentCard + 1}
                    of ${state.studyCards.length}
                </span>

                <button class="fc-small-btn"
                    data-action="end-study">
                    End Session
                </button>
            </div>

            <div class="fc-progress">
                <div style="width:${progress}%"></div>
            </div>

            <div class="fc-flip-card"
                id="fc-flip-card"
                data-action="flip">

                <div class="fc-flip-inner">

                    <div class="fc-face">
                        <small>QUESTION</small>
                        <h3>${escapeHTML(card.front)}</h3>
                        <small>Tap to reveal answer</small>
                    </div>

                    <div class="fc-face fc-face-back">
                        <small>ANSWER</small>
                        <h3>${escapeHTML(card.back)}</h3>
                        <small>Tap to return</small>
                    </div>

                </div>
            </div>

            <div class="fc-study-controls">
                <button class="fc-btn fc-light"
                    data-action="previous">
                    ← Previous
                </button>

                <button class="fc-btn fc-light"
                    data-action="flip">
                    Flip Card
                </button>

                <button class="fc-btn fc-light"
                    data-action="next">
                    Next →
                </button>
            </div>

            <div id="fc-rating-area" style="display:none">

                <p style="text-align:center;font-size:12px">
                    How well did you remember?
                </p>

                <div class="fc-rating">

                    <button style="background:#FFE3E3;color:#B42318"
                        data-action="rate"
                        data-rating="again">
                        Again
                    </button>

                    <button style="background:#FFF0D5;color:#9A6500"
                        data-action="rate"
                        data-rating="hard">
                        Hard
                    </button>

                    <button style="background:#DDF7EC;color:#087A50"
                        data-action="rate"
                        data-rating="good">
                        Good
                    </button>

                    <button style="background:#E4E5FF;color:#5146E5"
                        data-action="rate"
                        data-rating="easy">
                        Easy
                    </button>

                </div>
            </div>
        `;

        state.isFlipped = false;
    }

    function flipCard() {
        if (!state.studyCards.length) return;

        const cardElement = $("#fc-flip-card");

        if (!cardElement) return;

        state.isFlipped = !state.isFlipped;

        cardElement.classList.toggle(
            "flipped",
            state.isFlipped
        );

        const ratingArea = $("#fc-rating-area");

        if (ratingArea) {
            ratingArea.style.display =
                state.isFlipped ? "block" : "none";
        }
    }

    function moveCard(direction) {
        const next = state.currentCard + direction;

        if (next < 0 || next >= state.studyCards.length) {
            return;
        }

        state.currentCard = next;
        renderStudy();
    }

    /* -----------------------------------------------------
       SPACED REPETITION
    ----------------------------------------------------- */

    function rateCard(rating) {
        const current = state.studyCards[state.currentCard];

        if (!current) return;

        const original = state.cards.find(card =>
            card.id === current.id
        );

        if (!original) return;

        let interval = Number(original.interval || 0);
        let ease = Number(original.ease || 2.5);

        switch (rating) {
            case "again":
                interval = 0;
                ease = Math.max(1.3, ease - 0.2);
                break;

            case "hard":
                interval = Math.max(1, Math.ceil(
                    interval === 0 ? 1 : interval * 1.2
                ));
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

        nextDate.setDate(
            nextDate.getDate() + interval
        );

        original.interval = interval;
        original.ease = ease;
        original.reviewCount =
            Number(original.reviewCount || 0) + 1;

        original.lastReviewed = new Date().toISOString();
        original.nextReview = nextDate.toISOString();

        saveCards();

        state.currentCard++;

        if (state.currentCard >= state.studyCards.length) {
            state.studyCards = [];
            state.currentCard = 0;

            renderStudy();
            renderAll();

            notify("Study session completed!");
            return;
        }

        renderStudy();
        renderStats();
        renderCards();
    }

    /* -----------------------------------------------------
       EVENT HANDLERS
    ----------------------------------------------------- */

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

            case "start-study":
                startStudy();
                break;

            case "study-one": {
                const card = state.cards.find(item =>
                    item.id === id
                );

                if (card) startStudy([card]);
                break;
            }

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
                state.studyCards = [];
                state.currentCard = 0;
                renderStudy();
                break;

            case "show-all":
                renderStudy();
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
            const actionElement = event.target.closest(
                "[data-action]"
            );

            if (actionElement &&
                container.contains(actionElement)) {

                handleAction(
                    actionElement.dataset.action,
                    actionElement
                );

                return;
            }

            const tab = event.target.closest("[data-mode]");

            if (tab) {
                state.mode = tab.dataset.mode;

                $$(".fc-tab", container).forEach(button => {
                    button.classList.toggle(
                        "active",
                        button === tab
                    );
                });

                renderCards();
            }
        });

        $("#fc-form").addEventListener(
            "submit",
            saveCard
        );

        $("#fc-search").addEventListener("input", event => {
            state.search = event.target.value;
            renderCards();
        });

        $("#fc-subject-filter").addEventListener(
            "change",
            event => {
                state.selectedSubject = event.target.value;
                renderCards();
            }
        );

        $("#fc-modal").addEventListener("click", event => {
            if (event.target.id === "fc-modal") {
                closeModal();
            }
        });
    }

    /* -----------------------------------------------------
       RENDER ALL
    ----------------------------------------------------- */

    function renderAll() {
        renderStats();
        renderCards();
    }

    /* -----------------------------------------------------
       INITIALIZATION
    ----------------------------------------------------- */

    function init() {
        if (!window.FocuslyStorage) {
            console.warn(
                "FocuslyStorage is not ready. Flashcards initialization postponed."
            );

            setTimeout(init, 500);
            return;
        }

        if (!createInterface()) return;

        loadCards();
        bindEvents();
        renderAll();
        renderStudy();

        console.log("Focusly Flashcards initialized.");
    }

    /* -----------------------------------------------------
       PUBLIC API
    ----------------------------------------------------- */

    window.FocuslyFlashcards = {
        init,
        refresh: renderAll,
        getCards: () => [...state.cards],
        getDueCards,
        getStats,
        startStudy
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();