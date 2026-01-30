import AsyncStorage from '@react-native-async-storage/async-storage';

// KEYS
const INDEX_KEY = "AMES_SESSION_INDEX";
const ACTIVE_SESSION_KEY = "AMES_ACTIVE_SESSION";

/**
 * Saves a snapshot of the current session.
 * @param {string} sessionId - Unique ID for the session (e.g. "CLASS_DATE_ACTIVITY")
 * @param {object} meta - Metadata (Class, Date, Activity, Level)
 * @param {object} fullState - The full state object to restore (students, match history, etc.)
 */
export async function saveSessionSnapshot(sessionId, meta, fullState) {
    if (!sessionId) return;
    try {
        const storageKey = `SESSION_${sessionId}`;

        // 1. Save Full State
        await AsyncStorage.setItem(storageKey, JSON.stringify({
            meta,
            state: fullState,
            updatedAt: Date.now()
        }));

        // 2. Update Index
        await updateSessionIndex(storageKey, meta);

        // 3. Mark as Active (for auto-resume)
        await AsyncStorage.setItem(ACTIVE_SESSION_KEY, storageKey);

        console.log(`[Storage] Snapshot saved: ${storageKey}`);
    } catch (e) {
        console.error("[Storage] Save failed", e);
    }
}

/**
 * Updates the list of saved sessions.
 */
async function updateSessionIndex(storageKey, meta) {
    try {
        const raw = await AsyncStorage.getItem(INDEX_KEY);
        let index = raw ? JSON.parse(raw) : [];

        // Remove existing entry if any (to update it)
        index = index.filter(i => i.storageKey !== storageKey);

        // Add new entry to top
        index.unshift({
            storageKey,
            ...meta,
            updatedAt: Date.now()
        });

        // Limit history size (e.g. 50 sessions)
        if (index.length > 50) index = index.slice(0, 50);

        await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
    } catch (e) {
        console.error("[Storage] Index update failed", e);
    }
}

/**
 * loads the Session Index (List of history)
 */
export async function getSessionIndex() {
    try {
        const raw = await AsyncStorage.getItem(INDEX_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

/**
 * Loads a specific session state.
 */
export async function loadSessionState(storageKey) {
    try {
        const raw = await AsyncStorage.getItem(storageKey);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

/**
 * Deletes a session.
 */
export async function deleteSession(storageKey) {
    try {
        // Remove data
        await AsyncStorage.removeItem(storageKey);

        // Check if it was active
        const active = await AsyncStorage.getItem(ACTIVE_SESSION_KEY);
        if (active === storageKey) {
            await AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
        }

        // Update Index
        const raw = await AsyncStorage.getItem(INDEX_KEY);
        if (raw) {
            const index = JSON.parse(raw).filter(i => i.storageKey !== storageKey);
            await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
        }
    } catch (e) {
        console.error("[Storage] Delete failed", e);
    }
}

/**
 * Checks if there is an active session to resume.
 */
export async function getActiveSession() {
    try {
        const storageKey = await AsyncStorage.getItem(ACTIVE_SESSION_KEY);
        if (!storageKey) return null;
        return await loadSessionState(storageKey);
    } catch (e) {
        return null;
    }
}

/**
 * Clears the active session flag (e.g. when finishing a session normally).
 */
export async function clearActiveSession() {
    try {
        await AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
    } catch (e) { }
}
