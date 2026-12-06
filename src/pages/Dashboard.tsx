import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Vote, ShieldCheck, BarChart3, Clock, CheckCircle2, AlertCircle, ArrowRight, Fingerprint, User, MapPin, Hash, Server, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useAppStore } from '@/store/useAppStore';
import { apiService } from '@/services/apiService';
import { useNavigate } from 'react-router-dom';
import type { CandidateRecord, ElectionRecord } from '@/services/dbService';

const statusConfig = {
  active: { label: 'Active', color: 'bg-biochain-success/20 text-biochain-success border-biochain-success/30' },
  upcoming: { label: 'Upcoming', color: 'bg-biochain-warning/20 text-biochain-warning border-biochain-warning/30' },
  completed: { label: 'Completed', color: 'bg-muted-foreground/20 text-muted-foreground border-muted-foreground/30' },
};

function VoterInfoCard({ voter, boothName }: { voter: any; boothName?: string | null }) {
  return (
    <Card className="glass border-border/50 overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-orange-500 via-white to-green-600 opacity-60" />
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <User className="w-8 h-8 text-primary" />
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <h3 className="text-lg font-display font-bold text-foreground">{voter.name}</h3>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="outline" className="bg-biochain-success/10 text-biochain-success border-biochain-success/30 text-[10px]">
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                  Biometric Verified
                </Badge>
                {voter.hasVoted && (
                  <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[10px]">
                    <Vote className="w-3 h-3 mr-1" />
                    Voted
                  </Badge>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Hash className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Voter ID: <span className="text-foreground font-mono">{voter.voterIdNumber || 'N/A'}</span></span>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{voter.constituency || 'Unknown'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Fingerprint className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{voter.fingerprint ? 'Fingerprint enrolled' : 'No fingerprint yet'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Server className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Booth: <span className="text-foreground font-medium">{boothName || 'Not assigned'}</span></span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ElectionCard({ election, index, votedElections }: { election: ElectionRecord; index: number; votedElections: Set<string> }) {
  const navigate = useNavigate();
  const [voteCount, setVoteCount] = useState(0);
  const [candidates, setCandidates] = useState<CandidateRecord[]>([]);

  useEffect(() => {
    apiService.getVoteCountByElection(election.id).then(setVoteCount);
    apiService.getCandidates(election.id).then(setCandidates);
  }, [election.id]);

  const cfg = statusConfig[election.status];
  const hasVoted = votedElections.has(election.id);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
    >
      <Card className="glass border-border/50 hover:border-primary/30 transition-all group">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <CardTitle className="text-base font-display">{election.title}</CardTitle>
            <Badge variant="outline" className={cfg.color}>{cfg.label}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">{election.description}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-lg font-bold text-foreground">{election.type.replace('-', ' ').toUpperCase().slice(0, 8)}</p>
              <p className="text-[10px] text-muted-foreground uppercase">Type</p>
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">{voteCount}</p>
              <p className="text-[10px] text-muted-foreground uppercase">Votes Cast</p>
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">{election.constituency.slice(0, 10)}</p>
              <p className="text-[10px] text-muted-foreground uppercase">Constituency</p>
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-border/40">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <Users className="w-3 h-3" />
              <span>Candidates ({candidates.length})</span>
            </div>
            {candidates.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No candidates mapped yet</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {candidates.map((cand) => (
                  <Badge key={cand.id} variant="secondary" className="text-[11px] font-normal">
                    {cand.partySymbol} {cand.name} ({cand.partyName})
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {election.status === 'active' && !hasVoted && (
            <Button
              onClick={() => navigate('/vote')}
              className="w-full bg-primary hover:bg-primary/90"
              aria-label={`Cast vote for ${election.title}`}
            >
              Cast Your Vote <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          )}
          {election.status === 'active' && hasVoted && (
            <div className="flex items-center justify-center gap-2 py-2 text-biochain-success">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-sm font-medium">Vote Recorded</span>
            </div>
          )}
          {election.status === 'completed' && (
            <Button
              variant="outline"
              onClick={() => navigate(`/audit?election=${encodeURIComponent(election.id)}`)}
              className="w-full"
            >
              View Results <BarChart3 className="w-4 h-4 ml-1" />
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

const Dashboard = () => {
  const { currentVoter, elections, setElections, voteReceipts } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [blockCount, setBlockCount] = useState(0);
  const [chainValid, setChainValid] = useState(true);
  const [votedElections, setVotedElections] = useState<Set<string>>(new Set());
  const [mappedElections, setMappedElections] = useState<ElectionRecord[] | null>(null);
  const [assignedBoothName, setAssignedBoothName] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      const allElections = await apiService.getElections();
      setElections(allElections);

      // Validate the underlying local ledger, but never expose its global
      // block count as a voter's election count.
      try {
        const status = await apiService.getBlockchainStatus();
        setChainValid(status.isValid);
        if (!currentVoter) setBlockCount(status.blockCount);
      } catch (e) {
        console.warn('Failed to fetch blockchain status:', e);
        setBlockCount(0);
        setChainValid(false);
      }

      // Check voter's booth assignment, mapped elections, and vote history
      if (currentVoter) {
        const [voterVotes, boothAssignment, booths] = await Promise.all([
          apiService.getVotesByVoter(currentVoter.id),
          apiService.getVoterBooth(currentVoter.id),
          apiService.getBooths(),
        ]);
        setVotedElections(new Set(voterVotes.map(v => v.electionId)));
        if (boothAssignment?.assigned) {
          const booth = booths.find(b => b.id === boothAssignment.booth_id);
          setAssignedBoothName(booth ? `${booth.name} (${booth.id})` : boothAssignment.booth_id);
          const voterElections = await apiService.getElectionsForVoter(currentVoter);
          setMappedElections(voterElections);
          const electionBlockCounts = await Promise.all(
            voterElections.map(election => apiService.getVoteCountByElection(election.id))
          );
          setBlockCount(electionBlockCounts.reduce((total, count) => total + count, 0));
        } else {
          setAssignedBoothName(null);
          setMappedElections([]);
          setBlockCount(0);
        }
      }

      setLoading(false);
    };
    load();
  }, [setElections, currentVoter]);

  // An explicit booth-to-election mapping is required. Constituency/state similarity
  // must never expose an election a voter was not enrolled for.
  const relevantElections = currentVoter
    ? mappedElections ?? []
    : elections;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-1"
      >
        <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">
          Welcome, <span className="text-gradient">{currentVoter?.name || 'Voter'}</span>
        </h1>
        <p className="text-sm text-muted-foreground">Your secure voting dashboard — {currentVoter?.state || 'India'}</p>
      </motion.div>

      {/* Voter Info Card */}
      {currentVoter && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <VoterInfoCard voter={currentVoter} boothName={assignedBoothName} />
        </motion.div>
      )}

      {/* Quick Actions */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { icon: Vote, label: 'Cast Vote', to: '/vote', color: 'text-primary' },
          { icon: ShieldCheck, label: 'Verify Vote', to: '/verify', color: 'text-biochain-success' },
          { icon: BarChart3, label: 'Results', to: '/audit', color: 'text-biochain-warning' },
          { icon: Fingerprint, label: 'Identity', to: '/identity', color: 'text-biochain-cyber' },
        ].map((action, i) => (
          <motion.div key={action.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.05 }}>
            <Button
              variant="outline"
              onClick={() => navigate(action.to)}
              className="w-full h-auto py-4 flex flex-col items-center gap-2 border-border hover:border-primary/40 hover:bg-accent/50"
              aria-label={action.label}
            >
              <action.icon className={`w-6 h-6 ${action.color}`} />
              <span className="text-xs font-medium">{action.label}</span>
            </Button>
          </motion.div>
        ))}
      </motion.div>

      {/* Blockchain Status */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <Card className="glass border-border/50">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg ${chainValid ? 'bg-biochain-success/10' : 'bg-destructive/10'} flex items-center justify-center`}>
                {chainValid ? (
                  <CheckCircle2 className="w-5 h-5 text-biochain-success" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-destructive" />
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">
                  {chainValid ? 'Election Ledger Verified' : 'Chain Integrity Issue!'}
                </p>
                <p className="text-xs text-muted-foreground">{blockCount} enrolled-election block{blockCount === 1 ? '' : 's'} • SHA-256 linked • Tamper-proof</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className={`w-2 h-2 rounded-full ${chainValid ? 'bg-biochain-success' : 'bg-destructive'} animate-pulse`} />
              <span className="text-xs text-foreground">Scoped ledger</span>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Elections */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-display font-semibold text-foreground">Your Elections</h2>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="w-3 h-3" />
            <span>{relevantElections.length} election(s)</span>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="glass border-border/50 h-48 animate-pulse" />
            ))}
          </div>
        ) : relevantElections.length === 0 ? (
          <Card className="glass border-border/50">
            <CardContent className="p-8 text-center">
              <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No elections available for your constituency.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {relevantElections.map((election, i) => (
              <ElectionCard key={election.id} election={election} index={i} votedElections={votedElections} />
            ))}
          </div>
        )}
      </div>

      {/* Vote History */}
      <div className="space-y-4">
        <h2 className="text-lg font-display font-semibold text-foreground">Vote History</h2>
        {voteReceipts.length === 0 ? (
          <Card className="glass border-border/50">
            <CardContent className="p-8 text-center">
              <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No votes cast yet. Participate in an active election!</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {voteReceipts.map((receipt) => (
              <Card key={receipt.id} className="glass border-border/50">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-biochain-success" />
                    <div>
                      <p className="text-sm font-medium">{receipt.electionTitle}</p>
                      <p className="text-xs text-muted-foreground font-mono">{receipt.transactionHash.slice(0, 16)}...</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="bg-biochain-success/10 text-biochain-success border-biochain-success/30">
                    {receipt.status}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
