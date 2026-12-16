/* =========================================================
   FOCUSLY — NOTIFICATION CENTER
   File: js/notifications.js
   Version: 1.0.0

   Features:
   - Focus session completion notifications
   - Subject inactivity reminders (3 days)
   - Task deadline reminders
   - Exam reminders
   - Read / Unread management
   - Clear all notifications
   - Browser notification permission
   - Notification preferences
   - Notification badge
   - LocalStorage through FocuslyStorage
   - Duplicate reminder prevention
   - Responsive interface
   ========================================================= */

(() => {
    "use strict";

    if (window.FocuslyNotifications) return;

    const CONFIG = {
        containerId: "notifications-container",
        styleId: "focusly-notification-styles",
        badgeClass: "focusly-notification-badge",
        scanInterval: 60000,
        maxNotifications: 100,
        inactivityDays: 3
    };

    let initialized = false;
    let scanInterval = null;
    let currentFilter = "all";

    /* =====================================================
       1. STORAGE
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
            console.warn(
                "[Focusly Notifications] Could not read:",
                name,
                error
            );

            return [];
        }
    }

    function getSettings() {
        const storage = getStorage();

        if (!storage || typeof storage.getSettings !== "function") {
            return {};
        }

        try {
            return storage.getSettings() || {};
        } catch (error) {
            return {};
        }
    }

    function getPreferences() {
        const settings = getSettings();

        return {
            enabled: settings.notificationsEnabled !== false,
            browserEnabled: settings.browserNotificationsEnabled !== false,
            taskReminders: settings.notificationTaskReminders !== false,
            examReminders: settings.notificationExamReminders !== false,
            subjectReminders: settings.notificationSubjectReminders !== false,
            focusUpdates: settings.notificationFocusUpdates !== false
        };
    }

    function updatePreference(key, value) {
        const storage = getStorage();

        if (!storage || typeof storage.updateSettings !== "function") {
            return false;
        }

        const allowedKeys = [
            "notificationsEnabled",
            "browserNotificationsEnabled",
            "notificationTaskReminders",
            "notificationExamReminders",
            "notificationSubjectReminders",
            "notificationFocusUpdates"
        ];

        if (!allowedKeys.includes(key)) return false;

        try {
            storage.updateSettings({
                [key]: Boolean(value)
            });

            return true;
        } catch (error) {
            console.error(
                "[Focusly Notifications] Settings update failed.",
                error
            );

            return false;
        }
    }

    function getNotifications() {
        return getCollection("notifications").sort((a, b) => {
            return new Date(b.createdAt || 0) -
                new Date(a.createdAt || 0);
        });
    }

    function saveNotification(data) {
        const storage = getStorage();

        if (!storage || typeof storage.addItem !== "function") {
            return null;
        }

        if (!getPreferences().enabled) return null;

        const notifications = getNotifications();

        if (
            data.dedupeKey &&
            notifications.some(item =>
                item.dedupeKey === data.dedupeKey
            )
        ) {
            return null;
        }

        try {
            const saved = storage.addItem("notifications", {
                title: String(data.title || "Focusly Update"),
                message: String(data.message || ""),
                type: String(data.type || "general"),
                icon: String(data.icon || "bell"),
                read: false,
                dedupeKey: data.dedupeKey || "",
                relatedId: data.relatedId || null,
                createdAt: new Date().toISOString()
            });

            trimNotifications();
            updateBadge();
            render();

            if (saved) {
                sendBrowserNotification(saved);
            }

            return saved;

        } catch (error) {
            console.error(
                "[Focusly Notifications] Save failed.",
                error
            );

            return null;
        }
    }

    function trimNotifications() {
        const storage = getStorage();

        if (!storage || typeof storage.deleteItem !== "function") {
            return;
        }

        const notifications = getNotifications();

        if (notifications.length <= CONFIG.maxNotifications) return;

        notifications
            .slice(CONFIG.maxNotifications)
            .forEach(item => {
                storage.deleteItem("notifications", item.id);
            });
    }

    /* =====================================================
       2. HELPERS
       ===================================================== */

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function dateKey(date = new Date()) {
        const value = date instanceof Date
            ? date
            : new Date(date);

        if (Number.isNaN(value.getTime())) return "";

        return [
            value.getFullYear(),
            String(value.getMonth() + 1).padStart(2, "0"),
            String(value.getDate()).padStart(2, "0")
        ].join("-");
    }

    function parseDateOnly(value) {
        if (!value || typeof value !== "string") return null;

        const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

        if (!match) return null;

        const year = Number(match[1]);
        const month = Number(match[2]) - 1;
        const day = Number(match[3]);

        const date = new Date(year, month, day);

        if (
            date.getFullYear() !== year ||
            date.getMonth() !== month ||
            date.getDate() !== day
        ) {
            return null;
        }

        return date;
    }

    function dayDifference(from, to) {
        const first = new Date(
            from.getFullYear(),
            from.getMonth(),
            from.getDate()
        );

        const second = new Date(
            to.getFullYear(),
            to.getMonth(),
            to.getDate()
        );

        return Math.round(
            (second - first) / 86400000
        );
    }

    function relativeTime(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "Recently";

        const seconds = Math.max(
            0,
            Math.floor((Date.now() - date.getTime()) / 1000)
        );

        if (seconds < 60) return "Just now";

        const minutes = Math.floor(seconds / 60);

        if (minutes < 60) {
            return `${minutes} min ago`;
        }

        const hours = Math.floor(minutes / 60);

        if (hours < 24) {
            return `${hours} hr ago`;
        }

        const days = Math.floor(hours / 24);

        if (days < 7) {
            return `${days} day${days === 1 ? "" : "s"} ago`;
        }

        return date.toLocaleDateString();
    }

    function getUnreadCount() {
        return getNotifications().filter(item => !item.read).length;
    }

    /* =====================================================
       3. CREATE NOTIFICATIONS
       ===================================================== */

    function createFocusNotification(event) {
        const detail = event.detail || {};

        if (detail.mode !== "focus") return;
        if (!getPreferences().focusUpdates) return;

        const session = detail.session || {};
        const subject = detail.subject ||
            session.subject ||
            "General Study";

        const duration = Number(session.durationMinutes) || 0;

        saveNotification({
            title: "Focus session completed!",
            message: duration
                ? `You completed ${duration} minutes of focused study in ${subject}.`
                : `Your focus session for ${subject} has been completed.`,
            type: "focus",
            icon: "target",
            dedupeKey: session.id
                ? `focus-${session.id}`
                : `focus-${Date.now()}`
        });
    }

    function scanSubjectInactivity() {
        if (!getPreferences().subjectReminders) return;

        const subjects = getCollection("subjects");
        const sessions = getCollection("studySessions");

        const today = new Date();

        subjects.forEach(subject => {
            if (!subject || !subject.id || !subject.name) return;

            if (
                subject.archived === true ||
                subject.isArchived === true
            ) {
                return;
            }

            const subjectSessions = sessions.filter(session =>
                String(session.subjectId || "") === String(subject.id)
            );

            if (!subjectSessions.length) return;

            const sorted = subjectSessions
                .map(session => new Date(
                    session.completedAt || session.createdAt
                ))
                .filter(date => !Number.isNaN(date.getTime()))
                .sort((a, b) => b - a);

            if (!sorted.length) return;

            const lastStudy = sorted[0];
            const inactiveDays = dayDifference(lastStudy, today);

            if (inactiveDays < CONFIG.inactivityDays) return;

            saveNotification({
                title: "Subject needs your attention",
                message: `You haven't studied ${subject.name} for ${inactiveDays} days. Consider reviewing it today.`,
                type: "subject",
                icon: "book-open",
                relatedId: subject.id,
                dedupeKey: `subject-inactive-${subject.id}-${dateKey()}`
            });
        });
    }

    function scanTaskReminders() {
        if (!getPreferences().taskReminders) return;

        const tasks = getCollection("tasks");
        const today = new Date();

        tasks.forEach(task => {
            if (!task || !task.id || !task.dueDate) return;

            if (task.status === "completed") return;

            const due = parseDateOnly(task.dueDate);

            if (!due) return;

            const daysLeft = dayDifference(today, due);

            if (daysLeft > 1) return;

            let title;
            let message;
            let type;

            if (daysLeft < 0) {
                title = "Overdue task";
                message = `"${task.title}" is overdue. Review your task list.`;
                type = "task-overdue";
            } else if (daysLeft === 0) {
                title = "Task due today";
                message = `"${task.title}" is due today.`;
                type = "task";
            } else {
                title = "Task deadline approaching";
                message = `"${task.title}" is due tomorrow.`;
                type = "task";
            }

            saveNotification({
                title,
                message,
                type,
                icon: "clipboard-check",
                relatedId: task.id,
                dedupeKey: `task-${task.id}-${dateKey()}`
            });
        });
    }

    function scanExamReminders() {
        if (!getPreferences().examReminders) return;

        const exams = getCollection("exams");
        const today = new Date();

        exams.forEach(exam => {
            if (!exam || !exam.id || !exam.date) return;

            if (exam.status === "completed") return;

            const examDate = parseDateOnly(exam.date);

            if (!examDate) return;

            const daysLeft = dayDifference(today, examDate);

            if (daysLeft < 0 || daysLeft > 7) return;

            let title;
            let message;

            if (daysLeft === 0) {
                title = "Exam today!";
                message = `${exam.title} is scheduled for today.`;
            } else if (daysLeft === 1) {
                title = "Exam tomorrow";
                message = `${exam.title} is scheduled for tomorrow.`;
            } else {
                title = "Upcoming exam";
                message = `${exam.title} is in ${daysLeft} days. Start your preparation.`;
            }

            saveNotification({
                title,
                message,
                type: "exam",
                icon: "graduation-cap",
                relatedId: exam.id,
                dedupeKey: `exam-${exam.id}-${dateKey()}`
            });
        });
    }

    function scanReminders() {
        if (!getStorage()) return;

        if (!getPreferences().enabled) return;

        scanSubjectInactivity();
        scanTaskReminders();
        scanExamReminders();

        updateBadge();
        render();
    }

    /* =====================================================
       4. BROWSER NOTIFICATIONS
       ===================================================== */

    function sendBrowserNotification(item) {
        const preferences = getPreferences();

        if (!preferences.enabled || !preferences.browserEnabled) {
            return;
        }

        if (!("Notification" in window)) return;

        if (Notification.permission !== "granted") return;

        try {
            const notification = new Notification(item.title, {
                body: item.message,
                tag: item.dedupeKey || item.id
            });

            notification.onclick = () => {
                window.focus();
                notification.close();

                const link = document.querySelector(
                    '[data-page="notifications"]'
                );

                if (link) link.click();
            };

        } catch (error) {
            console.warn(
                "[Focusly Notifications] Browser notification unavailable.",
                error
            );
        }
    }

    async function requestBrowserPermission() {
        if (!("Notification" in window)) {
            alert("Browser notifications are not supported on this device.");
            return;
        }

        try {
            const permission = await Notification.requestPermission();

            if (permission === "granted") {
                updatePreference("browserNotificationsEnabled", true);
                render();
                alert("Browser notifications enabled.");
            } else {
                render();
                alert("Browser notification permission was not granted.");
            }
        } catch (error) {
            console.error(error);
            alert("Could not request notification permission.");
        }
    }

    /* =====================================================
       5. MARK READ / DELETE
       ===================================================== */

    function markAsRead(id) {
        const storage = getStorage();

        if (!storage || typeof storage.updateItem !== "function") {
            return false;
        }

        const result = storage.updateItem("notifications", id, {
            read: true,
            readAt: new Date().toISOString()
        });

        updateBadge();
        render();

        return Boolean(result);
    }

    function markAllAsRead() {
        const storage = getStorage();

        if (!storage || typeof storage.updateItem !== "function") {
            return false;
        }

        getNotifications()
            .filter(item => !item.read)
            .forEach(item => {
                storage.updateItem("notifications", item.id, {
                    read: true,
                    readAt: new Date().toISOString()
                });
            });

        updateBadge();
        render();

        return true;
    }

    function clearAll() {
        const storage = getStorage();

        if (!storage || typeof storage.deleteItem !== "function") {
            return false;
        }

        const notifications = getNotifications();

        if (!notifications.length) return true;

        const confirmed = window.confirm(
            "Clear all notifications? This cannot be undone."
        );

        if (!confirmed) return false;

        notifications.forEach(item => {
            storage.deleteItem("notifications", item.id);
        });

        updateBadge();
        render();

        return true;
    }

    /* =====================================================
       6. NOTIFICATION BADGE
       ===================================================== */

    function updateBadge() {
        const count = getUnreadCount();

        const targets = [
            ...document.querySelectorAll(
                '[data-page="notifications"], ' +
                '[href="#notifications"]'
            )
        ];

        targets.forEach(target => {
            let badge = target.querySelector(
                `.${CONFIG.badgeClass}`
            );

            if (!badge) {
                badge = document.createElement("span");
                badge.className = CONFIG.badgeClass;
                badge.setAttribute("aria-label", "Unread notifications");
                target.appendChild(badge);
            }

            badge.textContent = count > 99 ? "99+" : String(count);
            badge.hidden = count === 0;
        });

        document.title = count > 0
            ? `(${count}) Focusly — Study Workspace`
            : "Focusly — Study Workspace";
    }

    /* =====================================================
       7. STYLES
       ===================================================== */

    function injectStyles() {
        if (document.getElementById(CONFIG.styleId)) return;

        const style = document.createElement("style");
        style.id = CONFIG.styleId;

        style.textContent = `
            .${CONFIG.badgeClass} {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                min-width: 18px;
                height: 18px;
                padding: 0 5px;
                margin-left: auto;
                border-radius: 20px;
                background: #ef4444;
                color: #fff;
                font-size: 10px;
                font-weight: 800;
                line-height: 1;
            }

            .${CONFIG.badgeClass}[hidden] {
                display: none !important;
            }

            [data-page="notifications"],
            [href="#notifications"] {
                position: relative;
            }

            #${CONFIG.containerId} {
                display: grid;
                gap: 20px;
                min-width: 0;
            }

            #${CONFIG.containerId} .fn-toolbar {
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 12px;
                padding: 16px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 17px;
                background: var(--surface, #fff);
            }

            #${CONFIG.containerId} .fn-toolbar-left,
            #${CONFIG.containerId} .fn-toolbar-actions {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 9px;
            }

            #${CONFIG.containerId} .fn-count {
                font-size: .84rem;
                color: var(--text-muted, #718096);
            }

            #${CONFIG.containerId} .fn-button {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                min-height: 38px;
                padding: 8px 13px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 10px;
                background: var(--surface, #fff);
                color: var(--text-primary, #172b4d);
                font: inherit;
                font-size: .78rem;
                font-weight: 700;
                cursor: pointer;
                transition: .2s ease;
            }

            #${CONFIG.containerId} .fn-button:hover {
                transform: translateY(-2px);
                border-color: #818cf8;
                box-shadow: 0 5px 15px rgba(99,102,241,.10);
            }

            #${CONFIG.containerId} .fn-button.primary {
                border-color: transparent;
                background: linear-gradient(135deg,#6366f1,#8b5cf6);
                color: #fff;
            }

            #${CONFIG.containerId} .fn-button.danger {
                color: #ef4444;
            }

            #${CONFIG.containerId} .fn-filters {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
            }

            #${CONFIG.containerId} .fn-filter {
                min-height: 35px;
                padding: 7px 13px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 30px;
                background: var(--surface, #fff);
                color: var(--text-muted, #718096);
                font: inherit;
                font-size: .76rem;
                font-weight: 700;
                cursor: pointer;
            }

            #${CONFIG.containerId} .fn-filter.active {
                border-color: #6366f1;
                background: rgba(99,102,241,.10);
                color: #6366f1;
            }

            #${CONFIG.containerId} .fn-list {
                display: grid;
                gap: 12px;
            }

            #${CONFIG.containerId} .fn-card {
                display: grid;
                grid-template-columns: 46px minmax(0,1fr) auto;
                align-items: start;
                gap: 13px;
                padding: 17px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 17px;
                background: var(--surface, #fff);
                transition: transform .2s ease, box-shadow .2s ease;
            }

            #${CONFIG.containerId} .fn-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 9px 24px rgba(15,23,42,.06);
            }

            #${CONFIG.containerId} .fn-card.unread {
                border-left: 4px solid #6366f1;
                background:
                    linear-gradient(110deg,rgba(99,102,241,.055),transparent 55%),
                    var(--surface,#fff);
            }

            #${CONFIG.containerId} .fn-icon {
                display: grid;
                place-items: center;
                width: 44px;
                height: 44px;
                border-radius: 14px;
                background: rgba(99,102,241,.12);
                color: #6366f1;
            }

            #${CONFIG.containerId} .fn-icon.exam {
                background: rgba(245,158,11,.13);
                color: #d97706;
            }

            #${CONFIG.containerId} .fn-icon.task,
            #${CONFIG.containerId} .fn-icon.task-overdue {
                background: rgba(20,184,166,.13);
                color: #0d9488;
            }

            #${CONFIG.containerId} .fn-icon.subject {
                background: rgba(139,92,246,.13);
                color: #8b5cf6;
            }

            #${CONFIG.containerId} .fn-content {
                min-width: 0;
            }

            #${CONFIG.containerId} .fn-title {
                margin: 1px 0 6px;
                font-size: .91rem;
                font-weight: 800;
                color: var(--text-primary, #172b4d);
            }

            #${CONFIG.containerId} .fn-message {
                margin: 0;
                font-size: .82rem;
                line-height: 1.55;
                color: var(--text-muted, #718096);
                overflow-wrap: anywhere;
            }

            #${CONFIG.containerId} .fn-time {
                display: block;
                margin-top: 9px;
                font-size: .7rem;
                color: var(--text-muted, #718096);
            }

            #${CONFIG.containerId} .fn-card-actions {
                display: flex;
                align-items: center;
                gap: 6px;
            }

            #${CONFIG.containerId} .fn-icon-button {
                display: grid;
                place-items: center;
                width: 34px;
                height: 34px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 10px;
                background: var(--surface, #fff);
                color: var(--text-muted, #718096);
                cursor: pointer;
            }

            #${CONFIG.containerId} .fn-icon-button:hover {
                color: #6366f1;
                border-color: #818cf8;
            }

            #${CONFIG.containerId} .fn-empty {
                padding: 45px 20px;
                border: 1px dashed var(--border-color, #dce3ec);
                border-radius: 18px;
                text-align: center;
                background: var(--surface, #fff);
            }

            #${CONFIG.containerId} .fn-empty-icon {
                display: grid;
                place-items: center;
                width: 58px;
                height: 58px;
                margin: 0 auto 13px;
                border-radius: 18px;
                background: rgba(99,102,241,.10);
                color: #6366f1;
                font-size: 1.4rem;
            }

            #${CONFIG.containerId} .fn-empty h3 {
                margin: 0 0 7px;
                color: var(--text-primary, #172b4d);
            }

            #${CONFIG.containerId} .fn-empty p {
                margin: 0;
                color: var(--text-muted, #718096);
                font-size: .82rem;
            }

            #${CONFIG.containerId} .fn-settings {
                padding: 20px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 18px;
                background: var(--surface, #fff);
            }

            #${CONFIG.containerId} .fn-settings h3 {
                margin: 0 0 5px;
                font-size: 1rem;
            }

            #${CONFIG.containerId} .fn-settings-description {
                margin: 0 0 15px;
                font-size: .78rem;
                color: var(--text-muted, #718096);
            }

            #${CONFIG.containerId} .fn-setting-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 15px;
                padding: 12px 0;
                border-top: 1px solid var(--border-color, #e5e7eb);
            }

            #${CONFIG.containerId} .fn-setting-row strong {
                display: block;
                font-size: .82rem;
            }

            #${CONFIG.containerId} .fn-setting-row small {
                display: block;
                margin-top: 3px;
                color: var(--text-muted, #718096);
                font-size: .72rem;
            }

            #${CONFIG.containerId} .fn-switch {
                position: relative;
                width: 43px;
                height: 24px;
                flex: 0 0 43px;
            }

            #${CONFIG.containerId} .fn-switch input {
                position: absolute;
                opacity: 0;
                width: 1px;
                height: 1px;
            }

            #${CONFIG.containerId} .fn-switch span {
                position: absolute;
                inset: 0;
                border-radius: 30px;
                background: #cbd5e1;
                cursor: pointer;
                transition: .2s ease;
            }

            #${CONFIG.containerId} .fn-switch span::before {
                content: "";
                position: absolute;
                top: 3px;
                left: 3px;
                width: 18px;
                height: 18px;
                border-radius: 50%;
                background: #fff;
                transition: .2s ease;
            }

            #${CONFIG.containerId} .fn-switch input:checked + span {
                background: #6366f1;
            }

            #${CONFIG.containerId} .fn-switch input:checked + span::before {
                transform: translateX(19px);
            }

            [data-theme="dark"] #${CONFIG.containerId} .fn-card,
            [data-theme="dark"] #${CONFIG.containerId} .fn-toolbar,
            [data-theme="dark"] #${CONFIG.containerId} .fn-settings,
            .dark-theme #${CONFIG.containerId} .fn-card,
            .dark-theme #${CONFIG.containerId} .fn-toolbar,
            .dark-theme #${CONFIG.containerId} .fn-settings {
                border-color: rgba(148,163,184,.2);
            }

            @media(max-width:600px) {
                #${CONFIG.containerId} .fn-card {
                    grid-template-columns: 38px minmax(0,1fr);
                    gap: 10px;
                    padding: 13px;
                }

                #${CONFIG.containerId} .fn-icon {
                    width: 38px;
                    height: 38px;
                    border-radius: 12px;
                }

                #${CONFIG.containerId} .fn-card-actions {
                    grid-column: 2;
                    justify-content: flex-end;
                }

                #${CONFIG.containerId} .fn-toolbar {
                    align-items: flex-start;
                }

                #${CONFIG.containerId} .fn-toolbar-actions {
                    width: 100%;
                }

                #${CONFIG.containerId} .fn-button {
                    flex: 1;
                }

                #${CONFIG.containerId} .fn-settings {
                    padding: 15px;
                }
            }

            @media(prefers-reduced-motion:reduce) {
                #${CONFIG.containerId} *,
                .${CONFIG.badgeClass} {
                    animation: none !important;
                    transition: none !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       8. RENDER
       ===================================================== */

    function getFilteredNotifications() {
        const notifications = getNotifications();

        if (currentFilter === "unread") {
            return notifications.filter(item => !item.read);
        }

        if (currentFilter === "read") {
            return notifications.filter(item => item.read);
        }

        return notifications;
    }

    function renderNotificationCard(item) {
        const icon = escapeHTML(item.icon || "bell");
        const type = escapeHTML(item.type || "general");

        return `
            <article class="fn-card ${item.read ? "" : "unread"}"
                     data-notification-id="${escapeHTML(item.id)}">

                <div class="fn-icon ${type}">
                    <i data-lucide="${icon}"></i>
                </div>

                <div class="fn-content">
                    <h3 class="fn-title">
                        ${escapeHTML(item.title)}
                    </h3>

                    <p class="fn-message">
                        ${escapeHTML(item.message)}
                    </p>

                    <time class="fn-time">
                        ${escapeHTML(relativeTime(item.createdAt))}
                    </time>
                </div>

                <div class="fn-card-actions">
                    ${!item.read ? `
                        <button class="fn-icon-button"
                                type="button"
                                data-fn-action="read"
                                data-id="${escapeHTML(item.id)}"
                                aria-label="Mark as read"
                                title="Mark as read">
                            <i data-lucide="check"></i>
                        </button>
                    ` : ""}

                    <button class="fn-icon-button"
                            type="button"
                            data-fn-action="delete"
                            data-id="${escapeHTML(item.id)}"
                            aria-label="Delete notification"
                            title="Delete notification">
                        <i data-lucide="trash-2"></i>
                    </button>
                </div>
            </article>
        `;
    }

    function renderSettings() {
        const preferences = getPreferences();

        const settings = [
            {
                key: "notificationsEnabled",
                title: "Notifications",
                description: "Enable or disable all Focusly reminders.",
                checked: preferences.enabled
            },
            {
                key: "notificationFocusUpdates",
                title: "Focus session updates",
                description: "Get notified when a focus session is completed.",
                checked: preferences.focusUpdates
            },
            {
                key: "notificationSubjectReminders",
                title: "Subject reminders",
                description: "Reminder when a subject has not been studied for 3 days.",
                checked: preferences.subjectReminders
            },
            {
                key: "notificationTaskReminders",
                title: "Task reminders",
                description: "Receive reminders for due and overdue tasks.",
                checked: preferences.taskReminders
            },
            {
                key: "notificationExamReminders",
                title: "Exam reminders",
                description: "Receive reminders for exams within 7 days.",
                checked: preferences.examReminders
            },
            {
                key: "browserNotificationsEnabled",
                title: "Browser notifications",
                description: "Allow system notifications when browser permission is granted.",
                checked: preferences.browserEnabled
            }
        ];

        return `
            <section class="fn-settings">
                <h3>Notification Settings</h3>

                <p class="fn-settings-description">
                    Choose which reminders you want to receive.
                </p>

                ${settings.map(item => `
                    <div class="fn-setting-row">
                        <div>
                            <strong>${escapeHTML(item.title)}</strong>
                            <small>${escapeHTML(item.description)}</small>
                        </div>

                        <label class="fn-switch">
                            <input type="checkbox"
                                   data-fn-setting="${item.key}"
                                   ${item.checked ? "checked" : ""}>
                            <span></span>
                        </label>
                    </div>
                `).join("")}

                <div style="margin-top:15px">
                    <button type="button"
                            class="fn-button primary"
                            data-fn-action="permission">
                        <i data-lucide="bell-ring"></i>
                        Enable Browser Permission
                    </button>
                </div>
            </section>
        `;
    }

    function render() {
        const container = document.getElementById(CONFIG.containerId);

        if (!container) return;

        const notifications = getFilteredNotifications();
        const unread = getUnreadCount();

        container.innerHTML = `
            <div class="fn-toolbar">
                <div class="fn-toolbar-left">
                    <strong>Notification Center</strong>
                    <span class="fn-count">
                        ${unread} unread
                    </span>
                </div>

                <div class="fn-toolbar-actions">
                    <button class="fn-button"
                            type="button"
                            data-fn-action="mark-all">
                        <i data-lucide="check-check"></i>
                        Mark all read
                    </button>

                    <button class="fn-button danger"
                            type="button"
                            data-fn-action="clear-all">
                        <i data-lucide="trash-2"></i>
                        Clear all
                    </button>
                </div>
            </div>

            <div class="fn-filters">
                <button class="fn-filter ${currentFilter === "all" ? "active" : ""}"
                        type="button"
                        data-fn-filter="all">
                    All
                </button>

                <button class="fn-filter ${currentFilter === "unread" ? "active" : ""}"
                        type="button"
                        data-fn-filter="unread">
                    Unread
                </button>

                <button class="fn-filter ${currentFilter === "read" ? "active" : ""}"
                        type="button"
                        data-fn-filter="read">
                    Read
                </button>
            </div>

            <div class="fn-list">
                ${notifications.length
                    ? notifications.map(renderNotificationCard).join("")
                    : `
                        <div class="fn-empty">
                            <div class="fn-empty-icon">
                                <i data-lucide="bell-off"></i>
                            </div>

                            <h3>You're all caught up!</h3>

                            <p>
                                No notifications here right now.
                                New reminders will appear here.
                            </p>
                        </div>
                    `
                }
            </div>

            ${renderSettings()}
        `;

        updateBadge();

        if (window.lucide && typeof window.lucide.createIcons === "function") {
            window.lucide.createIcons();
        }
    }

    /* =====================================================
       9. EVENT HANDLERS
       ===================================================== */

    function bindEvents() {
        const container = document.getElementById(CONFIG.containerId);

        if (!container || container.dataset.fnBound === "true") return;

        container.dataset.fnBound = "true";

        container.addEventListener("click", event => {
            const filterButton = event.target.closest("[data-fn-filter]");

            if (filterButton) {
                currentFilter = filterButton.dataset.fnFilter;
                render();
                return;
            }

            const button = event.target.closest("[data-fn-action]");

            if (!button) return;

            const action = button.dataset.fnAction;
            const id = button.dataset.id;

            if (action === "read" && id) {
                markAsRead(id);
            }

            if (action === "delete" && id) {
                const storage = getStorage();

                if (storage && storage.deleteItem) {
                    storage.deleteItem("notifications", id);
                    updateBadge();
                    render();
                }
            }

            if (action === "mark-all") {
                markAllAsRead();
            }

            if (action === "clear-all") {
                clearAll();
            }

            if (action === "permission") {
                requestBrowserPermission();
            }
        });

        container.addEventListener("change", event => {
            const input = event.target.closest("[data-fn-setting]");

            if (!input) return;

            const key = input.dataset.fnSetting;

            updatePreference(key, input.checked);

            render();
        });
    }

    /* =====================================================
       10. INITIALIZATION
       ===================================================== */

    function init() {
        if (initialized) {
            render();
            return true;
        }

        if (!getStorage()) {
            console.warn(
                "[Focusly Notifications] Storage is unavailable."
            );

            return false;
        }

        injectStyles();

        bindEvents();

        scanReminders();

        render();

        window.addEventListener(
            "focusly:timer-completed",
            createFocusNotification
        );

        document.addEventListener(
            "focusly:tasks-updated",
            scanReminders
        );

        document.addEventListener(
            "focusly:exams-updated",
            scanReminders
        );

        document.addEventListener(
            "focusly:data-changed",
            scanReminders
        );

        window.addEventListener(
            "focusly:subjects-updated",
            scanReminders
        );

        window.addEventListener("storage", scanReminders);

        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) {
                scanReminders();
            }
        });

        scanInterval = window.setInterval(
            scanReminders,
            CONFIG.scanInterval
        );

        initialized = true;

        console.info(
            "[Focusly Notifications] Notification Center initialized."
        );

        return true;
    }

    /* =====================================================
       11. PUBLIC API
       ===================================================== */

    window.FocuslyNotifications = {
        init,
        render,
        refresh: scanReminders,
        getNotifications,
        getUnreadCount,
        markAsRead,
        markAllAsRead,
        clearAll,
        requestBrowserPermission
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, {
            once: true
        });
    } else {
        init();
    }

})();