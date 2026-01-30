
/* 
  DATA SOURCE: OP 2007 (Maroc) - Education Physique et Sportive
  & Modélisation Didactique (Athletismart Template)
*/

export const SCHOOL_LEVELS_DATA = {
    "TC": {
        label: "Tronc Commun",
        oti: "L'élève du Tronc Commun doit pouvoir maîtriser les composantes du comportement moteur et s’adapter aux différentes situations, faire face à ses défis et accepter l’intégration dans le groupe.",
        otc: "Participer efficacement à des actions motrices individuelles et collectives simples, en respectant les règles, les autres et les rôles sociaux.",
        modules: [
            "Module 1 : Équilibre moteur et intégration par le sport",
            "Module 2 : Gestion de l’effort physique"
        ],
    },
    "1er BAC": {
        label: "1ère Année Baccalauréat",
        oti: "L'élève de la première année du baccalauréat doit pouvoir confronter et analyser différentes situations motrices, améliorer ses réalisations et faire progresser son efficacité motrice et sa performance sportive.",
        otc: "S’engager de manière efficace dans des situations motrices variées et organisées, en adaptant ses choix techniques et tactiques aux contraintes du jeu.",
        modules: [
            "Module 3 : Effort physique et performance sportive",
            "Module 4 : Engagement moteur et efficience sportive"
        ],
    },
    "2ème BAC": {
        label: "2ème Année Baccalauréat",
        oti: "L'élève de la deuxième année du baccalauréat doit pouvoir analyser différentes situations et interactions motrices et s’intégrer volontairement dans la planification et la réalisation de projets individuels et collectifs.",
        otc: "Maîtriser des stratégies d’action motrice individuelle et collective et assumer des responsabilités dans l’organisation et la régulation de l’activité.",
        modules: [
            "Module 5 : Prise d’initiative et pratique physique et sportive responsable",
            "Module 6 : Efficacité et créativité motrice et sportive"
        ],
    }
};

export const APS_DATA = {
    "Basketball": {
        definition: `Le Basket-ball est une activité où un nombre limité de joueurs s’auto organisent pour remporter la victoire face à une autre équipe. Ce qui suppose l’élaboration des actions collectives pour atteindre et empêcher d’atteindre une cible de marque verticale, dans le cadre d’un affrontement codifié, médié par un ballon dans un espace inter pénétrable.\n\nLe Basket-ball a pour caractéristique fondamentale d’être un sport :\n- A cible verticale, ce qui signifie que la gestuelle et les actions motrices pour atteindre cette cible et marquer des points seront particulières, principalement dirigée vers une extension verticale,\n- D’affrontement médié par un ballon dont la manipulation est particulière de part sa taille,\n- D’interaction avec autrui, ce qui signifie qu’il y aura présence de partenaire et donc une gestion d’un rapport de force et une charge affective.`,

        logiqueInterne: `Le basket-ball est un sport collectif de démarquage qui oppose deux équipes dans un terrain rectangulaire 14/26 comparant deux axes suspendues. Le ballon, le moyen de déviation est de grande taille, sphérique et léger, il sera utilisé avec les mains (lancer, dribler... etc.), tout contact entre les joueurs est interdit.\nObjectif du jeu c’est faire pénétrer le ballon dans le panier adverse tout en protégeant sa propre cible.`,

        problemesFondamentaux: [
            {
                title: "Gérer un rapport de force, maîtriser ses émotions dans un contexte d’opposition.",
                content: "Contraintes et exigences : l’élève doit acquérir une certaine maîtrise de soi au niveau moteur. En effet les rapports de force étant très marqués il doit maîtriser sa motricité et ses actions. Et au niveau affectif ; il doit savoir jouer 'avec' pour minimiser le rapport de force et jouer 'contre' pour ensuite le maximiser."
            },
            {
                title: "Coordonner ses actions et celles de ses partenaires en vue de défendre sa cible et de marquer.",
                content: "Contraintes et exigences :\n- exige une différenciation des rôles de défenseur et d’attaquant.\n- exige une entente au niveau affectif et moteur avec les partenaires.\n- exige la connaissance des possibilités du partenaire."
            },
            {
                title: "Résoudre en acte, à plusieurs et simultanément des cascades de problèmes non prévus.",
                content: "Contraintes et exigences : exige une certaine capacité à anticiper des actions, à être capable de s’informer sur le milieu dans lequel l’action évolue et avoir les bases techniques essentielles pour résoudre différents types de problèmes."
            }
        ],
        niveaux: [
            {
                nom: "Niveau Débutant",
                comportement: {
                    pb: "Au niveau de la manipulation (résulte de l'organisation corporelle) : Regarde le ballon, fait des passes pour se débarrasser du ballon.\nAu niveau de la perception : vision quasi nulle, centrée sur le ballon.",
                    npb: "Spectateur, passif. Suit le porteur et imite ses mouvements. Reste près du porteur. Ne parvient pas toujours à recevoir.",
                    jeu: "Groupement autour du ballon (grappe). Pas de circulation de balle."
                },
                obstacles: [
                    "Vision centrée sur le ballon (vision fovéale uniquement).",
                    "Difficulté à se décentrer du ballon pour s'orienter vers le partenaire."
                ],
                remediations: [
                    "Interdire le dribble pour forcer à regarder vers l'avant.",
                    "Travail sur l'organisation corporelle (s'orienter).",
                    "Automatiser la passe pour libérer le regard."
                ],
                principes: [
                    "Être toujours disponible au porteur de balle.",
                    "Construire la cible, les partenaires, les adversaires.",
                    "Privilégier toutes les transmissions dans le sens du déplacement du porteur.",
                    "Réduire le nombre de passes pour atteindre la zone de marque."
                ],
                habiletes: [
                    "Passe - Pivot - Arrêt",
                    "Dribble de progression",
                    "Départ en dribble"
                ],
                action: "Progresser vers la cible : le jeu en appui",
                color: "#ef4444" // Rouge
            },
            {
                nom: "Niveau Débrouillé",
                comportement: {
                    pb: "Regard décentré du ballon et orienté vers la cible. Passes courtes plus précises. Le dribbleur devient passeur.",
                    npb: "Attaque : appelle le ballon sans se soucier de l'adversaire (souvent mal placé). Se tient écarté du porteur.\nDéfense : harcèle le porteur sans se soucier des autres.",
                    jeu: "Collectif décentré du ballon, jeu 'en comète' (un peu plus étalé). Jeu orienté vers la cible mais peu de tirs."
                },
                obstacles: [
                    "Cible non atteinte (mauvaise perception du partenaire éloigné).",
                    "Fautes de marcher et contacts.",
                    "Pas de perception du partenaire proche."
                ],
                remediations: [
                    "Jouer en surnombre offensif (nécessité du partenaire).",
                    "Jeu sans dribble (passes uniquement).",
                    "Apprendre à passer à un partenaire mieux placé."
                ],
                principes: [
                    "Si la situation est défavorable, je conserve ou vais dans un espace libre.",
                    "Si personne ne s'interpose, je vais.",
                    "Créer des espaces libres.",
                    "Jouer en soutien."
                ],
                habiletes: [
                    "Enchaînement de courses et de passes de différents types.",
                    "Démarquages (Appel de balle)",
                    "Couper vers le panier"
                ],
                action: "Progresser : Appui / Soutien. Conserver à plusieurs.",
                color: "#f59e0b" // Orange
            },
            {
                nom: "Niveau Initié",
                comportement: {
                    pb: "Manipulation latérale et avant. Regarde devant et sur les côtés. Fait circuler le ballon. Intègre le partenaire proche.",
                    npb: "Acteur permanent. Début du jeu sans ballon. Utilise l'espace en longueur. S'écarte du porteur pour aller vers la cible.",
                    jeu: "Jeu orienté cible à cible. Différenciation des rôles. Circulation de balle hésitante mais vitesse moyenne."
                },
                obstacles: [
                    "Tirs imprécis.",
                    "N'intègre pas le partenaire éloigné en position favorable.",
                    "Ne crée pas d'espaces libres."
                ],
                remediations: [
                    "Travail de la prise d'information (espace lointain).",
                    "Travail du tir en course/position.",
                    "Augmenter la vitesse de jeu."
                ],
                principes: [
                    "Changer de statut rapidement (Transition).",
                    "Privilégier une transmission rapide du ballon.",
                    "Donner le ballon dans la course ou l'action du receveur.",
                    "Retard des joueurs intérieurs/placement des ailiers."
                ],
                habiletes: [
                    "Passe de contre-attaque.",
                    "Décentration du regard du réceptionneur."
                ],
                action: "Progresser vers la cible en contre-attaque.",
                color: "#3b82f6" // Bleu
            },
            {
                nom: "Niveau Expert",
                comportement: {
                    pb: "Intégration partenaire proche et lointain. Manipulation avant/arrière/latérale. Regarde partout.",
                    npb: "Utilise et crée des espaces libres. Protège sa cible, intercepte. En mouvement constant pour récupérer ou protéger.",
                    jeu: "Circulation et progression rapide. Jeu organisé sur espace élargi. Défense collective autonome."
                },
                obstacles: [
                    "Anticipation parfois difficile.",
                    "Temps de traitement de l'information encore perfectible sous pression."
                ],
                remediations: [
                    "Automatisation pour libérer le canal informationnel.",
                    "Élaboration de stratégies collectives simples.",
                    "Autonomie dans la répartition des rôles défensifs."
                ],
                principes: [
                    "Créer et utiliser les espaces libres pour conclure en position favorable.",
                    "Mobiliser ses ressources pour enrichir sa motricité.",
                    "S'adapter aux différentes situations d'opposition."
                ],
                habiletes: [
                    "Tir en extension / suspension.",
                    "Écran de retard (Rebond).",
                    "Techniques spécifiques de poste."
                ],
                action: "Efficacité et Créativité Motrice.",
                color: "#10b981" // Vert
            }
        ],
        analyseMacroscopique: {
            constat: {
                bad: "On constate une prédominance des actions individuelles et une centration motrice et émotionnelle sur le ballon (dribbles excessifs, regroupements). Loin du ballon, l'élève devient spectateur.",
                good: "Les élèves commencent à se décentrer du ballon, mais l'efficacité collective reste limitée par des choix tactiques parfois inadaptés."
            },
            transformation: {
                student: ["Sur-valorisation de l'action individuelle", "Jeu aléatoire en réaction", "Juxtaposition d'actions"],
                aim: ["Valorisation de la coopération", "Jeu intentionnel en anticipation", "Enchaînement d'actions"]
            },
            strategie: `L'accent sera mis sur la tactique consciente et les questions clés que l'élève doit se poser :<br/><em>"Qu'est-ce que je dois percevoir ?"</em> — <em>"Je m'organise pour quel type d'action ?"</em>`
        },
        sequences: {
            s1s2: { title: "Observation & Diagnostic", content: "Identifier les niveaux de jeu.<br/><em>Situation :</em> Matchs réduits, observation par les paires.", eval: "Diagnostic Initial" },
            s3s5: { title: "Module 1 : Conservation & Progression", content: "- Pour Groupe 1 : Travail sur la passe, le démarquage simple.<br/>- Pour Groupe 2 : Jeu rapide, occupation rationnelle de l'espace.", eval: "Formatif (Fiche auto-éval)" },
            s6s8: { title: "Module 2 : Efficacité & Stratégie", content: "- Travailler le tir en situation favorable (double pas, tir en course).<br/>- Défense : Organisation collective (Homme à homme / Zone).", eval: "Formatif (Situation cible)" },
            s9s10: { title: "Évaluation Sommative", content: "Match de référence. Application des acquis en situation réelle.", eval: "Note Finale (Performance + Maîtrise)" },
            sr: "Match 5 contre 5 sur tout terrain conformément aux orientations pédagogiques."
        }
    },
    // Placeholders for others (can be filled later)
    "Football": {
        definition: "Le football est un sport collectif de coopération et d'opposition, où deux équipes s'affrontent dans un espace interpénétré pour marquer dans le but adverse en manipulant le ballon principalement avec les pieds, tout en protégeant leur propre cible.",
        logiqueInterne: "Affrontement collectif codifié opposant deux équipes sur un terrain délimité. La gestion du couple Porteur/Ballon est complexifiée par l'utilisation motrice des pieds (motricité spécifique) qui entre en conflit avec la nécessité de prendre des informations visuelles (motricité informationnelle).",
        problemesFondamentaux: [
            {
                title: "Dissocier le regard du ballon pour prendre de l'information.",
                content: "Le joueur débutant est 'aimanté' par le ballon. Pour progresser, il doit automatiser la conduite de balle pour lever la tête et voir ses partenaires."
            },
            {
                title: "Coordonner les actions pour déséquilibrer l'adversaire.",
                content: "Passer d'une juxtaposition d'actions individuelles ('Kick and Rush') à une construction collective (Passe et Va, Appui-Soutien)."
            }
        ],
        analyseMacroscopique: {
            constat: {
                bad: "Jeu caractérisé par un effet de 'Grappe' autour du ballon. 'Kick and Rush' (dégagements loin devant). Peu de construction. Les joueurs courent tous vers le ballon.",
                good: "L'espace commence à être utilisé. On voit quelques renversements de jeu et des intentions de passes, même si la réalisation technique reste fragile."
            },
            transformation: {
                student: ["Vision centrée sur le ballon", "Jeu direct et vertical", "Confusion des rôles"],
                aim: ["Prise d'information périphérique", "Utilisation de la largeur", "Organisation étagée"]
            },
            strategie: "Favoriser les situations de surnombre offensif (2 contre 1) et interdire le jeu long aérien pour forcer la construction au sol."
        },
        sequences: {
            s1s2: { title: "Évaluation Diagnostique", content: "Observation des comportements en match réduit (7 contre 7).<br/>Relevé des indices d'efficacité (Pertes de balle, Tirs).", eval: "Test Diagnostic" },
            s3s5: { title: "Séquence 1 : Conservation & Progression", content: "- Conserver le ballon au sol (Passe courte).<br/>- Se démarquer dans les espaces libres (Jeu sans ballon).", eval: "Formatif" },
            s6s8: { title: "Séquence 2 : Finition & Déséquilibre", content: "- Créer le surnombre sur les ailes (Centres).<br/>- Finir l'action (Tir cadré).<br/>- Défense de zone simple.", eval: "Formatif" },
            s9s10: { title: "Évaluation Sommative", content: "Match de référence en 11 contre 11 (ou 7 contre 7 selon effectif).", eval: "Note Finale" },
            sr: "Match sur terrain réglementaire avec arbitrage élève."
        },
        niveaux: [
            {
                nom: "Niveau 1 (La Grappe)",
                comportement: {
                    pb: "Conduite de balle tête baissée. Frappe du pointu ‘au hasard’. Perd le ballon dès qu'il y a opposition.",
                    npb: "Spectateur passif. Suit le ballon en marchant. S'agglutine avec les autres (Grappe).",
                    jeu: "Anarchie. 'Kick and Rush'. Le ballon ne sort pas de l'axe central."
                },
                obstacles: ["Motricité fine (Pied)", "Peur du  contact", "Vision tunnel"],
                remediations: ["Conduite de balle (Slalom)", "Jeux réduits sans contact", "Passes dans les portes"],
                principes: ["Ne pas perdre le ballon", "Avancer", "Protéger"],
                habiletes: ["Problème de conduite de balle", "Problème de contact pied/ballon", "Problème d'orientation"],
                action: "Entrer dans le jeu",
                color: "#ef4444"
            },
            {
                nom: "Niveau 2 (Le Couloir)",
                comportement: {
                    pb: "Joue ‘tout droit’. Ne fait la passe que s'il est bloqué. Dribbleur exclusif ou Dégageur exclusif.",
                    npb: "Appelle le ballon à l'arrêt. Reste caché derrière l'adversaire. Gêne le porteur.",
                    jeu: "Somme d'actions individuelles. Jeu très vertical. Peu de largeur."
                },
                obstacles: ["Dissociation regard/ballon", "Choix tactique (Dribbler ou Passer?)", "Repli défensif"],
                remediations: ["Jeu dans les couloirs latéraux", "Situation 2 contre 1", "Contrôle orienté"],
                principes: ["Écarter le jeu", "Jouer vite", "Aider le porteur"],
                habiletes: ["Problème de dissociation", "Problème de choix (Passe/Dribble)", "Problème de démarquage"],
                action: "Vers le collectif",
                color: "#f59e0b"
            },
            {
                nom: "Niveau 3 (Jeu Placé)",
                comportement: {
                    pb: "Lève la tête avant de recevoir. Contrôle orienté. Cherche l'appui et le soutien.",
                    npb: "Propose des solutions dans les intervalles. Appel contre-appel. Défend sa zone.",
                    jeu: "Construction collective. Utilisation de la largeur. Circulation du ballon."
                },
                obstacles: ["Jeu de tête", "Puissance de frappe", "Anticipation défensive"],
                remediations: ["Centres et reprises", "Combinaisons (Une-Deux)", "Défense de zone"],
                principes: ["Créer l'incertitude", "Renverser le jeu", "Récupérer haut"],
                habiletes: ["Problème d'efficacité offensive", "Problème de jeu aérien", "Problème de transition"],
                action: "Efficacité collective",
                color: "#16a34a"
            },
            {
                nom: "Niveau 4 (Jeu Total)",
                comportement: {
                    pb: "Maitrise technique complète. Jeu en une touche. Créativité.",
                    npb: "Anticipation permanente. Permutation de postes. Leadership.",
                    jeu: "Fluidité. Adaptation tactique. Richesse des solutions."
                },
                obstacles: [],
                remediations: [],
                principes: ["Gagner", "Performance", "Intelligence"],
                habiletes: ["Maitrise globale"],
                action: "Expertise",
                color: "#10b981"
            }
        ]
    },
    "Handball": {
        definition: `Le handball est un sport collectif de coopération et d'opposition avec des équipes de 7 joueurs dont le but est de lancer la balle à travers une cible verticale non accessible aux joueurs et protégée par un gardien de but afin de gagner un match et par corollaire empêcher l'adversaire d'atteindre cet objectif.`,

        logiqueInterne: `Le handball est un sport collectif de démarquage qui oppose deux équipes homogènes dans un terrain rectangulaire 20x40 comparant deux axes suspendus.\nCe jeu consiste en un lancer manuel à distance d'un ballon manipulable à une main dans une cible verticale gardée.\nLes possibilités de l'action avec la balle sont limitées :\n- tenue limitée dans le temps,\n- porté limité dans l'espace,\n- progression en dribble réglementée.`,

        problemesFondamentaux: [
            {
                title: "Assurer contradictoirement et dans la même action la défense de son propre camp et l'attaque de la cible adverse.",
                content: "(Empêcher le ballon d'entrer au but à partir d'une zone de 6m) et attaquer la cible adverse après une récupération de la balle. La résolution d'un tel problème nécessite la mobilisation et le développement de certaines capacités."
            },
            {
                title: "Gérer l'incertitude et la prise de décision rapide.",
                content: "Passer d'un jeu de hasard vers un jeu de stratégie (traiter les situations de jeu, répondre par l'action aux questions : qui fait ? quoi ? où ? quand ? comment ? pourquoi ?)."
            }
        ],

        // MODELE DE "DIDACTIC TRANSITION" (Chapitre 6)
        analyseMacroscopique: {
            constat: {
                bad: "La 'grappe' : le ballon ne circule pas, ne progresse pas, est 'enterré'. Pas de conservation de balle. Les joueurs sont exclusivement centrés sur la balle. Il y a peu de tirs au but.",
                good: "Le jeu se développe par passes et réceptions plus précises. La grappe est plus aérée, des joueurs s'entraident pour recevoir le ballon."
            },
            transformation: {
                student: ["Jeu en grappe autour du ballon", "Pas de progression vers la cible", "Jeu individuel prédominant"],
                aim: ["Jeu aéré et occupation de l'espace", "Progression collective (Passes)", "Tirs en position favorable"]
            },
            strategie: `L'élève doit passer d'un jeu de réaction (centré sur le ballon) à un jeu d'intention (centré sur la cible et les partenaires).<br/><strong>Focus :</strong> Se démarquer, jouer en mouvement.`
        },

        // PROJET PREVISIONNEL (Chapitre 8)
        sequences: {
            s1s2: { title: "Évaluation Diagnostique", content: "Déterminer le niveau de départ des élèves dans l'activité Hand-ball.<br/><em>Situation :</em> Matchs réduits 5 contre 5 ou 7 contre 7.", eval: "Test Diagnostique" },
            s3s5: { title: "Séquence 1 : Organisation Collective", content: "- Faire des passes réceptions en mouvement pour atteindre la cible.<br/>- Utiliser les couloirs latéraux pour progresser.<br/>- Conserver la balle en exploitant les habiletés motrices de base.", eval: "Formatif / Observation" },
            s6s8: { title: "Séquence 2 : Attaque & Défense", content: "- Se démarquer en appui et soutien dans les zones libres.<br/>- Effectuer une contre-attaque rapide face à une défense semi-active.<br/>- Écarter le jeu pour créer des espaces.", eval: "Formatif (Situation cible)" },
            s9s10: { title: "Évaluation Sommative & Bilan", content: "Pré-évaluation des acquis et Test Bilan (Tournois).<br/>Vérifier le niveau de progrès des élèves.", eval: "Note Finale (Produit + Maîtrise)" },
            sr: "Match de 7 contre 7 sur tout le terrain."
        },

        niveaux: [
            {
                nom: "Niveau 1 (La 'Grappe')",
                comportement: {
                    pb: "Réceptionne avec difficulté. Rate parfois la réception. S'il renvoie la balle (tir) il la pousse vers le but adverse.",
                    npb: "Spectateur-passif. Ne participe à aucune action ou presque. Agit seul avec le rapport de force (physique).",
                    jeu: "La 'grappe' : le ballon ne circule pas, ne progresse pas. Pas de conservation de balle. Il y a peu de tirs au but."
                },
                obstacles: [
                    "Difficulté à contrôler le ballon.",
                    "Vision centrée sur le ballon uniquement.",
                    "Peur du contact ou de la balle."
                ],
                remediations: [
                    "Jeux de manipulation de balle.",
                    "Situations de passes sans opposition forte.",
                    "Travailler la réception à l'arrêt."
                ],
                principes: [
                    "Conserver le ballon.",
                    "Ne pas perdre la balle.",
                    "Accepter de jouer avec les autres."
                ],
                habiletes: [
                    "Problème de passe",
                    "Problème de réception (Prise de balle)",
                    "Problème de tir"
                ],
                action: "Entrer dans l'activité : Accepter le ballon",
                color: "#ef4444"
            },
            {
                nom: "Niveau 2 ('Grappe' Atténuée)",
                comportement: {
                    pb: "Contrôle le ballon à l'arrêt. Difficulté de déplacement. Les passes ne sont pas précises.",
                    npb: "Action de défendre individuelle. Ne tient pas compte de ses partenaires. Mal des espaces à défendre. Est souvent attiré par le porteur.",
                    jeu: "La 'Grappe' atténuée qui se déplace. Le jeu se développe par passes et réceptions aléatoires. La cible à atteindre est identifiée."
                },
                obstacles: [
                    "Difficulté à enchainer contrôle et passe en mouvement.",
                    "Tirs souvent lointains ou impossibles.",
                    "Défense 'en essaim' sur le porteur."
                ],
                remediations: [
                    "Passes en mouvement (passe et va).",
                    "Occupation de la largeur du terrain.",
                    "Situation de surnombre offensif."
                ],
                principes: [
                    "Progresser vers la cible adverse.",
                    "Écarter et utiliser des espaces libres.",
                    "Tirer au but pour marquer."
                ],
                habiletes: [
                    "Problème de liaison (Passe et va)",
                    "Problème de progression (Dribble)",
                    "Problème de finition en course"
                ],
                action: "Vers le jeu collectif : Ecarter le jeu",
                color: "#f59e0b"
            },
            {
                nom: "Niveau 3 (Jeu Aéré)",
                comportement: {
                    pb: "Contrôle la balle en déplacement. Bonne perception des trajectoires. Les passes sont précises sur des partenaires en déplacement.",
                    npb: "Permet à l'ensemble de ses partenaires de jouer quel que soit leur niveau. Participe aux actions d'attaque et de défense.",
                    jeu: "Jeu d'attaque sur tout le terrain, éclatement de la grappe dans l'axe. Jeu plus aéré. La grappe est plus aérée, des joueurs s'entraident."
                },
                obstacles: [
                    "Gestion de la défense organisée.",
                    "Choix tactiques sous pression.",
                    "Efficacité du tir face au gardien."
                ],
                remediations: [
                    "Attaque placée contre défense de zone.",
                    "Contre-attaque organisée.",
                    "Tir spécifique (Ailiers, Pivots)."
                ],
                principes: [
                    "Défendre la cible et récupérer.",
                    "Anticipation de la trajectoire de la balle.",
                    "Jouer par compensation."
                ],
                habiletes: [
                    "Efficacité du tir en suspension",
                    "Création d'incertitude (Feinte)",
                    "Lecture du jeu"
                ],
                action: "Efficacité collective et spécifique.",
                color: "#16a34a"
            },
            {
                nom: "Niveau 4 (Maitrise)",
                comportement: {
                    pb: "Excellente lecture du jeu. Créateur d'incertitude pour l'adversaire. Maitrise technique complète.",
                    npb: "Anticipe les actions. Organise la défense. Leader de jeu.",
                    jeu: "Systèmes de jeu complexes. Adaptation permanente à l'adversaire. Fluidité totale."
                },
                obstacles: [],
                remediations: [],
                principes: ["Créativité", "Adaptabilité", "Performance"],
                habiletes: ["Maîtrise technique et tactique complète"],
                action: "Expertise",
                color: "#10b981"
            }
        ]
    },
};
