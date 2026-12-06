import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Building2, CalendarDays, CheckCircle2, Fingerprint, IdCard, Loader2, MapPin, ShieldCheck, Ticket, UsersRound } from 'lucide-react';
import { apiService, type CredentialPassDetails } from '@/services/apiService';

function formatDate(value?: string) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString();
}

export default function PublicCredential() {
  const { passToken = '' } = useParams();
  const [pass, setPass] = useState<CredentialPassDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const loadCredential = async () => {
      try {
        const resolvedPass = await apiService.resolveCredentialPass(passToken);
        if (!resolvedPass) {
          setNotFound(true);
          return;
        }
        setPass(resolvedPass);
      } catch (error) {
        console.error('Unable to load public credential', error);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    loadCredential();
  }, [passToken]);

  const passId = useMemo(() => passToken ? `BC-${passToken.slice(0, 12).toUpperCase()}` : '', [passToken]);
  const isIdentity = pass?.passType === 'identity';

  if (loading) {
    return <div className="min-h-screen grid place-items-center bg-slate-950"><div className="flex items-center gap-3 text-slate-200"><Loader2 className="h-6 w-6 animate-spin text-cyan-300" /> Loading secure credential…</div></div>;
  }

  if (notFound || !pass) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-950 p-6 text-center text-slate-100">
        <div className="max-w-md rounded-3xl border border-white/10 bg-slate-900 p-8 shadow-2xl">
          <ShieldCheck className="mx-auto h-12 w-12 text-amber-300" />
          <h1 className="mt-5 font-display text-2xl font-bold">Credential unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">This voter credential cannot be found or is no longer available for verification.</p>
          <Link to="/" className="mt-6 inline-flex rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950">Return to BioChain Vote</Link>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,_#164e63,_#020617_42%,_#0f172a)] px-4 py-8 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-cyan-200 transition hover:text-white"><ShieldCheck className="h-5 w-5" /> BioChain Vote</Link>
          <span className="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-emerald-200"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" /> Verified credential</span>
        </header>

        <section className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-slate-950/75 shadow-[0_24px_80px_rgba(8,47,73,0.55)] backdrop-blur-xl">
          <div className={`h-2 w-full ${isIdentity ? 'bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500' : 'bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500'}`} />
          <div className="absolute -right-24 top-2 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
          <div className="relative p-6 sm:p-9">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-4">
                <div className={`grid h-16 w-16 place-items-center rounded-2xl border ${isIdentity ? 'border-cyan-300/30 bg-cyan-300/10 text-cyan-200' : 'border-amber-300/30 bg-amber-300/10 text-amber-200'}`}>
                  {isIdentity ? <Fingerprint className="h-8 w-8" /> : <Ticket className="h-8 w-8" />}
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.22em] text-slate-400">{isIdentity ? 'Digital voter identity' : 'Official booth voting pass'}</p>
                  <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{pass.name}</h1>
                  <p className="mt-1 font-mono text-xs text-cyan-200">Credential ID · {passId}</p>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Credential status</p>
                <p className="mt-1 text-sm font-bold text-emerald-300">VALID</p>
              </div>
            </div>

            {isIdentity ? (
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <CredentialDetail icon={IdCard} label="Voter ID" value={pass.voterIdNumber || 'Not recorded'} />
                <CredentialDetail icon={MapPin} label="Constituency" value={pass.constituency || 'Not recorded'} />
                <CredentialDetail icon={Building2} label="Assigned polling booth" value={pass.boothName || 'Booth assignment pending'} />
                <CredentialDetail icon={CalendarDays} label="Registered" value={formatDate(pass.registeredAt)} />
                <CredentialDetail icon={UsersRound} label="Election access" value={`${pass.elections.length} enrolled election${pass.elections.length === 1 ? '' : 's'}`} />
                <CredentialDetail icon={ShieldCheck} label="Identity verification" value="Identity credential active" />
              </div>
            ) : (
              <div className="mt-8 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <CredentialDetail icon={Building2} label="Designated booth" value={pass.boothName || 'Booth assignment pending'} />
                  <CredentialDetail icon={MapPin} label="Booth constituency" value={pass.boothConstituency || pass.constituency || 'Not recorded'} />
                  <CredentialDetail icon={IdCard} label="Voter ID" value={pass.voterIdNumber || 'Not recorded'} />
                  <CredentialDetail icon={CalendarDays} label="Pass issued" value={formatDate(pass.registeredAt)} />
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-200">Permitted elections</p>
                  {pass.elections.length ? <div className="mt-3 flex flex-wrap gap-2">{pass.elections.map(election => <span key={election.id} className="rounded-full border border-amber-200/20 bg-amber-200/10 px-3 py-1.5 text-xs font-medium text-amber-100">{election.title} · {election.status}</span>)}</div> : <p className="mt-2 text-sm text-slate-300">No election is currently assigned to this booth.</p>}
                </div>
                <p className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-4 text-sm leading-relaxed text-slate-300"><BadgeCheck className="mr-2 inline h-4 w-4 text-cyan-200" />Present this pass at the designated booth. Election staff must verify the holder against official election records before enabling a ballot.</p>
              </div>
            )}
          </div>
        </section>
        <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-relaxed text-slate-400">This is a credential-view page. It displays identity and booth-assignment information only; it never reveals a ballot choice or voting receipt.</p>
      </div>
    </main>
  );
}

function CredentialDetail({ icon: Icon, label, value }: { icon: typeof IdCard; label: string; value: string }) {
  return <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"><Icon className="h-4 w-4 text-cyan-200" /><p className="mt-3 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-100">{value}</p></div>;
}
