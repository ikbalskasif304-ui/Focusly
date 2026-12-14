/* ============================================================
   FOCUSLY — ACHIEVEMENTS & REWARDS CENTER
   File: js/achievements.js
   Storage: FocuslyStorage (LocalStorage)
   ============================================================ */

(function () {
    "use strict";

    const FocuslyAchievements = {

        initialized: false,

        achievements: [],
        sessions: [],
        subjects: [],
        tasks: [],
        revisions: [],

        definitions: [
            {
                id: "first_session",
                title: "First Step",
                description: "Complete your first study session.",
                icon: "🌱",
                category: "Study",
                target: 1,
                type: "sessions",
                points: 10
            },
            {
                id: "five_sessions",
                title: "Getting Started",
                description: "Complete 5 study sessions.",
                icon: "📘",
                category: "Study",
                target: 5,
                type: "sessions",
                points: 20
            },
            {
                id: "twenty_sessions",
                title: "Study Explorer",
                description: "Complete 20 study sessions.",
                icon: "🧭",
                category: "Study",
                target: 20,
                type: "sessions",
                points: 50
            },
            {
                id: "fifty_sessions",
                title: "Dedicated Learner",
                description: "Complete 50 study sessions.",
                icon: "🎓",
                category: "Study",
                target: 50,
                type: "sessions",
                points: 100
            },
            {
                id: "hundred_sessions",
                title: "Study Champion",
                description: "Complete 100 study sessions.",
                icon: "🏆",
                category: "Study",
                target: 100,
                type: "sessions",
                points: 200
            },

            {
                id: "one_hour",
                title: "First Hour",
                description: "Study for a total of 1 hour.",
                icon: "⏱️",
                category: "Time",
                target: 3600,
                type: "studyTime",
                points: 15
            },
            {
                id: "ten_hours",
                title: "Time Builder",
                description: "Study for a total of 10 hours.",
                icon: "⌛",
                category: "Time",
                target: 36000,
                type: "studyTime",
                points: 50
            },
            {
                id: "fifty_hours",
                title: "Time Master",
                description: "Study for a total of 50 hours.",
                icon: "⏰",
                category: "Time",
                target: 180000,
                type: "studyTime",
                points: 150
            },
            {
                id: "hundred_hours",
                title: "Century Scholar",
                description: "Study for a total of 100 hours.",
                icon: "🌟",
                category: "Time",
                target: 360000,
                type: "studyTime",
                points: 300
            },

            {
                id: "streak_3",
                title: "Consistency Begins",
                description: "Study for 3 consecutive days.",
                icon: "🔥",
                category: "Consistency",
                target: 3,
                type: "streak",
                points: 25
            },
            {
                id: "streak_7",
                title: "Weekly Warrior",
                description: "Study for 7 consecutive days.",
                icon: "⚡",
                category: "Consistency",
                target: 7,
                type: "streak",
                points: 75
            },
            {
                id: "streak_15",
                title: "Consistency Pro",
                description: "Study for 15 consecutive days.",
                icon: "💎",
                category: "Consistency",
                target: 15,
                type: "streak",
                points: 150
            },
            {
                id: "streak_30",
                title: "Monthly Legend",
                description: "Study for 30 consecutive days.",
                icon: "👑",
                category: "Consistency",
                target: 30,
                type: "streak",
                points: 300
            },

            {
                id: "tasks_5",
                title: "Task Starter",
                description: "Complete 5 tasks.",
                icon: "✅",
                category: "Productivity",
                target: 5,
                type: "tasks",
                points: 20
            },
            {
                id: "tasks_25",
                title: "Task Master",
                description: "Complete 25 tasks.",
                icon: "📋",
                category: "Productivity",
                target: 25,
                type: "tasks",
                points: 75
            },
            {
                id: "tasks_100",
                title: "Productivity Legend",
                description: "Complete 100 tasks.",
                icon: "🚀",
                category: "Productivity",
                target: 100,
                type: "tasks",
                points: 200
            },

            {
                id: "subjects_3",
                title: "Curious Mind",
                description: "Create 3 subjects.",
                icon: "📚",
                category: "Learning",
                target: 3,
                type: "subjects",
                points: 20
            },
            {
                id: "subjects_5",
                title: "Knowledge Collector",
                description: "Create 5 subjects.",
                icon: "🧠",
                category: "Learning",
                target: 5,
                type: "subjects",
                points: 40
            },

            {
                id: "revisions_5",
                title: "Revision Starter",
                description: "Complete 5 revisions.",
                icon: "🔄",
                category: "Learning",
                target: 5,
                type: "revisions",
                points: 25
            },
            {
                id: "revisions_20",
                title: "Memory Builder",
                description: "Complete 20 revisions.",
                icon: "📝",
                category: "Learning",
                target: 20,
                type: "revisions",
                points: 75
            }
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
            this.checkAchievements();
            this.render();

            this.initialized = true;
            return true;
        },

        loadData() {
            const getArray = key => {
                const value = FocuslyStorage.get(key);
                return Array.isArray(value) ? value : [];
            };

            this.sessions = getArray("studySessions");
            this.subjects = getArray("subjects");
            this.tasks = getArray("tasks");
            this.revisions = getArray("revision");
            this.achievements = getArray("achievements");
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

        getSessionDuration(session) {
            const seconds = Number(
                session.durationSeconds ??
                session.duration ??
                session.elapsedTime ??
                0
            );

            if (Number.isFinite(seconds) && seconds > 0) {
                return seconds;
            }

            const minutes = Number(session.studyTime || 0);

            return Number.isFinite(minutes) && minutes > 0
                ? minutes * 60
                : 0;
        },

        getSessionDate(session) {
            const value =
                session.date ||
                session.startedAt ||
                session.startTime ||
                session.createdAt ||
                session.completedAt;

            if (!value) return null;

            const date = new Date(value);

            return Number.isNaN(date.getTime()) ? null : date;
        },

        getDateKey(date) {
            return [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0")
            ].join("-");
        },

        getCurrentStreak() {
            const days = new Set(
                this.sessions
                    .map(session => {
                        const date = this.getSessionDate(session);
                        return date ? this.getDateKey(date) : null;
                    })
                    .filter(Boolean)
            );

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            let check = new Date(today);
            let streak = 0;

            if (!days.has(this.getDateKey(check))) {
                check.setDate(check.getDate() - 1);
            }

            while (days.has(this.getDateKey(check))) {
                streak++;
                check.setDate(check.getDate() - 1);
            }

            return streak;
        },

        getCompletedTasks() {
            return this.tasks.filter(task =>
                task.completed === true ||
                task.status === "completed" ||
                task.status === "done" ||
                Boolean(task.completedAt)
            ).length;
        },

        getCompletedRevisions() {
            return this.revisions.filter(
                revision => revision.completed === true
            ).length;
        },

        getStudyTime() {
            return this.sessions.reduce(
                (total, session) =>
                    total + this.getSessionDuration(session),
                0
            );
        },

        getProgress(definition) {
            switch (definition.type) {
                case "sessions":
                    return this.sessions.length;

                case "studyTime":
                    return this.getStudyTime();

                case "streak":
                    return this.getCurrentStreak();

                case "tasks":
                    return this.getCompletedTasks();

                case "subjects":
                    return this.subjects.filter(
                        subject => subject.archived !== true
                    ).length;

                case "revisions":
                    return this.getCompletedRevisions();

                default:
                    return 0;
            }
        },

        getUnlockedIds() {
            return this.achievements
                .filter(item => item.unlocked === true)
                .map(item => item.id);
        },

        saveData() {
            const result = FocuslyStorage.set(
                "achievements",
                this.achievements
            );

            if (result === false) {
                console.error("Could not save achievements.");
                return false;
            }

            return true;
        },

        checkAchievements() {
            const unlocked = this.getUnlockedIds();
            const newlyUnlocked = [];

            this.definitions.forEach(definition => {
                if (unlocked.includes(definition.id)) return;

                const progress = this.getProgress(definition);

                if (progress >= definition.target) {
                    const record = {
                        id: definition.id,
                        unlocked: true,
                        unlockedAt: new Date().toISOString(),
                        points: definition.points
                    };

                    this.achievements.push(record);
                    newlyUnlocked.push(definition);
                }
            });

            if (newlyUnlocked.length) {
                this.saveData();
                this.showNewAchievements(newlyUnlocked);
            }
        },

        showNewAchievements(items) {
            items.forEach((item, index) => {
                setTimeout(() => {
                    if (window.FocuslyApp?.showToast) {
                        FocuslyApp.showToast(
                            `🏆 Achievement unlocked: ${item.title}`,
                            "success"
                        );
                    }
                }, index * 500);
            });
        },

        isUnlocked(id) {
            return this.achievements.some(
                item => item.id === id && item.unlocked === true
            );
        },

        getUnlockedCount() {
            return this.definitions.filter(
                item => this.isUnlocked(item.id)
            ).length;
        },

        getTotalPoints() {
            return this.definitions.reduce((total, definition) => {
                return total + (
                    this.isUnlocked(definition.id)
                        ? definition.points
                        : 0
                );
            }, 0);
        },

        getCompletionPercentage() {
            return Math.round(
                (this.getUnlockedCount() / this.definitions.length) * 100
            );
        },

        createInterface() {
            const page = document.getElementById("page-achievements");

            if (!page) return;

            let container = document.getElementById(
                "achievements-container"
            );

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

                        <div class="ach-trophy">🏆</div>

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

                    <div class="ach-filters">
                        <button class="active" data-filter="all">All</button>
                        <button data-filter="unlocked">Unlocked</button>
                        <button data-filter="locked">Locked</button>
                        <button data-filter="Study">Study</button>
                        <button data-filter="Time">Time</button>
                        <button data-filter="Consistency">Consistency</button>
                        <button data-filter="Productivity">Productivity</button>
                        <button data-filter="Learning">Learning</button>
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

            this.injectStyles();
        },

        injectStyles() {
            if (document.getElementById("focusly-achievements-styles")) {
                return;
            }

            const style = document.createElement("style");

            style.id = "focusly-achievements-styles";

            style.textContent = `
                .ach-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .ach-header {
                    margin-bottom: 20px;
                }

                .ach-eyebrow {
                    display: block;
                    margin-bottom: 7px;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.3px;
                }

                .ach-header h2 {
                    margin: 0 0 7px;
                    font-size: clamp(23px, 3vw, 31px);
                }

                .ach-header p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 13px;
                    line-height: 1.5;
                }

                .ach-hero {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 20px;
                    padding: 25px;
                    margin-bottom: 16px;
                    overflow: hidden;
                    border-radius: 18px;
                    background: linear-gradient(125deg, #5146e5, #796be9);
                    color: #fff;
                    position: relative;
                }

                .ach-hero-content {
                    position: relative;
                    z-index: 1;
                }

                .ach-hero .ach-eyebrow {
                    color: #ddd9ff;
                }

                .ach-hero h3 {
                    margin: 0 0 9px;
                    font-size: clamp(19px, 3vw, 26px);
                }

                .ach-hero p {
                    margin: 0;
                    color: #e8e5ff;
                    font-size: 12px;
                    line-height: 1.5;
                }

                .ach-hero-stats {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 28px;
                    margin-top: 23px;
                }

                .ach-hero-stats div {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .ach-hero-stats strong {
                    font-size: 23px;
                }

                .ach-hero-stats span {
                    color: #e1deff;
                    font-size: 10px;
                }

                .ach-trophy {
                    flex-shrink: 0;
                    display: grid;
                    place-items: center;
                    width: 125px;
                    height: 125px;
                    border: 1px solid rgba(255,255,255,.2);
                    border-radius: 50%;
                    background: rgba(255,255,255,.12);
                    font-size: 65px;
                }

                .ach-progress-panel {
                    padding: 18px;
                    margin-bottom: 26px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .ach-progress-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 12px;
                    margin-bottom: 13px;
                }

                .ach-progress-heading div {
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                }

                .ach-progress-heading strong {
                    font-size: 13px;
                }

                .ach-progress-heading span {
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                #ach-progress-percent {
                    color: #6558df;
                    font-size: 19px;
                }

                .ach-progress-track {
                    height: 9px;
                    overflow: hidden;
                    border-radius: 20px;
                    background: var(--bg-secondary, #eceef5);
                }

                #ach-progress-fill {
                    width: 0;
                    height: 100%;
                    border-radius: inherit;
                    background: linear-gradient(90deg, #5146e5, #27b7a5);
                    transition: width .4s ease;
                }

                .ach-section-heading {
                    margin-bottom: 15px;
                }

                .ach-section-heading h3 {
                    margin: 0;
                    font-size: 17px;
                }

                .ach-filters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 17px;
                }

                .ach-filters button {
                    padding: 8px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    background: var(--card-bg, var(--surface, #fff));
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    cursor: pointer;
                }

                .ach-filters button.active {
                    color: #fff;
                    border-color: #5146e5;
                    background: #5146e5;
                }

                .ach-badge-grid {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 13px;
                }

                .ach-badge-card {
                    min-width: 0;
                    padding: 18px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 14px;
                    background: var(--card-bg, var(--surface, #fff));
                    text-align: center;
                    transition: transform .2s ease, box-shadow .2s ease;
                }

                .ach-badge-card:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 22px rgba(40, 45, 80, .08);
                }

                .ach-badge-card.locked {
                    opacity: .68;
                }

                .ach-badge-icon {
                    display: grid;
                    place-items: center;
                    width: 65px;
                    height: 65px;
                    margin: 0 auto 12px;
                    border-radius: 50%;
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 30px;
                }

                .ach-badge-card.unlocked .ach-badge-icon {
                    background: #f0edff;
                }

                .ach-badge-card h4 {
                    margin: 0 0 7px;
                    font-size: 12px;
                    overflow-wrap: anywhere;
                }

                .ach-badge-card p {
                    min-height: 34px;
                    margin: 0 0 11px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    line-height: 1.5;
                }

                .ach-badge-status {
                    display: inline-block;
                    padding: 6px 9px;
                    border-radius: 20px;
                    background: var(--bg-secondary, #f0f1f7);
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                    font-weight: 700;
                }

                .ach-badge-card.unlocked .ach-badge-status {
                    background: #e6f7f0;
                    color: #16875c;
                }

                .ach-badge-points {
                    display: block;
                    margin-top: 10px;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 700;
                }

                .ach-recent-heading {
                    margin-top: 30px;
                }

                .ach-recent-list {
                    display: grid;
                    gap: 9px;
                }

                .ach-recent-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 12px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .ach-recent-icon {
                    display: grid;
                    place-items: center;
                    width: 43px;
                    height: 43px;
                    flex-shrink: 0;
                    border-radius: 12px;
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 21px;
                }

                .ach-recent-item strong {
                    display: block;
                    margin-bottom: 4px;
                    font-size: 12px;
                }

                .ach-recent-item span {
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .ach-footer {
                    padding: 20px 10px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    text-align: center;
                }

                .ach-empty {
                    padding: 25px;
                    border: 1px dashed var(--border-color, #e7e9f1);
                    border-radius: 12px;
                    color: var(--text-muted, #8490a3);
                    text-align: center;
                    font-size: 12px;
                }

                @media (max-width: 900px) {
                    .ach-badge-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                    }
                }

                @media (max-width: 600px) {
                    .ach-hero {
                        padding: 19px;
                    }

                    .ach-trophy {
                        width: 80px;
                        height: 80px;
                        font-size: 42px;
                    }

                    .ach-hero-stats {
                        gap: 17px;
                    }

                    .ach-hero-stats strong {
                        font-size: 19px;
                    }

                    .ach-badge-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 9px;
                    }

                    .ach-badge-card {
                        padding: 15px 9px;
                    }
                }

                @media (max-width: 360px) {
                    .ach-trophy {
                        display: none;
                    }

                    .ach-hero-stats {
                        gap: 14px;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .ach-badge-card,
                    #ach-progress-fill {
                        transition: none;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        bindEvents() {
            const container = document.getElementById(
                "achievements-container"
            );

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            container.addEventListener("click", event => {
                const button = event.target.closest("[data-filter]");

                if (!button) return;

                container.querySelectorAll("[data-filter]")
                    .forEach(item => {
                        item.classList.toggle("active", item === button);
                    });

                this.renderBadges(button.dataset.filter);
            });
        },

        renderStats() {
            document.getElementById("ach-unlocked").textContent =
                this.getUnlockedCount();

            document.getElementById("ach-total").textContent =
                this.definitions.length;

            document.getElementById("ach-points").textContent =
                this.getTotalPoints();

            const percentage = this.getCompletionPercentage();

            document.getElementById("ach-progress-percent").textContent =
                `${percentage}%`;

            document.getElementById("ach-progress-fill").style.width =
                `${percentage}%`;
        },

        renderBadges(filter = "all") {
            const container = document.getElementById("ach-badge-grid");

            let items = this.definitions;

            if (filter === "unlocked") {
                items = items.filter(item => this.isUnlocked(item.id));
            } else if (filter === "locked") {
                items = items.filter(item => !this.isUnlocked(item.id));
            } else if (filter !== "all") {
                items = items.filter(item => item.category === filter);
            }

            if (!items.length) {
                container.innerHTML = `
                    <div class="ach-empty">
                        No achievements found in this category.
                    </div>
                `;
                return;
            }

            container.innerHTML = items.map(item => {
                const unlocked = this.isUnlocked(item.id);
                const progress = Math.min(
                    this.getProgress(item),
                    item.target
                );

                const progressText = item.type === "studyTime"
                    ? `${this.formatTime(progress)} / ${this.formatTime(item.target)}`
                    : `${progress} / ${item.target}`;

                return `
                    <article class="ach-badge-card ${unlocked ? "unlocked" : "locked"}">

                        <div class="ach-badge-icon">
                            ${unlocked ? item.icon : "🔒"}
                        </div>

                        <h4>${this.escapeHTML(item.title)}</h4>

                        <p>${this.escapeHTML(item.description)}</p>

                        <span class="ach-badge-status">
                            ${unlocked ? "✓ Unlocked" : "Locked"}
                        </span>

                        <span class="ach-badge-points">
                            ${unlocked ? "Earned" : progressText}
                            · ${item.points} Points
                        </span>

                    </article>
                `;
            }).join("");
        },

        formatTime(seconds) {
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);

            if (hours) return `${hours}h ${minutes}m`;

            return `${minutes}m`;
        },

        renderRecent() {
            const container = document.getElementById("ach-recent-list");

            const recent = this.achievements
                .filter(item => item.unlocked)
                .sort((a, b) => {
                    return new Date(b.unlockedAt) - new Date(a.unlockedAt);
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
                const definition = this.definitions.find(
                    item => item.id === record.id
                );

                if (!definition) return "";

                const date = new Date(record.unlockedAt);

                const dateText = Number.isNaN(date.getTime())
                    ? "Recently unlocked"
                    : date.toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                    });

                return `
                    <div class="ach-recent-item">
                        <div class="ach-recent-icon">
                            ${definition.icon}
                        </div>

                        <div>
                            <strong>${this.escapeHTML(definition.title)}</strong>
                            <span>Unlocked on ${dateText}</span>
                        </div>
                    </div>
                `;
            }).join("");
        },

        render() {
            this.renderStats();
            this.renderBadges();
            this.renderRecent();
        },

        refresh() {
            this.loadData();
            this.checkAchievements();
            this.render();
        }
    };

    window.FocuslyAchievements = FocuslyAchievements;

    function initializeAchievements() {
        if (FocuslyAchievements.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (
                FocuslyAchievements.init() ||
                attempts >= 10
            ) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeAchievements
        );
    } else {
        initializeAchievements();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (
            event.detail &&
            event.detail.page === "achievements"
        ) {
            FocuslyAchievements.refresh();
        }
    });

})();