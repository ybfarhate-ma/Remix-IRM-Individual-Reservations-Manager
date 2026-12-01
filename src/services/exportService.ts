import type { BusinessProfile, DocumentTemplate } from '../types/irm';
import { formatDate } from '../utils/formatDate';

export interface ExportColumn {
  key: string;
  headerAr: string;
}

/**
 * Generates a real sortable Excel XML Spreadsheet (.xls) file with RTL support and triggers download.
 * Never uses images inside Excel — outputs genuine structured XML rows & cells.
 */
export function exportToExcelSpreadsheet(params: {
  fileName: string;
  sheetName: string;
  titleAr: string;
  subtitleAr?: string;
  columns: ExportColumn[];
  rows: Array<Record<string, string | number>>;
  businessProfile?: BusinessProfile;
  template?: DocumentTemplate;
}): void {
  const { fileName, sheetName, titleAr, subtitleAr, columns, rows, businessProfile, template } = params;
  const vis = template?.visibility;

  const headerLines: string[] = [];
  if (businessProfile && (!vis || vis.showTradeName)) {
    headerLines.push(businessProfile.tradeNameAr);
  }
  if (businessProfile && (!vis || vis.showPersonalName)) {
    headerLines.push(businessProfile.professionalName);
  }
  if (businessProfile && (!vis || vis.showPhone)) {
    headerLines.push(`هاتف: ${businessProfile.phone}`);
  }
  if (businessProfile && (!vis || vis.showTaxNumber) && businessProfile.taxNumber) {
    headerLines.push(`الرقم الضريبي: ${businessProfile.taxNumber}`);
  }

  const escapeXml = (val: string | number): string =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const xmlRows: string[] = [];

  if (headerLines.length > 0) {
    xmlRows.push(
      `<Row><Cell ss:StyleID="BrandHeader"><Data ss:Type="String">${escapeXml(headerLines.join(' | '))}</Data></Cell></Row>`
    );
  }
  xmlRows.push(
    `<Row><Cell ss:StyleID="Title"><Data ss:Type="String">${escapeXml(titleAr)} — تاريخ الإصدار: ${formatDate(new Date())}</Data></Cell></Row>`
  );
  if (subtitleAr) {
    xmlRows.push(
      `<Row><Cell ss:StyleID="Subtitle"><Data ss:Type="String">${escapeXml(subtitleAr)}</Data></Cell></Row>`
    );
  }

  // Table Headers
  const headerCells = columns
    .map((c) => `<Cell ss:StyleID="TableHeader"><Data ss:Type="String">${escapeXml(c.headerAr)}</Data></Cell>`)
    .join('');
  xmlRows.push(`<Row>${headerCells}</Row>`);

  // Data Rows
  for (const row of rows) {
    const cells = columns
      .map((col) => {
        const val = row[col.key] ?? '';
        const isNum = typeof val === 'number' && Number.isFinite(val);
        return `<Cell ss:StyleID="CellData"><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(val)}</Data></Cell>`;
      })
      .join('');
    xmlRows.push(`<Row>${cells}</Row>`);
  }

  const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="BrandHeader">
   <Font ss:FontName="Cairo" ss:Size="11" ss:Bold="1" ss:Color="#0F1D3A"/>
  </Style>
  <Style ss:ID="Title">
   <Font ss:FontName="Cairo" ss:Size="13" ss:Bold="1" ss:Color="#6E1423"/>
  </Style>
  <Style ss:ID="Subtitle">
   <Font ss:FontName="Cairo" ss:Size="10" ss:Color="#475569"/>
  </Style>
  <Style ss:ID="TableHeader">
   <Font ss:FontName="Cairo" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0F1D3A" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="CellData">
   <Font ss:FontName="Cairo" ss:Size="10" ss:Color="#0F1D3A"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 28))}" ss:RightToLeft="1">
  <Table>
   ${xmlRows.join('\n   ')}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
  triggerBlobDownload(blob, `${fileName}.xls`);
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
