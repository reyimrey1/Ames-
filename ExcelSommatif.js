
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

// Coefficients officiels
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
  return 0;
};

export const exportSommativeExcel = async (data) => {
  try {
    const { schoolLevel, aps, students, date, classe, examNumber } = data;

    // DEBUG TRACE
    // Alert.alert("Debug Excel", `Data keys: ${Object.keys(data).join(',')}`);
    if (!students) throw new Error("Students list is undefined");

    const coeffs = SCORING_COEFFS[schoolLevel] || SCORING_COEFFS["TC"];

    const getName = (s) => {
      if (!s) return "Élève Inconnu";
      if (typeof s === 'string') return s;
      return s.name || (s.nom ? `${s.nom} ${s.prenom || ''}`.trim() : "") || s.eleve || s.nom || "Élève Inconnu";
    };

    // Alert.alert("Debug Excel", `Sorting ${students.length} students...`);
    // Keep original order (Massar compatibility)
    const sortedStudents = [...students];
    // If strict ID sort is needed later: .sort((a, b) => (parseInt(a.id) || 0) - (parseInt(b.id) || 0));

    // Helper for decimals (Excel friendly comma)
    const fmt = (num) => (typeof num === 'number' ? num.toFixed(2).replace('.', ',') : "0,00");

    let rowsHtml = "";
    // Alert.alert("Debug Excel", "Starting loop...");

    sortedStudents.forEach((s, idx) => {
      const isAbs = s.status && s.status.toLowerCase() !== 'present';
      const name = getName(s);

      let bg = "#fff";
      let rowContent = "";

      if (isAbs) {
        bg = "#fee2e2"; // Light red
        const statusText = (s.status || "ABSENT").toUpperCase();
        // Row: No grades, just status
        // We merged Status into the first notes column visually or just put it there
        // Columns: N°, Name, Indiv, Coll, Conc, Comp, Total
        rowContent = `
          <td style="border:1px solid #999; text-align:center">${idx + 1}</td>
          <td style="border:1px solid #999; text-align:left; font-weight:bold">${name}</td>
          <td style="border:1px solid #999; text-align:center; color:red; font-weight:bold">${statusText}</td>
          <td style="border:1px solid #999; text-align:center; background-color:#eee">-</td>
          <td style="border:1px solid #999; text-align:center; background-color:#eee">-</td>
          <td style="border:1px solid #999; text-align:center; background-color:#eee">-</td>
          <td style="border:1px solid #999; text-align:center; background-color:#eee">-</td>
        `;
      } else {
        const nIndiv = getIndivNote(s.level || 1, coeffs.indiv);
        const nColl = parseFloat(s.noteColl || 0);
        const nConc = parseFloat(s.noteConc || 0);
        const nComp = parseFloat(s.noteComp || 0);
        const total = nIndiv + nColl + nConc + nComp;

        rowContent = `
          <td style="border:1px solid #999; text-align:center">${idx + 1}</td>
          <td style="border:1px solid #999; text-align:left; font-weight:bold">${name}</td>
          <td style="border:1px solid #999; text-align:center">${fmt(nIndiv)}</td>
          <td style="border:1px solid #999; text-align:center">${fmt(nColl)}</td>
          <td style="border:1px solid #999; text-align:center">${fmt(nConc)}</td>
          <td style="border:1px solid #999; text-align:center">${fmt(nComp)}</td>
          <td style="border:2px solid #000; text-align:center; font-weight:bold; background-color:#F59E0B; font-size:14px;">${fmt(total)}</td>
        `;
      }

      rowsHtml += `
        <tr style="background-color:${bg}">
            ${rowContent}
        </tr>
      `;
    });

    // Build Final HTML
    const htmlContent = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40" dir="ltr">
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Calibri, sans-serif; }
          table { border-collapse: collapse; }
          .header { background-color: #1e3a8a; color: white; font-weight: bold; text-align: center; font-size: 16px; }
          .sub-header { background-color: #f3f4f6; font-weight: bold; text-align: left; padding: 5px; }
          .col-head { background-color: #dbeafe; font-weight: bold; text-align: center; border: 1px solid #999; vertical-align: middle; }
        </style>
      </head>
      <body>
        <table>
          <tr><td colspan="7" class="header" height="40">BILAN SOMMATIF - AMES</td></tr>
          
          <tr>
            <td colspan="4" class="sub-header">Classe: ${classe}</td>
            <td colspan="3" class="sub-header">Contrôle N°: ${examNumber || 1}</td>
          </tr>
          <tr>
            <td colspan="7" class="sub-header">Activité: ${aps} (${schoolLevel})</td>
          </tr>
          <tr>
             <td colspan="7" class="sub-header">Date: ${date}</td>
          </tr>
          <tr></tr>

          <tr>
            <td class="col-head" width="50">N°</td>
            <td class="col-head" width="250">Nom et Prénom</td>
            <td class="col-head" width="100">Indiv (/${coeffs.indiv})</td>
            <td class="col-head" width="100">Coll (/${coeffs.coll})</td>
            <td class="col-head" width="100">Conc (/${coeffs.concept})</td>
            <td class="col-head" width="100">Comp (/${coeffs.comp})</td>
            <td class="col-head" width="100">NOTE /20</td>
          </tr>

          ${rowsHtml}

          <tr></tr>
          <tr>
            <td colspan="6" style="text-align:right; font-weight:bold; color:red">⚠ Copiez la colonne jaune et collez-la dans votre Excel Massar ←</td>
            <td style="border:2px dashed red; text-align:center; color:red; font-weight:bold">COPIER</td>
          </tr>
          <tr>
            <td colspan="7" style="text-align:center; color:#666; font-size:10px;">Généré par AMES</td>
          </tr>
        </table>
      </body>
      </html>
    `;

    // Save as .xls (Trick for HTML content)
    const sanitize = (v) => (v || '').toString().trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9\-_. ]/g, '');
    const fileName = `Note_${sanitize(classe)}_${sanitize(aps)}_CC${examNumber || 1}.xls`;
    const uri = FileSystem.cacheDirectory + fileName;

    await FileSystem.writeAsStringAsync(uri, htmlContent, { encoding: FileSystem.EncodingType.UTF8 });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: "application/vnd.ms-excel",
        dialogTitle: "Partager vers Excel"
      });
    } else {
      Alert.alert("Succès", "Fichier généré : " + uri);
    }

  } catch (e) {
    console.error("Excel Error:", e);
    Alert.alert("Erreur", "Impossible de générer le fichier Excel.");
  }
};
