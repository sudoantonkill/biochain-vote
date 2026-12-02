import { apiService } from '@/services/apiService';
import type {
  BoothRecord,
  CandidateRecord,
  ElectionRecord,
  Voter,
} from '@/services/dbService';

export type CsvImportType = 'candidates' | 'elections' | 'booths' | 'voters';

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export interface CsvImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

/**
 * Parse a CSV string into headers and row objects, handling quoted fields,
 * escaped quotes (""), and CRLF/LF line endings.
 */
export function parseCsv(text: string): ParsedCsv {
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      if (current.trim().length > 0) {
        lines.push(current);
      }
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    lines.push(current);
  }

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const splitRow = (line: string): string[] => {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1];
      if (ch === '"') {
        if (quoted && next === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === ',' && !quoted) {
        cells.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cells.push(cell.trim());
    return cells;
  };

  const headers = splitRow(lines[0]).map((h) => h.replace(/^\uFEFF/, '').trim());
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitRow(lines[i]);
    if (values.every((v) => v === '')) continue;
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx] ?? '';
    });
    rows.push(row);
  }

  return { headers, rows };
}

export function getCsvTemplate(type: CsvImportType): { filename: string; content: string } {
  switch (type) {
    case 'candidates':
      return {
        filename: 'candidates_template.csv',
        content: [
          'id,electionId,boothIds,name,partyName,partySymbol,age,qualification,manifesto,photoUrl',
          'cand-demo-1,elec-demo-1,booth-demo-1,Aarav Sharma,Progressive Alliance,🌅,45,M.A. Political Science,Focus on digital governance and transparent public works,',
          'cand-demo-2,elec-demo-1,booth-demo-1,Meera Nair,Citizens Front,🌿,39,LL.B.,Strengthening local infrastructure and healthcare access,',
        ].join('\n'),
      };
    case 'elections':
      return {
        filename: 'elections_template.csv',
        content: [
          'id,title,description,type,status,startDate,endDate,constituency,state,boothIds',
          'elec-demo-1,2026 General Election,National parliamentary election,lok-sabha,active,2026-05-01,2026-05-15,New Delhi,Delhi,',
        ].join('\n'),
      };
    case 'booths':
      return {
        filename: 'booths_template.csv',
        content: [
          'id,name,constituency,electionIds,voterIds',
          'booth-demo-1,Government High School Booth 1,New Delhi,elec-demo-1,',
        ].join('\n'),
      };
    case 'voters':
      return {
        filename: 'voters_template.csv',
        content: [
          'id,name,voterIdNumber,constituency,boothId,electionIds,gender,district,state,dateOfBirth,aadhaarNumber,hasVoted',
          ',Rohan Verma,VOT10001,New Delhi,booth-demo-1,elec-demo-1,male,Central Delhi,Delhi,1992-04-12,,false',
          ',Priya Patel,VOT10002,New Delhi,booth-demo-1,elec-demo-1,female,Central Delhi,Delhi,1995-08-23,,false',
        ].join('\n'),
      };
  }
}

const VALID_ELECTION_TYPES = new Set(['lok-sabha', 'vidhan-sabha', 'municipal', 'panchayat']);
const VALID_ELECTION_STATUSES = new Set(['upcoming', 'active', 'completed']);

function splitList(value?: string): string[] {
  if (!value) return [];
  return value
    .split(/[;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function importCsvRows(
  type: CsvImportType,
  rows: Record<string, string>[]
): Promise<CsvImportResult> {
  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  const [existingVoters, existingBooths, existingElections] = await Promise.all([
    apiService.getVoters(),
    apiService.getBooths(),
    apiService.getElections(),
  ]);

  const votersByNumber = new Map<string, string>();
  for (const v of existingVoters) {
    if (v.voterIdNumber) votersByNumber.set(v.voterIdNumber.trim().toLowerCase(), v.id);
  }

  const boothsByName = new Map<string, string>();
  for (const b of existingBooths) {
    if (b.name) boothsByName.set(b.name.trim().toLowerCase(), b.id);
  }

  const electionsByTitle = new Map<string, string>();
  for (const e of existingElections) {
    if (e.title) electionsByTitle.set(e.title.trim().toLowerCase(), e.id);
  }

  const resolveVoterId = (val: string): string =>
    votersByNumber.get(val.trim().toLowerCase()) ?? val.trim();

  const resolveBoothId = (val: string): string =>
    boothsByName.get(val.trim().toLowerCase()) ?? val.trim();

  const resolveElectionId = (val: string): string =>
    electionsByTitle.get(val.trim().toLowerCase()) ?? val.trim();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2; // 1-indexed + header row

    try {
      if (type === 'candidates') {
        if (!row.name || !row.electionId) {
          skipped++;
          errors.push(`Row ${rowNum}: missing required "name" or "electionId".`);
          continue;
        }
        const electionId = resolveElectionId(row.electionId);
        const candidate: CandidateRecord = {
          id: row.id || `cand-${Date.now()}-${i}`,
          electionId,
          name: row.name,
          partyName: row.partyName || 'Independent',
          partySymbol: row.partySymbol || '🗳️',
          age: Number(row.age) || 35,
          qualification: row.qualification || '',
          manifesto: row.manifesto || '',
          photoUrl: row.photoUrl || '',
        };
        await apiService.saveCandidate(candidate);

        for (const rawBooth of splitList(row.boothIds)) {
          await apiService.assignElectionToBooth(resolveBoothId(rawBooth), electionId);
        }
        imported++;
      } else if (type === 'elections') {
        if (!row.title || !row.constituency) {
          skipped++;
          errors.push(`Row ${rowNum}: missing required "title" or "constituency".`);
          continue;
        }
        const rawType = (row.type || 'lok-sabha').toLowerCase();
        const rawStatus = (row.status || 'upcoming').toLowerCase();
        const electionId = row.id || `elec-${Date.now()}-${i}`;
        const election: ElectionRecord = {
          id: electionId,
          title: row.title,
          description: row.description || '',
          type: (VALID_ELECTION_TYPES.has(rawType) ? rawType : 'lok-sabha') as ElectionRecord['type'],
          status: (VALID_ELECTION_STATUSES.has(rawStatus) ? rawStatus : 'upcoming') as ElectionRecord['status'],
          startDate: row.startDate || new Date().toISOString().slice(0, 10),
          endDate: row.endDate || new Date().toISOString().slice(0, 10),
          constituency: row.constituency,
          state: row.state || '',
          createdAt: new Date().toISOString(),
        };
        await apiService.saveElection(election);
        electionsByTitle.set(election.title.trim().toLowerCase(), electionId);

        for (const rawBooth of splitList(row.boothIds)) {
          await apiService.assignElectionToBooth(resolveBoothId(rawBooth), electionId);
        }
        imported++;
      } else if (type === 'booths') {
        if (!row.name || !row.constituency) {
          skipped++;
          errors.push(`Row ${rowNum}: missing required "name" or "constituency".`);
          continue;
        }
        const boothId = row.id || `booth-${Date.now()}-${i}`;
        const booth: BoothRecord = {
          id: boothId,
          name: row.name,
          constituency: row.constituency,
        };
        await apiService.saveBooth(booth);
        boothsByName.set(booth.name.trim().toLowerCase(), boothId);

        for (const rawElec of splitList(row.electionIds)) {
          await apiService.assignElectionToBooth(boothId, resolveElectionId(rawElec));
        }
        for (const rawVoter of splitList(row.voterIds)) {
          await apiService.assignVoterToBooth(boothId, resolveVoterId(rawVoter));
        }
        imported++;
      } else if (type === 'voters') {
        if (!row.name || !row.voterIdNumber || !row.constituency) {
          skipped++;
          errors.push(`Row ${rowNum}: missing required "name", "voterIdNumber", or "constituency".`);
          continue;
        }
        const existingVoterId = row.voterIdNumber
          ? votersByNumber.get(row.voterIdNumber.trim().toLowerCase())
          : undefined;
        const voterId = row.id || existingVoterId || crypto.randomUUID();
        const gender = row.gender?.toLowerCase();
        const voter: Voter = {
          id: voterId,
          name: row.name,
          voterIdNumber: row.voterIdNumber,
          constituency: row.constituency,
          fingerprint: row.fingerprint || '',
          hasVoted: row.hasVoted?.toLowerCase() === 'true',
          aadhaarNumber: row.aadhaarNumber || undefined,
          dateOfBirth: row.dateOfBirth || undefined,
          gender: gender === 'male' || gender === 'female' || gender === 'other' ? gender : undefined,
          district: row.district || undefined,
          state: row.state || undefined,
          registeredAt: new Date().toISOString(),
        };
        await apiService.saveVoter(voter);
        votersByNumber.set(voter.voterIdNumber.trim().toLowerCase(), voterId);

        if (row.boothId) {
          const resolvedBooth = resolveBoothId(row.boothId);
          await apiService.assignVoterToBooth(resolvedBooth, voterId);
          for (const rawElec of splitList(row.electionIds)) {
            await apiService.assignElectionToBooth(resolvedBooth, resolveElectionId(rawElec));
          }
        }
        imported++;
      }
    } catch (err) {
      skipped++;
      const message =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unknown error';
      errors.push(`Row ${rowNum}: ${message}`);
    }
  }

  return { imported, skipped, errors };
}
