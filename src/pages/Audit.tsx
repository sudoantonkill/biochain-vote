import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, BarChart3, Loader2, CheckCircle2, AlertCircle, Database, Info, Network, Hash, CloudUpload, Trophy, TrendingUp, Users, Landmark, Medal, Activity, ChevronRight, CircleCheckBig, Sparkles, LockKeyhole, Maximize2, Minimize2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/useAppStore';
import { apiService } from '@/services/apiService';
import type { ElectionRecord } from '@/services/dbService';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, AreaChart, Area, Label, ReferenceLine, ReferenceDot, RadialBarChart, RadialBar, PolarAngleAxis } from 'recharts';

// Party colors for charts
const PARTY_COLORS: Record<string, string> = {
  'Bharatiya Janata Party': '#F97316',
  'Indian National Congress': '#3B82F6',
  'Aam Aadmi Party': '#06B6D4',
  'Samajwadi Party': '#EF4444',
  'Bahujan Samaj Party': '#10B981',
  'Shiv Sena': '#F59E0B',
  'Independent': '#8B5CF6',
};
const CHART_COLORS = ['#F97316', '#3B82F6', '#10B981', '#EF4444', '#8B5CF6', '#06B6D4', '#F59E0B'];

function getPartyColor(partyName: string, index: number): string {
  return PARTY_COLORS[partyName] || CHART_COLORS[index % CHART_COLORS.length];
}

function ResultTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload || {};
  const isCumulative = typeof point.cumulativeVotes === 'number';
  const displayValue = isCumulative ? point.cumulativeVotes : payload[0].value;
  const markLabel = point.fullName || point.name || point.time || label || 'Verified data point';
  const timeWindow = point.windowEnd && point.windowEnd !== point.time
    ? `${point.time} – ${point.windowEnd}`
    : null;
  return (
    <div className="result-tooltip">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-200">{markLabel}</p>
      {timeWindow && <p className="mt-1 text-[10px] text-slate-300">Window: {timeWindow}</p>}
      <p className="mt-1 font-display text-lg font-bold text-white">{displayValue} <span className="text-xs font-normal text-slate-300">{isCumulative ? 'ballots accumulated' : 'verified votes'}</span></p>
      {isCumulative && <p className="mt-1 text-xs text-emerald-200">+{point.votes} ballot{point.votes === 1 ? '' : 's'} in this {point.granularity || 'time'} window</p>}
      {point.party && <p className="mt-1 text-xs text-slate-300">{point.party}</p>}
    </div>
  );
}

function CumulativeActiveDot({ cx, cy, payload }: any) {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !payload) return null;
  return (
    <g pointerEvents="none">
      <circle cx={cx} cy={cy} r={6} fill="#ECFDF5" stroke="#10B981" strokeWidth={3} />
      <text x={cx + 11} y={cy - 11} fill="#D1FAE5" fontSize={12} fontWeight={800}>
        {payload.cumulativeVotes}
      </text>
    </g>
  );
}

/**
 * Recharts does hit-testing for every rendered point/bar. Election telemetry
 * can contain one timestamp per ballot, which is visually noisy and makes
 * hover work unnecessarily hard. Keep a compact, representative timeline
 * while preserving the vote total in each reported time window.
 */
function compactTelemetry(points: any[], maximumPoints = 10) {
  if (points.length <= maximumPoints) return points;
  const windowSize = Math.ceil(points.length / maximumPoints);
  const compacted: any[] = [];
  for (let start = 0; start < points.length; start += windowSize) {
    const window = points.slice(start, start + windowSize);
    const first = window[0];
    const last = window[window.length - 1];
    compacted.push({
      ...first,
      time: first.time,
      windowEnd: last.time,
      votes: window.reduce((sum, point) => sum + Number(point.votes || 0), 0),
      granularity: `${window.length} ballot window${window.length === 1 ? '' : 's'}`,
    });
  }
  return compacted;
}

export default function AuditPage() {
  const { isAdmin, currentVoter } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedElectionId = searchParams.get('election');
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [selectedElection, setSelectedElection] = useState<ElectionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [analytics, setAnalytics] = useState<any>(null);
  const [error, setError] = useState('');
  const [focusedCandidateId, setFocusedCandidateId] = useState<string | null>(null);
  const [expandedChart, setExpandedChart] = useState<string | null>(null);
  const [cumulativeCursor, setCumulativeCursor] = useState<any | null>(null);
  const [cumulativeHovering, setCumulativeHovering] = useState(false);
  const [hoveredMark, setHoveredMark] = useState<{ chart: string; index: number } | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        await apiService.initialize();
        // Administrators can audit every election. Voters only receive elections
        // explicitly mapped to their enrolled booth.
        const visibleElections = isAdmin
          ? await apiService.getElections()
          : currentVoter
            ? await apiService.getElectionsForVoter(currentVoter)
            : [];
        setElections(visibleElections);
        // Results start unselected unless the visitor deliberately followed a
        // specific result link, e.g. /audit?election=<id>.
        const requestedElection = requestedElectionId
          ? visibleElections.find(e => e.id === requestedElectionId) || null
          : null;
        setSelectedElection(requestedElection);
        setAnalytics(null);
        if (requestedElectionId && !requestedElection) {
          setError('That election is not available to your enrolled identity.');
        }
      } catch (e) {
        console.error("Failed to load elections", e);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [isAdmin, currentVoter, requestedElectionId]);

  // Auto-analyze when a completed election is selected
  useEffect(() => {
    if (selectedElection?.status === 'completed' && !analytics) {
      handleAnalyze();
    }
  }, [selectedElection]);

  const handleAnalyze = async () => {
    if (!selectedElection) return;
    if (selectedElection.status !== 'completed') {
      setAnalytics(null);
      setError('Candidate standings and result analytics are sealed until this election is completed.');
      return;
    }
    setAnalyticsLoading(true);
    setError('');
    setPublishSuccess(false);

    try {
      await new Promise(resolve => setTimeout(resolve, 400));
      const data = isAdmin
        ? await apiService.getElectionAnalytics(selectedElection.id)
        : currentVoter
          ? await apiService.getElectionAnalyticsForVoter(currentVoter, selectedElection.id)
          : (() => { throw new Error('Sign in with an enrolled voter identity to view election results.'); })();
      setAnalytics(data);
    } catch (e: any) {
      setError(e.message || 'Failed to analyze election data');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedElection) return;
    if (selectedElection.status !== 'completed') {
      setError('Only completed elections can publish official results.');
      return;
    }
    setPublishing(true);
    setError('');

    try {
      const res = await apiService.publishResults(selectedElection.id);
      if (res.success) {
        setPublishSuccess(true);
      } else {
        setError('No votes to publish or publish failed.');
      }
    } catch (e: any) {
      setError(e.message || 'Failed to publish results to Supabase');
    } finally {
      setPublishing(false);
    }
  };

  // Prepare chart data
  // Keep chart data referentially stable while a user hovers the pie. Without
  // this, every focus update recreates each Recharts series and makes the
  // tooltip on the other charts feel delayed or restart its animation.
  const pieData = useMemo(() => analytics?.results?.map((r: any, i: number) => ({
    candidateId: r.candidateId,
    name: r.candidateName || r.candidateId,
    value: r.voteCount,
    party: r.partyName || 'Unknown',
    fill: getPartyColor(r.partyName, i),
  })) || [], [analytics?.results]);

  const barData = useMemo(() => analytics?.results?.map((r: any, i: number) => ({
    candidateId: r.candidateId,
    name: (r.candidateName || r.candidateId).split(' ').slice(-1)[0], // Surname
    fullName: r.candidateName || r.candidateId,
    votes: r.voteCount,
    party: r.partyName || 'Unknown',
    fill: getPartyColor(r.partyName, i),
  })) || [], [analytics?.results]);

  const boothData = useMemo(() => analytics?.boothBreakdown?.map((booth: any, index: number) => ({
    name: booth.boothName || booth.boothId,
    fullName: booth.boothName || booth.boothId,
    votes: booth.voteCount,
    fill: CHART_COLORS[index % CHART_COLORS.length],
  })) || [], [analytics?.boothBreakdown]);

  const telemetryData = useMemo(
    () => compactTelemetry(analytics?.timeSeries || []),
    [analytics?.timeSeries],
  );
  const fullTelemetryData = useMemo(() => analytics?.timeSeries || [], [analytics?.timeSeries]);

  const focusCandidate = useCallback((candidateId: string) => {
    setFocusedCandidateId(current => current === candidateId ? current : candidateId);
  }, []);
  const setChartHover = useCallback((chart: string, index: number | undefined) => {
    if (typeof index !== 'number' || index < 0) return;
    setHoveredMark(current => current?.chart === chart && current.index === index ? current : { chart, index });
  }, []);
  const clearChartHover = useCallback((chart: string) => {
    setHoveredMark(current => current?.chart === chart ? null : current);
  }, []);

  const isExpanded = useCallback((chart: string) => expandedChart === chart, [expandedChart]);
  const chartCardClass = useCallback((chart: string, base: string) => (
    `${base} ${isExpanded(chart)
      ? 'fixed inset-4 z-[60] h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-none cursor-default overflow-auto shadow-2xl'
      : 'cursor-zoom-in transition-transform duration-200 hover:-translate-y-0.5'}`
  ), [isExpanded]);
  const chartHeight = useCallback((chart: string) => (
    isExpanded(chart) ? 'h-[calc(100vh-10rem)] min-h-[540px]' : 'h-[360px]'
  ), [isExpanded]);
  const ChartExpandControl = ({ chart }: { chart: string }) => {
    const expanded = isExpanded(chart);
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="absolute right-4 top-4 z-20 border-white/20 bg-slate-950/60 text-slate-100 hover:bg-slate-800"
        onClick={(event) => {
          event.stopPropagation();
          setExpandedChart(expanded ? null : chart);
        }}
      >
        {expanded ? <><Minimize2 className="h-3.5 w-3.5" /> Minimize</> : <><Maximize2 className="h-3.5 w-3.5" /> Expand</>}
      </Button>
    );
  };

  const dashboard = useMemo(() => {
    if (!analytics) return null;
    const winnerShare = analytics.winner?.percentage ?? 0;
    const marginShare = analytics.totalVotes ? (analytics.margin / analytics.totalVotes) * 100 : 0;
    const leadLabel = analytics.runnerUp
      ? `${analytics.margin} vote${analytics.margin === 1 ? '' : 's'} ahead of ${analytics.runnerUp.candidateName}`
      : 'Awaiting a runner-up candidate';
    const largestBooth = [...(analytics.boothBreakdown || [])].sort((a: any, b: any) => b.voteCount - a.voteCount)[0];
    const cumulativeTrend = telemetryData.reduce((series: any[], point: any) => {
      const previousTotal = series[series.length - 1]?.cumulativeVotes || 0;
      series.push({ ...point, cumulativeVotes: previousTotal + point.votes });
      return series;
    }, []);
    return {
      winnerShare,
      marginShare,
      leadLabel,
      largestBooth,
      cumulativeTrend,
      candidates: analytics.results?.length || 0,
      integrityScore: analytics.blockchain.chainValid ? 100 : 0,
    };
  }, [analytics, telemetryData]);

  const fullCumulativeTrend = useMemo(() => fullTelemetryData.reduce((series: any[], point: any) => {
    const previousTotal = series[series.length - 1]?.cumulativeVotes || 0;
    series.push({ ...point, cumulativeVotes: previousTotal + point.votes });
    return series;
  }, []), [fullTelemetryData]);
  const cumulativeChartData = isExpanded('cumulative')
    ? fullCumulativeTrend
    : dashboard?.cumulativeTrend || [];
  const selectCumulativePoint = useCallback((point: any | null) => {
    setCumulativeCursor(current => (
      current?.time === point?.time && current?.cumulativeVotes === point?.cumulativeVotes
        ? current
        : point
    ));
  }, []);
  const handleCumulativePointerMove = useCallback((event: any) => {
    if (!cumulativeChartData.length) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    // Account for the Y axis and right chart margin, then map the cursor to
    // the nearest data point. This works continuously between SVG marks.
    const plotLeft = 56;
    const plotRight = 24;
    const usableWidth = Math.max(1, bounds.width - plotLeft - plotRight);
    const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left - plotLeft) / usableWidth));
    const index = Math.round(ratio * (cumulativeChartData.length - 1));
    selectCumulativePoint(cumulativeChartData[index]);
  }, [cumulativeChartData, selectCumulativePoint]);
  const visibleCumulativePoint = cumulativeCursor || cumulativeChartData[0] || null;

  useEffect(() => {
    setFocusedCandidateId(analytics?.winner?.candidateId ?? null);
  }, [analytics?.electionId, analytics?.winner?.candidateId]);

  const focusedCandidate = analytics?.results?.find((result: any) => result.candidateId === focusedCandidateId)
    || analytics?.results?.[0];
  const focusedCandidateIndex = analytics?.results?.findIndex((result: any) => result.candidateId === focusedCandidate?.candidateId) ?? 0;

  // Keep this return after every hook. Returning earlier during the first render
  // would cause React to see a different hook order once loading completes.
  if (loading) {
    return <div className="flex justify-center p-20"><Loader2 className="w-8 h-8 text-primary animate-spin" /></div>;
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="w-8 h-8 text-primary" />
            Election Analytics
          </h1>
          <p className="text-muted-foreground mt-1">Real-time local blockchain transparency & verification</p>
        </div>

        {isAdmin && selectedElection?.status === 'completed' && analytics && (
          <Button
            onClick={handlePublish}
            disabled={publishing || publishSuccess || analytics.totalVotes === 0}
            className={`gap-2 ${publishSuccess ? 'bg-biochain-success hover:bg-biochain-success/90' : 'bg-primary'}`}
          >
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : publishSuccess ? <CheckCircle2 className="w-4 h-4" /> : <CloudUpload className="w-4 h-4" />}
            {publishSuccess ? 'Published to Supabase' : 'Publish Results to Supabase'}
          </Button>
        )}
      </div>

      <Card className="glass border-border/50 shadow-xl overflow-hidden mb-6">
        <div className="bg-muted/30 p-4 border-b border-border flex flex-col md:flex-row items-center gap-4">
          <div className="flex-1 w-full">
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block uppercase tracking-wider">
              Select Election
            </label>
            <select
              className="w-full h-11 bg-background/50 border border-border rounded-md px-3 text-sm focus:ring-2 focus:ring-primary outline-none"
              value={selectedElection?.id || ''}
              onChange={(e) => {
                const el = elections.find(el => el.id === e.target.value) || null;
                setSelectedElection(el);
                setAnalytics(null);
                setError('');
                setSearchParams(el ? { election: el.id } : {});
              }}
            >
              <option value="" disabled>Choose an election to view its result</option>
              {elections.map(e => (
                <option key={e.id} value={e.id}>{e.title} ({e.status})</option>
              ))}
            </select>
          </div>
          <Button
            onClick={handleAnalyze}
            disabled={!selectedElection || selectedElection.status !== 'completed' || analyticsLoading}
            className="w-full md:w-auto h-11 mt-auto"
          >
            {analyticsLoading ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Analyzing Blockchain...</>
            ) : selectedElection && selectedElection.status !== 'completed' ? (
              <><LockKeyhole className="w-4 h-4 mr-2" /> Results Sealed</>
            ) : (
              <><Database className="w-4 h-4 mr-2" /> Analyze Results</>
            )}
          </Button>
        </div>

        {error && (
          <div className="p-4 m-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {publishSuccess && (
          <div className="p-4 m-4 rounded-lg bg-biochain-success/10 border border-biochain-success/20 text-biochain-success flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">Results successfully published to Supabase central database.</p>
          </div>
        )}
      </Card>

      {!selectedElection && !loading && (
        <Card className="glass border-primary/20">
          <CardContent className="flex flex-col items-center px-6 py-14 text-center">
            <div className="mb-4 rounded-2xl bg-primary/10 p-4"><LockKeyhole className="h-8 w-8 text-primary" /></div>
            <h2 className="font-display text-xl font-bold text-foreground">No enrolled election results</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              Results are available only for elections assigned to your polling booth. Contact the election administrator if you believe an assignment is missing.
            </p>
          </CardContent>
        </Card>
      )}

      {selectedElection && selectedElection.status !== 'completed' && (
        <Card className="glass border-primary/20">
          <CardContent className="flex flex-col items-center px-6 py-14 text-center">
            <div className="mb-4 rounded-2xl bg-primary/10 p-4"><LockKeyhole className="h-8 w-8 text-primary" /></div>
            <h2 className="font-display text-xl font-bold text-foreground">Results are sealed</h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">{selectedElection.title}</span> is currently {selectedElection.status}. Candidate standings, vote totals, Merkle commitment details, and result analytics will be available only after the election is marked completed.
            </p>
          </CardContent>
        </Card>
      )}

      {analytics && selectedElection?.status === 'completed' && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">

          {/* Presentation hero: all figures below are calculated from the selected election's blocks. */}
          <Card className="relative overflow-hidden border-primary/30 bg-gradient-to-br from-primary/20 via-card to-biochain-cyber/10 shadow-2xl">
            <div className="absolute inset-0 analytics-grid opacity-40" />
            <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
            <div className="absolute -left-12 -bottom-20 h-52 w-52 rounded-full bg-biochain-cyber/15 blur-3xl" />
            <CardContent className="relative p-6 md:p-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <div className="mb-3 flex items-center gap-2">
                    <Badge className="border-biochain-success/30 bg-biochain-success/15 text-biochain-success">
                      <CircleCheckBig className="mr-1 h-3.5 w-3.5" /> VERIFIED LEDGER
                    </Badge>
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Result command center</span>
                  </div>
                  <h2 className="font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                    {selectedElection?.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                    Election result calculated directly from cryptographically linked local vote blocks.
                    {analytics.blockchain.chainValid ? ' Every inspected chain link is intact.' : ' Integrity attention is required.'}
                  </p>
                </div>
                <div className="rounded-2xl border border-biochain-success/25 bg-background/45 px-5 py-4 backdrop-blur-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Declared leader</p>
                  <div className="mt-1 flex items-center gap-3">
                    <div className="rounded-xl bg-biochain-warning/15 p-2.5"><Trophy className="h-6 w-6 text-biochain-warning" /></div>
                    <div>
                      <p className="font-display text-xl font-bold text-foreground">{analytics.winner?.candidateName || 'No votes yet'}</p>
                      <p className="text-sm text-biochain-success">{analytics.winner ? `${analytics.winner.voteCount} votes · ${analytics.winner.percentage}% share` : 'Awaiting ballots'}</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <Card className="glass border-primary/20 bg-primary/5">
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between"><Users className="h-4 w-4 text-primary" /><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Recorded</span></div>
                <p className="font-display text-3xl font-bold text-primary">{analytics.totalVotes}</p>
                <p className="mt-1 text-xs text-muted-foreground">Verified ballots</p>
              </CardContent>
            </Card>

            <Card className="glass border-biochain-warning/20 bg-biochain-warning/5">
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between"><Medal className="h-4 w-4 text-biochain-warning" /><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Winning share</span></div>
                <p className="font-display text-3xl font-bold text-foreground">{dashboard?.winnerShare.toFixed(1)}<span className="text-lg">%</span></p>
                <p className="mt-1 text-xs text-muted-foreground">Current leader</p>
              </CardContent>
            </Card>

            <Card className="glass border-biochain-cyber/20 bg-biochain-cyber/5">
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between"><TrendingUp className="h-4 w-4 text-biochain-cyber" /><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Lead margin</span></div>
                <p className="font-display text-3xl font-bold text-foreground">{analytics.margin}</p>
                <p className="mt-1 text-xs text-muted-foreground">{dashboard?.marginShare.toFixed(1)}% of ballots</p>
              </CardContent>
            </Card>

            <Card className="glass border-biochain-success/20 bg-biochain-success/5">
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between"><ShieldCheck className="h-4 w-4 text-biochain-success" /><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Integrity</span></div>
                <p className="font-display text-3xl font-bold text-biochain-success">{dashboard?.integrityScore}%</p>
                <p className="mt-1 text-xs text-muted-foreground">{analytics.blockchain.chainValid ? 'Chain links valid' : 'Chain needs review'}</p>
              </CardContent>
            </Card>

            <Card className="glass border-border/50">
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between"><Landmark className="h-4 w-4 text-primary" /><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Booths</span></div>
                <p className="font-display text-3xl font-bold text-foreground">{analytics.blockchain.totalBooths}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{dashboard?.largestBooth ? `${dashboard.largestBooth.voteCount} at ${dashboard.largestBooth.boothName}` : 'No ballots yet'}</p>
              </CardContent>
            </Card>

            <Card className="glass border-border/50">
              <CardContent className="p-4">
                <div className="mb-3 flex items-center justify-between"><Activity className="h-4 w-4 text-primary" /><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Field</span></div>
                <p className="font-display text-3xl font-bold text-foreground">{dashboard?.candidates}</p>
                <p className="mt-1 text-xs text-muted-foreground">Candidates in contest</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="relative overflow-hidden border-biochain-warning/25 bg-gradient-to-br from-biochain-warning/10 to-card lg:col-span-2">
              <div className="absolute right-0 top-0 h-full w-1/2 bg-[radial-gradient(ellipse_at_top_right,hsl(var(--biochain-warning)/0.13),transparent_65%)]" />
              <CardContent className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-biochain-warning"><Sparkles className="h-4 w-4" /> Live result insight</p>
                  <h3 className="mt-3 font-display text-2xl font-bold text-foreground">{analytics.winner?.candidateName || 'No leader yet'}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{dashboard?.leadLabel}</p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    <Badge variant="outline" className="border-biochain-warning/30 bg-biochain-warning/10">{analytics.winner?.partyName || 'Awaiting vote'}</Badge>
                    <Badge variant="outline">{analytics.totalVotes} counted ballots</Badge>
                  </div>
                </div>
                <div className="flex items-center gap-4 rounded-2xl border border-biochain-warning/20 bg-background/40 p-4">
                  <div className="text-right"><p className="text-[10px] uppercase tracking-widest text-muted-foreground">Lead</p><p className="font-display text-3xl font-bold text-biochain-warning">+{analytics.margin}</p></div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                  <div><p className="text-[10px] uppercase tracking-widest text-muted-foreground">Share</p><p className="font-display text-3xl font-bold text-foreground">{dashboard?.winnerShare.toFixed(1)}%</p></div>
                </div>
              </CardContent>
            </Card>
            <Card className="glass border-primary/20">
              <CardContent className="p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Audit confidence</p>
                <div className="mt-4 flex items-center gap-4"><div className="h-3 flex-1 overflow-hidden rounded-full bg-muted"><motion.div initial={{ width: 0 }} animate={{ width: `${dashboard?.integrityScore ?? 0}%` }} transition={{ duration: 1.1 }} className="h-full rounded-full bg-gradient-to-r from-primary to-biochain-success" /></div><span className="font-display text-lg font-bold text-biochain-success">{dashboard?.integrityScore}%</span></div>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Chain validation, transaction count and the Merkle commitment are available below for independent verification.</p>
              </CardContent>
            </Card>
          </div>

          {expandedChart && <button type="button" aria-label="Minimize chart" className="fixed inset-0 z-50 cursor-default bg-slate-950/70 backdrop-blur-sm" onClick={() => setExpandedChart(null)} />}
          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {/* Interactive vote-share orbit */}
            <Card onClick={() => setExpandedChart('orbit')} className={chartCardClass('orbit', 'result-chart-surface relative overflow-hidden border-sky-400/20')}>
              <ChartExpandControl chart="orbit" />
              <div className="chart-star-field" />
              <CardHeader className="relative pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg text-white">Vote Share Orbit</CardTitle>
                    <CardDescription className="text-slate-300">Hover or select a segment to inspect the candidate signal.</CardDescription>
                  </div>
                  <Badge className="border-sky-300/30 bg-sky-400/10 text-sky-200">LIVE LEDGER</Badge>
                </div>
              </CardHeader>
              <CardContent className={`relative ${chartHeight('orbit')} pt-2`}>
                {analytics.totalVotes > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <defs>
                        {pieData.map((entry: any, index: number) => (
                          <linearGradient key={entry.candidateId} id={`orbit-gradient-${index}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor={entry.fill} stopOpacity={1} />
                            <stop offset="100%" stopColor={entry.fill} stopOpacity={0.55} />
                          </linearGradient>
                        ))}
                      </defs>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={76}
                        outerRadius={116}
                        paddingAngle={5}
                        label={({ name, percent }: any) => `${name?.split(' ').slice(-1)[0]} ${(percent * 100).toFixed(0)}%`}
                        labelLine={false}
                        onMouseEnter={(_: any, index: number) => focusCandidate(pieData[index].candidateId)}
                        onClick={(_: any, index: number) => focusCandidate(pieData[index].candidateId)}
                      >
                        {pieData.map((entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={`url(#orbit-gradient-${index})`}
                            stroke={entry.candidateId === focusedCandidate?.candidateId ? '#E0F2FE' : 'rgba(255,255,255,0.12)'}
                            strokeWidth={entry.candidateId === focusedCandidate?.candidateId ? 3 : 1}
                            opacity={focusedCandidate && entry.candidateId !== focusedCandidate.candidateId ? 0.48 : 1}
                          />
                        ))}
                        <Label value={`${focusedCandidate?.percentage ?? 0}%`} position="center" className="fill-white font-display text-3xl font-bold" />
                        <Label value="SELECTED SHARE" position="center" dy={24} className="fill-slate-300 text-[9px] font-bold" />
                      </Pie>
                      <RechartsTooltip
                        content={ResultTooltip}
                        isAnimationActive={false}
                        animationDuration={0}
                        trigger="item"
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-slate-300 text-sm">No votes cast yet</p>
                )}
                {focusedCandidate && (
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/55 px-4 py-3 backdrop-blur-md">
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{focusedCandidate.candidateName}</p><p className="text-xs text-slate-300">{focusedCandidate.partyName}</p></div>
                    <div className="ml-3 text-right"><p className="font-display text-lg font-bold text-white">{focusedCandidate.voteCount}</p><p className="text-[10px] uppercase tracking-wider text-sky-200">votes</p></div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Ranked, selectable candidate signal */}
            <Card onClick={() => setExpandedChart('candidates')} className={chartCardClass('candidates', 'result-chart-surface relative overflow-hidden border-violet-400/20')}>
              <ChartExpandControl chart="candidates" />
              <div className="chart-scan-line" />
              <CardHeader className="relative pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div><CardTitle className="text-lg text-white">Candidate Signal Board</CardTitle><CardDescription className="text-slate-300">Click a bar to lock the candidate across the dashboard.</CardDescription></div>
                  <span className="font-mono text-xs text-violet-200">RANKED / {analytics.results.length}</span>
                </div>
              </CardHeader>
              <CardContent className={`relative ${chartHeight('candidates')} pt-4`}>
                {analytics.totalVotes > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={barData} margin={{ top: 12, right: 28, left: 14, bottom: 10 }} barCategoryGap="24%" onClick={(state: any) => state?.activePayload?.[0]?.payload && focusCandidate(state.activePayload[0].payload.candidateId)} onMouseMove={(state: any) => setChartHover('candidate', state?.activeTooltipIndex)} onMouseLeave={() => clearChartHover('candidate')}>
                      <defs>
                        {barData.map((entry: any, index: number) => (
                          <linearGradient key={entry.candidateId} id={`signal-gradient-${index}`} x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor={entry.fill} stopOpacity={0.55} /><stop offset="100%" stopColor={entry.fill} stopOpacity={1} />
                          </linearGradient>
                        ))}
                      </defs>
                      <CartesianGrid horizontal={false} stroke="rgba(148,163,184,0.20)" />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#CBD5E1' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 12, fill: '#E2E8F0', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <RechartsTooltip content={ResultTooltip} isAnimationActive={false} animationDuration={0} shared={false} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                      <Bar dataKey="votes" radius={[0, 9, 9, 0]} isAnimationActive={false} label={{ position: 'right', fill: '#F8FAFC', fontSize: 12, fontWeight: 700 }}>
                        {barData.map((entry: any, index: number) => {
                          const isHovered = hoveredMark?.chart === 'candidate' && hoveredMark.index === index;
                          const hasHover = hoveredMark?.chart === 'candidate';
                          return <Cell key={`bar-${index}`} fill={`url(#signal-gradient-${index})`} opacity={hasHover ? (isHovered ? 1 : 0.28) : (focusedCandidate && entry.candidateId !== focusedCandidate.candidateId ? 0.38 : 1)} stroke={isHovered ? '#F5F3FF' : 'transparent'} strokeWidth={isHovered ? 2 : 0} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <p className="text-slate-300 text-sm">No vote data</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Cumulative vote telemetry */}
            <Card onClick={() => setExpandedChart('cumulative')} className={chartCardClass('cumulative', 'result-chart-surface relative overflow-hidden border-emerald-400/20')}>
              <ChartExpandControl chart="cumulative" />
              <CardHeader className="relative pb-0">
                <CardTitle className="text-lg flex items-center gap-2 text-white"><TrendingUp className="w-4 h-4 text-emerald-300" /> Cumulative Ballot Flow</CardTitle>
                <CardDescription className="text-slate-300">Running total of verified ballots — each point adds the votes from that time window.</CardDescription>
              </CardHeader>
              <CardContent
                className={`relative ${chartHeight('cumulative')} pt-4`}
              >
                {telemetryData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={cumulativeChartData}
                      margin={{ top: 18, right: 16, left: 4, bottom: 8 }}
                    >
                      <defs>
                        <linearGradient id="telemetry-gradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#34D399" stopOpacity={0.70} />
                          <stop offset="75%" stopColor="#34D399" stopOpacity={0.08} />
                          <stop offset="100%" stopColor="#34D399" stopOpacity={0} />
                        </linearGradient>
                        <filter id="telemetry-hover-glow" x="-30%" y="-50%" width="160%" height="200%">
                          <feGaussianBlur stdDeviation="3" result="softGlow" />
                          <feMerge><feMergeNode in="softGlow" /><feMergeNode in="SourceGraphic" /></feMerge>
                        </filter>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.20)" />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#CBD5E1' }} tickLine={false} axisLine={false} tickFormatter={(val) => val.split(' ')[1] || val} minTickGap={32} />
                      <YAxis tick={{ fontSize: 10, fill: '#CBD5E1' }} tickLine={false} axisLine={false} allowDecimals={false} width={46} />
                      <ReferenceLine y={analytics.totalVotes} stroke="#A7F3D0" strokeDasharray="4 4" label={{ value: 'FINAL COUNT', position: 'insideTopRight', fill: '#A7F3D0', fontSize: 9 }} />
                      {cumulativeCursor && <ReferenceLine x={cumulativeCursor.time} stroke="#A7F3D0" strokeDasharray="3 3" strokeOpacity={1} strokeWidth={2} />}
                      {cumulativeCursor && <ReferenceDot x={cumulativeCursor.time} y={cumulativeCursor.cumulativeVotes} r={7} fill="#ECFDF5" stroke="#10B981" strokeWidth={3} isFront />}
                      <RechartsTooltip content={ResultTooltip} isAnimationActive={false} animationDuration={0} shared cursor={{ stroke: '#A7F3D0', strokeWidth: 1 }} />
                      <Area type="linear" dataKey="cumulativeVotes" stroke={cumulativeHovering ? '#D1FAE5' : '#6EE7B7'} strokeWidth={cumulativeHovering ? 5 : 3} filter={cumulativeHovering ? 'url(#telemetry-hover-glow)' : undefined} fillOpacity={1} fill="url(#telemetry-gradient)" activeDot={CumulativeActiveDot} isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <p className="text-slate-300 text-sm">No time series data available</p>
                  </div>
                )}
                {/* DOM pointer layer: guarantees cursor tracking even when the
                    underlying SVG library owns or suppresses mouse events. */}
                {cumulativeChartData.length > 0 && (
                  <div
                    aria-label="Cumulative ballot cursor tracker"
                    className="absolute bottom-14 left-14 right-6 top-10 z-10 cursor-crosshair"
                    onPointerEnter={() => setCumulativeHovering(true)}
                    onPointerMove={handleCumulativePointerMove}
                    onPointerLeave={() => { setCumulativeHovering(false); selectCumulativePoint(null); }}
                  />
                )}
                {visibleCumulativePoint && (
                  <div className="pointer-events-none absolute left-6 top-5 z-20 rounded-lg border border-emerald-300/25 bg-slate-950/90 px-3 py-2 shadow-lg backdrop-blur-sm">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-200">{visibleCumulativePoint.time}</p>
                    <p className="mt-0.5 text-sm font-bold text-white">{visibleCumulativePoint.cumulativeVotes} ballots</p>
                  </div>
                )}
                <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between gap-3 text-[9px] uppercase tracking-wider text-emerald-200"><span className="shrink-0">First ballot</span><span className="truncate text-right">Final total: {analytics.totalVotes}</span></div>
              </CardContent>
            </Card>

            {/* Raw voting intensity: per-bucket events, distinct from cumulative telemetry. */}
            <Card onClick={() => setExpandedChart('velocity')} className={chartCardClass('velocity', 'result-chart-surface relative overflow-hidden border-fuchsia-400/20')}>
              <ChartExpandControl chart="velocity" />
              <CardHeader className="relative pb-0">
                <CardTitle className="text-lg text-white">Ballot Velocity</CardTitle>
                <CardDescription className="text-slate-300">Verified votes captured in each time window</CardDescription>
              </CardHeader>
              <CardContent className={`relative ${chartHeight('velocity')} pt-4`}>
                {telemetryData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={telemetryData} margin={{ top: 16, right: 16, left: 4, bottom: 10 }} barCategoryGap="32%" onMouseMove={(state: any) => setChartHover('velocity', state?.activeTooltipIndex)} onMouseLeave={() => clearChartHover('velocity')}>
                      <defs><linearGradient id="velocity-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F0ABFC" /><stop offset="100%" stopColor="#A855F7" stopOpacity={0.55} /></linearGradient></defs>
                      <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.20)" />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#CBD5E1' }} tickLine={false} axisLine={false} tickFormatter={(value) => value.split(' ')[1] || value} minTickGap={32} />
                      <YAxis tick={{ fontSize: 10, fill: '#CBD5E1' }} tickLine={false} axisLine={false} allowDecimals={false} width={46} />
                      <RechartsTooltip content={ResultTooltip} isAnimationActive={false} animationDuration={0} shared={false} cursor={{ fill: 'rgba(217,70,239,0.10)' }} />
                      <Bar dataKey="votes" fill="url(#velocity-gradient)" radius={[7, 7, 0, 0]} isAnimationActive={false}>
                        {telemetryData.map((point: any, index: number) => {
                          const isHovered = hoveredMark?.chart === 'velocity' && hoveredMark.index === index;
                          const hasHover = hoveredMark?.chart === 'velocity';
                          return <Cell key={point.time} fill="url(#velocity-gradient)" opacity={hasHover ? (isHovered ? 1 : 0.25) : 1} stroke={isHovered ? '#FCE7F3' : 'transparent'} strokeWidth={isHovered ? 2 : 0} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-full items-center justify-center text-sm text-slate-300">No ballot events yet</div>}
                <div className="absolute bottom-5 left-5 text-[10px] uppercase tracking-wider text-fuchsia-200">Event-rate telemetry</div>
              </CardContent>
            </Card>

            {/* Booth-level comparison */}
            <Card onClick={() => setExpandedChart('booths')} className={chartCardClass('booths', 'result-chart-surface relative overflow-hidden border-orange-300/20')}>
              <ChartExpandControl chart="booths" />
              <CardHeader className="relative pb-0">
                <CardTitle className="text-lg text-white">Booth Distribution</CardTitle>
                <CardDescription className="text-slate-300">Verified ballots by enrolled polling booth</CardDescription>
              </CardHeader>
              <CardContent className={`relative ${chartHeight('booths')} pt-4`}>
                {boothData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={boothData} margin={{ top: 14, right: 24, left: 16, bottom: 10 }} barCategoryGap="26%" onMouseMove={(state: any) => setChartHover('booth', state?.activeTooltipIndex)} onMouseLeave={() => clearChartHover('booth')}>
                      <defs>{boothData.map((booth: any, index: number) => <linearGradient key={booth.name} id={`booth-gradient-${index}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={booth.fill} stopOpacity={0.45} /><stop offset="100%" stopColor={booth.fill} /></linearGradient>)}</defs>
                      <CartesianGrid horizontal={false} stroke="rgba(148,163,184,0.20)" />
                      <XAxis type="number" tick={{ fontSize: 10, fill: '#CBD5E1' }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11, fill: '#E2E8F0' }} tickLine={false} axisLine={false} />
                      <RechartsTooltip content={ResultTooltip} isAnimationActive={false} animationDuration={0} shared={false} cursor={{ fill: 'rgba(251,146,60,0.08)' }} />
                      <Bar dataKey="votes" radius={[0, 8, 8, 0]} label={{ position: 'right', fill: '#F8FAFC', fontSize: 12, fontWeight: 700 }} isAnimationActive={false}>{boothData.map((booth: any, index: number) => {
                        const isHovered = hoveredMark?.chart === 'booth' && hoveredMark.index === index;
                        const hasHover = hoveredMark?.chart === 'booth';
                        return <Cell key={booth.name} fill={`url(#booth-gradient-${index})`} opacity={hasHover ? (isHovered ? 1 : 0.25) : 1} stroke={isHovered ? '#FFEDD5' : 'transparent'} strokeWidth={isHovered ? 2 : 0} />;
                      })}</Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-full items-center justify-center text-sm text-slate-300">No booth allocation data</div>}
                <div className="absolute bottom-5 left-5 text-[10px] uppercase tracking-wider text-orange-200">{analytics.blockchain.totalBooths} booth{analytics.blockchain.totalBooths === 1 ? '' : 's'} observed</div>
              </CardContent>
            </Card>

            {/* Independent cryptographic integrity view. */}
            <Card onClick={() => setExpandedChart('integrity')} className={chartCardClass('integrity', 'result-chart-surface relative overflow-hidden border-cyan-300/20')}>
              <ChartExpandControl chart="integrity" />
              <CardHeader className="relative pb-0">
                <CardTitle className="text-lg text-white">Proof Integrity Core</CardTitle>
                <CardDescription className="text-slate-300">SHA-256 chain and Merkle commitment status</CardDescription>
              </CardHeader>
              <CardContent className={`relative ${chartHeight('integrity')} pt-1`}>
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart cx="50%" cy="48%" innerRadius="66%" outerRadius="91%" barSize={18} data={[{ name: 'SHA-256 chain integrity', value: dashboard?.integrityScore ?? 0, fill: hoveredMark?.chart === 'integrity' ? '#CFFAFE' : '#22D3EE' }]} startAngle={210} endAngle={-30} onMouseEnter={() => setChartHover('integrity', 0)} onMouseLeave={() => clearChartHover('integrity')}>
                    <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                    <RadialBar background={{ fill: 'rgba(148,163,184,0.16)' }} dataKey="value" cornerRadius={12} barSize={hoveredMark?.chart === 'integrity' ? 24 : 18} />
                    <RechartsTooltip content={ResultTooltip} isAnimationActive={false} animationDuration={0} trigger="item" />
                    <Label value={`${dashboard?.integrityScore ?? 0}%`} position="center" className="fill-white font-display text-4xl font-bold" />
                    <Label value="CHAIN VALID" position="center" dy={28} className="fill-cyan-200 text-[10px] font-bold" />
                  </RadialBarChart>
                </ResponsiveContainer>
                <div className="absolute bottom-5 left-5 right-5 grid grid-cols-2 gap-3 text-center"><div className="rounded-lg border border-white/10 bg-slate-950/40 px-2 py-2"><p className="font-mono text-sm font-bold text-white">{analytics.blockchain.leafCount}</p><p className="text-[9px] uppercase tracking-wider text-slate-300">Merkle leaves</p></div><div className="rounded-lg border border-white/10 bg-slate-950/40 px-2 py-2"><p className="font-mono text-sm font-bold text-white">{analytics.blockchain.electionBlockCount}</p><p className="text-[9px] uppercase tracking-wider text-slate-300">Election blocks</p></div></div>
              </CardContent>
            </Card>
          </div>

          {/* Detailed Results Table */}
          <Card className="glass border-border/50">
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-lg">Candidate Standings</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/20">
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground w-12">Rank</th>
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground">Candidate</th>
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground">Party</th>
                      <th className="py-3 px-4 text-right font-medium text-muted-foreground">Votes</th>
                      <th className="py-3 px-4 text-right font-medium text-muted-foreground">Share %</th>
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground min-w-[150px]">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.results.map((result: any, index: number) => {
                      const isWinner = index === 0 && result.voteCount > 0;
                      return (
                        <tr key={result.candidateId} className="border-b border-border/20 last:border-0 hover:bg-muted/10 transition-colors">
                          <td className="py-3 px-4 text-left">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${isWinner ? 'bg-biochain-warning/20 text-biochain-warning' : 'bg-muted text-muted-foreground'}`}>
                              {index + 1}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">{result.partySymbol || '⭐'}</span>
                              <div>
                                <p className="font-medium text-foreground">{result.candidateName}</p>
                                {isWinner && <Badge className="bg-biochain-warning/20 text-biochain-warning border-biochain-warning/30 text-[10px] mt-0.5">Winner</Badge>}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground text-xs">
                            {result.partyName}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-foreground">
                            {result.voteCount}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {result.percentage}%
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                                <motion.div
                                  className="h-full rounded-full"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${result.percentage}%` }}
                                  transition={{ duration: 1, ease: 'easeOut' }}
                                  style={{ backgroundColor: getPartyColor(result.partyName, index) }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {analytics.results.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-muted-foreground">No candidate data available</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Booth Breakdown */}
          <Card className="glass border-border/50">
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-lg">Polling Booth Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/20">
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground">Booth ID</th>
                      <th className="py-3 px-4 text-right font-medium text-muted-foreground">Total Votes</th>
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground">Top Candidate</th>
                      <th className="py-3 px-4 text-left font-medium text-muted-foreground">Breakdown</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.boothBreakdown.map((booth: any) => {
                      let topCand = 'N/A';
                      let topVotes = 0;
                      Object.entries(booth.candidates).forEach(([cName, count]: [string, any]) => {
                        if (count > topVotes) {
                          topVotes = count;
                          topCand = cName;
                        }
                      });

                      return (
                        <tr key={booth.boothId} className="border-b border-border/20 last:border-0 hover:bg-muted/10 transition-colors">
                          <td className="py-3 px-4 font-medium text-foreground">{booth.boothName}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold">{booth.voteCount}</td>
                          <td className="py-3 px-4 text-muted-foreground">{topCand} ({topVotes})</td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {Object.entries(booth.candidates).map(([cName, count]: [string, any]) => (
                                <Badge key={cName} variant="outline" className="text-[10px]">
                                  {cName.split(' ').slice(-1)[0]}: {count as number}
                                </Badge>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {analytics.boothBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-muted-foreground">No booth data available</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Blockchain & Merkle Data */}
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="glass border-primary/20">
              <CardHeader className="pb-3 border-b border-border/50 bg-primary/5">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Network className="w-4 h-4 text-primary" /> Merkle Tree Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Merkle Root Hash (SHA-256)</p>
                  <p className="font-mono text-xs bg-background/50 p-2 rounded border border-border break-all text-biochain-success">
                    {analytics.blockchain.merkleRoot || '0'.repeat(64)}
                  </p>
                </div>
                <div className="flex justify-between items-center text-sm bg-muted/20 p-2 rounded">
                  <span className="text-muted-foreground">Leaf Count (Transactions)</span>
                  <span className="font-mono font-bold text-foreground">{analytics.blockchain.leafCount}</span>
                </div>
                <div className="flex justify-between items-center text-sm bg-muted/20 p-2 rounded">
                  <span className="text-muted-foreground">Total Booths</span>
                  <span className="font-mono font-bold text-foreground">{analytics.blockchain.totalBooths}</span>
                </div>
                <p className="text-xs text-muted-foreground flex gap-2">
                  <Info className="w-4 h-4 shrink-0 text-primary" />
                  {analytics.blockchain.leafCount === 0
                    ? 'No ballots have been cast for this election. The zero hash is its empty Merkle commitment.'
                    : 'This Merkle Root cryptographically proves the integrity of every ballot in this election. Any change to an included ballot will completely change this root hash.'}
                </p>
              </CardContent>
            </Card>

            <Card className="glass border-border/50">
              <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Database className="w-4 h-4 text-muted-foreground" /> SHA-256 Offline Storage
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4 text-sm">
                <p className="text-muted-foreground leading-relaxed">
                  All ballots are recorded offline in the browser's IndexedDB. Each vote is a block
                  in a SHA-256 hash-linked chain — tamper-proof and cryptographically verifiable.
                </p>
                <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 flex gap-3">
                  <Hash className="w-5 h-5 text-primary shrink-0" />
                  <div>
                    <p className="font-medium text-foreground mb-1">How to Access</p>
                    <p className="text-xs text-muted-foreground">
                      Open DevTools → Application → IndexedDB → <code className="text-primary">biochain-vote</code> → <code className="text-primary">blocks</code> to inspect all raw SHA-256 chain data.
                    </p>
                  </div>
                </div>
                <div className="p-3 bg-biochain-success/5 rounded-lg border border-biochain-success/20 flex gap-3">
                  <CloudUpload className="w-5 h-5 text-biochain-success shrink-0" />
                  <div>
                    <p className="font-medium text-foreground mb-1">Publish to Supabase</p>
                    <p className="text-xs text-muted-foreground">
                      Only when admin clicks "Publish Results" are the verified tallies and blocks synced to the central Supabase server for permanent storage.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

        </motion.div>
      )}
    </div>
  );
}
