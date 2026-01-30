
// App.js — AMES (Massar import + fixes UI + clean student parsing)
// ✅ Keeps: PDF / DOCX / Analyse didactique / Multi-match
// ✅ Adds: Import Massar Excel list, choose student from modal, team table + non-played table in PDF Analyse
// Notes: requires `expo-document-picker` and `xlsx` (SheetJS). If not installed:
//   npx expo install expo-document-picker
//   npm i xlsx

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  Modal,
  FlatList,
  Animated,
  LogBox, // Added LogBox
  BackHandler, // MISSION 2: SECURITY
  Image,
} from "react-native";
import { MaterialCommunityIcons } from '@expo/vector-icons'; // MISSION 2: UI ICONS
import { LinearGradient } from 'expo-linear-gradient'; // MISSION 4: MODERN UI

// Suppress known warnings for cleaner UX
LogBox.ignoreLogs(['[expo-av]', 'Expo AV has been deprecated']);
import { SafeAreaView } from "react-native-safe-area-context";

import * as Print from "expo-print";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as ScreenOrientation from "expo-screen-orientation";
import DateTimePicker from "@react-native-community/datetimepicker";

import * as DocumentPicker from "expo-document-picker";
import * as XLSX from "xlsx";
import AsyncStorage from '@react-native-async-storage/async-storage'; // MISSION 3: AUTOSAVE

import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  WidthType,
  HeadingLevel,
} from "docx";
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { SCHOOL_LEVELS_DATA, APS_DATA } from './PedagogicalData';
import { exportDidacticPDF as generateDidacticPDF } from './PdfDiagnostique';
// IMPORT MISSION 2
import { exportSommativePDF as generateSommativePDF } from './PdfSommatif';
import { exportSommativeExcel } from './ExcelSommatif';
import { exportDOCX as generateDOCX } from './DocxExporter';
import NotationModal from './NotationModal';
import HistoryScreen from './HistoryScreen';
import { saveSessionSnapshot, getActiveSession, clearActiveSession } from './StorageUtils';

// ================== UTILITAIRES SIMPLES =================== */
const mkStats = () => ({ TT: 0, TR: 0, EPB: 0, BP: 0, score: 0 });
const d2 = (x) => (isFinite(x) ? Number(x).toFixed(2) : "0.00");
const pct = (num, den) => (den ? (num / den) * 100 : 0);

// MISSION 2: CALCULATE TEAM NOTE (40% Cons, 30% Prog, 30% Eff) -> Note / maxPoints
// MISSION 2: CALCULATE TEAM NOTE (Pedagogical Logic)
// Scale: TC (Base 2, Max 6), 1BAC (Base 2, Max 7), 2BAC (Base 3, Max 7)
const calculateTeamNote = (stats, level = "TC") => {
  if (!stats || !stats.EPB) {
    // Minimum social note if no play? Or 0?
    // User said "Ne jamais attribuer une note nulle".
    // Let's give the base note.
    if (level === "2BAC") return "3.00";
    return "2.00";
  }

  const cons = (stats.EPB - stats.BP) / stats.EPB; // Conservation (0-1)
  const prog = stats.TT / stats.EPB;               // Progression (0-1)
  const effic = stats.TT > 0 ? stats.TR / stats.TT : 0; // Efficiency (0-1)

  // Weighted Index
  const globalIndex = (cons * 0.4) + (prog * 0.3) + (effic * 0.3);

  let note = 0;
  let max = 7;


  // Pedagogical "Logic" Calibration 2026
  // Target: Indice 0.78 = Note Max.
  // Balances "Accessibility" (Medium is OK) and "Excellence" (Expert is rewarded).
  if (level === "TC") {
    // Note = 2 + (Index * 5.12) -> Max 6 at 0.78
    note = 2 + (globalIndex * 5.12);
    max = 6;
  } else if (level === "1BAC") {
    // Note = 2 + (Index * 6.41) -> Max 7 at 0.78
    note = 2 + (globalIndex * 6.41);
    max = 7;
  } else if (level === "2BAC") {
    // Note = 3 + (Index * 5.12) -> Max 7 at 0.78
    note = 3 + (globalIndex * 5.12);
    max = 7;
  } else {
    // Fallback
    note = 2 + (globalIndex * 6.41);
  }

  // Cap at max (Pedagogical tolerance: strict cap)
  return Math.min(Math.max(note, 0), max).toFixed(2);
};
const sanitizeName = (str, fallback) =>
  (str && str.trim() ? str.trim() : fallback)
    .replace(/\s+/g, "_")
    .replace(/[^\w\-]+/g, "");

const uniq = (arr) => Array.from(new Set(arr));

const normalizeStudent = (s) => {
  const name = s?.name || s || "";
  return String(name)
    .replace(/\s+/g, " ")
    .trim();
};

// ================== DONNÉES PÉDAGOGIQUES (APS) ==================
// Robust key normalization for lookups
const normalizeKey = (s) => String(s || "").replace(/\s+/g, ' ').trim();

const getStudentName = (s) => {
  if (!s) return "";
  if (typeof s === 'string') return s;
  return s.name || (s.nom ? `${s.nom} ${s.prenom || ''}`.trim() : "") || s.eleve || s.nom || "";
};

// Coefficients officiels
const SCORING_COEFFS = {
  "TC": { indiv: 6, coll: 6, concept: 3, comp: 5 }, // 20
  "1BAC": { indiv: 6, coll: 7, concept: 3, comp: 4 }, // 20
  "2BAC": { indiv: 7, coll: 7, concept: 3, comp: 3 }, // 20
};

const APS_CRITERIA = {
  Football: {
    1: {
      title: "Niveau 1 : Débutant (La Grappe)",
      profile: "Joueur centré sur le ballon. Vision Tunnel.",
      observation: {
        PB: ["Conduite de balle tête baissée", "Frappe du pointu 'au hasard'", "Perd le ballon au contact"],
        NPB: ["Spectateur passif (Marche)", "Suit le ballon (Grappe)", "Peur du contact"],
        Collectif: ["Anarchie autour du ballon", "Kick and Rush (Dégagement)", "Pas de largeur"],
        Reglement: ["Faute de main reflexe", "Ignore le hors-jeu", "Ne connait pas son poste"]
      },
      interpretation: "L'élève ne dissocie pas le regard du ballon. Il ne peut pas prendre d'information.",
      remediation: ["Conduite de balle (Slalom)", "Jeux réduits", "Passes dans les portes"]
    },
    2: {
      title: "Niveau 2 : Débrouillé (Le Couloir)",
      profile: "Joueur séquentiel. Dribbleur ou Dégageur.",
      observation: {
        PB: ["Joue 'tout droit' (Couloir)", "Passe 'Panique' si bloqué", "Contrôle difficile en mouvement"],
        NPB: ["Appelle le ballon à l'arrêt", "Se cache derrière l'adversaire", "Gêne le porteur"],
        Collectif: ["Somme d'actions individuelles", "Jeu vertical", "Peu de renversement"],
        Reglement: ["Fautes maladroites", "Contestation", "Touches fausses"]
      },
      interpretation: "L'élève voit le but mais ignore ses partenaires. Il joue seul.",
      remediation: ["Jeu dans les couloirs latéraux", "Surnombre offensif", "Contrôle orienté"]
    },
    3: {
      title: "Niveau 3 : Confirmé (Jeu Placé)",
      profile: "Joueur intentionnel. Appui/Soutien.",
      observation: {
        PB: ["Lève la tête (Prise d'info)", "Contrôle orienté", "Choix Passe/Dribble pertinent"],
        NPB: ["Propose des solutions (Intervalle)", "Appel contre-appel", "Repli défensif"],
        Collectif: ["Construction collective", "Utilisation de la largeur", "Circulation"],
        Reglement: ["Respect des postes", "Fair-play", "Arbitrage"]
      },
      interpretation: "Le joueur construit l'action avec les autres.",
      remediation: ["Centres et reprises", "Combinaisons", "Défense de zone"]
    },
    4: {
      title: "Niveau 4 : Expert (La Stratégie)",
      profile: "L'élève 'lit' le jeu. Adaptation.",
      observation: {
        PB: ["Maîtrise technique totale (Feintes, Jeu long)", "Finition lucide devant le but", "Gestion des temps forts/faibles"],
        NPB: ["Appels dans le dos (Profondeur)", "Fausses pistes et permutations", "Lecture du dispositif adverse"],
        Collectif: ["Attaque placée et Rupture", "Adaptation tactique à l'adversaire", "Gestion du score"],
        Reglement: ["Fair-play exemplaire", "Gestion du chrono", "Arbitrage autonome et incontesté"]
      },
      interpretation: "Automatismes collectifs. Capacité d'analyse immédiate et de réponse technique efficiente.",
      remediation: ["Systèmes de jeu complexes", "Travail spécifique par poste", "Gestion mentale de la compétition", "Coaching"]
    }
  },
  Handball: {
    1: {
      title: "Niveau 1 : Débutant (Le jeu en Grappe)",
      profile: "Joueur centré sur le ballon. Transporteur.",
      observation: {
        PB: ["Vision tunnel (Regarde le ballon)", "Dribble excessif ou arrêt pour passer", "Perd la balle sous pression (Arrachage)"],
        NPB: ["Suit le ballon (Effet grappe)", "Reste derrière le porteur", "Spectateur passif"],
        Collectif: ["Masse informe autour du ballon", "Aucune progression organisée vers la cible", "Défense de poursuite"],
        Reglement: ["Reprise de dribble fréquente (Double Dribble)", "Violations du Marcher (Piétine avec la balle)", "Ne respecte pas la Zone (Entre dans les 6m)"]
      },
      interpretation: "L'élève ne gère pas le couple Moteur/Information. Le ballon est le seul centre d'intérêt (Aimant).",
      remediation: ["Se décentrer du ballon", "Jouer vers l'avant (Cible)", "Limiter le dribble (Progression en passes)", "Écarter le jeu"]
    },
    2: {
      title: "Niveau 2 : Débrouillé (Le jeu Individuel)",
      profile: "Joueur séquentiel. Action unique (Tireur ou Passeur).",
      observation: {
        PB: ["Fonce tout droit (Couloir direct)", "Passe 'débarras' quand bloqué", "Tir à l'arrêt ou mal équilibré"],
        NPB: ["Reste trop près du porteur (Gêne)", "Appels de balle tardifs", "Demande la balle à l'arrêt"],
        Collectif: ["Somme d'actions individuelles", "Jeu rapide mais brouillon", "Défense en ligne (Mur)"],
        Reglement: ["Marché au départ en dribble", "Faute offensive (Passage en force)", "Mauvaise remise en jeu"]
      },
      interpretation: "L'élève commence à dissocier les rôles mais manque de coordination. La prise d'info est tardive.",
      remediation: ["Jeu en largeur (Occuper les ailes)", "Passe et Va (Donner et redemander)", "Dissocier le regard du ballon", "Tir en mouvement"]
    },
    3: {
      title: "Niveau 3 : Initié (Le jeu Collectif)",
      profile: "Joueur intentionnel. Recherche du partenaire.",
      observation: {
        PB: ["Prend l'info avant de recevoir", "Jeu en mouvement (Pas de dribble inutile)", "Fixe l'adversaire pour donner"],
        NPB: ["S'écarte pour libérer l'espace (Intervalle)", "Propose des solutions (Appels croisés)", "Enchaîne les tâches (Passer-Courir)"],
        Collectif: ["Montée de balle rapide", "Défense étagée (0-6 / 1-5)", "Respect des postes (Ailier/Arrière/Pivot)"],
        Reglement: ["Respecte globalement le Marché (3 pas)", "Défend sans commettre de fautes grossières", "Respecte la distance sur jet franc"]
      },
      interpretation: "L'élève construit une action collective. Il utilise l'espace et les autres pour marquer.",
      remediation: ["Jeu à l'opposé (Renversement)", "Croisés et blocs simples", "Continuité du jeu (Rythme)", "Relation Passeur-Réceptionneur"]
    },
    4: {
      title: "Niveau 4 : Expert (Le jeu Stratégique)",
      profile: "Joueur stratège. Lecture et adaptation.",
      observation: {
        PB: ["Double/Triple action (Feintes, Tirs variés)", "Exploitation tactique des fautes", "Prise de décision instantanée"],
        NPB: ["Création d'espaces (Blocs, Ecrans)", "Combinaisons tactiques (Rentrée d'ailier, Yugo)", "Permutations de postes"],
        Collectif: ["Attaque placée sur défense organisée", "Gestion du temps et du score", "Créativité tactique"],
        Reglement: ["Utilisation stratégique de la faute", "Arbitrage autonome et fluide", "Connaissance fine (Passage en force, Avantage)"]
      },
      interpretation: "L'élève maîtrise le code commun et s'adapte au rapport de force. Il anticipe le jeu.",
      remediation: ["Systèmes de jeu complexes", "Spécialisation par poste", "Gestion mentale et physique", "Arbitrage autonome"]
    }
  },
  Handball: {
    1: {
      title: "Niveau 1 : Débutant (La Grappe)",
      profile: "Joueur centré sur le ballon. Affectif.",
      observation: {
        PB: ["Réceptionne avec difficulté", "Pousse la balle vers le but (pas de tir)", "Perd souvent le ballon (Fautes de main)"],
        NPB: ["Spectateur passif", "Suit la grappe", "Peur du contact"],
        Collectif: ["Jeu en grappe autour du ballon", "Pas de progression vers la cible", "Jeu à l'arrêt"],
        Reglement: ["Marché fréquent", "Zone (pénètre dans les 6m)", "Reprise de dribble"]
      },
      interpretation: "L'élève est centré sur la maitrise de l'objet. Il ne perçoit pas le jeu.",
      remediation: ["Jeux de manipulation", "Passes sans opposition", "Accepter le contact du sol/ballon"]
    },
    2: {
      title: "Niveau 2 : Débrouillé (Grappe Atténuée)",
      profile: "Joueur séquentiel. Action pour soi.",
      observation: {
        PB: ["Contrôle à l'arrêt", "Passes imprécises en mouvement", "Tir souvent lointain"],
        NPB: ["Gêne le porteur", "Défense individuelle stricte", "Ne se démarque pas"],
        Collectif: ["La grappe se déplace", "Jeu direct (Vertical)", "Peu d'échanges"],
        Reglement: ["Contact rugueux", "Problème d'empiétement", "Faute de pied"]
      },
      interpretation: "L'élève commence à avancer vers la cible mais ignore ses partenaires.",
      remediation: ["Passe et va", "Occupation de la largeur", "Jeu en surnombre"]
    },
    3: {
      title: "Niveau 3 : Initié (Jeu Aéré)",
      profile: "Joueur intentionnel. Collectif.",
      observation: {
        PB: ["Passe précise en mouvement", "Tir en suspension (début)", "Jeu en lecture"],
        NPB: ["Jeu sans ballon (Se démarque)", "Protège sa zone / Intercepte", "Aide le porteur"],
        Collectif: ["Jeu sur tout le terrain", "Occupation rationnelle", "Contre-attaque simple"],
        Reglement: ["Faute tactique", "Respect des 3 pas", "Défense correcte"]
      },
      interpretation: "Le joueur joue avec les autres pour battre l'adversaire.",
      remediation: ["Attaque placée", "Blocs et écrans", "Tirs spécifiques"]
    },
    4: {
      title: "Niveau 4 : Expert (Maitrise)",
      profile: "Joueur créatif et lucide.",
      observation: {
        PB: ["Maitrise totale (Feintes, tirs)", "Création d'incertitude", "Vision périphérique"],
        NPB: ["Anticipation permanente", "Organisation défensive", "Leader de jeu"],
        Collectif: ["Stratégies complexes", "Adaptation à l'adversaire", "Fluidité"],
        Reglement: ["Exploitation du règlement", "Arbitrage"]
      },
      interpretation: "Expertise dans la lecture et la réalisation.",
      remediation: ["Perfectionnement tactique", "Gestion de match"]
    }
  },
  Basketball: {
    1: {
      title: "Niveau 1 : Débutant (Le jeu en Grappe)",
      profile: "Joueur centré sur le ballon (Objet émotionnel).",
      observation: {
        PB: ["Regarde le ballon (Vision tunnel)", "Fait des passes pour se débarrasser", "Arrêt nécessaire pour agir"],
        NPB: ["Spectateur passif", "Suit le ballon (Grappe)", "Immobile après la passe"],
        Collectif: ["Groupement autour du ballon", "Pas de circulation", "Espace de jeu réduit"]
      },
      interpretation: "L'élève est bloqué par la gestion motrice du ballon. Il ne peut pas prendre d'information. Le ballon est un 'aimant'.",
      remediation: ["Se décentrer du ballon (Lever la tête)", "Passer vers l'avant (Jeu en appui)", "Réduire le nombre de dribbles", "Occuper l'espace (Largeur/Profondeur)"]
    },
    2: {
      title: "Niveau 2 : Débrouillé (Le jeu Individuel)",
      profile: "Joueur séquentiel. Dribbleur ou Passeur (pas les deux).",
      observation: {
        PB: ["Dribbleur dominant (oublie le partenaire)", "Passe seulement si bloqué", "Tir en position défavorable"],
        NPB: ["Appel de balle tardif ou mal synchronisé", "Reste proche du porteur (gêne)"],
        Collectif: ["Jeu direct (Couloir)", "Somme d'actions individuelles", "Défense naïve sur le porteur seul"]
      },
      interpretation: "Le joueur commence à voir le jeu mais reste centré sur son action propre. Méconnaissance des principes d'entraide.",
      remediation: ["Jouer en surnombre (2 contre 1)", "Intégrer le partenaire proche (Passe et va)", "Jeu vers les cibles", "Défense : Se placer entre homme et panier"]
    },
    3: {
      title: "Niveau 3 : Initié (Le jeu Collectif Rapide)",
      profile: "Joueur intentionnel. Projet collectif simple.",
      observation: {
        PB: ["Regard décentré (Espace proche & lointain)", "Peut jouer à l'opposé", "Choix pertinent Passe/Dribble/Tir"],
        NPB: ["Crée des espaces libres", "Appels dans la course", "Protège sa cible (Rebond)"],
        Collectif: ["Contre-attaque organisée", "Conservation sur attaque placée", "Défense organisée (Aide)"]
      },
      interpretation: "L'élève comprend la nécessité de l'autre pour gagner. Transition rapide Attaque/Défense.",
      remediation: ["Jeu à l'opposé (Renversement)", "Valoriser la passe rapide et le jeu sans ballon", "Défense : Aider le partenaire battu", "Occupation rationnelle des 3 couloirs"]
    },
    4: {
      title: "Niveau 4 : Expert (Le jeu Stratégique)",
      profile: "Joueur créateur. Gestion du rapport de force.",
      observation: {
        PB: ["Double menace / Triple menace", "Utilise les écrans", "Gestion du temps (24s / Fin de match)"],
        NPB: ["Pose des écrans (Direct/Indirect)", "Fixe la défense pour libérer un partenaire"],
        Collectif: ["Attaque placée complexe (Systèmes)", "Défense de Zone ou H-H agressive", "Adaptation à l'adversaire"]
      },
      interpretation: "Automatismes collectifs acquis. Capacité à lire et exploiter les faiblesses adverses en temps réel.",
      remediation: ["Systèmes de jeu (Pick'n'Roll, Isolation)", "Gestion émotionnelle du score", "Spécialisation des postes (Intérieur/Meneur/Ailier)", "Créativité tactique"]
    }
  }
};

// Helper pour compatibilité ancienne version (si besoin)
const getCriteriaList = (aps, level) => {
  const data = APS_CRITERIA[aps]?.[level];
  if (!data) return [];
  // Fusionne tout pour l'affichage simple
  if (data.criteria) return data.criteria; // Fallback anicien format
  return [
    ...data.observation.PB,
    ...data.observation.NPB,
    ...data.observation.Collectif
  ];
};

function LevelHelpModal({ visible, onClose, aps, level }) {
  if (!visible || !aps || !level) return null;
  const data = APS_CRITERIA[aps]?.[level] || {};

  // Utilisation de la structure riche ou fallback
  const sections = data.observation ? [
    { title: "Porteur de balle 🏀", items: data.observation.PB },
    { title: "Non Porteur 🏃", items: data.observation.NPB },
    { title: "Jeu Collectif 🤝", items: data.observation.Collectif },
    { title: "Règlement 📜", items: data.observation.Reglement },
    { title: "💡 Remédiation", items: data.remediation, highlight: true }
  ] : [
    { title: "Critères", items: data.criteria || [] }
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
        <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 0, elevation: 5, maxHeight: '80%' }}>

          <View style={{ padding: 20, borderBottomWidth: 1, borderColor: '#f3f4f6', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#3b82f6', textTransform: 'uppercase' }}>{aps} - Niveau {level}</Text>
              <Text style={{ fontSize: 18, fontWeight: '800', color: '#1f2937' }}>{data.title}</Text>
              {data.profile && <Text style={{ fontSize: 13, color: '#6b7280', marginTop: 4, fontStyle: 'italic' }}>"{data.profile}"</Text>}
            </View>
            <TouchableOpacity onPress={onClose}><Text style={{ fontSize: 24, padding: 4 }}>✕</Text></TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 20 }}>
            {sections.map((sec, idx) => (
              <View key={idx} style={{ marginBottom: 20 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: sec.highlight ? '#d97706' : '#111827', marginBottom: 8 }}>{sec.title}</Text>
                {sec.items?.map((c, i) => (
                  <View key={i} style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
                    <Text style={{ fontSize: 14, color: sec.highlight ? '#d97706' : '#9ca3af' }}>•</Text>
                    <Text style={{ fontSize: 14, color: '#4b5563', flex: 1 }}>{c}</Text>
                  </View>
                ))}
              </View>
            ))}
            {data.interpretation && (
              <View style={{ backgroundColor: '#eff6ff', padding: 12, borderRadius: 8, marginBottom: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e40af', marginBottom: 2 }}>DONNÉE DIDACTIQUE</Text>
                <Text style={{ fontSize: 13, color: '#1e3a8a', fontStyle: 'italic' }}>{data.interpretation}</Text>
              </View>
            )}
          </ScrollView>


        </View>
      </View>
    </Modal>
  );
}


const extractClassFromFilename = (name) => {
  // Example: export_notesCC_2BACSPF-3_0026.xlsx  -> 2BACSPF-3
  const base = String(name || "");
  const m = base.match(/export_notesCC_([^_]+)_/i);
  if (m && m[1]) return m[1];
  // fallback: remove extension and take middle part
  const noExt = base.replace(/\.(xlsx|xls)$/i, "");
  const parts = noExt.split("_");
  // try second part
  return parts.length >= 3 ? parts[2] : parts[0] || "";
};

/* =================== PDF 1 : Observation simple =================== */
const buildReportHtml = ({
  classe,
  date,
  mmss,
  rows,
  totals,
  niv1,
  niv2,
  niv3,
  teamDetails = [],
}) => {
  const row = (cells, isFoot) =>
    `<tr style="${isFoot ? "font-weight:700;background:#f8fafc" : ""}">
      ${cells
      .map(
        (c) =>
          `<td style="padding:6px;border:1px solid #e2e8f0;">${c}</td>`
      )
      .join("")}
    </tr>`;

  const body = rows
    .map((r) =>
      row([
        r.equipe,
        r.EPB,
        r.BP,
        r.TT,
        r.TR,
        d2(r.cons),
        d2(r.prog),
        d2(r.effic),
      ])
    )
    .join("");

  const teamTable =
    teamDetails && teamDetails.length
      ? `
      <h3>Composition des équipes</h3>
      <table>
        <thead>
          <tr>
            <th>Équipe</th><th>Joueurs</th>
          </tr>
        </thead>
        <tbody>
          ${teamDetails
        .map((t) =>
          row(
            [t.equipe, t.joueurs && t.joueurs.trim() ? t.joueurs : "—"],
            false
          )
        )
        .join("")}
        </tbody>
      </table>
    `
      : "";

  return `<!doctype html><html><head>
    <meta charset="utf-8" />
    <style>
      body{font-family:-apple-system,Roboto,Arial,sans-serif;padding:16px}
      h1{font-size:18px;margin:0 0 12px}
      table{border-collapse:collapse;width:100%}
      th{background:#f1f5f9}
      th,td{border:1px solid #e2e8f0;padding:6px;font-size:12px;text-align:left}
    </style>
  </head><body>
    <h1>Observation de Match — ${classe || "Classe"} — ${schoolLevel || "Niv"} — ${date || "Date"} — ${mmss}</h1>
    <table>
      <thead>
        <tr>
          <th>Équipe</th><th>EPB</th><th>BP</th><th>TT</th><th>TR</th>
          <th>BP/EPB %</th><th>TT/EPB %</th><th>TR/TT %</th>
        </tr>
      </thead>
      <tbody>
        ${body}
        ${row(
    [
      "TOTAL",
      totals.EPB,
      totals.BP,
      totals.TT,
      totals.TR,
      d2(totals.cons),
      d2(totals.prog),
      d2(totals.effic),
    ],
    true
  )}
      </tbody>
    </table>

    ${teamTable}

    <h3>Observations</h3>
    <p><b>N1:</b> ${niv1 || "—"}</p>
    <p><b>N2:</b> ${niv2 || "—"}</p>
    <p><b>N3:</b> ${niv3 || "—"}</p>
  </body></html>`;
};

/* =================== Analyse didactique auto =================== */
const buildDidacticAnalysisFromStats = ({ rows, totals, niv1, niv2, niv3 }) => {
  const cons = isFinite(totals.cons) ? totals.cons : 0;
  const prog = isFinite(totals.prog) ? totals.prog : 0;
  const effic = isFinite(totals.effic) ? totals.effic : 0;

  const qualifConservation = (value) => {
    if (value >= 70)
      return {
        niveau: "faible",
        desc: "les élèves perdent très souvent le ballon (passes imprécises, réceptions manquées, violations du règlement…).",
      };
    if (value >= 55)
      return {
        niveau: "moyen",
        desc: "la fréquence des balles perdues reste importante, même si certaines séquences sont mieux maîtrisées.",
      };
    return {
      niveau: "satisfaisant",
      desc: "le ballon est globalement bien conservé, les pertes restent limitées.",
    };
  };

  const qualifProgression = (value) => {
    if (value >= 40)
      return {
        niveau: "bon",
        desc: "le groupe transforme régulièrement la conservation de balle en situations offensives proches de la cible.",
      };
    if (value >= 25)
      return {
        niveau: "moyen",
        desc: "la progression vers la cible est irrégulière : certaines séquences aboutissent à des tirs, d’autres restent bloquées loin de la zone de marque.",
      };
    return {
      niveau: "faible",
      desc: "le groupe progresse peu vers la cible, la balle circule difficilement vers l’avant.",
    };
  };

  const qualifEfficacite = (value) => {
    if (value >= 40)
      return {
        niveau: "bon",
        desc: "les tirs sont globalement efficaces : la plupart des situations offensives sont valorisées par des réussites.",
      };
    if (value >= 25)
      return {
        niveau: "moyen",
        desc: "l’efficacité au tir est irrégulière : alternance de réussites et d’échecs.",
      };
    return {
      niveau: "faible",
      desc: "de nombreuses occasions sont manquées : problème d’adresse, de choix de tir ou de conditions de réalisation.",
    };
  };

  const qc = qualifConservation(cons);
  const qp = qualifProgression(prog);
  const qe = qualifEfficacite(effic);

  const syntheseConservation = `La moyenne du groupe en conservation du ballon (BP/EPB) est de ${d2(
    cons
  )} %. Ce résultat traduit un niveau ${qc.niveau} : ${qc.desc}`;

  const syntheseProgression = `La moyenne du groupe en progression vers la cible (TT/EPB) est de ${d2(
    prog
  )} %. Le niveau est ${qp.niveau} : ${qp.desc}`;

  const syntheseEfficacite = `L’efficacité à la finalisation (TR/TT) est de ${d2(
    effic
  )} %. Le niveau est ${qe.niveau} : ${qe.desc}`;

  const analyseCollective = `Globalement, le groupe présente un profil ${qc.niveau} en conservation, ${qp.niveau} en progression et ${qe.niveau} en efficacité à la finalisation. Ces résultats donnent une première image du niveau collectif et permettent de cibler les priorités pour le prochain cycle d'apprentissage.`;

  const analyseEquipes = rows.map((r) => {
    const qce = qualifConservation(r.cons || 0);
    const qpe = qualifProgression(r.prog || 0);
    const qee = qualifEfficacite(r.effic || 0);

    return {
      equipe: r.equipe,
      texte: `Conservation ${qce.niveau} (${d2(
        r.cons
      )} %), progression ${qpe.niveau} (${d2(
        r.prog
      )} %) et efficacité ${qee.niveau} (${d2(r.effic)} %).`,
    };
  });

  let analyseQualitative =
    "Sur le plan qualitatif, l'observation met en évidence des différences entre les élèves dans la gestion du ballon, l'occupation de l'espace et la coopération.";

  if (niv1 || niv2 || niv3) {
    analyseQualitative += "\n\n";
    if (niv1) analyseQualitative += `• N1 : ${niv1}\n`;
    if (niv2) analyseQualitative += `• N2 : ${niv2}\n`;
    if (niv3) analyseQualitative += `• N3 : ${niv3}\n`;
  }

  const problemes = [];
  if (cons >= 55)
    problemes.push(
      "Fréquence importante de balles perdues (passes imprécises, réceptions manquées, violations du règlement)."
    );
  if (prog < 30)
    problemes.push(
      "Difficulté à transformer la conservation du ballon en progression vers la cible (jeu en grappe, peu de démarquages, peu de solutions)."
    );
  if (effic < 30)
    problemes.push(
      "Faible efficacité à la finalisation : nombreuses occasions manquées, adresse insuffisante ou choix de tir peu pertinents."
    );
  if (!problemes.length)
    problemes.push(
      "Niveau globalement satisfaisant, mais des ajustements restent nécessaires pour stabiliser les réussites."
    );

  const remediations = [];
  if (cons >= 55) {
    remediations.push(
      "Situations axées sur les passes/réceptions en mouvement, avec contraintes simples (limiter les pertes, valoriser les séquences sans perte)."
    );
    remediations.push(
      "Renforcer la maîtrise du règlement (marcher, reprise de dribble, contacts...) pour réduire les pertes sur violation."
    );
  }
  if (prog < 30) {
    remediations.push(
      "Jeux réduits favorisant le démarquage, l'utilisation de l'espace libre et l'offre de solutions au porteur."
    );
    remediations.push(
      "Repères simples de progression (zones à atteindre, relais, changements de côté...)."
    );
  }
  if (effic < 30) {
    remediations.push(
      "Ateliers de finalisation variés (tir proche, tir en course, tir après passe) avec ou sans opposition."
    );
    remediations.push(
      "Travailler la qualité du tir : équilibre, orientation, trajectoire, choix du moment et distance."
    );
  }
  if (!remediations.length)
    remediations.push(
      "Maintenir des situations de jeu collectif avec exigence sur la coopération et la prise d'information."
    );

  return {
    syntheseConservation,
    syntheseProgression,
    syntheseEfficacite,
    analyseCollective,
    analyseEquipes,
    analyseQualitative,
    problemes,
    remediations,
  };
};

/* =================== PDF 2 : Rapport didactique + joueurs + non-joueurs =================== */
const buildDidacticReportHtml2 = ({
  classe,
  date,
  mmss,
  rows,
  totals,
  syntheseConservation,
  syntheseProgression,
  syntheseEfficacite,
  analyseCollective,
  analyseEquipes,
  analyseQualitative,
  problemes,
  remediations,
  teamDetails = [],
  nonPlayed = [],
}) => {
  const classeLabel = classe || "Classe";
  const dateLabel = date || "Date";
  const dureeLabel = mmss || "00:00";

  const rowsHtml = rows
    .map(
      (r) => `
    <tr>
      <td>${r.equipe}</td>
      <td>${r.EPB}</td>
      <td>${r.BP}</td>
      <td>${r.TT}</td>
      <td>${r.TR}</td>
      <td>${d2(r.cons)}</td>
      <td>${d2(r.prog)}</td>
      <td>${d2(r.effic)}</td>
    </tr>`
    )
    .join("");

  const equipesHtml = analyseEquipes
    .map((a) => `<li><strong>${a.equipe}</strong> : ${a.texte}</li>`)
    .join("");

  const problemesHtml = problemes.map((p) => `<li>${p}</li>`).join("");
  const remediationsHtml = remediations.map((r) => `<li>${r}</li>`).join("");

  const safeCons = Math.max(0, Math.min(100, totals.cons || 0));
  const safeProg = Math.max(0, Math.min(100, totals.prog || 0));
  const safeEffic = Math.max(0, Math.min(100, totals.effic || 0));

  const teamRows = (teamDetails || [])
    .map(
      (t) => `
      <tr>
        <td style="text-align:left">${t.equipe}</td>
        <td style="text-align:left">${t.joueurs || "—"}</td>
      </tr>`
    )
    .join("");

  const nonPlayedRows = (nonPlayed || [])
    .map(
      (n) => `
      <tr>
        <td style="text-align:left">${n}</td>
        <td style="text-align:left"> </td>
      </tr>`
    )
    .join("");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, Roboto, Arial, sans-serif; padding: 24px; color: #111827; font-size: 14px; line-height: 1.5; }
    h1, h2, h3 { color: #111827; margin-bottom: 4px; }
    h1 { font-size: 22px; }
    h2 { font-size: 18px; margin-top: 16px; }
    h3 { font-size: 16px; margin-top: 12px; }
    .subtitle { color: #4b5563; margin-bottom: 12px; }
    .meta { font-size: 13px; color: #4b5563; margin-bottom: 16px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #e5f2ff; color: #1d4ed8; font-size: 12px; margin-right: 6px; }
    table { border-collapse: collapse; width: 100%; margin: 8px 0 16px; }
    th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: center; font-size: 12px; }
    th { background: #f3f4f6; font-weight: 600; }
    .section { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: #f9fafb; }
    .section.alt { background: #fdf2f8; }
    .section.green { background: #ecfdf5; }
    .graph { margin-top: 8px; }
    .bar-label { font-size: 12px; color: #4b5563; margin-bottom: 2px; }
    .bar-track { width: 100%; background: #e5e7eb; border-radius: 999px; height: 8px; overflow: hidden; margin-bottom: 6px; }
    .bar-fill { height: 100%; border-radius: 999px; background: #2563eb; }
    .page-break { page-break-before: always; }
    ul { padding-left: 18px; }
  </style>
</head>
<body>
  <h1>Analyse des résultats et traitement didactique</h1>
  <div class="subtitle">Situation de jeu collectif avec ballon</div>
  <div class="meta">
    <span class="badge">${classeLabel}</span>
    <span class="badge">${dateLabel}</span>
    <span class="badge">Temps observé : ${dureeLabel}</span>
  </div>

  <h2>1. Contexte de l'évaluation</h2>
  <div class="section">
    <p>Analyse réalisée à partir d'une situation de jeu collectif avec ballon : conservation, progression vers la cible et efficacité à la finalisation.</p>
  </div>

  <h2>2. Indicateurs quantitatifs</h2>
  <table>
    <thead>
      <tr>
        <th>Équipe</th><th>EPB</th><th>BP</th><th>TT</th><th>TR</th>
        <th>BP/EPB %</th><th>TT/EPB %</th><th>TR/TT %</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr>
        <th>Moyenne / Total</th>
        <th>${totals.EPB}</th><th>${totals.BP}</th><th>${totals.TT}</th><th>${totals.TR}</th>
        <th>${d2(totals.cons)}</th><th>${d2(totals.prog)}</th><th>${d2(totals.effic)}</th>
      </tr>
    </tbody>
  </table>

  <div class="page-break"></div>

  <h2>3. Analyse synthétique des résultats</h2>
  <div class="section">
    <h3>3.1 Conservation du ballon</h3><p>${syntheseConservation}</p>
    <h3>3.2 Progression vers la cible</h3><p>${syntheseProgression}</p>
    <h3>3.3 Efficacité à la finalisation</h3><p>${syntheseEfficacite}</p>

    <div class="graph">
      <div class="bar-label">Conservation (BP/EPB)</div>
      <div class="bar-track"><div class="bar-fill" style="width:${safeCons}%"></div></div>
      <div class="bar-label">Progression (TT/EPB)</div>
      <div class="bar-track"><div class="bar-fill" style="width:${safeProg}%"></div></div>
      <div class="bar-label">Efficacité (TR/TT)</div>
      <div class="bar-track"><div class="bar-fill" style="width:${safeEffic}%"></div></div>
    </div>
  </div>

  <div class="section alt">
    <h3>3.4 Lecture globale</h3>
    <p>${analyseCollective}</p>
  </div>

  <div class="page-break"></div>

  <h2>4. Profil des équipes et analyse qualitative</h2>
  <div class="section">
    <h3>4.1 Profil des équipes</h3>
    <ul>${equipesHtml}</ul>
    <h3>4.2 Analyse qualitative (comportements de jeu)</h3>
    <p>${analyseQualitative}</p>
  </div>

  <div class="page-break"></div>

  <h2>5. Problèmes identifiés et traitement didactique</h2>
  <div class="section">
    <h3>5.1 Problèmes identifiés</h3>
    <ul>${problemesHtml}</ul>
    <h3>5.2 Orientations pour le traitement didactique</h3>
    <ul>${remediationsHtml}</ul>
  </div>

  <div class="page-break"></div>

  <h2>6. Composition des équipes (mémoire)</h2>
  <div class="section">
    <table>
      <thead><tr><th style="text-align:left">Équipe</th><th style="text-align:left">Joueurs</th></tr></thead>
      <tbody>${teamRows || "<tr><td colspan='2'>—</td></tr>"}</tbody>
    </table>
  </div>

  <h2>7. Élèves n'ayant pas participé</h2>
  <div class="section">
    <table>
      <thead><tr><th style="text-align:left">Élève</th><th style="text-align:left">Remarque</th></tr></thead>
      <tbody>
        ${nonPlayedRows ||
    "<tr><td colspan='2' style='text-align:left'>—</td></tr>"
    }
      </tbody>
    </table>
  </div>

  <div class="section green">
    <h3>Conclusion</h3>
    <p>Cette analyse met en évidence le niveau actuel du groupe et les axes de travail pour améliorer la maîtrise du ballon, la coopération et l'efficacité collective.</p>
  </div>
</body>
</html>`;
};

/* =================== Small UI components =================== */
const PlayerInput = React.memo(
  ({ player, index, onPressPick, onUpdate, onRemove, s, manualAllowed }) => (
    <View style={s.playerRow}>

      {manualAllowed ? (
        // ✍️ كتابة يدوية إذا لا توجد لائحة
        <TextInput
          style={[s.input, { flex: 1, marginBottom: 0, textAlign: "right" }]}
          value={getStudentName(player)}
          onChangeText={(txt) => onUpdate(index, txt)} // Manual likely stays string for now unless we update it
          placeholder={`Nom joueur ${index + 1}`}
          placeholderTextColor="#9ca3af"
        />
      ) : (
        // 📋 اختيار من اللائحة
        <TouchableOpacity
          style={[s.input, { flex: 1, marginBottom: 0, justifyContent: "center" }]}
          onPress={() => onPressPick(index)}
          activeOpacity={0.85}
        >
          <Text
            style={{
              color: player ? "#111827" : "#9ca3af",
              fontSize: 15,
              textAlign: "right",
            }}
          >
            {getStudentName(player) || `Choisir Joueur ${index + 1}`}
          </Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity onPress={() => onRemove(index)} style={s.removeBtn}>
        <Text style={s.removeTxt}>✕</Text>
      </TouchableOpacity>
    </View>
  )
);

/* =================== Smart Components =================== */

const MultiSelectModal = ({
  visible,
  onClose,
  students,
  alreadySelected,
  onConfirm,
  color,
  onAddStudent, // New prop
}) => {
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState(""); // Manual entry state
  const [selected, setSelected] = useState(new Set());

  // Filter available students
  const available = useMemo(() => {
    const q = search.toLowerCase();
    return students.filter(
      (s) =>
        !alreadySelected.has(normalizeStudent(s)) &&
        getStudentName(s).toLowerCase().includes(q)
    );
  }, [students, search, alreadySelected]);

  const toggle = (s) => {
    const next = new Set(selected);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    setSelected(next);
  };

  const handleManualAdd = () => {
    if (!newName.trim()) return;
    if (onAddStudent) {
      const newStudent = onAddStudent(newName.trim());
      // Auto-select the newly added student
      // Note: newStudent object reference might differ from what returns in 'students' prop next render,
      // but if we normalize by ID or Name in Toggle/Render, it works.
      // Our 'selected' set stores objects. Detailed check relies on object reference usually in Set.
      // BETTER: The parent updates 'students'. We wait for re-render?
      // No, for immediate feedback we want it selected.
      // Let's assume onAddStudent returns the EXACT object that will be added.
      toggle(newStudent);
      setNewName("");
      setSearch(""); // Clear search to show context or maybe filter by new name?
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>

        {/* Modern Header */}
        <View style={{ padding: 20, backgroundColor: "#fff", borderBottomWidth: 1, borderColor: "#e2e8f0", shadowColor: "#000", shadowOpacity: 0.02, shadowRadius: 4, elevation: 2 }}>
          <Text style={{ fontSize: 22, fontWeight: "800", marginBottom: 16, textAlign: "center", color: "#1e293b" }}>
            Sélection Rapide
          </Text>

          {/* Search Bar */}
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: "#f1f5f9", borderRadius: 12, paddingHorizontal: 12, marginBottom: 12 }}>
            <MaterialCommunityIcons name="magnify" size={24} color="#94a3b8" />
            <TextInput
              style={{
                flex: 1,
                padding: 12,
                fontSize: 16,
                fontWeight: "500",
                color: "#334155"
              }}
              placeholder="Chercher un élève..."
              placeholderTextColor="#94a3b8"
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <MaterialCommunityIcons name="close-circle" size={20} color="#cbd5e1" />
              </TouchableOpacity>
            )}
          </View>

          {/* Manual Add Section */}
          {onAddStudent && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={{
                  flex: 1,
                  backgroundColor: "#fff",
                  borderWidth: 1,
                  borderColor: "#cbd5e1",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 15,
                  color: "#334155"
                }}
                placeholder="Nouveau joueur (Nom Prénom)..."
                placeholderTextColor="#9ca3af"
                value={newName}
                onChangeText={setNewName}
              />
              <TouchableOpacity
                onPress={handleManualAdd}
                style={{
                  backgroundColor: newName.trim() ? color : "#e2e8f0",
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                  alignItems: 'center'
                }}
                disabled={!newName.trim()}
              >
                <Text style={{ fontWeight: "700", color: newName.trim() ? "#fff" : "#94a3b8" }}>Ajouter</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <FlatList
          data={available}
          keyExtractor={(item) => item.id || item.name || item}
          contentContainerStyle={{ padding: 16, paddingBottom: 180 }}
          numColumns={2} // Grid layout
          columnWrapperStyle={{ gap: 12 }}
          renderItem={({ item }) => {
            const isSelected = selected.has(item);
            return (
              <TouchableOpacity
                onPress={() => toggle(item)}
                activeOpacity={0.7}
                style={{
                  flex: 1,
                  backgroundColor: isSelected ? "#fff" : "#fff",
                  borderRadius: 16,
                  paddingVertical: 16,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: isSelected ? 2 : 1,
                  borderColor: isSelected ? color : "#e2e8f0",
                  shadowColor: isSelected ? color : "#000",
                  shadowOpacity: isSelected ? 0.15 : 0.02,
                  shadowRadius: isSelected ? 8 : 4,
                  elevation: isSelected ? 4 : 1,
                  marginBottom: 12
                }}
              >
                <Text
                  style={{
                    fontWeight: isSelected ? "700" : "600",
                    color: isSelected ? color : "#475569",
                    textAlign: "center",
                    fontSize: 15
                  }}
                >
                  {getStudentName(item)}
                </Text>

                {/* Badge Overlay */}
                {isSelected && (
                  <View style={{ position: "absolute", top: -8, right: -8 }}>
                    <Image
                      source={require('./assets/asset_badge.png')}
                      style={{ width: 28, height: 28 }}
                      resizeMode="contain"
                    />
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />

        {/* Floating Footer */}
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 30, backgroundColor: "rgba(255,255,255,0.9)", borderTopWidth: 1, borderColor: "#e2e8f0" }}>
          <TouchableOpacity
            onPress={() => {
              onConfirm(Array.from(selected));
              setSelected(new Set());
              onClose();
            }}
            style={{
              shadowColor: color,
              shadowOpacity: 0.3,
              shadowRadius: 10,
              elevation: 5
            }}
            disabled={selected.size === 0}
          >
            <LinearGradient
              colors={selected.size > 0 ? [color, color] : ["#94a3b8", "#cbd5e1"]} // Single color gradient or gray
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={{ paddingVertical: 16, borderRadius: 16, alignItems: "center" }}
            >
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 18 }}>
                {selected.size > 0 ? `Ajouter ${selected.size} joueurs` : "Sélectionnez des joueurs"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onClose}
            style={{ marginTop: 12, alignItems: "center" }}
          >
            <Text style={{ color: "#64748b", fontWeight: "600", fontSize: 15 }}>Annuler</Text>
          </TouchableOpacity>
        </View>

      </View>
    </Modal >
  );
};

const TeamEditor = React.memo(
  ({
    side,
    team,
    onAddList,
    onRemove,
    onUpdateName,
    manualAllowed,
    s,
    color, // Theme color
  }) => (
    <View style={[s.teamCard, { borderTopColor: color, borderTopWidth: 4 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
        <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: color, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>{side}</Text>
        </View>
        <TextInput
          style={{ flex: 1, fontSize: 20, fontWeight: '700', color: '#1e293b' }}
          value={team.name}
          onChangeText={onUpdateName}
          placeholder="Nom de l'équipe"
          placeholderTextColor="#94a3b8"
        />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(team.players || []).map((p, i) => (
          <View key={i} style={{
            backgroundColor: '#f1f5f9',
            borderRadius: 20,
            paddingVertical: 6,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#e2e8f0'
          }}>
            <Text style={{ fontWeight: '600', color: '#334155', marginRight: 6 }}>{getStudentName(p)}</Text>
            <TouchableOpacity onPress={() => onRemove(i)} hitSlop={10}>
              <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>✕</Text>
            </TouchableOpacity>
          </View>
        ))}

        <TouchableOpacity
          onPress={onAddList}
          style={{
            backgroundColor: color + '15', // Light transparent bg
            borderRadius: 20,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderWidth: 1,
            borderColor: color,
            borderStyle: 'dashed'
          }}
        >
          <Text style={{ color: color, fontWeight: '700' }}>+ Ajouter</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
);

/* =================== App =================== */
// --- MODAL NON-EVALUATED STUDENTS ---
const NonEvaluatedModal = ({ visible, students, onConfirm, onClose }) => {
  const [reasons, setReasons] = useState({});

  useEffect(() => {
    if (visible && students) {
      const initialReasons = {};
      students.forEach(s => {
        const name = getStudentName(s); // Standardized name
        const key = normalizeKey(name); // Normalized Key for map
        if (name && s.status && s.status !== 'present') {
          // capitalize first letter for display matching if needed, or mapped
          // The options are 'Absent', 'Dispensé' etc. status is lowercase.
          const map = {
            'absent': 'Absent', 'Absent': 'Absent',
            'dispensé': 'Dispensé', 'Dispensé': 'Dispensé',
            'dispense': 'Dispensé',
            'blessé': 'Blessé', 'Blessé': 'Blessé',
            'blesse': 'Blessé',
            'malade': 'Malade', 'Malade': 'Malade',
            'autre': 'Autre', 'Autre': 'Autre'
          };
          const statusKey = (s.status || "").toString();
          initialReasons[key] = map[statusKey] || map[statusKey.toLowerCase()] || 'Autre';
        }
      });
      setReasons(initialReasons);
    }
  }, [visible, students]);

  const handleReason = (name, r) => {
    const key = normalizeKey(name);
    setReasons(prev => {
      const next = { ...prev };
      if (next[key] === r) delete next[key]; // Toggle off
      else next[key] = r;
      return next;
    });
  };

  const getReasonStyle = (name, r) => {
    const key = normalizeKey(name);
    return {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: reasons[key] === r ? (r === 'Absent' ? '#fca5a5' : '#93c5fd') : '#e5e7eb',
      backgroundColor: reasons[key] === r ? (r === 'Absent' ? '#fef2f2' : '#eff6ff') : '#fff',
    };
  };

  const getReasonText = (name, r) => {
    const key = normalizeKey(name);
    return {
      fontSize: 10,
      fontWeight: reasons[key] === r ? 'bold' : 'normal',
      color: reasons[key] === r ? (r === 'Absent' ? '#991b1b' : '#1e40af') : '#4b5563'
    };
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" }}>
        <View style={{ width: "90%", maxHeight: "80%", backgroundColor: "white", borderRadius: 12, padding: 20 }}>
          <Text style={{ fontSize: 18, fontWeight: "bold", marginBottom: 8, color: "#1e3a8a" }}>Gestion des élèves non participés</Text>
          <Text style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
            Cochez les élèves absents, malades ou dispensés. Validez pour passer à la notation.
          </Text>

          <ScrollView style={{ marginBottom: 16 }}>
            {students.map((s, i) => {
              const name = getStudentName(s); // Standardized display & key
              return (
                <View key={i} style={{ marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' }}>
                  <Text style={{ fontWeight: "bold", fontSize: 14, marginBottom: 6 }}>{name}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                    {['Absent', 'Dispensé', 'Blessé', 'Malade', 'Autre'].map(r => (
                      <TouchableOpacity key={r} onPress={() => handleReason(name, r)} style={getReasonStyle(name, r)}>
                        <Text style={getReasonText(name, r)}>{r}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn text="Annuler" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
            <Btn
              text="Valider & Continuer"
              onPress={() => {
                // Validation: Check if all listed students have a reason
                const missing = students.some(s => {
                  const name = getStudentName(s);
                  const key = normalizeKey(name);
                  return !reasons[key];
                });

                if (missing) {
                  Alert.alert(
                    "Validation requise",
                    "Veuillez sélectionner une cause pour chaque élève de cette liste."
                  );
                  return;
                }
                onConfirm(reasons);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default function App() {
  /* =================== AUTOSAVE RESTORE LOGIC =================== */
  React.useEffect(() => {
    const restoreSession = async () => {
      try {
        const saved = await AsyncStorage.getItem("AMES_SESSION_V2");
        if (saved) {
          const data = JSON.parse(saved);
          Alert.alert(
            "Session trouvée",
            `Session précédente détectée (${data.date || "?"} - ${data.classe || "?"}). Voulez-vous restaurer ?`,
            [
              { text: "Annuler", style: "cancel", onPress: () => AsyncStorage.removeItem("AMES_SESSION_V2") },
              {
                text: "Restaurer",
                onPress: () => {
                  // Core Data
                  if (data.classe) setClasse(data.classe);
                  if (data.date) setDate(data.date);
                  if (data.students) setStudents(data.students);
                  if (data.schoolLevel) setSchoolLevel(data.schoolLevel);
                  if (data.aps) setAps(data.aps);

                  // Match Progress
                  if (data.step) setStep(data.step);
                  if (data.matchHistory) setMatchHistory(data.matchHistory);
                  if (data.matchIndex !== undefined) setMatchIndex(data.matchIndex);

                  // Import Metadata
                  if (data.imported) {
                    setImported(true);
                    setImportSourceName(data.importSourceName || "");
                  }

                  // Match State (Current)
                  if (data.teamLeft) setTeamLeft(data.teamLeft);
                  if (data.teamRight) setTeamRight(data.teamRight);
                  if (data.L) setL(data.L);
                  if (data.R) setR(data.R);
                  if (data.pos) setPos(data.pos);
                  if (data.mm) setElapsedMs(data.mm || 0);

                  // Ratings
                  if (data.individualRatings) setIndividualRatings(data.individualRatings);

                  Alert.alert("Succès", "Données restaurées.");
                }
              }
            ]
          );
        }
      } catch (e) {
        console.warn("Restore error", e);
      }
    };
    restoreSession();
  }, []);
  /* =================== SECURITY: BLOCK BACK BUTTON =================== */
  React.useEffect(() => {
    const onBackPress = () => {
      // Allow if setup (default exit) or handle custom logic
      if (step === 'setup') return false;

      Alert.alert(
        "Attention",
        "Vous ne pouvez pas quitter l'application via le bouton 'Retour' pour éviter de perdre des données. Utilisez les boutons de l'interface.",
        [{ text: "OK" }]
      );
      return true; // Prevent default behavior (exit)
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [step]);

  // STATE
  const [step, setStep] = useState("setup");
  const [classe, setClasse] = useState("");
  const [date, setDate] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false); // Date picker visibility
  const [aps, setAps] = useState("Basketball");
  const [schoolLevel, setSchoolLevel] = useState("");
  const [module, setModule] = useState(""); // Managed internally based on level

  // NON-EVALUATED MODAL STATE
  const [nonEvalModalVisible, setNonEvalModalVisible] = useState(false);
  const [studentsWithoutEval, setStudentsWithoutEval] = useState([]);

  // MISSION 2: NOTATION MODAL STATE
  const [notationModalVisible, setNotationModalVisible] = useState(false);
  const [exportMode, setExportMode] = useState('PDF'); // 'PDF' or 'EXCEL'

  // ... (Keep existing state like teamLeft, matchHistory, etc.) ...
  const [profName, setProfName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [individualRatings, setIndividualRatings] = useState({}); // { "Student_Name": 2, ... }
  const [ratingModal, setRatingModal] = useState({ visible: false, teamName: "", players: [] });

  const updateRating = (studentName, level) => {
    setIndividualRatings(prev => ({ ...prev, [studentName]: level }));
  };

  const [teamLeft, setTeamLeft] = useState({ name: "", players: [] });
  const [teamRight, setTeamRight] = useState({ name: "", players: [] });

  const alphabetTeams = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchHistory, setMatchHistory] = useState([]);

  // ✅ Students who already played in previous matches (for this class/session)
  const playedNames = useMemo(() => {
    const names = [];
    (matchHistory || []).forEach((m) => {
      if (Array.isArray(m?.leftPlayers)) names.push(...m.leftPlayers);
      if (Array.isArray(m?.rightPlayers)) names.push(...m.rightPlayers);
    });
    return new Set(names.map(normalizeStudent).filter(Boolean));
  }, [matchHistory]);


  const { leftLetter, rightLetter } = useMemo(() => {
    const base = matchIndex * 2;
    const left = alphabetTeams[base] || "A";
    const right = alphabetTeams[base + 1] || "B";
    return { leftLetter: left, rightLetter: right };
  }, [matchIndex, alphabetTeams]);

  // Massar state (Restored)
  const [students, setStudents] = useState([]);
  const [imported, setImported] = useState(false);
  const [importSourceName, setImportSourceName] = useState("");

  // PDF Config State (Fix for crash)
  const [tempPdfConfig, setTempPdfConfig] = useState({});

  // match stats
  const [L, setL] = useState(mkStats());
  const [R, setR] = useState(mkStats());
  const [pos, setPos] = useState("L");
  const [reprisePending, setReprisePending] = useState(false);
  const [repriseTeam, setRepriseTeam] = useState("R");

  // chrono
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  /* =================== AUTOSAVE TRIGGER =================== */
  React.useEffect(() => {
    const saveSession = async () => {
      if (step === 'setup' && !classe) return; // Don't save empty setup

      const payload = {
        step, classe, date, students, schoolLevel, aps,
        matchHistory, matchIndex, imported, importSourceName,
        teamLeft, teamRight, L, R, pos, mm: elapsedMs,
        individualRatings,
        timestamp: Date.now()
      };

      try {
        await AsyncStorage.setItem("AMES_SESSION_V2", JSON.stringify(payload));
      } catch (e) { console.warn("Save error", e); }
    };

    // Save on key changes (throttled by effect dependencies)
    const t = setTimeout(saveSession, 1500);
    return () => clearTimeout(t);
  }, [step, classe, date, students, schoolLevel, aps, matchHistory, matchIndex, imported, teamLeft, teamRight, L, R, pos, individualRatings]);
  const tickRef = useRef(null);

  // undo / redo
  const undo = useRef([]);
  const redo = useRef([]);

  // observations
  const [niv1, setNiv1] = useState("");
  const [niv2, setNiv2] = useState("");
  const [niv3, setNiv3] = useState("");

  /* =================== AUTOSAVE TRIGGER =================== */

  // MultiSelect State
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerTargetSide, setPickerTargetSide] = useState(null); // 'L' or 'R'

  // PDF Config Modal State
  const [pdfConfigVisible, setPdfConfigVisible] = useState(false);

  // MISSION 3: RESUME & AUTOSAVE
  useEffect(() => {
    const checkResume = async () => {
      const active = await getActiveSession();
      if (active) {
        Alert.alert(
          "Séance précédente",
          `Une séance non terminée a été détectée (${active.meta.classe} - ${active.meta.activity}). Voulez-vous la reprendre ?`,
          [
            { text: "Non, nouvelle séance", style: "cancel", onPress: () => clearActiveSession() },
            {
              text: "Oui, reprendre",
              onPress: () => restoreSession(active)
            }
          ]
        );
      }
    };
    // Delay check slightly to let app hydrate
    setTimeout(checkResume, 1000);
  }, []);

  // AUTO-SAVE HOOK
  useEffect(() => {
    if (step === 'match' || step === 'summary') {
      const saveToStorage = async () => {
        const meta = { classe, date, activity: aps, level: schoolLevel };
        const fullState = {
          step, classe, date, aps, schoolLevel, module,
          students, matchHistory,
          // Save Match State
          matchIndex, teamLeft, teamRight,
          L, R, pos, elapsedMs, running,
          niv1, niv2, niv3
        };
        const sessionId = `${classe}_${date}_${aps}`;
        await saveSessionSnapshot(sessionId, meta, fullState);
      };

      const timer = setTimeout(saveToStorage, 2000); // Debounce 2s
      return () => clearTimeout(timer);
    }
  }, [step, matchHistory, L, R, elapsedMs, students]);

  const restoreSession = (data) => {
    if (!data || !data.state) return;
    const s = data.state;

    // Restore Valid State
    setClasse(s.classe || "");
    setDate(s.date || "");
    setAps(s.aps || "");
    setSchoolLevel(s.schoolLevel || "");
    setStudents(s.students || []);
    setMatchHistory(s.matchHistory || []);

    // Match Context
    setMatchIndex(s.matchIndex || 0);
    setTeamLeft(s.teamLeft || { name: "", players: [] });
    setTeamRight(s.teamRight || { name: "", players: [] });
    setL(s.L || mkStats());
    setR(s.R || mkStats());
    setPos(s.pos || "L");
    setElapsedMs(s.elapsedMs || 0);
    setRunning(false);
    setNiv1(s.niv1 || "");
    setNiv2(s.niv2 || "");
    setNiv3(s.niv3 || "");

    setStep(s.step || "setup");
  };

  const availableStudents = useMemo(() => students || [], [students]);

  // All selected students (Left + Right + Played) to exclude
  const alreadySelected = useMemo(() => {
    const set = new Set();
    // Add current players
    teamLeft.players.forEach(p => set.add(normalizeStudent(p)));
    teamRight.players.forEach(p => set.add(normalizeStudent(p)));
    // Add played (exclude from future matches)
    playedNames.forEach(n => set.add(n));
    return set;
  }, [teamLeft.players, teamRight.players, playedNames]);

  const openPickerFor = (side) => {
    setPickerTargetSide(side);
    setPickerVisible(true);
  };

  const handleBulkAdd = (newNames) => {
    if (pickerTargetSide === 'L') {
      setTeamLeft(p => ({ ...p, players: [...p.players, ...newNames] }));
    } else {
      setTeamRight(p => ({ ...p, players: [...p.players, ...newNames] }));
    }
  };

  const handleManualAddStudent = (name) => {
    const newId = String(Date.now());
    const newStudent = { id: newId, name };
    setStudents(prev => [...prev, newStudent]);
    return newStudent;
  };

  // ... (Keep rest of logic)
  // IMPORTANT: Keep styles and other components
  // ...


  // default date
  useEffect(() => {
    if (!date) setDate(new Date().toISOString().slice(0, 10));
  }, [date]);

  // orientation: lock landscape on match
  useEffect(() => {
    const lock = async () => {
      try {
        if (step === "match") {
          await ScreenOrientation.lockAsync(
            ScreenOrientation.OrientationLock.LANDSCAPE
          );
        } else {
          await ScreenOrientation.unlockAsync();
        }
      } catch { }
    };
    lock();
  }, [step]);

  // chrono ticking
  useEffect(() => {
    if (!running) return;

    const start = Date.now() - elapsedMs;
    tickRef.current = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 250);

    return () => {
      if (tickRef.current) {
        clearInterval(tickRef.current);
        tickRef.current = null;
      }
    };
  }, [running]);

  const mmss = useMemo(() => {
    const s = Math.floor(elapsedMs / 1000);
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }, [elapsedMs]);

  /* ------------- Undo / Redo ------------- */
  const snap = () => {
    undo.current.push({
      L: { ...L },
      R: { ...R },
      pos,
      elapsedMs,
      running,
      reprisePending,
      repriseTeam,
    });
    redo.current = [];
    if (undo.current.length > 200) undo.current.shift();
  };

  const onUndo = () => {
    const s = undo.current.pop();
    if (!s) return;
    redo.current.push({ L: { ...L }, R: { ...R }, pos, elapsedMs, running, reprisePending, repriseTeam });
    setL(s.L);
    setR(s.R);
    setPos(s.pos);
    setElapsedMs(s.elapsedMs);
    setRunning(s.running);
    setReprisePending(!!s.reprisePending);
    setRepriseTeam(s.repriseTeam || "R");
    setReprisePending(!!s.reprisePending);
    setRepriseTeam(s.repriseTeam || "R");
  };

  const onRedo = () => {
    const s = redo.current.pop();
    if (!s) return;
    undo.current.push({ L: { ...L }, R: { ...R }, pos, elapsedMs, running, reprisePending, repriseTeam });
    setL(s.L);
    setR(s.R);
    setPos(s.pos);
    setElapsedMs(s.elapsedMs);
    setRunning(s.running);
  };

  /* ------------- Actions ------------- */
  function inc(team, key, delta) {
    snap();
    if (team === "L")
      setL((p) => ({ ...p, [key]: Math.max(0, p[key] + delta) }));
    else setR((p) => ({ ...p, [key]: Math.max(0, p[key] + delta) }));
  }
  function shotAttempt(team) {
    // Un tir (TT) n'est pas une balle perdue: on passe en "Reprise de jeu" (orange)
    snap();
    if (team === "L") setL((p) => ({ ...p, TT: p.TT + 1 }));
    else setR((p) => ({ ...p, TT: p.TT + 1 }));
    startReprise(team);
  }


  function addGoal(team) {
    snap();
    if (team === "L") {
      setL((p) => ({
        ...p,
        TR: p.TR + 1,
        TT: p.TT + 1,
        score: p.score + 1,
      }));
    } else {
      setR((p) => ({
        ...p,
        TR: p.TR + 1,
        TT: p.TT + 1,
        score: p.score + 1,
      }));
    }
    startReprise(team);
  }


  function startReprise(fromTeam) {
    const to = fromTeam === "L" ? "R" : "L";
    setReprisePending(true);
    setRepriseTeam(to);
    setPos(null); // pause: reprise de jeu (orange)
  }

  function confirmReprise() {
    if (!reprisePending) return;
    const to = repriseTeam;
    snap();
    if (to === "L") setL((p) => ({ ...p, EPB: p.EPB + 1 }));
    else setR((p) => ({ ...p, EPB: p.EPB + 1 }));
    setPos(to);
    setReprisePending(false);
  }

  function switchPos(to) {
    // Pendant la reprise: choisir qui reprend SANS compter une BP
    if (reprisePending) {
      snap();
      setRepriseTeam(to);
      return;
    }

    if (pos === to) return;
    snap();
    if (to === "L") {
      setL((p) => ({ ...p, EPB: p.EPB + 1 }));
      setR((p) => ({ ...p, BP: p.BP + 1 }));
    } else {
      setR((p) => ({ ...p, EPB: p.EPB + 1 }));
      setL((p) => ({ ...p, BP: p.BP + 1 }));
    }
    setPos(to);
  }

  function resetMatch() {
    snap();
    setL(mkStats());
    setR(mkStats());
    setPos("L");
    setReprisePending(false);
    setRepriseTeam("R");
    setElapsedMs(0);
    setRunning(false);
  }

  /* =================== Massar import =================== */
  const parseStudentsFromMassar = useCallback((workbook) => {
    // Prefer sheet "NotesCC"; if not, first sheet.
    const sheetName =
      workbook.SheetNames?.find((n) => String(n).toLowerCase() === "notescc") ||
      workbook.SheetNames?.[0];
    const ws = workbook.Sheets[sheetName];
    if (!ws) return [];

    // Build a 2D array with raw cells
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
    if (!Array.isArray(matrix) || !matrix.length) return [];

    // Find header row containing Arabic "إسم التلميذ"
    let headerRowIndex = -1;
    for (let i = 0; i < Math.min(matrix.length, 80); i++) {
      const row = matrix[i] || [];
      if (row.some((c) => typeof c === "string" && c.includes("إسم التلميذ"))) {
        headerRowIndex = i;
        break;
      }
    }

    // If found, find the column index of "إسم التلميذ"
    let nameCol = 3; // default guess (col D)
    if (headerRowIndex >= 0) {
      const header = matrix[headerRowIndex];
      const idx = header.findIndex(
        (c) => typeof c === "string" && c.includes("إسم التلميذ")
      );
      if (idx >= 0) nameCol = idx;
    } else {
      // fallback: scan for first row where a cell looks Arabic full name
      headerRowIndex = 0;
    }

    const start = headerRowIndex + 1;
    const names = [];
    for (let r = start; r < matrix.length; r++) {
      const row = matrix[r] || [];
      const v = row[nameCol];
      const s = normalizeStudent(v);
      if (!s) continue;

      // Filter out garbage (ids, academie row, etc.)
      // We keep Arabic names mostly (contains Arabic range) OR contains spaces and letters.
      const hasArabic = /[\u0600-\u06FF]/.test(s);
      const looksLikeId =
        /^[0-9A-Fa-f-]{12,}$/.test(s) || /^[0-9]{4,}[A-Za-z]{0,2}$/.test(s);
      const isAcademy = s.includes("أكاديمية") || s.includes("Acad");
      if (looksLikeId || isAcademy) continue;
      if (!hasArabic && s.length < 4) continue;

      names.push(s);
    }

    // unique + sorted Arabic
    // unique names (preserve order)
    const uniqueNames = uniq(names);
    // Convert to objects with stable IDs (using name as fallback ID if unique, or index)
    return uniqueNames.map((name, index) => ({
      id: String(index + 1), // Simple ID
      name: name,
    }));
  }, []);

  const importMassarList = useCallback(async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "application/vnd.ms-excel",
        ],
        copyToCacheDirectory: true,
      });

      if (res.canceled) return;

      const file = res.assets?.[0];
      if (!file?.uri) {
        Alert.alert("Erreur", "Impossible de lire le fichier.");
        return;
      }

      const fileName = file.name || "massar.xlsx";
      const base64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const wb = XLSX.read(base64, { type: "base64" });

      const list = parseStudentsFromMassar(wb);

      if (!list.length) {
        Alert.alert(
          "Liste vide",
          "Aucun nom d'élève n'a été trouvé. Vérifiez que le fichier Massar est bien celui des notes CC."
        );
        return;
      }

      // ✅ set class from filename (NOT 0026)
      const classFromFile = extractClassFromFilename(fileName);
      if (classFromFile) setClasse(classFromFile);

      setStudents(list);
      setImportSourceName(fileName);
      setImported(true);

      Alert.alert("Import réussi", `${list.length} élèves importés.`);
    } catch (e) {
      console.error(e);
      Alert.alert(
        "Erreur import",
        "Vérifiez que les packages expo-document-picker et xlsx sont installés."
      );
    }
  }, [parseStudentsFromMassar]);

  const allSelectedNames = useMemo(() => {
    const names = []
      .concat(teamLeft.players || [])
      .concat(teamRight.players || [])
      .map(normalizeStudent)
      .filter(Boolean);
    return new Set(names);
  }, [teamLeft.players, teamRight.players]);



  /* ------------- Rows du match courant ------------- */
  const rows = useMemo(() => {
    const left = {
      equipe: `${leftLetter} – ${teamLeft.name || `Équipe ${leftLetter}`}`,
      EPB: L.EPB,
      BP: L.BP,
      TT: L.TT,
      TR: L.TR,
      cons: pct(L.BP, L.EPB),
      prog: pct(L.TT, L.EPB),
      effic: pct(L.TR, L.TT),
    };
    const right = {
      equipe: `${rightLetter} – ${teamRight.name || `Équipe ${rightLetter}`}`,
      EPB: R.EPB,
      BP: R.BP,
      TT: R.TT,
      TR: R.TR,
      cons: pct(R.BP, R.EPB),
      prog: pct(R.TT, R.EPB),
      effic: pct(R.TR, R.TT),
    };
    return [left, right];
  }, [L, R, teamLeft.name, teamRight.name, leftLetter, rightLetter]);

  const totals = useMemo(() => {
    const t = { EPB: 0, BP: 0, TT: 0, TR: 0 };
    for (const r of rows) {
      t.EPB += r.EPB;
      t.BP += r.BP;
      t.TT += r.TT;
      t.TR += r.TR;
    }
    return {
      ...t,
      cons: pct(t.BP, t.EPB),
      prog: pct(t.TT, t.EPB),
      effic: pct(t.TR, t.TT),
    };
  }, [rows]);

  /* ------------- Agrégation de tous les matchs ------------- */
  const { classRows, classTotals } = useMemo(() => {
    const byLetter = {};

    matchHistory.forEach((m) => {
      const base = (m.matchNumber - 1) * 2;
      const letterL = alphabetTeams[base] || "?";
      const letterR = alphabetTeams[base + 1] || "?";

      const addTeam = (letter, name, stats) => {
        if (!byLetter[letter]) {
          byLetter[letter] = {
            letter,
            name: name || `Équipe ${letter}`,
            EPB: 0,
            BP: 0,
            TT: 0,
            TR: 0,
          };
        }
        byLetter[letter].EPB += stats.EPB;
        byLetter[letter].BP += stats.BP;
        byLetter[letter].TT += stats.TT;
        byLetter[letter].TR += stats.TR;
      };

      addTeam(letterL, m.leftName, m.statsL);
      addTeam(letterR, m.rightName, m.statsR);
    });

    const rowsArr = Object.values(byLetter).sort((a, b) =>
      a.letter.localeCompare(b.letter)
    );

    const totalsAgg = { EPB: 0, BP: 0, TT: 0, TR: 0 };
    rowsArr.forEach((r) => {
      totalsAgg.EPB += r.EPB;
      totalsAgg.BP += r.BP;
      totalsAgg.TT += r.TT;
      totalsAgg.TR += r.TR;
    });

    rowsArr.forEach((r) => {
      r.cons = pct(r.BP, r.EPB);
      r.prog = pct(r.TT, r.EPB);
      r.effic = pct(r.TR, r.TT);
      r.equipe = `${r.letter} – ${r.name}`;
    });

    const totalsRow = {
      ...totalsAgg,
      cons: pct(totalsAgg.BP, totalsAgg.EPB),
      prog: pct(totalsAgg.TT, totalsAgg.EPB),
      effic: pct(totalsAgg.TR, totalsAgg.TT),
    };

    return { classRows: rowsArr, classTotals: totalsRow };
  }, [matchHistory, alphabetTeams]);

  /* ------------- Détails équipes (nom + joueurs) ------------- */
  const teamDetails = useMemo(() => {
    const byLetter = {};

    matchHistory.forEach((m) => {
      const base = (m.matchNumber - 1) * 2;
      const letterL = alphabetTeams[base];
      const letterR = alphabetTeams[base + 1];

      const addTeam = (letter, name, players) => {
        if (!letter) return;
        const cleanPlayers = Array.isArray(players)
          ? players.map(normalizeStudent).filter(Boolean)
          : [];
        if (!byLetter[letter]) {
          byLetter[letter] = {
            equipe: `${letter} – ${name || `Équipe ${letter}`}`,
            joueurs: cleanPlayers,
          };
        } else {
          if (cleanPlayers.length) {
            const set = new Set(byLetter[letter].joueurs || []);
            cleanPlayers.forEach((p) => set.add(p));
            byLetter[letter].joueurs = Array.from(set);
          }
        }
      };

      addTeam(letterL, m.leftName, m.leftPlayers);
      addTeam(letterR, m.rightName, m.rightPlayers);
    });

    return Object.values(byLetter)
      .sort((a, b) => a.equipe.localeCompare(b.equipe))
      .map((t) => ({
        equipe: t.equipe,
        joueurs: t.joueurs && t.joueurs.length ? t.joueurs.join(", ") : "—",
      }));
  }, [matchHistory, alphabetTeams]);

  const playedStudents = useMemo(() => {
    const set = new Set();
    matchHistory.forEach((m) => {
      (m.leftPlayers || []).forEach((p) => {
        const n = normalizeStudent(p);
        if (n) set.add(n);
      });
      (m.rightPlayers || []).forEach((p) => {
        const n = normalizeStudent(p);
        if (n) set.add(n);
      });
    });
    return set;
  }, [matchHistory]);

  const nonPlayed = useMemo(() => {
    if (!students?.length) return [];
    return students.filter((n) => !playedStudents.has(normalizeStudent(n)));
  }, [students, playedStudents]);

  /* ------------- Exports ------------- */
  async function exportPDF(customStudents = null) {
    try {
      const effectiveRows = classRows.length ? classRows : rows;
      const effectiveTotals = classRows.length ? classTotals : totals;

      const effectiveTeamDetails =
        teamDetails.length > 0
          ? teamDetails
          : [
            {
              equipe: `${leftLetter} – ${teamLeft.name || `Équipe ${leftLetter}`}`,
              joueurs: (teamLeft.players || [])
                .map(normalizeStudent)
                .filter(Boolean)
                .join(", ") || "—",
            },
            {
              equipe: `${rightLetter} – ${teamRight.name || `Équipe ${rightLetter}`}`,
              joueurs: (teamRight.players || [])
                .map(normalizeStudent)
                .filter(Boolean)
                .join(", ") || "—",
            },
          ];

      const safeSchoolLevel = typeof schoolLevel !== "undefined" ? schoolLevel : "";

      const html = `
      <html>
        <head>
          <style>
            body { font-family: -apple-system, Helvetica, Arial, sans-serif; padding: 40px; color: #1f2937; }
            h1 { font-size: 24px; color: #111827; margin-bottom: 8px; text-transform: uppercase; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
            h2 { font-size: 18px; margin-top: 24px; margin-bottom: 12px; color: #374151; }
            
            .header-info { margin-bottom: 30px; display: flex; justify-content: space-between; font-size: 14px; }
            .header-info p { margin: 4px 0; }
            
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
            th, td { border: 1px solid #d1d5db; padding: 10px; text-align: center; }
            th { background-color: #f3f4f6; font-weight: 700; color: #111827; }
            tr:nth-child(even) { background-color: #f9fafb; }
            .left-align { text-align: left; padding-left: 12px; }
            
            .total-row { background-color: #e5e7eb; font-weight: bold; }
            
            .footer { margin-top: 40px; font-size: 10px; text-align: center; color: #9ca3af; }
          </style>
        </head>
        <body>
          <div class="header-info">
             <div>
               <p><strong>Établissement :</strong> ${schoolName || "..."}</p>
               <p><strong>Professeur :</strong> ${profName || "..."}</p>
             </div>
             <div style="text-align: right;">
               <p><strong>Classe :</strong> ${classe || "..."}</p>
               <p><strong>Date :</strong> ${date || "..."}</p>
               <p><strong>Niveau :</strong> ${safeSchoolLevel}</p>
             </div>
          </div>
          
          <h1>Fiche d'Observation Collective</h1>
          <p><strong>APS :</strong> ${aps || "Non défini"}</p>

          <h2>1. Statistiques du Match</h2>
          <table>
            <thead>
              <tr>
                <th class="left-align">ÉQUIPE</th>
                <th>EPB</th>
                <th>BP</th>
                <th>TT</th>
                <th>TR</th>
                <th>% CON</th>
                <th>% PRO</th>
                <th>% EFF</th>
              </tr>
            </thead>
            <tbody>
              ${effectiveRows.map(r => `
                <tr>
                  <td class="left-align"><strong>${r.equipe}</strong></td>
                  <td>${r.EPB}</td>
                  <td>${r.BP}</td>
                  <td>${r.TT}</td>
                  <td>${r.TR}</td>
                  <td>${d2(r.cons)}%</td>
                  <td>${d2(r.prog)}%</td>
                  <td>${d2(r.effic)}%</td>
                </tr>
              `).join('')}
              <tr class="total-row">
                <td class="left-align">TOTAL</td>
                <td>${effectiveTotals.EPB}</td>
                <td>${effectiveTotals.BP}</td>
                <td>${effectiveTotals.TT}</td>
                <td>${effectiveTotals.TR}</td>
                <td>${d2(effectiveTotals.cons)}%</td>
                <td>${d2(effectiveTotals.prog)}%</td>
                <td>${d2(effectiveTotals.effic)}%</td>
              </tr>
            </tbody>
          </table>

          <h2>2. Composition des Équipes</h2>
          <table>
            <thead>
              <tr>
                <th class="left-align" style="width: 30%;">ÉQUIPE</th>
                <th class="left-align">JOUEURS</th>
              </tr>
            </thead>
            <tbody>
              ${effectiveTeamDetails.map(t => `
                <tr>
                  <td class="left-align"><strong>${t.equipe}</strong></td>
                  <td class="left-align">${t.joueurs}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          ${(() => {
          const listToUse = customStudents || students;
          const absentStudents = listToUse.filter(s => s.status && s.status.toLowerCase() !== 'present');

          if (absentStudents.length === 0) return "";

          return `
              <h2>3. Élèves Non Participants</h2>
              <table>
                <thead>
                  <tr>
                    <th class="left-align" style="width: 50%;">NOM ET PRÉNOM</th>
                    <th class="left-align">MOTIF</th>
                  </tr>
                </thead>
                <tbody>
                  ${absentStudents.map(s => {
            const name = getStudentName(s);
            const reason = (s.status || "Absent").toUpperCase();
            let color = "#333";
            if (reason.includes("ABSENT")) color = "#dc2626"; // Red
            if (reason.includes("MALADE")) color = "#d97706"; // Yellow

            return `
                    <tr>
                      <td class="left-align"><strong>${name}</strong></td>
                      <td class="left-align" style="color: ${color}; font-weight: bold;">${reason}</td>
                    </tr>`;
          }).join('')}
                </tbody>
              </table>
            `;
        })()}
          
          <div class="footer">
            Généré par AMES - ${new Date().toLocaleDateString()}
          </div>
        </body>
      </html>
      `;

      const { uri } = await printToFileAsync({ html });

      const filename = `Observation_${sanitizeName(classe, "Classe")}_${date || "Date"}.pdf`;

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: filename });
      } else {
        Alert.alert("PDF créé", `Fichier : ${uri}`);
      }
    } catch (e) {
      Alert.alert("Erreur PDF", String(e));
    }
  }

  // --------------------------------------------------------------------------------
  // LOGIC FOR PDF EXPORT WITH NON-EVALUATED CHECK
  // --------------------------------------------------------------------------------
  const performExport = async (reasons = {}) => {
    setNonEvalModalVisible(false);
    try {
      const params = {
        schoolLevel, aps, classRows, rows, classTotals, totals, students, individualRatings,
        schoolName, profName, classe, date, module, nonEvalReasons: reasons
      };
      // Use the imported function from PdfDiagnostique.js
      await generateDidacticPDF(params);
    } catch (e) {
      Alert.alert("Erreur", "Génération PDF échouée: " + e.message);
    }
  };

  const checkNonEvaluatedAndExport = () => {
    // Filter students who have NO rating (0 or undefined)
    const missing = availableStudents.filter(s => {
      const name = typeof s === 'string' ? s : `${s.nom} ${s.prenom}`;
      // Debug: Check if rating exists
      const rating = individualRatings[name];
      return !rating || rating === 0;
    });

    // Alert.alert("Debug", `Total: ${availableStudents.length}, Missing: ${missing.length}`);

    if (missing.length > 0) {
      setStudentsWithoutEval(missing);
      setNonEvalModalVisible(true);
    } else {
      performExport({});
    }
  };

  // --------------------------------------------------------------------------------


  // --------------------------------------------------------------------------------
  // WRAPPERS FOR EXTERNAL EXPORT MODULES
  // --------------------------------------------------------------------------------

  async function exportDOCX() {
    await generateDOCX({
      classRows,
      rows,
      classTotals,
      totals,
      teamDetails,
      teamLeft,
      teamRight,
      leftLetter,
      rightLetter,
      classe,
      date
    });
  }

  async function exportDidacticPDF() {
    await generateDidacticPDF({
      schoolLevel,
      aps,
      classRows,
      rows,
      classTotals,
      totals,
      students,
      individualRatings,
      schoolName,
      profName,
      classe,
      date,
      module
    });
  }



  const finishMatch = () => {
    // 1. Identify players without individual rating
    const currentPlayers = [...(teamLeft.players || []), ...(teamRight.players || [])];
    const missingRatings = currentPlayers.filter(p => {
      const key = normalizeStudent(p);
      return !individualRatings[key]; // undefined or 0 means not rated (ratings are 1,2,3,4)
    });

    // 2. Wrap logic in a helper
    const proceed = () => {
      const record = {
        matchNumber: matchIndex + 1,
        leftName: teamLeft.name || `Équipe ${leftLetter}`,
        rightName: teamRight.name || `Équipe ${rightLetter}`,
        leftPlayers: Array.isArray(teamLeft.players) ? [...teamLeft.players] : [],
        rightPlayers: Array.isArray(teamRight.players)
          ? [...teamRight.players]
          : [],
        statsL: { ...L },
        statsR: { ...R },
        duration: mmss,
        niv1,
        niv2,
        niv3,
      };

      setMatchHistory((prev) => [...prev, record]);
      setStep("summary");
    };

    // 3. Alert or Proceed
    if (missingRatings.length > 0) {
      const names = missingRatings.map(getStudentName).join("\n- ");
      Alert.alert(
        "Attention : Élèves non évalués",
        `Les élèves suivants n'ont pas de note individuelle :\n\n- ${names}\n\nVoulez-vous vraiment terminer le match ?`,
        [
          { text: "Annuler", style: "cancel" },
          { text: "Terminer quand même", style: "destructive", onPress: proceed }
        ]
      );
    } else {
      proceed();
    }
  };

  const nextMatch = () => {
    const next = matchIndex + 1;

    const left = alphabetTeams[next * 2];
    const right = alphabetTeams[next * 2 + 1];

    if (!left || !right) {
      Alert.alert("Fin", "Plus de matchs disponibles. Passez à la classe suivante.");
      return;
    }

    setMatchIndex(next);
    setTeamLeft({ name: "", players: [] });
    setTeamRight({ name: "", players: [] });

    setL(mkStats());
    setR(mkStats());
    setPos("L");
    setElapsedMs(0);
    setRunning(false);

    setNiv1("");
    setNiv2("");
    setNiv3("");

    setStep("teams");
  };

  const nextClass = () => {
    setClasse("");
    setDate("");

    setTeamLeft({ name: "", players: [] });
    setTeamRight({ name: "", players: [] });

    setL(mkStats());
    setR(mkStats());
    setPos("L");
    setElapsedMs(0);
    setRunning(false);

    setNiv1("");
    setNiv2("");
    setNiv3("");

    setMatchIndex(0);
    setMatchHistory([]);
    setSchoolLevel("");

    setStudents([]);
    setImported(false);
    setImportSourceName("");

    setStep("setup");
  };

  /* =================== SCREENS =================== */

  if (step === 'history') {
    return (
      <HistoryScreen
        onBack={() => setStep('setup')}
        onResume={(key) => {
          // Logic handled in HistoryScreen mostly, but we trigger reload
          AsyncStorage.getItem(key).then(raw => {
            if (raw) restoreSession(JSON.parse(raw));
          });
        }}
      />
    );
  }

  // ÉCRAN SETUP (MODERN UI - MISSION 4)
  if (step === "setup") {
    return (
      <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
        {/* Header */}
        <LinearGradient
          colors={['#1e3a8a', '#3b82f6']}
          start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
          style={{ paddingTop: Platform.OS === 'ios' ? 60 : 40, paddingBottom: 30, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, shadowColor: "#3b82f6", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 10 } }}
        >
          <TouchableOpacity onPress={() => BackHandler.exitApp()} style={{ position: 'absolute', top: Platform.OS === 'ios' ? 50 : 30, left: 16, padding: 8 }}>
            <MaterialCommunityIcons name="chevron-left" size={30} color="transparent" />
          </TouchableOpacity>
          <Text style={{ fontSize: 28, fontWeight: "800", color: "#fff", marginBottom: 4 }}>
            Nouvelle Observation
          </Text>
          <Text style={{ fontSize: 16, color: "rgba(255,255,255,0.9)", fontWeight: "500" }}>
            Configurez la séance en cours
          </Text>
          {/* Logo AMES Header */}
          <Image
            source={require('./assets/ames_logo_header.png')}
            style={{
              position: 'absolute',
              top: Platform.OS === 'ios' ? 60 : 45, // Moved down significantly
              right: 15,
              width: 100,
              height: 100,
              opacity: 1
            }}
            resizeMode="contain"
          />
        </LinearGradient>

        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>

          {/* Section Import */}
          <View style={{ backgroundColor: "#fff", borderRadius: 24, padding: 8, marginBottom: 24, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}>
            <TouchableOpacity activeOpacity={0.8} onPress={importMassarList}>
              <LinearGradient
                colors={['#2563eb', '#60a5fa']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 16, borderRadius: 18 }}
              >
                <MaterialCommunityIcons name="cloud-upload" size={24} color="#fff" style={{ marginRight: 10 }} />
                <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>Importer la liste (Massar)</Text>
              </LinearGradient>
            </TouchableOpacity>
            {imported && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 4 }}>
                <Text style={{ color: "#16a34a", fontWeight: "600", fontSize: 13 }}>✅ Importé: {students.length} élèves</Text>
              </View>
            )}
          </View>

          {/* Date & Classe COMPACT Row */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 32 }}>
            {/* Date Compact */}
            <TouchableOpacity
              onPress={() => setShowDatePicker(true)}
              style={{ width: '48%', backgroundColor: "#fff", borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#eff6ff", alignItems: "center", justifyContent: "center", marginRight: 12 }}>
                <MaterialCommunityIcons name="calendar-month" size={20} color="#3b82f6" />
              </View>
              <View>
                <Text style={{ fontSize: 11, color: "#64748b", fontWeight: "600" }}>Date</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#1e293b" }}>{date || "—"}</Text>
              </View>
            </TouchableOpacity>

            {/* Classe Compact */}
            <View style={{ width: '48%', backgroundColor: "#fff", borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 }}            >
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#eff6ff", alignItems: "center", justifyContent: "center", marginRight: 12 }}>
                <MaterialCommunityIcons name="account-group" size={20} color="#3b82f6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, color: "#64748b", fontWeight: "600" }}>Classe</Text>
                <TextInput
                  value={classe}
                  onChangeText={setClasse}
                  placeholder="2BAC-1"
                  placeholderTextColor="#cbd5e1"
                  style={{ fontSize: 13, fontWeight: "700", color: "#1e293b", padding: 0 }}
                />
              </View>
            </View>
          </View>

          {/* DatePicker Logic */}
          {showDatePicker && (
            <DateTimePicker
              value={date ? new Date(date) : new Date()}
              mode="date"
              display="calendar"
              onChange={(event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) setDate(selectedDate.toISOString().slice(0, 10));
              }}
            />
          )}

          {/* CHOIX DE L'APS - New Assets + Badge */}
          <View style={{ marginBottom: 32 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: "#1e293b", marginBottom: 16, letterSpacing: 0.5 }}>CHOIX DE L'APS</Text>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 4 }}>
              {[
                { id: 'Football', label: 'Football', img: require('./assets/asset_football.png') },
                { id: 'Handball', label: 'Handball', img: require('./assets/asset_handball.png') },
                { id: 'Basketball', label: 'Basketball', img: require('./assets/asset_basketball.png') },
              ].map((item) => {
                const isActive = aps === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => setAps(item.id)}
                    activeOpacity={0.9}
                    style={{
                      flex: 1,
                      aspectRatio: 0.8,
                      backgroundColor: "#fff",
                      borderRadius: 16,
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: 8,
                      shadowColor: isActive ? "#3b82f6" : "#000",
                      shadowOpacity: isActive ? 0.3 : 0.05,
                      shadowRadius: 10,
                      shadowOffset: { width: 0, height: 4 },
                      elevation: isActive ? 4 : 2,
                      borderWidth: isActive ? 2 : 0,
                      borderColor: "#3b82f6",
                    }}
                  >
                    {isActive && (
                      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.05, backgroundColor: '#3b82f6', borderRadius: 14 }} />
                    )}

                    <View style={{ flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', padding: 4 }}>
                      <Image source={item.img} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                    </View>

                    <Text style={{ fontWeight: isActive ? "800" : "600", color: isActive ? "#2563eb" : "#475569", fontSize: 13, marginBottom: 4 }}>
                      {item.label}
                    </Text>

                    {/* BADGE ICON (Top Right Corner) */}
                    {isActive && (
                      <Image
                        source={require('./assets/asset_badge.png')}
                        style={{ position: 'absolute', top: -10, right: -10, width: 28, height: 28 }}
                        resizeMode="contain"
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* NIVEAU SCOLAIRE - With Badge */}
          <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: "#1e293b", marginBottom: 16, letterSpacing: 0.5 }}>NIVEAU SCOLAIRE</Text>
            <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 4 }}>
              {['TC', '1er BAC', '2ème BAC'].map((lvl) => {
                const isActive = schoolLevel === lvl;
                return (
                  <TouchableOpacity
                    key={lvl}
                    onPress={() => { setSchoolLevel(lvl); setModule(""); }}
                    activeOpacity={0.8}
                    style={{ flex: 1 }}
                  >
                    {isActive ? (
                      <LinearGradient
                        colors={['#2563eb', '#3b82f6']}
                        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                        style={{ paddingVertical: 14, borderRadius: 50, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ color: "white", fontWeight: "700" }}>{lvl}</Text>
                        {/* BADGE ICON for Level */}
                        <Image
                          source={require('./assets/asset_badge.png')}
                          style={{ position: 'absolute', top: -6, right: -4, width: 22, height: 22 }}
                          resizeMode="contain"
                        />
                      </LinearGradient>
                    ) : (
                      <View style={{ paddingVertical: 14, borderRadius: 50, alignItems: 'center', backgroundColor: "#fff", borderWidth: 1, borderColor: "#e2e8f0" }}>
                        <Text style={{ color: "#64748b", fontWeight: "600" }}>{lvl}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* SAVE BUTTON - Moved from footer */}
          <View style={{ marginTop: 32, marginBottom: 16 }}>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                if (!classe.trim() || !date.trim()) {
                  Alert.alert("Champs requis", "Renseignez la Classe et la Date.");
                  return;
                }
                if (!aps) {
                  Alert.alert("Champs requis", "Veuillez sélectionner la nature de l'APS.");
                  return;
                }
                if (!schoolLevel) {
                  Alert.alert("Champs requis", "Veuillez sélectionner le Niveau Scolaire.");
                  return;
                }
                setStep("teams");
              }}
              style={{ shadowColor: "#2563eb", shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}
            >
              <LinearGradient
                colors={['#1e40af', '#3b82f6']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={{ paddingVertical: 16, borderRadius: 20, alignItems: "center" }}
              >
                <Text style={{ color: "#fff", fontSize: 16, fontWeight: "800", letterSpacing: 1 }}>SAUVEGARDER ET CONTINUER ✨</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* HISTORY & ABOUT BUTTONS */}
          <View style={{ marginTop: 8, gap: 12, marginBottom: 40 }}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: '#fff', borderRadius: 16, elevation: 1 }}
              onPress={() => setStep('history')}
            >
              <MaterialCommunityIcons name="history" size={24} color="#64748b" style={{ marginRight: 8 }} />
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#64748b" }}>Historique des Séances</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: '#fff', borderRadius: 16, elevation: 1 }}
              onPress={() => Alert.alert("À Propos", "EPSMART AMES\n\nVersion 2.0\n\nConception et Développement :\nPr. Imrani Radouane\n\nContact Support:\nWhatsApp: +212 0600949607\nEmail: EPSMART.MA@gmail.com\n\n© 2026 Tous droits réservés.")}
            >
              <MaterialCommunityIcons name="information-outline" size={24} color="#64748b" style={{ marginRight: 8 }} />
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#64748b" }}>À Propos / Support</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

      </View>
    );
  }

  // ÉCRAN TEAMS (MODERN UI - MISSION 5)
  if (step === "teams") {
    return (
      <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
        {/* Header */}
        <LinearGradient
          colors={['#1e3a8a', '#3b82f6']}
          start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
          style={{ paddingTop: Platform.OS === 'ios' ? 60 : 40, paddingBottom: 30, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, shadowColor: "#3b82f6", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 10 } }}
        >

          <Text style={{ fontSize: 28, fontWeight: "800", color: "#fff", marginBottom: 4 }}>
            Configuration
          </Text>
          <Text style={{ fontSize: 16, color: "rgba(255,255,255,0.9)", fontWeight: "500" }}>
            Définissez les équipes
          </Text>
          {/* Logo AMES Header */}
          <Image
            source={require('./assets/ames_logo_header.png')}
            style={{
              position: 'absolute',
              top: Platform.OS === 'ios' ? 45 : 30,
              right: 10,
              width: 120, // Increased size
              height: 120, // Increased size
              opacity: 1
            }}
            resizeMode="contain"
          />
        </LinearGradient>

        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>

          {/* TEAM A CARD */}
          <View style={{ backgroundColor: "#fff", borderRadius: 24, padding: 20, marginBottom: 20, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2, borderLeftWidth: 6, borderLeftColor: "#3b82f6" }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
              <View style={{ backgroundColor: "#3b82f6", borderRadius: 8, width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>A</Text>
              </View>
              <TextInput
                value={teamLeft.name}
                onChangeText={(t) => setTeamLeft(p => ({ ...p, name: t }))}
                placeholder="Nom de l'équipe A"
                placeholderTextColor="#94a3b8"
                style={{ flex: 1, fontSize: 18, fontWeight: "700", color: "#1e293b", padding: 0 }}
              />
            </View>

            {/* Players List A */}
            <View>
              {teamLeft.players.map((p, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#f1f5f9", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16, marginBottom: 8 }}>
                  <Text style={{ fontWeight: "600", color: "#334155" }}>{getStudentName(p)}</Text>
                  <TouchableOpacity onPress={() => setTeamLeft(prev => ({ ...prev, players: prev.players.filter((_, idx) => idx !== i) }))}>
                    <MaterialCommunityIcons name="close-circle" size={20} color="#94a3b8" />
                  </TouchableOpacity>
                </View>
              ))}

              {/* Add Button A */}
              <TouchableOpacity
                onPress={() => openPickerFor("L")}
                activeOpacity={0.7}
                style={{ marginTop: 8, borderStyle: 'dashed', borderWidth: 2, borderColor: "#cbd5e1", borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: "#64748b", fontWeight: "700" }}>+ Ajouter des joueurs</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* TEAM B CARD */}
          <View style={{ backgroundColor: "#fff", borderRadius: 24, padding: 20, marginBottom: 20, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2, borderLeftWidth: 6, borderLeftColor: "#ef4444" }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
              <View style={{ backgroundColor: "#ef4444", borderRadius: 8, width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>B</Text>
              </View>
              <TextInput
                value={teamRight.name}
                onChangeText={(t) => setTeamRight(p => ({ ...p, name: t }))}
                placeholder="Nom de l'équipe B"
                placeholderTextColor="#94a3b8"
                style={{ flex: 1, fontSize: 18, fontWeight: "700", color: "#1e293b", padding: 0 }}
              />
            </View>

            {/* Players List B */}
            <View>
              {teamRight.players.map((p, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff1f2", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16, marginBottom: 8 }}>
                  <Text style={{ fontWeight: "600", color: "#334155" }}>{getStudentName(p)}</Text>
                  <TouchableOpacity onPress={() => setTeamRight(prev => ({ ...prev, players: prev.players.filter((_, idx) => idx !== i) }))}>
                    <MaterialCommunityIcons name="close-circle" size={20} color="#f87171" />
                  </TouchableOpacity>
                </View>
              ))}

              {/* Add Button B */}
              <TouchableOpacity
                onPress={() => openPickerFor("R")}
                activeOpacity={0.7}
                style={{ marginTop: 8, borderStyle: 'dashed', borderWidth: 2, borderColor: "#cbd5e1", borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: "#64748b", fontWeight: "700" }}>+ Ajouter des joueurs</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Import Status Indicator */}
          {imported && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10, backgroundColor: "#dcfce7", paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, alignSelf: 'center' }}>
              <Text style={{ color: "#166534", fontWeight: "700", fontSize: 13 }}>✅ Liste importée ({students.length} élèves)</Text>
            </View>
          )}

        </ScrollView>

        <MultiSelectModal
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          students={students}
          alreadySelected={alreadySelected}
          onConfirm={handleBulkAdd}
          color={pickerTargetSide === 'L' ? "#3b82f6" : "#ef4444"}
          onAddStudent={handleManualAddStudent}
        />

        {/* Footer Button - Fixed Bottom */}
        <View style={{ position: 'absolute', bottom: 30, left: 24, right: 24 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TouchableOpacity
              onPress={() => setStep("setup")}
              style={{ flex: 1, backgroundColor: "#fff", paddingVertical: 16, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#e2e8f0", shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 }}
            >
              <Text style={{ color: "#64748b", fontWeight: "700", fontSize: 16 }}>Retour</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                if (!teamLeft.name.trim() || !teamRight.name.trim()) {
                  Alert.alert("Champs requis", "Saisissez les noms des deux équipes.");
                  return;
                }
                setStep("match");
              }}
              style={{ flex: 2, shadowColor: "#2563eb", shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}
            >
              <LinearGradient
                colors={['#1e40af', '#3b82f6']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={{ paddingVertical: 16, borderRadius: 20, alignItems: "center" }}
              >
                <Text style={{ color: "#fff", fontSize: 16, fontWeight: "800", letterSpacing: 1 }}>CONTINUER ✨</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>

      </View>
    );
  }

  // ÉCRAN MATCH
  if (step === "match") {
    return (
      <SafeAreaView style={[s.screen, { padding: 4 }]}>
        <View style={s.matchRow}>
          <TeamPanel
            teamKey="L"
            reprisePending={reprisePending}
            repriseTeam={repriseTeam}
            onConfirmReprise={confirmReprise}
            title={teamLeft.name || `Équipe ${leftLetter}`}
            stats={L}
            active={pos === "L"}
            onPossess={() => switchPos("L")}
            onTTPlus={() => shotAttempt("L")}
            onTTMinus={() => inc("L", "TT", -1)}
            onEPBPlus={() => inc("L", "EPB", 1)}
            onEPBMinus={() => inc("L", "EPB", -1)}
            onBPPlus={() => inc("L", "BP", 1)}
            onBPMinus={() => inc("L", "BP", -1)}
            onGoal={() => addGoal("L")}
            onTitleClick={() => setRatingModal({ visible: true, teamName: teamLeft.name || "Équipe A", players: teamLeft.players })}
            aps={aps}
          />

          <View style={[s.centerCol, s.card, { padding: 12, justifyContent: 'space-evenly' }]}>
            {/* Top Controls */}
            <View style={{ width: '100%' }}>
              <Btn
                text="⬅️ Retour"
                variant="ghost"
                onPress={() => setStep("teams")}
                style={{ width: "100%", paddingVertical: 10, marginBottom: 4 }}
                textStyle={{ fontSize: 13 }}
              />
              {reprisePending && (
                <Btn
                  text={`🟠 Reprise (${repriseTeam === "L" ? leftLetter : rightLetter})`}
                  variant="warning"
                  onPress={confirmReprise}
                  style={{ width: "100%", paddingVertical: 10, marginBottom: 4 }}
                  textStyle={{ fontSize: 13 }}
                />
              )}
            </View>

            {/* Timer & Score */}
            <View style={{ alignItems: 'center' }}>
              <Text style={s.timer}>{mmss}</Text>
              <View style={[s.row, { gap: 8 }]}>
                <Btn text={running ? "Stop" : "Start"} onPress={() => setRunning((v) => !v)} style={{ paddingVertical: 10, paddingHorizontal: 16 }} />
                <Btn
                  text="Reset"
                  variant="ghost"
                  onPress={() => {
                    snap();
                    setElapsedMs(0);
                    setRunning(false);
                  }}
                  style={{ paddingVertical: 10, paddingHorizontal: 16 }}
                />
              </View>

              <Text style={[s.sub, { marginTop: 10, marginBottom: 0, fontSize: 16 }]}>Score</Text>
              <Text style={s.score}>
                {String(L.score).padStart(2, "0")} : {String(R.score).padStart(2, "0")}
              </Text>
            </View>

            {/* Bottom Actions */}
            <View style={{ width: '100%', gap: 8 }}>
              <View style={[s.row, { justifyContent: 'center' }]}>
                {/* UNDO */}
                <TouchableOpacity
                  onPress={onUndo}
                  style={{ flex: 1, alignItems: 'center', padding: 6, backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", marginRight: 6 }}
                >
                  <Image source={require('./assets/undo_custom.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />
                </TouchableOpacity>

                {/* REDO */}
                <TouchableOpacity
                  onPress={onRedo}
                  style={{ flex: 1, alignItems: 'center', padding: 6, backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", marginLeft: 6 }}
                >
                  <Image source={require('./assets/redo_custom.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />
                </TouchableOpacity>
              </View>

              <View style={[s.row, { justifyContent: 'center' }]}>
                <Btn text="Terminer" onPress={finishMatch} style={{ flex: 1, paddingVertical: 12 }} textStyle={{ fontSize: 14 }} />
                <Btn
                  text="Repartir"
                  variant="danger"
                  onPress={() => {
                    Alert.alert(
                      "Attention",
                      "Voulez-vous vraiment remettre le match à zéro ? Les scores seront effacés.",
                      [
                        { text: "Annuler", style: "cancel" },
                        { text: "Repartir à 0", style: "destructive", onPress: resetMatch }
                      ]
                    );
                  }}
                  style={{ flex: 1, paddingVertical: 12 }}
                  textStyle={{ fontSize: 14 }}
                />
              </View>
            </View>
          </View>

          <TeamPanel
            teamKey="R"
            reprisePending={reprisePending}
            repriseTeam={repriseTeam}
            onConfirmReprise={confirmReprise}
            title={teamRight.name || `Équipe ${rightLetter}`}
            stats={R}
            active={pos === "R"}
            onPossess={() => switchPos("R")}
            onTTPlus={() => shotAttempt("R")}
            onTTMinus={() => inc("R", "TT", -1)}
            onEPBPlus={() => inc("R", "EPB", 1)}
            onEPBMinus={() => inc("R", "EPB", -1)}
            onBPPlus={() => inc("R", "BP", 1)}
            onBPMinus={() => inc("R", "BP", -1)}
            onGoal={() => addGoal("R")}
            onTitleClick={() => setRatingModal({ visible: true, teamName: teamRight.name || "Équipe B", players: teamRight.players })}
            aps={aps}
          />
        </View>

        <TeamLevelModal
          visible={ratingModal.visible}
          teamName={ratingModal.teamName}
          players={ratingModal.players}
          ratings={individualRatings}
          onUpdateRating={updateRating}
          aps={aps}
          onClose={() => setRatingModal({ visible: false, teamName: "", players: [] })}
        />
      </SafeAreaView>
    );
  }

  /* ... (Summary Screen) ... */

  // --- MISSION 2: HANDLER ---
  const handleNotationConfirm = (updatedStudents, examNumber) => {
    // 1. Persistence
    setStudents(updatedStudents); // Save grades to state
    setNotationModalVisible(false);

    // 2. Export
    const exportData = {
      schoolLevel,
      aps,
      classRows,
      students: updatedStudents, // Use enriched list
      individualRatings,
      date,
      classe,
      // Extra for Excel
      examNumber
    };

    if (exportMode === 'PDF') {
      exportSommativePDF(exportData);
    } else if (exportMode === 'EXCEL') {
      exportSommativeExcel(exportData);
    }
  };

  // ÉCRAN SUMMARY
  if (step === "summary") {
    const displayRows = classRows.length ? classRows : rows;
    const displayTotals = classRows.length ? classTotals : totals;

    return (
      <SafeAreaView style={s.screen}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={80}
        >
          <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
            {/* Header - Modern with Logo */}
            <LinearGradient
              colors={['#1e3a8a', '#3b82f6']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={{ paddingTop: Platform.OS === 'ios' ? 40 : 10, paddingBottom: 24, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, shadowColor: "#3b82f6", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 10 }, alignItems: 'center' }}
            >
              {/* Logo AMES Header - Centered Top */}
              <Image
                source={require('./assets/ames_logo_header.png')}
                style={{
                  width: 350,
                  height: 140,
                  marginBottom: -55,
                  marginTop: -20, // Moved up significantly to reduce empty space
                  opacity: 1
                }}
                resizeMode="contain"
              />

              <Text style={{ fontSize: 24, fontWeight: "800", color: "#fff", marginBottom: 8, textAlign: 'center' }}>
                Récapitulatif & Export
              </Text>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
                <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>📅 {date || "Date"}</Text>
                </View>
                <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>👥 {classe || "Classe"}</Text>
                </View>
                <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>⏱️ {mmss}</Text>
                </View>
              </View>
            </LinearGradient>

            <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>

              {/* Statistics Table Card */}
              <View style={{ backgroundColor: "#fff", borderRadius: 20, padding: 16, marginBottom: 24, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 10, elevation: 2, borderWidth: 1, borderColor: "#e2e8f0" }}>
                <Text style={{ fontSize: 18, fontWeight: "800", color: "#1e293b", marginBottom: 16 }}>Statistiques Globales</Text>
                <View style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#eff6ff' }}>
                  {/* Header */}
                  <View style={{ flexDirection: 'row', backgroundColor: '#f8fafc', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }}>
                    <Text style={{ flex: 2, paddingLeft: 12, fontSize: 11, fontWeight: '700', color: '#64748b' }}>ÉQUIPE</Text>
                    {['EPB', 'BP', 'TT', 'TR', '%CON', '%PRO', '%EFF'].map(h => (
                      <Text key={h} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: '#64748b' }}>{h}</Text>
                    ))}
                  </View>

                  {/* Rows */}
                  {displayRows.map((r, i) => (
                    <View key={i} style={{ flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                      <Text style={{ flex: 2, paddingLeft: 12, fontSize: 13, fontWeight: '700', color: '#334155' }} numberOfLines={1}>{r.equipe}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#475569' }}>{r.EPB}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#475569' }}>{r.BP}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#475569' }}>{r.TT}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#475569' }}>{r.TR}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#64748b', fontWeight: '600' }}>{d2(r.cons)}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#64748b', fontWeight: '600' }}>{d2(r.prog)}</Text>
                      <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: '#64748b', fontWeight: '600' }}>{d2(r.effic)}</Text>
                    </View>
                  ))}

                  {/* Total */}
                  <View style={{ flexDirection: 'row', paddingVertical: 12, backgroundColor: '#fefff5' }}>
                    <Text style={{ flex: 2, paddingLeft: 12, fontSize: 13, fontWeight: '800', color: '#1e293b' }}>TOTAL</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{displayTotals.EPB}</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{displayTotals.BP}</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{displayTotals.TT}</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{displayTotals.TR}</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{d2(displayTotals.cons)}</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{d2(displayTotals.prog)}</Text>
                    <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>{d2(displayTotals.effic)}</Text>
                  </View>
                </View>
              </View>

              {/* Match History */}
              <Text style={{ fontSize: 20, fontWeight: "800", color: "#1e293b", marginBottom: 16 }}>Historique des Matchs</Text>
              {matchHistory.map((m, i) => (
                <View key={i} style={{
                  backgroundColor: "#fff",
                  borderRadius: 16,
                  padding: 16,
                  marginBottom: 12,
                  shadowColor: "#000",
                  shadowOpacity: 0.05,
                  shadowRadius: 5,
                  elevation: 2,
                  borderLeftWidth: 5,
                  borderLeftColor: i % 2 === 0 ? "#3b82f6" : "#f59e0b"
                }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    <View style={{ backgroundColor: i % 2 === 0 ? "#eff6ff" : "#fffbeb", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}>
                      <Text style={{ color: i % 2 === 0 ? "#1e40af" : "#b45309", fontWeight: "700", fontSize: 12 }}>MATCH {m.matchNumber}</Text>
                    </View>
                    <Text style={{ color: "#94a3b8", fontSize: 13, fontWeight: "500" }}>⏱️ {m.duration}</Text>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                    <Text style={{ fontSize: 16, fontWeight: "700", color: "#1e293b" }}>{m.leftName}</Text>
                    <Text style={{ marginHorizontal: 12, color: "#cbd5e1", fontWeight: "800" }}>VS</Text>
                    <Text style={{ fontSize: 16, fontWeight: "700", color: "#1e293b" }}>{m.rightName}</Text>
                  </View>

                  <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: "#f1f5f9", paddingTop: 12 }}>
                    {['EPB', 'BP', 'TT', 'TR'].map((stat) => (
                      <View key={stat} style={{ flex: 1, alignItems: 'center' }}>
                        <Text style={{ fontSize: 10, color: "#64748b", fontWeight: "700", marginBottom: 4 }}>{stat}</Text>
                        <Text style={{ fontSize: 14, fontWeight: "800", color: "#334155" }}>
                          {m.statsL[stat]} - {m.statsR[stat]}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}

              {/* Actions Buttons */}
              <View style={{ gap: 12, marginTop: 24 }}>

                <TouchableOpacity onPress={() => setStep("match")} style={{ marginBottom: 10 }}>
                  <View style={{ backgroundColor: "#fff", paddingVertical: 14, borderRadius: 16, borderWidth: 1, borderColor: "#e2e8f0", alignItems: "center" }}>
                    <Text style={{ color: "#64748b", fontWeight: "700" }}>⬅️ Retour au match</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setExportMode('DIAG_TABLEAU');
                    // Logic for filter (copied from original)
                    const mergedStudents = students.map(s => {
                      const key = normalizeStudent(s);
                      const rating = individualRatings[key];
                      return { ...s, level: rating || s.level || 1 };
                    });
                    const potentialAbsents = mergedStudents.filter(s => {
                      const key = normalizeStudent(s);
                      if (s.status && s.status !== 'present') return true;
                      const hasRating = (individualRatings[key] > 0);
                      const inLeft = teamLeft.players && teamLeft.players.some(p => normalizeStudent(p) === key);
                      const inRight = teamRight.players && teamRight.players.some(p => normalizeStudent(p) === key);
                      const hasPlayed = playedNames.has(key) || inLeft || inRight;
                      return !hasRating && !hasPlayed;
                    });
                    setStudentsWithoutEval(potentialAbsents.length > 0 ? potentialAbsents : []);
                    setNonEvalModalVisible(true);
                  }}
                  activeOpacity={0.9}
                >
                  <LinearGradient colors={['#3b82f6', '#2563eb']} style={{ paddingVertical: 16, borderRadius: 16, alignItems: 'center' }}>
                    <Text style={{ color: "#fff", fontWeight: "800" }}>📂 TABLEAU D'OBSERVATION (PDF)</Text>
                  </LinearGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => { setPdfConfigVisible(true); }}
                  activeOpacity={0.9}
                >
                  <LinearGradient colors={['#f59e0b', '#d97706']} style={{ paddingVertical: 16, borderRadius: 16, alignItems: 'center' }}>
                    <Text style={{ color: "#fff", fontWeight: "800" }}>📊 RAPPORT DIAGNOSTIC (PDF)</Text>
                  </LinearGradient>
                </TouchableOpacity>

                <View style={{ height: 1, backgroundColor: '#e2e8f0', marginVertical: 8 }} />

                <TouchableOpacity
                  onPress={() => {
                    // Logic copied from original
                    const mergedStudents = students.map(s => {
                      const key = normalizeStudent(s);
                      const rating = individualRatings[key];
                      return { ...s, level: rating || s.level || 1 };
                    });
                    const potentialAbsents = mergedStudents.filter(s => {
                      const key = normalizeStudent(s);
                      const hasRating = (individualRatings[key] > 0) || (s.level > 1) || (s.noteColl !== undefined) || (s.noteComp !== undefined);
                      const inLeft = teamLeft.players && teamLeft.players.some(p => normalizeStudent(p) === key);
                      const inRight = teamRight.players && teamRight.players.some(p => normalizeStudent(p) === key);
                      const hasPlayed = playedNames.has(key) || inLeft || inRight;
                      return !hasRating && !hasPlayed;
                    });
                    setStudentsWithoutEval(potentialAbsents.length > 0 ? potentialAbsents : []);
                    setExportMode('PDF');
                    setNonEvalModalVisible(true);
                  }}
                  activeOpacity={0.9}
                >
                  <LinearGradient colors={['#1e3a8a', '#1e40af']} style={{ paddingVertical: 16, borderRadius: 16, alignItems: 'center' }}>
                    <Text style={{ color: "#fff", fontWeight: "800" }}>📝 ÉVALUATION SOMMATIVE (PDF)</Text>
                  </LinearGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    // Logic copied from original
                    const mergedStudents = students.map(s => {
                      const key = normalizeStudent(s);
                      const rating = individualRatings[key];
                      return { ...s, level: rating || s.level || 1 };
                    });
                    const potentialAbsents = mergedStudents.filter(s => {
                      const key = normalizeStudent(s);
                      const hasRating = (individualRatings[key] > 0) || (s.level > 1) || (s.noteColl !== undefined) || (s.noteComp !== undefined);
                      const inLeft = teamLeft.players && teamLeft.players.some(p => normalizeStudent(p) === key)
                      const inRight = teamRight.players && teamRight.players.some(p => normalizeStudent(p) === key);
                      const hasPlayed = playedNames.has(key) || inLeft || inRight; // Fixed logic check
                      return !hasRating && !hasPlayed;
                    });
                    setStudentsWithoutEval(potentialAbsents.length > 0 ? potentialAbsents : []);
                    setExportMode('EXCEL');
                    setNonEvalModalVisible(true);
                  }}
                  activeOpacity={0.9}
                >
                  <LinearGradient colors={['#16a34a', '#15803d']} style={{ paddingVertical: 16, borderRadius: 16, alignItems: 'center' }}>
                    <Text style={{ color: "#fff", fontWeight: "800" }}>📈 EXPORT EXCEL (Note)</Text>
                  </LinearGradient>
                </TouchableOpacity>

                <View style={{ height: 20 }} />

                <TouchableOpacity onPress={nextMatch}>
                  <View style={{ backgroundColor: "#1e293b", paddingVertical: 16, borderRadius: 16, alignItems: "center" }}>
                    <Text style={{ color: "#fff", fontWeight: "700" }}>Match suivant ➡️</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    Alert.alert(
                      "Attention",
                      "Tout le travail de la séance sera effacé. Voulez-vous vraiment commencer une nouvelle classe ?",
                      [
                        { text: "Non", style: "cancel" },
                        { text: "Oui, effacer", style: "destructive", onPress: nextClass }
                      ]
                    );
                  }}
                >
                  <View style={{ backgroundColor: "#fee2e2", paddingVertical: 16, borderRadius: 16, alignItems: "center", borderWidth: 1, borderColor: "#fecaca" }}>
                    <Text style={{ color: "#dc2626", fontWeight: "700" }}>⚠️ Nouvelle classe / Reset</Text>
                  </View>
                </TouchableOpacity>

                {/* Footer Copyright */}
                <Text style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, marginTop: 20, marginBottom: 10 }}>
                  © 2026 EPSMART AMES- Tous droits réservés
                </Text>

              </View>
            </ScrollView>

            {/* PDF CONFIG MODAL (Restored) */}
            <Modal
              visible={pdfConfigVisible}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setPdfConfigVisible(false)}
            >
              <View style={s.modalWrap}>
                <View style={{ flex: 1, justifyContent: 'center' }}>
                  <ScrollView contentContainerStyle={s.card}>
                    <Text style={s.h1}>Configuration du Rapport</Text>

                    <Text style={s.label}>Nom du Professeur</Text>
                    <TextInput
                      style={s.input}
                      value={profName}
                      onChangeText={setProfName}
                      placeholder="Ex: M. Alaoui"
                      placeholderTextColor="#9ca3af"
                    />

                    <Text style={s.label}>Nom de l'Établissement</Text>
                    <TextInput
                      style={s.input}
                      value={schoolName}
                      onChangeText={setSchoolName}
                      placeholder="Ex: Lycée Ibn Sina"
                      placeholderTextColor="#9ca3af"
                    />

                    <Text style={s.label}>Module (Niveau {schoolLevel})</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
                      {schoolLevel && SCHOOL_LEVELS_DATA[schoolLevel] ? (
                        SCHOOL_LEVELS_DATA[schoolLevel].modules.map((m) => (
                          <TouchableOpacity
                            key={m}
                            onPress={() => setModule(m)}
                            style={{
                              flex: 1,
                              backgroundColor: module === m ? "#3b82f6" : "#f1f5f9",
                              paddingVertical: 12,
                              borderRadius: 12,
                              alignItems: "center",
                              borderWidth: 1,
                              borderColor: module === m ? "#2563eb" : "#e2e8f0",
                            }}
                          >
                            <Text style={{ fontWeight: "700", color: module === m ? "#fff" : "#64748b", fontSize: 13 }}>
                              {m}
                            </Text>
                          </TouchableOpacity>
                        ))
                      ) : (
                        <Text>Veuillez d'abord sélectionner un niveau scolaire.</Text>
                      )}
                    </View>

                    <Btn
                      text="Générer le PDF 📄"
                      onPress={() => {
                        if (!module) {
                          Alert.alert("Module requis", "Veuillez choisir un module (M1..M6).");
                          return;
                        }
                        // Close config modal first
                        setPdfConfigVisible(false);

                        // SAVE CONFIG & SET MODE
                        setTempPdfConfig({ schoolName, profName, module });
                        setExportMode('DIAG_BILAN');

                        // Prepare list for absence check (Filter out evaluated students)
                        const nonEvaluatedOnly = students.filter(s => {
                          const key = normalizeStudent(s);
                          const rating = individualRatings[key];
                          // Keep only if NO rating (undefined or 0)
                          return !rating;
                        });

                        const mergedStudents = nonEvaluatedOnly.map(s => {
                          // Default level 1 not strictly needed if we know they have no rating, 
                          // but kept for structure consistency
                          return { ...s, level: 1 };
                        });

                        if (mergedStudents.length === 0) {
                          // If everyone is evaluated, skip modal or show empty?
                          // User might want to mark someone absent even if they have no grade? 
                          // Wait, if they have no grade, they ARE in this list. 
                          // If everyone has a grade, then no one is "non-participating" candidate in the simple sense.
                          // But maybe we should just alert? 
                          // For now, let's show the modal (it might be empty or handling it gracefully).
                        }

                        setStudentsWithoutEval(mergedStudents);
                        setNonEvalModalVisible(true);
                      }}
                    />
                    <View style={{ height: 12 }} />
                    <Btn
                      text="Annuler"
                      variant="ghost"
                      onPress={() => setPdfConfigVisible(false)}
                    />
                  </ScrollView>
                </View>
              </View>
            </Modal>

            {/* NON-EVALUATED MODAL (Must be inside the return block) */}
            <NonEvaluatedModal
              visible={nonEvalModalVisible}
              students={studentsWithoutEval}
              onConfirm={(reasons) => {
                // Determine Flow based on exportMode
                const isSummative = (exportMode === 'PDF' || exportMode === 'EXCEL');

                // === 1. SUMMATIVE FLOW (Notes) ===
                // === 1. SUMMATIVE FLOW (Notes) ===
                if (isSummative) {
                  // Update students with status from reasons AND merge ratings
                  const updated = students.map(s => {
                    const normalizedS = normalizeStudent(s);
                    const rating = individualRatings[normalizedS];
                    const finalLevel = rating || s.level || 1;

                    const rawName = getStudentName(s);
                    const key = normalizeKey(rawName);
                    let status = s.status;

                    // Use normalized key lookup like Diagnostic PDF
                    if (reasons[key]) status = reasons[key];

                    return { ...s, level: finalLevel, status: status };
                  });

                  // AUTO-CALCULATE COLLECTIVE NOTE (Mission 2)
                  const teamNotes = {};
                  displayRows.forEach(r => {
                    teamNotes[r.equipe] = calculateTeamNote(r, schoolLevel);
                  });

                  const finalStudents = updated.map(s => {
                    let studentTeamName = null;
                    const normalizedS = normalizeStudent(s);

                    for (const m of matchHistory) {
                      if (m.leftPlayers && m.leftPlayers.some(p => normalizeStudent(p) === normalizedS)) {
                        studentTeamName = m.leftName;
                        break;
                      }
                      if (m.rightPlayers && m.rightPlayers.some(p => normalizeStudent(p) === normalizedS)) {
                        studentTeamName = m.rightName;
                        break;
                      }
                    }

                    let autoNoteColl = 0;
                    if (studentTeamName) {
                      if (teamNotes[studentTeamName]) {
                        autoNoteColl = teamNotes[studentTeamName];
                      } else {
                        const foundKey = Object.keys(teamNotes).find(k => k.includes(studentTeamName));
                        if (foundKey) autoNoteColl = teamNotes[foundKey];
                      }
                    }

                    return { ...s, noteColl: autoNoteColl };
                  });

                  setStudents(finalStudents);
                  setNonEvalModalVisible(false);
                  setTimeout(() => setNotationModalVisible(true), 300);

                  // === 2. DIAGNOSTIC BILAN (Rapport Didactique) ===
                } else if (exportMode === 'DIAG_BILAN') {

                  // Inject status (Absent, etc.) into updated student objects for PDF AND SAVE TO STATE
                  const studentsWithStatus = students.map(s => {
                    const rawName = getStudentName(s); // Standardized lookup
                    const key = normalizeKey(rawName);
                    const reason = reasons[key];
                    return reason ? { ...s, status: reason } : s;
                  });

                  // PERSIST TO STATE so the modal remembers next time
                  setStudents(studentsWithStatus);

                  // Clean export
                  const exportParams = {
                    schoolLevel, aps, classRows, rows, classTotals, totals,
                    students: studentsWithStatus,
                    individualRatings,
                    date, classe, module,
                    // Config from Modal
                    schoolName: tempPdfConfig.schoolName,
                    profName: tempPdfConfig.profName,
                    module: tempPdfConfig.module || module,
                    // Reasons from this modal
                    nonEvalReasons: reasons
                  };
                  exportDidacticPDF(exportParams);
                  setNonEvalModalVisible(false);

                  // === 3. DIAGNOSTIC TABLEAU (Observation only) ===
                } else {
                  // Update state first
                  const studentsWithStatus = students.map(s => {
                    const rawName = getStudentName(s);
                    const key = normalizeKey(rawName);
                    const reason = reasons[key];
                    return reason ? { ...s, status: reason } : s;
                  });
                  setStudents(studentsWithStatus);

                  // call exportPDF (Tableau)
                  exportPDF(studentsWithStatus);
                  setNonEvalModalVisible(false);
                }
              }}
              onClose={() => setNonEvalModalVisible(false)}
            />

            {/* MISSION 2: NOTATION MODAL */}
            <NotationModal
              visible={notationModalVisible}
              mode={exportMode} // 'PDF' or 'EXCEL'
              students={students} // Pass current state (persisted)
              schoolLevel={schoolLevel}
              aps={aps}
              onClose={() => setNotationModalVisible(false)}
              onConfirm={(updatedStudents, examNum) => {
                // 1. Save changes to main state so they persist
                setStudents(updatedStudents);

                // 2. Export
                if (exportMode === 'EXCEL') {
                  const excelData = {
                    schoolLevel,
                    aps,
                    students: updatedStudents,
                    date,
                    classe,
                    examNumber: examNum
                  };
                  exportSommativeExcel(excelData);
                  setNotationModalVisible(false);
                } else {
                  console.log("Generating Summative PDF...");
                  try {
                    setNotationModalVisible(false);
                    // Fix: Pass object, not separate args
                    const pdfData = {
                      students: updatedStudents,
                      aps,
                      schoolLevel,
                      profName: profName || "Professeur",
                      schoolName: schoolName || "École",
                      classe: classe || "Classe",
                      date: date || new Date().toLocaleDateString()
                    };
                    generateSommativePDF(pdfData);
                  } catch (err) {
                    Alert.alert("Erreur PDF", "Impossible de générer le PDF.\n" + err.message);
                    console.error(err);
                  }
                }
              }}
            />

          </View>
        </KeyboardAvoidingView>
      </SafeAreaView >
    );
  }

  // --- SAFE RETURN IF NO STEP MATCHES ---
  return (
    <View style={{ flex: 1 }}>
      <NonEvaluatedModal
        visible={nonEvalModalVisible}
        students={studentsWithoutEval}
        onClose={() => setNonEvalModalVisible(false)}
        onConfirm={performExport}
      />
      {/* Modal CONFIG PDF (Bilan) */}
      <PdfConfigModal
        visible={pdfConfigVisible}
        onClose={() => setPdfConfigVisible(false)}
        onConfirm={(config) => {
          // INTERCEPT FLOW: Save config, Set Mode 'DIAG_BILAN', Open Absences
          setPdfConfigVisible(false);
          setTempPdfConfig(config);
          setExportMode('DIAG_BILAN');

          // Prepare list for absence check (same as other modes)
          const mergedStudents = students.map(s => {
            const key = normalizeStudent(s);
            const rating = individualRatings[key];
            return { ...s, level: rating || s.level || 1 };
          });
          setStudentsWithoutEval(mergedStudents);
          setNonEvalModalVisible(true);
        }}
      />
    </View>
  );
}

/* =================== Match UI =================== */
function TeamPanel({
  teamKey, // "L" | "R"
  title,
  stats,
  active,
  reprisePending,
  repriseTeam,
  onConfirmReprise,
  onPossess,
  onTTPlus,
  onTTMinus,
  onEPBPlus,
  onEPBMinus,
  onBPPlus,
  onBPMinus,
  onGoal,
  onTitleClick, // New prop
  aps // MISSION 3: Dynamic Assets
}) {
  // MISSION 3: LOGIC CORRECTIONS
  // Conservation = (EPB - BP) / EPB
  const cons = stats.EPB > 0 ? ((stats.EPB - stats.BP) / stats.EPB) * 100 : 0;

  // Progression = TT / EPB
  const prog = pct(stats.TT, stats.EPB);

  // Efficacité = TR / TT
  const effic = pct(stats.TR, stats.TT);

  // MISSION 3: DYNAMIC ICONS
  let ballIcon = "⚽";
  if (aps === "Basketball") ballIcon = "🏀";
  else if (aps === "Handball") ballIcon = "🤾"; // 使用 Player icon for clarity as no generic ball exists, or maybe just a circle. User asked for ball. Handball ball is often red. Let's use 🔴?
  // User said "ballon de handball". 🏐 is wrong. 
  // Let's use 🤾 to match the selector, it's safer than a random circle. 
  // ACTUALLY, let's use a specific color circle if possible, but 🤾 is the emoji for the sport.
  // Re-reading user: "tu a fait une ballon de voleyball c faux... si de handball on met une ballon de handball"
  // I will use 🔴 (Red Circle) which resembles many handballs.
  else if (aps === "Handball") ballIcon = "🔴";

  const isReprise = !!reprisePending && repriseTeam === teamKey;
  const badgeText = reprisePending
    ? isReprise
      ? "Reprise de jeu"
      : "—"
    : active
      ? "Possession"
      : "—";
  const badgeStyle = reprisePending
    ? isReprise
      ? s.badgeReprise
      : s.badgeOff
    : active
      ? s.badgeOn
      : s.badgeOff;
  const badgePress = reprisePending && isReprise ? onConfirmReprise : onPossess;


  const teamColor = teamKey === 'L' ? '#2563eb' : '#ef4444';

  return (
    <View style={[s.sideCol, s.card]}>
      <View style={[s.row, { justifyContent: "space-between", flexDirection: teamKey === 'L' ? 'row-reverse' : 'row' }]}>
        <TouchableOpacity
          onPress={onTitleClick}
          activeOpacity={onTitleClick ? 0.7 : 1}
          style={s.teamNameBtn}
        >
          <Text style={[s.teamNameTxt, { color: teamColor, textDecorationLine: onTitleClick ? 'underline' : 'none' }]}>
            {title}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={badgePress}
          hitSlop={{ top: 30, bottom: 30, left: 30, right: 30 }}
          style={{ padding: 10 }}
        >
          <Text style={[s.badge, badgeStyle]}>{badgeText}</Text>
        </TouchableOpacity>
      </View>
      <View style={s.grid}>
        <Counter
          label="TT"
          value={stats.TT}
          onMinus={onTTMinus}
          onPlus={onTTPlus}
          color="#3b82f6" // Blue
        />
        <Counter
          label="EPB"
          value={stats.EPB}
          onMinus={onEPBMinus}
          onPlus={onEPBPlus}
          color="#8b5cf6" // Violet
        />
        <Counter
          label="BP"
          value={stats.BP}
          onMinus={onBPMinus}
          onPlus={onBPPlus}
          color="#ef4444" // Red
        />
        <Goal label="BUT (TR)" value={stats.TR} onGoal={onGoal} icon={ballIcon} />
      </View>
      <View style={[s.row, { marginTop: 4 }]}>
        <Kpi label="Conservation" value={d2(cons) + "%"} />
        <Kpi label="Progression" value={d2(prog) + "%"} />
        <Kpi label="Efficacité" value={d2(effic) + "%"} />
      </View>
    </View>
  );
}

function Counter({ label, value, onMinus, onPlus, color = "#3b82f6" }) {
  return (
    <View style={s.counter}>
      <Text style={s.counterLabel}>{label}</Text>
      <View style={s.counterRow}>
        <BtnMini text="−" onPress={onMinus} color="#e2e8f0" textColor="#475569" />
        <Text style={s.counterValue}>{String(value).padStart(2, "0")}</Text>
        <BtnMini text="+" onPress={onPlus} color={color} />
      </View>
    </View>
  );
}

function Goal({ label, value, onGoal, icon = "⚽" }) {
  return (
    <TouchableOpacity
      onPress={onGoal}
      activeOpacity={0.7}
      style={[s.counter, { borderColor: "#22c55e", backgroundColor: "#f0fdf4" }]}
    >
      <Text style={[s.counterLabel, { color: "#166534" }]}>{label}</Text>
      <View style={s.counterRow}>
        <Text style={[s.counterValue, { color: "#166534", marginRight: 8 }]}>
          {String(value).padStart(2, "0")}
        </Text>
        <Text style={{ fontSize: 24 }}>{icon}</Text>
      </View>
    </TouchableOpacity>
  );
}

function SportSelector({ selected, onSelect }) {
  const sports = [
    { id: 'Football', icon: '⚽', label: 'Football' },
    { id: 'Handball', icon: '🤾', label: 'Handball' },
    { id: 'Basketball', icon: '🏀', label: 'Basketball' },
  ];

  return (
    <View style={{ marginBottom: 0 }}>
      <Text style={s.label}>Nature de l'APS</Text>
      <View style={s.sportGrid}>
        {sports.map((sport) => {
          const isActive = selected === sport.id;
          return (
            <TouchableOpacity
              key={sport.id}
              onPress={() => onSelect(sport.id)}
              activeOpacity={0.7}
              style={[s.sportCard, isActive && s.sportCardActive]}
            >
              <Text style={{ fontSize: 24, marginBottom: 4 }}>{sport.icon}</Text>
              <Text style={[s.sportText, isActive && s.sportTextActive]}>{sport.label}</Text>
              {isActive && <View style={s.checkBadge}><Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>✓</Text></View>}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function TeamLevelModal({ visible, onClose, teamName, players, ratings, onUpdateRating, aps }) {
  const [helpLevel, setHelpLevel] = useState(null); // 1, 2, 3, 4

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
        {/* Header */}
        <View style={{ padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#e2e8f0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontSize: 14, color: '#64748b', fontWeight: '600' }}>Observation Individuelle</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: '#1e293b' }}>{teamName}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={{ padding: 8, backgroundColor: '#f1f5f9', borderRadius: 8 }}>
            <Text style={{ fontWeight: '700', color: '#334155' }}>Terminer</Text>
          </TouchableOpacity>
        </View>

        {/* Table Header */}
        <View style={{ flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#eff6ff' }}>
          <Text style={{ flex: 2, fontWeight: '700', color: '#94a3b8' }}>ÉLÈVE</Text>
          {[1, 2, 3, 4].map(n => (
            <TouchableOpacity key={n} onPress={() => setHelpLevel(n)} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <Text style={{ fontWeight: '800', color: '#3b82f6' }}>N{n}</Text>
                <Text style={{ fontSize: 10 }}>ℹ️</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* List */}
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {players.map((player, idx) => {
            // Fix: normalizeStudent handles both string/object, so keys match
            const currentLevel = ratings[normalizeStudent(player)];
            return (
              <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: '#f1f5f9', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                <Text style={{ flex: 2, fontWeight: '600', color: '#1e293b', paddingRight: 8 }} numberOfLines={1}>{getStudentName(player)}</Text>
                {[1, 2, 3, 4].map(n => {
                  const isSelected = currentLevel === n;
                  return (
                    <TouchableOpacity
                      key={n}
                      onPress={() => onUpdateRating(normalizeStudent(player), n)}
                      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 40 }}
                    >
                      <View style={{
                        width: 24, height: 24, borderRadius: 12, borderWidth: 2,
                        borderColor: isSelected ? '#2563eb' : '#cbd5e1',
                        alignItems: 'center', justifyContent: 'center',
                        backgroundColor: isSelected ? '#2563eb' : 'transparent'
                      }}>
                        {isSelected && <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>

        {/* Help Modal Overlay */}
        <LevelHelpModal
          visible={!!helpLevel}
          level={helpLevel}
          aps={aps}
          onClose={() => setHelpLevel(null)}
        />
      </View>
    </Modal>
  );
}


function Kpi({ label, value }) {
  return (
    <View style={s.kpi}>
      <Text style={s.kpiLabel}>{label}</Text>
      <Text style={s.kpiValue}>{value}</Text>
    </View>
  );
}

function Btn({ text, onPress, variant = "primary", style: styleProp, textStyle: textStyleProp }) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 40,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
    }).start();
  };

  const getColors = () => {
    switch (variant) {
      case "danger": return { bg: "#ef4444", text: "#fff", border: "#ef4444" };
      case "warning": return { bg: "#f59e0b", text: "#fff", border: "#f59e0b" };
      case "ghost": return { bg: "transparent", text: "#475569", border: "#cbd5e1", borderWidth: 2 };
      default: return { bg: "#1f2937", text: "#fff", border: "#1f2937" };
    }
  };

  const c = getColors();

  const baseStyle = {
    backgroundColor: c.bg,
    borderColor: c.border,
    borderWidth: variant === "ghost" ? 1.5 : 0, // Thinner border for ghost
    alignItems: 'center',
    justifyContent: 'center',
  };

  // Separation of layout styles vs visual styles
  const { flex, width, height, marginTop, marginBottom, marginLeft, marginRight, margin, alignSelf } = styleProp || {};
  const layoutStyle = { flex, width, height, marginTop, marginBottom, marginLeft, marginRight, margin, alignSelf };
  const visualStyle = { ...styleProp };
  // Remove layout keys from visual style to avoid duplication/confusion? allow overriding.
  // Actually, easiest is to apply `styleProp` to Animated.View AND reset flex on TouchableOpacity?
  // Correct approach: Animated.View gets the layout props. TouchableOpacity fills it.

  return (
    <Animated.View style={[layoutStyle, { transform: [{ scale }] }]}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={0.8}
        // Apply remainder of styles here (padding, etc)
        style={[s.btn, baseStyle, visualStyle, { flex: undefined, width: undefined, height: undefined, margin: undefined }]}
      >
        <Text style={[s.btnText3D, { color: c.text }, textStyleProp]}>{text}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

function BtnMini({ text, onPress, color = "#3b82f6", textColor = "#ffffff" }) {
  // Darken color for border
  // Simple hack: use same color but rely on the "3D" look container
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[s.btnMini, { backgroundColor: color, borderBottomColor: color + "AA" }]} // simplified darken
      activeOpacity={0.7}
    >
      <Text style={[s.btnMiniText, { color: textColor }]}>{text}</Text>
    </TouchableOpacity>
  );
}

const FloatingSaveBtn = ({ onPress }) => {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.05,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  return (
    <Animated.View style={[s.floatingContainer, { transform: [{ scale: pulse }] }]}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={s.floatingBtn}>
        {/* Light effect overlay */}
        <View style={s.btnGloss} />
        <Text style={s.floatingBtnText}>SAUVEGARDER ET CONTINUER ✨</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};


// ---------------------------------------------------------------------
// COMPOSANT SELECTEUR NIVEAU SCOLAIRE
// ---------------------------------------------------------------------
const SchoolLevelSelector = ({ selected, onSelect }) => {
  const levels = ["TC", "1er BAC", "2ème BAC"];
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
      {levels.map((lvl) => {
        const isActive = selected === lvl;
        return (
          <TouchableOpacity
            key={lvl}
            onPress={() => onSelect(lvl)}
            style={{
              flex: 1,
              backgroundColor: isActive ? "#3b82f6" : "#f1f5f9",
              paddingVertical: 12,
              borderRadius: 12,
              alignItems: "center",
              borderWidth: 1,
              borderColor: isActive ? "#2563eb" : "#e2e8f0",
            }}
          >
            <Text style={{
              fontWeight: "700",
              color: isActive ? "#fff" : "#64748b",
              fontSize: 13
            }}>
              {lvl}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

/* =================== Styles =================== */
const s = StyleSheet.create({
  // CLEAN MODERN THEME
  screen: { flex: 1, backgroundColor: "#f3f4f6" },
  center: { paddingHorizontal: 20, paddingVertical: 20 },

  teamNameBtn: {
    backgroundColor: "#ffffff",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  teamNameTxt: {
    fontSize: 18,
    fontWeight: "800",
  },

  titleContainer: { alignItems: "center", marginBottom: 32 },
  mainTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#111827",
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 16,
    color: "#4b5563",
    marginTop: 8,
    fontWeight: "500"
  },

  h1: { fontSize: 22, fontWeight: "700", marginBottom: 16, color: "#111827", textAlign: "center" },
  sub: { fontSize: 16, fontWeight: "700", color: "#334155", marginBottom: 4 }, // Smaller Subtitle
  label: { fontSize: 15, fontWeight: "900", color: "#111827", marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },

  // SOFT ELEVATION CARD
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },

  // CLEAN INPUTS
  input: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#e5e7eb",
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 20,
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  dateBox: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },

  // MODERN BUTTONS (Flat/Subtle)
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12, // Slightly smaller radius
    alignItems: "center",
    justifyContent: "center",
    width: "100%", // Explicit full width inside container
  },
  btn3D: {
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText3D: { fontSize: 14, fontWeight: "700", color: "#fff" }, // Smaller text default

  btnPrimary: { backgroundColor: "#1f2937" },
  btnWarning: { backgroundColor: "#f59e0b" },
  btnDanger: { backgroundColor: "#ef4444" },
  btnGhost: { backgroundColor: "transparent" },

  footer: { paddingVertical: 40, alignItems: "center" },
  footerText: { color: "#9ca3af", fontSize: 12, textAlign: "center", fontWeight: "500" },

  // Import Button - Neutral Blue
  importBtn: {
    backgroundColor: "#eff6ff",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: "#bfdbfe",
    borderStyle: "dashed",
  },
  importTxt: { color: "#2563eb", fontWeight: "700", fontSize: 15 },

  importInfo: {
    backgroundColor: "#f0fdf4",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#bbf7d0",
    marginBottom: 20,
    alignItems: 'center',
  },
  importTitle: { fontWeight: "700", color: "#166534", marginBottom: 2, fontSize: 14 },
  importSub: { color: "#374151", fontSize: 13 },
  importHint: { color: "#6b7280", fontSize: 13, marginBottom: 20, textAlign: 'center', fontStyle: 'italic' },

  // APS SELECTOR (Vertical Slim)
  sportGrid: { flexDirection: 'column', gap: 3 }, // Ultra tight
  sportCard: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 8, // Smaller radius
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6, // Very thin
    justifyContent: 'center',
    gap: 6,
  },
  sportCardActive: {
    backgroundColor: '#1f2937', // Dark Slate
    borderColor: '#1f2937',
  },
  sportText: { fontSize: 13, fontWeight: '700', color: '#64748b', letterSpacing: 0.5 },
  sportTextActive: { color: '#fff' },

  // FLOATING SAVE BUTTON - DARK GRAY + GLOSS
  floatingContainer: {
    alignItems: 'center',
    marginVertical: 10,
    shadowColor: "#1f2937",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  floatingBtn: {
    backgroundColor: "#334155",
    paddingVertical: 20,
    paddingHorizontal: 32,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "#475569",
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    width: "100%",
    maxWidth: 320,
  },
  btnGloss: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: '50%',
    backgroundColor: 'rgba(255,255,255,0.08)', // Subtle light top half
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  floatingBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    textAlign: 'center',
  },

  // Team Screen
  teamCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    paddingRight: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: "#e5e7eb"
  },
  addBtn: {
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: "#d1d5db",
    borderStyle: 'dashed',
  },
  addTxt: { color: "#4b5563", fontWeight: "600", fontSize: 14 },

  removeBtn: { padding: 10, marginLeft: 4 },
  removeTxt: { color: "#ef4444", fontWeight: "700", fontSize: 16 },

  bottomBar: {
    position: "absolute",
    left: 0, right: 0, bottom: 0,
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#f3f4f6",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 10,
  },
  bottomBarRow: { flexDirection: "row", alignItems: "center" },
  bottomChip: {
    backgroundColor: "#ecfdf5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: "#d1fae5"
  },
  bottomChipText: { fontSize: 12, color: "#047857", fontWeight: "700" },

  // Match Screen
  modalWrap: { flex: 1, backgroundColor: "#f3f4f6", padding: 20 },
  modalTitle: { fontSize: 24, fontWeight: "800", marginBottom: 20, color: "#111827", textAlign: 'center' },
  modalSearch: {
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 16,
    fontWeight: "500",
    color: "#111827",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 5
  },
  modalClose: {
    backgroundColor: "#e5e7eb",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 20,
  },
  modalCloseTxt: { fontWeight: "600", color: "#374151", fontSize: 14 },
  studentItem: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 24,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#f3f4f6",
  },
  studentItemTxt: { fontSize: 16, fontWeight: "600", color: "#1f293b", textAlign: "right" },

  matchRow: { flex: 1, flexDirection: "row", gap: 4, alignItems: 'stretch' }, // Very small gap
  sideCol: { flex: 1, justifyContent: 'space-between' },
  centerCol: { width: 220, alignItems: "center", justifyContent: "space-between", paddingVertical: 4 }, // Width 260 -> 220

  timer: {
    fontSize: 36, // 48 -> 36
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
    color: "#111827",
    marginBottom: 0,
    letterSpacing: -1,
  },
  score: {
    fontSize: 32, // 42 -> 32
    fontWeight: "800",
    color: "#111827",
    fontVariant: ["tabular-nums"],
  },

  badge: {
    paddingHorizontal: 6, paddingVertical: 4,
    borderRadius: 6,
    fontWeight: "700", fontSize: 10,
    overflow: "hidden", textTransform: "uppercase", letterSpacing: 0.5,
    borderWidth: 0
  },
  badgeOn: { backgroundColor: "#d1fae5", color: "#047857" },
  badgeReprise: { backgroundColor: "#fef3c7", color: "#b45309" },
  badgeOff: { backgroundColor: "#f3f4f6", color: "#9ca3af" },

  grid: { flexDirection: "column", gap: 4 }, // 6 -> 4

  // TABLE STYLES (Summary)
  table: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  tr: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    alignItems: "center",
    minHeight: 44,
  },
  thRow: {
    backgroundColor: "#f8fafc",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  td: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    fontSize: 13,
    color: "#334155",
    textAlign: "center",
  },
  th: {
    fontWeight: "700",
    color: "#1e293b",
    fontSize: 11, // Compact headers
    textTransform: "uppercase",
  },
  footRow: {
    backgroundColor: "#f1f5f9",
    borderTopWidth: 2,
    borderTopColor: "#cbd5e1",
  },
  cellFirst: {
    flex: 2.5, // Team name needs more space
    textAlign: "left",
    paddingLeft: 12,
    fontWeight: "600",
    color: "#0f172a",
  },
  counter: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingVertical: 4, // 6 -> 4
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counterLabel: { fontSize: 11, fontWeight: "700", color: "#4b5563", flex: 1, textAlign: 'left', textTransform: 'uppercase' },
  counterRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  counterValue: { fontSize: 18, fontWeight: "800", color: "#111827", minWidth: 20, textAlign: 'center' },

  kpi: {
    flex: 1,
    backgroundColor: "#f9fafb",
    borderRadius: 8,
    paddingVertical: 4, // 6 -> 4
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 2,
    borderWidth: 1,
    borderColor: "#f3f4f6"
  },
  kpiLabel: { fontSize: 9, fontWeight: '700', color: "#6b7280" }, // Smaller
  kpiValue: { fontSize: 12, fontWeight: "800", color: "#111827" },

  btnMini: {
    width: 28, height: 28, // 32 -> 28
    borderRadius: 8,
    alignItems: "center", justifyContent: "center",
    marginBottom: 0
  },
  btnMiniText: { color: "#fff", fontWeight: "bold", fontSize: 16 }, // 18 -> 16
});
