import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Network, Search, Hash, Clock, Database, ShieldCheck, Box, ChevronRight, Lock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { localBlockchain, type Block } from '@/services/localBlockchain';
import { apiService } from '@/services/apiService';
import type { BoothRecord, ElectionRecord } from '@/services/dbService';
import { useAppStore } from '@/store/useAppStore';
import { format } from 'date-fns';

export default function Explorer() {
  const { currentVoter, isAdmin } = useAppStore();
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [booths, setBooths] = useState<BoothRecord[]>([]);
  const [selectedElectionId, setSelectedElectionId] = useState('all');
  const [selectedBoothId, setSelectedBoothId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBlock, setSelectedBlock] = useState<Block | null>(null);

  useEffect(() => {
    loadChain();
  }, [isAdmin, currentVoter]);

  const loadChain = async () => {
    const [chain, allElections, allBooths] = await Promise.all([
      localBlockchain.getChain(),
      apiService.getElections(),
      apiService.getBooths(),
    ]);

    // Administrators can inspect the entire local ledger. A voter gets a
    // strict view of only the booth assigned to their identity and the
    // elections mapped to that booth; this applies to both filters and data.
    let visibleElections = allElections;
    let visibleBooths = allBooths;
    let visibleChain = chain;

    if (!isAdmin) {
      const assignment = currentVoter
        ? await apiService.getVoterBooth(currentVoter.id)
        : null;

      if (!assignment?.assigned) {
        visibleElections = [];
        visibleBooths = [];
        visibleChain = [];
      } else {
        visibleElections = await apiService.getElectionsForVoter(currentVoter!);
        const enrolledElectionIds = new Set(visibleElections.map(election => election.id));
        visibleBooths = allBooths.filter(booth => booth.id === assignment.booth_id);
        visibleChain = chain.filter(block =>
          block.data.type === 'vote' &&
          block.data.payload.boothId === assignment.booth_id &&
          enrolledElectionIds.has(block.data.payload.electionId)
        );
      }
    }

    const newestFirst = [...visibleChain].sort((a, b) => b.index - a.index);
    const initialElectionId = isAdmin ? 'all' : (visibleElections[0]?.id ?? '');
    const initialBoothId = isAdmin ? 'all' : (visibleBooths[0]?.id ?? '');
    const initialScope = isAdmin
      ? newestFirst
      : newestFirst.filter(block =>
        block.data.type === 'vote' &&
        block.data.payload.electionId === initialElectionId &&
        block.data.payload.boothId === initialBoothId
      );
    setBlocks(newestFirst);
    setElections(visibleElections);
    setBooths(visibleBooths);
    setSelectedElectionId(initialElectionId);
    setSelectedBoothId(initialBoothId);
    setSelectedBlock(initialScope[0] ?? null);
  };

  const electionBlocks = selectedElectionId === 'all'
    ? blocks
    : blocks.filter(block =>
      block.data.type === 'vote' && block.data.payload.electionId === selectedElectionId
    );

  const availableBoothIds = [...new Set([
    // Include assigned booths even before their first vote is recorded.
    ...booths.map(booth => booth.id),
    ...electionBlocks
      .filter(block => block.data.type === 'vote')
      .map(block => String(block.data.payload.boothId || 'master')),
  ])];

  const scopedBlocks = selectedBoothId === 'all'
    ? electionBlocks
    : electionBlocks.filter(block =>
      block.data.type === 'vote' && block.data.payload.boothId === selectedBoothId
    );

  const filteredBlocks = scopedBlocks.filter(b =>
    b.hash.includes(searchQuery) || 
    b.index.toString().includes(searchQuery) ||
    b.data.type.includes(searchQuery)
  );

  const selectedElection = elections.find(e => e.id === selectedElectionId);
  const selectedBooth = booths.find(b => b.id === selectedBoothId);

  const handleElectionChange = (electionId: string) => {
    setSelectedElectionId(electionId);
    setSelectedBoothId('all');
    const nextBlocks = electionId === 'all'
      ? blocks
      : blocks.filter(block => block.data.type === 'vote' && block.data.payload.electionId === electionId);
    setSelectedBlock(nextBlocks[0] ?? null);
  };

  const handleBoothChange = (boothId: string) => {
    setSelectedBoothId(boothId);
    const nextBlocks = boothId === 'all'
      ? electionBlocks
      : electionBlocks.filter(block => block.data.type === 'vote' && block.data.payload.boothId === boothId);
    setSelectedBlock(nextBlocks[0] ?? null);
  };

  const scopeLabel = selectedBooth
    ? `${selectedBooth.name} Blocks`
    : selectedElection
      ? `${selectedElection.title} Blocks`
      : isAdmin
        ? 'Global Ledger Blocks'
        : 'My Enrolled Ledger Blocks';

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center glow-primary">
              <Network className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-3xl font-display font-bold text-foreground">Block Explorer</h1>
          </div>
          <p className="text-muted-foreground">View and verify all tamper-proof records permanently stored on the BioChain ledger.</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <select
            aria-label="Filter ledger by election"
            value={selectedElectionId}
            onChange={(e) => handleElectionChange(e.target.value)}
            className="h-10 min-w-56 rounded-md border border-border bg-background/50 px-3 text-sm text-foreground"
          >
            {isAdmin && <option value="all">All elections — global ledger</option>}
            {!isAdmin && elections.length === 0 && <option value="">No enrolled elections</option>}
            {elections.map(election => (
              <option key={election.id} value={election.id}>
                {election.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter ledger by booth"
            value={selectedBoothId}
            onChange={(e) => handleBoothChange(e.target.value)}
            className="h-10 min-w-48 rounded-md border border-border bg-background/50 px-3 text-sm text-foreground"
          >
            {isAdmin && <option value="all">All booths</option>}
            {!isAdmin && availableBoothIds.length === 0 && <option value="">No booth assigned</option>}
            {availableBoothIds.map(boothId => {
              const booth = booths.find(item => item.id === boothId);
              return <option key={boothId} value={boothId}>{booth?.name || boothId}</option>;
            })}
          </select>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search hash, index, type..."
              className="pl-9 bg-background/50 border-border"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <Tabs defaultValue="list" className="space-y-6">
        <TabsList className="bg-card border border-border">
          <TabsTrigger value="list">List View</TabsTrigger>
          <TabsTrigger value="visualizer">Hash Chain Visualizer</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Block List */}
            <Card className="glass border-border/50 lg:col-span-1 flex flex-col h-[600px]">
          <CardHeader className="border-b border-border/50 pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Database className="w-5 h-5 text-primary" />
              {scopeLabel} ({scopedBlocks.length})
            </CardTitle>
            {(selectedElection || selectedBooth) && (
              <p className="text-xs text-muted-foreground mt-2">
                These blocks preserve their original SHA-256 ledger indices and hashes.
              </p>
            )}
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-0">
            <div className="flex flex-col">
              {filteredBlocks.map((block) => (
                <button
                  key={block.hash}
                  onClick={() => setSelectedBlock(block)}
                  className={`flex flex-col p-4 border-b border-border/30 text-left transition-colors hover:bg-muted/10 ${
                    selectedBlock?.hash === block.hash ? 'bg-primary/10 border-l-4 border-l-primary' : 'border-l-4 border-l-transparent'
                  }`}
                >
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-mono font-bold text-foreground">Block #{block.index}</span>
                    <Badge variant="outline" className={block.data.type === 'genesis' ? 'text-biochain-warning border-biochain-warning' : 'text-primary border-primary'}>
                      {block.data.type}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground font-mono truncate max-w-[200px] mb-1">
                    {block.hash}
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {format(new Date(block.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                  </div>
                </button>
              ))}
              {filteredBlocks.length === 0 && (
                <div className="p-8 text-center text-muted-foreground">No blocks found</div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Block Details */}
        <Card className="glass border-border/50 lg:col-span-2 h-[600px] flex flex-col overflow-hidden">
          {selectedBlock ? (
            <>
              <CardHeader className="border-b border-border/50 bg-muted/10">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Box className="w-6 h-6 text-primary" />
                    Block #{selectedBlock.index} Details
                  </CardTitle>
                  <Badge className="bg-biochain-success/20 text-biochain-success hover:bg-biochain-success/30">
                    <ShieldCheck className="w-3 h-3 mr-1" /> Verified SHA-256
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto p-6 space-y-6">
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Timestamp</label>
                    <div className="font-mono text-sm bg-background/50 p-2 rounded border border-border">
                      {format(new Date(selectedBlock.timestamp), 'yyyy-MM-dd HH:mm:ss.SSS')}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Nonce</label>
                    <div className="font-mono text-sm bg-background/50 p-2 rounded border border-border">
                      {selectedBlock.nonce}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Hash className="w-3 h-3" /> Block Hash
                  </label>
                  <div className="font-mono text-sm break-all bg-background/50 p-3 rounded border border-border text-primary font-bold">
                    {selectedBlock.hash}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Previous Hash
                  </label>
                  <div className="font-mono text-xs break-all bg-muted/30 p-3 rounded border border-border text-muted-foreground">
                    {selectedBlock.previousHash}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Payload Data</label>
                  <div className="bg-background/80 border border-border rounded-lg p-4 font-mono text-sm text-foreground overflow-x-auto">
                    <pre>{JSON.stringify(selectedBlock.data, null, 2)}</pre>
                  </div>
                </div>

              </CardContent>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
              <Box className="w-16 h-16 opacity-20 mb-4" />
              <p>Select a block from the ledger to view details</p>
              </div>
            )}
          </Card>
        </div>
      </TabsContent>

        <TabsContent value="visualizer" className="mt-0">
          <Card className="glass border-border/50 min-h-[600px] flex flex-col">
            <CardHeader className="border-b border-border/50 bg-muted/10">
              <CardTitle className="text-xl flex items-center gap-2">
                <Network className="w-5 h-5 text-primary" />
                Cryptographic Hash Chain
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 p-0 overflow-hidden">
              <ScrollArea className="w-full h-[530px] p-8">
                <div className="flex items-center space-x-6 min-w-max pb-4">
                  {[...scopedBlocks].reverse().map((block, i) => (
                    <div key={block.hash} className="flex items-center">
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.1 }}
                        className="w-72 bg-card border-2 border-primary/20 rounded-xl p-4 shadow-lg shrink-0 flex flex-col gap-3 relative"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-lg text-primary">Block #{block.index}</span>
                          <Badge variant="outline" className={block.data.type === 'genesis' ? 'border-biochain-warning text-biochain-warning' : 'border-biochain-success text-biochain-success'}>
                            {block.data.type}
                          </Badge>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Previous Hash</p>
                          <p className="text-xs font-mono truncate text-muted-foreground bg-muted/50 p-1.5 rounded">{block.previousHash}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Block Hash</p>
                          <p className="text-xs font-mono truncate text-primary bg-primary/10 p-1.5 rounded font-medium">{block.hash}</p>
                        </div>
                        <div className="text-[10px] text-muted-foreground flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" /> {format(new Date(block.timestamp), 'HH:mm:ss MMM dd')}
                        </div>
                      </motion.div>
                      {i < scopedBlocks.length - 1 && (
                        <div className="w-12 shrink-0 flex items-center justify-center">
                          <motion.div 
                            initial={{ width: 0 }} 
                            animate={{ width: '100%' }} 
                            transition={{ delay: i * 0.1 + 0.2 }}
                            className="h-1 bg-primary/40 relative flex items-center justify-end"
                          >
                            <ChevronRight className="w-4 h-4 text-primary/60 absolute -right-2" />
                          </motion.div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
