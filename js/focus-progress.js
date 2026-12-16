/* =========================================================
   FOCUSLY — FOCUS PROGRESS & ANALYTICS
   File: js/focus-progress.js
   Version: 2.0.0

   Features:
   - Chapter selection for focus sessions
   - Subject-wise study analytics
   - Chapter-wise study analytics
   - Today's focus statistics
   - Completed session tracking
   - Responsive premium analytics panel
   - Dark mode support
   - Duplicate initialization protection
   - LocalStorage through FocuslyStorage only
   ========================================================= */

(() => {
    "use strict";

    if (window.FocuslyProgress) return;

    const STORAGE = window.FocuslyStorage;

    const CONFIG = {
        chapterKey: "focusly_focus_chapter_v2",
        styleId: "focusly-progress-styles",
        panelId: "focusly-analytics-panel",
        chapterFieldId: "focusly-chapter-field",
        chapterSelectId: "focusly-chapter-select"
    };

    let initialized = false;
    let refreshTimer = null;

    /* =====================================================
       1. HELPERS
       ===================================================== */

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getCollection(name) {
        const storage = getStorage();

        if (!storage || typeof storage.getAllItems !== "function") {
            return [];
        }

        try {
            const result = storage.getAllItems(name);
            return Array.isArray(result) ? result : [];
        } catch (error) {
            console.warn("[Focusly Progress] Could not read:", name, error);
            return [];
        }
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function localDateKey(value = new Date()) {
        const date = value instanceof Date ? value : new Date(value);

        if (Number.isNaN(date.getTime())) return "";

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function isToday(value) {
        if (!value) return false;

        return localDateKey(value) === localDateKey();
    }

    function formatMinutes(minutes) {
        const total = Math.max(0, Math.round(Number(minutes) || 0));
        const hours = Math.floor(total / 60);
        const remaining = total % 60;

        if (hours > 0) {
            return `${hours}h ${remaining}m`;
        }

        return `${remaining}m`;
    }

    function getSelectedChapter() {
        const select = document.getElementById(CONFIG.chapterSelectId);
        return select ? select.value : "";
    }

    function saveSelectedChapter(id) {
        try {
            localStorage.setItem(CONFIG.chapterKey, id || "");
        } catch (error) {
            console.warn("[Focusly Progress] Could not save chapter selection.");
        }
    }

    function getSavedChapter() {
        try {
            return localStorage.getItem(CONFIG.chapterKey) || "";
        } catch (error) {
            return "";
        }
    }

    /* =====================================================
       2. STYLES
       ===================================================== */

    function injectStyles() {
        if (document.getElementById(CONFIG.styleId)) return;

        const style = document.createElement("style");
        style.id = CONFIG.styleId;

        style.textContent = `
            #${CONFIG.chapterFieldId} {
                display: grid;
                gap: 7px;
                min-width: 0;
                margin-top: 14px;
            }

            #${CONFIG.chapterFieldId} label {
                font-size: .82rem;
                font-weight: 700;
                color: var(--text-primary, #172b4d);
            }

            #${CONFIG.chapterSelectId} {
                width: 100%;
                min-width: 0;
                min-height: 46px;
                padding: 10px 12px;
                border: 1px solid var(--border-color, #dce3ec);
                border-radius: 12px;
                background: var(--surface, #fff);
                color: var(--text-primary, #172b4d);
                font: inherit;
                outline: none;
            }

            #${CONFIG.chapterSelectId}:focus {
                border-color: #6366f1;
                box-shadow: 0 0 0 3px rgba(99,102,241,.14);
            }

            #${CONFIG.chapterFieldId} small {
                font-size: .72rem;
                line-height: 1.45;
                color: var(--text-muted, #718096);
            }

            #${CONFIG.panelId} {
                width: 100%;
                margin-top: 22px;
                padding: 22px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 22px;
                background:
                    radial-gradient(circle at 100% 0%, rgba(99,102,241,.12), transparent 35%),
                    radial-gradient(circle at 0% 100%, rgba(20,184,166,.10), transparent 35%),
                    var(--surface, #fff);
                box-shadow: var(--shadow-sm, 0 8px 28px rgba(15,23,42,.05));
                color: var(--text-primary, #172b4d);
                overflow: hidden;
            }

            #${CONFIG.panelId} .fp-heading {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                flex-wrap: wrap;
                margin-bottom: 20px;
            }

            #${CONFIG.panelId} .fp-heading h2 {
                margin: 3px 0 5px;
                font-size: 1.3rem;
                font-weight: 800;
            }

            #${CONFIG.panelId} .fp-heading p {
                margin: 0;
                color: var(--text-muted, #718096);
                font-size: .83rem;
            }

            #${CONFIG.panelId} .fp-eyebrow {
                font-size: .68rem;
                font-weight: 800;
                letter-spacing: .12em;
                color: #6366f1;
            }

            #${CONFIG.panelId} .fp-stats {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 13px;
                margin-bottom: 24px;
            }

            #${CONFIG.panelId} .fp-stat {
                min-width: 0;
                padding: 17px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 17px;
                background: var(--surface, #fff);
                transition: transform .2s ease, box-shadow .2s ease;
            }

            #${CONFIG.panelId} .fp-stat:hover {
                transform: translateY(-3px);
                box-shadow: 0 10px 24px rgba(99,102,241,.10);
            }

            #${CONFIG.panelId} .fp-stat span {
                display: block;
                margin-bottom: 9px;
                color: var(--text-muted, #718096);
                font-size: .76rem;
            }

            #${CONFIG.panelId} .fp-stat strong {
                display: block;
                font-size: clamp(1.25rem, 3vw, 1.8rem);
                font-weight: 800;
                overflow-wrap: anywhere;
            }

            #${CONFIG.panelId} .fp-section {
                margin-top: 22px;
            }

            #${CONFIG.panelId} .fp-section-title {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                margin-bottom: 13px;
            }

            #${CONFIG.panelId} .fp-section-title h3 {
                margin: 0;
                font-size: 1rem;
                font-weight: 800;
            }

            #${CONFIG.panelId} .fp-section-title span {
                font-size: .75rem;
                color: var(--text-muted, #718096);
            }

            #${CONFIG.panelId} .fp-list {
                display: grid;
                gap: 12px;
            }

            #${CONFIG.panelId} .fp-item {
                min-width: 0;
                padding: 13px 14px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 14px;
                background: var(--surface, #fff);
            }

            #${CONFIG.panelId} .fp-item-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                margin-bottom: 9px;
            }

            #${CONFIG.panelId} .fp-item-name {
                min-width: 0;
                font-size: .85rem;
                font-weight: 700;
                overflow-wrap: anywhere;
            }

            #${CONFIG.panelId} .fp-item-time {
                flex-shrink: 0;
                font-size: .78rem;
                font-weight: 800;
            }

            #${CONFIG.panelId} .fp-track {
                height: 8px;
                border-radius: 20px;
                background: var(--border-color, #e5e7eb);
                overflow: hidden;
            }

            #${CONFIG.panelId} .fp-fill {
                height: 100%;
                width: 0;
                border-radius: inherit;
                background: linear-gradient(90deg, #6366f1, #22c5b5);
                transition: width .6s ease;
            }

            #${CONFIG.panelId} .fp-empty {
                padding: 20px;
                border: 1px dashed var(--border-color, #dce3ec);
                border-radius: 14px;
                color: var(--text-muted, #718096);
                text-align: center;
                font-size: .83rem;
            }

            [data-theme="dark"] #${CONFIG.panelId},
            .dark-theme #${CONFIG.panelId} {
                border-color: rgba(148,163,184,.2);
            }

            @media (max-width: 600px) {
                #${CONFIG.panelId} {
                    padding: 16px;
                    border-radius: 17px;
                }

                #${CONFIG.panelId} .fp-stats {
                    grid-template-columns: 1fr;
                    gap: 9px;
                }

                #${CONFIG.panelId} .fp-stat {
                    padding: 13px;
                }
            }

            @media (prefers-reduced-motion: reduce) {
                #${CONFIG.panelId} *,
                #${CONFIG.chapterFieldId} * {
                    animation: none !important;
                    transition: none !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       3. CHAPTER SELECTOR
       ===================================================== */

    function getSubjects() {
        if (
            window.FocuslySubjects &&
            typeof window.FocuslySubjects.getSubjects === "function"
        ) {
            try {
                return window.FocuslySubjects.getSubjects();
            } catch (error) {
                console.warn("[Focusly Progress] Subject API unavailable.", error);
            }
        }

        return getCollection("subjects");
    }

    function getChapters() {
        if (
            window.FocuslySubjects &&
            typeof window.FocuslySubjects.getChapters === "function"
        ) {
            try {
                return window.FocuslySubjects.getChapters();
            } catch (error) {
                console.warn("[Focusly Progress] Chapter API unavailable.", error);
            }
        }

        return getCollection("chapters");
    }

    function createChapterSelector() {
        const fields = document.querySelector(
            "#page-timer .timer-context-fields"
        );

        if (!fields) return;

        if (document.getElementById(CONFIG.chapterFieldId)) return;

        const wrapper = document.createElement("div");
        wrapper.className = "timer-context-field";
        wrapper.id = CONFIG.chapterFieldId;

        wrapper.innerHTML = `
            <label for="${CONFIG.chapterSelectId}">
                Study chapter <span>(optional)</span>
            </label>

            <select id="${CONFIG.chapterSelectId}" name="study-chapter">
                <option value="">General / No specific chapter</option>
            </select>

            <small>
                Choose a chapter to track your progress more accurately.
            </small>
        `;

        fields.appendChild(wrapper);

        const select = document.getElementById(CONFIG.chapterSelectId);

        select.addEventListener("change", () => {
            saveSelectedChapter(select.value);
        });

        const subjectSelect = document.getElementById("timer-subject");

        if (subjectSelect) {
            subjectSelect.addEventListener("change", renderChapterOptions);
        }

        renderChapterOptions();
    }

    function renderChapterOptions() {
        const select = document.getElementById(CONFIG.chapterSelectId);
        const subjectSelect = document.getElementById("timer-subject");

        if (!select || !subjectSelect) return;

        const subjectId = subjectSelect.value;
        const chapters = getChapters().filter(chapter =>
            String(chapter.subjectId) === String(subjectId)
        );

        const previousValue = select.value || getSavedChapter();

        select.innerHTML = `
            <option value="">General / No specific chapter</option>
            ${chapters.map(chapter => `
                <option value="${escapeHTML(chapter.id)}">
                    ${escapeHTML(chapter.title || "Untitled chapter")}
                </option>
            `).join("")}
        `;

        const matchingChapter = chapters.find(
            chapter => String(chapter.id) === String(previousValue)
        );

        select.value = matchingChapter ? matchingChapter.id : "";

        saveSelectedChapter(select.value);
    }

    /* =====================================================
       4. SESSION CHAPTER TRACKING
       ===================================================== */

    function attachChapterToCompletedSession(event) {
        const detail = event.detail || {};

        if (detail.mode !== "focus") return;

        const session = detail.session;

        if (!session || !session.id) {
            console.warn(
                "[Focusly Progress] Completed session ID unavailable."
            );
            return;
        }

        const chapterId = getSelectedChapter();

        if (!chapterId) return;

        const chapter = getChapters().find(
            item => String(item.id) === String(chapterId)
        );

        if (!chapter) return;

        const storage = getStorage();

        if (!storage || typeof storage.updateItem !== "function") return;

        try {
            storage.updateItem("studySessions", session.id, {
                chapterId: chapter.id,
                chapter: chapter.title,
                subjectId: session.subjectId || chapter.subjectId
            });

            refresh();
        } catch (error) {
            console.error(
                "[Focusly Progress] Could not attach chapter to session.",
                error
            );
        }
    }

    /* =====================================================
       5. ANALYTICS CALCULATIONS
       ===================================================== */

    function getAnalytics() {
        const sessions = getCollection("studySessions");
        const subjects = getSubjects();
        const chapters = getChapters();

        const todaySessions = sessions.filter(session =>
            isToday(session.completedAt || session.createdAt)
        );

        const todayMinutes = todaySessions.reduce(
            (total, session) =>
                total + (Number(session.durationMinutes) || 0),
            0
        );

        const subjectMap = new Map();
        const chapterMap = new Map();

        sessions.forEach(session => {
            const minutes = Number(session.durationMinutes) || 0;

            if (minutes <= 0) return;

            const subjectId = session.subjectId || "general";
            const subjectName =
                session.subject ||
                subjects.find(item => item.id === subjectId)?.name ||
                "General Study";

            if (!subjectMap.has(subjectId)) {
                subjectMap.set(subjectId, {
                    id: subjectId,
                    name: subjectName,
                    minutes: 0
                });
            }

            subjectMap.get(subjectId).minutes += minutes;

            if (session.chapterId) {
                const chapterId = session.chapterId;

                const chapterName =
                    session.chapter ||
                    chapters.find(item => item.id === chapterId)?.title ||
                    "Untitled chapter";

                if (!chapterMap.has(chapterId)) {
                    chapterMap.set(chapterId, {
                        id: chapterId,
                        name: chapterName,
                        minutes: 0
                    });
                }

                chapterMap.get(chapterId).minutes += minutes;
            }
        });

        const todaySubjects = new Set(
            todaySessions
                .map(session => session.subjectId)
                .filter(Boolean)
        );

        return {
            todayMinutes,
            todaySessions: todaySessions.length,
            todaySubjects: todaySubjects.size,

            subjects: Array.from(subjectMap.values())
                .sort((a, b) => b.minutes - a.minutes),

            chapters: Array.from(chapterMap.values())
                .sort((a, b) => b.minutes - a.minutes)
        };
    }

    /* =====================================================
       6. ANALYTICS PANEL
       ===================================================== */

    function createAnalyticsPanel() {
        if (document.getElementById(CONFIG.panelId)) return;

        const timerLayout = document.querySelector(
            "#page-timer .timer-layout"
        );

        if (!timerLayout) return;

        const panel = document.createElement("section");
        panel.id = CONFIG.panelId;
        panel.setAttribute("aria-label", "Focus analytics");

        panel.innerHTML = `
            <div class="fp-heading">
                <div>
                    <span class="fp-eyebrow">YOUR LEARNING INSIGHTS</span>
                    <h2>Focus Analytics</h2>
                    <p>Understand how your study time is progressing.</p>
                </div>
            </div>

            <div class="fp-stats">
                <article class="fp-stat">
                    <span>Today's focus time</span>
                    <strong id="fp-today-time">0m</strong>
                </article>

                <article class="fp-stat">
                    <span>Completed sessions today</span>
                    <strong id="fp-today-sessions">0</strong>
                </article>

                <article class="fp-stat">
                    <span>Subjects studied today</span>
                    <strong id="fp-today-subjects">0</strong>
                </article>
            </div>

            <div class="fp-section">
                <div class="fp-section-title">
                    <h3>Subject-wise progress</h3>
                    <span>All recorded sessions</span>
                </div>
                <div class="fp-list" id="fp-subject-list"></div>
            </div>

            <div class="fp-section">
                <div class="fp-section-title">
                    <h3>Chapter-wise progress</h3>
                    <span>All recorded sessions</span>
                </div>
                <div class="fp-list" id="fp-chapter-list"></div>
            </div>
        `;

        timerLayout.insertAdjacentElement("afterend", panel);
    }

    function renderProgressList(elementId, items) {
        const container = document.getElementById(elementId);

        if (!container) return;

        if (!items.length) {
            container.innerHTML = `
                <div class="fp-empty">
                    No study data yet. Complete a focus session to see your progress.
                </div>
            `;
            return;
        }

        const maximum = Math.max(
            1,
            ...items.map(item => item.minutes)
        );

        container.innerHTML = items.map(item => {
            const percentage = Math.min(
                100,
                Math.max(3, (item.minutes / maximum) * 100)
            );

            return `
                <div class="fp-item">
                    <div class="fp-item-top">
                        <span class="fp-item-name">
                            ${escapeHTML(item.name)}
                        </span>

                        <span class="fp-item-time">
                            ${formatMinutes(item.minutes)}
                        </span>
                    </div>

                    <div class="fp-track">
                        <div class="fp-fill"
                             style="width:${percentage.toFixed(1)}%">
                        </div>
                    </div>
                </div>
            `;
        }).join("");
    }

    function refresh() {
        createChapterSelector();
        createAnalyticsPanel();

        const analytics = getAnalytics();

        const todayTime = document.getElementById("fp-today-time");
        const todaySessions = document.getElementById("fp-today-sessions");
        const todaySubjects = document.getElementById("fp-today-subjects");

        if (todayTime) {
            todayTime.textContent = formatMinutes(analytics.todayMinutes);
        }

        if (todaySessions) {
            todaySessions.textContent = analytics.todaySessions;
        }

        if (todaySubjects) {
            todaySubjects.textContent = analytics.todaySubjects;
        }

        renderProgressList("fp-subject-list", analytics.subjects);
        renderProgressList("fp-chapter-list", analytics.chapters);
    }

    /* =====================================================
       7. INITIALIZATION
       ===================================================== */

    function init() {
        if (initialized) {
            refresh();
            return;
        }

        if (!getStorage()) {
            console.warn("[Focusly Progress] Storage is not ready.");
            return;
        }

        initialized = true;

        injectStyles();
        createChapterSelector();
        createAnalyticsPanel();
        refresh();

        window.addEventListener(
            "focusly:timer-completed",
            attachChapterToCompletedSession
        );

        window.addEventListener(
            "focusly:storage-updated",
            () => {
                clearTimeout(refreshTimer);

                refreshTimer = setTimeout(refresh, 150);
            }
        );

        window.addEventListener("focusly:subjects-updated", refresh);

        console.info("[Focusly Progress] Initialized.");
    }

    /* =====================================================
       8. PUBLIC API
       ===================================================== */

    window.FocuslyProgress = {
        init,
        refresh,
        getAnalytics,
        getSelectedChapter
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
        init();
    }

})();