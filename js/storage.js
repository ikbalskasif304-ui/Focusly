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
   - Existing data protection

   IMPORTANT:
   No backend, no IndexedDB, no cloud storage.
   ========================================================= */

(function (window) {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
       ===================================================== */

    const STORAGE_CONFIG = {
        prefix: "focusly_",
        databaseKey: "focusly_database",
        backupPrefix: "focusly_backup_",
        version: 1,
        maxBackups: 5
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
            duration: 25 * 60,
            remaining: 25 * 60,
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
            console.error("[Focusly Storage] Invalid JSON:", error);
            return fallback;
        }
    }

    function isStorageAvailable() {
        try {
            const testKey = "__focusly_storage_test__";

            localStorage.setItem(testKey, "1");
            localStorage.removeItem(testKey);

            return true;
        } catch (error) {
            return false;
        }
    }

    function dispatchStorageEvent(action, key) {
        window.dispatchEvent(
            new CustomEvent("focusly:storage-updated", {
                detail: {
                    action,
                    key,
                    timestamp: getTimestamp()
                }
            })
        );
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

        const raw = localStorage.getItem(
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
            throw new Error("Invalid database object.");
        }

        const updatedDatabase = clone(database);

        updatedDatabase.version = STORAGE_CONFIG.version;

        updatedDatabase.metadata =
            updatedDatabase.metadata || {};

        updatedDatabase.metadata.updatedAt = getTimestamp();

        const serialized = JSON.stringify(updatedDatabase);

        try {
            localStorage.setItem(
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
                    "Storage limit reached. Remove unnecessary stored data or export a backup."
                );
            }

            throw error;
        }

        dispatchStorageEvent("database_updated", "database");

        return true;
    }

    /* =====================================================
       5. DATABASE INITIALIZATION
       ===================================================== */

    function initialize() {
        ensureStorage();

        let database = readDatabase();

        if (!database) {
            database = clone(DEFAULT_DATABASE);

            database.metadata.createdAt = getTimestamp();
            database.metadata.updatedAt = getTimestamp();

            writeDatabase(database);
        } else {
            database = mergeDefaults(
                DEFAULT_DATABASE,
                database
            );

            writeDatabase(database);
        }

        storageStatus.initialized = true;

        console.info("[Focusly Storage] Initialized.");

        return true;
    }

    function mergeDefaults(defaults, existing) {
        if (
            !isPlainObject(defaults) ||
            !isPlainObject(existing)
        ) {
            return existing === undefined
                ? clone(defaults)
                : existing;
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

    /* =====================================================
       6. DATABASE ACCESS
       ===================================================== */

    function getDatabase() {
        ensureInitialized();

        return clone(readDatabase());
    }

    function ensureInitialized() {
        ensureStorage();

        if (!storageStatus.initialized) {
            initialize();
        }
    }

    function get(key) {
        ensureInitialized();

        if (!Object.prototype.hasOwnProperty.call(
            STORAGE_KEYS,
            key
        )) {
            throw new Error(
                "Unknown Focusly storage key: " + key
            );
        }

        const database = readDatabase();

        return clone(database[key]);
    }

    function set(key, value) {
        ensureInitialized();

        if (!Object.prototype.hasOwnProperty.call(
            STORAGE_KEYS,
            key
        )) {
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

        if (!Object.prototype.hasOwnProperty.call(
            STORAGE_KEYS,
            key
        )) {
            throw new Error(
                "Unknown Focusly storage key: " + key
            );
        }

        const database = readDatabase();

        database[key] = clone(DEFAULT_DATABASE[key]);

        writeDatabase(database);

        dispatchStorageEvent("remove", key);

        return true;
    }

    /* =====================================================
       7. COLLECTION OPERATIONS
       ===================================================== */

    function validateCollection(collectionName) {
        ensureInitialized();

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

        const index = collection.findIndex(function (item) {
            return item.id === id;
        });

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

        if (updatedCollection.length === collection.length) {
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
            throw new Error("Invalid timer state.");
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
            throw new Error("Invalid timer status.");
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
                Number(timerState?.remaining || 0)
            );
        }

        const endTime = new Date(
            timerState.endAt
        ).getTime();

        if (!Number.isFinite(endTime)) {
            return Math.max(
                0,
                Number(timerState.remaining || 0)
            );
        }

        return Math.max(
            0,
            Math.ceil((endTime - Date.now()) / 1000)
        );
    }

    /* =====================================================
       9. STUDY SESSION MANAGEMENT
       ===================================================== */

    function saveStudySession(session) {
        if (!isPlainObject(session)) {
            throw new Error("Invalid study session.");
        }

        const duration = Number(session.durationMinutes);

        if (
            !Number.isFinite(duration) ||
            duration <= 0
        ) {
            throw new Error(
                "Study session duration must be positive."
            );
        }

        const savedSession = addItem(
            "studySessions",
            {
                ...session,
                durationMinutes: duration,
                completedAt: session.completedAt || getTimestamp()
            }
        );

        updateAnalyticsAfterSession(savedSession);

        return savedSession;
    }

    function updateAnalyticsAfterSession(session) {
        const analytics = get("analytics");

        const minutes = Number(
            session.durationMinutes || 0
        );

        analytics.totalStudyMinutes += minutes;
        analytics.totalSessions += 1;

        const dateKey = new Date(
            session.completedAt || Date.now()
        ).toLocaleDateString("en-CA");

        if (!analytics.dailyRecords[dateKey]) {
            analytics.dailyRecords[dateKey] = {
                studyMinutes: 0,
                sessions: 0
            };
        }

        analytics.dailyRecords[dateKey].studyMinutes += minutes;
        analytics.dailyRecords[dateKey].sessions += 1;

        analytics.lastStudyDate = dateKey;

        set("analytics", analytics);
    }

    /* =====================================================
       10. PROFILE & SETTINGS
       ===================================================== */

    function getProfile() {
        return get("profile");
    }

    function updateProfile(profileChanges) {
        if (!isPlainObject(profileChanges)) {
            throw new Error("Invalid profile data.");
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
            throw new Error("Invalid settings.");
        }

        return set("settings", {
            ...getSettings(),
            ...clone(settingsChanges)
        });
    }

    /* =====================================================
       11. BACKUP MANAGEMENT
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

        const backupString = JSON.stringify(backup);

        const backupKey =
            STORAGE_CONFIG.backupPrefix + Date.now();

        try {
            localStorage.setItem(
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

        return backup;
    }

    function exportBackup() {
        const backup = {
            app: "Focusly",
            type: "focusly_backup",
            version: STORAGE_CONFIG.version,
            createdAt: getTimestamp(),
            data: getDatabase()
        };

        const json = JSON.stringify(backup, null, 2);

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
            throw new Error("Invalid backup file.");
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

        return true;
    }

    function restoreBackup(backup, options = {}) {
        validateBackup(backup);

        const currentDatabase = getDatabase();

        const incomingDatabase = mergeDefaults(
            DEFAULT_DATABASE,
            backup.data
        );

        const restoredDatabase = {
            ...incomingDatabase,
            metadata: {
                ...incomingDatabase.metadata,
                updatedAt: getTimestamp(),
                restoredAt: getTimestamp()
            }
        };

        if (options.merge === true) {
            const mergedDatabase = mergeDefaults(
                currentDatabase,
                restoredDatabase
            );

            writeDatabase(mergedDatabase);
        } else {
            writeDatabase(restoredDatabase);
        }

        dispatchStorageEvent(
            "backup_restored",
            "database"
        );

        return true;
    }

    function importBackupFile(file) {
        return new Promise(function (resolve, reject) {
            if (!file) {
                reject(new Error("No backup file selected."));
                return;
            }

            if (
                file.type &&
                file.type !== "application/json"
            ) {
                reject(
                    new Error("Please select a JSON backup file.")
                );
                return;
            }

            const reader = new FileReader();

            reader.onload = function () {
                try {
                    const backup = JSON.parse(reader.result);

                    validateBackup(backup);

                    resolve(backup);
                } catch (error) {
                    reject(error);
                }
            };

            reader.onerror = function () {
                reject(
                    new Error("Could not read backup file.")
                );
            };

            reader.readAsText(file);
        });
    }

    function cleanupOldBackups() {
        const backupKeys = [];

        for (
            let index = 0;
            index < localStorage.length;
            index++
        ) {
            const key = localStorage.key(index);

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

            localStorage.removeItem(oldKey);
        }
    }

    function getStoredBackups() {
        const backups = [];

        for (
            let index = 0;
            index < localStorage.length;
            index++
        ) {
            const key = localStorage.key(index);

            if (
                key &&
                key.startsWith(
                    STORAGE_CONFIG.backupPrefix
                )
            ) {
                const backup = safeParse(
                    localStorage.getItem(key),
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
            return new Date(b.createdAt) -
                new Date(a.createdAt);
        });
    }

    /* =====================================================
       12. STORAGE MONITORING
       ===================================================== */

    function getStorageUsage() {
        ensureStorage();

        let usedBytes = 0;

        for (
            let index = 0;
            index < localStorage.length;
            index++
        ) {
            const key = localStorage.key(index);

            if (!key) {
                continue;
            }

            const value = localStorage.getItem(key) || "";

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
            totalKeys: localStorage.length,
            estimatedLimitMB: 5,
            warning: usedBytes > 3 * 1024 * 1024
        };
    }

    function getStorageStatus() {
        return {
            ...storageStatus,
            usage: getStorageUsage()
        };
    }

    /* =====================================================
       13. DATA VALIDATION
       ===================================================== */

    function validateDatabase(database) {
        if (!isPlainObject(database)) {
            return {
                valid: false,
                errors: ["Database must be an object."]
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

        const collectionKeys = [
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
            "goals"
        ];

        collectionKeys.forEach(function (key) {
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

        if (!isPlainObject(database.analytics)) {
            errors.push(
                "Analytics must be an object."
            );
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /* =====================================================
       14. DATA MIGRATION FOUNDATION
       ===================================================== */

    function getLegacyData(keys = []) {
        ensureStorage();

        const result = {};

        keys.forEach(function (key) {
            try {
                const value = localStorage.getItem(key);

                if (value !== null) {
                    result[key] = safeParse(value, value);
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

                    const raw = localStorage.getItem(
                        legacyKey
                    );

                    if (raw === null) {
                        report.skipped.push({
                            legacyKey,
                            reason: "Legacy key not found."
                        });

                        return;
                    }

                    const parsed = safeParse(raw, raw);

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
                            reason: "Existing target data preserved."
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
       15. DATABASE RESET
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

        const freshDatabase = clone(DEFAULT_DATABASE);

        freshDatabase.metadata.createdAt =
            getTimestamp();

        freshDatabase.metadata.updatedAt =
            getTimestamp();

        writeDatabase(freshDatabase);

        return true;
    }

    /* =====================================================
       16. PUBLIC API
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
       17. INITIALIZE SAFELY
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
       18. EXPOSE API
       ===================================================== */

    window.FocuslyStorage = FocuslyStorage;

})(window);