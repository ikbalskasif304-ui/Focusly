/* ============================================================
   FOCUSLY — ACHIEVEMENTS & REWARDS CENTER
   File: js/achievements.js
   Version: 5.0.0
   Storage: LocalStorage through FocuslyStorage
   ============================================================ */

(function (window, document) {
    "use strict";

    const STORAGE_KEY = "achievements";

    const state = {
        initialized: false,
        achievements: [],
        sessions: [],
        subjects: [],
        tasks: [],
        revisions: [],
        activeFilter: "all",
        retryTimer: null
    };

    const definitions = [
        { id:"first_session", title:"First Step", description:"Complete your first study session.", icon:"🌱", category:"Study", target:1, type:"sessions", points:10 },
        { id:"five_sessions", title:"Getting Started", description:"Complete 5 study sessions.", icon:"📘", category:"Study", target:5, type:"sessions", points:20 },
        { id:"twenty_sessions", title:"Study Explorer", description:"Complete 20 study sessions.", icon:"🧭", category:"Study", target:20, type:"sessions", points:50 },
        { id:"fifty_sessions", title:"Dedicated Learner", description:"Complete 50 study sessions.", icon:"🎓", category:"Study", target:50, type:"sessions", points:100 },
        { id:"hundred_sessions", title:"Study Champion", description:"Complete 100 study sessions.", icon:"🏆", category:"Study", target:100, type:"sessions", points:200 },

        { id:"one_hour", title:"First Hour", description:"Study for a total of 1 hour.", icon:"⏱️", category:"Time", target:3600, type:"studyTime", points:15 },
        { id:"ten_hours", title:"Time Builder", description:"Study for 10 hours.", icon:"⌛", category:"Time", target:36000, type:"studyTime", points:50 },
        { id:"fifty_hours", title:"Time Master", description:"Study for 50 hours.", icon:"⏰", category:"Time", target:180000, type:"studyTime", points:150 },
        { id:"hundred_hours", title:"Century Scholar", description:"Study for 100 hours.", icon:"🌟", category:"Time", target:360000, type:"studyTime", points:300 },

        { id:"streak_3", title:"Consistency Begins", description:"Study for 3 consecutive days.", icon:"🔥", category:"Consistency", target:3, type:"streak", points:25 },
        { id:"streak_7", title:"Weekly Warrior", description:"Study for 7 consecutive days.", icon:"⚡", category:"Consistency", target:7, type:"streak", points:75 },
        { id:"streak_15", title:"Consistency Pro", description:"Study for 15 consecutive days.", icon:"💎", category:"Consistency", target:15, type:"streak", points:150 },
        { id:"streak_30", title:"Monthly Legend", description:"Study for 30 consecutive days.", icon:"👑", category:"Consistency", target:30, type:"streak", points:300 },

        { id:"tasks_5", title:"Task Starter", description:"Complete 5 tasks.", icon:"✅", category:"Productivity", target:5, type:"tasks", points:20 },
        { id:"tasks_25", title:"Task Master", description:"Complete 25 tasks.", icon:"📋", category:"Productivity", target:25, type:"tasks", points:75 },
        { id:"tasks_100", title:"Productivity Legend", description:"Complete 100 tasks.", icon:"🚀", category:"Productivity", target:100, type:"tasks", points:200 },

        { id:"subjects_3", title:"Curious Mind", description:"Create 3 subjects.", icon:"📚", category:"Learning", target:3, type:"subjects", points:20 },
        { id:"subjects_5", title:"Knowledge Collector", description:"Create 5 subjects.", icon:"🧠", category:"Learning", target:5, type:"subjects", points:40 },

        { id:"revisions_5", title:"Revision Starter", description:"Complete 5 revisions.", icon:"🔄", category:"Learning", target:5, type:"revisions", points:25 },
        { id:"revisions_20", title:"Memory Builder", description:"Complete 20 revisions.", icon:"📝", category:"Learning", target:20, type:"revisions", points:75 }
    ];

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function notify(message, type = "success") {
        if (window.FocuslyApp?.showToast) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        document.dispatchEvent(new CustomEvent("focusly:toast", {
            detail: { message, type }
        }));
    }

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getArray(key) {
        try {
            const storage = getStorage();
            if (!storage) return [];

            const value = storage.get(key);
            return Array.isArray(value) ? value : [];
        } catch (error) {
            console.error(`[Achievements] Failed to load ${key}:`, error);
            return [];
        }
    }

    function saveData() {
        try {
            const storage = getStorage();
            if (!storage) return false;

            return storage.set(
                STORAGE_KEY,
                state.achievements
            ) !== false;
        } catch (error) {
            console.error("[Achievements] Save failed:", error);
            notify("Unable to save achievements.", "error");
            return false;
        }
    }

    function loadData() {
        state.sessions = getArray("studySessions");
        state.subjects = getArray("subjects");
        state.tasks = getArray("tasks");
        state.revisions = getArray("revision");
        state.achievements = getArray(STORAGE_KEY);
    }

    /* ========================================================
       DATE UTILITIES
    ======================================================== */

    function parseDate(value) {
        if (!value) return null;

        if (value instanceof Date) {
            return Number.isNaN(value.getTime())
                ? null
                : new Date(value);
        }

        if (typeof value === "number") {
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? null : date;
        }

        if (typeof value !== "string") return null;

        const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

        if (match) {
            const date = new Date(
                Number(match[1]),
                Number(match[2]) - 1,
                Number(match[3])
            );

            if (
                date.getFullYear() !== Number(match[1]) ||
                date.getMonth() !== Number(match[2]) - 1 ||
                date.getDate() !== Number(match[3])
            ) {
                return null;
            }

            return date;
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime()) ? null : date;
    }

    function dateKey(date) {
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function getSessionDate(session) {
        if (!session || typeof session !== "object") return null;

        const candidates = [
            session.completedAt,
            session.endedAt,
            session.date,
            session.startedAt,
            session.startTime,
            session.createdAt
        ];

        for (const value of candidates) {
            const date = parseDate(value);
            if (date) return date;
        }

        return null;
    }

    /* ========================================================
       STUDY SESSION CALCULATIONS
    ======================================================== */

    function getSessionDuration(session) {
        if (!session || typeof session !== "object") return 0;

        // Current Focusly timer format.
        const minuteFields = [
            session.durationMinutes,
            session.studyMinutes,
            session.minutes
        ];

        for (const value of minuteFields) {
            if (
                typeof value === "number" &&
                Number.isFinite(value) &&
                value >= 0
            ) {
                return value * 60;
            }
        }

        // Legacy formats stored in seconds.
        const secondFields = [
            session.durationSeconds,
            session.elapsedSeconds,
            session.duration,
            session.elapsedTime
        ];

        for (const value of secondFields) {
            if (
                typeof value === "number" &&
                Number.isFinite(value) &&
                value >= 0
            ) {
                return value;
            }
        }

        // Older studyTime field represented minutes.
        if (
            typeof session.studyTime === "number" &&
            Number.isFinite(session.studyTime) &&
            session.studyTime >= 0
        ) {
            return session.studyTime * 60;
        }

        // Calculate from timestamps when available.
        const start = parseDate(session.startedAt);
        const end = parseDate(session.endedAt);

        if (start && end && end >= start) {
            return Math.floor((end - start) / 1000);
        }

        return 0;
    }

    function getStudyTime() {
        return state.sessions.reduce(
            (total, session) => total + getSessionDuration(session),
            0
        );
    }

    function getStudyDays() {
        return new Set(
            state.sessions
                .filter(session => getSessionDuration(session) > 0)
                .map(session => {
                    const date = getSessionDate(session);
                    return date ? dateKey(date) : null;
                })
                .filter(Boolean)
        );
    }

    function getCurrentStreak() {
        const days = getStudyDays();

        const check = new Date();
        check.setHours(0, 0, 0, 0);

        if (!days.has(dateKey(check))) {
            check.setDate(check.getDate() - 1);
        }

        let streak = 0;

        while (days.has(dateKey(check))) {
            streak++;
            check.setDate(check.getDate() - 1);
        }

        return streak;
    }

    /* ========================================================
       TASKS AND REVISIONS
    ======================================================== */

    function isCompleted(item) {
        if (!item || typeof item !== "object") return false;

        return (
            item.completed === true ||
            item.status === "completed" ||
            item.status === "done" ||
            Boolean(item.completedAt)
        );
    }

    function getCompletedTasks() {
        return state.tasks.filter(isCompleted).length;
    }

    function getCompletedRevisions() {
        return state.revisions.filter(isCompleted).length;
    }

    function getActiveSubjects() {
        return state.subjects.filter(subject =>
            subject &&
            subject.archived !== true &&
            subject.deleted !== true
        ).length;
    }

    /* ========================================================
       ACHIEVEMENT PROGRESS
    ======================================================== */

    function getUnlockedRecord(id) {
        return state.achievements.find(item =>
            item &&
            item.id === id &&
            item.unlocked === true
        );
    }

    function isUnlocked(id) {
        return Boolean(getUnlockedRecord(id));
    }

    function getProgress(definition) {
        if (!definition) return 0;

        switch (definition.type) {
            case "sessions":
                return state.sessions.length;

            case "studyTime":
                return getStudyTime();

            case "streak":
                return getCurrentStreak();

            case "tasks":
                return getCompletedTasks();

            case "subjects":
                return getActiveSubjects();

            case "revisions":
                return getCompletedRevisions();

            default:
                return 0;
        }
    }

    function getUnlockedCount() {
        return definitions.filter(item =>
            isUnlocked(item.id)
        ).length;
    }

    function getTotalPoints() {
        return definitions.reduce((total, definition) => {
            return total + (
                isUnlocked(definition.id)
                    ? definition.points
                    : 0
            );
        }, 0);
    }

    function getCompletionPercentage() {
        return definitions.length
            ? Math.round(
                getUnlockedCount() / definitions.length * 100
            )
            : 0;
    }

    function formatTime(seconds) {
        const totalMinutes = Math.floor(
            Math.max(0, seconds) / 60
        );

        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        return hours
            ? `${hours}h ${minutes}m`
            : `${minutes}m`;
    }

    /* ========================================================
       UNLOCK SYSTEM
    ======================================================== */

    function checkAchievements() {
        const newlyUnlocked = [];
        const previous = [...state.achievements];

        definitions.forEach(definition => {
            if (isUnlocked(definition.id)) return;

            const progress = getProgress(definition);

            if (progress >= definition.target) {
                state.achievements.push({
                    id: definition.id,
                    unlocked: true,
                    unlockedAt: new Date().toISOString(),
                    points: definition.points
                });

                newlyUnlocked.push(definition);
            }
        });

        if (!newlyUnlocked.length) return [];

        if (!saveData()) {
            state.achievements = previous;
            return [];
        }

        showNewAchievements(newlyUnlocked);

        document.dispatchEvent(new CustomEvent(
            "focusly:achievements-updated",
            {
                detail: {
                    unlocked: newlyUnlocked.map(item => item.id),
                    totalUnlocked: getUnlockedCount(),
                    totalPoints: getTotalPoints()
                }
            }
        ));

        return newlyUnlocked;
    }

    function showNewAchievements(items) {
        items.forEach((item, index) => {
            window.setTimeout(() => {
                notify(
                    `🏆 Achievement unlocked: ${item.title}`
                );
            }, index * 700);
        });
    }

    /* ========================================================
       INTERFACE
    ======================================================== */

    function createInterface() {
        const page = $("#page-achievements");
        if (!page) return false;

        let container = $("#achievements-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "achievements-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <section class="ach-wrapper">

                <header class="ach-header">
                    <div>
                        <span class="ach-eyebrow">CELEBRATE YOUR PROGRESS</span>
                        <h2>Achievements</h2>
                        <p>Every small step brings you closer to your goals.</p>
                    </div>

                    <button type="button" id="ach-refresh">
                        ↻ Refresh
                    </button>
                </header>

                <div class="ach-hero">
                    <div class="ach-hero-content">
                        <span class="ach-eyebrow">YOUR ACHIEVEMENT JOURNEY</span>
                        <h3>Keep Learning. Keep Growing.</h3>
                        <p>Build consistent study habits and unlock new milestones.</p>

                        <div class="ach-hero-stats">
                            <div>
                                <strong id="ach-unlocked">0</strong>
                                <span>Unlocked</span>
                            </div>

                            <div>
                                <strong id="ach-total">0</strong>
                                <span>Total Badges</span>
                            </div>

                            <div>
                                <strong id="ach-points">0</strong>
                                <span>Points</span>
                            </div>
                        </div>
                    </div>

                    <div class="ach-trophy" aria-hidden="true">🏆</div>
                </div>

                <div class="ach-progress-panel">
                    <div class="ach-progress-heading">
                        <div>
                            <strong>Achievement Progress</strong>
                            <span>Complete milestones to collect badges.</span>
                        </div>

                        <strong id="ach-progress-percent">0%</strong>
                    </div>

                    <div class="ach-progress-track">
                        <div id="ach-progress-fill"></div>
                    </div>
                </div>

                <div class="ach-section-heading">
                    <div>
                        <span class="ach-eyebrow">YOUR COLLECTION</span>
                        <h3>Achievement Badges</h3>
                    </div>
                </div>

                <div class="ach-filters" role="group"
                    aria-label="Achievement filters">

                    <button class="active" data-filter="all" aria-pressed="true">All</button>
                    <button data-filter="unlocked" aria-pressed="false">Unlocked</button>
                    <button data-filter="locked" aria-pressed="false">Locked</button>
                    <button data-filter="Study" aria-pressed="false">Study</button>
                    <button data-filter="Time" aria-pressed="false">Time</button>
                    <button data-filter="Consistency" aria-pressed="false">Consistency</button>
                    <button data-filter="Productivity" aria-pressed="false">Productivity</button>
                    <button data-filter="Learning" aria-pressed="false">Learning</button>
                </div>

                <div id="ach-badge-grid" class="ach-badge-grid"></div>

                <div class="ach-section-heading ach-recent-heading">
                    <div>
                        <span class="ach-eyebrow">LATEST MILESTONES</span>
                        <h3>Recently Unlocked</h3>
                    </div>
                </div>

                <div id="ach-recent-list" class="ach-recent-list"></div>

                <div class="ach-footer">
                    Your achievements are stored locally on this device.
                </div>

            </section>
        `;

        injectStyles();
        return true;
    }

    /* ========================================================
       COMPONENT STYLES
    ======================================================== */

    function injectStyles() {
        if ($("#focusly-achievements-styles")) return;

        const style = document.createElement("style");
        style.id = "focusly-achievements-styles";

        style.textContent = `
            .ach-wrapper {
                padding:8px 0 30px;
                color:var(--text-primary,#243047);
            }

            .ach-wrapper *,
            .ach-wrapper *::before,
            .ach-wrapper *::after {
                box-sizing:border-box;
            }

            .ach-header {
                display:flex;
                justify-content:space-between;
                align-items:flex-start;
                gap:15px;
                margin-bottom:20px;
            }

            .ach-header h2 {
                margin:0 0 7px;
                font-size:clamp(23px,3vw,31px);
                font-weight:850;
            }

            .ach-header p {
                margin:0;
                color:var(--text-muted,#8490a3);
                font-size:13px;
                line-height:1.5;
            }

            .ach-eyebrow {
                display:block;
                margin-bottom:7px;
                color:#6558df;
                font-size:10px;
                font-weight:800;
                letter-spacing:1.3px;
            }

            #ach-refresh {
                padding:10px 13px;
                border:1px solid var(--border-color,#e7e9f1);
                border-radius:10px;
                background:var(--card-bg,var(--surface,#fff));
                color:inherit;
                font-size:11px;
                font-weight:700;
                cursor:pointer;
            }

            .ach-hero {
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:20px;
                padding:25px;
                margin-bottom:16px;
                overflow:hidden;
                border-radius:18px;
                background:linear-gradient(125deg,#5146e5,#796be9);
                color:#fff;
                position:relative;
            }

            .ach-hero-content {
                position:relative;
                z-index:1;
            }

            .ach-hero .ach-eyebrow {
                color:#ddd9ff;
            }

            .ach-hero h3 {
                margin:0 0 9px;
                font-size:clamp(19px,3vw,26px);
            }

            .ach-hero p {
                margin:0;
                color:#e8e5ff;
                font-size:12px;
                line-height:1.5;
            }

            .ach-hero-stats {
                display:flex;
                flex-wrap:wrap;
                gap:28px;
                margin-top:23px;
            }

            .ach-hero-stats div {
                display:flex;
                flex-direction:column;
                gap:4px;
            }

            .ach-hero-stats strong {
                font-size:23px;
            }

            .ach-hero-stats span {
                color:#e1deff;
                font-size:10px;
            }

            .ach-trophy {
                flex-shrink:0;
                display:grid;
                place-items:center;
                width:125px;
                height:125px;
                border:1px solid rgba(255,255,255,.2);
                border-radius:50%;
                background:rgba(255,255,255,.12);
                font-size:65px;
            }

            .ach-progress-panel {
                padding:18px;
                margin-bottom:26px;
                border:1px solid var(--border-color,#e7e9f1);
                border-radius:14px;
                background:var(--card-bg,var(--surface,#fff));
            }

            .ach-progress-heading {
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:12px;
                margin-bottom:13px;
            }

            .ach-progress-heading div {
                display:flex;
                flex-direction:column;
                gap:5px;
            }

            .ach-progress-heading strong {
                font-size:13px;
            }

            .ach-progress-heading span {
                color:var(--text-muted,#8490a3);
                font-size:10px;
            }

            #ach-progress-percent {
                color:#6558df;
                font-size:19px;
            }

            .ach-progress-track {
                height:9px;
                overflow:hidden;
                border-radius:20px;
                background:var(--bg-secondary,#eceef5);
            }

            #ach-progress-fill {
                width:0;
                height:100%;
                border-radius:inherit;
                background:linear-gradient(90deg,#5146e5,#27b7a5);
                transition:width .4s ease;
            }

            .ach-section-heading {
                margin-bottom:15px;
            }

            .ach-section-heading h3 {
                margin:0;
                font-size:17px;
            }

            .ach-filters {
                display:flex;
                flex-wrap:wrap;
                gap:8px;
                margin-bottom:17px;
            }

            .ach-filters button {
                padding:8px 12px;
                border:1px solid var(--border-color,#e7e9f1);
                border-radius:20px;
                background:var(--card-bg,var(--surface,#fff));
                color:var(--text-muted,#8490a3);
                font-size:10px;
                font-weight:700;
                cursor:pointer;
                transition:background .2s,color .2s;
            }

            .ach-filters button.active {
                color:#fff;
                border-color:#5146e5;
                background:#5146e5;
            }

            .ach-badge-grid {
                display:grid;
                grid-template-columns:repeat(4,minmax(0,1fr));
                gap:13px;
            }

            .ach-badge-card {
                min-width:0;
                padding:18px 12px;
                border:1px solid var(--border-color,#e7e9f1);
                border-radius:14px;
                background:var(--card-bg,var(--surface,#fff));
                text-align:center;
                transition:transform .2s,box-shadow .2s;
            }

            .ach-badge-card:hover {
                transform:translateY(-3px);
                box-shadow:0 8px 22px rgba(40,45,80,.08);
            }

            .ach-badge-card.locked {
                opacity:.78;
            }

            .ach-badge-icon {
                display:grid;
                place-items:center;
                width:65px;
                height:65px;
                margin:0 auto 12px;
                border-radius:50%;
                background:var(--bg-secondary,#f0f1f7);
                font-size:30px;
            }

            .ach-badge-card.unlocked .ach-badge-icon {
                background:#f0edff;
            }

            .ach-badge-card h4 {
                margin:0 0 7px;
                font-size:12px;
                overflow-wrap:anywhere;
            }

            .ach-badge-card p {
                min-height:34px;
                margin:0 0 11px;
                color:var(--text-muted,#8490a3);
                font-size:10px;
                line-height:1.5;
            }

            .ach-badge-status {
                display:inline-block;
                padding:6px 9px;
                border-radius:20px;
                background:var(--bg-secondary,#f0f1f7);
                color:var(--text-muted,#8490a3);
                font-size:9px;
                font-weight:700;
            }

            .ach-badge-card.unlocked .ach-badge-status {
                background:#e6f7f0;
                color:#16875c;
            }

            .ach-badge-points {
                display:block;
                margin-top:10px;
                color:#6558df;
                font-size:10px;
                font-weight:700;
            }

            .ach-recent-heading {
                margin-top:30px;
            }

            .ach-recent-list {
                display:grid;
                gap:9px;
            }

            .ach-recent-item {
                display:flex;
                align-items:center;
                gap:12px;
                padding:12px;
                border:1px solid var(--border-color,#e7e9f1);
                border-radius:12px;
                background:var(--card-bg,var(--surface,#fff));
            }

            .ach-recent-icon {
                display:grid;
                place-items:center;
                width:43px;
                height:43px;
                flex-shrink:0;
                border-radius:12px;
                background:var(--bg-secondary,#f0f1f7);
                font-size:21px;
            }

            .ach-recent-item strong {
                display:block;
                margin-bottom:4px;
                font-size:12px;
            }

            .ach-recent-item span {
                color:var(--text-muted,#8490a3);
                font-size:10px;
            }

            .ach-footer {
                padding:20px 10px;
                color:var(--text-muted,#8490a3);
                font-size:10px;
                text-align:center;
            }

            .ach-empty {
                grid-column:1/-1;
                padding:25px;
                border:1px dashed var(--border-color,#e7e9f1);
                border-radius:12px;
                color:var(--text-muted,#8490a3);
                text-align:center;
                font-size:12px;
            }

            .ach-wrapper button:focus-visible {
                outline:2px solid #6558df;
                outline-offset:3px;
            }

            @media(max-width:900px) {
                .ach-badge-grid {
                    grid-template-columns:repeat(3,minmax(0,1fr));
                }
            }

            @media(max-width:600px) {
                .ach-hero {
                    padding:19px;
                }

                .ach-trophy {
                    width:80px;
                    height:80px;
                    font-size:42px;
                }

                .ach-hero-stats {
                    gap:17px;
                }

                .ach-hero-stats strong {
                    font-size:19px;
                }

                .ach-badge-grid {
                    grid-template-columns:repeat(2,minmax(0,1fr));
                    gap:9px;
                }

                .ach-badge-card {
                    padding:15px 9px;
                }

                .ach-header {
                    flex-direction:column;
                }
            }

            @media(max-width:360px) {
                .ach-trophy {
                    display:none;
                }

                .ach-hero-stats {
                    gap:14px;
                }
            }

            @media(prefers-reduced-motion:reduce) {
                .ach-wrapper *,
                .ach-wrapper *::before,
                .ach-wrapper *::after {
                    transition:none !important;
                    animation:none !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ========================================================
       RENDER STATS
    ======================================================== */

    function renderStats() {
        const unlocked = $("#ach-unlocked");
        const total = $("#ach-total");
        const points = $("#ach-points");
        const percent = $("#ach-progress-percent");
        const fill = $("#ach-progress-fill");

        if (!unlocked || !total || !points || !percent || !fill) {
            return;
        }

        const completion = getCompletionPercentage();

        unlocked.textContent = getUnlockedCount();
        total.textContent = definitions.length;
        points.textContent = getTotalPoints();
        percent.textContent = `${completion}%`;
        fill.style.width = `${completion}%`;
    }

    /* ========================================================
       RENDER BADGES
    ======================================================== */

    function renderBadges(filter = state.activeFilter) {
        const container = $("#ach-badge-grid");
        if (!container) return;

        const allowedFilters = [
            "all",
            "unlocked",
            "locked",
            "Study",
            "Time",
            "Consistency",
            "Productivity",
            "Learning"
        ];

        if (!allowedFilters.includes(filter)) {
            filter = "all";
        }

        state.activeFilter = filter;

        let items = [...definitions];

        if (filter === "unlocked") {
            items = items.filter(item => isUnlocked(item.id));
        } else if (filter === "locked") {
            items = items.filter(item => !isUnlocked(item.id));
        } else if (filter !== "all") {
            items = items.filter(item =>
                item.category === filter
            );
        }

        if (!items.length) {
            container.innerHTML = `
                <div class="ach-empty">
                    No achievements found in this category.
                </div>
            `;
        } else {
            container.innerHTML = items.map(item => {
                const unlocked = isUnlocked(item.id);

                const progress = Math.min(
                    getProgress(item),
                    item.target
                );

                const progressText = item.type === "studyTime"
                    ? `${formatTime(progress)} / ${formatTime(item.target)}`
                    : `${progress} / ${item.target}`;

                return `
                    <article class="ach-badge-card ${unlocked ? "unlocked" : "locked"}">

                        <div class="ach-badge-icon">
                            ${unlocked ? item.icon : "🔒"}
                        </div>

                        <h4>${escapeHTML(item.title)}</h4>

                        <p>${escapeHTML(item.description)}</p>

                        <span class="ach-badge-status">
                            ${unlocked ? "✓ Unlocked" : "Locked"}
                        </span>

                        <span class="ach-badge-points">
                            ${unlocked ? "Earned" : escapeHTML(progressText)}
                            · ${item.points} Points
                        </span>

                    </article>
                `;
            }).join("");
        }

        $$(".ach-filters button").forEach(button => {
            const active = button.dataset.filter === filter;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    /* ========================================================
       RECENT ACHIEVEMENTS
    ======================================================== */

    function renderRecent() {
        const container = $("#ach-recent-list");
        if (!container) return;

        const recent = state.achievements
            .filter(item =>
                item &&
                item.unlocked === true &&
                definitions.some(definition =>
                    definition.id === item.id
                )
            )
            .sort((a, b) => {
                const first = parseDate(a.unlockedAt)?.getTime() || 0;
                const second = parseDate(b.unlockedAt)?.getTime() || 0;
                return second - first;
            })
            .slice(0, 5);

        if (!recent.length) {
            container.innerHTML = `
                <div class="ach-empty">
                    Your unlocked achievements will appear here.
                </div>
            `;
            return;
        }

        container.innerHTML = recent.map(record => {
            const definition = definitions.find(
                item => item.id === record.id
            );

            if (!definition) return "";

            const date = parseDate(record.unlockedAt);

            const dateText = date
                ? date.toLocaleDateString(undefined, {
                    day:"numeric",
                    month:"short",
                    year:"numeric"
                })
                : "Recently unlocked";

            return `
                <div class="ach-recent-item">

                    <div class="ach-recent-icon">
                        ${definition.icon}
                    </div>

                    <div>
                        <strong>${escapeHTML(definition.title)}</strong>
                        <span>Unlocked on ${escapeHTML(dateText)}</span>
                    </div>

                </div>
            `;
        }).join("");
    }

    function render() {
        renderStats();
        renderBadges();
        renderRecent();
    }

    /* ========================================================
       EVENTS
    ======================================================== */

    function bindEvents() {
        const container = $("#achievements-container");

        if (!container || container.dataset.eventsBound === "true") {
            return;
        }

        container.dataset.eventsBound = "true";

        container.addEventListener("click", event => {
            const target = event.target;

            if (!(target instanceof Element)) return;

            const button = target.closest("[data-filter]");

            if (button && container.contains(button)) {
                renderBadges(button.dataset.filter);
                return;
            }

            if (target.closest("#ach-refresh")) {
                refresh();
            }
        });

        [
            "focusly:data-changed",
            "focusly:tasks-updated",
            "focusly:subjects-updated",
            "focusly:revision-updated"
        ].forEach(eventName => {
            document.addEventListener(eventName, handleDataChange);
        });
    }

    function handleDataChange() {
        if (!state.initialized) return;

        loadData();
        checkAchievements();
        render();
    }

    /* ========================================================
       INITIALIZATION
    ======================================================== */

    function init() {
        if (state.initialized) {
            return refresh();
        }

        if (!getStorage()) return false;

        if (!createInterface()) return false;

        loadData();
        checkAchievements();
        bindEvents();
        render();

        state.initialized = true;

        console.log("[Focusly] Achievements Center initialized.");

        return true;
    }

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        loadData();
        checkAchievements();
        render();

        return true;
    }

    /* ========================================================
       PUBLIC API
    ======================================================== */

    window.FocuslyAchievements = {
        init,
        refresh,
        render,
        checkAchievements,

        getUnlockedCount,
        getTotalPoints,
        getCompletionPercentage,
        getCurrentStreak,
        getStudyTime,
        getProgress,
        getCompletedTasks,
        getCompletedRevisions,

        getDefinitions() {
            return [...definitions];
        },

        getAchievements() {
            return [...state.achievements];
        },

        definitions
    };

    /* ========================================================
       STARTUP
    ======================================================== */

    function initializeAchievements() {
        if (init()) return;

        let attempts = 0;

        state.retryTimer = window.setInterval(() => {
            attempts++;

            if (init() || attempts >= 15) {
                window.clearInterval(state.retryTimer);
                state.retryTimer = null;
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeAchievements,
            { once:true }
        );
    } else {
        initializeAchievements();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (event.detail?.page === "achievements") {
            refresh();
        }
    });

})(window, document);