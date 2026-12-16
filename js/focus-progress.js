/* =========================================================
   FOCUSLY — FOCUS PROGRESS & CHAPTER TRACKING
   File: js/focus-progress.js

   Features:
   - Subject-based chapter selection
   - Chapter-wise completed study tracking
   - Subject-wise focus analytics
   - Today's focus summary
   - LocalStorage persistence
   - Integrates with existing Focusly Timer
   ========================================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "focusly_focus_chapter_v1";

    const SELECTORS = {
        page: "#page-timer",
        subject: "#timer-subject",
        context: ".timer-session-context",
        contextFields: ".timer-context-fields",
        timerPanel: ".timer-panel"
    };

    let selectedChapterId = "";
    let initialized = false;

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getSubjectsAPI() {
        return window.FocuslySubjects || null;
    }

    function getElement(selector) {
        return document.querySelector(selector);
    }

    function getSubjects() {
        try {
            return getStorage()?.getAllItems?.("subjects") || [];
        } catch (error) {
            console.warn("[Focus Progress] Subjects unavailable.", error);
            return [];
        }
    }

    function getChapters() {
        try {
            const api = getSubjectsAPI();

            if (typeof api?.getChapters === "function") {
                return api.getChapters();
            }

            return getStorage()?.getAllItems?.("chapters") || [];
        } catch (error) {
            console.warn("[Focus Progress] Chapters unavailable.", error);
            return [];
        }
    }

    function getSessions() {
        try {
            return getStorage()?.getAllItems?.("studySessions") || [];
        } catch (error) {
            console.warn("[Focus Progress] Sessions unavailable.", error);
            return [];
        }
    }

    function getSelectedSubjectId() {
        return getElement(SELECTORS.subject)?.value || "";
    }

    function getSelectedChapter() {
        return getChapters().find(
            chapter => chapter.id === selectedChapterId
        ) || null;
    }

    function loadSelection() {
        try {
            const saved = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "{}"
            );

            selectedChapterId = saved.chapterId || "";
        } catch (error) {
            selectedChapterId = "";
        }
    }

    function saveSelection() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    chapterId: selectedChapterId
                })
            );
        } catch (error) {
            console.warn("[Focus Progress] Selection could not be saved.");
        }
    }

    /* =====================================================
       1. CHAPTER SELECTOR
       ===================================================== */

    function createChapterSelector() {
        const fields = getElement(SELECTORS.contextFields);

        if (!fields || document.getElementById("timer-chapter")) {
            return;
        }

        const wrapper = document.createElement("div");

        wrapper.className = "timer-context-field";
        wrapper.id = "focus-chapter-field";

        wrapper.innerHTML = `
            <label for="timer-chapter">
                Chapter
                <span>Optional</span>
            </label>

            <select id="timer-chapter">
                <option value="">Select a chapter</option>
            </select>

            <small>
                Choose the chapter you are studying in this session.
            </small>
        `;

        fields.appendChild(wrapper);

        const select = document.getElementById("timer-chapter");

        select.addEventListener("change", function () {
            selectedChapterId = this.value || "";
            saveSelection();
        });
    }

    function populateChapters() {
        const select = document.getElementById("timer-chapter");

        if (!select) return;

        const subjectId = getSelectedSubjectId();

        const currentValue = selectedChapterId;

        const chapters = getChapters().filter(chapter => {
            return (
                chapter.subjectId === subjectId &&
                !chapter.archived
            );
        });

        select.innerHTML = `
            <option value="">Select a chapter</option>
        `;

        if (!subjectId) {
            select.innerHTML = `
                <option value="">Choose a subject first</option>
            `;

            select.disabled = true;
            selectedChapterId = "";
            saveSelection();

            return;
        }

        select.disabled = false;

        chapters.forEach(chapter => {
            if (!chapter.id) return;

            const option = document.createElement("option");

            option.value = chapter.id;
            option.textContent = chapter.title || "Untitled Chapter";

            select.appendChild(option);
        });

        const validSelection = chapters.some(
            chapter => chapter.id === currentValue
        );

        selectedChapterId = validSelection ? currentValue : "";

        select.value = selectedChapterId;

        saveSelection();
    }

    /* =====================================================
       2. SESSION INTEGRATION
       ===================================================== */

    function updateCompletedSession(event) {
        const detail = event.detail || {};

        if (detail.mode !== "focus") return;

        const session = detail.session;

        if (!session?.id) {
            console.warn(
                "[Focus Progress] Completed session has no ID."
            );
            return;
        }

        const chapter = getSelectedChapter();

        if (!chapter) return;

        const storage = getStorage();

        if (typeof storage?.updateItem !== "function") {
            console.warn(
                "[Focus Progress] Storage update API unavailable."
            );
            return;
        }

        try {
            storage.updateItem(
                "studySessions",
                session.id,
                {
                    chapterId: chapter.id,
                    chapter: chapter.title,
                    subjectId: getSelectedSubjectId()
                }
            );

            renderAnalytics();

        } catch (error) {
            console.error(
                "[Focus Progress] Chapter tracking failed.",
                error
            );
        }
    }

    /* =====================================================
       3. DATE HELPERS
       ===================================================== */

    function isToday(value) {
        if (!value) return false;

        const date = new Date(value);

        return (
            !Number.isNaN(date.getTime()) &&
            date.toDateString() === new Date().toDateString()
        );
    }

    function getTodaySessions() {
        return getSessions().filter(session => {
            return (
                isToday(
                    session.completedAt || session.createdAt
                ) &&
                Number(session.durationMinutes) > 0
            );
        });
    }

    function getTotalMinutes(sessions) {
        return sessions.reduce((total, session) => {
            const minutes = Number(session.durationMinutes || 0);

            return total + (
                Number.isFinite(minutes) && minutes > 0
                    ? minutes
                    : 0
            );
        }, 0);
    }

    function formatMinutes(minutes) {
        const safe = Math.max(0, Math.round(minutes));

        const hours = Math.floor(safe / 60);
        const remaining = safe % 60;

        if (hours > 0) {
            return `${hours}h ${remaining}m`;
        }

        return `${remaining} min`;
    }

    /* =====================================================
       4. ANALYTICS UI
       ===================================================== */

    function createAnalyticsPanel() {
        const timerPanel = getElement(SELECTORS.timerPanel);

        if (!timerPanel) return;

        if (document.getElementById("focus-progress-analytics")) {
            return;
        }

        const panel = document.createElement("section");

        panel.id = "focus-progress-analytics";
        panel.className = "focus-progress-analytics";

        panel.innerHTML = `
            <div class="focus-progress-heading">
                <div>
                    <span class="focus-progress-eyebrow">
                        YOUR STUDY PERFORMANCE
                    </span>

                    <h3>Focus Analytics</h3>

                    <p>
                        Track your progress by subject and chapter.
                    </p>
                </div>

                <span class="focus-progress-icon" aria-hidden="true">
                    ◈
                </span>
            </div>

            <div class="focus-progress-summary">
                <article class="focus-progress-stat">
                    <span>Today's Focus</span>
                    <strong id="focus-analytics-today">0 min</strong>
                </article>

                <article class="focus-progress-stat">
                    <span>Completed Sessions</span>
                    <strong id="focus-analytics-sessions">0</strong>
                </article>

                <article class="focus-progress-stat">
                    <span>Subjects Studied</span>
                    <strong id="focus-analytics-subjects">0</strong>
                </article>
            </div>

            <div class="focus-progress-section">
                <h4>Subject Progress</h4>
                <div id="focus-subject-progress-list"></div>
            </div>

            <div class="focus-progress-section">
                <h4>Chapter Study Time</h4>
                <div id="focus-chapter-progress-list"></div>
            </div>
        `;

        timerPanel.insertAdjacentElement("afterend", panel);

        injectAnalyticsStyles();
    }

    /* =====================================================
       5. ANALYTICS STYLES
       ===================================================== */

    function injectAnalyticsStyles() {
        if (document.getElementById("focus-progress-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "focus-progress-styles";

        style.textContent = `
            #focus-progress-analytics {
                --fp-primary: #6158e8;
                --fp-secondary: #a16ae5;
                --fp-teal: #20b99d;

                margin-top: 24px;
                padding: 24px;

                border: 1px solid rgba(112,102,225,.17);
                border-radius: 25px;

                background:
                    radial-gradient(
                        circle at 100% 0%,
                        rgba(56,201,213,.10),
                        transparent 35%
                    ),
                    linear-gradient(
                        145deg,
                        var(--surface, #ffffff),
                        rgba(97,88,232,.035)
                    );

                box-shadow:
                    0 16px 42px rgba(72,68,150,.07),
                    inset 0 1px 0 rgba(255,255,255,.55);
            }

            .focus-progress-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 15px;
                margin-bottom: 22px;
            }

            .focus-progress-eyebrow {
                color: var(--fp-primary);
                font-size: .66rem;
                font-weight: 850;
                letter-spacing: .13em;
            }

            .focus-progress-heading h3 {
                margin: 7px 0 4px;
                color: var(--text-primary);
                font-size: 1.35rem;
                font-weight: 850;
            }

            .focus-progress-heading p {
                color: var(--text-muted);
                font-size: .8rem;
                line-height: 1.5;
            }

            .focus-progress-icon {
                display: grid;
                place-items: center;
                width: 48px;
                height: 48px;
                flex: 0 0 48px;

                border-radius: 16px;
                color: white;

                font-size: 1.5rem;

                background:
                    linear-gradient(
                        135deg,
                        var(--fp-primary),
                        var(--fp-secondary),
                        #38bfcf
                    );

                box-shadow:
                    0 8px 20px rgba(97,88,232,.22);

                animation: focusProgressFloat 4s ease-in-out infinite;
            }

            .focus-progress-summary {
                display: grid;
                grid-template-columns: repeat(3,minmax(0,1fr));
                gap: 12px;
                margin-bottom: 25px;
            }

            .focus-progress-stat {
                min-width: 0;
                padding: 16px;

                border: 1px solid rgba(112,102,225,.13);
                border-radius: 17px;

                background:
                    linear-gradient(
                        135deg,
                        rgba(97,88,232,.075),
                        rgba(56,201,213,.045)
                    );
            }

            .focus-progress-stat span {
                display: block;
                color: var(--text-muted);
                font-size: .73rem;
                font-weight: 700;
            }

            .focus-progress-stat strong {
                display: block;
                margin-top: 9px;

                color: var(--fp-primary);
                font-size: clamp(1.15rem,3vw,1.6rem);
                font-weight: 850;
                overflow-wrap: anywhere;
            }

            .focus-progress-section {
                margin-top: 22px;
            }

            .focus-progress-section h4 {
                margin-bottom: 13px;
                color: var(--text-primary);
                font-size: .92rem;
                font-weight: 850;
            }

            .focus-progress-empty {
                padding: 17px;
                border: 1px dashed rgba(112,102,225,.22);
                border-radius: 14px;

                color: var(--text-muted);
                font-size: .8rem;
                text-align: center;
            }

            .focus-progress-item {
                margin-bottom: 13px;
                padding: 14px;

                border: 1px solid rgba(112,102,225,.11);
                border-radius: 15px;

                background: rgba(97,88,232,.035);
            }

            .focus-progress-item-top {
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 8px;

                margin-bottom: 10px;
            }

            .focus-progress-item-name {
                color: var(--text-primary);
                font-size: .83rem;
                font-weight: 800;
            }

            .focus-progress-item-value {
                color: var(--fp-primary);
                font-size: .77rem;
                font-weight: 850;
            }

            .focus-progress-track {
                height: 8px;
                overflow: hidden;

                border-radius: 999px;
                background: rgba(112,102,225,.11);
            }

            .focus-progress-fill {
                height: 100%;
                width: 0;

                border-radius: inherit;

                background:
                    linear-gradient(
                        90deg,
                        #6158e8,
                        #a16ae5,
                        #38c9d5
                    );

                transition: width .7s cubic-bezier(.2,.8,.2,1);
            }

            [data-theme="dark"] #focus-progress-analytics,
            .dark-theme #focus-progress-analytics {
                border-color: rgba(164,151,255,.18);

                background:
                    radial-gradient(
                        circle at 100% 0%,
                        rgba(56,201,213,.09),
                        transparent 35%
                    ),
                    linear-gradient(
                        145deg,
                        #20243a,
                        #1a2032
                    );

                box-shadow: 0 16px 42px rgba(0,0,0,.2);
            }

            [data-theme="dark"] .focus-progress-stat,
            .dark-theme .focus-progress-stat {
                border-color: rgba(164,151,255,.16);
                background: rgba(129,120,255,.09);
            }

            [data-theme="dark"] .focus-progress-item,
            .dark-theme .focus-progress-item {
                border-color: rgba(164,151,255,.13);
                background: rgba(129,120,255,.055);
            }

            @keyframes focusProgressFloat {
                0%,100% { transform: translateY(0); }
                50% { transform: translateY(-4px); }
            }

            @media (max-width: 560px) {
                #focus-progress-analytics {
                    padding: 17px;
                    border-radius: 20px;
                }

                .focus-progress-summary {
                    grid-template-columns: 1fr;
                    gap: 9px;
                }

                .focus-progress-stat {
                    padding: 13px;
                }
            }

            @media (prefers-reduced-motion: reduce) {
                #focus-progress-analytics *,
                #focus-progress-analytics *::before,
                #focus-progress-analytics *::after {
                    animation: none !important;
                    transition: none !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       6. RENDER SUBJECT ANALYTICS
       ===================================================== */

    function renderSubjectProgress(sessions) {
        const container = document.getElementById(
            "focus-subject-progress-list"
        );

        if (!container) return;

        const grouped = new Map();

        sessions.forEach(session => {
            const name = session.subject || "General Study";

            grouped.set(
                name,
                (grouped.get(name) || 0) +
                Number(session.durationMinutes || 0)
            );
        });

        const entries = [...grouped.entries()]
            .sort((a, b) => b[1] - a[1]);

        if (!entries.length) {
            container.innerHTML = `
                <div class="focus-progress-empty">
                    Complete a focus session to see your subject progress.
                </div>
            `;
            return;
        }

        const maximum = Math.max(
            1,
            ...entries.map(entry => entry[1])
        );

        container.innerHTML = entries.map(([name, minutes]) => {
            const percentage = Math.round(
                minutes / maximum * 100
            );

            return `
                <div class="focus-progress-item">
                    <div class="focus-progress-item-top">
                        <span class="focus-progress-item-name">
                            ${escapeHTML(name)}
                        </span>

                        <span class="focus-progress-item-value">
                            ${formatMinutes(minutes)}
                        </span>
                    </div>

                    <div class="focus-progress-track">
                        <div
                            class="focus-progress-fill"
                            style="width:${percentage}%"
                        ></div>
                    </div>
                </div>
            `;
        }).join("");
    }

    /* =====================================================
       7. RENDER CHAPTER ANALYTICS
       ===================================================== */

    function renderChapterProgress(sessions) {
        const container = document.getElementById(
            "focus-chapter-progress-list"
        );

        if (!container) return;

        const grouped = new Map();

        sessions.forEach(session => {
            if (!session.chapterId || !session.chapter) return;

            const key = session.chapterId;

            const existing = grouped.get(key) || {
                name: session.chapter,
                subject: session.subject || "General Study",
                minutes: 0
            };

            existing.minutes += Number(
                session.durationMinutes || 0
            );

            grouped.set(key, existing);
        });

        const entries = [...grouped.values()]
            .sort((a, b) => b.minutes - a.minutes);

        if (!entries.length) {
            container.innerHTML = `
                <div class="focus-progress-empty">
                    Select a chapter during a focus session to track
                    chapter-wise study time.
                </div>
            `;
            return;
        }

        const maximum = Math.max(
            1,
            ...entries.map(entry => entry.minutes)
        );

        container.innerHTML = entries.map(entry => {
            const percentage = Math.round(
                entry.minutes / maximum * 100
            );

            return `
                <div class="focus-progress-item">
                    <div class="focus-progress-item-top">
                        <span>
                            <span class="focus-progress-item-name">
                                ${escapeHTML(entry.name)}
                            </span>

                            <br>

                            <small style="color:var(--text-muted)">
                                ${escapeHTML(entry.subject)}
                            </small>
                        </span>

                        <span class="focus-progress-item-value">
                            ${formatMinutes(entry.minutes)}
                        </span>
                    </div>

                    <div class="focus-progress-track">
                        <div
                            class="focus-progress-fill"
                            style="width:${percentage}%"
                        ></div>
                    </div>
                </div>
            `;
        }).join("");
    }

    /* =====================================================
       8. SAFE HTML
       ===================================================== */

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            };

            return entities[character];
        });
    }

    /* =====================================================
       9. MAIN ANALYTICS RENDER
       ===================================================== */

    function renderAnalytics() {
        const sessions = getTodaySessions();

        const todayMinutes = getTotalMinutes(sessions);

        const subjectsStudied = new Set(
            sessions.map(session => session.subjectId || session.subject)
        );

        const todayElement = document.getElementById(
            "focus-analytics-today"
        );

        const sessionElement = document.getElementById(
            "focus-analytics-sessions"
        );

        const subjectElement = document.getElementById(
            "focus-analytics-subjects"
        );

        if (todayElement) {
            todayElement.textContent = formatMinutes(todayMinutes);
        }

        if (sessionElement) {
            sessionElement.textContent = String(sessions.length);
        }

        if (subjectElement) {
            subjectElement.textContent = String(subjectsStudied.size);
        }

        const allSessions = getSessions().filter(session => {
            return Number(session.durationMinutes) > 0;
        });

        renderSubjectProgress(allSessions);
        renderChapterProgress(allSessions);
    }

    /* =====================================================
       10. EVENTS
       ===================================================== */

    function bindEvents() {
        const subject = getElement(SELECTORS.subject);

        if (subject && subject.dataset.focusProgressBound !== "true") {
            subject.dataset.focusProgressBound = "true";

            subject.addEventListener("change", function () {
                selectedChapterId = "";
                saveSelection();
                populateChapters();
            });
        }

        window.addEventListener(
            "focusly:timer-completed",
            updateCompletedSession
        );

        window.addEventListener(
            "focusly:subjects-updated",
            function () {
                populateChapters();
                renderAnalytics();
            }
        );

        window.addEventListener(
            "storage",
            function (event) {
                if (
                    event.key === "focusly_database" ||
                    event.key === null
                ) {
                    populateChapters();
                    renderAnalytics();
                }
            }
        );
    }

    /* =====================================================
       11. INITIALIZATION
       ===================================================== */

    function init() {
        if (initialized) return;

        const page = getElement(SELECTORS.page);

        if (!page) return;

        if (!window.FocuslyStorage) {
            console.warn(
                "[Focus Progress] FocuslyStorage not ready."
            );
            return;
        }

        initialized = true;

        loadSelection();

        createChapterSelector();
        populateChapters();

        createAnalyticsPanel();

        bindEvents();

        renderAnalytics();

        console.info(
            "[Focus Progress] Chapter tracking and analytics initialized."
        );
    }

    window.FocuslyProgress = {
        init,

        refresh() {
            populateChapters();
            renderAnalytics();
        },

        getSelectedChapter() {
            return getSelectedChapter();
        },

        getAnalytics() {
            const sessions = getSessions();

            return {
                todayMinutes: getTotalMinutes(getTodaySessions()),
                todaySessions: getTodaySessions().length,
                totalSessions: sessions.length
            };
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
    } else {
        init();
    }

})();