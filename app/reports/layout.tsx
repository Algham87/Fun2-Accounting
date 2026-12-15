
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
  note: string;
};

type PdfDocument = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

const PAGE_WIDTH = 297;
const PAGE_HEIGHT = 210;
const MARGIN = 12;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

/* =========================================
   READ REPORT DATA FROM EXISTING PAGE
========================================= */

function cleanText(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function findPanel(
  report: Element,
  keyword: string
): HTMLElement | null {
  const headings = Array.from(
    report.querySelectorAll("h3")
  );

  const heading = headings.find((item) =>
    cleanText(item.textContent)
      .toLowerCase()
      .includes(keyword.toLowerCase())
  );

  return heading?.closest(".glass-panel") as HTMLElement | null;
}

function readTable(panel: HTMLElement | null): TableData {
  if (!panel) {
    return { headers: [], rows: [] };
  }

  const table = panel.querySelector("table");

  if (!table) {
    return { headers: [], rows: [] };
  }

  const headers = Array.from(
    table.querySelectorAll("thead th")
  ).map((item) => cleanText(item.textContent));

  const rows = Array.from(
    table.querySelectorAll("tbody tr")
  )
    .map((row) =>
      Array.from(row.querySelectorAll("td")).map((cell) =>
        cleanText(cell.textContent)
      )
    )
    .filter((row) => row.length > 0);

  return {
    headers:
      headers.length > 0
        ? headers
        : ["Description", "Amount"],
    rows,
  };
}

function readMetrics(
  panel: HTMLElement | null
): Metric[] {
  if (!panel) return [];

  return Array.from(
    panel.querySelectorAll(".rounded-xl")
  )
    .map((card) => {
      const paragraphs = Array.from(
        card.querySelectorAll("p")
      );

      const label = cleanText(
        paragraphs[0]?.textContent
      );

      const value = cleanText(
        card.querySelector("strong")?.textContent
      );

      const note = cleanText(
        paragraphs.slice(1)
          .map((item) => item.textContent)
          .join(" ")
      );

      return { label, value, note };
    })
    .filter((item) => item.label && item.value);
}

function readKpis(report: Element): Metric[] {
  const panels = Array.from(
    report.querySelectorAll(".glass-panel")
  );

  const metrics = panels
    .map((panel) => {
      const label = cleanText(
        panel.querySelector("p")?.textContent
      );

      const value = cleanText(
        panel.querySelector("strong")?.textContent
      );

      const note = cleanText(
        Array.from(panel.querySelectorAll("p"))
          .slice(1)
          .map((item) => item.textContent)
          .join(" ")
      );

      return { label, value, note };
    })
    .filter((item) => item.label && item.value);

  const find = (keyword: string) =>
    metrics.find((item) =>
      item.label.toLowerCase().includes(keyword.toLowerCase())
    );

  return [
    find("Net Sales"),
    find("Petty Cash Out"),
    find("Bank Expenses"),
    find("Total Recorded Expenses"),
  ].filter((item): item is Metric => Boolean(item));
}

function readPeriod(report: Element) {
  const period = Array.from(
    report.querySelectorAll("p")
  ).find((item) =>
    cleanText(item.textContent)
      .startsWith("Report period:")
  );

  return cleanText(period?.textContent)
    .replace("Report period:", "")
    .trim();
}

/* =========================================
   PDF HEADER AND FOOTER
========================================= */

function drawHeader(
  doc: jsPDF,
  title: string,
  period: string,
  pageLabel: string
) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(17, 126, 183);

  doc.text("FUN2 STEAMBOAT & GRILL", MARGIN, 12);

  doc.setFontSize(19);
  doc.setTextColor(25, 43, 58);
  doc.text(title, MARGIN, 21);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);

  doc.text(period || "Financial Report", MARGIN, 27);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(17, 126, 183);
  doc.text(
    pageLabel.toUpperCase(),
    PAGE_WIDTH - MARGIN,
    15,
    { align: "right" }
  );

  doc.setDrawColor(20, 137, 195);
  doc.setLineWidth(0.8);
  doc.line(MARGIN, 31, PAGE_WIDTH - MARGIN, 31);
}

function drawFooter(doc: jsPDF, pageNumber: number) {
  doc.setDrawColor(220, 228, 236);
  doc.setLineWidth(0.3);

  doc.line(
    MARGIN,
    201,
    PAGE_WIDTH - MARGIN,
    201
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(110, 124, 140);

  doc.text(
    "FUN2 Accounting System | Brunei Darussalam",
    MARGIN,
    205
  );

  doc.text(
    `Page ${pageNumber} of 2`,
    PAGE_WIDTH - MARGIN,
    205,
    { align: "right" }
  );
}

/* =========================================
   KPI CARDS
========================================= */

function drawKpis(
  doc: jsPDF,
  metrics: Metric[],
  y: number
) {
  const gap = 4;
  const cardWidth =
    (CONTENT_WIDTH - gap * 3) / 4;
  const cardHeight = 23;

  metrics.slice(0, 4).forEach((item, index) => {
    const x = MARGIN + index * (cardWidth + gap);

    doc.setFillColor(247, 251, 254);
    doc.setDrawColor(215, 227, 237);

    doc.roundedRect(
      x,
      y,
      cardWidth,
      cardHeight,
      2,
      2,
      "FD"
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(95, 112, 130);

    doc.text(
      item.label,
      x + 4,
      y + 7
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(13, 112, 171);

    doc.text(
      item.value,
      x + 4,
      y + 15
    );

    if (item.note) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(110, 124, 140);

      doc.text(
        item.note.slice(0, 65),
        x + 4,
        y + 20
      );
    }
  });
}

/* =========================================
   OPERATING OVERVIEW
========================================= */

function drawOperatingOverview(
  doc: jsPDF,
  value: string,
  y: number
) {
  doc.setFillColor(240, 248, 253);
  doc.setDrawColor(190, 220, 238);

  doc.roundedRect(
    MARGIN,
    y,
    CONTENT_WIDTH,
    22,
    2,
    2,
    "FD"
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(90, 108, 126);

  doc.text("OPERATING OVERVIEW", MARGIN + 5, y + 6);

  doc.setFontSize(11);
  doc.setTextColor(25, 43, 58);

  doc.text(
    "Sales Less Recorded Expenses",
    MARGIN + 5,
    y + 12
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);

  doc.text(
    "Net Sales minus recorded Petty Cash and Bank Expenses.",
    MARGIN + 5,
    y + 17
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 124, 181);

  doc.text(
    value || "BND 0.00",
    PAGE_WIDTH - MARGIN - 5,
    y + 13,
    { align: "right" }
  );
}

/* =========================================
   PDF TABLE
========================================= */

function drawTable(
  doc: jsPDF,
  title: string,
  data: TableData,
  x: number,
  y: number,
  width: number
): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(31, 74, 103);

  doc.text(title, x, y);

  if (!data.rows.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(110, 124, 140);

    doc.text(
      "No records for this period.",
      x,
      y + 9
    );

    return y + 16;
  }

  const headers = data.headers.length
    ? data.headers
    : data.rows[0].map(
        (_, index) => `Column ${index + 1}`
      );

  const body = data.rows.map((row) =>
    headers.map((_, index) => row[index] ?? "")
  );

  autoTable(doc, {
    startY: y + 4,

    head: [headers],
    body,

    theme: "grid",

    tableWidth: width,

    margin: {
      left: x,
      right: PAGE_WIDTH - x - width,
      top: 8,
      bottom: 12,
    },

    styles: {
      font: "helvetica",
      fontSize: 7.2,
      cellPadding: 1.7,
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

    alternateRowStyles: {
      fillColor: [249, 251, 253],
    },

    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
    },
  });

  const finalY =
    (doc as PdfDocument).lastAutoTable?.finalY ??
    y + 20;

  return finalY + 7;
}

/* =========================================
   METRIC TABLE
========================================= */

function metricTable(
  rows: Metric[],
  prefix = ""
): TableData {
  return {
    headers: ["Description", "Amount"],
    rows: rows.map((item) => [
      `${prefix}${item.label}${
        item.note ? ` (${item.note})` : ""
      }`,
      item.value,
    ]),
  };
}

/* =========================================
   REPORT LAYOUT
========================================= */

export default function ReportsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [exporting, setExporting] = useState(false);

  async function downloadPDF() {
    const report = document.querySelector(".dashboard-main");

    if (!report) {
      alert("Report content not found.");
      return;
    }

    setExporting(true);

    try {
      const isYearly =
        window.location.pathname.includes("/yearly");

      const title =
        cleanText(
          report.querySelector(".dashboard-welcome h1")
            ?.textContent
        ) ||
        (isYearly
          ? "Yearly Financial Report"
          : "Monthly Financial Report");

      const period = readPeriod(report);

      /* READ IMPORTANT SECTIONS */

      const kpis = readKpis(report);

      const operatingPanel = findPanel(
        report,
        "Sales Less Recorded Expenses"
      );

      const operatingValue = cleanText(
        operatingPanel?.querySelector("strong")?.textContent
      );

      const salesPanel = findPanel(
        report,
        isYearly
          ? "Monthly Performance Breakdown"
          : "Daily Sales Summary"
      );

      const branchPanel = findPanel(
        report,
        isYearly
          ? "Annual Branch Performance"
          : "Branch Sales Performance"
      );

      const paymentPanel = findPanel(
        report,
        "Payment Method Summary"
      );

      const pettyPanel = findPanel(
        report,
        "Petty Cash Summary"
      );

      const bankPanel = findPanel(
        report,
        "Bank Expenses"
      );

      const allocationPanel = findPanel(
        report,
        "Expense Allocation"
      );

      const categoryPanel = findPanel(
        report,
        "Expense Category"
      );

      const promotionPanel = findPanel(
        report,
        "Promotional Value"
      );

      let salesTable = readTable(salesPanel);

      if (isYearly && salesTable.headers.length) {
        const wanted = [
          "Month",
          "Bills",
          "Net Sales",
          "Sales Less Expenses",
        ];

        const indexes = wanted.map((label) =>
          salesTable.headers.findIndex((header) =>
            header.toLowerCase().includes(label.toLowerCase())
          )
        );

        if (indexes.every((index) => index >= 0)) {
          salesTable = {
            headers: indexes.map(
              (index) => salesTable.headers[index]
            ),
            rows: salesTable.rows.map((row) =>
              indexes.map((index) => row[index] ?? "")
            ),
          };
        }
      }

      const branchTable = readTable(branchPanel);
      const paymentTable = readTable(paymentPanel);
      const allocationTable = readTable(allocationPanel);
      const categoryTable = readTable(categoryPanel);

      const pettyMetrics = readMetrics(pettyPanel);
      const bankMetrics = readMetrics(bankPanel);
      const promotionMetrics = readMetrics(promotionPanel);

      const expenseDetails: Metric[] = [
        ...pettyMetrics.map((item) => ({
          ...item,
          label: `Petty Cash - ${item.label}`,
        })),
        ...bankMetrics.map((item) => ({
          ...item,
          label: `Bank - ${item.label}`,
        })),
      ];

      /* CREATE PDF */

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      /* =====================================
         PAGE 1 - FINANCIAL OVERVIEW
      ===================================== */

      drawHeader(
        doc,
        title,
        period,
        "Financial Overview"
      );

      drawKpis(doc, kpis, 35);

      drawOperatingOverview(
        doc,
        operatingValue,
        62
      );

      if (isYearly) {
        let nextY = drawTable(
          doc,
          "Monthly Performance",
          salesTable,
          MARGIN,
          91,
          CONTENT_WIDTH
        );

        drawTable(
          doc,
          "Branch Performance",
          branchTable,
          MARGIN,
          nextY,
          CONTENT_WIDTH
        );
      } else {
        drawTable(
          doc,
          "Daily Sales Summary",
          salesTable,
          MARGIN,
          94,
          108
        );

        drawTable(
          doc,
          "Branch Sales Performance",
          branchTable,
          132,
          94,
          153
        );
      }

      drawFooter(doc, 1);

      /* =====================================
         PAGE 2 - FINANCIAL DETAILS
      ===================================== */

      doc.addPage("a4", "landscape");

      drawHeader(
        doc,
        "Financial Details",
        period,
        "Payment & Expense Analysis"
      );

      const leftX = MARGIN;
      const rightX = 153;
      const columnWidth = 132;

      /* LEFT COLUMN */

      let leftY = 39;

      leftY = drawTable(
        doc,
        "Payment Method Summary",
        paymentTable,
        leftX,
        leftY,
        columnWidth
      );

      leftY = drawTable(
        doc,
        "Expense Allocation",
        allocationTable,
        leftX,
        leftY,
        columnWidth
      );

      drawTable(
        doc,
        "Expense Category Analysis",
        categoryTable,
        leftX,
        leftY,
        columnWidth
      );

      /* RIGHT COLUMN */

      let rightY = 39;

      rightY = drawTable(
        doc,
        "Petty Cash & Bank Expenses",
        metricTable(expenseDetails),
        rightX,
        rightY,
        columnWidth
      );

      drawTable(
        doc,
        "Promotional Value",
        metricTable(promotionMetrics),
        rightX,
        rightY,
        columnWidth
      );

      /* NOTES */

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);

      doc.text(
        "Notes: Cancelled sales are excluded. Petty Cash Cash In is displayed separately and is not included as an expense. Promotional values are shown separately from Net Sales. Sales Less Recorded Expenses is not a complete net profit calculation.",
        MARGIN,
        190,
        { maxWidth: CONTENT_WIDTH }
      );

      drawFooter(doc, 2);

      /* DOWNLOAD */

      const safePeriod =
        (period || "Report")
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-|-$/g, "");

      const filename =
        `FUN2-${isYearly ? "Yearly" : "Monthly"}-Report-${safePeriod}.pdf`;

      doc.save(filename);

    } catch (error) {
      console.error("PDF export error:", error);

      const message =
        error instanceof Error
          ? error.message
          : String(error);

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

          {exporting
            ? "Generating PDF..."
            : "Download PDF"}
        </button>
      </div>
    </>
  );
}
