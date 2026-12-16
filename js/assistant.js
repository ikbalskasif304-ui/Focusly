/* ============================================================
   FOCUSLY — SMART OFFLINE STUDY ASSISTANT
   File: js/assistant.js
   Version: 5.0.0
   Storage: FocuslyStorage / LocalStorage
   ============================================================ */

(function (window, document) {
    "use strict";

    const STORAGE_KEY = "focusly_assistant_conversations";
    const MAX_MESSAGES = 100;
    const MAX_MESSAGE_LENGTH = 1000;

    const Assistant = {
        initialized: false,
        sending: false,
        eventsBound: false,

        sessions: [],
        subjects: [],
        tasks: [],
        exams: [],
        revisions: [],
        conversations: [],

        quickQuestions: [
            {
                icon: "📅",
                label: "Plan my study day",
                prompt: "Create a study plan for today."
            },
            {
                icon: "📊",
                label: "Study progress",
                prompt: "Show my study progress."
            },
            {
                icon: "🎯",
                label: "Improve focus",
                prompt: "How can I improve my focus?"
            },
            {
                icon: "📚",
                label: "Subject suggestions",
                prompt: "Which subject should I study next?"
            },
            {
                icon: "🔄",
                label: "Revision help",
                prompt: "Give me revision suggestions."
            },
            {
                icon: "📝",
                label: "Pending tasks",
                prompt: "Show my pending tasks."
            }
        ],

        /* =====================================================
           INITIALIZATION
        ===================================================== */

        init() {
            const page = document.getElementById("page-assistant");

            if (!page) return false;

            const layout = page.querySelector(".assistant-layout");

            if (!layout) {
                console.warn("[Focusly Assistant] Layout not found.");
                return false;
            }

            if (!window.FocuslyStorage) {
                console.warn("[Focusly Assistant] Storage unavailable.");
                return false;
            }

            if (this.initialized) {
                this.refresh();
                return true;
            }

            this.loadData();
            this.loadConversations();

            this.createInterface(layout);
            this.injectStyles();
            this.bindEvents();

            this.renderHistory();
            this.renderSnapshot();
            this.renderRecommendations();

            this.initialized = true;

            console.info("[Focusly Assistant] Initialized.");

            return true;
        },

        /* =====================================================
           STORAGE
        ===================================================== */

        safeGetCollection(name) {
            try {
                const storage = window.FocuslyStorage;

                if (!storage) return [];

                let result = [];

                if (typeof storage.get === "function") {
                    result = storage.get(name);
                } else if (typeof storage.getAllItems === "function") {
                    result = storage.getAllItems(name);
                }

                return Array.isArray(result) ? result : [];
            } catch (error) {
                console.warn(
                    `[Focusly Assistant] Could not load ${name}:`,
                    error
                );

                return [];
            }
        },

        getSettings() {
            try {
                const storage = window.FocuslyStorage;

                if (
                    storage &&
                    typeof storage.getSettings === "function"
                ) {
                    return storage.getSettings() || {};
                }

                return storage?.get("settings") || {};
            } catch (error) {
                return {};
            }
        },

        loadData() {
            this.sessions = this.safeGetCollection("studySessions");
            this.subjects = this.safeGetCollection("subjects");
            this.tasks = this.safeGetCollection("tasks");
            this.exams = this.safeGetCollection("exams");
            this.revisions = this.safeGetCollection("revision");
        },

        loadConversations() {
            try {
                const saved = localStorage.getItem(STORAGE_KEY);
                const parsed = saved ? JSON.parse(saved) : [];

                this.conversations = Array.isArray(parsed)
                    ? parsed
                        .filter(item =>
                            item &&
                            typeof item.content === "string" &&
                            ["user", "assistant"].includes(item.role)
                        )
                        .slice(-MAX_MESSAGES)
                    : [];
            } catch (error) {
                console.warn(
                    "[Focusly Assistant] Chat history unavailable.",
                    error
                );

                this.conversations = [];
            }
        },

        saveConversations() {
            try {
                this.conversations =
                    this.conversations.slice(-MAX_MESSAGES);

                localStorage.setItem(
                    STORAGE_KEY,
                    JSON.stringify(this.conversations)
                );

                return true;
            } catch (error) {
                console.error(
                    "[Focusly Assistant] Could not save chat history.",
                    error
                );

                return false;
            }
        },

        /* =====================================================
           UTILITIES
        ===================================================== */

        normalize(value) {
            return String(value || "")
                .toLowerCase()
                .trim()
                .replace(/[^\p{L}\p{N}\s]/gu, " ")
                .replace(/\s+/g, " ");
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

        createId() {
            if (
                window.crypto &&
                typeof window.crypto.randomUUID === "function"
            ) {
                return window.crypto.randomUUID();
            }

            return (
                Date.now().toString(36) +
                Math.random().toString(36).slice(2)
            );
        },

        getDateKey(value = new Date()) {
            let date;

            if (
                typeof value === "string" &&
                /^\d{4}-\d{2}-\d{2}$/.test(value)
            ) {
                const [year, month, day] = value
                    .split("-")
                    .map(Number);

                date = new Date(year, month - 1, day);
            } else {
                date = new Date(value);
            }

            if (Number.isNaN(date.getTime())) return "";

            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");

            return `${year}-${month}-${day}`;
        },

        getGreeting() {
            const hour = new Date().getHours();

            if (hour < 12) return "Good morning";
            if (hour < 17) return "Good afternoon";

            return "Good evening";
        },

        formatTime(minutes) {
            const total = Math.max(
                0,
                Math.round(Number(minutes) || 0)
            );

            const hours = Math.floor(total / 60);
            const remaining = total % 60;

            if (hours && remaining) {
                return `${hours}h ${remaining}m`;
            }

            if (hours) return `${hours}h`;

            return `${remaining}m`;
        },

        getSessionDate(session) {
            if (!session || typeof session !== "object") {
                return null;
            }

            const candidates = [
                session.completedAt,
                session.endedAt,
                session.date,
                session.startedAt,
                session.startTime,
                session.createdAt
            ];

            for (const value of candidates) {
                if (!value) continue;

                let date;

                if (
                    typeof value === "string" &&
                    /^\d{4}-\d{2}-\d{2}$/.test(value)
                ) {
                    const [year, month, day] = value
                        .split("-")
                        .map(Number);

                    date = new Date(year, month - 1, day);
                } else {
                    date = new Date(value);
                }

                if (!Number.isNaN(date.getTime())) {
                    return date;
                }
            }

            return null;
        },

        getSessionMinutes(session) {
            if (!session || typeof session !== "object") {
                return 0;
            }

            const minuteFields = [
                session.durationMinutes,
                session.studyMinutes,
                session.minutes,
                session.studyTime
            ];

            for (const value of minuteFields) {
                if (
                    value === null ||
                    value === undefined ||
                    value === ""
                ) {
                    continue;
                }

                const minutes = Number(value);

                if (
                    Number.isFinite(minutes) &&
                    minutes > 0
                ) {
                    return minutes;
                }
            }

            const secondFields = [
                session.durationSeconds,
                session.elapsedSeconds,
                session.elapsedTime,
                session.duration
            ];

            for (const value of secondFields) {
                if (
                    value === null ||
                    value === undefined ||
                    value === ""
                ) {
                    continue;
                }

                const seconds = Number(value);

                if (
                    Number.isFinite(seconds) &&
                    seconds > 0
                ) {
                    return seconds / 60;
                }
            }

            const start = new Date(session.startedAt);
            const end = new Date(session.endedAt);

            if (
                session.startedAt &&
                session.endedAt &&
                !Number.isNaN(start.getTime()) &&
                !Number.isNaN(end.getTime()) &&
                end >= start
            ) {
                return (end - start) / 60000;
            }

            return 0;
        },

        /* =====================================================
           STUDY DATA
        ===================================================== */

        getTodaySessions() {
            const today = this.getDateKey();

            return this.sessions.filter(session => {
                const date = this.getSessionDate(session);

                return (
                    date &&
                    this.getDateKey(date) === today &&
                    this.getSessionMinutes(session) > 0
                );
            });
        },

        getTodayMinutes() {
            return this.getTodaySessions().reduce(
                (total, session) =>
                    total + this.getSessionMinutes(session),
                0
            );
        },

        getTotalMinutes() {
            return this.sessions.reduce(
                (total, session) =>
                    total + this.getSessionMinutes(session),
                0
            );
        },

        getSubjectName(id) {
            const subject = this.subjects.find(item =>
                String(item.id) === String(id)
            );

            return subject
                ? subject.name || "Unnamed Subject"
                : "General Study";
        },

        getSubjectPerformance() {
            const result = {};

            this.sessions.forEach(session => {
                const subjectId =
                    session.subjectId ??
                    session.subjectID ??
                    null;

                const subjectName = subjectId
                    ? this.getSubjectName(subjectId)
                    : (
                        session.subject ||
                        "General Study"
                    );

                const key = subjectId
                    ? String(subjectId)
                    : subjectName;

                if (!result[key]) {
                    result[key] = {
                        id: key,
                        name: subjectName,
                        minutes: 0,
                        sessions: 0
                    };
                }

                result[key].minutes +=
                    this.getSessionMinutes(session);

                if (this.getSessionMinutes(session) > 0) {
                    result[key].sessions++;
                }
            });

            return Object.values(result)
                .filter(item => item.minutes > 0)
                .sort((a, b) => b.minutes - a.minutes);
        },

        isTaskCompleted(task) {
            return (
                task.completed === true ||
                task.status === "completed" ||
                task.status === "done" ||
                Boolean(task.completedAt)
            );
        },

        getPendingTasks() {
            return this.tasks.filter(task =>
                !this.isTaskCompleted(task)
            );
        },

        getUpcomingExams() {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            return this.exams
                .map(exam => {
                    const value =
                        exam.examDate ||
                        exam.date ||
                        exam.startDate;

                    if (!value) {
                        return {
                            ...exam,
                            parsedDate: null
                        };
                    }

                    let date;

                    if (
                        typeof value === "string" &&
                        /^\d{4}-\d{2}-\d{2}$/.test(value)
                    ) {
                        const [year, month, day] = value
                            .split("-")
                            .map(Number);

                        date = new Date(year, month - 1, day);
                    } else {
                        date = new Date(value);
                    }

                    return {
                        ...exam,
                        parsedDate: date
                    };
                })
                .filter(exam =>
                    exam.parsedDate &&
                    !Number.isNaN(exam.parsedDate.getTime()) &&
                    exam.parsedDate >= today
                )
                .sort(
                    (a, b) =>
                        a.parsedDate - b.parsedDate
                );
        },

        getPendingRevisions() {
            return this.revisions.filter(item =>
                !(
                    item.completed === true ||
                    item.status === "completed" ||
                    item.status === "done" ||
                    Boolean(item.completedAt)
                )
            );
        },

        getDailyGoal() {
            const settings = this.getSettings();

            const candidates = [
                settings.dailyStudyGoal,
                settings.studyGoal,
                settings.dailyGoal
            ];

            const value = candidates
                .map(Number)
                .find(number =>
                    Number.isFinite(number) && number > 0
                );

            return value || 240;
        },

        getSummary() {
            const today = this.getTodayMinutes();
            const goal = this.getDailyGoal();

            return {
                today,
                goal,

                percentage: Math.min(
                    100,
                    Math.round((today / goal) * 100)
                ),

                total: this.getTotalMinutes(),
                sessions: this.sessions.length,
                subjects: this.subjects.filter(
                    subject => !subject.archived
                ).length,
                tasks: this.getPendingTasks().length,
                revisions: this.getPendingRevisions().length,
                exams: this.getUpcomingExams().length
            };
        },

        /* =====================================================
           STUDY PLAN
        ===================================================== */

        createStudyPlan() {
            const plan = [];

            const exams = this.getUpcomingExams();
            const revisions = this.getPendingRevisions();
            const tasks = this.getPendingTasks();
            const subjects = this.getSubjectPerformance();

            if (exams.length) {
                const exam = exams[0];

                plan.push({
                    icon: "🎯",
                    title: "Exam Preparation",
                    detail:
                        exam.title ||
                        exam.name ||
                        exam.subject ||
                        "Prepare for your upcoming exam",
                    duration: "30 minutes"
                });
            }

            if (revisions.length) {
                const revision = revisions[0];

                plan.push({
                    icon: "🔄",
                    title: "Revision Session",
                    detail:
                        revision.title ||
                        revision.topic ||
                        "Review a pending topic",
                    duration: "20 minutes"
                });
            }

            if (tasks.length) {
                const task = tasks[0];

                plan.push({
                    icon: "📝",
                    title: "Complete a Task",
                    detail:
                        task.title ||
                        task.name ||
                        "Work on a pending task",
                    duration: "25 minutes"
                });
            }

            if (subjects.length) {
                plan.push({
                    icon: "📚",
                    title: "Subject Practice",
                    detail: `Review ${subjects[0].name}`,
                    duration: "25 minutes"
                });
            }

            if (!plan.length) {
                plan.push({
                    icon: "🌱",
                    title: "Start Learning",
                    detail:
                        "Choose a subject and one small learning goal.",
                    duration: "25 minutes"
                });
            }

            return plan;
        },

        /* =====================================================
           RESPONSE ENGINE
        ===================================================== */

        getResponse(message) {
            const text = this.normalize(message);

            if (!text) {
                return "Please enter a question.";
            }

            if (
                /^(hi|hello|hey|good morning|good afternoon|good evening)$/.test(text)
            ) {
                return (
                    `${this.getGreeting()}! Welcome to Focusly.\n\n` +
                    "I can help you organize your study routine, " +
                    "review your progress and plan your learning."
                );
            }

            if (
                text.includes("plan") ||
                text.includes("schedule") ||
                text.includes("routine")
            ) {
                return this.buildPlanResponse();
            }

            if (
                text.includes("focus") ||
                text.includes("concentration") ||
                text.includes("distract")
            ) {
                return this.buildFocusResponse();
            }

            if (
                text.includes("revision") ||
                text.includes("revise")
            ) {
                return this.buildRevisionResponse();
            }

            if (
                text.includes("exam") ||
                text.includes("test")
            ) {
                return this.buildExamResponse();
            }

            if (
                text.includes("progress") ||
                text.includes("performance") ||
                text.includes("summary")
            ) {
                return this.buildProgressResponse();
            }

            if (
                text.includes("task") ||
                text.includes("assignment")
            ) {
                return this.buildTaskResponse();
            }

            if (
                text.includes("subject")
            ) {
                return this.buildSubjectResponse();
            }

            if (
                text.includes("time") ||
                text.includes("manage")
            ) {
                return this.buildTimeResponse();
            }

            if (
                text.includes("motivation") ||
                text.includes("motivate")
            ) {
                return this.buildMotivationResponse();
            }

            if (
                text.includes("goal") ||
                text.includes("target")
            ) {
                return this.buildGoalResponse();
            }

            return this.buildGeneralResponse();
        },

        buildPlanResponse() {
            const plan = this.createStudyPlan();

            let response =
                "Here is a suggested study plan based on your Focusly data:\n\n";

            plan.forEach((item, index) => {
                response +=
                    `${index + 1}. ${item.icon} ${item.title}\n`;

                response += `${item.detail}\n`;
                response += `Suggested time: ${item.duration}\n\n`;
            });

            response +=
                "Adjust this plan according to your school schedule, available time and energy.";

            return response;
        },

        buildFocusResponse() {
            return (
                "Here are some practical ways to support your focus:\n\n" +
                "1. Set one clear and manageable study goal.\n" +
                "2. Keep unrelated apps and tabs away while studying.\n" +
                "3. Try a comfortable focus session followed by a break.\n" +
                "4. Keep your study materials ready before starting.\n" +
                "5. Take breaks when you need them.\n\n" +
                "A consistent and realistic routine is more useful than an exhausting one."
            );
        },

        buildRevisionResponse() {
            const items = this.getPendingRevisions();

            if (!items.length) {
                return (
                    "You don't have any pending revisions recorded.\n\n" +
                    "Add topics in Revision Center to organize your review sessions."
                );
            }

            let response =
                `You have ${items.length} pending revision items:\n\n`;

            items.slice(0, 8).forEach((item, index) => {
                response +=
                    `${index + 1}. ${item.title || item.topic || "Untitled topic"}\n`;
            });

            response +=
                "\nStart with one topic and check your understanding.";

            return response;
        },

        buildExamResponse() {
            const exams = this.getUpcomingExams();

            if (!exams.length) {
                return (
                    "No upcoming exams are currently recorded.\n\n" +
                    "Add your exam dates in Exam Center to get more relevant suggestions."
                );
            }

            const exam = exams[0];

            const name =
                exam.title ||
                exam.name ||
                exam.subject ||
                "Upcoming exam";

            const date = exam.parsedDate.toLocaleDateString(
                "en-US",
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );

            return (
                `Your next recorded exam is ${name} on ${date}.\n\n` +
                "Suggested preparation:\n" +
                "1. Review the syllabus.\n" +
                "2. Divide topics into manageable sections.\n" +
                "3. Practice questions.\n" +
                "4. Review difficult concepts.\n" +
                "5. Keep time for breaks and rest."
            );
        },

        buildProgressResponse() {
            const data = this.getSummary();

            return (
                "Here is your Focusly study overview:\n\n" +
                `Today's study time: ${this.formatTime(data.today)}\n` +
                `Daily goal: ${this.formatTime(data.goal)}\n` +
                `Goal completed: ${data.percentage}%\n` +
                `Total recorded study time: ${this.formatTime(data.total)}\n` +
                `Study sessions: ${data.sessions}\n` +
                `Subjects: ${data.subjects}\n` +
                `Pending tasks: ${data.tasks}\n` +
                `Pending revisions: ${data.revisions}\n` +
                `Upcoming exams: ${data.exams}\n\n` +
                "Visit Analytics Center for more detailed reports."
            );
        },

        buildTaskResponse() {
            const tasks = this.getPendingTasks();

            if (!tasks.length) {
                return (
                    "You currently have no pending tasks recorded.\n\n" +
                    "Add your next assignment in Tasks & Assignments."
                );
            }

            let response =
                `You have ${tasks.length} pending tasks:\n\n`;

            tasks.slice(0, 8).forEach((task, index) => {
                response +=
                    `${index + 1}. ${task.title || task.name || "Untitled task"}\n`;
            });

            response +=
                "\nChoose one task and divide it into smaller steps.";

            return response;
        },

        buildSubjectResponse() {
            const subjects = this.subjects.filter(
                subject => !subject.archived
            );

            if (!subjects.length) {
                return (
                    "You haven't added any subjects yet.\n\n" +
                    "Open My Subjects to add your subjects."
                );
            }

            const performance = this.getSubjectPerformance();

            let response = "Here are your subjects:\n\n";

            subjects.forEach((subject, index) => {
                const item = performance.find(
                    entry =>
                        String(entry.id) === String(subject.id)
                );

                response +=
                    `${index + 1}. ${subject.name || "Unnamed Subject"}`;

                if (item) {
                    response +=
                        ` — ${this.formatTime(item.minutes)} recorded`;
                }

                response += "\n";
            });

            response +=
                "\nRecorded study time does not measure your actual understanding.";

            return response;
        },

        buildTimeResponse() {
            const data = this.getSummary();

            const remaining = Math.max(
                0,
                data.goal - data.today
            );

            return (
                `Your recorded study time today is ${this.formatTime(data.today)}.\n\n` +
                `Your daily goal is ${this.formatTime(data.goal)}.\n\n` +
                `Remaining to reach your goal: ${this.formatTime(remaining)}.\n\n` +
                "Try planning manageable study sessions with breaks."
            );
        },

        buildMotivationResponse() {
            return (
                "You don't need to finish everything at once.\n\n" +
                "Choose one small task, work on it at a comfortable pace, " +
                "and take breaks when needed.\n\n" +
                "A realistic routine is easier to maintain than an overly demanding one."
            );
        },

        buildGoalResponse() {
            const data = this.getSummary();

            return (
                `Your daily study goal is ${this.formatTime(data.goal)}.\n\n` +
                `Today's recorded progress is ${data.percentage}%.\n\n` +
                "Keep your goals realistic and make room for school, other responsibilities and rest."
            );
        },

        buildGeneralResponse() {
            return (
                "I'm your Focusly offline study assistant.\n\n" +
                "I can help you with:\n" +
                "• Study planning\n" +
                "• Study progress\n" +
                "• Focus suggestions\n" +
                "• Subject recommendations\n" +
                "• Pending tasks\n" +
                "• Exam preparation\n" +
                "• Revision reminders\n" +
                "• Daily study goals\n\n" +
                "Try asking: \"Show my study progress\" or \"Plan my study day\"."
            );
        },

        /* =====================================================
           MESSAGES
        ===================================================== */

        addMessage(role, content) {
            const message = {
                id: this.createId(),
                role,
                content: String(content || "").slice(
                    0,
                    MAX_MESSAGE_LENGTH * 4
                ),
                createdAt: new Date().toISOString()
            };

            this.conversations.push(message);

            this.conversations =
                this.conversations.slice(-MAX_MESSAGES);

            this.saveConversations();

            return message;
        },

        sendMessage(message) {
            if (this.sending) return false;

            const content = String(message || "")
                .trim()
                .slice(0, MAX_MESSAGE_LENGTH);

            if (!content) return false;

            this.sending = true;

            const input = document.getElementById(
                "assistant-input"
            );

            const sendButton = document.querySelector(
                "#assistant-form button[type='submit']"
            );

            if (input) {
                input.value = "";
                input.disabled = true;
            }

            if (sendButton) {
                sendButton.disabled = true;
            }

            this.addMessage("user", content);
            this.renderHistory();
            this.showTyping();

            window.setTimeout(() => {
                try {
                    const response = this.getResponse(content);

                    this.addMessage("assistant", response);
                    this.renderHistory();
                } catch (error) {
                    console.error(
                        "[Focusly Assistant] Response error:",
                        error
                    );

                    this.addMessage(
                        "assistant",
                        "I couldn't process that request. Please try again."
                    );

                    this.renderHistory();
                }

                this.hideTyping();

                this.sending = false;

                if (input) {
                    input.disabled = false;
                    input.focus();
                }

                if (sendButton) {
                    sendButton.disabled = false;
                }
            }, 350);

            return true;
        },

        clearHistory() {
            const clear = window.confirm(
                "Clear your entire assistant conversation?"
            );

            if (!clear) return;

            this.conversations = [];
            this.saveConversations();
            this.renderHistory();

            this.showWelcomeMessage();

            if (
                window.FocuslyApp &&
                typeof window.FocuslyApp.showToast === "function"
            ) {
                window.FocuslyApp.showToast(
                    "Chat history cleared.",
                    "success"
                );
            }
        },

        showWelcomeMessage() {
            const container = document.getElementById(
                "assistant-messages"
            );

            if (!container) return;

            this.renderWelcome(container);
        },

        /* =====================================================
           INTERFACE
        ===================================================== */

        createInterface(layout) {
            layout.innerHTML = `
                <div class="fa3-layout">

                    <section class="fa3-chat-card">

                        <header class="fa3-chat-header">

                            <div class="fa3-avatar">✨</div>

                            <div class="fa3-chat-title">
                                <h3>Focusly Assistant</h3>
                                <span>
                                    <i></i>
                                    Offline Study Companion
                                </span>
                            </div>

                            <button
                                type="button"
                                id="fa3-clear"
                                class="fa3-clear">
                                Clear Chat
                            </button>

                        </header>

                        <div
                            id="assistant-messages"
                            class="fa3-messages"
                            aria-live="polite"
                            aria-label="Assistant conversation">
                        </div>

                        <div
                            id="fa3-typing"
                            class="fa3-typing"
                            hidden>
                            <span></span>
                            <span></span>
                            <span></span>
                            <small>Thinking...</small>
                        </div>

                        <form
                            id="assistant-form"
                            class="fa3-input-area">

                            <input
                                type="text"
                                id="assistant-input"
                                placeholder="Ask me about your studies..."
                                autocomplete="off"
                                maxlength="${MAX_MESSAGE_LENGTH}"
                                required>

                            <button
                                type="submit"
                                aria-label="Send message">
                                ➤
                            </button>

                        </form>

                        <div class="fa3-disclaimer">
                            Offline assistant · Your study data stays on this device
                        </div>

                    </section>

                    <aside class="fa3-sidebar">

                        <section class="fa3-card">

                            <div class="fa3-card-heading">
                                <div>
                                    <span class="fa3-label">YOUR ACTIVITY</span>
                                    <h3>Study Overview</h3>
                                </div>
                                <span class="fa3-heading-icon">📊</span>
                            </div>

                            <div class="fa3-stat">
                                <span>Today's Study</span>
                                <strong id="fa3-today">0m</strong>
                            </div>

                            <div class="fa3-stat">
                                <span>Daily Goal</span>
                                <strong id="fa3-goal">0m</strong>
                            </div>

                            <div class="fa3-progress">
                                <div id="fa3-progress-fill"></div>
                            </div>

                            <div
                                id="fa3-progress-label"
                                class="fa3-progress-label">
                                0% completed
                            </div>

                            <div class="fa3-mini-stats">

                                <div>
                                    <strong id="fa3-tasks">0</strong>
                                    <span>Tasks</span>
                                </div>

                                <div>
                                    <strong id="fa3-revisions">0</strong>
                                    <span>Revisions</span>
                                </div>

                                <div>
                                    <strong id="fa3-subjects">0</strong>
                                    <span>Subjects</span>
                                </div>

                            </div>

                        </section>

                        <section class="fa3-card">

                            <div class="fa3-card-heading">
                                <div>
                                    <span class="fa3-label">QUICK ACCESS</span>
                                    <h3>Ask Assistant</h3>
                                </div>
                                <span class="fa3-heading-icon">💡</span>
                            </div>

                            <div
                                id="fa3-quick-questions"
                                class="fa3-quick-questions">
                            </div>

                        </section>

                        <section class="fa3-card">

                            <div class="fa3-card-heading">
                                <div>
                                    <span class="fa3-label">SMART SUGGESTIONS</span>
                                    <h3>Study Recommendations</h3>
                                </div>
                                <span class="fa3-heading-icon">🎯</span>
                            </div>

                            <div
                                id="fa3-recommendations"
                                class="fa3-recommendations">
                            </div>

                        </section>

                        <section class="fa3-tip-card">
                            <span>🌱</span>
                            <div>
                                <strong>Small steps matter</strong>
                                <p>
                                    A realistic study routine can help
                                    you make steady progress.
                                </p>
                            </div>
                        </section>

                    </aside>

                </div>
            `;

            this.renderQuickQuestions();
        },

        /* =====================================================
           STYLES
        ===================================================== */

        injectStyles() {
            if (document.getElementById("fa3-assistant-styles")) {
                return;
            }

            const style = document.createElement("style");
            style.id = "fa3-assistant-styles";

            style.textContent = `
                #page-assistant .fa3-layout {
                    display: grid;
                    grid-template-columns: minmax(0, 1.65fr) minmax(260px, 1fr);
                    gap: 18px;
                    align-items: start;
                }

                #page-assistant .fa3-chat-card,
                #page-assistant .fa3-card {
                    background: var(--card-bg, #fff);
                    border: 1px solid var(--border-color, #e7eaf0);
                    border-radius: 17px;
                    overflow: hidden;
                }

                #page-assistant .fa3-chat-header {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 17px;
                    border-bottom: 1px solid var(--border-color, #e7eaf0);
                }

                #page-assistant .fa3-avatar {
                    display: grid;
                    place-items: center;
                    width: 44px;
                    height: 44px;
                    flex-shrink: 0;
                    border-radius: 14px;
                    background: #eeedff;
                    font-size: 22px;
                }

                #page-assistant .fa3-chat-title {
                    flex: 1;
                    min-width: 0;
                }

                #page-assistant .fa3-chat-title h3 {
                    margin: 0 0 5px;
                    font-size: 14px;
                    color: var(--text-primary, #243047);
                }

                #page-assistant .fa3-chat-title span {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                #page-assistant .fa3-chat-title span i {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: #22b983;
                }

                #page-assistant .fa3-clear {
                    padding: 8px 10px;
                    border: 1px solid var(--border-color, #e7eaf0);
                    border-radius: 8px;
                    background: transparent;
                    color: var(--text-primary, #243047);
                    font-size: 10px;
                    cursor: pointer;
                }

                #page-assistant .fa3-messages {
                    display: flex;
                    flex-direction: column;
                    gap: 15px;
                    height: 440px;
                    overflow-y: auto;
                    padding: 18px;
                    scroll-behavior: smooth;
                }

                #page-assistant .fa3-message {
                    display: flex;
                    flex-direction: column;
                    max-width: 88%;
                    gap: 5px;
                }

                #page-assistant .fa3-message.user {
                    align-self: flex-end;
                    align-items: flex-end;
                }

                #page-assistant .fa3-message.assistant {
                    align-self: flex-start;
                    align-items: flex-start;
                }

                #page-assistant .fa3-bubble {
                    padding: 12px 14px;
                    border-radius: 13px;
                    background: var(--bg-secondary, #f1f2f8);
                    color: var(--text-primary, #243047);
                    font-size: 12px;
                    line-height: 1.75;
                    white-space: pre-wrap;
                    overflow-wrap: anywhere;
                }

                #page-assistant .fa3-message.user .fa3-bubble {
                    color: #fff;
                    background: #5955d9;
                    border-bottom-right-radius: 4px;
                }

                #page-assistant .fa3-message.assistant .fa3-bubble {
                    border-bottom-left-radius: 4px;
                }

                #page-assistant .fa3-time {
                    padding: 0 4px;
                    color: var(--text-muted, #8993a4);
                    font-size: 9px;
                }

                #page-assistant .fa3-typing {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                    padding: 0 18px 13px;
                }

                #page-assistant .fa3-typing[hidden] {
                    display: none;
                }

                #page-assistant .fa3-typing span {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    background: #6259dc;
                    animation: fa3Bounce .7s infinite alternate;
                }

                #page-assistant .fa3-typing span:nth-child(2) {
                    animation-delay: .15s;
                }

                #page-assistant .fa3-typing span:nth-child(3) {
                    animation-delay: .3s;
                }

                #page-assistant .fa3-typing small {
                    margin-left: 6px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                @keyframes fa3Bounce {
                    to {
                        opacity: .35;
                        transform: translateY(-4px);
                    }
                }

                #page-assistant .fa3-input-area {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding: 13px;
                    border-top: 1px solid var(--border-color, #e7eaf0);
                }

                #page-assistant .fa3-input-area input {
                    flex: 1;
                    min-width: 0;
                    height: 43px;
                    padding: 0 13px;
                    border: 1px solid var(--border-color, #e7eaf0);
                    border-radius: 10px;
                    outline: none;
                    background: var(--bg-secondary, #f5f6fa);
                    color: var(--text-primary, #243047);
                    font: inherit;
                    font-size: 12px;
                }

                #page-assistant .fa3-input-area input:focus {
                    border-color: #6259dc;
                }

                #page-assistant .fa3-input-area button {
                    display: grid;
                    place-items: center;
                    width: 43px;
                    height: 43px;
                    border: 0;
                    border-radius: 11px;
                    background: #5955d9;
                    color: #fff;
                    font-size: 19px;
                    cursor: pointer;
                    transition: transform .2s ease, opacity .2s ease;
                }

                #page-assistant .fa3-input-area button:hover {
                    transform: translateY(-2px);
                }

                #page-assistant .fa3-input-area button:disabled {
                    opacity: .5;
                    cursor: not-allowed;
                }

                #page-assistant .fa3-disclaimer {
                    padding: 0 14px 13px;
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                    line-height: 1.5;
                }

                #page-assistant .fa3-sidebar {
                    display: grid;
                    gap: 14px;
                }

                #page-assistant .fa3-card {
                    padding: 16px;
                }

                #page-assistant .fa3-card-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 10px;
                    margin-bottom: 14px;
                }

                #page-assistant .fa3-label {
                    display: block;
                    margin-bottom: 5px;
                    color: #655bdc;
                    font-size: 9px;
                    font-weight: 800;
                    letter-spacing: 1px;
                }

                #page-assistant .fa3-card-heading h3 {
                    margin: 0;
                    color: var(--text-primary, #243047);
                    font-size: 14px;
                }

                #page-assistant .fa3-heading-icon {
                    display: grid;
                    place-items: center;
                    width: 34px;
                    height: 34px;
                    border-radius: 10px;
                    background: var(--bg-secondary, #f1f2f8);
                    font-size: 17px;
                }

                #page-assistant .fa3-stat {
                    display: flex;
                    justify-content: space-between;
                    gap: 10px;
                    padding: 10px 0;
                    border-top: 1px solid var(--border-color, #e7eaf0);
                    color: var(--text-primary, #243047);
                    font-size: 11px;
                }

                #page-assistant .fa3-stat span {
                    color: var(--text-muted, #8490a3);
                }

                #page-assistant .fa3-stat strong {
                    font-size: 12px;
                }

                #page-assistant .fa3-progress {
                    height: 7px;
                    margin: 4px 0 7px;
                    overflow: hidden;
                    border-radius: 10px;
                    background: var(--bg-secondary, #eceef4);
                }

                #page-assistant .fa3-progress div {
                    width: 0;
                    height: 100%;
                    border-radius: inherit;
                    background: linear-gradient(90deg, #655bdc, #26b58b);
                    transition: width .4s ease;
                }

                #page-assistant .fa3-progress-label {
                    margin-bottom: 12px;
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                    text-align: right;
                }

                #page-assistant .fa3-mini-stats {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 8px;
                }

                #page-assistant .fa3-mini-stats div {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    padding: 10px 5px;
                    border-radius: 9px;
                    background: var(--bg-secondary, #f2f3f8);
                    text-align: center;
                }

                #page-assistant .fa3-mini-stats strong {
                    color: var(--text-primary, #243047);
                    font-size: 16px;
                }

                #page-assistant .fa3-mini-stats span {
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                }

                #page-assistant .fa3-quick-questions {
                    display: grid;
                    gap: 8px;
                }

                #page-assistant .fa3-quick-button {
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    width: 100%;
                    padding: 10px;
                    border: 1px solid var(--border-color, #e7eaf0);
                    border-radius: 9px;
                    background: var(--bg-secondary, #f7f7fb);
                    color: var(--text-primary, #243047);
                    font-size: 10px;
                    text-align: left;
                    cursor: pointer;
                    transition: border-color .2s ease, transform .2s ease;
                }

                #page-assistant .fa3-quick-button:hover {
                    border-color: #655bdc;
                    transform: translateX(3px);
                }

                #page-assistant .fa3-recommendation {
                    display: flex;
                    gap: 9px;
                    padding: 10px 0;
                    border-top: 1px solid var(--border-color, #e7eaf0);
                }

                #page-assistant .fa3-recommendation:first-child {
                    border-top: 0;
                }

                #page-assistant .fa3-rec-icon {
                    font-size: 17px;
                }

                #page-assistant .fa3-rec-content strong {
                    display: block;
                    margin-bottom: 4px;
                    color: var(--text-primary, #243047);
                    font-size: 11px;
                }

                #page-assistant .fa3-rec-content p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    line-height: 1.5;
                }

                #page-assistant .fa3-tip-card {
                    display: flex;
                    gap: 11px;
                    padding: 15px;
                    border: 1px solid var(--border-color, #e6e3ff);
                    border-radius: 14px;
                    background: var(--bg-secondary, #f4f2ff);
                    color: var(--text-primary, #28304a);
                }

                #page-assistant .fa3-tip-card > span {
                    font-size: 22px;
                }

                #page-assistant .fa3-tip-card strong {
                    font-size: 11px;
                }

                #page-assistant .fa3-tip-card p {
                    margin: 5px 0 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                    line-height: 1.5;
                }

                @media(max-width: 850px) {
                    #page-assistant .fa3-layout {
                        grid-template-columns: 1fr;
                    }

                    #page-assistant .fa3-sidebar {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    #page-assistant .fa3-tip-card {
                        grid-column: 1 / -1;
                    }
                }

                @media(max-width: 600px) {
                    #page-assistant .fa3-sidebar {
                        grid-template-columns: 1fr;
                    }

                    #page-assistant .fa3-tip-card {
                        grid-column: auto;
                    }

                    #page-assistant .fa3-messages {
                        height: 380px;
                        padding: 13px;
                    }

                    #page-assistant .fa3-message {
                        max-width: 95%;
                    }

                    #page-assistant .fa3-chat-header {
                        padding: 13px;
                    }

                    #page-assistant .fa3-clear {
                        padding: 7px;
                    }
                }

                @media(prefers-reduced-motion: reduce) {
                    #page-assistant .fa3-typing span {
                        animation: none;
                    }

                    #page-assistant .fa3-quick-button,
                    #page-assistant .fa3-input-area button {
                        transition: none;
                    }
                }

                html[data-theme="dark"] #page-assistant .fa3-tip-card,
                body.dark-theme #page-assistant .fa3-tip-card {
                    background: var(--card-bg, #25283b);
                    border-color: var(--border-color, #3b3e55);
                    color: var(--text-primary, #f0f0fa);
                }
            `;

            document.head.appendChild(style);
        },

        /* =====================================================
           RENDERING
        ===================================================== */

        renderHistory() {
            const container = document.getElementById(
                "assistant-messages"
            );

            if (!container) return;

            container.innerHTML = "";

            if (!this.conversations.length) {
                this.renderWelcome(container);
                return;
            }

            this.conversations.forEach(message => {
                this.renderMessage(message, container);
            });

            container.scrollTop = container.scrollHeight;
        },

        renderWelcome(container) {
            const wrapper = document.createElement("div");
            wrapper.className = "fa3-message assistant";

            const bubble = document.createElement("div");
            bubble.className = "fa3-bubble";

            bubble.textContent =
                `${this.getGreeting()}! Welcome to Focusly.\n\n` +
                "I'm here to help you organize your study routine, " +
                "review your progress and prepare a manageable study plan.\n\n" +
                "Choose a quick question or type your own question below.";

            wrapper.appendChild(bubble);
            container.appendChild(wrapper);
        },

        renderMessage(message, container) {
            const wrapper = document.createElement("div");

            wrapper.className =
                "fa3-message " +
                (message.role === "user" ? "user" : "assistant");

            const bubble = document.createElement("div");
            bubble.className = "fa3-bubble";

            // textContent prevents HTML injection.
            bubble.textContent = message.content || "";

            const time = document.createElement("span");
            time.className = "fa3-time";

            const date = new Date(message.createdAt);

            time.textContent = Number.isNaN(date.getTime())
                ? ""
                : date.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                });

            wrapper.appendChild(bubble);
            wrapper.appendChild(time);

            container.appendChild(wrapper);
        },

        renderSnapshot() {
            const data = this.getSummary();

            const setText = (id, value) => {
                const element = document.getElementById(id);

                if (element) {
                    element.textContent = value;
                }
            };

            setText("fa3-today", this.formatTime(data.today));
            setText("fa3-goal", this.formatTime(data.goal));
            setText("fa3-tasks", data.tasks);
            setText("fa3-revisions", data.revisions);
            setText("fa3-subjects", data.subjects);

            setText(
                "fa3-progress-label",
                `${data.percentage}% completed`
            );

            const fill = document.getElementById(
                "fa3-progress-fill"
            );

            if (fill) {
                fill.style.width = `${data.percentage}%`;
            }
        },

        renderQuickQuestions() {
            const container = document.getElementById(
                "fa3-quick-questions"
            );

            if (!container) return;

            container.innerHTML = "";

            this.quickQuestions.forEach(item => {
                const button = document.createElement("button");

                button.type = "button";
                button.className = "fa3-quick-button";
                button.dataset.prompt = item.prompt;

                const icon = document.createElement("span");
                icon.textContent = item.icon;

                const label = document.createElement("span");
                label.textContent = item.label;

                button.appendChild(icon);
                button.appendChild(label);

                container.appendChild(button);
            });
        },

        renderRecommendations() {
            const container = document.getElementById(
                "fa3-recommendations"
            );

            if (!container) return;

            container.innerHTML = "";

            const recommendations = [];

            const tasks = this.getPendingTasks();
            const exams = this.getUpcomingExams();
            const revisions = this.getPendingRevisions();
            const subjects = this.getSubjectPerformance();

            if (exams.length) {
                recommendations.push({
                    icon: "🎯",
                    title: "Upcoming Exam",
                    detail:
                        exams[0].title ||
                        exams[0].name ||
                        exams[0].subject ||
                        "Prepare for your next exam."
                });
            }

            if (revisions.length) {
                recommendations.push({
                    icon: "🔄",
                    title: "Revision Reminder",
                    detail: `${revisions.length} pending revision topics.`
                });
            }

            if (tasks.length) {
                recommendations.push({
                    icon: "📝",
                    title: "Pending Tasks",
                    detail: `${tasks.length} tasks still need your attention.`
                });
            }

            if (subjects.length) {
                recommendations.push({
                    icon: "📚",
                    title: "Subject Practice",
                    detail: `Consider reviewing ${subjects[0].name}.`
                });
            }

            if (!recommendations.length) {
                recommendations.push({
                    icon: "🌱",
                    title: "Build Your Routine",
                    detail:
                        "Add subjects and tasks to receive more relevant suggestions."
                });
            }

            recommendations.forEach(item => {
                const row = document.createElement("div");
                row.className = "fa3-recommendation";

                const icon = document.createElement("span");
                icon.className = "fa3-rec-icon";
                icon.textContent = item.icon;

                const content = document.createElement("div");
                content.className = "fa3-rec-content";

                const title = document.createElement("strong");
                title.textContent = item.title;

                const detail = document.createElement("p");
                detail.textContent = item.detail;

                content.appendChild(title);
                content.appendChild(detail);

                row.appendChild(icon);
                row.appendChild(content);

                container.appendChild(row);
            });
        },

        showTyping() {
            const element = document.getElementById("fa3-typing");

            if (element) {
                element.hidden = false;
            }
        },

        hideTyping() {
            const element = document.getElementById("fa3-typing");

            if (element) {
                element.hidden = true;
            }
        },

        /* =====================================================
           EVENTS
        ===================================================== */

        bindEvents() {
            const layout = document.querySelector(
                "#page-assistant .assistant-layout"
            );

            if (!layout || this.eventsBound) return;

            this.eventsBound = true;

            const form = document.getElementById("assistant-form");
            const input = document.getElementById("assistant-input");

            if (!form || !input) {
                console.error(
                    "[Focusly Assistant] Form elements not found."
                );

                return;
            }

            form.addEventListener("submit", event => {
                event.preventDefault();

                const message = input.value.trim();

                if (!message) return;

                this.sendMessage(message);
            });

            layout.addEventListener("click", event => {
                const target = event.target;

                if (!(target instanceof Element)) return;

                const quickButton = target.closest("[data-prompt]");

                if (quickButton) {
                    this.sendMessage(quickButton.dataset.prompt);
                    return;
                }

                if (target.closest("#fa3-clear")) {
                    this.clearHistory();
                }
            });

            input.addEventListener("keydown", event => {
                if (
                    event.key === "Enter" &&
                    !event.shiftKey
                ) {
                    event.preventDefault();
                    form.requestSubmit();
                }
            });

            [
                "focusly:data-changed",
                "focusly:tasks-updated",
                "focusly:revision-updated",
                "focusly:subjects-updated"
            ].forEach(eventName => {
                document.addEventListener(
                    eventName,
                    () => this.refresh()
                );
            });
        },

        /* =====================================================
           REFRESH
        ===================================================== */

        refresh() {
            if (!this.initialized) {
                return this.init();
            }

            this.loadData();
            this.renderSnapshot();
            this.renderRecommendations();

            return true;
        }
    };

    /* =========================================================
       GLOBAL ACCESS
    ========================================================= */

    window.FocuslyAssistant = Assistant;

    /* =========================================================
       INITIALIZATION
    ========================================================= */

    function initializeAssistant() {
        if (Assistant.init()) return;

        let attempts = 0;

        const timer = window.setInterval(() => {
            attempts++;

            if (
                Assistant.init() ||
                attempts >= 20
            ) {
                window.clearInterval(timer);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeAssistant,
            { once: true }
        );
    } else {
        initializeAssistant();
    }

    /* =========================================================
       NAVIGATION EVENT
    ========================================================= */

    document.addEventListener(
        "focusly:page-changed",
        event => {
            if (
                event.detail &&
                event.detail.page === "assistant"
            ) {
                Assistant.refresh();
            }
        }
    );

    window.addEventListener(
        "focusly:storage-updated",
        () => {
            if (Assistant.initialized) {
                Assistant.refresh();
            }
        }
    );

})(window, document);