"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type TableData = {
  headers: string[];
  rows: string[][];
};

type Metric = {
  label: string;
  value: string;
};

type PdfDocument = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const PAGE_WIDTH = 297;
const MARGIN = 12;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const CONTENT_BOTTOM = 190;
const HEADER_BOTTOM = 34;

function cleanText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function findSection(report: Element, keywords: string[]): HTMLElement | null {
  const headings = Array.from(report.querySelectorAll("h3"));
  const heading = headings.find((item) => {
    const text = cleanText(item.textContent).toLowerCase();
    return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
  });

  return (heading?.closest(".glass-panel") as HTMLElement | null) ?? null;
}

function readTable(panel: HTMLElement | null): TableData {
  if (!panel) return { headers: [], rows: [] };

  const table = panel.querySelector("table");
  if (!table) return { headers: [], rows: [] };

  const headers = Array.from(table.querySelectorAll("thead th")).map((cell) =>
    cleanText(cell.textContent)
  );

  const rows = Array.from(table.querySelectorAll("tbody tr"))
    .map((row) =>
      Array.from(row.querySelectorAll("td")).map((cell) =>
        cleanText(cell.textContent)
      )
    )
    .filter((row) => row.some(Boolean));

  return {
    headers: headers.length ? headers : (rows[0] ?? []).map((_, i) => `Column ${i + 1}`),
    rows,
  };
}

function readCardMetrics(panel: HTMLElement | null): Metric[] {
  if (!panel) return [];

  const candidates = Array.from(
    panel.querySelectorAll<HTMLElement>(".rounded-2xl, .rounded-xl")
  );

  return candidates
    .map((card) => {
      const label = cleanText(card.querySelector("p")?.textContent);
      const value = cleanText(
        card.querySelector("strong")?.textContent ??
          card.querySelector("h3")?.textContent
      );
      return { label, value };
    })
    .filter((item) => item.label && item.value);
}

function readKpis(report: Element): Metric[] {
  return Array.from(report.querySelectorAll<HTMLElement>("article.glass-panel"))
    .map((card) => ({
      label: cleanText(card.querySelector("p")?.textContent),
      value: cleanText(
        card.querySelector("h3")?.textContent ??
          card.querySelector("strong")?.textContent
      ),
    }))
    .filter((item) => item.label && item.value)
    .slice(0, 4);
}

function readPeriod(report: Element): string {
  const paragraphs = Array.from(report.querySelectorAll("p"));
  const period = paragraphs.find((item) => {
    const text = cleanText(item.textContent).toLowerCase();
    return text.startsWith("period:") || text.startsWith("report period:");
  });

  return cleanText(period?.textContent)
    .replace(/^report\s+period:\s*/i, "")
    .replace(/^period:\s*/i, "");
}

function readOperatingSummary(panel: HTMLElement | null): {
  headline: string;
  metrics: Metric[];
} {
  if (!panel) return { headline: "", metrics: [] };

  const headline = cleanText(panel.querySelector("strong")?.textContent);
  const metricContainer = panel.querySelector(".grid");
  const metrics = metricContainer
    ? Array.from(metricContainer.children)
        .map((item) => ({
          label: cleanText(item.querySelector("p")?.textContent),
          value: cleanText(item.querySelector("strong")?.textContent),
        }))
        .filter((item) => item.label && item.value)
    : [];

  return { headline, metrics };
}

function drawHeader(doc: jsPDF, title: string, period: string, pageNumber: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(17, 126, 183);
  doc.text("FUN2 STEAMBOAT & GRILL", MARGIN, 12);

  doc.setFontSize(17);
  doc.setTextColor(25, 43, 58);
  doc.text(title, MARGIN, 21);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(period || "Financial Report", MARGIN, 27);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(17, 126, 183);
  doc.text(`PAGE ${pageNumber}`, PAGE_WIDTH - MARGIN, 15, { align: "right" });

  doc.setDrawColor(20, 137, 195);
  doc.setLineWidth(0.6);
  doc.line(MARGIN, 31, PAGE_WIDTH - MARGIN, 31);
}

function drawFooter(doc: jsPDF, pageNumber: number, totalPages: number) {
  doc.setDrawColor(220, 228, 236);
  doc.setLineWidth(0.25);
  doc.line(MARGIN, 201, PAGE_WIDTH - MARGIN, 201);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(110, 124, 140);
  doc.text("FUN2 Accounting System | Brunei Darussalam", MARGIN, 205);
  doc.text(`Page ${pageNumber} of ${totalPages}`, PAGE_WIDTH - MARGIN, 205, {
    align: "right",
  });
}

function drawKpis(doc: jsPDF, metrics: Metric[], y: number): number {
  if (!metrics.length) return y;

  const gap = 4;
  const count = Math.min(metrics.length, 4);
  const cardWidth = (CONTENT_WIDTH - gap * (count - 1)) / count;
  const cardHeight = 22;

  metrics.slice(0, 4).forEach((item, index) => {
    const x = MARGIN + index * (cardWidth + gap);
    doc.setFillColor(247, 251, 254);
    doc.setDrawColor(215, 227, 237);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(95, 112, 130);
    doc.text(item.label, x + 4, y + 7, { maxWidth: cardWidth - 8 });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(13, 112, 171);
    doc.text(item.value, x + 4, y + 16, { maxWidth: cardWidth - 8 });
  });

  return y + cardHeight + 7;
}

function drawOperatingBox(doc: jsPDF, headline: string, y: number): number {
  if (!headline) return y;

  doc.setFillColor(240, 248, 253);
  doc.setDrawColor(190, 220, 238);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 19, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(90, 108, 126);
  doc.text("SALES LESS RECORDED EXPENSES", MARGIN + 5, y + 7);

  doc.setFontSize(14);
  doc.setTextColor(15, 124, 181);
  doc.text(headline, PAGE_WIDTH - MARGIN - 5, y + 12, { align: "right" });

  return y + 25;
}

function ensureRoom(doc: jsPDF, y: number, required = 14): number {
  if (y + required <= CONTENT_BOTTOM) return y;
  doc.addPage("a4", "landscape");
  return HEADER_BOTTOM + 5;
}

function drawSectionTable(
  doc: jsPDF,
  title: string,
  data: TableData,
  x: number,
  y: number,
  width: number
): number {
  y = ensureRoom(doc, y, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(31, 74, 103);
  doc.text(title, x, y);

  if (!data.rows.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(110, 124, 140);
    doc.text("No records for this period.", x, y + 8);
    return y + 15;
  }

  const headers = data.headers.length
    ? data.headers
    : data.rows[0].map((_, index) => `Column ${index + 1}`);
  const body = data.rows.map((row) => headers.map((_, index) => row[index] ?? ""));

  autoTable(doc, {
    startY: y + 4,
    head: [headers],
    body,
    theme: "grid",
    tableWidth: width,
    margin: {
      left: x,
      right: PAGE_WIDTH - x - width,
      top: HEADER_BOTTOM,
      bottom: 13,
    },
    pageBreak: "auto",
    rowPageBreak: "avoid",
    showHead: "everyPage",
    styles: {
      font: "helvetica",
      fontSize: 7,
      cellPadding: 1.6,
      overflow: "linebreak",
      valign: "middle",
      textColor: [45, 58, 70],
      lineColor: [220, 228, 236],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [230, 242, 250],
      textColor: [32, 73, 100],
      fontStyle: "bold",
      fontSize: 7,
    },
    alternateRowStyles: { fillColor: [249, 251, 253] },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
    },
  });

  return ((doc as PdfDocument).lastAutoTable?.finalY ?? y + 18) + 8;
}

function metricsToTable(metrics: Metric[]): TableData {
  return {
    headers: ["Description", "Amount"],
    rows: metrics.map((item) => [item.label, item.value]),
  };
}

export default function ReportsLayout({ children }: { children: ReactNode }) {
  const [exporting, setExporting] = useState(false);

  async function downloadPDF() {
    const report = document.querySelector(".dashboard-main");
    if (!report) {
      alert("Report content not found.");
      return;
    }

    setExporting(true);

    try {
      const isYearly = window.location.pathname.includes("/yearly");
      const title =
        cleanText(report.querySelector(".dashboard-welcome h1")?.textContent) ||
        (isYearly ? "Yearly Financial Report" : "Monthly Financial Report");
      const period = readPeriod(report);

      const kpis = readKpis(report);
      const paymentPanel = findSection(report, ["Sales Payment Summary", "Annual Payment Summary"]);
      const branchPanel = findSection(report, ["Branch Summary"]);
      const shiftPanel = findSection(report, ["Shift History"]);
      const monthlyFinancialPanel = findSection(report, ["Monthly Financial Summary"]);
      const operatingPanel = findSection(report, ["Operating Summary"]);

      const paymentMetrics = readCardMetrics(paymentPanel);
      const branchMetrics = branchPanel
        ? Array.from(branchPanel.querySelectorAll<HTMLElement>(".grid > div"))
            .map((card) => {
              const code = cleanText(card.querySelector("p")?.textContent);
              const strongs = Array.from(card.querySelectorAll("strong"));
              const branchName = cleanText(strongs[0]?.textContent);
              const salesValue = cleanText(strongs[1]?.textContent);
              return {
                label: [branchName, code].filter(Boolean).join(" - "),
                value: salesValue,
              };
            })
            .filter((item) => item.label && item.value)
        : [];
      const operating = readOperatingSummary(operatingPanel);

      const shiftTable = readTable(shiftPanel);
      const monthlyFinancialTable = readTable(monthlyFinancialPanel);

      // Branch cards are converted to a simple table for a clean PDF layout.
      const branchTable: TableData = {
        headers: ["Branch", "Annual / Monthly Sales"],
        rows: branchMetrics.map((item) => [item.label, item.value]),
      };

      const paymentTable = metricsToTable(paymentMetrics);
      const operatingMetricsTable = metricsToTable(operating.metrics);

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      let y = 38;
      y = drawKpis(doc, kpis, y);
      y = drawOperatingBox(doc, operating.headline, y);

      y = drawSectionTable(
        doc,
        isYearly ? "Annual Payment Summary" : "Sales Payment Summary",
        paymentTable,
        MARGIN,
        y,
        CONTENT_WIDTH
      );

      y = drawSectionTable(
        doc,
        isYearly ? "Annual Branch Performance" : "Branch Sales Performance",
        branchTable,
        MARGIN,
        y,
        CONTENT_WIDTH
      );

      if (isYearly) {
        y = drawSectionTable(
          doc,
          "Monthly Financial Summary",
          monthlyFinancialTable,
          MARGIN,
          y,
          CONTENT_WIDTH
        );
      } else {
        y = drawSectionTable(
          doc,
          "Daily Shift History",
          shiftTable,
          MARGIN,
          y,
          CONTENT_WIDTH
        );
      }

      if (operatingMetricsTable.rows.length) {
        drawSectionTable(
          doc,
          "Operating Summary Details",
          operatingMetricsTable,
          MARGIN,
          y,
          CONTENT_WIDTH
        );
      }

      // Add consistent header and footer after the content has created all pages.
      const totalPages = doc.getNumberOfPages();
      for (let page = 1; page <= totalPages; page += 1) {
        doc.setPage(page);
        drawHeader(doc, title, period, page);
        drawFooter(doc, page, totalPages);
      }

      const safePeriod = (period || (isYearly ? "Yearly" : "Monthly"))
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "");
      const filename = `FUN2-${isYearly ? "Yearly" : "Monthly"}-Report-${safePeriod}.pdf`;
      doc.save(filename);
    } catch (error) {
      console.error("PDF export error:", error);
      const message = error instanceof Error ? error.message : String(error);
      alert(`Gagal membuat PDF: ${message}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      {children}
      <div className="report-print-tools fixed bottom-6 right-6 z-[100]">
        <button
          type="button"
          onClick={downloadPDF}
          disabled={exporting}
          className="flex items-center gap-3 rounded-2xl border border-white/50 bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-4 text-sm font-extrabold text-white shadow-xl shadow-blue-500/20 transition hover:-translate-y-1 disabled:cursor-wait disabled:opacity-60"
        >
          <span className="text-xl">⇩</span>
          {exporting ? "Generating PDF..." : "Download PDF"}
        </button>
      </div>
    </>
  );
}
