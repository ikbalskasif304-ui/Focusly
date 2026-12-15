/* =========================================================
   FOCUSLY — STORAGE ENGINE
   File: js/storage.js

   Features:
   - LocalStorage database
   - Safe data initialization
   - CRUD operations
   - Data validation
   - Backup and restore
   - Storage monitoring
   - Data migration foundation
   - Timer persistence
   - Study session management
   - Study analytics and streak tracking
   - Existing data protection

   IMPORTANT:
   No backend, no IndexedDB, no cloud storage.
   ========================================================= */

(function (window, document) {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
       ===================================================== */

    const STORAGE_CONFIG = {
        prefix: "focusly_",
        databaseKey: "focusly_database",
        backupPrefix: "focusly_backup_",
        version: 1,
        maxBackups: 5,
        estimatedLimitMB: 5
    };

    const STORAGE_KEYS = {
        profile: "profile",
        settings: "settings",
        subjects: "subjects",
        chapters: "chapters",
        notes: "notes",
        tasks: "tasks",
        studySessions: "study_sessions",
        timer: "timer",
        calendarEvents: "calendar_events",
        exams: "exams",
        revision: "revision",
        flashcards: "flashcards",
        habits: "habits",
        journal: "journal",
        achievements: "achievements",
        notifications: "notifications",
        library: "library",
        goals: "goals",
        studySchedule: "study_schedule",
        distractions: "distractions",
        analytics: "analytics",
        metadata: "metadata"
    };

    const COLLECTION_KEYS = [
        "subjects",
        "chapters",
        "notes",
        "tasks",
        "studySessions",
        "calendarEvents",
        "exams",
        "revision",
        "flashcards",
        "habits",
        "journal",
        "achievements",
        "notifications",
        "library",
        "goals",
        "studySchedule",
        "distractions"
    ];

    const DEFAULT_DATABASE = {
        version: STORAGE_CONFIG.version,

        profile: {
            name: "",
            email: "",
            avatar: "",
            createdAt: null
        },

        settings: {
            theme: "light",
            language: "en",
            soundEnabled: true,
            notificationsEnabled: true,
            dailyStudyGoal: 240,
            focusDuration: 25,
            shortBreakDuration: 5,
            longBreakDuration: 15,
            sessionsBeforeLongBreak: 4
        },

        subjects: [],
        chapters: [],
        notes: [],
        tasks: [],
        studySessions: [],

        timer: {
            status: "idle",
            mode: "focus",
            duration: 1500,
            remaining: 1500,
            startedAt: null,
            endAt: null,
            pausedAt: null,
            totalPausedTime: 0,
            subjectId: null,
            sessionId: null
        },

        calendarEvents: [],
        exams: [],
        revision: [],
        flashcards: [],
        habits: [],
        journal: [],
        achievements: [],
        notifications: [],
        library: [],
        goals: [],
        studySchedule: [],
        distractions: [],

        analytics: {
            totalStudyMinutes: 0,
            totalSessions: 0,
            currentStreak: 0,
            longestStreak: 0,
            lastStudyDate: null,
            dailyRecords: {}
        },

        metadata: {
            createdAt: null,
            updatedAt: null,
            version: STORAGE_CONFIG.version,
            lastBackupAt: null,
            migrationCompleted: false
        }
    };

    /* =====================================================
       2. INTERNAL HELPERS
       ===================================================== */

    function clone(value) {
        if (value === undefined) {
            return undefined;
        }

        return JSON.parse(JSON.stringify(value));
    }

    function createId() {
        if (
            window.crypto &&
            typeof window.crypto.randomUUID === "function"
        ) {
            return window.crypto.randomUUID();
        }

        return (
            "fl_" +
            Date.now().toString(36) +
            "_" +
            Math.random().toString(36).slice(2, 10)
        );
    }

    function getTimestamp() {
        return new Date().toISOString();
    }

    function isPlainObject(value) {
        return (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        );
    }

    function safeParse(value, fallback = null) {
        try {
            return JSON.parse(value);
        } catch (error) {
            console.error(
                "[Focusly Storage] Invalid JSON:",
                error
            );

            return fallback;
        }
    }

    function safeNumber(value, fallback = 0) {
        const number = Number(value);

        return Number.isFinite(number)
            ? number
            : fallback;
    }

    function getLocalDateKey(value = new Date()) {
        const date = value instanceof Date
            ? value
            : new Date(value);

        if (Number.isNaN(date.getTime())) {
            return null;
        }

        const year = date.getFullYear();

        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function getDateDayNumber(dateKey) {
        if (
            typeof dateKey !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)
        ) {
            return null;
        }

        const parts = dateKey.split("-").map(Number);

        return Math.floor(
            Date.UTC(
                parts[0],
                parts[1] - 1,
                parts[2]
            ) / 86400000
        );
    }

    function isStorageAvailable() {
        try {
            const testKey = "__focusly_storage_test__";

            window.localStorage.setItem(testKey, "1");

            window.localStorage.removeItem(testKey);

            return true;
        } catch (error) {
            return false;
        }
    }

    function dispatchStorageEvent(action, key) {
        window.dispatchEvent(
            new CustomEvent(
                "focusly:storage-updated",
                {
                    detail: {
                        action,
                        key,
                        timestamp: getTimestamp()
                    }
                }
            )
        );
    }

    function getStorageObject() {
        return window.localStorage;
    }

    /* =====================================================
       3. STORAGE STATUS
       ===================================================== */

    const storageStatus = {
        available: isStorageAvailable(),
        initialized: false,
        lastError: null
    };

    function ensureStorage() {
        if (!storageStatus.available) {
            throw new Error(
                "LocalStorage is unavailable in this browser."
            );
        }
    }

    /* =====================================================
       4. DATABASE READ / WRITE
       ===================================================== */

    function readDatabase() {
        ensureStorage();

        const raw = getStorageObject().getItem(
            STORAGE_CONFIG.databaseKey
        );

        if (!raw) {
            return null;
        }

        const database = safeParse(raw, null);

        if (!isPlainObject(database)) {
            throw new Error(
                "Focusly database is corrupted or invalid."
            );
        }

        return database;
    }

    function writeDatabase(database) {
        ensureStorage();

        if (!isPlainObject(database)) {
            throw new Error(
                "Invalid database object."
            );
        }

        const updatedDatabase = clone(database);

        updatedDatabase.version =
            STORAGE_CONFIG.version;

        updatedDatabase.metadata =
            updatedDatabase.metadata || {};

        updatedDatabase.metadata.updatedAt =
            getTimestamp();

        const serialized = JSON.stringify(
            updatedDatabase
        );

        try {
            getStorageObject().setItem(
                STORAGE_CONFIG.databaseKey,
                serialized
            );
        } catch (error) {
            storageStatus.lastError = error.message;

            if (
                error.name === "QuotaExceededError" ||
                error.name === "NS_ERROR_DOM_QUOTA_REACHED"
            ) {
                throw new Error(
                    "Storage limit reached. Export a backup or remove unnecessary stored data."
                );
            }

            throw error;
        }

        dispatchStorageEvent(
            "database_updated",
            "database"
        );

        return true;
    }

    /* =====================================================
       5. DATABASE INITIALIZATION
       ===================================================== */

    function mergeDefaults(defaults, existing) {
        if (!isPlainObject(defaults)) {
            return existing === undefined
                ? clone(defaults)
                : existing;
        }

        if (!isPlainObject(existing)) {
            return clone(defaults);
        }

        const result = clone(existing);

        Object.keys(defaults).forEach(function (key) {
            if (
                !Object.prototype.hasOwnProperty.call(
                    result,
                    key
                )
            ) {
                result[key] = clone(defaults[key]);
            } else if (
                isPlainObject(defaults[key]) &&
                isPlainObject(result[key])
            ) {
                result[key] = mergeDefaults(
                    defaults[key],
                    result[key]
                );
            }
        });

        return result;
    }

    function initialize() {
        ensureStorage();

        let database = readDatabase();

        if (!database) {
            database = clone(DEFAULT_DATABASE);

            database.metadata.createdAt =
                getTimestamp();

            database.metadata.updatedAt =
                getTimestamp();

            writeDatabase(database);
        } else {
            database = mergeDefaults(
                DEFAULT_DATABASE,
                database
            );

            database.metadata =
                database.metadata || {};

            database.metadata.version =
                STORAGE_CONFIG.version;

            writeDatabase(database);
        }

        storageStatus.initialized = true;
        storageStatus.lastError = null;

        console.info(
            "[Focusly Storage] Initialized."
        );

        return true;
    }

    function ensureInitialized() {
        ensureStorage();

        if (!storageStatus.initialized) {
            initialize();
        }
    }

    /* =====================================================
       6. DATABASE ACCESS
       ===================================================== */

    function getDatabase() {
        ensureInitialized();

        return clone(readDatabase());
    }

    function get(key) {
        ensureInitialized();

        if (
            !Object.prototype.hasOwnProperty.call(
                STORAGE_KEYS,
                key
            )
        ) {
            throw new Error(
                "Unknown Focusly storage key: " + key
            );
        }

        const database = readDatabase();

        return clone(database[key]);
    }

    function set(key, value) {
        ensureInitialized();

        if (
            !Object.prototype.hasOwnProperty.call(
                STORAGE_KEYS,
                key
            )
        ) {
            throw new Error(
                "Unknown Focusly storage key: " + key
            );
        }

        const database = readDatabase();

        database[key] = clone(value);

        writeDatabase(database);

        dispatchStorageEvent("set", key);

        return clone(value);
    }

    function update(key, updater) {
        ensureInitialized();

        if (typeof updater !== "function") {
            throw new Error(
                "Updater must be a function."
            );
        }

        const currentValue = get(key);

        const updatedValue = updater(
            clone(currentValue)
        );

        if (updatedValue === undefined) {
            throw new Error(
                "Updater must return a new value."
            );
        }

        set(key, updatedValue);

        return clone(updatedValue);
    }

    function remove(key) {
        ensureInitialized();

        if (
            !Object.prototype.hasOwnProperty.call(
                STORAGE_KEYS,
                key
            )
        ) {
            throw new Error(
                "Unknown Focusly storage key: " + key
            );
        }

        const database = readDatabase();

        database[key] = clone(
            DEFAULT_DATABASE[key]
        );

        writeDatabase(database);

        dispatchStorageEvent("remove", key);

        return true;
    }

    /* =====================================================
       7. COLLECTION OPERATIONS
       ===================================================== */

    function validateCollection(collectionName) {
        ensureInitialized();

        if (
            !COLLECTION_KEYS.includes(collectionName)
        ) {
            throw new Error(
                "Invalid collection: " + collectionName
            );
        }

        if (!Array.isArray(get(collectionName))) {
            throw new Error(
                collectionName + " is not a collection."
            );
        }
    }

    function addItem(collectionName, item) {
        validateCollection(collectionName);

        if (!isPlainObject(item)) {
            throw new Error(
                "Collection item must be an object."
            );
        }

        const collection = get(collectionName);

        const newItem = {
            ...clone(item),
            id: item.id || createId(),
            createdAt: item.createdAt || getTimestamp(),
            updatedAt: getTimestamp()
        };

        collection.push(newItem);

        set(collectionName, collection);

        return clone(newItem);
    }

    function getItem(collectionName, id) {
        validateCollection(collectionName);

        const collection = get(collectionName);

        const item = collection.find(function (entry) {
            return entry.id === id;
        });

        return item ? clone(item) : null;
    }

    function getAllItems(collectionName) {
        validateCollection(collectionName);

        return get(collectionName);
    }

    function updateItem(collectionName, id, changes) {
        validateCollection(collectionName);

        if (!isPlainObject(changes)) {
            throw new Error(
                "Changes must be an object."
            );
        }

        const collection = get(collectionName);

        const index = collection.findIndex(
            function (item) {
                return item.id === id;
            }
        );

        if (index === -1) {
            return null;
        }

        collection[index] = {
            ...collection[index],
            ...clone(changes),
            id: collection[index].id,
            createdAt: collection[index].createdAt,
            updatedAt: getTimestamp()
        };

        set(collectionName, collection);

        return clone(collection[index]);
    }

    function deleteItem(collectionName, id) {
        validateCollection(collectionName);

        const collection = get(collectionName);

        const updatedCollection = collection.filter(
            function (item) {
                return item.id !== id;
            }
        );

        if (
            updatedCollection.length === collection.length
        ) {
            return false;
        }

        set(collectionName, updatedCollection);

        return true;
    }

    function findItems(collectionName, predicate) {
        validateCollection(collectionName);

        if (typeof predicate !== "function") {
            throw new Error(
                "Predicate must be a function."
            );
        }

        return get(collectionName).filter(predicate);
    }

    /* =====================================================
       8. TIMER PERSISTENCE
       ===================================================== */

    function saveTimerState(timerState) {
        if (!isPlainObject(timerState)) {
            throw new Error(
                "Invalid timer state."
            );
        }

        const allowedStatuses = [
            "idle",
            "running",
            "paused",
            "completed"
        ];

        if (
            timerState.status &&
            !allowedStatuses.includes(timerState.status)
        ) {
            throw new Error(
                "Invalid timer status."
            );
        }

        return set("timer", {
            ...get("timer"),
            ...clone(timerState),
            updatedAt: getTimestamp()
        });
    }

    function getTimerState() {
        return get("timer");
    }

    function clearTimerState() {
        return set(
            "timer",
            clone(DEFAULT_DATABASE.timer)
        );
    }

    function calculateTimerRemaining(timerState) {
        if (
            !timerState ||
            timerState.status !== "running" ||
            !timerState.endAt
        ) {
            return Math.max(
                0,
                safeNumber(timerState?.remaining)
            );
        }

        const endTime = new Date(
            timerState.endAt
        ).getTime();

        if (!Number.isFinite(endTime)) {
            return Math.max(
                0,
                safeNumber(timerState.remaining)
            );
        }

        return Math.max(
            0,
            Math.ceil(
                (endTime - Date.now()) / 1000
            )
        );
    }

    /* =====================================================
       9. STUDY ANALYTICS
       ===================================================== */

    function normalizeAnalytics(analytics) {
        const result = mergeDefaults(
            DEFAULT_DATABASE.analytics,
            isPlainObject(analytics)
                ? analytics
                : {}
        );

        result.totalStudyMinutes = Math.max(
            0,
            safeNumber(result.totalStudyMinutes)
        );

        result.totalSessions = Math.max(
            0,
            safeNumber(result.totalSessions)
        );

        result.currentStreak = Math.max(
            0,
            safeNumber(result.currentStreak)
        );

        result.longestStreak = Math.max(
            0,
            safeNumber(result.longestStreak)
        );

        if (!isPlainObject(result.dailyRecords)) {
            result.dailyRecords = {};
        }

        return result;
    }

    function calculateStreakFromRecords(dailyRecords) {
        const todayKey = getLocalDateKey();

        const todayNumber =
            getDateDayNumber(todayKey);

        if (todayNumber === null) {
            return {
                currentStreak: 0,
                longestStreak: 0,
                lastStudyDate: null
            };
        }

        const studiedDays = Object.keys(
            dailyRecords
        ).filter(function (dateKey) {
            const record = dailyRecords[dateKey];

            return (
                getDateDayNumber(dateKey) !== null &&
                isPlainObject(record) &&
                safeNumber(record.studyMinutes) > 0
            );
        });

        if (studiedDays.length === 0) {
            return {
                currentStreak: 0,
                longestStreak: 0,
                lastStudyDate: null
            };
        }

        studiedDays.sort(function (a, b) {
            return getDateDayNumber(a) -
                getDateDayNumber(b);
        });

        let longestStreak = 0;
        let runningStreak = 0;
        let previousDay = null;

        studiedDays.forEach(function (dateKey) {
            const currentDay =
                getDateDayNumber(dateKey);

            if (
                previousDay !== null &&
                currentDay - previousDay === 1
            ) {
                runningStreak++;
            } else {
                runningStreak = 1;
            }

            longestStreak = Math.max(
                longestStreak,
                runningStreak
            );

            previousDay = currentDay;
        });

        const lastStudyDate =
            studiedDays[studiedDays.length - 1];

        const lastDay =
            getDateDayNumber(lastStudyDate);

        const daysSinceLastStudy =
            todayNumber - lastDay;

        let currentStreak = 0;

        if (
            daysSinceLastStudy === 0 ||
            daysSinceLastStudy === 1
        ) {
            currentStreak = 1;

            for (
                let index = studiedDays.length - 1;
                index > 0;
                index--
            ) {
                const current =
                    getDateDayNumber(
                        studiedDays[index]
                    );

                const previous =
                    getDateDayNumber(
                        studiedDays[index - 1]
                    );

                if (current - previous === 1) {
                    currentStreak++;
                } else {
                    break;
                }
            }
        }

        return {
            currentStreak,
            longestStreak,
            lastStudyDate
        };
    }

    function updateAnalyticsAfterSession(session) {
        if (!isPlainObject(session)) {
            throw new Error(
                "Invalid session analytics data."
            );
        }

        const minutes = safeNumber(
            session.durationMinutes
        );

        if (minutes <= 0) {
            return false;
        }

        const completedAt = new Date(
            session.completedAt || getTimestamp()
        );

        if (Number.isNaN(completedAt.getTime())) {
            throw new Error(
                "Invalid study session date."
            );
        }

        const dateKey = getLocalDateKey(
            completedAt
        );

        const analytics = normalizeAnalytics(
            get("analytics")
        );

        if (!analytics.dailyRecords[dateKey]) {
            analytics.dailyRecords[dateKey] = {
                studyMinutes: 0,
                sessions: 0
            };
        }

        const dailyRecord =
            analytics.dailyRecords[dateKey];

        dailyRecord.studyMinutes =
            safeNumber(dailyRecord.studyMinutes) +
            minutes;

        dailyRecord.sessions =
            safeNumber(dailyRecord.sessions) + 1;

        analytics.totalStudyMinutes += minutes;

        analytics.totalSessions += 1;

        const streakData =
            calculateStreakFromRecords(
                analytics.dailyRecords
            );

        analytics.currentStreak =
            streakData.currentStreak;

        analytics.longestStreak = Math.max(
            analytics.longestStreak,
            streakData.longestStreak
        );

        analytics.lastStudyDate =
            streakData.lastStudyDate;

        set("analytics", analytics);

        return true;
    }

    function getAnalytics() {
        return normalizeAnalytics(
            get("analytics")
        );
    }

    function getDailyStudyRecord(date = new Date()) {
        const analytics = getAnalytics();

        const dateKey = getLocalDateKey(date);

        return clone(
            analytics.dailyRecords[dateKey] || {
                studyMinutes: 0,
                sessions: 0
            }
        );
    }

    function getWeeklyStudyRecords() {
        const analytics = getAnalytics();

        const today = new Date();

        const day = today.getDay();

        const difference = day === 0
            ? -6
            : 1 - day;

        const monday = new Date(today);

        monday.setHours(0, 0, 0, 0);

        monday.setDate(
            monday.getDate() + difference
        );

        const records = [];

        for (let index = 0; index < 7; index++) {
            const date = new Date(monday);

            date.setDate(
                monday.getDate() + index
            );

            const dateKey = getLocalDateKey(date);

            records.push({
                date: dateKey,
                studyMinutes: safeNumber(
                    analytics.dailyRecords[dateKey]?.studyMinutes
                ),
                sessions: safeNumber(
                    analytics.dailyRecords[dateKey]?.sessions
                )
            });
        }

        return records;
    }

    /* =====================================================
       10. STUDY SESSION MANAGEMENT
       ===================================================== */

    function saveStudySession(session) {
        if (!isPlainObject(session)) {
            throw new Error(
                "Invalid study session."
            );
        }

        const duration = safeNumber(
            session.durationMinutes
        );

        if (duration <= 0) {
            throw new Error(
                "Study session duration must be positive."
            );
        }

        const completedAt = session.completedAt ||
            getTimestamp();

        const savedSession = addItem(
            "studySessions",
            {
                ...session,
                durationMinutes: duration,
                completedAt
            }
        );

        try {
            updateAnalyticsAfterSession(
                savedSession
            );
        } catch (error) {
            console.error(
                "[Focusly Storage] Analytics update failed:",
                error
            );

            throw error;
        }

        return savedSession;
    }

    /* =====================================================
       11. PROFILE & SETTINGS
       ===================================================== */

    function getProfile() {
        return get("profile");
    }

    function updateProfile(profileChanges) {
        if (!isPlainObject(profileChanges)) {
            throw new Error(
                "Invalid profile data."
            );
        }

        return set("profile", {
            ...getProfile(),
            ...clone(profileChanges)
        });
    }

    function getSettings() {
        return get("settings");
    }

    function updateSettings(settingsChanges) {
        if (!isPlainObject(settingsChanges)) {
            throw new Error(
                "Invalid settings."
            );
        }

        return set("settings", {
            ...getSettings(),
            ...clone(settingsChanges)
        });
    }

    /* =====================================================
       12. BACKUP MANAGEMENT
       ===================================================== */

    function createBackup() {
        ensureInitialized();

        const database = getDatabase();

        const backup = {
            app: "Focusly",
            type: "focusly_backup",
            version: STORAGE_CONFIG.version,
            createdAt: getTimestamp(),
            data: database
        };

        const backupString = JSON.stringify(
            backup
        );

        const backupKey =
            STORAGE_CONFIG.backupPrefix +
            Date.now();

        try {
            getStorageObject().setItem(
                backupKey,
                backupString
            );

            cleanupOldBackups();

            const updatedDatabase = readDatabase();

            updatedDatabase.metadata.lastBackupAt =
                backup.createdAt;

            writeDatabase(updatedDatabase);

        } catch (error) {
            throw new Error(
                "Backup could not be stored. Export the backup file instead."
            );
        }

        return clone(backup);
    }

    function exportBackup() {
        const backup = {
            app: "Focusly",
            type: "focusly_backup",
            version: STORAGE_CONFIG.version,
            createdAt: getTimestamp(),
            data: getDatabase()
        };

        const json = JSON.stringify(
            backup,
            null,
            2
        );

        const blob = new Blob(
            [json],
            {
                type: "application/json"
            }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download =
            "focusly-backup-" +
            new Date().toISOString().slice(0, 10) +
            ".json";

        document.body.appendChild(link);

        link.click();

        link.remove();

        setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 1000);

        return true;
    }

    function validateBackup(backup) {
        if (!isPlainObject(backup)) {
            throw new Error(
                "Invalid backup file."
            );
        }

        if (
            backup.app !== "Focusly" ||
            backup.type !== "focusly_backup"
        ) {
            throw new Error(
                "This file is not a valid Focusly backup."
            );
        }

        if (!isPlainObject(backup.data)) {
            throw new Error(
                "Backup data is missing."
            );
        }

        if (
            !Number.isInteger(Number(backup.version)) ||
            Number(backup.version) < 1
        ) {
            throw new Error(
                "Unsupported backup version."
            );
        }

        const validation =
            validateDatabase(
                mergeDefaults(
                    DEFAULT_DATABASE,
                    backup.data
                )
            );

        if (!validation.valid) {
            throw new Error(
                "Backup validation failed: " +
                validation.errors.join(" ")
            );
        }

        return true;
    }

    function restoreBackup(backup, options = {}) {
        validateBackup(backup);

        const currentDatabase = getDatabase();

        const incomingDatabase = mergeDefaults(
            DEFAULT_DATABASE,
            backup.data
        );

        let restoredDatabase;

        if (options.merge === true) {
            restoredDatabase = mergeDefaults(
                currentDatabase,
                incomingDatabase
            );
        } else {
            restoredDatabase = incomingDatabase;
        }

        restoredDatabase.metadata =
            restoredDatabase.metadata || {};

        restoredDatabase.metadata.updatedAt =
            getTimestamp();

        restoredDatabase.metadata.restoredAt =
            getTimestamp();

        writeDatabase(restoredDatabase);

        dispatchStorageEvent(
            "backup_restored",
            "database"
        );

        return true;
    }

    function importBackupFile(file) {
        return new Promise(function (resolve, reject) {
            if (!file) {
                reject(
                    new Error(
                        "No backup file selected."
                    )
                );

                return;
            }

            if (
                file.type &&
                file.type !== "application/json" &&
                file.type !== "text/json"
            ) {
                reject(
                    new Error(
                        "Please select a JSON backup file."
                    )
                );

                return;
            }

            const reader = new FileReader();

            reader.onload = function () {
                try {
                    const backup = JSON.parse(
                        reader.result
                    );

                    validateBackup(backup);

                    resolve(backup);

                } catch (error) {
                    reject(error);
                }
            };

            reader.onerror = function () {
                reject(
                    new Error(
                        "Could not read backup file."
                    )
                );
            };

            reader.readAsText(file);
        });
    }

    function cleanupOldBackups() {
        const storage = getStorageObject();

        const backupKeys = [];

        for (
            let index = 0;
            index < storage.length;
            index++
        ) {
            const key = storage.key(index);

            if (
                key &&
                key.startsWith(
                    STORAGE_CONFIG.backupPrefix
                )
            ) {
                backupKeys.push(key);
            }
        }

        backupKeys.sort();

        while (
            backupKeys.length >
            STORAGE_CONFIG.maxBackups
        ) {
            const oldKey = backupKeys.shift();

            storage.removeItem(oldKey);
        }
    }

    function getStoredBackups() {
        const storage = getStorageObject();

        const backups = [];

        for (
            let index = 0;
            index < storage.length;
            index++
        ) {
            const key = storage.key(index);

            if (
                key &&
                key.startsWith(
                    STORAGE_CONFIG.backupPrefix
                )
            ) {
                const backup = safeParse(
                    storage.getItem(key),
                    null
                );

                if (backup) {
                    backups.push({
                        key,
                        createdAt: backup.createdAt,
                        version: backup.version
                    });
                }
            }
        }

        return backups.sort(function (a, b) {
            return (
                new Date(b.createdAt) -
                new Date(a.createdAt)
            );
        });
    }

    /* =====================================================
       13. STORAGE MONITORING
       ===================================================== */

    function getStorageUsage() {
        ensureStorage();

        const storage = getStorageObject();

        let usedBytes = 0;

        for (
            let index = 0;
            index < storage.length;
            index++
        ) {
            const key = storage.key(index);

            if (!key) {
                continue;
            }

            const value =
                storage.getItem(key) || "";

            usedBytes +=
                (key.length + value.length) * 2;
        }

        return {
            usedBytes,

            usedKB: Number(
                (usedBytes / 1024).toFixed(2)
            ),

            usedMB: Number(
                (usedBytes / (1024 * 1024)).toFixed(3)
            ),

            totalKeys: storage.length,

            estimatedLimitMB:
                STORAGE_CONFIG.estimatedLimitMB,

            warning:
                usedBytes > 3 * 1024 * 1024
        };
    }

    function getStorageStatus() {
        return {
            ...storageStatus,
            usage: getStorageUsage()
        };
    }

    /* =====================================================
       14. DATA VALIDATION
       ===================================================== */

    function validateDatabase(database) {
        if (!isPlainObject(database)) {
            return {
                valid: false,
                errors: [
                    "Database must be an object."
                ]
            };
        }

        const errors = [];

        Object.keys(DEFAULT_DATABASE).forEach(
            function (key) {
                if (
                    !Object.prototype.hasOwnProperty.call(
                        database,
                        key
                    )
                ) {
                    errors.push(
                        "Missing database field: " + key
                    );
                }
            }
        );

        COLLECTION_KEYS.forEach(function (key) {
            if (!Array.isArray(database[key])) {
                errors.push(
                    key + " must be an array."
                );
            }
        });

        if (!isPlainObject(database.settings)) {
            errors.push(
                "Settings must be an object."
            );
        }

        if (!isPlainObject(database.profile)) {
            errors.push(
                "Profile must be an object."
            );
        }

        if (!isPlainObject(database.timer)) {
            errors.push(
                "Timer must be an object."
            );
        }

        if (!isPlainObject(database.analytics)) {
            errors.push(
                "Analytics must be an object."
            );
        } else if (
            !isPlainObject(
                database.analytics.dailyRecords
            )
        ) {
            errors.push(
                "Analytics dailyRecords must be an object."
            );
        }

        if (!isPlainObject(database.metadata)) {
            errors.push(
                "Metadata must be an object."
            );
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /* =====================================================
       15. DATA MIGRATION FOUNDATION
       ===================================================== */

    function getLegacyData(keys = []) {
        ensureStorage();

        if (!Array.isArray(keys)) {
            throw new Error(
                "Legacy keys must be an array."
            );
        }

        const result = {};

        keys.forEach(function (key) {
            try {
                const value =
                    getStorageObject().getItem(key);

                if (value !== null) {
                    result[key] = safeParse(
                        value,
                        value
                    );
                }
            } catch (error) {
                console.warn(
                    "[Focusly Storage] Could not read legacy key:",
                    key
                );
            }
        });

        return result;
    }

    function importLegacyData(mapping = {}) {
        ensureInitialized();

        if (!isPlainObject(mapping)) {
            throw new Error(
                "Legacy mapping must be an object."
            );
        }

        const report = {
            imported: [],
            skipped: [],
            errors: []
        };

        Object.entries(mapping).forEach(
            function ([legacyKey, targetKey]) {
                try {
                    if (
                        !Object.prototype.hasOwnProperty.call(
                            STORAGE_KEYS,
                            targetKey
                        )
                    ) {
                        report.skipped.push({
                            legacyKey,
                            reason: "Unknown target key."
                        });

                        return;
                    }

                    const raw =
                        getStorageObject().getItem(
                            legacyKey
                        );

                    if (raw === null) {
                        report.skipped.push({
                            legacyKey,
                            reason: "Legacy key not found."
                        });

                        return;
                    }

                    const parsed = safeParse(
                        raw,
                        raw
                    );

                    const currentValue = get(targetKey);

                    if (
                        Array.isArray(currentValue) &&
                        Array.isArray(parsed)
                    ) {
                        const existingIds = new Set(
                            currentValue.map(function (item) {
                                return item.id;
                            })
                        );

                        const merged = [
                            ...currentValue
                        ];

                        parsed.forEach(function (item) {
                            if (
                                !isPlainObject(item) ||
                                !item.id ||
                                !existingIds.has(item.id)
                            ) {
                                merged.push(item);
                            }
                        });

                        set(targetKey, merged);

                    } else if (
                        isPlainObject(currentValue) &&
                        isPlainObject(parsed)
                    ) {
                        set(
                            targetKey,
                            mergeDefaults(
                                currentValue,
                                parsed
                            )
                        );

                    } else if (
                        currentValue === null ||
                        currentValue === "" ||
                        (
                            Array.isArray(currentValue) &&
                            currentValue.length === 0
                        )
                    ) {
                        set(targetKey, parsed);

                    } else {
                        report.skipped.push({
                            legacyKey,
                            reason:
                                "Existing target data preserved."
                        });

                        return;
                    }

                    report.imported.push({
                        legacyKey,
                        targetKey
                    });

                } catch (error) {
                    report.errors.push({
                        legacyKey,
                        message: error.message
                    });
                }
            }
        );

        return report;
    }

    /* =====================================================
       16. DATABASE RESET
       ===================================================== */

    function resetDatabase(options = {}) {
        ensureStorage();

        if (options.confirm !== true) {
            throw new Error(
                "Reset requires explicit confirmation."
            );
        }

        const currentDatabase = readDatabase();

        if (currentDatabase) {
            createBackup();
        }

        const freshDatabase =
            clone(DEFAULT_DATABASE);

        freshDatabase.metadata.createdAt =
            getTimestamp();

        freshDatabase.metadata.updatedAt =
            getTimestamp();

        writeDatabase(freshDatabase);

        dispatchStorageEvent(
            "database_reset",
            "database"
        );

        return true;
    }

    /* =====================================================
       17. PUBLIC API
       ===================================================== */

    const FocuslyStorage = {
        version: STORAGE_CONFIG.version,

        keys: clone(STORAGE_KEYS),

        initialize,

        get,
        set,
        update,
        remove,

        getDatabase,

        createId,

        addItem,
        getItem,
        getAllItems,
        updateItem,
        deleteItem,
        findItems,

        getProfile,
        updateProfile,

        getSettings,
        updateSettings,

        saveTimerState,
        getTimerState,
        clearTimerState,
        calculateTimerRemaining,

        saveStudySession,

        getAnalytics,
        getDailyStudyRecord,
        getWeeklyStudyRecords,

        createBackup,
        exportBackup,
        validateBackup,
        restoreBackup,
        importBackupFile,
        getStoredBackups,

        getStorageUsage,
        getStorageStatus,

        validateDatabase,

        getLegacyData,
        importLegacyData,

        resetDatabase
    };

    /* =====================================================
       18. INITIALIZE SAFELY
       ===================================================== */

    try {
        if (storageStatus.available) {
            initialize();
        } else {
            console.warn(
                "[Focusly Storage] LocalStorage unavailable."
            );
        }
    } catch (error) {
        storageStatus.lastError = error.message;

        console.error(
            "[Focusly Storage] Initialization failed:",
            error
        );
    }

    /* =====================================================
       19. EXPOSE API
       ===================================================== */

    window.FocuslyStorage = FocuslyStorage;

})(window, document);