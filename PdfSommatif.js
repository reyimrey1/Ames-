
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';

// Coefficients officiels (Rappel)
const SCORING_COEFFS = {
    "TC": { indiv: 6, coll: 6, concept: 3, comp: 5 },
    "1BAC": { indiv: 6, coll: 7, concept: 3, comp: 4 },
    "2BAC": { indiv: 7, coll: 7, concept: 3, comp: 3 },
};

const getIndivNote = (level, maxPoints) => {
    if (level === 1) return maxPoints * 0.35;
    if (level === 2) return maxPoints * 0.55;
    if (level === 3) return maxPoints * 0.80;
    if (level === 4) return maxPoints;
    return 0; // Fallback
};

export const exportSommativePDF = async (data) => {
    try {
        console.log("Starting PDF Generation...", JSON.stringify(data).slice(0, 200));
        const { schoolLevel, aps, students, date, classe } = data;

        if (!students || students.length === 0) {
            throw new Error("Aucun élève à exporter.");
        }

        const coeffs = SCORING_COEFFS[schoolLevel] || SCORING_COEFFS["TC"];

        // Helper to get name (Standardized)
        const getName = (s) => {
            if (!s) return "Élève Inconnu";
            if (typeof s === 'string') return s;
            return s.name || (s.nom ? `${s.nom} ${s.prenom || ''}`.trim() : "") || s.eleve || s.nom || "Élève Inconnu";
        };

        // Sort students by name
        const sortedStudents = [...students].sort((a, b) => getName(a).localeCompare(getName(b)));
        const presentCount = sortedStudents.filter(s => !s.status || s.status === 'present').length;

        const rowsHtml = sortedStudents.map((s, index) => {
            const isAbs = s.status && s.status !== 'present';
            const displayName = getName(s);

            if (isAbs) {
                const statusLower = (s.status || "").toLowerCase();
                let color = '#fee2e2'; // Abs default (redish)
                let textColor = '#dc2626';

                if (statusLower.includes('malade')) { color = '#fef3c7'; textColor = '#d97706'; } // Yellow
                if (statusLower.includes('dispens') || statusLower.includes('bless')) { color = '#f3f4f6'; textColor = '#4b5563'; } // Gray

                return `
        <tr style="background-color: ${color}">
            <td style="text-align: center;">${index + 1}</td>
            <td style="font-weight: bold; text-align: left; padding-left: 8px;">${displayName}</td>
            <td colspan="6" style="text-align: center; color: ${textColor}; font-weight: bold; font-style: italic; letter-spacing: 2px;">
                ${(s.status || "ABSENT").toUpperCase()}
            </td>
        </tr>
        `;
            }

            const nIndiv = getIndivNote(s.level || 1, coeffs.indiv);
            const nColl = parseFloat(s.noteColl || 0);
            const nProc = nIndiv + nColl;
            const nConc = parseFloat(s.noteConc || 0);
            const nComp = parseFloat(s.noteComp || 0);
            const total = nProc + nConc + nComp;

            // Logic for color coding notes weak/strong
            const cellColor = (val, max) => (val < max / 2 ? '#fff1f2' : '#f0f9ff');

            return `
    <tr>
        <td style="text-align: center;">${index + 1}</td>
        <td style="font-weight: bold; text-align: left; padding-left: 8px;">${displayName}</td>
        
        <!-- Procédural -->
        <td style="text-align: center; background-color: ${cellColor(nIndiv, coeffs.indiv)}">${nIndiv.toFixed(2)}</td>
        <td style="text-align: center; background-color: ${cellColor(nColl, coeffs.coll)}">${nColl.toFixed(2)}</td>
        <td style="text-align: center; font-weight: bold; background-color: #e0f2fe">${nProc.toFixed(2)}</td>

        <!-- Autres -->
        <td style="text-align: center;">${nConc.toFixed(2)}</td>
        <td style="text-align: center;">${nComp.toFixed(2)}</td>

        <!-- Final -->
        <td style="text-align: center; font-weight: bold; background-color: #1e293b; color: white;">${total.toFixed(2)}</td>
    </tr>
    `;
        }).join('');

        const html = `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
        <meta charset="UTF-8">
        <style>
            @page { margin: 15px; }
            body { font-family: Helvetica, sans-serif; font-size: 11px; color: #1e293b; }
            h1 { text-align: center; color: #1e3a8a; margin-bottom: 5px; text-transform: uppercase; font-size: 18px; }
            h2 { text-align: center; font-size: 14px; margin-top: 0; color: #475569; margin-bottom: 20px; }
            
            .meta-box { border: 1px solid #cbd5e1; padding: 10px; margin-bottom: 20px; background-color: #f8fafc; display: flex; justify-content: space-between; border-radius: 6px; }
            .meta-item { font-weight: bold; }

            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            th, td { border: 1px solid #94a3b8; padding: 6px 4px; }
            th { background-color: #f1f5f9; text-transform: uppercase; font-size: 9px; color: #334155; }
            
            .footer { position: fixed; bottom: 10px; left: 0; right: 0; text-align: center; font-size: 9px; color: #94a3b8; }
        </style>
    </head>
    <body>

        <h1>Bilan Sommatif • EPS</h1>
        <h2>${aps} • ${schoolLevel}</h2>

        <div class="meta-box">
            <span class="meta-item">Classe : ${classe}</span>
            <span class="meta-item">Date : ${date}</span>
            <span class="meta-item">Présents : ${presentCount} / ${students.length}</span>
        </div>

        <table>
            <thead>
                <tr>
                    <th width="5%" rowspan="2">N°</th>
                    <th width="30%" rowspan="2">Nom et Prénom</th>
                    <th colspan="3">Connaissances Procédurales</th>
                    <th width="10%" rowspan="2">Conc.<br>/${coeffs.concept}</th>
                    <th width="10%" rowspan="2">Comp.<br>/${coeffs.comp}</th>
                    <th width="10%" rowspan="2" style="background-color: #1e293b; color: white;">Note<br>/20</th>
                </tr>
                <tr>
                    <th width="10%">Indiv<br>/${coeffs.indiv}</th>
                    <th width="10%">Coll<br>/${coeffs.coll}</th>
                    <th width="10%">Total</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml}
            </tbody>
        </table>

        <div class="footer">
            Généré par AMES - Application de Mesure et d'Évaluation Sportive
        </div>

    </body>
    </html>
  `;

        try {
            const { uri } = await Print.printToFileAsync({ html });
            // Partager
            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
            }
        } catch (e) {
            console.error("PDF Export Error: ", e);
        }
    } catch (outerErr) {
        console.error("CRITICAL PDF GENERATION ERROR:", outerErr);
        throw outerErr; // Re-throw to be caught by MainApp
    }
};
