import { useState, useRef } from 'react';
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  parseCsv,
  getCsvTemplate,
  importCsvRows,
  type CsvImportType,
  type CsvImportResult,
} from '@/utils/csvImport';

const TYPE_DESCRIPTIONS: Record<CsvImportType, { label: string; hint: string }> = {
  candidates: {
    label: 'Candidates',
    hint: 'Required: name, electionId (ID or title). Optional: id, boothIds (semicolon-separated; auto-maps election to those booths), partyName, partySymbol, age, qualification, manifesto, photoUrl.',
  },
  elections: {
    label: 'Elections',
    hint: 'Required: title, constituency. Optional: id, boothIds (semicolon-separated; auto-maps election to existing booths), description, type, status, startDate, endDate, state.',
  },
  booths: {
    label: 'Polling Booths',
    hint: 'Required: name, constituency. Optional: id, electionIds (IDs or titles, semicolon-separated), voterIds (UUIDs or voterIdNumbers like VOT10001, semicolon-separated).',
  },
  voters: {
    label: 'Voters',
    hint: 'Required: name, voterIdNumber, constituency. Optional: id, boothId (ID or name), electionIds (auto-maps elections to that booth), gender, district, state, dateOfBirth, aadhaarNumber, hasVoted.',
  },
};

export function CsvImportManager() {
  const [importType, setImportType] = useState<CsvImportType>('candidates');
  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    const text = await file.text();
    const parsed = parseCsv(text);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
  };

  const handleDownloadTemplate = (type: CsvImportType) => {
    const { filename, content } = getCsvTemplate(type);
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    try {
      const res = await importCsvRows(importType, rows);
      setResult(res);
    } finally {
      setImporting(false);
    }
  };

  const handleReset = () => {
    setFileName('');
    setHeaders([]);
    setRows([]);
    setResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <FileSpreadsheet className="w-5 h-5 text-biochain-primary" />
          Bulk CSV Import
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-4">
          <div className="space-y-2 max-w-xs">
            <Label>Data Type to Import</Label>
            <Select
              value={importType}
              onValueChange={(v) => {
                setImportType(v as CsvImportType);
                setResult(null);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="candidates">Candidates</SelectItem>
                <SelectItem value="elections">Elections</SelectItem>
                <SelectItem value="booths">Polling Booths</SelectItem>
                <SelectItem value="voters">Voters</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Download CSV Templates</Label>
            <div className="flex flex-wrap gap-2">
              {(['candidates', 'elections', 'booths', 'voters'] as CsvImportType[]).map((type) => (
                <Button
                  key={type}
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadTemplate(type)}
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  {TYPE_DESCRIPTIONS[type].label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground bg-muted/40 p-3 rounded-md border border-border">
          {TYPE_DESCRIPTIONS[importType].hint}
        </p>

        <div
          className="border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:border-biochain-primary/60 transition-colors"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files?.[0]);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
          {fileName ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">{fileName}</p>
              <p className="text-xs text-muted-foreground">
                {rows.length} row{rows.length === 1 ? '' : 's'} detected ({headers.length} columns)
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Click or drag & drop a CSV file here
              </p>
              <p className="text-xs text-muted-foreground">Supports standard UTF-8 .csv files</p>
            </div>
          )}
        </div>

        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">
                Preview (first {Math.min(5, rows.length)} of {rows.length} rows)
              </span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={handleReset} disabled={importing}>
                  Clear
                </Button>
                <Button size="sm" onClick={handleImport} disabled={importing}>
                  {importing ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 mr-2" />
                      Import {rows.length} {TYPE_DESCRIPTIONS[importType].label}
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto border border-border rounded-md">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    {headers.map((h) => (
                      <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.slice(0, 5).map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/20">
                      {headers.map((h) => (
                        <td key={h} className="px-3 py-2 whitespace-nowrap max-w-[200px] truncate">
                          {row[h] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result && (
          <div className="p-4 rounded-md border border-border bg-muted/30 space-y-2">
            <div className="flex items-center gap-3 flex-wrap">
              <Badge variant="default" className="gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {result.imported} imported
              </Badge>
              {result.skipped > 0 && (
                <Badge variant="destructive" className="gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {result.skipped} skipped
                </Badge>
              )}
            </div>
            {result.errors.length > 0 && (
              <ul className="text-xs text-destructive space-y-1 max-h-32 overflow-y-auto">
                {result.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

