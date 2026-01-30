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
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Alert } from "react-native";

// Utilitaires
const d2 = (x) => (isFinite(x) ? Number(x).toFixed(2) : "0.00");
const sanitizeName = (str, fallback) =>
    (str && str.trim() ? str.trim() : fallback)
        .replace(/\s+/g, "_")
        .replace(/[^\w\-]+/g, "");

const normalizeStudent = (s) =>
    String(s || "")
        .replace(/\s+/g, " ")
        .trim();

export async function exportDOCX({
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
}) {
    try {
        const P = (text, style) => new Paragraph({ text, style });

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

        // Build Table
        const tableHeader = new TableRow({
            children: ["ÉQUIPE", "EPB", "BP", "TT", "TR", "%CON", "%PRO", "%EFF"].map(
                (t) =>
                    new TableCell({
                        children: [new Paragraph({ text: t, style: "strong" })],
                        width: { size: 12, type: WidthType.PERCENTAGE },
                    })
            ),
        });

        const dataRows = effectiveRows.map(
            (r) =>
                new TableRow({
                    children: [
                        new TableCell({ children: [new Paragraph(r.equipe)] }),
                        new TableCell({ children: [new Paragraph(String(r.EPB))] }),
                        new TableCell({ children: [new Paragraph(String(r.BP))] }),
                        new TableCell({ children: [new Paragraph(String(r.TT))] }),
                        new TableCell({ children: [new Paragraph(String(r.TR))] }),
                        new TableCell({ children: [new Paragraph(d2(r.cons))] }),
                        new TableCell({ children: [new Paragraph(d2(r.prog))] }),
                        new TableCell({ children: [new Paragraph(d2(r.effic))] }),
                    ],
                })
        );

        const totalRow = new TableRow({
            children: [
                new TableCell({ children: [new Paragraph("TOTAL")] }),
                new TableCell({ children: [new Paragraph(String(effectiveTotals.EPB))] }),
                new TableCell({ children: [new Paragraph(String(effectiveTotals.BP))] }),
                new TableCell({ children: [new Paragraph(String(effectiveTotals.TT))] }),
                new TableCell({ children: [new Paragraph(String(effectiveTotals.TR))] }),
                new TableCell({ children: [new Paragraph(d2(effectiveTotals.cons))] }),
                new TableCell({ children: [new Paragraph(d2(effectiveTotals.prog))] }),
                new TableCell({ children: [new Paragraph(d2(effectiveTotals.effic))] }),
            ],
        });

        // Players List
        const playersParagraphs = effectiveTeamDetails.map(
            (td) =>
                new Paragraph({
                    text: `• ${td.equipe} : ${td.joueurs}`,
                    bullet: { level: 0 },
                })
        );

        const doc = new Document({
            sections: [
                {
                    children: [
                        new Paragraph({
                            text: `Fiche d'Observation – ${classe || "Classe"}`,
                            heading: HeadingLevel.HEADING_1,
                        }),
                        new Paragraph({ text: `Date : ${date || "—"}` }),
                        new Paragraph({ text: "" }),
                        new Table({
                            rows: [tableHeader, ...dataRows, totalRow],
                            width: { size: 100, type: WidthType.PERCENTAGE },
                        }),
                        new Paragraph({ text: "" }),
                        new Paragraph({
                            text: "Composition des équipes :",
                            heading: HeadingLevel.HEADING_2,
                        }),
                        ...playersParagraphs,
                    ],
                },
            ],
        });

        const packed = await Packer.toBase64String(doc);
        const filename = `Observation_${sanitizeName(classe, "Classe")}.docx`;
        const uri = FileSystem.documentDirectory + filename;

        await FileSystem.writeAsStringAsync(uri, packed, {
            encoding: FileSystem.EncodingType.Base64,
        });

        if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(uri, {
                mimeType:
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                dialogTitle: filename,
            });
        } else {
            Alert.alert("DOCX créé", `Fichier : ${uri}`);
        }
    } catch (e) {
        Alert.alert("Erreur DOCX", String(e));
    }
}
