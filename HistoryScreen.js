import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, Platform, StyleSheet } from 'react-native';
// import { useFocusEffect } from '@react-navigation/native'; // Removed: Not using React Navigation
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getSessionIndex, deleteSession } from './StorageUtils';

export default function HistoryScreen({ onResume, onBack }) {
    const [sessions, setSessions] = useState([]);

    // Load sessions when screen is focused or mounted
    const loadSessions = async () => {
        const list = await getSessionIndex();
        setSessions(list);
    };

    useEffect(() => {
        loadSessions();
    }, []);

    const handleDelete = (storageKey) => {
        Alert.alert(
            "Supprimer",
            "Voulez-vous vraiment supprimer cette séance ?",
            [
                { text: "Annuler", style: "cancel" },
                {
                    text: "Supprimer",
                    style: "destructive",
                    onPress: async () => {
                        await deleteSession(storageKey);
                        loadSessions(); // Reload list
                    }
                }
            ]
        );
    };

    const handleResume = (item) => {
        Alert.alert(
            "Reprendre",
            `Voulez-vous reprendre la séance de ${item.classe} (${item.activity || 'APS'}) ?`,
            [
                { text: "Annuler", style: "cancel" },
                {
                    text: "Reprendre",
                    onPress: () => onResume(item.storageKey)
                }
            ]
        );
    };

    return (
        <View style={s.container}>
            {/* HEADER */}
            <LinearGradient
                colors={['#1e293b', '#334155']}
                style={s.header}
            >
                <TouchableOpacity onPress={onBack} style={s.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#fff" />
                </TouchableOpacity>
                <Text style={s.headerTitle}>📜 Historique des Séances</Text>
                <View style={{ width: 40 }} />
            </LinearGradient>

            {/* CONTENT */}
            <ScrollView contentContainerStyle={s.content}>
                {sessions.length === 0 ? (
                    <View style={s.emptyState}>
                        <Ionicons name="file-tray-outline" size={64} color="#cbd5e1" />
                        <Text style={s.emptyText}>Aucune séance enregistrée.</Text>
                        <Text style={s.emptySub}>Vos séances apparaîtront ici.</Text>
                    </View>
                ) : (
                    sessions.map((item) => (
                        <View key={item.storageKey} style={s.card}>
                            <View style={s.cardHeader}>
                                <View>
                                    <Text style={s.cardTitle}>{item.classe}</Text>
                                    <Text style={s.cardDate}>
                                        {new Date(item.updatedAt).toLocaleDateString('fr-FR')} à {new Date(item.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                    </Text>
                                </View>
                                <View style={s.badge}>
                                    <Text style={s.badgeText}>{item.activity || 'APS'}</Text>
                                </View>
                            </View>

                            <View style={s.cardBody}>
                                <Text style={s.infoText}>Mode: {(item.sessionType || 'Normal').toUpperCase()}</Text>
                                <Text style={s.infoText}>Niveau: {item.level || '?'}</Text>
                            </View>

                            <View style={s.actions}>
                                <TouchableOpacity
                                    style={[s.actionBtn, s.resumeBtn]}
                                    onPress={() => handleResume(item)}
                                >
                                    <Ionicons name="play" size={16} color="#fff" />
                                    <Text style={s.btnText}>Reprendre</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[s.actionBtn, s.deleteBtn]}
                                    onPress={() => handleDelete(item.storageKey)}
                                >
                                    <Ionicons name="trash" size={16} color="#ef4444" />
                                    <Text style={[s.btnText, { color: '#ef4444' }]}>Supprimer</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>
        </View>
    );
}

const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f1f5f9' },
    header: {
        paddingTop: Platform.OS === 'ios' ? 50 : 20,
        paddingBottom: 20,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    backBtn: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
    content: { padding: 20, paddingBottom: 50 },

    emptyState: { alignItems: 'center', marginTop: 100, opacity: 0.7 },
    emptyText: { fontSize: 18, fontWeight: 'bold', color: '#64748b', marginTop: 20 },
    emptySub: { fontSize: 14, color: '#94a3b8', marginTop: 8 },

    card: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
        elevation: 2,
        borderWidth: 1, borderColor: '#e2e8f0'
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
    cardTitle: { fontSize: 18, fontWeight: '800', color: '#1e293b' },
    cardDate: { fontSize: 12, color: '#64748b', marginTop: 2 },
    badge: { backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#bfdbfe' },
    badgeText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },

    cardBody: { flexDirection: 'row', gap: 16, marginBottom: 16 },
    infoText: { fontSize: 13, color: '#475569', fontWeight: '500' },

    actions: { flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 12 },
    actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 10, gap: 6 },
    resumeBtn: { backgroundColor: '#3b82f6' },
    deleteBtn: { backgroundColor: '#fee2e2' },
    btnText: { fontSize: 14, fontWeight: '700', color: '#fff' }
});
