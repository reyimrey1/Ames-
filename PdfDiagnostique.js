import { Alert } from 'react-native';
import { printToFileAsync } from 'expo-print';
import * as Sharing from 'expo-sharing';
import { SCHOOL_LEVELS_DATA, APS_DATA } from './PedagogicalData';

// Utilitaires locaux
const d2 = (x) => (isFinite(x) ? Number(x).toFixed(2) : "0.00");

const sanitizeName = (str, fallback) =>
  (str && str.trim() ? str.trim() : fallback)
    .replace(/\s+/g, "_")
    .replace(/[^\w\-]+/g, "");

/**
 * Génère le DOSSIER PÉDAGOGIQUE (Style Athletismart Premium)
 * @param {Object} params - Toutes les données nécessaires
 */
export async function exportDidacticPDF(params) {
  try {
    const {
      schoolLevel, // ex: "TC", "1BAC", "2BAC", "TCS"
      aps,         // ex: "Basketball", "Handball"
      classRows,   // Stats collectives (filtrées ou non)
      rows,        // Stats fallback
      classTotals, // Totaux
      totals,      // Totaux fallback
      students,    // Liste d'élèves { nom, prenom }
      individualRatings, // Objet { "Nom Prenom": 1|2|3 }
      schoolName,
      profName,
      classe,
      date,
      module,
      nonEvalReasons = {} // Default empty
    } = params;

    // 1. DATA PREPARATION (Safe Access)
    const currentLevel = schoolLevel || "TC";
    const lvlData = SCHOOL_LEVELS_DATA[currentLevel] || {};
    const apsData = APS_DATA[aps] || APS_DATA["Basketball"]; // Fallback if APS not found

    const effectiveRows = (classRows && classRows.length) ? classRows : (rows || []);
    const effectiveTotals = (classRows && classRows.length) ? classTotals : (totals || { EPB: 0, BP: 0, TT: 0, TR: 0, cons: 0, prog: 0, effic: 0 });

    const safeStudents = students || [];

    // --- CALCULATION LOGIC (Qualitative Analysis) ---
    const consLoss = isFinite(effectiveTotals.cons) ? effectiveTotals.cons : 0; // This is BP/EPB % (Loss Rate)
    const consRetention = Math.max(0, 100 - consLoss); // This is Retention Rate (100 - Loss)

    const prog = isFinite(effectiveTotals.prog) ? effectiveTotals.prog : 0;
    const effic = isFinite(effectiveTotals.effic) ? effectiveTotals.effic : 0;

    const qualifConservation = (retention) => {
      // Thresholds inverted: 
      // Old: Loss >= 70 (Retention <= 30) -> Faible
      // Old: Loss >= 55 (Retention <= 45) -> Moyen
      if (retention <= 30) return { niveau: "faible", desc: "les élèves perdent très souvent le ballon (passes imprécises, réceptions manquées...)." };
      if (retention <= 45) return { niveau: "moyen", desc: "la fréquence des balles perdues reste importante, même si certaines séquences sont mieux maîtrisées." };
      return { niveau: "satisfaisant", desc: "le ballon est globalement bien conservé, les pertes restent limitées." };
    };

    const qualifProgression = (value) => {
      if (value >= 40) return { niveau: "bon", desc: "le groupe transforme régulièrement la conservation de balle en situations offensives." };
      if (value >= 25) return { niveau: "moyen", desc: "la progression vers la cible est irrégulière." };
      return { niveau: "faible", desc: "le groupe progresse peu vers la cible, la balle circule difficilement vers l'avant." };
    };

    const qualifEfficacite = (value) => {
      if (value >= 40) return { niveau: "bon", desc: "les tirs sont globalement efficaces." };
      if (value >= 25) return { niveau: "moyen", desc: "l'efficacité au tir est irrégulière : alternance de réussites et d'échecs." };
      return { niveau: "faible", desc: "de nombreuses occasions sont manquées : problème d'adresse ou de choix de tir." };
    };

    const qc = qualifConservation(consRetention);
    const qp = qualifProgression(prog);
    const qe = qualifEfficacite(effic);

    const syntheseConservation = `Le taux de conservation (Ballons conservés/EPB) est de ${d2(consRetention)} %. Ce résultat traduit un niveau ${qc.niveau} : ${qc.desc}`;
    const syntheseProgression = `La moyenne du groupe en progression vers la cible (TT/EPB) est de ${d2(prog)} %. Le niveau est ${qp.niveau} : ${qp.desc}`;
    const syntheseEfficacite = `L'efficacité à la finalisation (TR/TT) est de ${d2(effic)} %. Le niveau est ${qe.niveau} : ${qe.desc}`;
    const analyseCollectiveText = `Globalement, le groupe présente un profil ${qc.niveau} en conservation, ${qp.niveau} en progression et ${qe.niveau} en efficacité à la finalisation. Ces résultats permettent de cibler les priorités pour le prochain cycle d'apprentissage.`;

    // Team Analysis Generation
    const analyseEquipesHtml = effectiveRows.map(r => {
      const consTeam = Math.max(0, 100 - (r.cons || 0));
      const progTeam = r.prog || 0;
      const efficTeam = r.effic || 0;

      const qcTeam = qualifConservation(consTeam);
      const qpTeam = qualifProgression(progTeam);
      const qeTeam = qualifEfficacite(efficTeam);

      return `
        <div style="margin-bottom: 10px; font-size: 11px; border-left: 3px solid #bfdbfe; padding-left: 8px;">
           <div style="font-weight: bold; color: #1e3a8a; margin-bottom: 2px;">${r.equipe}</div>
           <div style="margin-bottom: 2px;">• <strong>Conservation ${qcTeam.niveau} (${d2(consTeam)}%) :</strong> <span style="color: #555;">${qcTeam.desc}</span></div>
           <div style="margin-bottom: 2px;">• <strong>Progression ${qpTeam.niveau} (${d2(progTeam)}%) :</strong> <span style="color: #555;">${qpTeam.desc}</span></div>
           <div>• <strong>Efficacité ${qeTeam.niveau} (${d2(efficTeam)}%) :</strong> <span style="color: #555;">${qeTeam.desc}</span></div>
        </div>`;
    }).join('');

    // Progress bar width clamping
    const wCons = Math.min(100, Math.max(0, consRetention));
    const wProg = Math.min(100, Math.max(0, prog));
    const wEffic = Math.min(100, Math.max(0, effic));

    // 1b. GROUP CALCULATION
    const getName = (s) => {
      if (!s) return "Inconnu";
      if (typeof s === 'string') return s;
      return s.name || (s.nom ? `${s.nom} ${s.prenom || ''}`.trim() : "") || s.eleve || s.nom || "Élève sans nom";
    };

    const group1 = [];
    const group2 = [];

    safeStudents.forEach(s => {
      const name = getName(s);
      // Normalize lookup Key
      const lookupName = name.trim();

      const lvl = individualRatings[lookupName] || 0;
      if (lvl === 1 || lvl === 2) group1.push(name);
      if (lvl === 3 || lvl === 4) group2.push(name);
    });

    const group1Names = group1.length ? group1.join(', ') : "Aucun élève identifié.";
    const group2Names = group2.length ? group2.join(', ') : "Aucun élève identifié.";

    // 5. DIAGNOSTIC INDIVIDUEL (Helper Function)
    const renderIndivRows = () => {
      return safeStudents.map(s => {
        const name = getName(s);
        // Robust Lookup
        const normalizeKey = (str) => String(str || "").replace(/\s+/g, ' ').trim();
        const key = normalizeKey(name);

        // Check reason (Status injected from MainApp OR lookup)
        const reason = s.status || nonEvalReasons[key] || nonEvalReasons[name] || nonEvalReasons[name.trim()] || null;
        const level = individualRatings[name.trim()] || 0;

        if (reason) {
          // Color Mapping
          const rLower = reason.toLowerCase();
          let bg = "#fff";
          let color = "#333";

          if (rLower.includes("absent")) { bg = "#fee2e2"; color = "#991b1b"; }
          else if (rLower.includes("dispens")) { bg = "#f1f5f9"; color = "#475569"; }
          else if (rLower.includes("bless")) { bg = "#ffedd5"; color = "#9a3412"; }
          else if (rLower.includes("malade")) { bg = "#fef3c7"; color = "#92400e"; }

          return `
              <tr style="background-color: ${bg}; border-bottom: 1px solid ${bg};">
                 <td class="left-align" style="font-weight: bold; color: ${color};">
                    ${name}
                 </td>
                 <td colspan="3" style="font-weight: bold; font-size: 12px; color: ${color}; text-transform: uppercase; text-align: center; vertical-align: middle; letter-spacing: 1px;">
                    ${reason}
                 </td>
              </tr>`;
        }

        const levelIndex = level > 0 ? level - 1 : -1;
        const levelInfo = (levelIndex >= 0 && apsData.niveaux && apsData.niveaux[levelIndex]) ? apsData.niveaux[levelIndex] : null;

        let statusText = "-";
        let statusClass = "";
        let analysisText = "-";

        if (level === 1) { statusText = "Non Acquis / Débutant"; statusClass = "lvl-non"; }
        else if (level === 2) { statusText = "En cours d'acquisition"; statusClass = "lvl-encours"; }
        else if (level === 3) { statusText = "Acquis / Initié"; statusClass = "lvl-acquise"; }
        else if (level >= 4) { statusText = "Maîtrise / Expert"; statusClass = "lvl-acquise"; }

        if (level === 0) {
          statusText = "Non Observé";
          statusClass = "lvl-non";
          analysisText = `<span style="color:#999; font-style:italic;">Pas de niveau attribué.</span>`;
        }

        if (levelInfo) {
          const principes = levelInfo.principes ? levelInfo.principes.slice(0, 2).map(p => `• ${p}`).join("<br/>") : "Non spécifiés";
          const habiletes = levelInfo.habiletes ? levelInfo.habiletes.join(", ") : "Non spécifiées";
          analysisText = `
               <div style="margin-bottom: 4px;">
                 <strong>Principes à faire émerger :</strong><br/>
                 <span style="color: #4b5563;">${principes}</span>
               </div>
               <div>
                 <strong>Habilités concernées :</strong><br/>
                 <span style="color: #047857;">${habiletes}</span>
               </div>
             `;
        } else if (level > 0) {
          analysisText = "Niveau enregistré mais données descriptives non disponibles.";
        }

        return `
           <tr>
             <td class="left-align"><strong>${name}</strong></td>
             <td>
               ${level > 0 ? `<span class="level-badge ${statusClass}" style="background-color: ${levelInfo?.color || '#555'}">Niveau ${level}</span>` : '<span style="color:#ccc;">-</span>'}
             </td>
             <td style="font-weight: bold; font-size: 10px;">${statusText}</td>
             <td class="left-align" style="font-size: 9px; vertical-align: top;">
               ${analysisText}
             </td>
           </tr>`;
      }).join('');
    };

    // 2. HTML CONTENT
    const html = `
    <html>
      <head>
        <style>
          @page { margin: 20mm 15mm; }
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1f2937; max-width: 900px; margin: auto; }
          
          .main-title { color: #1e3a8a; font-size: 28px; font-weight: 900; text-transform: uppercase; margin-bottom: 4px; }
          .sub-title { color: #1e40af; font-size: 16px; font-weight: 600; margin-bottom: 30px; letter-spacing: 1px; }
          
          h2 { 
            background-color: #1e3a8a; 
            color: #fff; 
            font-size: 16px; 
            padding: 8px 12px; 
            border-radius: 4px; 
            margin-top: 30px; 
            margin-bottom: 16px; 
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          
          h3 { color: #1e3a8a; font-size: 14px; margin-top: 16px; margin-bottom: 8px; border-bottom: 1px solid #bfdbfe; padding-bottom: 4px; }
          
          p, li { font-size: 12px; line-height: 1.5; text-align: justify; margin-bottom: 8px; }
          
          .header-info { display: flex; justify-content: space-between; font-size: 11px; color: #4b5563; margin-bottom: 20px; border-bottom: 1px solid #e5e7eb; padding-bottom: 10px; }
          .header-info strong { color: #111827; }

          .blue-box { background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 16px; margin-bottom: 24px; }
          .blue-box-title { color: #1e40af; font-weight: 800; font-size: 13px; margin-bottom: 6px; }
          
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px; text-align: center; }
          th { background-color: #1e3a8a; color: white; font-weight: bold; text-transform: uppercase; font-size: 10px; }
          tr:nth-child(even) { background-color: #f8fafc; }
          .left-align { text-align: left; padding-left: 8px; }
          
          .card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-bottom: 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
          .bar-track { width: 100%; background: #e5e7eb; border-radius: 99px; height: 8px; margin-top: 4px; overflow: hidden; }
          .bar-fill { height: 100%; background: #2563eb; border-radius: 99px; }
          .bar-label { font-size: 10px; color: #6b7280; margin-top: 2px; text-align: right; }
          
          .didactic-table { table-layout: fixed; width: 100%; font-size: 9px; }
          .didactic-table td { text-align: left; vertical-align: top; }
          .didactic-table li { text-align: left; margin-bottom: 2px; font-size: 9px; line-height: 1.3; }
          .didactic-table th { font-size: 9px; }

          .level-badge { display: inline-block; padding: 2px 6px; border-radius: 4px; color: #fff; font-weight: bold; font-size: 10px; }
          .lvl-acquise { background-color: #16a34a; }
          .lvl-encours { background-color: #ca8a04; }
          .lvl-non { background-color: #dc2626; }
        </style>
      </head>
      <body>
      
        <div class="header-info">
          <div>
            <strong>ÉTABLISSEMENT :</strong> ${schoolName || "..."}
          </div>
          <div style="text-align: right;">
             <strong>PROFESSEUR :</strong> ${profName || "..."}<br/>
             CLASSE : <strong>${classe || "..."}</strong> — DATE : <strong>${new Date().toLocaleString()}</strong>
          </div>
        </div>

        <div style="text-align: center;">
          <div class="main-title">INTERPRÉTATION, ANALYSE<br/>ET TRAITEMENT DIDACTIQUE</div>
          <div class="sub-title">BILAN DIAGNOSTIQUE & PROSPECTIVE DE CYCLE</div>
        </div>

        <div class="blue-box">
          <div style="display: flex; gap: 20px;">
            <div style="flex: 1;">
               <div class="blue-box-title">OBJECTIF TERMINAL D'INTÉGRATION (OTI)</div>
               <p style="margin: 0; font-style: italic;">"${lvlData.oti || "Non défini"}"</p>
            </div>
            <div style="width: 1px; background-color: #bfdbfe;"></div>
            <div style="flex: 1;">
               <div class="blue-box-title">OBJECTIF TERMINAL DE CYCLE (OTC)</div>
               <p style="margin: 0; font-style: italic;">"${lvlData.otc || "Non défini"}"</p>
               <div style="margin-top: 8px; font-weight: bold; color: #1e40af;">
                 ${module || "Module Standard"}
               </div>
            </div>
          </div>
        </div>

        <!-- 1. DEFINITION -->
        <h2>1. DÉFINITION & LOGIQUE INTERNE</h2>
        <p><strong>Définition :</strong> ${(apsData.definition || "").replace(/\n/g, ' ')}</p>
        <p><strong>Logique Interne :</strong> ${(apsData.logiqueInterne || "").replace(/\n/g, ' ')}</p>

        <!-- 2. PROBLÈMES FONDAMENTAUX -->
        <h2>2. PROBLÈMES FONDAMENTAUX</h2>
        ${(apsData.problemesFondamentaux || []).map(pb => `
          <div style="margin-bottom: 8px;">
            <strong>➢ ${pb.title}</strong>
            <p style="margin-left: 14px; margin-top: 2px; color: #555;">${pb.content}</p>
          </div>
        `).join('')}

        <!-- 3. REPÈRES DE PROGRESSIVITÉ -->
        <h2>3. REPÈRES DE PROGRESSIVITÉ (MODÉLISATION)</h2>
        ${apsData.niveaux ? `
          <table class="didactic-table">
            <thead>
              <tr>
                <th style="width: 10%;">Aspect</th>
                ${apsData.niveaux.map(lvl => `<th style="background-color: ${lvl.color || '#333'};">${lvl.nom}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="background-color: #f1f5f9; font-weight: bold;">Porteur de Balle</td>
                ${apsData.niveaux.map(lvl => `<td>${lvl.comportement.pb}</td>`).join('')}
              </tr>
              <tr>
                <td style="background-color: #f1f5f9; font-weight: bold;">Non Porteur</td>
                ${apsData.niveaux.map(lvl => `<td>${lvl.comportement.npb}</td>`).join('')}
              </tr>
              <tr>
                <td style="background-color: #f1f5f9; font-weight: bold;">Jeu Collectif</td>
                ${apsData.niveaux.map(lvl => `<td>${lvl.comportement.jeu}</td>`).join('')}
              </tr>
              <tr>
                <td style="background-color: #fee2e2; font-weight: bold; color: #991b1b;">Obstacles</td>
                ${apsData.niveaux.map(lvl => `
                  <td style="background-color: #fef2f2;">
                    <ul style="margin: 0; padding-left: 10px; list-style-type: circle;">
                      ${lvl.obstacles.map(o => `<li>${o}</li>`).join('')}
                    </ul>
                  </td>`).join('')}
              </tr>
              <tr>
                <td class="left-align" style="background-color: #dcfce7; font-weight: bold; color: #166534;">Remédiations</td>
                ${apsData.niveaux.map(lvl => `
                  <td class="left-align" style="vertical-align: top; background-color: #f0fdf4;">
                    <ul style="margin: 0; padding-left: 10px; list-style-type: square;">
                      ${lvl.remediations.map(r => `<li>${r}</li>`).join('')}
                    </ul>
                  </td>`).join('')}
              </tr>
            </tbody>
          </table>
        ` : `<p>Modèle non disponible.</p>`}

        <!-- 4. ANALYSE COLLECTIVE -->
        <h2>4. ANALYSE COLLECTIVE ET SYNTHÈSE</h2>
        <h3>Bilan Quantitatif</h3>
        <table>
          <thead>
            <tr>
              <th class="left-align">ÉQUIPE</th>
              <th>EPB</th><th>BP</th><th>TT</th><th>TR</th><th>% CON</th><th>% PRO</th><th>% EFF</th>
            </tr>
          </thead>
          <tbody>
            ${effectiveRows.map(r => `
              <tr>
                <td class="left-align"><strong>${r.equipe}</strong></td>
                <td>${r.EPB}</td><td>${r.BP}</td><td>${r.TT}</td><td>${r.TR}</td>
                <td>${d2(Math.max(0, 100 - (r.cons || 0)))}%</td><td>${d2(r.prog)}%</td><td>${d2(r.effic)}%</td>
              </tr>
            `).join('')}
            <tr style="background-color: #e2e8f0; font-weight: 800;">
              <td class="left-align">TOTAL</td>
              <td>${effectiveTotals.EPB}</td><td>${effectiveTotals.BP}</td><td>${effectiveTotals.TT}</td><td>${effectiveTotals.TR}</td>
              <td>${d2(consRetention)}%</td><td>${d2(effectiveTotals.prog)}%</td><td>${d2(effectiveTotals.effic)}%</td>
            </tr>
          </tbody>
        </table>

         <h3>Analyse Synthétique</h3>
         <div class="card">
            <div style="margin-bottom: 12px;">
              <strong>• Conservation :</strong> ${syntheseConservation}
              <div class="bar-track"><div class="bar-fill" style="width: ${wCons}%"></div></div>
            </div>
            <div style="margin-bottom: 12px;">
              <strong>• Progression :</strong> ${syntheseProgression}
              <div class="bar-track"><div class="bar-fill" style="width: ${wProg}%"></div></div>
            </div>
            <div style="margin-bottom: 12px;">
              <strong>• Efficacité :</strong> ${syntheseEfficacite}
              <div class="bar-track"><div class="bar-fill" style="width: ${wEffic}%"></div></div>
            </div>
            <div style="margin-top: 16px; border-top: 1px dashed #e5e7eb; padding-top: 12px;">
               <strong>➢ Profil des équipes :</strong>
               <div style="margin-top: 6px; margin-left: 8px;">${analyseEquipesHtml}</div>
            </div>
            <div style="margin-top: 16px; border-top: 1px dashed #e5e7eb; padding-top: 12px;">
               <strong>➢ Lecture Globale :</strong> ${analyseCollectiveText}
            </div>
         </div>

        <!-- 5. DIAGNOSTIC INDIVIDUEL -->
        <div style="page-break-before: always;"></div>
        <h2>5. DIAGNOSTIC INDIVIDUEL</h2>
        <table>
          <thead>
            <tr>
              <th class="left-align" style="width: 25%;">NOM ET PRÉNOM</th>
              <th style="width: 15%;">NIVEAU OBSERVÉ</th>
              <th style="width: 15%;">STATUT</th>
              <th class="left-align" style="width: 45%;">ANALYSE & REMÉDIATION</th>
            </tr>
          </thead>
          <tbody>
            ${renderIndivRows()}
          </tbody>
        </table>
        
        <!-- 6. MACRO -->
         <div style="page-break-before: always;"></div>
         <h2>6. ANALYSE MACROSCOPIQUE & CHOIX DIDACTIQUES</h2>
         ${(() => {
        const macro = apsData.analyseMacroscopique || { constat: {}, transformation: { student: [], aim: [] }, strategie: "" };
        const constatText = wCons < 50
          ? (macro.constat.bad || "Niveau fragile. Centration sur le ballon.")
          : (macro.constat.good || "Niveau débrouillé. Début de décentration.");

        return `
         <div class="card">
            <div style="font-size: 11px; margin-bottom: 12px;">
              <strong>• Constat :</strong><br/>
              <span style="color: #4b5563;">${constatText}</span>
            </div>
            <div style="margin-top: 10px; border-top: 1px dotted #ccc; padding-top: 10px;">
               <strong>• Projet de Transformation :</strong>
               <table class="didactic-table" style="width: 100%; border: none; margin-top: 5px;">
                 <tr>
                     <td style="width: 45%; background-color: #fef2f2; padding: 8px; border: 1px solid #fee2e2; border-radius: 6px;">
                         <strong style="color: #991b1b;">CE QUE FAIT L'ÉLÈVE</strong><br/>
                         <ul style="margin: 4px 0 0 10px; padding: 0; color: #7f1d1d; list-style-type: circle;">
                            ${(macro.transformation.student || []).map(i => `<li>${i}</li>`).join('')}
                         </ul>
                     </td>
                     <td style="width: 10%; text-align: center; font-size: 20px; font-weight: bold; color: #3b82f6; border: none;">➡</td>
                     <td style="width: 45%; background-color: #eff6ff; padding: 8px; border: 1px solid #dbeafe; border-radius: 6px;">
                          <strong style="color: #1e40af;">CE QU'IL FAUT VISER</strong><br/>
                          <ul style="margin: 4px 0 0 10px; padding: 0; color: #1e3a8a; list-style-type: disc;">
                            ${(macro.transformation.aim || []).map(i => `<li>${i}</li>`).join('')}
                         </ul>
                     </td>
                 </tr>
               </table>
            </div>
            <div style="margin-top: 12px; background-color: #f0fdf4; padding: 8px; border-radius: 6px; border: 1px solid #bbf7d0;">
                <strong style="color: #166534;">Stratégie Pédagogique :</strong>
                <p style="margin: 4px 0 0 0; color: #14532d;">${macro.strategie || "À définir..."}</p>
            </div>
         </div>`;
      })()
      }

        <!-- 7. GROUPES -->
        <h2>7. GROUPES DE BESOINS</h2>
        <div style="display: flex; gap: 12px;">
           <div class="card" style="flex: 1;">
             <div style="background-color: #fee2e2; color: #991b1b; font-weight: bold; padding: 4px 8px; margin-bottom: 4px;">GROUPE 1 (Niveau 1-2)</div>
             <div style="padding: 4px;"><strong>Élèves :</strong> ${group1Names}</div>
           </div>
           <div class="card" style="flex: 1;">
             <div style="background-color: #dbeafe; color: #1e40af; font-weight: bold; padding: 4px 8px; margin-bottom: 4px;">GROUPE 2 (Niveau 3-4)</div>
             <div style="padding: 4px;"><strong>Élèves :</strong> ${group2Names}</div>
           </div>
        </div>

        <!-- 8. PROJET & SEQUENCES -->
        <div style="page-break-before: always;"></div>
        <h2>8. PROJET DE TRAVAIL & LEÇONS</h2>
        ${(() => {
        const seq = apsData.sequences || { s1s2: {}, s3s5: {}, s6s8: {}, s9s10: {}, sr: "" };
        return `
        <div class="card">
           <div style="margin-bottom: 8px;"><strong>Compétence Visée :</strong> ${(lvlData.competences || ["Mobiliser ses ressources..."]).join(', ')}</div>
           <table style="width:100%; margin-top:10px;">
              <thead><tr><th style="width:10%;">SÉANCE</th><th style="width:60%;">CONTENU</th><th style="width:30%;">ÉVALUATION</th></tr></thead>
              <tbody>
                <tr><td><strong>S1-S2</strong></td><td class="left-align">${seq.s1s2.title || "Obs"}</td><td class="left-align">${seq.s1s2.eval || "Diag"}</td></tr>
                <tr><td><strong>S3-S5</strong></td><td class="left-align">${seq.s3s5.title || "M1"}</td><td class="left-align">${seq.s3s5.eval || "Form"}</td></tr>
                <tr><td><strong>S6-S8</strong></td><td class="left-align">${seq.s6s8.title || "M2"}</td><td class="left-align">${seq.s6s8.eval || "Form"}</td></tr>
                <tr><td><strong>S9-S10</strong></td><td class="left-align">${seq.s9s10.title || "Bilan"}</td><td class="left-align">${seq.s9s10.eval || "Somm"}</td></tr>
              </tbody>
           </table>
        </div>`;
      })()
      }
      </body>
    </html>
    `;

    // 3. PRINT
    const { uri } = await printToFileAsync({ html });
    const filename = `Rapport_Didactique_${sanitizeName(classe || "Classe", "Classe")}.pdf`;

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: filename });
    } else {
      Alert.alert("Succès", `PDF généré: ${uri}`);
    }

  } catch (e) {
    console.error(e);
    Alert.alert("Erreur PDF", "Impossible de générer le rapport : " + e.message);
  }
}
