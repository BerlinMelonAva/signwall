"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FhevmInstance } from "../fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "../fhevm/FhevmDecryptionSignature";
import { GenericStringInMemoryStorage } from "../fhevm/GenericStringStorage";

import { SignWallAddresses } from "@/src/abi/SignWallAddresses";
import { SignWallABI } from "@/src/abi/SignWallABI";

export type ClearValueType = { handle: string; clear: string | bigint | boolean };

type SignWallInfoType = { abi: typeof SignWallABI.abi; address?: `0x${string}`; chainId?: number; chainName?: string };

function getSignWallByChainId(chainId: number | undefined): SignWallInfoType {
  if (!chainId) return { abi: SignWallABI.abi };
  const entry = (SignWallAddresses as any)[chainId.toString()];
  if (!entry || !("address" in entry) || entry.address === ethers.ZeroAddress) {
    return { abi: SignWallABI.abi, chainId };
  }
  return { address: entry.address as `0x${string}` | undefined, chainId: entry.chainId ?? chainId, chainName: entry.chainName, abi: SignWallABI.abi };
}

export const useSignWall = (parameters: {
  instance: FhevmInstance | undefined;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: React.RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: React.RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
}) => {
  const { instance, chainId, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner } = parameters;

  const [countHandle, setCountHandle] = useState<string | undefined>(undefined);
  const [clearCount, setClearCount] = useState<ClearValueType | undefined>(undefined);
  const clearCountRef = useRef<ClearValueType>(undefined as any);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");

  const signwallRef = useRef<SignWallInfoType | undefined>(undefined);
  const isRefreshingRef = useRef<boolean>(isRefreshing);
  const isDecryptingRef = useRef<boolean>(isDecrypting);
  const isSubmittingRef = useRef<boolean>(isSubmitting);

  const isDecrypted = countHandle && countHandle === clearCount?.handle;
  const storage = useMemo(() => new GenericStringInMemoryStorage(), []);

  const signwall = useMemo(() => {
    const c = getSignWallByChainId(chainId);
    signwallRef.current = c;
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!signwall) return undefined as any;
    return Boolean(signwall.address) && signwall.address !== ethers.ZeroAddress;
  }, [signwall]);

  const canGetCount = useMemo(() => {
    return signwall.address && ethersReadonlyProvider && !isRefreshing;
  }, [signwall.address, ethersReadonlyProvider, isRefreshing]);

  const refreshCountHandle = useCallback(() => {
    if (isRefreshingRef.current) return;
    if (!signwallRef.current || !signwallRef.current?.chainId || !signwallRef.current?.address || !ethersReadonlyProvider) {
      setCountHandle(undefined);
      return;
    }
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    const thisChainId = signwallRef.current.chainId!;
    const thisAddress = signwallRef.current.address!;
    const thisContract = new ethers.Contract(thisAddress, signwallRef.current.abi, ethersReadonlyProvider);
    thisContract
      .getEncryptedCount()
      .then((value: string) => {
        if (sameChain.current(thisChainId) && thisAddress === signwallRef.current?.address) {
          setCountHandle(value);
        }
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      })
      .catch((e: any) => {
        setMessage("SignWall.getEncryptedCount() failed: " + e);
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      });
  }, [ethersReadonlyProvider, sameChain]);

  useEffect(() => { refreshCountHandle(); }, [refreshCountHandle]);

  const canDecrypt = useMemo(() => {
    return signwall.address && instance && ethersSigner && !isRefreshing && !isDecrypting && countHandle && countHandle !== ethers.ZeroHash && countHandle !== clearCount?.handle;
  }, [signwall.address, instance, ethersSigner, isRefreshing, isDecrypting, countHandle, clearCount]);

  const decryptCountHandle = useCallback(() => {
    if (isRefreshingRef.current || isDecryptingRef.current) return;
    if (!signwall.address || !instance || !ethersSigner) return;
    if (countHandle === clearCountRef.current?.handle) return;
    if (!countHandle) { setClearCount(undefined as any); clearCountRef.current = undefined as any; return; }
    if (countHandle === ethers.ZeroHash) { setClearCount({ handle: countHandle, clear: BigInt(0) }); clearCountRef.current = { handle: countHandle, clear: BigInt(0) } as any; return; }

    const thisChainId = chainId;
    const thisAddress = signwall.address;
    const thisHandle = countHandle;
    const thisSigner = ethersSigner;

    isDecryptingRef.current = true;
    setIsDecrypting(true);
    setMessage("Start decrypt");

    const run = async () => {
      const isStale = () => thisAddress !== signwallRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisSigner);
      try {
        const sig = await FhevmDecryptionSignature.loadOrSign(
          instance,
          [thisAddress as `0x${string}`],
          thisSigner,
          storage
        );
        if (!sig) { setMessage("Unable to build FHEVM decryption signature"); return; }
        if (isStale()) { setMessage("Ignore FHEVM decryption"); return; }

        const res = await instance.userDecrypt(
          [{ handle: thisHandle, contractAddress: thisAddress }],
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp,
          sig.durationDays
        );

        if (isStale()) { setMessage("Ignore FHEVM decryption"); return; }
        setClearCount({ handle: thisHandle, clear: res[thisHandle] });
        clearCountRef.current = { handle: thisHandle, clear: res[thisHandle] } as any;
        setMessage("Decrypted!");
      } finally {
        isDecryptingRef.current = false;
        setIsDecrypting(false);
      }
    };
    run();
  }, [storage, ethersSigner, signwall.address, instance, countHandle, chainId, sameChain, sameSigner]);

  const canSubmit = useMemo(() => {
    return signwall.address && instance && ethersSigner && !isRefreshing && !isSubmitting;
  }, [signwall.address, instance, ethersSigner, isRefreshing, isSubmitting]);

  const submit = useCallback((entryId: string, contentHash: string) => {
    if (isRefreshingRef.current || isSubmittingRef.current) return;
    if (!signwall.address || !instance || !ethersSigner) return;
    const thisChainId = chainId;
    const thisAddress = signwall.address;
    const thisSigner = ethersSigner;
    const thisContract = new ethers.Contract(thisAddress, signwall.abi, thisSigner);

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setMessage("Start sign...");

    const run = async () => {
      const isStale = () => thisAddress !== signwallRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisSigner);
      try {
        await new Promise((r) => setTimeout(r, 100));
        const input = instance.createEncryptedInput(thisAddress, thisSigner.address);
        input.add32(1);
        const enc = await input.encrypt();
        if (isStale()) { setMessage("Ignore sign"); return; }

        const tx: ethers.TransactionResponse = await thisContract.sign(
          entryId,
          contentHash,
          enc.handles[0],
          enc.inputProof
        );
        setMessage(`Wait tx:${tx.hash}...`);
        const receipt = await tx.wait();
        setMessage(`Sign completed status=${receipt?.status}`);
        if (isStale()) { setMessage("Ignore sign"); return; }
        refreshCountHandle();
      } catch (e) {
        setMessage(`sign failed: ${String(e)}`);
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    };
    run();
  }, [ethersSigner, signwall.address, signwall.abi, instance, chainId, refreshCountHandle, sameChain, sameSigner]);

  return {
    contractAddress: signwall.address,
    canDecrypt,
    canGetCount,
    canSubmit,
    submit,
    decryptCountHandle,
    refreshCountHandle,
    isDecrypted,
    message,
    clear: clearCount?.clear,
    handle: countHandle,
    isDecrypting,
    isRefreshing,
    isSubmitting,
    isDeployed,
  } as const;
};


