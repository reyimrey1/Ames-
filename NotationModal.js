
import React, { useState, useEffect } from 'react';
import { View, Text, Modal, TouchableOpacity, ScrollView, TextInput, StyleSheet, Alert } from 'react-native';
import StudentDetailModal from './StudentDetailModal';

// Barèmes officiels
const SCORING_COEFFS = {
    "TC": { indiv: 6, coll: 6, concept: 3, comp: 5 }, // 20
    "1BAC": { indiv: 6, coll: 7, concept: 3, comp: 4 }, // 20
    "2BAC": { indiv: 7, coll: 7, concept: 3, comp: 3 }, // 20
};

// Map Level 1-4 to Grade (Approx based on max)
const getIndivNote = (level, maxPoints) => {
    // Level 1: ~30%, Level 2: ~50%, Level 3: ~75%, Level 4: 100%
    if (level === 1) return maxPoints * 0.35;
    if (level === 2) return maxPoints * 0.55;
    if (level === 3) return maxPoints * 0.80;
    if (level === 4) return maxPoints;
    return 0;
};

export default function NotationModal({
    visible,
    onClose,
    onConfirm, // (students, examNumber) => void
    students, // List of { id, name, level(1-4), noteColl, noteConc, noteComp, status }
    schoolLevel, // TC, 1BAC, 2BAC
    aps,
    mode // "PDF" or "EXCEL"
}) {
    const [localStudents, setLocalStudents] = useState([]);
    const [examNumber, setExamNumber] = useState(1); // For Excel
    const [step, setStep] = useState(1); // 1: Notation List, 2: Excel Exam Selector (if mode=Excel)

    // Detail Modal
    const [selectedStudent, setSelectedStudent] = useState(null);

    // Load students into local state on open
    useEffect(() => {
        if (visible && students) {
            console.log("NotationModal Open. Students count:", students.length);
            setLocalStudents(JSON.parse(JSON.stringify(students))); // Deep copy
            setStep(1);
        }
    }, [visible, students]);

    const coeffs = SCORING_COEFFS[schoolLevel] || SCORING_COEFFS["TC"];

    const handleUpdateStudent = (updated) => {
        console.log("[NotationModal] handleUpdateStudent called with:", JSON.stringify(updated));
        setLocalStudents(prev => {
            // PRIORITY 1: Index-based matching (Fix for import data with no IDs)
            if (typeof updated._index === 'number' && updated._index >= 0 && updated._index < prev.length) {
                console.log("[NotationModal] Using Index Update for index:", updated._index);
                const next = [...prev];
                // Remove internal _index before saving
                const { _index, ...cleanUpdated } = updated;
                next[updated._index] = cleanUpdated;
                return next;
            }
            console.log("[NotationModal] Warning: No valid _index found, falling back (risky)");

            // PRIORITY 2: Fallback logic (ID/Name)
            return prev.map(s => {
                // Robust matching: ID > Name > Reference
                const sId = s.id;
                const uId = updated.id;

                // Name normalization helper
                const getName = (obj) => (obj.name || obj.eleve || obj.nom || "").trim();

                if (sId && uId && sId === uId) return updated;
                if (getName(s) === getName(updated) && getName(s) !== "") return updated;

                // Fallback for simple strings (unlikely here but possible legacy)
                if (typeof s === 'string' && typeof updated === 'string' && s === updated) return updated;
                // If s is object and updated is string or vice versa, they don't match

                return s;
            });
        });
    };

    const handleQuickEdit = (id, field, value) => {
        // Validation Logic
        if (value !== "") {
            const num = parseFloat(value.replace(',', '.'));
            let max = 0;

            if (field === 'noteConc') max = coeffs.concept; // 3
            if (field === 'noteComp') max = coeffs.comp;    // 5, 4, or 3

            if (max > 0 && num > max) {
                Alert.alert("Valeur Incorrecte", `La note pour ce champ ne peut pas dépasser ${max}.`);
                return; // Block update
            }
        }

        setLocalStudents(prev => prev.map(s => {
            // Comparaison robuste des ID (parfois string, parfois nombre)
            if (String(s.id) === String(id)) {
                return { ...s, [field]: value };
            }
            return s;
        }));
    };

    const finalize = () => {
        if (mode === 'EXCEL') {
            setStep(2); // Ask for exam number
        } else {
            // PDF direct
            onConfirm(localStudents, null);
        }
    };

    // Helper robust text
    const getName = (s) => {
        if (!s) return "Élève Inconnu";
        if (typeof s === 'string') return s;
        return s.name || s.eleve || s.nom || "Élève Sans Nom";
    };

    // Render Item
    const renderStudentRow = (s, index) => {
        const isAbs = s.status && s.status !== 'present';
        // USE OVERRIDE IF PRESENT
        let indivNote = getIndivNote(s.level || 1, coeffs.indiv);
        if (s.noteIndivOverride !== undefined) {
            indivNote = Number(s.noteIndivOverride);
        }

        // Display Name: Robust
        const displayName = getName(s);
        const uniqueKey = s.id ? String(s.id) : String(index);

        return (
            <TouchableOpacity
                key={uniqueKey}
                style={[styles.row, isAbs && styles.rowAbs]}
                onPress={() => setSelectedStudent({ ...s, _index: index })}
            >
                <View style={{ flex: 1.5 }}>
                    <Text style={styles.name}>{displayName}</Text>
                    {!isAbs && (
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                            <Text style={styles.badge}>Indiv: {indivNote.toFixed(2)}/{coeffs.indiv}</Text>
                            <Text style={styles.badgeBlue}>Coll: {s.noteColl !== undefined ? Number(s.noteColl).toFixed(2) : '-'}/{coeffs.coll}</Text>
                        </View>
                    )}
                    {isAbs && <Text style={styles.absText}>{String(s.status || "").toUpperCase()}</Text>}
                </View>

                {!isAbs ? (
                    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>CONC (/{coeffs.concept})</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType='numeric'
                                placeholder='0'
                                placeholderTextColor="#cbd5e1"
                                value={s.noteConc !== undefined && s.noteConc !== '' ? String(s.noteConc) : ''}
                                onChangeText={(t) => handleQuickEdit(s.id, 'noteConc', t)}
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>COMP (/{coeffs.comp})</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType='numeric'
                                placeholder='0'
                                placeholderTextColor="#cbd5e1"
                                value={s.noteComp !== undefined && s.noteComp !== '' ? String(s.noteComp) : ''}
                                onChangeText={(t) => handleQuickEdit(s.id, 'noteComp', t)}
                            />
                        </View>
                    </View>
                ) : (
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 10, color: '#ef4444' }}>Cliquez pour modifier</Text>
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>

            {/* STEP 1: NOTATION LIST */}
            {step === 1 && (
                <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
                    <View style={styles.header}>
                        <TouchableOpacity onPress={onClose} style={styles.backBtn}>
                            <Text style={styles.backText}>◀ Retour</Text>
                        </TouchableOpacity>
                        <View style={{ alignItems: 'center' }}>
                            <Text style={styles.title}>Notation Finale</Text>
                            <Text style={styles.subtitle}>{schoolLevel} • {aps} • {mode === 'EXCEL' ? 'Vers Excel' : 'Vers PDF'}</Text>
                        </View>
                        <View style={{ width: 60 }} />
                    </View>

                    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 100 }}>
                        {localStudents.map(renderStudentRow)}
                    </ScrollView>

                    <View style={styles.footer}>
                        <TouchableOpacity activeOpacity={0.8} style={styles.finishBtn} onPress={finalize}>
                            <Text style={styles.finishText}>TERMINER ✅</Text>
                        </TouchableOpacity>
                    </View>

                    {selectedStudent && (
                        <StudentDetailModal
                            visible={!!selectedStudent}
                            student={selectedStudent}
                            aps={aps}
                            onClose={() => setSelectedStudent(null)}
                            onSave={handleUpdateStudent}
                        />
                    )}
                </View>
            )}

            {/* STEP 2: EXCEL EXAM CHOICE */}
            {step === 2 && (
                <View style={styles.overlay}>
                    <View style={styles.dialog}>
                        <Text style={styles.dialogTitle}>Exportation Excel</Text>
                        <Text style={{ marginBottom: 20, color: '#666', textAlign: 'center' }}>Choisissez le numéro du contrôle pour l'entête :</Text>

                        {[1, 2, 3].map(n => (
                            <TouchableOpacity
                                key={n}
                                style={styles.choiceBtn}
                                onPress={() => onConfirm(localStudents, n)}
                            >
                                <Text style={styles.choiceText}>Contrôle N° {n}</Text>
                            </TouchableOpacity>
                        ))}

                        <TouchableOpacity onPress={() => setStep(1)} style={{ marginTop: 10, padding: 10 }}>
                            <Text style={{ color: '#999' }}>Annuler</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </Modal>
    );
}

const styles = StyleSheet.create({
    header: { padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#e2e8f0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    backBtn: { padding: 8, backgroundColor: '#f1f5f9', borderRadius: 8 },
    backText: { color: '#334155', fontWeight: 'bold' },
    title: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
    subtitle: { fontSize: 12, color: '#64748b', fontWeight: '600' },

    row: { flexDirection: 'row', backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 8, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
    rowAbs: { backgroundColor: '#fef2f2', borderColor: '#fee2e2' },
    name: { fontWeight: 'bold', fontSize: 15, color: '#0f172a', marginBottom: 4 },
    badge: { fontSize: 10, color: '#059669', backgroundColor: '#d1fae5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, fontWeight: 'bold', overflow: 'hidden' },
    badgeBlue: { fontSize: 10, color: '#2563eb', backgroundColor: '#dbeafe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, fontWeight: 'bold', overflow: 'hidden' },
    absText: { color: '#ef4444', fontWeight: 'bold', fontSize: 12 },

    inputGroup: { alignItems: 'center' },
    label: { fontSize: 9, color: '#94a3b8', marginBottom: 2, fontWeight: 'bold' },
    input: { width: 50, height: 40, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, textAlign: 'center', fontSize: 16, fontWeight: 'bold', backgroundColor: '#f8fafc' },

    footer: { padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#e2e8f0' },
    finishBtn: { backgroundColor: '#10b981', padding: 16, borderRadius: 12, alignItems: 'center' },
    finishText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    dialog: { width: '80%', backgroundColor: '#fff', borderRadius: 16, padding: 24, alignItems: 'center' },
    dialogTitle: { fontSize: 20, fontWeight: 'bold', color: '#2563eb', marginBottom: 16 },
    choiceBtn: { width: '100%', padding: 16, borderWidth: 1, borderColor: '#d1fae5', backgroundColor: '#f0fdf4', borderRadius: 12, marginBottom: 10, alignItems: 'center' },
    choiceText: { color: '#15803d', fontWeight: 'bold', fontSize: 16 }
});
