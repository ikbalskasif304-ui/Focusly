/* ============================================================
   FOCUSLY — STUDY ASSISTANT
   File: js/assistant.js
   Storage: FocuslyStorage (LocalStorage)
   Note: Rule-based assistant. No external AI/API.
   ============================================================ */

(function () {
    "use strict";

    const FocuslyAssistant = {

        initialized: false,

        sessions: [],
        subjects: [],
        tasks: [],
        exams: [],
        revisions: [],
        conversations: [],

        quickQuestions: [
            "How can I improve my focus?",
            "Create a study plan for today.",
            "Which subject should I study next?",
            "How should I prepare for an exam?",
            "Give me revision suggestions.",
            "How can I manage my study time?"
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
            this.renderWelcome();
            this.renderHistory();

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
            this.exams = getArray("exams");
            this.revisions = getArray("revision");
            this.conversations = getArray("assistantConversations");
        },

        saveConversations() {
            const result = FocuslyStorage.set(
                "assistantConversations",
                this.conversations.slice(-50)
            );

            return result !== false;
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

        getDateKey(date = new Date()) {
            const d = new Date(date);

            if (Number.isNaN(d.getTime())) return "";

            return [
                d.getFullYear(),
                String(d.getMonth() + 1).padStart(2, "0"),
                String(d.getDate()).padStart(2, "0")
            ].join("-");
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

        getTodaySessions() {
            const today = this.getDateKey();

            return this.sessions.filter(session => {
                const date = this.getSessionDate(session);

                return date && this.getDateKey(date) === today;
            });
        },

        getTodayStudySeconds() {
            return this.getTodaySessions().reduce(
                (total, session) =>
                    total + this.getSessionDuration(session),
                0
            );
        },

        getTotalStudySeconds() {
            return this.sessions.reduce(
                (total, session) =>
                    total + this.getSessionDuration(session),
                0
            );
        },

        getSubjectId(session) {
            return (
                session.subjectId ||
                session.subject ||
                session.subjectID ||
                ""
            );
        },

        getSubjectName(id) {
            const subject = this.subjects.find(
                item => item.id === id
            );

            return subject ? subject.name : "General Study";
        },

        getSubjectPerformance() {
            const result = {};

            this.sessions.forEach(session => {
                const id = this.getSubjectId(session) || "general";

                if (!result[id]) {
                    result[id] = {
                        id,
                        name: this.getSubjectName(id),
                        seconds: 0,
                        sessions: 0
                    };
                }

                result[id].seconds += this.getSessionDuration(session);
                result[id].sessions++;
            });

            return Object.values(result).sort(
                (a, b) => a.seconds - b.seconds
            );
        },

        getPendingTasks() {
            return this.tasks.filter(task => {
                const completed =
                    task.completed === true ||
                    task.status === "completed" ||
                    task.status === "done" ||
                    Boolean(task.completedAt);

                return !completed;
            });
        },

        getUpcomingExams() {
            const now = new Date();

            return this.exams
                .map(exam => {
                    const dateValue =
                        exam.date ||
                        exam.examDate ||
                        exam.startDate;

                    const date = dateValue
                        ? new Date(dateValue)
                        : null;

                    return { ...exam, parsedDate: date };
                })
                .filter(exam =>
                    exam.parsedDate &&
                    !Number.isNaN(exam.parsedDate.getTime()) &&
                    exam.parsedDate >= new Date(
                        now.getFullYear(),
                        now.getMonth(),
                        now.getDate()
                    )
                )
                .sort(
                    (a, b) => a.parsedDate - b.parsedDate
                );
        },

        getPendingRevisions() {
            return this.revisions.filter(
                revision => revision.completed !== true
            );
        },

        getDailyGoalMinutes() {
            const settings = FocuslyStorage.get("settings") || {};

            const goal =
                Number(settings.dailyStudyGoal) ||
                Number(settings.studyGoal) ||
                Number(settings.dailyGoal);

            return goal > 0 ? goal : 120;
        },

        formatTime(seconds) {
            const minutes = Math.floor(seconds / 60);
            const hours = Math.floor(minutes / 60);
            const remaining = minutes % 60;

            return hours
                ? `${hours}h ${remaining}m`
                : `${remaining}m`;
        },

        getGreeting() {
            const hour = new Date().getHours();

            if (hour < 12) return "Good morning";
            if (hour < 17) return "Good afternoon";

            return "Good evening";
        },

        getStudySummary() {
            const todaySeconds = this.getTodayStudySeconds();
            const goalSeconds = this.getDailyGoalMinutes() * 60;

            const percentage = Math.min(
                100,
                Math.round((todaySeconds / goalSeconds) * 100)
            );

            return {
                todaySeconds,
                goalSeconds,
                percentage,
                totalSessions: this.sessions.length,
                totalSubjects: this.subjects.length,
                pendingTasks: this.getPendingTasks().length,
                pendingRevisions: this.getPendingRevisions().length
            };
        },

        getStudyRecommendation() {
            const subjects = this.getSubjectPerformance();

            if (!this.subjects.length) {
                return "Start by adding your subjects in My Subjects. Then I can help you organize your study schedule.";
            }

            if (!this.sessions.length) {
                return "You haven't recorded a study session yet. Start with one manageable study session and build your routine gradually.";
            }

            if (!subjects.length) {
                return "Choose one of your subjects and begin with a short, focused study session.";
            }

            const weakest = subjects[0];

            return `Consider giving some attention to ${weakest.name}. It has the lowest recorded study time among your tracked subjects. This is a time-based suggestion, not a measure of your actual understanding.`;
        },

        getDailyPlan() {
            const pendingTasks = this.getPendingTasks();
            const upcomingExams = this.getUpcomingExams();
            const pendingRevisions = this.getPendingRevisions();
            const subjects = this.getSubjectPerformance();

            const plan = [];

            if (pendingRevisions.length) {
                plan.push({
                    time: "First",
                    title: "Revision Session",
                    description: "Review one pending revision topic.",
                    icon: "🔄"
                });
            }

            if (upcomingExams.length) {
                const exam = upcomingExams[0];

                const subject = exam.subject ||
                    exam.subjectName ||
                    "your upcoming exam";

                plan.push({
                    time: "Next",
                    title: "Exam Preparation",
                    description: `Prepare for ${subject}.`,
                    icon: "🎯"
                });
            }

            if (pendingTasks.length) {
                plan.push({
                    time: "Then",
                    title: "Complete a Task",
                    description: "Work on one pending assignment or task.",
                    icon: "📝"
                });
            }

            if (subjects.length) {
                plan.push({
                    time: "Finally",
                    title: "Subject Practice",
                    description: `Spend some time studying ${subjects[0].name}.`,
                    icon: "📚"
                });
            }

            if (!plan.length) {
                plan.push({
                    time: "Start",
                    title: "Build Your Study Routine",
                    description: "Add a subject, create a task, or start a study session.",
                    icon: "🌱"
                });
            }

            return plan;
        },

        getFocusTips() {
            return [
                {
                    title: "Set one clear goal",
                    text: "Decide what you want to complete before starting a session."
                },
                {
                    title: "Study in manageable blocks",
                    text: "Try a comfortable focus period followed by a short break."
                },
                {
                    title: "Reduce distractions",
                    text: "Keep unrelated tabs and notifications away while studying."
                },
                {
                    title: "Use active recall",
                    text: "Close your notes and try explaining the topic from memory."
                },
                {
                    title: "Review regularly",
                    text: "Return to important topics over several study sessions."
                },
                {
                    title: "Track your progress",
                    text: "Use your study history to understand which routines work."
                }
            ];
        },

        normalize(text) {
            return String(text || "")
                .toLowerCase()
                .trim()
                .replace(/[^\p{L}\p{N}\s]/gu, " ")
                .replace(/\s+/g, " ");
        },

        getResponse(message) {
            const text = this.normalize(message);

            if (!text) {
                return "Please type a question so I can help you.";
            }

            if (
                /^(hi|hello|hey|good morning|good afternoon|good evening)$/.test(text)
            ) {
                return `${this.getGreeting()}! I'm your Focusly Study Assistant. I can help you with study planning, revision, focus and time management.`;
            }

            if (
                text.includes("today") &&
                (
                    text.includes("plan") ||
                    text.includes("schedule")
                )
            ) {
                return this.buildDailyPlanResponse();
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
                text.includes("test preparation")
            ) {
                return this.buildExamResponse();
            }

            if (
                text.includes("weak subject") ||
                text.includes("which subject") ||
                text.includes("subject next") ||
                text.includes("study next")
            ) {
                return this.getStudyRecommendation();
            }

            if (
                text.includes("time management") ||
                text.includes("manage time") ||
                text.includes("study time")
            ) {
                return this.buildTimeResponse();
            }

            if (
                text.includes("progress") ||
                text.includes("performance") ||
                text.includes("summary")
            ) {
                return this.buildProgressResponse();
            }

            if (
                text.includes("motivat") ||
                text.includes("lazy") ||
                text.includes("procrastinat")
            ) {
                return this.buildMotivationResponse();
            }

            if (
                text.includes("task") ||
                text.includes("assignment")
            ) {
                return this.buildTaskResponse();
            }

            if (
                text.includes("goal")
            ) {
                return this.buildGoalResponse();
            }

            return this.buildGeneralResponse();
        },

        buildDailyPlanResponse() {
            const plan = this.getDailyPlan();

            let response = "Here is a suggested study plan for today:\n\n";

            plan.forEach((item, index) => {
                response += `${index + 1}. ${item.icon} ${item.title}\n`;
                response += `${item.description}\n\n`;
            });

            response += "Adjust the order and duration according to your school schedule and energy.";

            return response;
        },

        buildFocusResponse() {
            const tips = this.getFocusTips();

            const selected = tips.slice(0, 4);

            let response = "Here are some practical ways to improve your focus:\n\n";

            selected.forEach((tip, index) => {
                response += `${index + 1}. ${tip.title}\n`;
                response += `${tip.text}\n\n`;
            });

            return response;
        },

        buildRevisionResponse() {
            const pending = this.getPendingRevisions();

            if (!pending.length) {
                return "You don't have any pending revisions recorded. Add topics to Revision Center when you want to schedule your next review.";
            }

            const suggestions = pending.slice(0, 5);

            let response = `You have ${pending.length} pending revision topics.\n\n`;

            suggestions.forEach((item, index) => {
                response += `${index + 1}. ${item.title || item.topic || "Untitled topic"}\n`;
            });

            response += "\nStart with one topic and test your understanding without looking at your notes.";

            return response;
        },

        buildExamResponse() {
            const exams = this.getUpcomingExams();

            if (!exams.length) {
                return "No upcoming exams are recorded in your Exam Center. Add your exam dates to receive more relevant preparation suggestions.";
            }

            const exam = exams[0];

            const date = exam.parsedDate.toLocaleDateString(
                undefined,
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );

            const name =
                exam.title ||
                exam.name ||
                exam.subject ||
                "Upcoming exam";

            return `Your next recorded exam is ${name} on ${date}.\n\nSuggested preparation:\n1. List the important topics.\n2. Review your class notes.\n3. Practice questions.\n4. Revise difficult topics.\n5. Keep enough time for rest before the exam.`;
        },

        buildTimeResponse() {
            const summary = this.getStudySummary();

            return `Your recorded study time today is ${this.formatTime(summary.todaySeconds)}.\n\nYour daily goal is ${this.formatTime(summary.goalSeconds)}.\n\nYou have completed ${summary.percentage}% of your goal.\n\nTry planning your work into manageable sessions, with short breaks between them.`;
        },

        buildProgressResponse() {
            const summary = this.getStudySummary();

            return `Here is your current Focusly summary:\n\n• Today's study time: ${this.formatTime(summary.todaySeconds)}\n• Daily goal progress: ${summary.percentage}%\n• Total study sessions: ${summary.totalSessions}\n• Subjects: ${summary.totalSubjects}\n• Pending tasks: ${summary.pendingTasks}\n• Pending revisions: ${summary.pendingRevisions}\n\nVisit Analytics Center for more detailed reports.`;
        },

        buildMotivationResponse() {
            return "You don't need to complete everything at once. Choose one small, clear task, work on it at a comfortable pace, and take a break when needed. Consistent, realistic progress matters more than a perfect schedule.";
        },

        buildTaskResponse() {
            const tasks = this.getPendingTasks();

            if (!tasks.length) {
                return "You currently have no pending tasks recorded. You can add your next assignment in the Tasks section.";
            }

            const first = tasks[0];

            return `You currently have ${tasks.length} pending tasks.\n\nA useful next step is: ${first.title || first.name || "Your next pending task"}.\n\nBreak it into smaller steps and record your progress in Focusly.`;
        },

        buildGoalResponse() {
            const summary = this.getStudySummary();

            return `Your daily study goal is ${this.formatTime(summary.goalSeconds)}.\n\nYou have completed ${summary.percentage}% today.\n\nSet a realistic target that fits your schoolwork, other responsibilities and rest time.`;
        },

        buildGeneralResponse() {
            return "I can help with study planning, focus, revision, exams, time management, tasks and progress tracking.\n\nTry asking:\n• Create a study plan for today.\n• How can I improve my focus?\n• Which subject should I study next?\n• Give me revision suggestions.\n• Show my study progress.";
        },

        addMessage(role, content) {
            const message = {
                id: this.createId(),
                role,
                content,
                createdAt: new Date().toISOString()
            };

            this.conversations.push(message);

            if (this.conversations.length > 50) {
                this.conversations = this.conversations.slice(-50);
            }

            this.saveConversations();

            return message;
        },

        createId() {
            return "assistant_" +
                Date.now().toString(36) +
                Math.random().toString(36).slice(2, 8);
        },

        async sendMessage(message) {
            const input = String(message || "").trim();

            if (!input) return;

            this.addMessage("user", input);
            this.renderHistory();

            const sendButton = document.getElementById("fa-send");
            const inputField = document.getElementById("fa-chat-input");

            if (sendButton) sendButton.disabled = true;
            if (inputField) inputField.disabled = true;

            this.showTyping();

            await new Promise(resolve => setTimeout(resolve, 450));

            const response = this.getResponse(input);

            this.hideTyping();

            this.addMessage("assistant", response);
            this.renderHistory();

            if (sendButton) sendButton.disabled = false;
            if (inputField) {
                inputField.disabled = false;
                inputField.focus();
            }
        },

        createInterface() {
            const page = document.getElementById("page-assistant");

            if (!page) return;

            let container = document.getElementById("assistant-container");

            if (!container) {
                container = document.createElement("div");
                container.id = "assistant-container";
                page.appendChild(container);
            }

            container.innerHTML = `
                <section class="fas-wrapper">

                    <header class="fas-header">
                        <div>
                            <span class="fas-eyebrow">YOUR PERSONAL STUDY COMPANION</span>
                            <h2>Study Assistant</h2>
                            <p>Plan smarter, stay organized and learn consistently.</p>
                        </div>

                        <div class="fas-status">
                            <span></span>
                            Ready to help
                        </div>
                    </header>

                    <div class="fas-layout">

                        <div class="fas-chat-panel">

                            <div class="fas-chat-top">
                                <div class="fas-avatar">🎓</div>

                                <div>
                                    <strong>Focusly Assistant</strong>
                                    <span>Study planning companion</span>
                                </div>

                                <button type="button" id="fas-clear">
                                    Clear
                                </button>
                            </div>

                            <div id="fas-chat-messages"
                                class="fas-chat-messages"
                                aria-live="polite">
                            </div>

                            <div id="fas-typing" class="fas-typing" hidden>
                                <span></span>
                                <span></span>
                                <span></span>
                                <small>Preparing suggestions...</small>
                            </div>

                            <form id="fas-chat-form" class="fas-chat-form">

                                <textarea
                                    id="fa-chat-input"
                                    placeholder="Ask me about your studies..."
                                    rows="1"
                                    maxlength="1000"
                                    aria-label="Write your question"
                                ></textarea>

                                <button type="submit" id="fa-send">
                                    ➤
                                </button>

                            </form>

                            <div class="fas-disclaimer">
                                This assistant uses your locally stored study data and predefined study guidance. It is not a generative AI service.
                            </div>

                        </div>

                        <aside class="fas-side-panel">

                            <article class="fas-side-card">
                                <span class="fas-eyebrow">TODAY'S PROGRESS</span>
                                <h3>Your Study Snapshot</h3>

                                <div class="fas-snapshot">
                                    <span>Study Time</span>
                                    <strong id="fas-today-time">0m</strong>
                                </div>

                                <div class="fas-snapshot">
                                    <span>Goal Progress</span>
                                    <strong id="fas-goal-progress">0%</strong>
                                </div>

                                <div class="fas-snapshot">
                                    <span>Pending Tasks</span>
                                    <strong id="fas-pending-tasks">0</strong>
                                </div>
                            </article>

                            <article class="fas-side-card">
                                <span class="fas-eyebrow">QUICK QUESTIONS</span>
                                <h3>How can I help?</h3>

                                <div id="fas-quick-questions"
                                    class="fas-quick-questions">
                                </div>
                            </article>

                            <article class="fas-side-card">
                                <span class="fas-eyebrow">DAILY INSPIRATION</span>
                                <div class="fas-inspiration">
                                    <span>💡</span>
                                    <p>Small, consistent steps can make learning more manageable.</p>
                                </div>
                            </article>

                        </aside>

                    </div>

                </section>
            `;

            this.injectStyles();
        },

        injectStyles() {
            if (document.getElementById("focusly-assistant-styles")) {
                return;
            }

            const style = document.createElement("style");

            style.id = "focusly-assistant-styles";

            style.textContent = `
                .fas-wrapper {
                    padding: 8px 0 30px;
                    color: var(--text-primary, #243047);
                }

                .fas-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 15px;
                    margin-bottom: 20px;
                }

                .fas-eyebrow {
                    display: block;
                    margin-bottom: 7px;
                    color: #6558df;
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 1.2px;
                }

                .fas-header h2 {
                    margin: 0 0 7px;
                    font-size: clamp(23px, 3vw, 30px);
                }

                .fas-header p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 12px;
                    line-height: 1.5;
                }

                .fas-status {
                    display: flex;
                    align-items: center;
                    gap: 7px;
                    padding: 9px 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 20px;
                    background: var(--card-bg, #fff);
                    font-size: 10px;
                    white-space: nowrap;
                }

                .fas-status span {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: #24b47e;
                }

                .fas-layout {
                    display: grid;
                    grid-template-columns: minmax(0, 1.7fr) minmax(240px, 1fr);
                    align-items: start;
                    gap: 16px;
                }

                .fas-chat-panel,
                .fas-side-card {
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 15px;
                    background: var(--card-bg, var(--surface, #fff));
                }

                .fas-chat-panel {
                    overflow: hidden;
                }

                .fas-chat-top {
                    display: flex;
                    align-items: center;
                    gap: 11px;
                    padding: 15px;
                    border-bottom: 1px solid var(--border-color, #e7e9f1);
                }

                .fas-avatar {
                    display: grid;
                    place-items: center;
                    width: 42px;
                    height: 42px;
                    border-radius: 13px;
                    background: #f0edff;
                    font-size: 22px;
                }

                .fas-chat-top > div:nth-child(2) {
                    display: flex;
                    flex: 1;
                    flex-direction: column;
                    gap: 4px;
                }

                .fas-chat-top strong {
                    font-size: 12px;
                }

                .fas-chat-top span {
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                .fas-chat-top button {
                    padding: 8px 10px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 8px;
                    background: transparent;
                    color: inherit;
                    font-size: 10px;
                    cursor: pointer;
                }

                .fas-chat-messages {
                    display: flex;
                    flex-direction: column;
                    gap: 14px;
                    height: 440px;
                    overflow-y: auto;
                    padding: 17px;
                    scroll-behavior: smooth;
                }

                .fas-message {
                    display: flex;
                    flex-direction: column;
                    max-width: 88%;
                    gap: 5px;
                }

                .fas-message.user {
                    align-self: flex-end;
                    align-items: flex-end;
                }

                .fas-message.assistant {
                    align-self: flex-start;
                    align-items: flex-start;
                }

                .fas-message-bubble {
                    padding: 12px 14px;
                    border-radius: 13px;
                    background: var(--bg-secondary, #f0f1f7);
                    font-size: 12px;
                    line-height: 1.7;
                    white-space: pre-wrap;
                    overflow-wrap: anywhere;
                }

                .fas-message.user .fas-message-bubble {
                    color: #fff;
                    background: #5146e5;
                    border-bottom-right-radius: 4px;
                }

                .fas-message.assistant .fas-message-bubble {
                    border-bottom-left-radius: 4px;
                }

                .fas-message-time {
                    padding: 0 4px;
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                }

                .fas-typing {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                    padding: 0 17px 12px;
                }

                .fas-typing[hidden] {
                    display: none;
                }

                .fas-typing span {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    background: #6558df;
                    animation: fasBounce .8s infinite alternate;
                }

                .fas-typing span:nth-child(2) {
                    animation-delay: .15s;
                }

                .fas-typing span:nth-child(3) {
                    animation-delay: .3s;
                }

                .fas-typing small {
                    margin-left: 5px;
                    color: var(--text-muted, #8490a3);
                    font-size: 10px;
                }

                @keyframes fasBounce {
                    to {
                        opacity: .35;
                        transform: translateY(-4px);
                    }
                }

                .fas-chat-form {
                    display: flex;
                    align-items: flex-end;
                    gap: 9px;
                    padding: 12px;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                }

                .fas-chat-form textarea {
                    flex: 1;
                    min-width: 0;
                    max-height: 100px;
                    resize: vertical;
                    padding: 12px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 10px;
                    outline: none;
                    background: var(--bg-secondary, #f5f6fa);
                    color: inherit;
                    font: inherit;
                    font-size: 12px;
                }

                .fas-chat-form textarea:focus {
                    border-color: #6558df;
                }

                .fas-chat-form button {
                    display: grid;
                    place-items: center;
                    width: 42px;
                    height: 42px;
                    flex-shrink: 0;
                    border: 0;
                    border-radius: 11px;
                    background: #5146e5;
                    color: #fff;
                    font-size: 18px;
                    cursor: pointer;
                }

                .fas-chat-form button:disabled {
                    opacity: .5;
                    cursor: not-allowed;
                }

                .fas-disclaimer {
                    padding: 0 13px 13px;
                    color: var(--text-muted, #8490a3);
                    font-size: 9px;
                    line-height: 1.5;
                }

                .fas-side-panel {
                    display: grid;
                    gap: 13px;
                }

                .fas-side-card {
                    padding: 16px;
                }

                .fas-side-card h3 {
                    margin: 0 0 14px;
                    font-size: 14px;
                }

                .fas-snapshot {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 10px;
                    padding: 10px 0;
                    border-top: 1px solid var(--border-color, #e7e9f1);
                    font-size: 11px;
                }

                .fas-snapshot span {
                    color: var(--text-muted, #8490a3);
                }

                .fas-snapshot strong {
                    font-size: 12px;
                }

                .fas-quick-questions {
                    display: grid;
                    gap: 8px;
                }

                .fas-quick-questions button {
                    padding: 10px;
                    border: 1px solid var(--border-color, #e7e9f1);
                    border-radius: 9px;
                    background: var(--bg-secondary, #f5f6fa);
                    color: inherit;
                    font-size: 10px;
                    text-align: left;
                    line-height: 1.5;
                    cursor: pointer;
                    transition: border-color .2s ease;
                }

                .fas-quick-questions button:hover {
                    border-color: #6558df;
                }

                .fas-inspiration {
                    display: flex;
                    align-items: flex-start;
                    gap: 10px;
                    padding: 12px;
                    border-radius: 10px;
                    background: var(--bg-secondary, #f0f1f7);
                }

                .fas-inspiration span {
                    font-size: 20px;
                }

                .fas-inspiration p {
                    margin: 0;
                    color: var(--text-muted, #8490a3);
                    font-size: 11px;
                    line-height: 1.6;
                }

                @media (max-width: 850px) {
                    .fas-layout {
                        grid-template-columns: 1fr;
                    }

                    .fas-side-panel {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .fas-side-card:last-child {
                        grid-column: 1 / -1;
                    }
                }

                @media (max-width: 600px) {
                    .fas-header {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .fas-side-panel {
                        grid-template-columns: 1fr;
                    }

                    .fas-side-card:last-child {
                        grid-column: auto;
                    }

                    .fas-chat-messages {
                        height: 390px;
                        padding: 12px;
                    }

                    .fas-message {
                        max-width: 94%;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .fas-typing span {
                        animation: none;
                    }
                }
            `;

            document.head.appendChild(style);
        },

        renderWelcome() {
            const container = document.getElementById(
                "fas-chat-messages"
            );

            if (!container || this.conversations.length) return;

            const welcome = {
                id: "welcome",
                role: "assistant",
                content: `${this.getGreeting()}! I'm your Focusly Study Assistant.\n\nI can help you plan your day, manage study time, prepare for exams and organize revisions.\n\nWhat would you like help with today?`,
                createdAt: new Date().toISOString()
            };

            this.renderMessage(welcome);
        },

        renderMessage(message) {
            const container = document.getElementById(
                "fas-chat-messages"
            );

            if (!container) return;

            const wrapper = document.createElement("div");

            wrapper.className =
                `fas-message ${message.role === "user" ? "user" : "assistant"}`;

            const bubble = document.createElement("div");
            bubble.className = "fas-message-bubble";
            bubble.textContent = message.content;

            const time = document.createElement("span");
            time.className = "fas-message-time";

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

        renderHistory() {
            const container = document.getElementById(
                "fas-chat-messages"
            );

            if (!container) return;

            container.innerHTML = "";

            if (!this.conversations.length) {
                this.renderWelcome();
                return;
            }

            this.conversations.forEach(message => {
                this.renderMessage(message);
            });

            container.scrollTop = container.scrollHeight;
        },

        renderSnapshot() {
            const summary = this.getStudySummary();

            document.getElementById("fas-today-time").textContent =
                this.formatTime(summary.todaySeconds);

            document.getElementById("fas-goal-progress").textContent =
                `${summary.percentage}%`;

            document.getElementById("fas-pending-tasks").textContent =
                summary.pendingTasks;
        },

        renderQuickQuestions() {
            const container = document.getElementById(
                "fas-quick-questions"
            );

            if (!container) return;

            container.innerHTML = this.quickQuestions.map(question => `
                <button type="button" data-question="${this.escapeHTML(question)}">
                    ${this.escapeHTML(question)}
                </button>
            `).join("");
        },

        showTyping() {
            const element = document.getElementById("fas-typing");

            if (element) element.hidden = false;
        },

        hideTyping() {
            const element = document.getElementById("fas-typing");

            if (element) element.hidden = true;
        },

        clearHistory() {
            if (!window.confirm("Clear your Study Assistant conversation history?")) {
                return;
            }

            this.conversations = [];
            this.saveConversations();
            this.renderHistory();
        },

        bindEvents() {
            const container = document.getElementById(
                "assistant-container"
            );

            if (!container || container.dataset.eventsBound === "true") {
                return;
            }

            container.dataset.eventsBound = "true";

            const form = document.getElementById("fas-chat-form");
            const input = document.getElementById("fa-chat-input");

            form.addEventListener("submit", event => {
                event.preventDefault();

                const message = input.value.trim();

                if (!message) return;

                input.value = "";
                this.sendMessage(message);
            });

            container.addEventListener("click", event => {
                const quickButton = event.target.closest("[data-question]");

                if (quickButton) {
                    const question = quickButton.dataset.question;
                    this.sendMessage(question);
                    return;
                }

                if (event.target.closest("#fas-clear")) {
                    this.clearHistory();
                }
            });

            input.addEventListener("keydown", event => {
                if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    window.innerWidth > 600
                ) {
                    event.preventDefault();
                    form.requestSubmit();
                }
            });
        },

        refresh() {
            this.loadData();
            this.renderSnapshot();
            this.renderQuickQuestions();
            this.renderHistory();
        }
    };

    window.FocuslyAssistant = FocuslyAssistant;

    function initializeAssistant() {
        if (FocuslyAssistant.init()) return;

        let attempts = 0;

        const retry = setInterval(() => {
            attempts++;

            if (
                FocuslyAssistant.init() ||
                attempts >= 10
            ) {
                clearInterval(retry);
            }
        }, 300);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeAssistant
        );
    } else {
        initializeAssistant();
    }

    document.addEventListener("focusly:page-changed", event => {
        if (
            event.detail &&
            event.detail.page === "assistant"
        ) {
            FocuslyAssistant.refresh();
        }
    });

})();