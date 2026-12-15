/* =========================================================
   FOCUSLY — STUDY HUB
   Study Tracker, History, Goals, Schedule, Heatmap,
   Reports, Motivation and Distraction Log.
   ========================================================= */

(function (window, document) {
    "use strict";

    const storage = () => window.FocuslyStorage;

    const state = {
        subjects: [],
        sessions: [],
        goals: [],
        schedule: [],
        distractions: []
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    const escapeHTML = (value) =>
        String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);

    function localDateKey(date = new Date()) {
        const value = new Date(date);

        if (Number.isNaN(value.getTime())) {
            return "";
        }

        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, "0");
        const day = String(value.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function formatMinutes(value) {
        const minutes = Math.max(0, Math.round(Number(value) || 0));

        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;

        if (hours === 0) {
            return `${remaining}m`;
        }

        return `${hours}h ${remaining}m`;
    }

    function getSessionDate(session) {
        return session.completedAt || session.createdAt || "";
    }

    function getSessionMinutes(session) {
        return Math.max(
            0,
            Number(session.durationMinutes) || 0
        );
    }

    function getTotalMinutes(sessions) {
        return sessions.reduce(
            (total, session) =>
                total + getSessionMinutes(session),
            0
        );
    }

    function getSubjectName(subjectId) {
        const subject = state.subjects.find(
            item => item.id === subjectId
        );

        return subject ? subject.name : "General Study";
    }

    function getTodaySessions() {
        const today = localDateKey();

        return state.sessions.filter(
            session =>
                localDateKey(getSessionDate(session)) === today
        );
    }

    function getWeekSessions() {
        const now = new Date();

        const start = new Date(now);
        start.setHours(0, 0, 0, 0);

        const day = start.getDay();
        const difference = day === 0 ? 6 : day - 1;

        start.setDate(start.getDate() - difference);

        return state.sessions.filter(session => {
            const date = new Date(getSessionDate(session));

            return (
                !Number.isNaN(date.getTime()) &&
                date >= start &&
                date <= now
            );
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

        console.log("[Focusly Study Hub]", message);
    }

    function setFeedback(id, message, isError = false) {
        const element = document.getElementById(id);

        if (!element) return;

        element.textContent = message;
        element.classList.toggle("is-error", isError);
    }

    function createStat(title, value, description = "") {
        return `
            <article class="hub-stat-card">
                <span>${escapeHTML(title)}</span>
                <strong>${escapeHTML(value)}</strong>
                <small>${escapeHTML(description)}</small>
            </article>
        `;
    }

    /* =====================================================
       1. STORAGE
       ===================================================== */

    function loadData() {
        const db = storage();

        if (!db) {
            console.error(
                "[Study Hub] FocuslyStorage is unavailable."
            );
            return false;
        }

        try {
            state.subjects = db.getAllItems("subjects") || [];
            state.sessions = db.getAllItems("studySessions") || [];
            state.goals = db.getAllItems("goals") || [];
            state.schedule = db.getAllItems("studySchedule") || [];
            state.distractions = db.getAllItems("distractions") || [];

            return true;

        } catch (error) {
            console.error(
                "[Study Hub] Storage loading failed:",
                error
            );

            return false;
        }
    }

    function saveCollectionItem(collection, data) {
        return storage().addItem(collection, data);
    }

    function deleteCollectionItem(collection, id) {
        return storage().deleteItem(collection, id);
    }

    /* =====================================================
       2. SUBJECT SELECTORS
       ===================================================== */

    function renderSubjectSelectors() {
        const selectors = [
            $("#tracker-subject"),
            $("#schedule-subject")
        ];

        selectors.forEach(select => {
            if (!select) return;

            const previousValue = select.value;

            const firstOption =
                select.id === "tracker-subject"
                    ? '<option value="">Choose a subject</option>'
                    : '<option value="">No subject selected</option>';

            select.innerHTML =
                firstOption +
                state.subjects
                    .filter(subject => !subject.archived)
                    .map(subject => `
                        <option value="${escapeHTML(subject.id)}">
                            ${escapeHTML(subject.name)}
                        </option>
                    `)
                    .join("");

            if (
                Array.from(select.options).some(
                    option => option.value === previousValue
                )
            ) {
                select.value = previousValue;
            }
        });
    }

    /* =====================================================
       3. STUDY TRACKER
       ===================================================== */

    function renderTracker() {
        const todaySessions = getTodaySessions();
        const weekSessions = getWeekSessions();

        const summary = $("#tracker-summary");

        if (summary) {
            summary.innerHTML =
                createStat(
                    "Today's Study",
                    formatMinutes(getTotalMinutes(todaySessions)),
                    `${todaySessions.length} sessions`
                ) +
                createStat(
                    "This Week",
                    formatMinutes(getTotalMinutes(weekSessions)),
                    `${weekSessions.length} sessions`
                ) +
                createStat(
                    "Total Sessions",
                    String(state.sessions.length),
                    "All recorded sessions"
                );
        }

        const recent = $("#tracker-recent");

        if (!recent) return;

        const sessions = [...state.sessions]
            .sort(
                (a, b) =>
                    new Date(getSessionDate(b)) -
                    new Date(getSessionDate(a))
            )
            .slice(0, 6);

        if (!sessions.length) {
            recent.innerHTML = `
                <p class="hub-empty">
                    No study sessions recorded yet.
                </p>
            `;
            return;
        }

        recent.innerHTML = sessions.map(session => `
            <article class="hub-list-item">
                <div>
                    <strong>
                        ${escapeHTML(
                            session.topic ||
                            getSubjectName(session.subjectId)
                        )}
                    </strong>

                    <p>
                        ${escapeHTML(
                            getSubjectName(session.subjectId)
                        )}
                        ·
                        ${escapeHTML(
                            new Date(
                                getSessionDate(session)
                            ).toLocaleDateString()
                        )}
                    </p>
                </div>

                <b>${formatMinutes(
                    getSessionMinutes(session)
                )}</b>
            </article>
        `).join("");
    }

    function handleStudySessionSubmit(event) {
        event.preventDefault();

        const subjectId = $("#tracker-subject")?.value;
        const duration = Number($("#tracker-duration")?.value);

        const topic = $("#tracker-topic")?.value.trim() || "";
        const notes = $("#tracker-notes")?.value.trim() || "";

        const selectedDate = $("#tracker-date")?.value;

        if (!subjectId) {
            setFeedback(
                "tracker-feedback",
                "Please choose a subject.",
                true
            );
            return;
        }

        if (
            !Number.isFinite(duration) ||
            duration < 1 ||
            duration > 1440
        ) {
            setFeedback(
                "tracker-feedback",
                "Enter a valid duration between 1 and 1440 minutes.",
                true
            );
            return;
        }

        if (!selectedDate) {
            setFeedback(
                "tracker-feedback",
                "Please select a study date.",
                true
            );
            return;
        }

        try {
            const completedAt = new Date(
                `${selectedDate}T12:00:00`
            ).toISOString();

            storage().saveStudySession({
                subjectId,
                topic,
                notes,
                durationMinutes: duration,
                completedAt,
                source: "manual_tracker",
                completed: true
            });

            event.target.reset();

            $("#tracker-date").value = localDateKey();

            renderAll();

            setFeedback(
                "tracker-feedback",
                "Study session saved successfully."
            );

        } catch (error) {
            console.error(error);

            setFeedback(
                "tracker-feedback",
                error.message || "Could not save study session.",
                true
            );
        }
    }

    /* =====================================================
       4. STUDY HISTORY
       ===================================================== */

    function renderHistory() {
        const filter = $("#history-subject-filter");

        if (filter) {
            const currentValue = filter.value;

            filter.innerHTML = `
                <option value="all">All subjects</option>
                ${state.subjects.map(subject => `
                    <option value="${escapeHTML(subject.id)}">
                        ${escapeHTML(subject.name)}
                    </option>
                `).join("")}
            `;

            if (
                Array.from(filter.options).some(
                    option => option.value === currentValue
                )
            ) {
                filter.value = currentValue;
            }
        }

        const selectedSubject = filter?.value || "all";

        const sessions = state.sessions
            .filter(session =>
                selectedSubject === "all" ||
                session.subjectId === selectedSubject
            )
            .sort(
                (a, b) =>
                    new Date(getSessionDate(b)) -
                    new Date(getSessionDate(a))
            );

        const summary = $("#history-summary");

        if (summary) {
            summary.innerHTML =
                createStat(
                    "Total Study Time",
                    formatMinutes(getTotalMinutes(sessions)),
                    "Selected records"
                ) +
                createStat(
                    "Total Sessions",
                    String(sessions.length),
                    "Study sessions"
                ) +
                createStat(
                    "Subjects",
                    String(
                        new Set(
                            sessions.map(item => item.subjectId)
                        ).size
                    ),
                    "Subjects studied"
                );
        }

        const list = $("#history-list");

        if (!list) return;

        if (!sessions.length) {
            list.innerHTML = `
                <p class="hub-empty">
                    No study history found.
                </p>
            `;
            return;
        }

        list.innerHTML = sessions.map(session => `
            <article class="hub-list-item">
                <div>
                    <strong>
                        ${escapeHTML(
                            session.topic ||
                            getSubjectName(session.subjectId)
                        )}
                    </strong>

                    <p>
                        ${escapeHTML(
                            getSubjectName(session.subjectId)
                        )}
                        ·
                        ${escapeHTML(
                            new Date(
                                getSessionDate(session)
                            ).toLocaleString()
                        )}
                    </p>

                    ${
                        session.notes
                            ? `<small>${escapeHTML(session.notes)}</small>`
                            : ""
                    }
                </div>

                <b>${formatMinutes(
                    getSessionMinutes(session)
                )}</b>
            </article>
        `).join("");
    }

    /* =====================================================
       5. CSV EXPORT
       ===================================================== */

    function exportStudyHistory() {
        const rows = [
            ["Date", "Subject", "Topic", "Duration Minutes", "Notes"]
        ];

        state.sessions.forEach(session => {
            rows.push([
                getSessionDate(session),
                getSubjectName(session.subjectId),
                session.topic || "",
                getSessionMinutes(session),
                session.notes || ""
            ]);
        });

        const csv = rows.map(row =>
            row.map(value =>
                `"${String(value ?? "").replace(/"/g, '""')}"`
            ).join(",")
        ).join("\r\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "focusly-study-history.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    /* =====================================================
       6. GOALS & TARGETS
       ===================================================== */

    function renderGoals() {
        const db = storage();
        const settings = db.getSettings();

        const dailyGoal = Number(settings.dailyStudyGoal) || 240;
        const weeklyGoal = Number(settings.weeklyStudyGoal) || 1680;

        const todayMinutes = getTotalMinutes(getTodaySessions());
        const weekMinutes = getTotalMinutes(getWeekSessions());

        const target = $("#goals-progress");

        if (target) {
            const dailyPercent = Math.min(
                100,
                Math.round(todayMinutes / dailyGoal * 100)
            );

            const weeklyPercent = Math.min(
                100,
                Math.round(weekMinutes / weeklyGoal * 100)
            );

            target.innerHTML =
                createStat(
                    "Daily Progress",
                    `${dailyPercent}%`,
                    `${formatMinutes(todayMinutes)} / ${formatMinutes(dailyGoal)}`
                ) +
                createStat(
                    "Weekly Progress",
                    `${weeklyPercent}%`,
                    `${formatMinutes(weekMinutes)} / ${formatMinutes(weeklyGoal)}`
                );
        }

        const dailyInput = $("#goal-daily");
        const weeklyInput = $("#goal-weekly");

        if (dailyInput && !dailyInput.dataset.loaded) {
            dailyInput.value = dailyGoal;
            dailyInput.dataset.loaded = "true";
        }

        if (weeklyInput && !weeklyInput.dataset.loaded) {
            weeklyInput.value = weeklyGoal;
            weeklyInput.dataset.loaded = "true";
        }

        renderCustomGoals();
    }

    function handleGoalsSubmit(event) {
        event.preventDefault();

        const daily = Number($("#goal-daily")?.value);
        const weekly = Number($("#goal-weekly")?.value);

        if (
            !Number.isFinite(daily) ||
            daily < 1 ||
            daily > 1440 ||
            !Number.isFinite(weekly) ||
            weekly < 1 ||
            weekly > 10080
        ) {
            setFeedback(
                "goals-feedback",
                "Please enter valid daily and weekly targets.",
                true
            );
            return;
        }

        try {
            storage().updateSettings({
                dailyStudyGoal: daily,
                weeklyStudyGoal: weekly
            });

            renderGoals();

            setFeedback(
                "goals-feedback",
                "Your study targets have been saved."
            );

        } catch (error) {
            setFeedback(
                "goals-feedback",
                error.message || "Could not save targets.",
                true
            );
        }
    }

    function renderCustomGoals() {
        const target = $("#custom-goal-list");

        if (!target) return;

        if (!state.goals.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    No personal goals added yet.
                </p>
            `;
            return;
        }

        target.innerHTML = state.goals.map(goal => `
            <article class="hub-list-item">
                <div>
                    <strong>
                        ${escapeHTML(goal.title)}
                    </strong>

                    <p>
                        ${
                            goal.dueDate
                                ? "Due: " + escapeHTML(goal.dueDate)
                                : "No deadline"
                        }
                        ·
                        ${goal.completed ? "Completed" : "In progress"}
                    </p>
                </div>

                <div class="hub-item-actions">
                    <button
                        type="button"
                        class="hub-outline-button"
                        data-action="toggle-goal"
                        data-id="${escapeHTML(goal.id)}">
                        ${goal.completed ? "Undo" : "Complete"}
                    </button>

                    <button
                        type="button"
                        class="hub-outline-button"
                        data-action="delete-goal"
                        data-id="${escapeHTML(goal.id)}">
                        Delete
                    </button>
                </div>
            </article>
        `).join("");
    }

    function handleCustomGoalSubmit(event) {
        event.preventDefault();

        const title = $("#custom-goal-title")?.value.trim();
        const dueDate = $("#custom-goal-date")?.value || "";

        if (!title) return;

        try {
            saveCollectionItem("goals", {
                title,
                dueDate,
                completed: false
            });

            event.target.reset();

            renderAll();

            notify("Personal goal added.");

        } catch (error) {
            notify(error.message || "Could not add goal.", "error");
        }
    }

    /* =====================================================
       7. STUDY SCHEDULE
       ===================================================== */

    function renderSchedule() {
        const target = $("#schedule-week");

        if (!target) return;

        const days = [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday"
        ];

        if (!state.schedule.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    Your weekly study plan will appear here.
                </p>
            `;
            return;
        }

        target.innerHTML = days.map(day => {
            const entries = state.schedule
                .filter(item => item.day === day)
                .sort((a, b) =>
                    String(a.startTime).localeCompare(
                        String(b.startTime)
                    )
                );

            if (!entries.length) return "";

            return `
                <article class="hub-panel">
                    <h3>${day}</h3>

                    ${entries.map(item => `
                        <div class="hub-list-item">
                            <div>
                                <strong>${escapeHTML(item.title)}</strong>

                                <p>
                                    ${escapeHTML(item.startTime)}
                                    –
                                    ${escapeHTML(item.endTime)}
                                </p>

                                <small>
                                    ${escapeHTML(
                                        getSubjectName(item.subjectId)
                                    )}
                                </small>
                            </div>

                            <button
                                type="button"
                                class="hub-outline-button"
                                data-action="delete-schedule"
                                data-id="${escapeHTML(item.id)}">
                                Remove
                            </button>
                        </div>
                    `).join("")}
                </article>
            `;
        }).join("") || `
            <p class="hub-empty">
                No schedule entries available.
            </p>
        `;
    }

    function handleScheduleSubmit(event) {
        event.preventDefault();

        const title = $("#schedule-title")?.value.trim();
        const day = $("#schedule-day")?.value;
        const startTime = $("#schedule-start")?.value;
        const endTime = $("#schedule-end")?.value;
        const subjectId = $("#schedule-subject")?.value || "";

        if (!title || !day || !startTime || !endTime) {
            setFeedback(
                "schedule-feedback",
                "Please complete all required fields.",
                true
            );
            return;
        }

        if (endTime <= startTime) {
            setFeedback(
                "schedule-feedback",
                "End time must be later than start time.",
                true
            );
            return;
        }

        try {
            saveCollectionItem("studySchedule", {
                title,
                day,
                startTime,
                endTime,
                subjectId
            });

            event.target.reset();

            renderAll();

            setFeedback(
                "schedule-feedback",
                "Study block added successfully."
            );

        } catch (error) {
            setFeedback(
                "schedule-feedback",
                error.message || "Could not add schedule.",
                true
            );
        }
    }

    /* =====================================================
       8. ACTIVITY HEATMAP
       ===================================================== */

    function renderHeatmap() {
        const target = $("#study-heatmap");

        if (!target) return;

        const activity = {};

        state.sessions.forEach(session => {
            const key = localDateKey(getSessionDate(session));

            if (!key) return;

            activity[key] =
                (activity[key] || 0) +
                getSessionMinutes(session);
        });

        const totalDays = 182;
        const today = new Date();

        let html = "";
        let activeDays = 0;

        for (let index = totalDays - 1; index >= 0; index--) {
            const date = new Date(today);

            date.setHours(12, 0, 0, 0);
            date.setDate(date.getDate() - index);

            const key = localDateKey(date);
            const minutes = activity[key] || 0;

            if (minutes > 0) {
                activeDays++;
            }

            let level = 0;

            if (minutes >= 120) level = 4;
            else if (minutes >= 60) level = 3;
            else if (minutes >= 30) level = 2;
            else if (minutes > 0) level = 1;

            html += `
                <span
                    class="heatmap-day heat-level-${level}"
                    title="${key}: ${minutes} minutes">
                </span>
            `;
        }

        target.innerHTML = html;

        const summary = $("#heatmap-summary");

        if (summary) {
            summary.innerHTML =
                createStat(
                    "Active Days",
                    String(activeDays),
                    "Last 26 weeks"
                ) +
                createStat(
                    "Study Time",
                    formatMinutes(
                        getTotalMinutes(
                            state.sessions.filter(session => {
                                const date = new Date(
                                    getSessionDate(session)
                                );

                                return (
                                    !Number.isNaN(date.getTime()) &&
                                    Date.now() - date.getTime() <=
                                    totalDays * 86400000
                                );
                            })
                        )
                    ),
                    "Last 26 weeks"
                );
        }
    }

    /* =====================================================
       9. STUDY REPORTS
       ===================================================== */

    function renderReports() {
        const period = $("#report-period")?.value || "30";

        const sessions = state.sessions.filter(session => {
            if (period === "all") return true;

            const date = new Date(getSessionDate(session));

            return (
                !Number.isNaN(date.getTime()) &&
                Date.now() - date.getTime() <=
                Number(period) * 86400000
            );
        });

        const summary = $("#report-summary");

        if (summary) {
            summary.innerHTML =
                createStat(
                    "Study Time",
                    formatMinutes(getTotalMinutes(sessions)),
                    "Selected period"
                ) +
                createStat(
                    "Sessions",
                    String(sessions.length),
                    "Recorded sessions"
                ) +
                createStat(
                    "Subjects",
                    String(
                        new Set(
                            sessions.map(item => item.subjectId)
                        ).size
                    ),
                    "Subjects studied"
                );
        }

        const groups = {};

        sessions.forEach(session => {
            const name = getSubjectName(session.subjectId);

            groups[name] =
                (groups[name] || 0) +
                getSessionMinutes(session);
        });

        const target = $("#report-subjects");

        if (!target) return;

        const maximum = Math.max(
            1,
            ...Object.values(groups)
        );

        const entries = Object.entries(groups)
            .sort((a, b) => b[1] - a[1]);

        if (!entries.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    Reports will appear after you record study sessions.
                </p>
            `;
            return;
        }

        target.innerHTML = entries.map(([name, minutes]) => `
            <div class="hub-bar-row">
                <div class="hub-bar-label">
                    <span>${escapeHTML(name)}</span>
                    <b>${formatMinutes(minutes)}</b>
                </div>

                <div class="hub-bar-track">
                    <span style="width:${Math.round(
                        minutes / maximum * 100
                    )}%"></span>
                </div>
            </div>
        `).join("");

        const periodSummary = $("#report-period-summary");

        if (periodSummary) {
            periodSummary.textContent =
                `${sessions.length} sessions · ` +
                `${formatMinutes(getTotalMinutes(sessions))} studied`;
        }
    }

    /* =====================================================
       10. DAILY MOTIVATION
       ===================================================== */

    const motivationMessages = [
        "Progress is built one focused step at a time.",
        "Start small. Stay consistent. Keep learning.",
        "Your effort today creates opportunities tomorrow.",
        "You do not need a perfect day to make progress.",
        "One meaningful study session is a good beginning.",
        "Focus on learning, not on being perfect.",
        "Every completed chapter is a step forward.",
        "Build your routine one day at a time."
    ];

    function renderMotivation() {
        const message = $("#daily-motivation-text");
        const date = $("#daily-motivation-date");

        if (date) {
            date.textContent = new Date().toLocaleDateString(
                "en-US",
                {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric"
                }
            );
        }

        if (message && !message.dataset.initialized) {
            const index = new Date().getDate() %
                motivationMessages.length;

            message.textContent = motivationMessages[index];
            message.dataset.initialized = "true";
        }

        const stats = $("#motivation-stats");

        if (stats) {
            const todayMinutes = getTotalMinutes(
                getTodaySessions()
            );

            stats.innerHTML =
                createStat(
                    "Today's Study",
                    formatMinutes(todayMinutes),
                    "Your progress today"
                ) +
                createStat(
                    "Weekly Study",
                    formatMinutes(
                        getTotalMinutes(getWeekSessions())
                    ),
                    "This week"
                ) +
                createStat(
                    "Total Sessions",
                    String(state.sessions.length),
                    "All time"
                );
        }
    }

    function showAnotherMotivation() {
        const message = $("#daily-motivation-text");

        if (!message) return;

        const current = message.textContent;

        const alternatives = motivationMessages.filter(
            item => item !== current
        );

        const next = alternatives[
            Math.floor(Math.random() * alternatives.length)
        ];

        message.textContent = next;
    }

    /* =====================================================
       11. DISTRACTION LOG
       ===================================================== */

    function renderDistractions() {
        const target = $("#distraction-list");

        if (!target) return;

        const sorted = [...state.distractions].sort(
            (a, b) =>
                new Date(b.createdAt) -
                new Date(a.createdAt)
        );

        const summary = $("#distraction-summary");

        if (summary) {
            const total = sorted.reduce(
                (sum, item) =>
                    sum + (Number(item.frequency) || 1),
                0
            );

            summary.innerHTML =
                createStat(
                    "Logged Entries",
                    String(sorted.length),
                    "Total reflections"
                ) +
                createStat(
                    "Interruptions",
                    String(total),
                    "Recorded frequency"
                ) +
                createStat(
                    "Categories",
                    String(
                        new Set(
                            sorted.map(item => item.category)
                        ).size
                    ),
                    "Different categories"
                );
        }

        if (!sorted.length) {
            target.innerHTML = `
                <p class="hub-empty">
                    No distractions logged yet.
                </p>
            `;
            return;
        }

        target.innerHTML = sorted.map(item => `
            <article class="hub-list-item">
                <div>
                    <strong>${escapeHTML(item.title)}</strong>

                    <p>
                        ${escapeHTML(item.category || "Other")}
                        ·
                        ${Number(item.frequency) || 1} time(s)
                    </p>

                    ${
                        item.action
                            ? `<small>Next time: ${escapeHTML(item.action)}</small>`
                            : ""
                    }
                </div>

                <button
                    type="button"
                    class="hub-outline-button"
                    data-action="delete-distraction"
                    data-id="${escapeHTML(item.id)}">
                    Delete
                </button>
            </article>
        `).join("");
    }

    function handleDistractionSubmit(event) {
        event.preventDefault();

        const title = $("#distraction-title")?.value.trim();

        const category =
            $("#distraction-category")?.value || "Other";

        const frequency =
            Number($("#distraction-frequency")?.value) || 1;

        const action =
            $("#distraction-action")?.value.trim() || "";

        if (!title) {
            setFeedback(
                "distraction-feedback",
                "Please enter what distracted you.",
                true
            );
            return;
        }

        try {
            saveCollectionItem("distractions", {
                title,
                category,
                frequency,
                action
            });

            event.target.reset();

            renderAll();

            setFeedback(
                "distraction-feedback",
                "Reflection saved successfully."
            );

        } catch (error) {
            setFeedback(
                "distraction-feedback",
                error.message || "Could not save reflection.",
                true
            );
        }
    }

    /* =====================================================
       12. ACTION HANDLER
       ===================================================== */

    function handleActionClick(event) {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        if (!id) return;

        try {
            if (action === "toggle-goal") {
                const goal = state.goals.find(
                    item => item.id === id
                );

                if (!goal) return;

                storage().updateItem("goals", id, {
                    completed: !goal.completed
                });
            }

            if (action === "delete-goal") {
                deleteCollectionItem("goals", id);
            }

            if (action === "delete-schedule") {
                deleteCollectionItem("studySchedule", id);
            }

            if (action === "delete-distraction") {
                deleteCollectionItem("distractions", id);
            }

            renderAll();

        } catch (error) {
            console.error(error);

            notify(
                error.message || "The action could not be completed.",
                "error"
            );
        }
    }

    /* =====================================================
       13. EVENT LISTENERS
       ===================================================== */

    function bindEvents() {
        const trackerForm = $("#study-session-form");
        const goalsForm = $("#goals-form");
        const customGoalForm = $("#custom-goal-form");
        const scheduleForm = $("#schedule-form");
        const distractionForm = $("#distraction-form");

        trackerForm?.addEventListener(
            "submit",
            handleStudySessionSubmit
        );

        goalsForm?.addEventListener(
            "submit",
            handleGoalsSubmit
        );

        customGoalForm?.addEventListener(
            "submit",
            handleCustomGoalSubmit
        );

        scheduleForm?.addEventListener(
            "submit",
            handleScheduleSubmit
        );

        distractionForm?.addEventListener(
            "submit",
            handleDistractionSubmit
        );

        $("#history-subject-filter")?.addEventListener(
            "change",
            renderHistory
        );

        $("#report-period")?.addEventListener(
            "change",
            renderReports
        );

        $("#history-export")?.addEventListener(
            "click",
            exportStudyHistory
        );

        $("#report-download")?.addEventListener(
            "click",
            exportStudyHistory
        );

        $("#motivation-new")?.addEventListener(
            "click",
            showAnotherMotivation
        );

        document.addEventListener(
            "click",
            handleActionClick
        );

        /*
         * Refresh data when another module saves a study session.
         */
        window.addEventListener(
            "focusly:study-session-saved",
            renderAll
        );

        window.addEventListener(
            "storage",
            renderAll
        );
    }

    /* =====================================================
       14. RENDER ALL MODULES
       ===================================================== */

    function renderAll() {
        if (!loadData()) return;

        renderSubjectSelectors();
        renderTracker();
        renderHistory();
        renderGoals();
        renderSchedule();
        renderHeatmap();
        renderReports();
        renderMotivation();
        renderDistractions();

        if (
            window.lucide &&
            typeof window.lucide.createIcons === "function"
        ) {
            window.lucide.createIcons();
        }
    }

    /* =====================================================
       15. INITIALIZATION
       ===================================================== */

    let initialized = false;

    function init() {
        if (initialized) return;

        if (!storage()) {
            console.error(
                "[Study Hub] Storage module must load first."
            );
            return;
        }

        initialized = true;

        bindEvents();

        const dateInput = $("#tracker-date");

        if (dateInput && !dateInput.value) {
            dateInput.value = localDateKey();
        }

        renderAll();

        console.log("[Focusly] Study Hub initialized.");
    }

    window.FocuslyStudyHub = {
        init,
        refresh: renderAll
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

})(window, document);