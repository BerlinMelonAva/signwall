"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { useMetaMaskEthersSigner } from "@/src/hooks/metamask/useMetaMaskEthersSigner";
import { useFhevm } from "@/src/fhevm/useFhevm";
import { useSignWall } from "@/src/hooks/useSignWall";
import { SignWallABI } from "@/src/abi/SignWallABI";
import { 
  Wallet, 
  Shield, 
  MessageSquare, 
  Users, 
  Lock, 
  Unlock, 
  RefreshCw, 
  Send, 
  Clock,
  Hash,
  User,
  AlertCircle,
  CheckCircle,
  Loader2
} from "lucide-react";

export const SignWallApp = () => {
  const [text, setText] = useState("");
  const [salt, setSalt] = useState("");
  const [entries, setEntries] = useState<{ entryId: string; author: string; createdAt: bigint; contentHash: string }[]>([]);
  const [isEntriesLoading, setIsEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | undefined>(undefined);
  const isEntriesLoadingRef = useRef(false);

  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const { instance, status, error } = useFhevm({ provider, chainId, initialMockChains, enabled: true });

  const signwall = useSignWall({
    instance,
    eip1193Provider: provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  const canLoadEntries = useMemo(() => Boolean(signwall.contractAddress && ethersReadonlyProvider && signwall.isDecrypted), [signwall.contractAddress, ethersReadonlyProvider, signwall.isDecrypted]);

  const loadEntries = useCallback(async () => {
    if (!signwall.contractAddress || !ethersReadonlyProvider || !signwall.isDecrypted) return;
    if (isEntriesLoadingRef.current) return;
    isEntriesLoadingRef.current = true;
    setIsEntriesLoading(true);
    setEntriesError(undefined);
    try {
      const contract = new ethers.Contract(signwall.contractAddress, signwall.canGetCount ? (SignWallABI as any).abi : (SignWallABI as any).abi, ethersReadonlyProvider);
      const filter = contract.filters.Signed?.() ?? { address: signwall.contractAddress, topics: [ethers.id("Signed(bytes32,address,bytes32)")] };
      const logs = await contract.queryFilter(filter, 0, "latest");
      const items = await Promise.all(
        logs.map(async (log: any) => {
          const entryId: string = log.args?.entryId ?? log.args?.[0];
          const author: string = log.args?.author ?? log.args?.[1];
          const contentHash: string = log.args?.contentHash ?? log.args?.[2];
          let createdAt: bigint = 0n;
          try {
            const res = await contract.getEntry(entryId);
            createdAt = BigInt(res?.createdAt ?? res?.[1] ?? 0);
          } catch {}
          return { entryId, author, createdAt, contentHash };
        })
      );
      setEntries(items.reverse());
    } catch (e) {
      setEntriesError(String(e));
    } finally {
      isEntriesLoadingRef.current = false;
      setIsEntriesLoading(false);
    }
  }, [signwall.contractAddress, ethersReadonlyProvider, signwall.isDecrypted]);

  useEffect(() => {
    if (signwall.isDecrypted) {
      loadEntries();
    } else {
      setEntries([]);
    }
  }, [signwall.isDecrypted, loadEntries]);

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mb-4">
              <Wallet className="w-8 h-8 text-primary-600" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">SignWall</h1>
            <p className="text-gray-600">FHE Encrypted Signature Wall</p>
          </div>
          
          <div className="card text-center">
            <Shield className="w-12 h-12 text-primary-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Connect Your Wallet</h2>
            <p className="text-gray-600 mb-6">
              Connect your MetaMask wallet to start signing messages on the encrypted wall
            </p>
            <button 
              className="btn-primary w-full"
              disabled={isConnected} 
              onClick={connect}
            >
              <Wallet className="w-4 h-4 mr-2" />
              Connect MetaMask
            </button>
          </div>
        </div>
      </div>
    );
  }

  const strToBytes32Hex = (s: string): `0x${string}` => {
    const enc = new TextEncoder().encode(s);
    let hex = "";
    for (let i = 0; i < enc.length; i++) hex += enc[i].toString(16).padStart(2, "0");
    return ("0x" + hex.slice(0, 64).padEnd(64, "0")) as `0x${string}`;
  };

  const doSubmit = async () => {
    if (!text || text.length === 0) return;
    const contentHash = strToBytes32Hex(text);
    const entryId = strToBytes32Hex(`${accounts?.[0] ?? ""}:${text}:${salt}`);
    signwall.submit(entryId, contentHash);
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center">
              <Shield className="w-6 h-6 text-primary-600" />
            </div>
            <h1 className="text-4xl font-bold text-gray-900">SignWall</h1>
          </div>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            A decentralized signature wall powered by Fully Homomorphic Encryption
          </p>
        </div>

        {/* Main Content */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Sign Message Card */}
          <div className="lg:col-span-1">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Sign Message
                </h2>
              </div>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Your Message
                  </label>
                  <textarea
                    className="input-field resize-none"
                    rows={4}
                    placeholder="Enter your signature message (hash will be stored)"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Salt (Optional)
                  </label>
                  <input
                    className="input-field"
                    placeholder="Optional salt (affects entryId)"
                    value={salt}
                    onChange={(e) => setSalt(e.target.value)}
                  />
                </div>
                
                <button
                  className="btn-primary w-full"
                  disabled={!signwall.canSubmit || !text.trim()}
                  onClick={doSubmit}
                >
                  <Send className="w-4 h-4 mr-2" />
                  Submit Signature
                </button>
              </div>
            </div>
          </div>

          {/* Status Cards */}
          <div className="lg:col-span-2 space-y-6">
            {/* FHE Instance Status */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title flex items-center gap-2">
                  <Shield className="w-5 h-5" />
                  FHE Instance Status
                </h2>
                <div className={`status-badge ${status === 'ready' ? 'status-success' : status === 'error' ? 'status-error' : 'status-info'}`}>
                  {status === 'ready' && <CheckCircle className="w-3 h-3 mr-1" />}
                  {status === 'error' && <AlertCircle className="w-3 h-3 mr-1" />}
                  {status === 'loading' && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                  {status}
                </div>
              </div>
              
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-red-800">
                    <AlertCircle className="w-4 h-4" />
                    <span className="text-sm font-medium">Error</span>
                  </div>
                  <p className="text-red-700 text-sm mt-1">{error ? String(error) : 'Unknown error'}</p>
                </div>
              )}
            </div>

            {/* Encrypted Counter */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title flex items-center gap-2">
                  <Hash className="w-5 h-5" />
                  Encrypted Counter
                </h2>
                <div className={`status-badge ${signwall.isDecrypted ? 'status-success' : 'status-warning'}`}>
                  {signwall.isDecrypted ? (
                    <>
                      <Unlock className="w-3 h-3 mr-1" />
                      Decrypted
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3 mr-1" />
                      Encrypted
                    </>
                  )}
                </div>
              </div>
              
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500">Handle:</span>
                    <p className="font-mono text-xs break-all mt-1">{String(signwall.handle)}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Clear Value:</span>
                    <p className="font-semibold mt-1">
                      {signwall.isDecrypted ? String(signwall.clear) : "Not decrypted"}
                    </p>
                  </div>
                </div>
                
                <div className="flex gap-2">
                  <button
                    className="btn-primary flex-1"
                    disabled={!signwall.canDecrypt}
                    onClick={signwall.decryptCountHandle}
                  >
                    <Unlock className="w-4 h-4 mr-2" />
                    Decrypt
                  </button>
                  <button
                    className="btn-secondary flex-1"
                    disabled={!signwall.canGetCount}
                    onClick={signwall.refreshCountHandle}
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh Handle
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Signature Wall */}
        <div className="mt-6">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title flex items-center gap-2">
                <Users className="w-5 h-5" />
                Signature Wall
              </h2>
              {signwall.isDecrypted && (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">
                    {isEntriesLoading ? "Loading..." : `${entries.length} signatures`}
                  </span>
                  <button
                    className="btn-secondary"
                    disabled={!canLoadEntries || isEntriesLoading}
                    onClick={loadEntries}
                  >
                    {isEntriesLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    {isEntriesLoading ? "Loading" : "Load Signatures"}
                  </button>
                </div>
              )}
            </div>
            
            {!signwall.isDecrypted ? (
              <div className="text-center py-12">
                <Lock className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Signatures Encrypted</h3>
                <p className="text-gray-600">
                  Please decrypt the counter above to view the signature list.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {entriesError && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-red-800">
                      <AlertCircle className="w-4 h-4" />
                      <span className="text-sm font-medium">Error loading signatures</span>
                    </div>
                    <p className="text-red-700 text-sm mt-1">{entriesError}</p>
                  </div>
                )}
                
                {entries.length === 0 && !isEntriesLoading ? (
                  <div className="text-center py-8">
                    <MessageSquare className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-gray-600">No signatures yet. Be the first to sign!</p>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {entries.map((entry, index) => (
                      <div key={entry.entryId} className="bg-gray-50 rounded-lg p-4 animate-fade-in">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                              <User className="w-4 h-4 text-primary-600" />
                            </div>
                            <span className="text-sm font-medium text-gray-900">Signature #{entries.length - index}</span>
                          </div>
                          {entry.createdAt > 0n && (
                            <div className="flex items-center gap-1 text-xs text-gray-500">
                              <Clock className="w-3 h-3" />
                              {new Date(Number(entry.createdAt) * 1000).toLocaleString()}
                            </div>
                          )}
                        </div>
                        
                        <div className="space-y-2 text-xs">
                          <div>
                            <span className="text-gray-500">Author:</span>
                            <p className="font-mono break-all mt-1">{entry.author}</p>
                          </div>
                          <div>
                            <span className="text-gray-500">Content Hash:</span>
                            <p className="font-mono break-all mt-1">{entry.contentHash}</p>
                          </div>
                          <div>
                            <span className="text-gray-500">Entry ID:</span>
                            <p className="font-mono break-all mt-1">{entry.entryId}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Status Message */}
        {signwall.message && (
          <div className="mt-6">
            <div className="card">
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <AlertCircle className="w-4 h-4" />
                {signwall.message}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


