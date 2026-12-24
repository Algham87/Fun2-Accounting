
"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type Metric = {
  label: string;
  value: string;
};

type TableData = {
  headers: string[];
  rows: string[][];
};

type PdfDocument = jsPDF & {
  lastAutoTable?: { finalY: number };
};

type DailyBranchEntry = {
  date: string;
  baburaja: number;
  berakas: number;
};

const PAGE_WIDTH = 297;
const PAGE_HEIGHT = 210;
const MARGIN = 12;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const HEADER_BOTTOM = 34;
const CONTENT_BOTTOM = 190;

function cleanText(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function formatBND(value: number) {
  return `BND ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function readPeriod(report: Element) {
  const paragraphs = Array.from(report.querySelectorAll("p"));

  const period = paragraphs.find((item) => {
    const text = cleanText(item.textContent).toLowerCase();

    return (
      text.startsWith("period:") ||
      text.startsWith("report period:")
    );
  });

  return cleanText(period?.textContent)
    .replace(/^report\s+period:\s*/i, "")
    .replace(/^period:\s*/i, "");
}

function readKpis(report: Element): Metric[] {
  return Array.from(
    report.querySelectorAll<HTMLElement>("article.glass-panel")
  )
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

function findSection(
  report: Element,
  keywords: string[]
): HTMLElement | null {
  const headings = Array.from(report.querySelectorAll("h3"));

  const heading = headings.find((item) => {
    const text = cleanText(item.textContent).toLowerCase();

    return keywords.some((keyword) =>
      text.includes(keyword.toLowerCase())
    );
  });

  return (
    (heading?.closest(".glass-panel") as HTMLElement | null) ?? null
  );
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
  ).map((cell) => cleanText(cell.textContent));

  const rows = Array.from(
    table.querySelectorAll("tbody tr")
  )
    .map((row) =>
      Array.from(row.querySelectorAll("td")).map((cell) =>
        cleanText(cell.textContent)
      )
    )
    .filter((row) => row.some(Boolean));

  return { headers, rows };
}

function drawHeader(
  doc: jsPDF,
  title: string,
  period: string,
  pageNumber: number
) {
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

  doc.text(`PAGE ${pageNumber}`, PAGE_WIDTH - MARGIN, 15, {
    align: "right",
  });

  doc.setDrawColor(20, 137, 195);
  doc.setLineWidth(0.6);

  doc.line(MARGIN, 31, PAGE_WIDTH - MARGIN, 31);
}

function drawFooter(
  doc: jsPDF,
  pageNumber: number,
  totalPages: number
) {
  doc.setDrawColor(220, 228, 236);
  doc.setLineWidth(0.25);

  doc.line(MARGIN, 201, PAGE_WIDTH - MARGIN, 201);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(110, 124, 140);

  doc.text(
    "FUN2 Accounting System | Brunei Darussalam",
    MARGIN,
    205
  );

  doc.text(
    `Page ${pageNumber} of ${totalPages}`,
    PAGE_WIDTH - MARGIN,
    205,
    { align: "right" }
  );
}


function drawKpis(
  doc: jsPDF,
  metrics: Metric[],
  y: number
) {
  if (!metrics.length) return y;

  const gap = 4;
  const count = Math.min(metrics.length, 4);
  const cardWidth =
    (CONTENT_WIDTH - gap * (count - 1)) / count;
  const cardHeight = 22;

  metrics.slice(0, 4).forEach((item, index) => {
    const x = MARGIN + index * (cardWidth + gap);

    // Warna dasar kotak KPI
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

    // Warna label KPI
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(95, 112, 130);

    doc.text(item.label, x + 4, y + 7, {
      maxWidth: cardWidth - 8,
    });

    // Tentukan warna angka berdasarkan nama KPI
    const label = item.label.toLowerCase();

    if (label.includes("petty cash out") || label === "bank expenses") {
      // Merah
      doc.setTextColor(220, 38, 38);
    } else if (label.includes("total expenses")) {
      // Orange
      doc.setTextColor(234, 88, 12);
    } else {
      // Warna biru untuk KPI lainnya
      doc.setTextColor(13, 112, 171);
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);

    doc.text(item.value, x + 4, y + 16, {
      maxWidth: cardWidth - 8,
    });
  });

  return y + cardHeight + 6;
}


function drawOperatingBox(
  doc: jsPDF,
  headline: string,
  y: number
) {
  if (!headline) return y;

  doc.setFillColor(240, 248, 253);
  doc.setDrawColor(190, 220, 238);

  doc.roundedRect(
    MARGIN,
    y,
    CONTENT_WIDTH,
    19,
    2,
    2,
    "FD"
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(90, 108, 126);

  doc.text(
    "SALES LESS RECORDED EXPENSES",
    MARGIN + 5,
    y + 7
  );

  doc.setFontSize(14);
  doc.setTextColor(15, 124, 181);

  doc.text(
    headline,
    PAGE_WIDTH - MARGIN - 5,
    y + 12,
    { align: "right" }
  );

  return y + 25;
}

function drawSectionTitle(
  doc: jsPDF,
  title: string,
  y: number
) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(31, 74, 103);

  doc.text(title, MARGIN, y);
}

function drawOverviewTable(
  doc: jsPDF,
  title: string,
  data: TableData,
  y: number
) {
  drawSectionTitle(doc, title, y);

  if (!data.rows.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(110, 124, 140);

    doc.text(
      "No records for this period.",
      MARGIN,
      y + 8
    );

    return y + 15;
  }

  autoTable(doc, {
    startY: y + 4,
    head: [data.headers],
    body: data.rows,
    theme: "grid",
    tableWidth: CONTENT_WIDTH,
    margin: {
      left: MARGIN,
      right: MARGIN,
      top: HEADER_BOTTOM,
      bottom: 13,
    },
    pageBreak: "avoid",
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 7,
      cellPadding: 1.5,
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
    },
    alternateRowStyles: {
      fillColor: [249, 251, 253],
    },
  });

  return (
    ((doc as PdfDocument).lastAutoTable?.finalY ?? y + 15) + 6
  );
}

function readDailyBranchChart(
  report: Element,
  isYearly = false
): {
  entries: DailyBranchEntry[];
  baburajaTotal: number;
  berakasTotal: number;
  combinedTotal: number;
} {
  const chart = report.querySelector(
    isYearly
      ? "[data-pdf-yearly-chart]"
      : "[data-pdf-daily-chart]"
  );

  if (!chart) {
    return {
      entries: [],
      baburajaTotal: 0,
      berakasTotal: 0,
      combinedTotal: 0,
    };
  }

  const entries = Array.from(
    chart.querySelectorAll<HTMLElement>(
      isYearly ? "[data-month]" : "[data-date]"
    )
  ).map((item) => ({
    date: isYearly
      ? item.dataset.month ?? ""
      : item.dataset.date ?? "",
    baburaja: Math.max(
      0,
      Number(item.dataset.baburaja ?? 0)
    ),
    berakas: Math.max(
      0,
      Number(item.dataset.berakas ?? 0)
    ),
  }));

  const totals = chart.querySelector<HTMLElement>(
    "[data-baburaja-total]"
  );

  const baburajaTotal = Number(
    totals?.dataset.baburajaTotal ??
      entries.reduce((sum, item) => sum + item.baburaja, 0)
  );

  const berakasTotal = Number(
    totals?.dataset.berakasTotal ??
      entries.reduce((sum, item) => sum + item.berakas, 0)
  );

  const combinedTotal = Number(
    totals?.dataset.combinedTotal ??
      baburajaTotal + berakasTotal
  );

  return {
    entries,
    baburajaTotal,
    berakasTotal,
    combinedTotal,
  };
}

function drawDailyChart(
  doc: jsPDF,
  report: Element,
  y: number,
  isYearly = false
) {
  const chartData = readDailyBranchChart(report, isYearly);

  const {
    entries,
    baburajaTotal,
    berakasTotal,
    combinedTotal,
  } = chartData;

  drawSectionTitle(
    doc,
    isYearly ? "Annual Sales Chart" : "Daily Sales Performance",
    y
  );

  if (!entries.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(110, 124, 140);

    doc.text(
      isYearly
        ? "No annual sales records for this period."
        : "No daily sales records for this period.",
      MARGIN,
      y + 9
    );

    return y + 16;
  }

  const chartX = MARGIN + 13;
  const chartY = y + 9;
  const chartWidth = CONTENT_WIDTH - 17;
  const chartHeight = isYearly ? 29 : 34;

  const bottomY = chartY + chartHeight;
  const rightX = chartX + chartWidth;

  const maxValue = Math.max(
    ...entries.flatMap((item) => [
      item.baburaja,
      item.berakas,
    ]),
    1
  );

  const magnitude = Math.pow(
    10,
    Math.floor(Math.log10(maxValue))
  );

  const normalized = maxValue / magnitude;

  const niceMaximum =
    (normalized <= 1
      ? 1
      : normalized <= 2
        ? 2
        : normalized <= 5
          ? 5
          : 10) * magnitude;

  const yAxisSteps = 4;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(190, 202, 215);
  doc.setLineWidth(0.25);

  doc.roundedRect(
    chartX,
    chartY,
    chartWidth,
    chartHeight,
    1,
    1,
    "FD"
  );

  for (let i = 0; i <= yAxisSteps; i++) {
    const ratio = i / yAxisSteps;
    const lineY = bottomY - ratio * chartHeight;
    const axisValue = niceMaximum * ratio;

    doc.setDrawColor(
      i === 0 ? 110 : 220,
      i === 0 ? 125 : 228,
      i === 0 ? 140 : 235
    );

    doc.setLineWidth(i === 0 ? 0.45 : 0.2);
    doc.line(chartX, lineY, rightX, lineY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.3);
    doc.setTextColor(100, 116, 139);

    doc.text(
      axisValue.toLocaleString("en-US", {
        maximumFractionDigits: 0,
      }),
      chartX - 2,
      lineY + 1.8,
      { align: "right" }
    );
  }

  doc.setDrawColor(110, 125, 140);
  doc.setLineWidth(0.45);

  doc.line(chartX, chartY, chartX, bottomY);
  doc.line(chartX, bottomY, rightX, bottomY);

  const groupWidth = chartWidth / entries.length;
  const innerGap = entries.length > 25 ? 0.2 : 0.55;

  const barWidth = Math.max(
    0.25,
    Math.min(
      isYearly ? 7 : 2.8,
      (groupWidth * 0.72 - innerGap) / 2
    )
  );

  const groupBarWidth = barWidth * 2 + innerGap;

  entries.forEach((entry, index) => {
    const groupCenter =
      chartX + index * groupWidth + groupWidth / 2;

    const firstBarX = groupCenter - groupBarWidth / 2;
    const secondBarX = firstBarX + barWidth + innerGap;

    const baburajaHeight =
      (entry.baburaja / niceMaximum) * chartHeight;

    const berakasHeight =
      (entry.berakas / niceMaximum) * chartHeight;

    // Babu Raja - Blue
    if (entry.baburaja > 0) {
      doc.setFillColor(14, 165, 233);

      doc.roundedRect(
        firstBarX,
        bottomY - baburajaHeight,
        barWidth,
        Math.max(0.35, baburajaHeight),
        0.25,
        0.25,
        "F"
      );
    }

    // Berakas - Pink
    if (entry.berakas > 0) {
      doc.setFillColor(236, 72, 153);

      doc.roundedRect(
        secondBarX,
        bottomY - berakasHeight,
        barWidth,
        Math.max(0.35, berakasHeight),
        0.25,
        0.25,
        "F"
      );
    }
  });

  const labelInterval = isYearly
    ? 1
    : entries.length <= 16
      ? 1
      : entries.length <= 24
        ? 2
        : 5;

  entries.forEach((entry, index) => {
    if (
      index % labelInterval !== 0 &&
      index !== entries.length - 1
    ) {
      return;
    }

    const x =
      chartX + index * groupWidth + groupWidth / 2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(isYearly ? 7 : 5.3);
    doc.setTextColor(100, 116, 139);

    doc.text(entry.date, x, bottomY + 4.5, {
      align: "center",
    });
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(5.8);
  doc.setTextColor(90, 105, 120);

  doc.text(
    isYearly ? "MONTH" : "DATE",
    chartX + chartWidth / 2,
    bottomY + 10,
    { align: "center" }
  );

  doc.text("BND", MARGIN, chartY - 2);

  const legendY = bottomY + 14;

  doc.setFillColor(14, 165, 233);
  doc.roundedRect(
    MARGIN + 2,
    legendY - 2.1,
    3,
    3,
    0.5,
    0.5,
    "F"
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(65, 80, 95);

  doc.text("Babu Raja / Kiarong", MARGIN + 7, legendY);

  doc.setFillColor(236, 72, 153);
  doc.roundedRect(
    MARGIN + 48,
    legendY - 2.1,
    3,
    3,
    0.5,
    0.5,
    "F"
  );

  doc.text("Berakas", MARGIN + 53, legendY);

  const totalY = legendY + 5;
  const totalGap = 3;
  const totalCardWidth =
    (CONTENT_WIDTH - totalGap * 2) / 3;
  const totalCardHeight = isYearly ? 11 : 13;

  const totalCards = [
    {
      label: isYearly
        ? "ANNUAL NET SALES - BABU RAJA"
        : "MONTHLY NET SALES - BABU RAJA",
      value: formatBND(baburajaTotal),
      color: [14, 165, 233] as [number, number, number],
    },
    {
      label: isYearly
        ? "ANNUAL NET SALES - BERAKAS"
        : "MONTHLY NET SALES - BERAKAS",
      value: formatBND(berakasTotal),
      color: [236, 72, 153] as [number, number, number],
    },
    {
      label: isYearly
        ? "TOTAL ANNUAL NET SALES"
        : "TOTAL MONTHLY NET SALES",
      value: formatBND(combinedTotal),
      color: [15, 124, 181] as [number, number, number],
    },
  ];

  totalCards.forEach((card, index) => {
    const x =
      MARGIN + index * (totalCardWidth + totalGap);

    doc.setFillColor(248, 251, 253);
    doc.setDrawColor(220, 228, 236);

    doc.roundedRect(
      x,
      totalY,
      totalCardWidth,
      totalCardHeight,
      1.2,
      1.2,
      "FD"
    );

    doc.setFillColor(...card.color);

    doc.roundedRect(
      x,
      totalY,
      1.3,
      totalCardHeight,
      0.5,
      0.5,
      "F"
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.4);
    doc.setTextColor(100, 116, 139);

    doc.text(card.label, x + 4, totalY + 4);

    doc.setFontSize(8);
    doc.setTextColor(35, 55, 75);

    doc.text(card.value, x + 4, totalY + 9.5);
  });

  return totalY + totalCardHeight + 5;
}

function readOperatingHeadline(report: Element) {
  const panel = findSection(report, ["Operating Summary"]);

  if (!panel) return "";

  const strongs = Array.from(
    panel.querySelectorAll("strong")
  );

  return cleanText(strongs[0]?.textContent);
}

function readLegacyYearlyData(report: Element) {
  const paymentPanel = findSection(report, [
    "Sales Payment Summary",
    "Annual Payment Summary",
  ]);

  const monthlyPanel = findSection(report, [
    "Monthly Financial Summary",
  ]);

  const shiftPanel = findSection(report, ["Shift History"]);

  const operatingPanel = findSection(report, [
    "Operating Summary",
  ]);

  const paymentMetrics = paymentPanel
    ? Array.from(
        paymentPanel.querySelectorAll<HTMLElement>(
          ".rounded-2xl, .rounded-xl"
        )
      )
        .map((card) => ({
          label: cleanText(
            card.querySelector("p")?.textContent
          ),
          value: cleanText(
            card.querySelector("strong")?.textContent
          ),
        }))
        .filter((item) => item.label && item.value)
    : [];

  const readOperatingMetrics = () => {
    if (!operatingPanel) return [];

    const grid = operatingPanel.querySelector(".grid");

    if (!grid) return [];

    return Array.from(grid.children)
      .map((item) => [
        cleanText(item.querySelector("p")?.textContent),
        cleanText(item.querySelector("strong")?.textContent),
      ])
      .filter((row) => row.some(Boolean));
  };

  return {
    paymentTable: {
      headers: ["Payment Method", "Amount"],
      rows: paymentMetrics.map((item) => [
        item.label,
        item.value,
      ]),
    },
    monthlyTable: readTable(monthlyPanel),
    shiftTable: readTable(shiftPanel),
    operatingTable: {
      headers: ["Description", "Amount"],
      rows: readOperatingMetrics(),
    },
  };
}

function drawDetailTable(
  doc: jsPDF,
  title: string,
  data: TableData,
  startY: number
) {
  let y = startY;

  if (y + 14 > CONTENT_BOTTOM) {
    doc.addPage("a4", "landscape");
    y = HEADER_BOTTOM + 5;
  }

  drawSectionTitle(doc, title, y);

  if (!data.headers.length || !data.rows.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(110, 124, 140);

    doc.text(
      "No records for this period.",
      MARGIN,
      y + 8
    );

    return y + 15;
  }

  autoTable(doc, {
    startY: y + 4,
    head: [data.headers],
    body: data.rows,
    theme: "grid",
    tableWidth: CONTENT_WIDTH,
    margin: {
      left: MARGIN,
      right: MARGIN,
      top: HEADER_BOTTOM + 2,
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
    alternateRowStyles: {
      fillColor: [249, 251, 253],
    },
  });

  return (
    ((doc as PdfDocument).lastAutoTable?.finalY ?? y + 18) + 9
  );
}

function readPdfSection(
  report: Element,
  key: string
): TableData {
  const section = report.querySelector<HTMLElement>(
    `[data-pdf-section="${key}"]`
  );

  return readTable(section);
}

function readPdfMetric(report: Element, key: string) {
  const element = report.querySelector<HTMLElement>(
    `[data-pdf-metric="${key}"]`
  );

  return cleanText(element?.textContent);
}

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
          report.querySelector(
            ".dashboard-welcome h1"
          )?.textContent
        ) ||
        (isYearly
          ? "Yearly Financial Report"
          : "Monthly Financial Report");

      const period = readPeriod(report);

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      if (isYearly) {
        // ==========================================
        // YEARLY PAGE 1: ANNUAL OVERVIEW
        // ==========================================

        const kpis = readKpis(report);
        const data = readLegacyYearlyData(report);

        let y = 38;

        // Four KPI cards
        y = drawKpis(doc, kpis, y);

        // Annual Operating Overview
        y = drawOverviewTable(
          doc,
          "Annual Operating Overview",
          data.operatingTable,
          y
        );

        // Annual Sales Chart
        y = drawDailyChart(
          doc,
          report,
          y,
          true
        );

        // ==========================================
        // YEARLY PAGE 2+: FINANCIAL DETAILS
        // ==========================================

        doc.addPage("a4", "landscape");

        let detailY = HEADER_BOTTOM + 7;

        const yearlySections = [
          {
            title: "Annual Payment Summary",
            data: data.paymentTable,
          },
          {
            title: "Monthly Financial Summary",
            data: data.monthlyTable,
          },
          {
            title: "Shift History",
            data: data.shiftTable,
          },
        ];

        for (const section of yearlySections) {
          detailY = drawDetailTable(
            doc,
            section.title,
            section.data,
            detailY
          );
        }
      } else {
        // ==========================================
        // MONTHLY PAGE 1: OVERVIEW
        // ==========================================

        let y = 38;

        y = drawKpis(
          doc,
          readKpis(report),
          y
        );

        y = drawOperatingBox(
          doc,
          readOperatingHeadline(report),
          y
        );

        y = drawDailyChart(
          doc,
          report,
          y
        );

        // ==========================================
        // MONTHLY PAGE 2+: FINANCIAL DETAILS
        // ==========================================

        doc.addPage("a4", "landscape");

        let detailY = HEADER_BOTTOM + 7;

        const sections = [
          {
            title: "Payment Method Summary",
            key: "payments",
          },
          {
            title: "Shift History",
            key: "shifts",
          },
          {
            title: "Legacy Sales Payment Details",
            key: "legacy-payments",
          },
          {
            title: "Petty Cash Details",
            key: "petty-cash",
          },
          {
            title: "Bank Expenses Details",
            key: "bank-expenses",
          },
        ];

        for (const section of sections) {
          detailY = drawDetailTable(
            doc,
            section.title,
            readPdfSection(report, section.key),
            detailY
          );
        }

        const branchFilter = readPdfMetric(
          report,
          "branch-filter"
        );

        if (branchFilter) {
          if (detailY + 7 > CONTENT_BOTTOM) {
            doc.addPage("a4", "landscape");
            detailY = HEADER_BOTTOM + 7;
          }

          doc.setFont("helvetica", "italic");
          doc.setFontSize(7);
          doc.setTextColor(110, 124, 140);

          doc.text(
            `Branch filter: ${branchFilter}`,
            MARGIN,
            detailY + 2
          );
        }
      }

      // ==========================================
      // HEADER AND FOOTER FOR ALL PAGES
      // ==========================================

      const totalPages = doc.getNumberOfPages();

      for (let page = 1; page <= totalPages; page += 1) {
        doc.setPage(page);

        drawHeader(
          doc,
          title,
          period,
          page
        );

        drawFooter(
          doc,
          page,
          totalPages
        );
      }

      // ==========================================
      // FILE NAME
      // ==========================================

      const safePeriod = (
        period || (isYearly ? "Yearly" : "Monthly")
      )
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "");

      doc.save(
        `FUN2-${isYearly ? "Yearly" : "Monthly"}-Report-${safePeriod}.pdf`
      );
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
