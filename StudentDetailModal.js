
import React, { useState, useEffect } from 'react';
import { View, Text, Modal, TouchableOpacity, TextInput, ScrollView, StyleSheet } from 'react-native';

// Simple calculation helper (copied from NotationModal logic for consistency)
const getIndivNoteDisplay = (lvl, max = 6) => {
    if (lvl === 1) return (max * 0.35).toFixed(2);
    if (lvl === 2) return (max * 0.55).toFixed(2);
    if (lvl === 3) return (max * 0.80).toFixed(2);
    if (lvl === 4) return max.toFixed(2);
    return "0.00";
};

export default function StudentDetailModal({ visible, student, onClose, onSave, aps }) {
    if (!student) return null;

    const [status, setStatus] = useState(student.status || 'present');

    // Notes
    const [level, setLevel] = useState(student.level || 1);
    const [noteColl, setNoteColl] = useState(student.noteColl !== undefined ? String(student.noteColl) : '0');

    const [noteConc, setNoteConc] = useState(student.noteConc !== undefined ? String(student.noteConc) : '');
    const [noteComp, setNoteComp] = useState(student.noteComp !== undefined ? String(student.noteComp) : '');

    // Optional Manual Override for Indiv Note
    const [noteIndivOverride, setNoteIndivOverride] = useState(student.noteIndivOverride !== undefined ? String(student.noteIndivOverride) : '');

    useEffect(() => {
        if (visible && student) {
            setStatus(student.status || 'present');
            setLevel(student.level || null); // Keep explicit null if not set
            setNoteColl(student.noteColl !== undefined ? String(student.noteColl) : '');
            setNoteConc(student.noteConc !== undefined ? String(student.noteConc) : '');
            setNoteComp(student.noteComp !== undefined ? String(student.noteComp) : '');
            setNoteIndivOverride(student.noteIndivOverride !== undefined ? String(student.noteIndivOverride) : '');
        }
    }, [visible, student]);

    const handleSave = () => {
        const payload = {
            ...student,
            status,
            level,
            noteColl: parseFloat(noteColl.replace(',', '.')) || 0,
            noteConc: noteConc === '' ? '' : parseFloat(noteConc.replace(',', '.')),
            noteComp: noteComp === '' ? '' : parseFloat(noteComp.replace(',', '.')),
            noteIndivOverride: noteIndivOverride === '' ? undefined : parseFloat(noteIndivOverride.replace(',', '.')),
        };
        console.log("[StudentDetailModal] Saving:", JSON.stringify(payload));
        onSave(payload);
        onClose();
    };

    const STATUS_OPTIONS = [
        { id: 'present', label: 'Présent', color: '#10b981', bg: '#d1fae5' },
        { id: 'absent', label: 'Absent', color: '#ef4444', bg: '#fee2e2' },
        { id: 'malade', label: 'Malade', color: '#f59e0b', bg: '#fef3c7' },
        { id: 'blesse', label: 'Blessé', color: '#f97316', bg: '#ffedd5' },
        { id: 'dispense', label: 'Dispensé', color: '#64748b', bg: '#f1f5f9' },
    ];

    const LEVELS = [1, 2, 3, 4];

    return (
        <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
            <View style={s.overlay}>
                <View style={s.modalContainer}>

                    {/* Header */}
                    <View style={s.header}>
                        <Text style={s.headerTitle}>Fiche Élève: {student.name || student.eleve || (typeof student === 'string' ? student : "???")}</Text>
                        <TouchableOpacity onPress={onClose} style={s.closeBtn}>
                            <Text style={s.closeText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={s.content}>

                        {/* 1. Statut - COMPACT & VISIBLE */}
                        <View style={[s.card, { padding: 12, marginBottom: 8 }]}>
                            <Text style={[s.sectionTitle, { marginBottom: 6, fontSize: 13 }]}>Statut Participation</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                {STATUS_OPTIONS.map((opt) => (
                                    <TouchableOpacity
                                        key={opt.id}
                                        style={[
                                            s.statusChip,
                                            { paddingVertical: 4, paddingHorizontal: 8 },
                                            status === opt.id && { backgroundColor: opt.color, borderColor: opt.color }
                                        ]}
                                        onPress={() => setStatus(opt.id)}
                                    >
                                        <Text style={[
                                            s.statusText,
                                            status === opt.id ? { color: '#fff', fontSize: 11 } : { color: '#64748b', fontSize: 11 }
                                        ]}>{opt.label}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        {status === 'present' && (
                            <>
                                {/* 2. Connaissances Procédurales - COMPACT */}
                                <View style={[s.card, { padding: 12, marginBottom: 8 }]}>
                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                        <Text style={[s.sectionTitle, { marginBottom: 0 }]}>Procédural (APS: {aps})</Text>
                                    </View>

                                    <View>
                                        <Text style={s.label}>1. Niveau de Maîtrise</Text>
                                        <View style={[s.levelSelector, { marginBottom: 12 }]}>
                                            {LEVELS.map(l => (
                                                <TouchableOpacity
                                                    key={l}
                                                    style={[s.levelBtn, level === l && s.levelBtnActive]}
                                                    onPress={() => {
                                                        setLevel(l);
                                                        setNoteIndivOverride(''); // Clear override to show calculated
                                                    }}
                                                >
                                                    <Text style={[s.levelBtnTxt, level === l && { color: '#fff' }]}>{l}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>

                                        <Text style={s.label}>2. Note Individuelle (Modifiable)</Text>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <TextInput
                                                style={[s.input, {
                                                    borderColor: noteIndivOverride ? '#3b82f6' : '#cbd5e1',
                                                    backgroundColor: noteIndivOverride ? '#eff6ff' : '#fff',
                                                    color: '#1e293b'
                                                }]}
                                                value={noteIndivOverride !== '' ? noteIndivOverride : (level ? getIndivNoteDisplay(level) : '')}
                                                onChangeText={(txt) => {
                                                    setNoteIndivOverride(txt);
                                                    if (txt.length > 0) setLevel(null); // Visual feedback
                                                }}
                                                placeholder="Note / 6"
                                                keyboardType="numeric"
                                            />
                                        </View>
                                    </View>
                                </View>

                                {/* 3. Notes Numériques */}
                                <View style={s.card}>
                                    <Text style={s.sectionTitle}>Notes Complémentaires</Text>
                                    <View style={s.grid}>
                                        <View style={s.col}>
                                            <Text style={s.label}>Collective (/6)</Text>
                                            <TextInput
                                                style={s.input}
                                                value={noteColl}
                                                onChangeText={setNoteColl}
                                                keyboardType="numeric"
                                                placeholder="0-6"
                                            />
                                        </View>
                                        <View style={s.col}>
                                            <Text style={s.label}>Conceptuel (/3)</Text>
                                            <TextInput
                                                style={s.input}
                                                value={noteConc}
                                                onChangeText={setNoteConc}
                                                placeholder="0-3"
                                                keyboardType="numeric"
                                                maxLength={3}
                                            />
                                        </View>
                                        <View style={s.col}>
                                            <Text style={s.label}>Comportement (/3)</Text>
                                            <TextInput
                                                style={s.input}
                                                value={noteComp}
                                                onChangeText={setNoteComp}
                                                placeholder="0-3"
                                                keyboardType="numeric"
                                                maxLength={3}
                                            />
                                        </View>
                                    </View>
                                </View>
                            </>
                        )}

                    </ScrollView>

                    {/* Footer */}
                    <View style={s.footer}>
                        <TouchableOpacity onPress={onClose} style={s.cancelBtn}>
                            <Text style={s.cancelText}>Annuler</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={handleSave} style={s.saveBtn}>
                            <Text style={s.saveText}>ENREGISTRER</Text>
                        </TouchableOpacity>
                    </View>

                </View>
            </View>
        </Modal>
    );
}

// ... (imports)
const s = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalContainer: { width: '90%', maxHeight: '85%', backgroundColor: '#f8fafc', borderRadius: 20, overflow: 'hidden' }, // More premium bg
    header: { padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#e2e8f0' },
    headerTitle: { fontSize: 20, fontWeight: '800', color: '#1e293b' },
    closeBtn: { padding: 8, backgroundColor: '#f1f5f9', borderRadius: 8 },
    closeText: { fontSize: 16, color: '#64748b', fontWeight: 'bold' },
    content: { padding: 20 },

    // Card style for sections
    card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0', shadowColor: "#000", shadowOpacity: 0.03, shadowRadius: 4, elevation: 1 },

    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#334155', marginBottom: 12, marginTop: 4, letterSpacing: 0.5 },
    statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statusChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff' },
    statusText: { fontSize: 14, fontWeight: '600' },

    // Grid for inputs
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
    col: { flex: 1, minWidth: '45%' },

    label: { fontSize: 12, color: '#64748b', marginBottom: 6, fontWeight: '700', textTransform: 'uppercase' },
    levelSelector: { flexDirection: 'row', gap: 6 },
    levelBtn: { flex: 1, height: 44, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
    levelBtnActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
    levelBtnTxt: { fontWeight: 'bold', color: '#334155', fontSize: 16 },

    input: { width: '100%', height: 48, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, textAlign: 'center', fontWeight: 'bold', fontSize: 18, backgroundColor: '#fff', color: '#0f172a' },

    footer: { padding: 20, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#e2e8f0', flexDirection: 'row', gap: 12 },
    cancelBtn: { flex: 1, padding: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' },
    cancelText: { fontWeight: '700', color: '#64748b' },
    saveBtn: { flex: 2, backgroundColor: '#2563eb', borderRadius: 12, padding: 16, alignItems: 'center', justifyContent: 'center', shadowColor: "#2563eb", shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
    saveText: { fontWeight: 'bold', color: '#fff', fontSize: 16 },
});
