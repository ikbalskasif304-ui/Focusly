/* =====================================================
   FOCUSLY — SMART STUDY PLANNER
   Learn Smarter. Grow Better.
   ===================================================== */

"use strict";

/* =========================
   1. CONFIGURATION
========================= */

const CONFIG = {
    storageKey: "focusly_data_v1",
    version: "1.0.0",
    defaultGoal: 20,
    maxSessionMinutes: 1440
};

const SUBJECT_COLORS = [
    "#356AE6",
    "#14B8A6",
    "#8B5CF6",
    "#F59E0B",
    "#EC4899",
    "#06B6D4",
    "#EF4444",
    "#64748B"
];

const MOTIVATION_MESSAGES = [
    "Small progress every day leads to big results.",
    "Your future is created by what you do today.",
    "Stay focused. Your effort will pay off.",
    "Every page you study brings you closer to your goal.",
    "Believe in your ability to improve.",
    "Consistency is more powerful than perfection.",
    "Don't stop until you are proud of yourself.",
    "Great things take time. Keep learning.",
    "One focused hour can change your entire day.",
    "Your only competition is who you were yesterday."
];

/* =========================
   2. APPLICATION DATA
========================= */

const defaultData = {
    entries: [],
    subjects: [
        "Mathematics",
        "Science",
        "English",
        "History",
        "Geography"
    ],
    weeklyGoal: CONFIG.defaultGoal,
    exams: [],
    settings: {
        theme: "light",
        language: "en"
    }
};

let appData = loadData();
let editingEntryId = null;
let studyChart = null;
let currentFilter = "all";

/* =========================
   3. STORAGE
========================= */

function loadData() {
    try {
        const saved = localStorage.getItem(CONFIG.storageKey);

        if (!saved) {
            return structuredClone(defaultData);
        }

        const parsed = JSON.parse(saved);

        return {
            ...structuredClone(defaultData),
            ...parsed,
            entries: Array.isArray(parsed.entries)
                ? parsed.entries
                : [],
            subjects: Array.isArray(parsed.subjects)
                ? parsed.subjects
                : defaultData.subjects
        };

    } catch (error) {
        console.error("Focusly storage error:", error);
        return structuredClone(defaultData);
    }
}

function saveData() {
    try {
        localStorage.setItem(
            CONFIG.storageKey,
            JSON.stringify(appData)
        );
    } catch (error) {
        console.error("Unable to save Focusly data:", error);
        showToast("Could not save data. Check browser storage.");
    }
}

/* =========================
   4. DATE UTILITIES
========================= */

function getToday() {
    const date = new Date();

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

function getDateDaysAgo(days) {
    const date = new Date();
    date.setDate(date.getDate() - days);

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

function formatDate(dateString) {
    if (!dateString) return "—";

    return new Date(dateString + "T00:00:00")
        .toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
}

function isValidDate(dateString) {
    if (!dateString) return false;

    const date = new Date(dateString + "T00:00:00");

    return !Number.isNaN(date.getTime()) &&
        dateString === [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
}

/* =========================
   5. STUDY ENTRY VALIDATION
========================= */

function validateEntry(entry) {
    if (!entry.date) {
        return "Please select a study date.";
    }

    if (!isValidDate(entry.date)) {
        return "Please enter a valid date.";
    }

    if (entry.date > getToday()) {
        return "Future study dates are not allowed.";
    }

    if (!entry.subject || !entry.subject.trim()) {
        return "Please select a subject.";
    }

    if (
        !Number.isInteger(entry.minutes) ||
        entry.minutes <= 0
    ) {
        return "Study minutes must be a positive whole number.";
    }

    if (entry.minutes > CONFIG.maxSessionMinutes) {
        return "One study session cannot exceed 1440 minutes (24 hours).";
    }

    if (
        !Number.isInteger(entry.confidence) ||
        entry.confidence < 1 ||
        entry.confidence > 5
    ) {
        return "Confidence must be between 1 and 5.";
    }

    return null;
}

/* =========================
   6. ADD / EDIT ENTRY
========================= */

function addStudyEntry(entry) {
    const error = validateEntry(entry);

    if (error) {
        showToast(error);
        return false;
    }

    const newEntry = {
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : String(Date.now()),

        date: entry.date,
        subject: entry.subject.trim(),
        minutes: Number(entry.minutes),
        confidence: Number(entry.confidence),
        startTime: entry.startTime || "",
        createdAt: new Date().toISOString()
    };

    appData.entries.push(newEntry);

    saveData();
    refreshDashboard();

    showToast("Study session saved successfully!");
    return true;
}

function updateStudyEntry(id, updatedEntry) {
    const error = validateEntry(updatedEntry);

    if (error) {
        showToast(error);
        return false;
    }

    const index = appData.entries.findIndex(
        entry => entry.id === id
    );

    if (index === -1) {
        showToast("Study record not found.");
        return false;
    }

    appData.entries[index] = {
        ...appData.entries[index],
        ...updatedEntry,
        minutes: Number(updatedEntry.minutes),
        confidence: Number(updatedEntry.confidence),
        subject: updatedEntry.subject.trim()
    };

    saveData();
    refreshDashboard();

    showToast("Study record updated!");
    return true;
}

function deleteStudyEntry(id) {
    const exists = appData.entries.some(
        entry => entry.id === id
    );

    if (!exists) return;

    const confirmed = confirm(
        "Are you sure you want to delete this study record?"
    );

    if (!confirmed) return;

    appData.entries = appData.entries.filter(
        entry => entry.id !== id
    );

    saveData();
    refreshDashboard();

    showToast("Study record deleted.");
}

/* =========================
   7. STUDY CALCULATIONS
========================= */

function getEntriesForLast7Days() {
    const startDate = getDateDaysAgo(6);
    const today = getToday();

    return appData.entries.filter(entry =>
        entry.date >= startDate &&
        entry.date <= today
    );
}

function getTotalMinutes(entries) {
    return entries.reduce(
        (total, entry) => total + entry.minutes,
        0
    );
}

function getWeeklyHours() {
    return getTotalMinutes(
        getEntriesForLast7Days()
    ) / 60;
}

function getSubjectTotals() {
    const totals = {};

    appData.entries.forEach(entry => {
        totals[entry.subject] =
            (totals[entry.subject] || 0) + entry.minutes;
    });

    return totals;
}

function getWeakestSubject() {
    const subjectConfidence = {};

    appData.entries.forEach(entry => {
        if (!subjectConfidence[entry.subject]) {
            subjectConfidence[entry.subject] = {
                total: 0,
                count: 0
            };
        }

        subjectConfidence[entry.subject].total +=
            entry.confidence;

        subjectConfidence[entry.subject].count++;
    });

    const subjects = Object.entries(subjectConfidence);

    if (!subjects.length) return null;

    subjects.sort((a, b) => {
        const averageA = a[1].total / a[1].count;
        const averageB = b[1].total / b[1].count;

        return averageA - averageB;
    });

    return {
        name: subjects[0][0],
        average:
            subjects[0][1].total /
            subjects[0][1].count
    };
}

/* =========================
   8. WEEKLY GOAL
========================= */

function updateWeeklyGoal(hours) {
    const value = Number(hours);

    if (!Number.isFinite(value) || value <= 0) {
        showToast("Please enter a valid weekly goal.");
        return false;
    }

    appData.weeklyGoal = value;

    saveData();
    refreshDashboard();

    showToast("Weekly goal updated!");
    return true;
}

function getGoalProgress() {
    const studied = getWeeklyHours();
    const goal = Number(appData.weeklyGoal) || 1;

    return {
        studied,
        goal,
        remaining: Math.max(0, goal - studied),
        percentage: Math.min(100, (studied / goal) * 100)
    };
}

/* =========================
   9. STUDY HISTORY
========================= */

function getStudyHistory() {
    return [...appData.entries].sort((a, b) => {
        return (
            new Date(b.date) - new Date(a.date) ||
            new Date(b.createdAt) - new Date(a.createdAt)
        );
    });
}

function filterStudyHistory({
    subject = "all",
    startDate = "",
    endDate = "",
    search = ""
} = {}) {
    return getStudyHistory().filter(entry => {
        const matchesSubject =
            subject === "all" ||
            entry.subject === subject;

        const matchesStart =
            !startDate || entry.date >= startDate;

        const matchesEnd =
            !endDate || entry.date <= endDate;

        const matchesSearch =
            !search ||
            entry.subject.toLowerCase().includes(
                search.toLowerCase()
            );

        return (
            matchesSubject &&
            matchesStart &&
            matchesEnd &&
            matchesSearch
        );
    });
}

/* =========================
   10. SMART ALERTS
========================= */

function getSmartAlerts() {
    const alerts = [];
    const today = getToday();

    const goal = getGoalProgress();

    if (goal.remaining > 0) {
        alerts.push({
            type: "goal",
            title: "Weekly goal reminder",
            message:
                `You need ${goal.remaining.toFixed(1)} more hours ` +
                "to complete your weekly goal."
        });
    } else {
        alerts.push({
            type: "success",
            title: "Weekly goal completed!",
            message: "Great work! You have reached your weekly target."
        });
    }

    const subjectLastStudied = {};

    appData.entries.forEach(entry => {
        if (
            !subjectLastStudied[entry.subject] ||
            entry.date > subjectLastStudied[entry.subject]
        ) {
            subjectLastStudied[entry.subject] = entry.date;
        }
    });

    Object.entries(subjectLastStudied).forEach(
        ([subject, lastDate]) => {
            const difference = Math.floor(
                (new Date(today) - new Date(lastDate)) /
                (1000 * 60 * 60 * 24)
            );

            if (difference >= 3) {
                alerts.push({
                    type: "warning",
                    title: "Subject needs attention",
                    message:
                        `You have not studied ${subject} for ${difference} days.`
                });
            }
        }
    );

    if (!appData.entries.length) {
        alerts.push({
            type: "info",
            title: "Start your study journey",
            message: "Add your first study session to see your progress."
        });
    }

    return alerts;
}

/* =========================
   11. YESTERDAY TIMELINE
========================= */

function getYesterdayTimeline() {
    const yesterday = getDateDaysAgo(1);

    return getStudyHistory().filter(
        entry => entry.date === yesterday
    );
}

/* =========================
   12. SMART INSIGHTS
========================= */

function getStudyInsights() {
    const subjectTotals = getSubjectTotals();

    const sortedSubjects = Object.entries(subjectTotals)
        .sort((a, b) => b[1] - a[1]);

    const weakest = getWeakestSubject();

    const todayMinutes = getTotalMinutes(
        appData.entries.filter(
            entry => entry.date === getToday()
        )
    );

    const yesterdayMinutes = getTotalMinutes(
        appData.entries.filter(
            entry => entry.date === getDateDaysAgo(1)
        )
    );

    return {
        mostStudiedSubject:
            sortedSubjects.length
                ? sortedSubjects[0][0]
                : null,

        weakestSubject: weakest,

        todayMinutes,

        yesterdayMinutes,

        dailyDifference:
            todayMinutes - yesterdayMinutes,

        subjectCount: sortedSubjects.length
    };
}

/* =========================
   13. MOTIVATION
========================= */

function getDailyMotivation() {
    const today = getToday();

    let hash = 0;

    for (let i = 0; i < today.length; i++) {
        hash = (hash * 31 + today.charCodeAt(i)) | 0;
    }

    const index = Math.abs(hash) %
        MOTIVATION_MESSAGES.length;

    return MOTIVATION_MESSAGES[index];
}

/* =========================
   14. LIVE CLOCK
========================= */

function updateLiveClock() {
    const now = new Date();

    const time = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });

    const date = now.toLocaleDateString([], {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    const clockElement =
        document.getElementById("live-clock");

    const dateElement =
        document.getElementById("live-date");

    if (clockElement) clockElement.textContent = time;
    if (dateElement) dateElement.textContent = date;
}

/* =========================
   15. THEME SETTINGS
========================= */

function setTheme(theme) {
    if (!["light", "dark"].includes(theme)) return;

    appData.settings.theme = theme;

    document.documentElement.setAttribute(
        "data-theme",
        theme
    );

    saveData();

    showToast(
        theme === "dark"
            ? "Dark mode enabled."
            : "Light mode enabled."
    );
}

/* =========================
   16. LANGUAGE SETTINGS
========================= */

const translations = {
    en: {
        dashboard: "Dashboard",
        studyTracker: "Study Tracker",
        studyHistory: "Study History",
        subjects: "Subjects",
        calendar: "Study Calendar",
        insights: "Smart Insights",
        goals: "My Goals",
        focusTimer: "Focus Timer",
        motivation: "Motivation"
    },

    hi: {
        dashboard: "डैशबोर्ड",
        studyTracker: "स्टडी ट्रैकर",
        studyHistory: "स्टडी हिस्ट्री",
        subjects: "विषय",
        calendar: "स्टडी कैलेंडर",
        insights: "स्मार्ट इनसाइट्स",
        goals: "मेरे लक्ष्य",
        focusTimer: "फोकस टाइमर",
        motivation: "प्रेरणा"
    },

    bn: {
        dashboard: "ড্যাশবোর্ড",
        studyTracker: "স্টাডি ট্র্যাকার",
        studyHistory: "স্টাডি হিস্ট্রি",
        subjects: "বিষয়সমূহ",
        calendar: "স্টাডি ক্যালেন্ডার",
        insights: "স্মার্ট ইনসাইটস",
        goals: "আমার লক্ষ্য",
        focusTimer: "ফোকাস টাইমার",
        motivation: "অনুপ্রেরণা"
    }
};

function setLanguage(language) {
    if (!translations[language]) return;

    appData.settings.language = language;

    saveData();

    document.documentElement.lang = language;

    document.dispatchEvent(
        new CustomEvent("focusly:languageChanged", {
            detail: {
                language,
                translations: translations[language]
            }
        })
    );

    showToast("Language preference saved.");
}

/* =========================
   17. SUBJECT MANAGEMENT
========================= */

function addSubject(subject) {
    const name = String(subject || "").trim();

    if (!name) {
        showToast("Enter a subject name.");
        return false;
    }

    const exists = appData.subjects.some(
        item => item.toLowerCase() === name.toLowerCase()
    );

    if (exists) {
        showToast("This subject already exists.");
        return false;
    }

    appData.subjects.push(name);

    saveData();

    showToast("Subject added successfully.");
    return true;
}

function removeSubject(subject) {
    const isUsed = appData.entries.some(
        entry => entry.subject === subject
    );

    if (isUsed) {
        showToast(
            "This subject has study records and cannot be removed."
        );
        return false;
    }

    appData.subjects = appData.subjects.filter(
        item => item !== subject
    );

    saveData();

    showToast("Subject removed.");
    return true;
}

/* =========================
   18. FOCUS TIMER
========================= */

let focusTimerInterval = null;
let focusRemaining = 25 * 60;
let focusRunning = false;

function startFocusTimer() {
    if (focusRunning) return;

    focusRunning = true;

    focusTimerInterval = setInterval(() => {
        if (focusRemaining <= 0) {
            stopFocusTimer();

            showToast("Focus session completed. Well done!");
            return;
        }

        focusRemaining--;

        updateFocusTimerDisplay();

    }, 1000);
}

function pauseFocusTimer() {
    if (!focusRunning) return;

    clearInterval(focusTimerInterval);
    focusRunning = false;
}

function resetFocusTimer(minutes = 25) {
    pauseFocusTimer();

    const value = Number(minutes);

    if (!Number.isFinite(value) || value <= 0) {
        showToast("Enter a valid timer duration.");
        return;
    }

    focusRemaining = Math.floor(value * 60);

    updateFocusTimerDisplay();
}

function stopFocusTimer() {
    clearInterval(focusTimerInterval);
    focusRunning = false;
    focusRemaining = 0;

    updateFocusTimerDisplay();
}

function updateFocusTimerDisplay() {
    const element =
        document.getElementById("focus-timer-display");

    if (!element) return;

    const minutes = Math.floor(focusRemaining / 60);
    const seconds = focusRemaining % 60;

    element.textContent =
        `${String(minutes).padStart(2, "0")}:` +
        `${String(seconds).padStart(2, "0")}`;
}

/* =========================
   19. EXAM COUNTDOWN
========================= */

function addExam(name, date) {
    if (!name || !isValidDate(date)) {
        showToast("Enter a valid exam name and date.");
        return false;
    }

    if (date < getToday()) {
        showToast("Exam date cannot be in the past.");
        return false;
    }

    appData.exams.push({
        id: String(Date.now()),
        name: name.trim(),
        date
    });

    saveData();

    showToast("Exam countdown added.");
    return true;
}

function getExamCountdown(exam) {
    const difference =
        new Date(exam.date + "T00:00:00") -
        new Date(getToday() + "T00:00:00");

    return Math.ceil(
        difference / (1000 * 60 * 60 * 24)
    );
}

/* =========================
   20. DASHBOARD EVENTS
========================= */

function refreshDashboard() {
    document.dispatchEvent(
        new CustomEvent("focusly:refresh", {
            detail: {
                data: appData,
                weeklyHours: getWeeklyHours(),
                goal: getGoalProgress(),
                weakestSubject: getWeakestSubject(),
                alerts: getSmartAlerts(),
                insights: getStudyInsights(),
                history: getStudyHistory()
            }
        })
    );
}

/* =========================
   21. CHART.JS
========================= */

function renderStudyChart(canvasId = "study-chart") {
    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") {
        return;
    }

    const totals = getSubjectTotals();

    const labels = Object.keys(totals);
    const values = Object.values(totals).map(
        minutes => Number((minutes / 60).toFixed(2))
    );

    if (studyChart) {
        studyChart.destroy();
    }

    studyChart = new Chart(canvas, {
        type: "doughnut",

        data: {
            labels,

            datasets: [{
                data: values,

                backgroundColor: labels.map(
                    (_, index) =>
                        SUBJECT_COLORS[
                            index % SUBJECT_COLORS.length
                        ]
                ),

                borderWidth: 0,
                hoverOffset: 8
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            cutout: "68%",

            plugins: {
                legend: {
                    position: "bottom"
                },

                tooltip: {
                    callbacks: {
                        label(context) {
                            return (
                                `${context.label}: ` +
                                `${context.raw} hours`
                            );
                        }
                    }
                }
            },

            animation: {
                animateRotate: true,
                duration: 900
            }
        }
    });
}

/* =========================
   22. TOAST NOTIFICATIONS
========================= */

function showToast(message) {
    let toast = document.getElementById("focusly-toast");

    if (!toast) {
        toast = document.createElement("div");

        toast.id = "focusly-toast";
        toast.className = "focusly-toast";

        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toast.hideTimeout);

    toast.hideTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

/* =========================
   23. EVENT LISTENERS
========================= */

document.addEventListener("focusly:refresh", () => {
    renderStudyChart();
});

document.addEventListener("DOMContentLoaded", () => {
    updateLiveClock();

    setInterval(updateLiveClock, 1000);

    document.documentElement.setAttribute(
        "data-theme",
        appData.settings.theme
    );

    document.documentElement.lang =
        appData.settings.language;

    updateFocusTimerDisplay();

    refreshDashboard();

    console.log(
        `Focusly ${CONFIG.version} initialized successfully.`
    );
});

/* =========================
   24. PUBLIC API
========================= */

window.Focusly = {
    data: appData,

    addStudyEntry,
    updateStudyEntry,
    deleteStudyEntry,

    getStudyHistory,
    filterStudyHistory,

    getWeeklyHours,
    getGoalProgress,
    updateWeeklyGoal,

    getSubjectTotals,
    getWeakestSubject,

    getSmartAlerts,
    getStudyInsights,
    getYesterdayTimeline,

    getDailyMotivation,

    addSubject,
    removeSubject,

    setTheme,
    setLanguage,

    startFocusTimer,
    pauseFocusTimer,
    resetFocusTimer,
    stopFocusTimer,

    addExam,
    getExamCountdown,

    refreshDashboard,
    renderStudyChart,

    showToast
};