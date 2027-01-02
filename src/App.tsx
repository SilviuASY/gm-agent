// src/App.tsx — Agent Protocol / Refined Edition 2027
// Standalone home page. Existing contracts, ABI and route map are retained.
import { Button, Menu, MenuButton, MenuList, MenuItem, Portal } from "@chakra-ui/react";
import { ConnectButton, useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, useChainId, useSwitchChain, useReadContract, useWriteContract, usePublicClient } from "wagmi";
import { useCallback, useEffect, useState, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { FiActivity, FiArrowDown, FiArrowRight, FiArrowUpRight, FiAward, FiBookOpen, FiCheck, FiChevronDown, FiClock, FiCopy, FiGlobe, FiGrid, FiHome, FiLayers, FiLock, FiMenu, FiMessageCircle, FiRepeat, FiRefreshCw, FiShield, FiUser, FiUsers, FiCreditCard, FiCode, FiZap, FiAlertTriangle } from "react-icons/fi";
import { FaGithub, FaDiscord, FaTelegram, FaXTwitter } from "react-icons/fa6";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { createPublicClient, fallback, formatEther, http } from "viem";
import confetti from "canvas-confetti";
import { soneiumChain as soneium } from "./wagmi";
import TransactionModal from "./components/TransactionModal";
import { IdentityRegistryABI } from "./abi/IdentityRegistryABI";
import { DailyAgentABI } from "./abi/DailyAgentABI";
import { agentGenesisIPABI } from "./abi/AgentGenesisIPABI";
import { GENESIS_IP_CONTRACT, GENESIS_IP_THRESHOLD, SONEIUM_CHAIN_ID } from "./constants/contracts";

// ================= SUPPORTED CHAINS =================
const SUPPORTED_CHAIN_IDS = [1868, 57073, 10, 8453, 130];

// ================= CONTRACT ADDRESSES =================
const CONTRACTS = {
  soneium: {
    identityRegistry: "0x29c4632A1710BC58cE8D9d46Ec227fc569f58bF1" as const,
    dailyGM: "0xb19922c27C86cc08dc4f0f3Cb4e76c30494c22dc" as const,
    chainId: 1868,
  },
  ink: {
    identityRegistry: "0xd7a368Fd63207A4519BF6636fd6b1246A63C1eF3" as const,
    dailyGM: "0x581091931CBB739A337F9419C393619A47A1278E" as const,
    chainId: 57073,
  },
  optimism: {
    identityRegistry: "0xbff60bfbb9c327619e1d955ae2f9c31bc719db8b" as const,
    dailyGM: "0x4AB2db4852D4E56Ea721a40136ED6F9aEc3ae404" as const,
    chainId: 10,
  },
  base: {
    identityRegistry: "0x7a5e06310e9f77d4f302b858a88906f74c22bf78" as const,
    dailyGM: "0x7e359a9eC6782d68bBc8DefA5aDB5E92e32f5fCd" as const,
    chainId: 8453,
  },
  unichain: {
    identityRegistry: "0x81729754038058742b8fcc5792e6bd8612b504c1" as const,
    dailyGM: "0xD3cf595cC6bd79Ca6a0183Bef555c27065f573A5" as const,
    chainId: 130,
  },
} as const;

const FIXED_AGENT_URI = "ipfs://bafkreihkka666l6f7xreletjrvbn3fb3dvlvn3ifbmzj2wlnyhfpnqnobm";
const COOLDOWN_SECONDS = 86400;

// Resolve a chain key from a numeric chain id
const getChainKeyFromId = (chainId: number): keyof typeof CONTRACTS | null => {
  for (const [key, config] of Object.entries(CONTRACTS)) {
    if (config.chainId === chainId) {
      return key as keyof typeof CONTRACTS;
    }
  }
  return null;
};

type ChainKey = keyof typeof CONTRACTS;
type NetworkSyncState = { key: string; attempted: boolean; fulfilled: boolean };

function getRequestedChain(search: string): ChainKey | null {
  const raw = new URLSearchParams(search).get("chainId");
  if (!raw || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? getChainKeyFromId(id) : null;
}

function chainSearch(search: string, id: number): string {
  const params = new URLSearchParams(search);
  params.set("chainId", String(id));
  return "?" + params.toString();
}

// A small state machine keeps URL intent separate from the wallet network.
// "switch" is emitted at most once until a distinct link/account is chosen.
// After a successful switch, an external wallet change updates the URL.
function reconcileNetworkIntent(
  previous: NetworkSyncState | null,
  wallet: string | undefined,
  connected: boolean,
  requested: ChainKey | null,
  walletChainId: number,
  blocked: boolean,
): { state: NetworkSyncState | null; action: "none" | "switch" | "reflect"; resetError: boolean } {
  if (!connected || !wallet) {
    return { state: null, action: "none", resetError: false };
  }
  const key = wallet.toLowerCase() + ":" + (requested ?? "wallet");
  const isNew = previous?.key !== key;
  const state = !previous || isNew
    ? { key, attempted: false, fulfilled: false }
    : { ...previous };
  if (!requested) return { state, action: "none", resetError: isNew };
  if (walletChainId === CONTRACTS[requested].chainId) {
    state.fulfilled = true;
    return { state, action: "none", resetError: true };
  }
  if (blocked) return { state, action: "none", resetError: isNew };
  if (state.fulfilled) {
    return { state, action: getChainKeyFromId(walletChainId) ? "reflect" : "none", resetError: isNew };
  }
  if (!state.attempted) {
    state.attempted = true;
    return { state, action: "switch", resetError: true };
  }
  return { state, action: "none", resetError: isNew };
}

// Same read-only cache key and data shape used by GenesisRewardCard.
// No connected wallet, signer or season score request is needed.
const HOME_SUPPLY_KEY = ["genesis-collection-supply", SONEIUM_CHAIN_ID, GENESIS_IP_CONTRACT] as const;
const EXPECTED_GENESIS_CAP = 4999n;
const homeSupplyClient = createPublicClient({
  chain: soneium,
  transport: fallback([
    http("https://rpc.soneium.org/", { timeout: 8000, retryCount: 0 }),
    http("https://soneium-mainnet.rpc.sentio.xyz", { timeout: 8000, retryCount: 0 }),
  ], { retryCount: 0 }),
});

async function readHomeGenesisSupply() {
  const blockNumber = await homeSupplyClient.getBlockNumber();
  const common = { address: GENESIS_IP_CONTRACT, abi: agentGenesisIPABI, blockNumber } as const;
  const [version, minted] = await Promise.all([
    homeSupplyClient.readContract({ ...common, functionName: "implementationVersion" }),
    homeSupplyClient.readContract({ ...common, functionName: "totalSupply" }),
  ]);
  if (version < 4n) return { verified: false as const, minted, blockNumber };
  const [cap, remaining, communityRemaining] = await Promise.all([
    homeSupplyClient.readContract({ ...common, functionName: "MAX_SUPPLY" }),
    homeSupplyClient.readContract({ ...common, functionName: "remainingSupply" }),
    homeSupplyClient.readContract({ ...common, functionName: "communityRemaining" }),
  ]);
  if (cap !== EXPECTED_GENESIS_CAP || minted > cap ||
      remaining !== cap - minted || communityRemaining > remaining) {
    throw new Error("Genesis supply verification failed");
  }
  return { verified: true as const, cap, minted, remaining, communityRemaining, blockNumber };
}

// Each supported network has its own visual system. Gold is reserved for
// Genesis IP; operational status colors retain their semantic meaning.
const CHAIN_THEMES = {
  soneium: {
    name: "Soneium",
    primary: "#55d9e8",
    secondary: "#a49bfa",
    highlight: "#c5f8ff",
    dark: "#123d48",
    gradient: "linear-gradient(108deg,#7ce8ec 0%,#6aaaf9 48%,#b49af5 100%)",
  },
  ink: {
    name: "Ink",
    primary: "#ac81ff",
    secondary: "#e88cff",
    highlight: "#eadbff",
    dark: "#3d245e",
    gradient: "linear-gradient(105deg,#d2b5ff,#9d72ff 52%,#ef93f8)",
  },
  optimism: {
    name: "Optimism",
    primary: "#ff5b73",
    secondary: "#ff9f87",
    highlight: "#ffd1d5",
    dark: "#512331",
    gradient: "linear-gradient(105deg,#ffc0b0,#ff5b73 48%,#f67b9d)",
  },
  base: {
    name: "Base",
    primary: "#528cff",
    secondary: "#6edbff",
    highlight: "#c7ddff",
    dark: "#173d82",
    gradient: "linear-gradient(105deg,#b2ccff,#548dff 47%,#6ddafa)",
  },
  unichain: {
    name: "Unichain",
    primary: "#f66ab5",
    secondary: "#bd9bff",
    highlight: "#ffd2eb",
    dark: "#542b4e",
    gradient: "linear-gradient(105deg,#ffafd6,#f56aaf 49%,#b59bff)",
  },
} as const;

const SUPPORTED_NETWORKS = [
  { key: "soneium", id: 1868, name: "Soneium" },
  { key: "ink", id: 57073, name: "Ink" },
  { key: "optimism", id: 10, name: "Optimism" },
  { key: "base", id: 8453, name: "Base" },
  { key: "unichain", id: 130, name: "Unichain" },
] as const;

const getChainAccent = (key: keyof typeof CONTRACTS) => CHAIN_THEMES[key];

// ================= CHECK IF CHAIN IS SUPPORTED =================
const isChainSupported = (chainId: number): boolean => {
  return SUPPORTED_CHAIN_IDS.includes(chainId);
};

export default function App() {
  const { address, isConnected, status: accountStatus, chainId: connectedChainId } = useAccount();
  const configuredChainId = useChainId();
  const chainId = isConnected ? connectedChainId ?? configuredChainId : configuredChainId;
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const navigate = useNavigate();
  const location = useLocation();
  const { openConnectModal } = useConnectModal();
  const requestedChainKey = getRequestedChain(location.search);
  const walletChainKey = isConnected ? getChainKeyFromId(chainId) : null;
  const selectedChainKey = requestedChainKey ?? walletChainKey ?? "soneium";
  const targetChainId = CONTRACTS[selectedChainKey].chainId;
  const currentChainName = CHAIN_THEMES[selectedChainKey].name;
  const chainAccent = getChainAccent(selectedChainKey);
  const isCorrectChain = isConnected ? connectedChainId === targetChainId : chainId === targetChainId;
  const isUnsupportedChain = isConnected && !isChainSupported(chainId);
  const { identityRegistry: currentIdentityRegistry, dailyGM: currentDailyGM } = CONTRACTS[selectedChainKey];
  const safeAddress = address ?? undefined;
  const enabled = !!safeAddress && isConnected && accountStatus === "connected" && isCorrectChain;
  // Verify a receipt on its originating chain even if the wallet later changes.
  const publicClient = usePublicClient({ chainId: targetChainId });
  const [isTxPending, setIsTxPending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [networkSwitchError, setNetworkSwitchError] = useState("");
  const busy = useRef(false);
  const refreshLock = useRef(false);
  const switchLock = useRef(false);
  const networkSync = useRef<NetworkSyncState | null>(null);

  const requestNetworkSwitch = useCallback(async (id: number) => {
    if (!isConnected || accountStatus !== "connected" || chainId === id ||
        busy.current || refreshLock.current || switchLock.current) return;
    switchLock.current = true;
    setNetworkSwitchError("");
    try {
      await switchChainAsync({ chainId: id });
    } catch {
      setNetworkSwitchError("Network change was not completed. Retry when you are ready.");
    } finally {
      switchLock.current = false;
    }
  }, [isConnected, accountStatus, chainId, switchChainAsync]);

  useEffect(() => {
    const decision = reconcileNetworkIntent(
      networkSync.current, address, isConnected && accountStatus === "connected",
      requestedChainKey, chainId,
      switching || isTxPending || refreshing || switchLock.current,
    );
    networkSync.current = decision.state;
    if (decision.resetError) setNetworkSwitchError("");
    if (decision.action === "reflect") {
      navigate({
        pathname: location.pathname,
        search: chainSearch(location.search, chainId),
        hash: location.hash,
      }, { replace: true, preventScrollReset: true });
    } else if (decision.action === "switch") {
      void requestNetworkSwitch(targetChainId);
    }
  }, [address, isConnected, accountStatus, chainId, requestedChainKey,
      targetChainId, switching, isTxPending, refreshing, location.pathname,
      location.search, location.hash, navigate, requestNetworkSwitch]);

  // ================= READ CONTRACTS =================
  const { data: isRegistered = false, refetch: refetchRegistered, isLoading: loadingRegistered, isError: registrationReadError, isSuccess: registrationReadOK } = useReadContract({
    chainId: targetChainId,
    address: currentIdentityRegistry,
    abi: IdentityRegistryABI,
    functionName: "isAgent",
    args: safeAddress ? [safeAddress] : undefined,
    query: { enabled, staleTime: 15_000 },
  });
  const verifiedRegistered = enabled && registrationReadOK && !registrationReadError && isRegistered;

  const { data: agentId = 0n, refetch: refetchAgentId, isSuccess: agentIdReadOK } = useReadContract({
    chainId: targetChainId,
    address: currentIdentityRegistry,
    abi: IdentityRegistryABI,
    functionName: "getAgentId",
    args: safeAddress ? [safeAddress] : undefined,
    query: { enabled: verifiedRegistered, staleTime: 60_000 },
  });

  const { data: lastGMTime = 0n, refetch: refetchLastGM, isSuccess: lastGMReadOK, isError: lastGMReadError } = useReadContract({
    chainId: targetChainId,
    address: currentDailyGM,
    abi: DailyAgentABI,
    functionName: "lastGM",
    args: safeAddress ? [safeAddress] : undefined,
    query: { enabled: verifiedRegistered, staleTime: 15_000 },
  });

  const { data: totalAgents = 0n, refetch: refetchTotalAgents, isSuccess: totalAgentsReadOK, isError: totalAgentsError } = useReadContract({
    chainId: targetChainId,
    address: currentIdentityRegistry,
    abi: IdentityRegistryABI,
    functionName: "totalSupply",
    query: { enabled: true, staleTime: 30_000 },
  });

  const { data: totalGM = 0n, refetch: refetchTotalGM, isSuccess: totalGMReadOK, isError: totalGMError } = useReadContract({
    chainId: targetChainId,
    address: currentDailyGM,
    abi: DailyAgentABI,
    functionName: "totalGM",
    query: { enabled: true, staleTime: 30_000 },
  });

  const { data: userGMCount = 0n, refetch: refetchUserStreak, isSuccess: userGMReadOK } = useReadContract({
    chainId: targetChainId,
    address: currentDailyGM,
    abi: DailyAgentABI,
    functionName: "totalUserGM",
    args: safeAddress ? [safeAddress] : undefined,
    query: { enabled: verifiedRegistered, staleTime: 15_000 },
  });

  const { data: registerConfig, isSuccess: registerFeeReadOK, isError: registerFeeReadError, refetch: refetchRegisterFee } = useReadContract({
    chainId: targetChainId,
    address: currentIdentityRegistry,
    abi: IdentityRegistryABI,
    functionName: "getConfig",
    query: { enabled: enabled && registrationReadOK && !registrationReadError && !isRegistered, staleTime: 30_000 },
  });

  const registrationFee = registerConfig ? (registerConfig as [bigint, `0x${string}`])[0] : 0n;

  const { data: gmFeeAmount = 0n, isSuccess: gmFeeReadOK, isError: gmFeeReadError, refetch: refetchGMFee } = useReadContract({
    chainId: targetChainId,
    address: currentDailyGM,
    abi: DailyAgentABI,
    functionName: "gmFee",
    query: { enabled: verifiedRegistered, staleTime: 30_000 },
  });

  // ================= COUNTDOWN TIMER =================
  const [timeLeft, setTimeLeft] = useState("–");
  const [cooldownReady, setCooldownReady] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);

  useEffect(() => {
    if (!enabled || !isRegistered || !lastGMReadOK) {
      setTimeLeft("–");
      setCooldownReady(false);
      setProgressPercent(0);
      return;
    }

    const updateTimer = () => {
      const now = Math.floor(Date.now() / 1000);
      const lastGM = Number(lastGMTime);
      const diff = lastGM + COOLDOWN_SECONDS - now;

      const elapsed = now - lastGM;
      const progress = Math.min(100, Math.max(0, (elapsed / COOLDOWN_SECONDS) * 100));
      setProgressPercent(progress);

      if (diff <= 0) {
        setCooldownReady(true);
        setTimeLeft("Ready!");
      } else {
        setCooldownReady(false);
        const h = Math.floor(diff / 3600);
        const m = Math.floor((diff % 3600) / 60);
        const s = diff % 60;

        if (h > 0) {
          setTimeLeft(`${h}h ${m}m ${s}s`);
        } else if (m > 0) {
          setTimeLeft(`${m}m ${s}s`);
        } else {
          setTimeLeft(`${s}s`);
        }
      }
    };

    updateTimer();
    if (Number(lastGMTime) + COOLDOWN_SECONDS <= Math.floor(Date.now() / 1000)) return;
    const interval = setInterval(() => {
      updateTimer();
      if (Number(lastGMTime) + COOLDOWN_SECONDS <= Math.floor(Date.now() / 1000)) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [lastGMTime, enabled, isRegistered, lastGMReadOK]);

  const canSendGM = enabled && isRegistered && lastGMReadOK && cooldownReady;

  // ================= TRANSACTIONS =================
  const [txOpen, setTxOpen] = useState(false);
  const [txStatus, setTxStatus] = useState<"idle" | "wallet" | "pending" | "success" | "rejected" | "failed">("idle");
  const [txTitle, setTxTitle] = useState("");
  const [txDesc, setTxDesc] = useState("");

  const handleAction = async (type: "register" | "gm") => {
    if (busy.current || switchLock.current || refreshing || switching || isTxPending || !enabled || !publicClient || !registrationReadOK || registrationReadError ||
      (type === "register" ? isRegistered || !registerFeeReadOK : !canSendGM || !gmFeeReadOK || Number(lastGMTime) + COOLDOWN_SECONDS > Math.floor(Date.now() / 1000))) return;
    busy.current = true;

    setIsTxPending(true);
    setTxOpen(true);
    setTxStatus("wallet");
    setTxTitle(type === "register" ? "Confirm registration" : "Confirm GM");
    setTxDesc(type === "register" ? `Registering as an ERC-8004 Agent on ${currentChainName}…` : `Sending today's GM on ${currentChainName}…`);

    try {
      let hash: `0x${string}`;

      if (type === "register") {
        hash = await writeContractAsync({
          account: safeAddress,
          chainId: targetChainId,
          address: currentIdentityRegistry,
          abi: IdentityRegistryABI,
          functionName: "register",
          args: [FIXED_AGENT_URI],
          value: registrationFee > 0 ? registrationFee : undefined,
        });
      } else {
        hash = await writeContractAsync({
          account: safeAddress,
          chainId: targetChainId,
          address: currentDailyGM,
          abi: DailyAgentABI,
          functionName: "gm",
          value: gmFeeAmount > 0 ? gmFeeAmount : undefined,
        });
      }

      setTxStatus("pending");
      setTxTitle("Transaction sent");
      setTxDesc("Waiting for on-chain confirmation…");

      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status === "success") {
        setTxStatus("success");
        setTxTitle(type === "register" ? "Registration complete" : "GM sent");
        setTxDesc(type === "register" ? "You're now a registered ERC-8004 Agent." : "Your daily on-chain activity has been recorded.");

        const colors = [
          chainAccent.primary,
          chainAccent.secondary,
          chainAccent.highlight,
          "#83dcb1",
        ];

        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) confetti({
          particleCount: type === "register" ? 300 : 180,
          spread: 100,
          origin: { y: 0.6 },
          startVelocity: 25,
          colors,
        });

        await Promise.allSettled([
          refetchRegistered(),
          refetchAgentId(),
          refetchLastGM(),
          refetchUserStreak(),
          refetchTotalAgents(),
          refetchTotalGM(),
          refetchGMFee(),
        ]);
      } else {
        throw new Error("Transaction reverted on chain");
      }
    } catch (err: any) {
      console.error("Transaction error:", err);
      const rejected = err?.message?.includes("rejected") ||
                      err?.shortMessage?.includes("rejected") ||
                      err?.code === 4001;

      if (rejected) {
        setTxStatus("rejected");
        setTxTitle("Transaction cancelled");
        setTxDesc("You cancelled the transaction in your wallet.");
      } else {
        setTxStatus("failed");
        setTxTitle("Transaction failed");
        setTxDesc(err?.message || "Something went wrong. Please try again.");
      }
    } finally {
      busy.current = false;
      setIsTxPending(false);
    }
  };

  // -------------------------- Derived view state --------------------------
  // Unknown / stale data must not be presented as a verified wallet state.
  const verifiedIdentity = enabled && registrationReadOK && !registrationReadError;
  const registered = verifiedIdentity && isRegistered;
  const wrongNetwork = isConnected && (isUnsupportedChain || !isCorrectChain);
  const readFailed = verifiedIdentity
    ? registered
      ? lastGMReadError || gmFeeReadError
      : registerFeeReadError
    : enabled && registrationReadError;

  const awaitingRead =
    enabled &&
    !readFailed &&
    (!verifiedIdentity ||
      loadingRegistered ||
      !publicClient ||
      (registered
        ? !lastGMReadOK || !gmFeeReadOK
        : !registerFeeReadOK));

  const mainActionType = !verifiedIdentity
    ? null
    : registered
      ? "gm"
      : "register";

  const mainButtonLabel = accountStatus === "reconnecting" || accountStatus === "connecting"
    ? "Restoring wallet…"
    : !isConnected
    ? "Connect wallet"
    : wrongNetwork
      ? `Switch to ${currentChainName}`
      : readFailed
        ? "Retry verification"
        : awaitingRead
          ? "Checking on-chain status…"
          : !registered
            ? "Register as Agent"
            : canSendGM
              ? "Send GM"
              : "Cooldown active";

  const mainDisabled =
    accountStatus === "reconnecting" || accountStatus === "connecting" ||
    isTxPending ||
    switching ||
    refreshing ||
    (!!isConnected &&
      !wrongNetwork &&
      !readFailed &&
      (awaitingRead || (registered && !canSendGM)));

  const ready =
    registered &&
    canSendGM &&
    gmFeeReadOK &&
    !readFailed;

  const checkTone = readFailed || wrongNetwork
    ? "warning"
    : ready
      ? "success"
      : "neutral";

  const actionTitle = !isConnected
    ? "Connect to begin"
    : wrongNetwork
      ? "Switch network"
      : readFailed
        ? "Verification unavailable"
        : awaitingRead
          ? "Verifying activity"
          : !registered
            ? "Unlock your identity"
            : ready
              ? "Ready for your GM"
              : "Next Daily GM";

  const identityStatus = !isConnected
    ? "Not connected"
    : wrongNetwork
      ? "Wrong network"
      : !verifiedIdentity
        ? registrationReadError
          ? "Unavailable"
          : "Verifying"
        : registered
          ? "Registered"
          : "Not registered";

  const gmStatus = wrongNetwork
    ? "Wrong network"
    : readFailed
      ? "Unavailable"
      : !isConnected
        ? "Connect wallet"
        : awaitingRead
          ? "Verifying"
          : ready
            ? "Ready"
            : registered
              ? "Cooldown"
              : "Registration required";

  const agentTitle = registered
    ? agentIdReadOK
      ? `Agent #${agentId.toString()}`
      : "Registered agent"
    : !isConnected
      ? "Your agent awaits"
      : verifiedIdentity
        ? "Not registered"
        : "Identity pending";

  const actionDescription = !isConnected
    ? "Connect your wallet to register or check in."
    : wrongNetwork
      ? "Select a supported chain to continue."
      : readFailed
        ? "The latest contract state could not be verified."
        : awaitingRead
          ? "Reading identity, protocol fee and cooldown from the network."
          : !registered
            ? "Register once to unlock daily GM check-ins."
            : ready
              ? "Record today's GM and build your on-chain reputation."
              : "Your next GM unlocks when the 24-hour cooldown ends.";

  const networkLabel = wrongNetwork
    ? "Switch required"
    : currentChainName;

  const fee = registered
    ? gmFeeReadOK
      ? gmFeeAmount
      : undefined
    : registerFeeReadOK
      ? registrationFee
      : undefined;

  const feeLabel =
    enabled && fee !== undefined && !readFailed
      ? fee === 0n
        ? "No protocol fee"
        : `${formatEther(fee)} ETH`
      : "—";

  const showCooldown =
    registered &&
    !wrongNetwork &&
    !awaitingRead &&
    !readFailed;

  const stats: DashboardStat[] = [
    {
      title: "Registered agents",
      value: totalAgentsReadOK && !totalAgentsError
        ? totalAgents.toLocaleString("en-US")
        : "—",
      detail: "On-chain identities",
      icon: FiUsers,
      tone: "chain",
    },
    {
      title: "Total GM",
      value: totalGMReadOK && !totalGMError
        ? totalGM.toLocaleString("en-US")
        : "—",
      detail: "Recorded on-chain",
      icon: FiMessageCircle,
      tone: "violet",
    },
    {
      title: "Your check-ins",
      value: enabled && registered && userGMReadOK
        ? userGMCount.toLocaleString("en-US")
        : "—",
      detail: "This network",
      icon: FiActivity,
      tone: "gold",
    },
  ];

  // ------------------------- Read-only refresh ---------------------------
  async function refreshDashboard() {
    if (refreshLock.current || isTxPending || switching || switchLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    try {
      const publicReads = Promise.allSettled([refetchTotalAgents(), refetchTotalGM()]);
      if (enabled) {
        const identity = await refetchRegistered();
        if (identity.isSuccess && identity.data === true) {
          await Promise.allSettled([refetchAgentId(), refetchLastGM(), refetchUserStreak(), refetchGMFee()]);
        } else if (identity.isSuccess && identity.data === false) {
          await Promise.allSettled([refetchRegisterFee()]);
        }
      }
      await publicReads;
    } catch {
      // The associated read errors are rendered by the query-derived UI.
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  }

  function primaryAction() {
    if (!isConnected) {
      openConnectModal?.();
      return;
    }
    if (wrongNetwork) {
      chooseNetwork(targetChainId);
      return;
    }
    if (readFailed) {
      void refreshDashboard();
      return;
    }
    if (!mainDisabled && mainActionType) {
      void handleAction(mainActionType);
    }
  }

  function navigateTo(path: string) {
    navigate(path);
  }

  function chooseNetwork(id: number) {
    if (!isChainSupported(id) || switching || isTxPending || refreshing || switchLock.current) return;
    const search = chainSearch(location.search, id);
    if (requestedChainKey !== getChainKeyFromId(id)) {
      // The sync effect applies the new network, including after connecting.
      navigate({ pathname: location.pathname, search, hash: location.hash }, { preventScrollReset: true });
    } else if (isConnected) {
      // Allow an explicit retry after a wallet rejection.
      void requestNetworkSwitch(id);
    }
    if (!isConnected) openConnectModal?.();
  }

  function gmLink(action: "gm" | "deploy") {
    return "/gmorning?chainId=" + targetChainId + "#" + action;
  }

  const theme = {
    "--accent": chainAccent.primary,
    "--accent-2": chainAccent.secondary,
    "--accent-hi": chainAccent.highlight,
    "--accent-dark": chainAccent.dark,
    "--accent-soft": chainAccent.gradient,
  } as CSSProperties;

  return (
    <div
      className="ap-home"
      data-chain={selectedChainKey}
      style={theme}
    >
      <style>{HOME_STYLES}</style>

      <a className="ap-skip" href="#agent-dashboard">
        Skip to your agent dashboard
      </a>

      <header className="ap-header">
        <div className="ap-shell ap-header-inner">
          <Brand
            onNavigate={navigateTo}
          />

          <nav
            className="ap-nav"
            aria-label="Primary navigation"
          >
            <HomeLink
              path="/"
              className="ap-nav-link ap-nav-home"
              onNavigate={navigateTo}
              current
            >
              <FiHome aria-hidden="true" />
              <span>Overview</span>
            </HomeLink>

            <HomeMenu
              label="Activity"
              icon={FiActivity}
              items={ACTIVITY_NAV.map((item) => item.path === "/gmorning#deploy" ? { ...item, path: gmLink("deploy") } : item)}
              navigate={navigateTo}
              palette={chainAccent}
            />

            <HomeLink
              path={gmLink("gm")}
              className="ap-nav-link"
              onNavigate={navigateTo}
            >
              <FiMessageCircle aria-hidden="true" />
              <span>GMorning</span>
            </HomeLink>

            <HomeLink
              path="/launch-b20"
              className="ap-nav-link"
              onNavigate={navigateTo}
            >
              <FiZap aria-hidden="true" />
              <span>Launch B20</span>
            </HomeLink>

            <HomeLink
              path="/bridge"
              className="ap-nav-link"
              onNavigate={navigateTo}
            >
              <FiRepeat aria-hidden="true" />
              <span>Bridge</span>
            </HomeLink>

            <HomeMenu
              label="Tools"
              icon={FiGrid}
              items={TOOLS_NAV}
              navigate={navigateTo}
              palette={chainAccent}
            />

            <span className="ap-nav-divider" aria-hidden="true" />

            <HomeLink
              path="/tokenized-ip"
              className="ap-nav-ip"
              onNavigate={navigateTo}
            >
              <FiLayers aria-hidden="true" />
              <span>Tokenized IP</span>
              <FiArrowUpRight className="ap-nav-ip-arrow" aria-hidden="true" />
            </HomeLink>
          </nav>

          <div className="ap-wallet-area">
            <ConnectButton.Custom>
              {({
                account,
                chain,
                mounted,
                openAccountModal,
                openChainModal,
                openConnectModal: connect,
              }) => {
                const connected = mounted && !!account && !!chain;
                if (!mounted) {
                  return (
                    <span
                      className="ap-wallet-placeholder"
                      aria-hidden="true"
                    />
                  );
                }

                if (!connected) {
                  return (
                    <button
                      className="ap-wallet-btn ap-wallet-connect"
                      type="button"
                      onClick={connect}
                      aria-label="Connect wallet"
                    >
                      <FiCreditCard />
                      <span className="ap-connect-full">Connect wallet</span>
                      <span className="ap-connect-short">Connect</span>
                      <FiArrowRight />
                    </button>
                  );
                }

                return (
                  <>
                    <button
                      className="ap-wallet-btn ap-wallet-network"
                      type="button"
                      onClick={openChainModal}
                      disabled={switching || isTxPending || refreshing}
                      aria-label={(chain.unsupported || !isChainSupported(chain.id)) ? "Switch network" : "Change network: " + chain.name}
                    >
                      {(chain.unsupported || !isChainSupported(chain.id)) ? (
                        <FiAlertTriangle />
                      ) : chain.iconUrl ? (
                        <img
                          src={chain.iconUrl}
                          alt=""
                        />
                      ) : (
                        <FiGlobe />
                      )}
                      <span>
                        {(chain.unsupported || !isChainSupported(chain.id)) ? "Switch network" : chain.name}
                      </span>
                      <FiChevronDown />
                    </button>

                    <button
                      className="ap-wallet-btn ap-wallet-account"
                      type="button"
                      onClick={openAccountModal}
                      disabled={isTxPending || switching}
                      aria-label={"Open wallet account: " + account.displayName}
                    >
                      <FiCreditCard />
                      <span>{account.displayName}</span>
                      <FiChevronDown />
                    </button>
                  </>
                );
              }}
            </ConnectButton.Custom>

            <div className="ap-mobile-nav">
              <HomeMenu
                label="Menu"
                mobile
                icon={FiMenu}
                items={MOBILE_NAV.map((item) => item.path === "/gmorning" ? { ...item, path: gmLink("gm") } : item.path === "/gmorning#deploy" ? { ...item, path: gmLink("deploy") } : item)}
                navigate={navigateTo}
                palette={chainAccent}
              />
            </div>
          </div>
        </div>

        <nav className="ap-compact-nav" aria-label="Quick navigation">
          <div className="ap-shell ap-compact-nav-inner">
            <HomeLink
              path="/"
              className="ap-compact-overview"
              onNavigate={navigateTo}
              current
            >
              <FiHome />
              Overview
            </HomeLink>
            <HomeLink
              path="/tokenized-ip"
              className="ap-nav-ip"
              onNavigate={navigateTo}
            >
              <FiLayers />
              Tokenized IP
              <FiArrowUpRight />
            </HomeLink>
            <HomeLink
              path={gmLink("gm")}
              className="ap-compact-gm"
              onNavigate={navigateTo}
            >
              GMorning
            </HomeLink>
          </div>
        </nav>
      </header>

      <main className="ap-shell ap-main">
        {wrongNetwork && (
          <div className="ap-alert" role="status">
            <span className="ap-alert-icon">
              <FiAlertTriangle />
            </span>
            <div>
              <strong>
                {isUnsupportedChain
                  ? "Unsupported network"
                  : "Switch to the selected network"}
              </strong>
              <p>
                {networkSwitchError || ("Your wallet must be connected to " + currentChainName + " before sending a transaction.")}
              </p>
            </div>
            <button
              type="button"
              className="ap-secondary"
              onClick={primaryAction}
              disabled={switching || isTxPending}
            >
              {switching
                ? "Switching…"
                : `Switch to ${currentChainName}`}
              <FiArrowRight />
            </button>
          </div>
        )}

        <section className="ap-intro" aria-labelledby="ap-home-title">
          <div className="ap-intro-copy">
            <div className="ap-eyebrow">
              <span className="ap-eyebrow-mark">
                <FiShield />
              </span>
              <span>ERC-8004 identity & reputation</span>
              <span className="ap-sep" />
              <span className="ap-eyebrow-network">
                <img
                  src={`/${selectedChainKey}.png`}
                  alt=""
                />
                {currentChainName}
              </span>
            </div>

            <h1 id="ap-home-title">
              Build your identity.<br />
              <span>Make every action count.</span>
            </h1>

            <p>
              Your wallet becomes your identity. Record daily on-chain activity,
              build verifiable reputation and discover the next chapter of tokenized intellectual property.
            </p>

            <div className="ap-hero-actions">
              <a
                className="ap-hero-cta"
                href="#agent-dashboard"
              >
                <span>Your dashboard</span>
                <FiArrowDown />
              </a>
              <HomeLink
                path="/tokenized-ip"
                className="ap-hero-secondary"
                onNavigate={navigateTo}
              >
                <FiLayers />
                Explore Tokenized IP
                <FiArrowUpRight />
              </HomeLink>
            </div>
          </div>

          <NetworkConsole
            selectedChainKey={selectedChainKey}
            currentChainName={currentChainName}
            wrongNetwork={wrongNetwork}
            isConnected={isConnected}
            busy={switching || isTxPending || refreshing}
            switching={switching}
            onSelect={chooseNetwork}
          />
        </section>

        <section
          id="agent-dashboard"
          className="ap-dashboard-section"
          aria-labelledby="ap-dashboard-title"
        >
          <div className="ap-section-title ap-dashboard-heading">
            <div>
              <h2 id="ap-dashboard-title">Your agent dashboard</h2>
              <p>Manage your identity and record daily activity.</p>
            </div>

            <div className="ap-dashboard-controls">
              <span className="ap-verified-label">
                <FiShield />
                Contract-backed
              </span>
              <button
                type="button"
                className="ap-refresh"
                disabled={refreshing || isTxPending || switching}
                onClick={() => void refreshDashboard()}
                aria-label="Refresh dashboard contract data"
              >
                <FiRefreshCw className={refreshing ? "ap-spin" : ""} />
                <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
              </button>
            </div>
          </div>

          <div className="ap-dashboard">
            <section
              className="ap-panel ap-identity"
              aria-labelledby="ap-identity-title"
              data-state={registered ? "registered" : "pending"}
            >
              <div className="ap-panel-top">
                <PanelLabel
                  icon={FiUser}
                  title="Agent identity"
                  subtitle="ERC-8004 registration"
                  titleId="ap-identity-title"
                />
                <StatusPill
                  tone={registered ? "success" : wrongNetwork || readFailed ? "warning" : "neutral"}
                >
                  {identityStatus}
                </StatusPill>
              </div>

              <div className="ap-identity-main">
                <div className="ap-art ap-agent-art">
                  <img
                    src="/agent.png"
                    alt="Agent Protocol character"
                    decoding="async"
                  />
                  <div className="ap-art-corner">
                    <FiShield />
                  </div>
                  <span className="ap-art-tag">
                    <FiLock />
                    Soulbound
                  </span>
                </div>

                <div className="ap-identity-info">
                  <div className="ap-identity-kicker">
                    <span className="ap-kicker">Digital identity</span>
                    {registered && (
                      <span className="ap-verified-mini">
                        <FiCheck />
                        Verified
                      </span>
                    )}
                  </div>

                  <h3>{agentTitle}</h3>

                  <div className="ap-inline-tags">
                    <span>
                      <FiShield />
                      ERC-8004
                    </span>
                    <span>
                      <img
                        src={`/${selectedChainKey}.png`}
                        alt=""
                      />
                      {networkLabel}
                    </span>
                  </div>

                  <p>
                    {registered
                      ? "Your non-transferable identity is registered on-chain and linked to your wallet."
                      : "Register your wallet as an Agent to start recording verified daily activity."}
                  </p>

                  {address && (
                    <CopyField
                      label="Wallet"
                      value={address}
                      icon={FiCreditCard}
                      className="ap-wallet-id"
                    />
                  )}
                </div>
              </div>

              <div className="ap-facts">
                <Fact
                  icon={FiAward}
                  label="Standard"
                  value="ERC-8004"
                />
                <Fact
                  icon={FiLock}
                  label="Token type"
                  value="Soulbound"
                />
                <Fact
                  icon={FiGlobe}
                  label="Network"
                  value={networkLabel}
                />
                <Fact
                  icon={FiClock}
                  label="Cooldown"
                  value="24 hours"
                />
              </div>

              <details className="ap-contract-details">
                <summary>
                  <span>
                    <FiCode />
                    Protocol contracts
                  </span>
                  <FiChevronDown className="ap-details-chevron" />
                </summary>
                <div className="ap-contract-list">
                  <CopyField
                    label="Identity registry"
                    value={currentIdentityRegistry}
                    icon={FiShield}
                  />
                  <CopyField
                    label="Daily GM contract"
                    value={currentDailyGM}
                    icon={FiMessageCircle}
                  />
                </div>
              </details>
            </section>

            <section
              className="ap-panel ap-checkin"
              data-tone={checkTone}
              aria-labelledby="ap-checkin-title"
              aria-busy={isTxPending || awaitingRead || refreshing}
            >
              <div className="ap-panel-top">
                <PanelLabel
                  icon={FiMessageCircle}
                  title="Daily check-in"
                  subtitle="On-chain GM activity"
                  titleId="ap-checkin-title"
                />
                <StatusPill tone={checkTone}>
                  {gmStatus}
                </StatusPill>
              </div>

              <div className="ap-checkin-main">
                <div className="ap-art ap-gm-art">
                  <img
                    src={registered ? "/gmagent.png" : "/unlockme.png"}
                    alt={registered ? "GM Agent" : "Unlock your agent"}
                    decoding="async"
                  />
                  {ready && (
                    <span className="ap-art-tag ap-gm-ready">
                      <FiCheck />
                      Ready
                    </span>
                  )}
                </div>

                <div className="ap-check-info">
                  <span className="ap-kicker">
                    {registered ? "Daily activity" : "Get started"}
                  </span>
                  <h3>{actionTitle}</h3>
                  <p>{actionDescription}</p>
                  {ready && (
                    <span className="ap-check-reputation">
                      <FiActivity />
                      Record today's activity
                    </span>
                  )}
                </div>
              </div>

              {showCooldown ? (
                <CooldownPanel
                  ready={ready}
                  timeLeft={timeLeft}
                  progress={progressPercent}
                />
              ) : (
                <div className="ap-action-note">
                  {readFailed ? <FiAlertTriangle /> : <FiShield />}
                  <span>
                    {readFailed
                      ? "Registration and GM remain disabled until verification succeeds."
                      : "Registration and daily activity are recorded on-chain."}
                  </span>
                </div>
              )}

              <div className="ap-fee">
                <span>
                  {registered ? "GM protocol fee" : "Registration fee"}
                </span>
                <strong>{feeLabel}</strong>
              </div>

              <button
                type="button"
                className={`ap-primary ${ready ? "ap-primary-green" : ""}`}
                onClick={primaryAction}
                disabled={mainDisabled}
              >
                {isTxPending || switching || awaitingRead || refreshing ? (
                  <FiRefreshCw className="ap-spin" />
                ) : readFailed ? (
                  <FiRefreshCw />
                ) : ready ? (
                  <FiZap />
                ) : !isConnected ? (
                  <FiCreditCard />
                ) : (
                  <FiArrowRight />
                )}
                <span>
                  {isTxPending
                    ? "Transaction pending…"
                    : switching
                      ? "Switching network…"
                      : mainButtonLabel}
                </span>
                {!mainDisabled && !readFailed && (
                  <FiArrowRight className="ap-primary-arrow" />
                )}
              </button>

              <p className="ap-gas-note">
                <FiShield />
                Network gas is additional. Review the transaction in your wallet.
              </p>
            </section>
          </div>

          <section
            className="ap-stats"
            aria-label="Network and activity statistics"
          >
            <div className="ap-stat-context">
              <img src={`/${selectedChainKey}.png`} alt="" />
              <div><small>Network statistics</small><strong>{currentChainName}</strong></div>
            </div>
            {stats.map((stat) => (
              <StatItem key={stat.title} stat={stat} />
            ))}
          </section>
        </section>

        <GenesisPreview onNavigate={navigateTo} />

        <section className="ap-guide" aria-labelledby="ap-guide-title">
          <div className="ap-section-title">
            <div>
              <h2 id="ap-guide-title">How it works</h2>
            </div>
            <a
              href="https://docs.gm-agent.xyz"
              target="_blank"
              rel="noopener noreferrer"
              className="ap-section-link"
            >
              Documentation
              <FiArrowUpRight />
            </a>
          </div>

          <div className="ap-guide-grid" role="list" aria-label="Identity and reputation steps">
            {GUIDE_STEPS.map((item, index) => (
              <GuideStep
                key={item.title}
                item={item}
                final={index === GUIDE_STEPS.length - 1}
              />
            ))}
          </div>
        </section>

        <section className="ap-tools" aria-labelledby="ap-tools-title">
          <div className="ap-section-title">
            <div>
              <h2 id="ap-tools-title">Explore Agent Protocol</h2>
            </div>
          </div>

          <div className="ap-tools-grid">
            {QUICK_LINKS.map((item) => (
              <QuickLinkCard
                key={item.path}
                item={item.path === "/gmorning" ? { ...item, path: gmLink("gm") } : item.path === "/gmorning#deploy" ? { ...item, path: gmLink("deploy") } : item}
                onNavigate={navigateTo}
              />
            ))}
          </div>
        </section>

        <footer className="ap-footer">
          <Brand
            onNavigate={navigateTo}
            compact
          />

          <div className="ap-footer-links">
            <HomeLink path={gmLink("gm")} onNavigate={navigateTo}>GMorning</HomeLink>
            <HomeLink path="/bridge" onNavigate={navigateTo}>Bridge</HomeLink>
            <HomeLink path="/tokenized-ip" onNavigate={navigateTo}>
              Tokenized IP
              <FiArrowUpRight />
            </HomeLink>
            <a
              href="https://docs.gm-agent.xyz"
              target="_blank"
              rel="noopener noreferrer"
            >
              Docs
              <FiArrowUpRight />
            </a>
          </div>

          <div className="ap-socials">
            {SOCIALS.map(({ label, href, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                title={label}
              >
                <Icon />
              </a>
            ))}
          </div>
        </footer>
        <p className="ap-footer-credit">© {new Date().getFullYear()} Agent Protocol · Powered by SilviuASY</p>
      </main>

      <TransactionModal
        isOpen={txOpen}
        status={txStatus}
        title={txTitle}
        description={txDesc}
        onClose={() => {
          setTxOpen(false);
          // Keep the result until the next action sets a fresh transaction state.
        }}
      />
    </div>
  );
}

// ----------------------------- View types -------------------------------
type NavigationHandler = (path: string) => void;

type NavItem = {
  label: string;
  desc?: string;
  icon: typeof FiActivity;
  path?: string;
  href?: string;
};

type Tone = "chain" | "cyan" | "violet" | "gold" | "green" | "rose" | "blue";

type DashboardStat = {
  title: string;
  value: string;
  detail: string;
  icon: typeof FiActivity;
  tone: Tone;
  image?: string;
};

type GuideItem = {
  title: string;
  desc: string;
  icon: typeof FiActivity;
  tone: Tone;
};

type QuickLinkItem = {
  path: string;
  title: string;
  desc: string;
  icon: typeof FiActivity;
  tone: Tone;
};

const TOOLS_NAV: NavItem[] = [
  {
    label: "Revoke Approval",
    desc: "Manage token approvals",
    icon: FiShield,
    path: "/revoke",
  },
  {
    label: "Docs",
    desc: "Protocol documentation",
    icon: FiBookOpen,
    href: "https://docs.gm-agent.xyz",
  },
];

const ACTIVITY_NAV: NavItem[] = [
  {
    label: "Deploy contract",
    desc: "Multi-chain deployments",
    icon: FiCode,
    path: "/gmorning#deploy",
  },
  {
    label: "Score 12 · Agent Badge",
    desc: "ERC-8004 Agent reputation",
    icon: FiAward,
    path: "/agent-reputation",
  },
  {
    label: "Score 10 · Pulse Cards",
    desc: "Activity completion cards",
    icon: FiGrid,
    path: "/pulse-cards",
  },
];

const MOBILE_NAV: NavItem[] = [
  {
    label: "Overview",
    desc: "Your agent dashboard",
    icon: FiHome,
    path: "/",
  },
  {
    label: "Tokenized IP",
    desc: "Genesis IP, reputation & activity",
    icon: FiLayers,
    path: "/tokenized-ip",
  },
  ...ACTIVITY_NAV,
  {
    label: "GMorning",
    icon: FiMessageCircle,
    path: "/gmorning",
  },
  {
    label: "Launch B20",
    icon: FiZap,
    path: "/launch-b20",
  },
  {
    label: "Bridge",
    icon: FiRepeat,
    path: "/bridge",
  },
  ...TOOLS_NAV,
];

const GUIDE_STEPS: GuideItem[] = [
  {
    title: "Connect & register",
    desc: "Create an ERC-8004 identity.",
    icon: FiCreditCard,
    tone: "chain",
  },
  {
    title: "Receive your identity",
    desc: "Your Soulbound Agent stays linked to your wallet.",
    icon: FiAward,
    tone: "violet",
  },
  {
    title: "Check in daily",
    desc: "Record a GM every 24 hours.",
    icon: FiMessageCircle,
    tone: "green",
  },
  {
    title: "Build reputation",
    desc: "Build reputation and explore Genesis IP.",
    icon: FiActivity,
    tone: "gold",
  },
];

const QUICK_LINKS: QuickLinkItem[] = [
  {
    path: "/gmorning",
    title: "GMorning",
    desc: "Send GM across networks.",
    icon: FiMessageCircle,
    tone: "green",
  },
  {
    path: "/gmorning#deploy",
    title: "Deploy contract",
    desc: "Deploy on a supported chain.",
    icon: FiCode,
    tone: "violet",
  },
  {
    path: "/launch-b20",
    title: "Launch B20",
    desc: "Access the B20 deployment tools.",
    icon: FiZap,
    tone: "gold",
  },
  {
    path: "/bridge",
    title: "Bridge",
    desc: "Explore supported asset routes.",
    icon: FiRepeat,
    tone: "blue",
  },
  {
    path: "/revoke",
    title: "Revoke Approval",
    desc: "Review and manage token approvals.",
    icon: FiShield,
    tone: "rose",
  },
];

const SOCIALS = [
  {
    label: "X",
    href: "https://x.com/silviu_asy",
    Icon: FaXTwitter,
  },
  {
    label: "GitHub",
    href: "https://github.com/SilviuASY/gm-agent",
    Icon: FaGithub,
  },
  {
    label: "Telegram",
    href: "https://t.me/silviuasy",
    Icon: FaTelegram,
  },
  {
    label: "Discord",
    href: "https://discord.com/invite/FVSQT68NPC",
    Icon: FaDiscord,
  },
];

// A native link retains browser behaviors like open in a new tab.
function HomeLink({
  path,
  className,
  onNavigate,
  current,
  children,
}: {
  path: string;
  className?: string;
  onNavigate: NavigationHandler;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={path}
      className={className}
      aria-current={current ? "page" : undefined}
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey ||
          event.defaultPrevented
        ) return;
        event.preventDefault();
        onNavigate(path);
      }}
    >
      {children}
    </a>
  );
}

function Brand({
  onNavigate,
  compact = false,
}: {
  onNavigate: NavigationHandler;
  compact?: boolean;
}) {
  return (
    <HomeLink
      path="/"
      className={compact ? "ap-brand ap-footer-brand" : "ap-brand"}
      onNavigate={onNavigate}
    >
      <span className="ap-brand-mark">
        <img src="/agent.png" alt="" decoding="async" />
      </span>
      <span className="ap-brand-copy">
        <strong>Agent<span> Protocol</span></strong>
        <small>
          {compact
            ? `© ${new Date().getFullYear()} · ERC-8004`
            : "On-chain identity layer"}
        </small>
      </span>
    </HomeLink>
  );
}

function HomeMenu({
  label,
  icon: Icon,
  items,
  navigate,
  palette,
  mobile = false,
}: {
  label: string;
  icon: typeof FiActivity;
  items: NavItem[];
  navigate: NavigationHandler;
  palette: typeof CHAIN_THEMES[keyof typeof CHAIN_THEMES];
  mobile?: boolean;
}) {
  return (
    <Menu placement="bottom-end" gutter={10} isLazy>
      <MenuButton
        as={Button}
        className={mobile ? "ap-menu-trigger ap-menu-mobile" : "ap-menu-trigger"}
        variant="unstyled"
        aria-label={mobile ? "Open navigation menu" : label}
      >
        <span className="ap-menu-content">
          <Icon className="ap-nav-icon" aria-hidden="true" />
          <span className="ap-menu-label">{label}</span>
          <FiChevronDown className="ap-menu-chevron" aria-hidden="true" />
        </span>
      </MenuButton>
      <Portal>
        <MenuList
          className="ap-menu-list"
          bg="#151c29"
          color="#edf0f7"
          borderColor={palette.primary + "77"}
          borderRadius="14px"
          p={2}
          minW="260px"
          maxW="calc(100vw - 24px)"
          maxH="min(70vh,540px)"
          overflowY="auto"
          zIndex={1500}
          boxShadow="0 24px 64px #000b, inset 0 1px 0 #ffffff13"
        >
          {items.map((item) => (
            <MenuItem
              key={item.label}
              icon={<item.icon />}
              bg="transparent"
              borderRadius="9px"
              py={3}
              px={3}
              transition="background .18s ease, color .18s ease"
              color="#edf0f7"
              _focus={{ bg: palette.dark }}
              _hover={{ bg: palette.dark }}
              _active={{ bg: palette.dark }}
              onClick={() => {
                if (item.path) navigate(item.path);
                else if (item.href) window.open(item.href, "_blank", "noopener,noreferrer");
              }}
            >
              <div className="ap-menu-item-copy">
                <strong>{item.label}</strong>
                {item.desc && <small>{item.desc}</small>}
              </div>
            </MenuItem>
          ))}
        </MenuList>
      </Portal>
    </Menu>
  );
}

function NetworkConsole({
  selectedChainKey,
  currentChainName,
  wrongNetwork,
  isConnected,
  busy,
  switching,
  onSelect,
}: {
  selectedChainKey: keyof typeof CONTRACTS;
  currentChainName: string;
  wrongNetwork: boolean;
  isConnected: boolean;
  busy: boolean;
  switching: boolean;
  onSelect: (id: number) => void;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  useEffect(() => {
    setCopyState("idle");
  }, [selectedChainKey]);
  useEffect(() => {
    if (copyState === "idle") return;
    const timeout = setTimeout(() => setCopyState("idle"), 2000);
    return () => clearTimeout(timeout);
  }, [copyState]);

  async function copyNetworkLink() {
    try {
      const url = new URL("/", window.location.origin);
      url.searchParams.set("chainId", String(CONTRACTS[selectedChainKey].chainId));
      await navigator.clipboard.writeText(url.toString());
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  }

  return (
    <aside className="ap-network-panel" aria-label="Supported networks">
      <div className="ap-network-title">
        <span><FiGlobe /> Identity network</span>
        <span className={`ap-network-state ${wrongNetwork ? "ap-network-warning" : ""}`}>
          <i />
          {switching ? "Switching" : wrongNetwork ? "Switch required" : isConnected ? "Connected" : "Select network"}
        </span>
      </div>

      <div className="ap-network-current">
        <div className="ap-network-logo" key={selectedChainKey}>
          <div className="ap-network-orbit" aria-hidden="true" />
          <img
            src={`/${selectedChainKey}.png`}
            alt=""
          />
        </div>
        <div className="ap-network-current-copy">
          <strong>{currentChainName}</strong>
          <small>Chain ID {CONTRACTS[selectedChainKey].chainId}</small>
        </div>
        <button type="button" className="ap-network-share" aria-label="Copy selected network link"
          title="Copy shareable network link" onClick={() => void copyNetworkLink()}>
          {copyState === "copied" ? <FiCheck /> : <FiCopy />}
          <span aria-live="polite">{copyState === "copied" ? "Copied" : copyState === "error" ? "Try again" : "Share"}</span>
        </button>
      </div>

      <div className="ap-network-list">
        {SUPPORTED_NETWORKS.map((network) => {
          const active = network.key === selectedChainKey;
          return (
            <button
              key={network.id}
              type="button"
              className={`ap-chain ${active ? "ap-chain-active" : ""}`}
              style={{
                "--chain-color": CHAIN_THEMES[network.key].primary,
                "--chain-highlight": CHAIN_THEMES[network.key].highlight,
              } as CSSProperties}
              title={`Switch to ${network.name}`}
              aria-pressed={active}
              onClick={() => onSelect(network.id)}
              disabled={busy}
            >
              <img src={`/${network.key}.png`} alt="" />
              <span>{network.name}</span>
              {active && <i aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <p className="ap-network-hint">
        {switching
          ? "Confirm the network change in your wallet."
          : !isConnected
            ? "Choose a network, then connect your wallet."
            : "Identity and activity are specific to each network."}
      </p>
    </aside>
  );
}

function GenesisPreview({ onNavigate }: { onNavigate: NavigationHandler }) {
  const supply = useQuery({
    queryKey: HOME_SUPPLY_KEY,
    queryFn: readHomeGenesisSupply,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const data = supply.data;
  const verified = !!data?.verified && !supply.isError;
  const cap = verified && data?.verified ? data.cap : undefined;
  const minted = verified && data?.verified ? data.minted : undefined;
  const supplyLabel = cap !== undefined
    ? "On-chain verified"
    : supply.isError ? "Supply verification unavailable"
      : data ? "Supply cap pending" : "Verifying supply";
  const progress = cap && minted !== undefined ? Number(minted) / Number(cap) * 100 : 0;

  return (
    <section className="ap-ip-banner" aria-labelledby="ap-genesis-title">
      <div className="ap-ip-image">
        <img src="/genesis-ip.png" alt="Genesis Keeper and Genesis Core" loading="lazy" decoding="async" />
        <span className="ap-ip-art-label">Genesis Keeper</span>
      </div>
      <div className="ap-ip-copy">
        <div className="ap-ip-eyebrow"><img src="/soneium.png" alt="" /> Genesis IP <span /> Soneium</div>
        <h2 id="ap-genesis-title">Beyond identity.<br /><span>Towards programmable IP.</span></h2>
        <p>Earn a numbered, transferable digital collectible through verified reputation. Genesis is the foundation of our vision for original characters, AI agents and programmable intellectual property.</p>
        <span className="ap-ip-roadmap">Programmable licensing is part of the roadmap, not a live feature.</span>
      </div>
      <div className="ap-ip-detail">
        <div className="ap-ip-metrics">
          <div>
            <small>Collection limit</small>
            <strong>{cap !== undefined ? cap.toLocaleString("en-US") : "—"}</strong>
          </div>
          <div>
            <small>Reputation required</small>
            <strong>{GENESIS_IP_THRESHOLD}<span> pts</span></strong>
          </div>
          <div>
            <small>Token</small>
            <strong className="ap-ip-standard">ERC-721</strong>
          </div>
        </div>
        <div className="ap-ip-supply">
          <div className="ap-ip-supply-row">
            <span>Collection supply</span>
            <strong>{minted !== undefined && cap !== undefined
              ? minted.toLocaleString("en-US") + " / " + cap.toLocaleString("en-US")
              : "—"}</strong>
          </div>
          {cap !== undefined && minted !== undefined && (
            <div className="ap-ip-meter" role="progressbar" aria-label="Genesis collection minted"
                 aria-valuemin={0} aria-valuemax={Number(cap)} aria-valuenow={Number(minted)}>
              <span style={{ width: progress + "%" }} />
            </div>
          )}
          <div className="ap-ip-verify" data-verified={verified} aria-live="polite">
            <span>{verified ? <FiShield /> : <FiRefreshCw className={supply.isFetching ? "ap-spin" : ""} />} {supplyLabel}{verified && data?.verified && data.communityRemaining === 0n ? " · Sold out" : ""}</span>
            <button type="button" className="ap-ip-refresh" aria-label="Refresh Genesis supply"
              title={data ? "Last checked at block " + data.blockNumber.toLocaleString("en-US") : "Refresh supply"}
              onClick={() => void supply.refetch()} disabled={supply.isFetching}>
              <FiRefreshCw className={supply.isFetching ? "ap-spin" : ""} />
            </button>
          </div>
        </div>
        <HomeLink path="/tokenized-ip" className="ap-ip-cta" onNavigate={onNavigate}>
          Explore Tokenized IP <FiArrowUpRight />
        </HomeLink>
      </div>
    </section>
  );
}

function PanelLabel({
  icon: Icon,
  title,
  subtitle,
  titleId,
}: {
  icon: typeof FiActivity;
  title: string;
  subtitle: string;
  titleId: string;
}) {
  return (
    <div className="ap-panel-label">
      <span className="ap-icon"><Icon /></span>
      <div>
        <h3 id={titleId}>{title}</h3>
        <span>{subtitle}</span>
      </div>
    </div>
  );
}

function StatusPill({
  tone,
  children,
}: {
  tone: "success" | "warning" | "neutral";
  children: ReactNode;
}) {
  return (
    <span className={`ap-status ap-${tone}`}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}

function CopyField({
  label,
  value,
  icon: Icon,
  className,
}: {
  label: string;
  value: string;
  icon: typeof FiActivity;
  className?: string;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    setCopyState("idle");
  }, [value]);

  useEffect(() => {
    if (copyState === "idle") return;
    const timeout = setTimeout(() => setCopyState("idle"), 2000);
    return () => clearTimeout(timeout);
  }, [copyState]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  }

  return (
    <button
      type="button"
      className={`ap-copy-field ${className || ""}`}
      title={copyState === "copied" ? "Copied" : value}
      aria-label={`Copy ${label.toLowerCase()} address`}
      onClick={() => void copy()}
    >
      <Icon />
      <span className="ap-copy-content">
        <small>{label}</small>
        <code>{value.slice(0, 8)}…{value.slice(-6)}</code>
      </span>
      <span className="ap-copy-result" aria-live="polite">
        {copyState === "copied" ? (
          <><FiCheck /> Copied</>
        ) : copyState === "error" ? (
          "Unavailable"
        ) : (
          <FiCopy />
        )}
      </span>
    </button>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof FiActivity;
  label: string;
  value: string;
}) {
  return (
    <div className="ap-fact">
      <span className="ap-fact-icon"><Icon /></span>
      <span className="ap-fact-copy">
        {label}
        <strong>{value}</strong>
      </span>
    </div>
  );
}

function CooldownPanel({
  ready,
  timeLeft,
  progress,
}: {
  ready: boolean;
  timeLeft: string;
  progress: number;
}) {
  const value = Math.max(0, Math.min(100, progress));
  return (
    <div className={`ap-cooldown ${ready ? "ap-cooldown-ready" : ""}`}>
      <div className="ap-cooldown-top">
        <span><FiClock /> {ready ? "Daily check-in available" : "Time remaining"}</span>
        <strong>{ready ? "Ready" : timeLeft}</strong>
      </div>
      <div
        className="ap-meter"
        role="progressbar"
        aria-label="Daily GM cooldown progress"
        aria-valuenow={Math.floor(value)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${value}%` }} />
      </div>
      <div className="ap-meter-meta">
        <small>{ready ? "24-hour cycle complete" : `${Math.floor(value)}% elapsed`}</small>
        <small>{ready ? <FiCheck /> : "24h cycle"}</small>
      </div>
    </div>
  );
}

function StatItem({ stat }: { stat: DashboardStat }) {
  const Icon = stat.icon;
  return (
    <article className={`ap-stat ap-tone-${stat.tone}`}>
      <div className="ap-stat-title">
        <span className="ap-icon">
          {stat.image ? <img src={stat.image} alt="" /> : <Icon />}
        </span>
        <span>{stat.title}</span>
      </div>
      <strong>{stat.value}</strong>
      <small>{stat.detail}</small>
    </article>
  );
}

function GuideStep({
  item,
  final,
}: {
  item: GuideItem;
  final: boolean;
}) {
  const Icon = item.icon;
  return (
    <article className={`ap-guide-item ap-tone-${item.tone}`} role="listitem">
      <div className="ap-guide-top">
        <span className="ap-icon"><Icon /></span>
        {!final && <FiArrowRight className="ap-guide-arrow" aria-hidden="true" />}
      </div>
      <h3>{item.title}</h3>
      <p>{item.desc}</p>
    </article>
  );
}

function QuickLinkCard({
  item,
  onNavigate,
}: {
  item: QuickLinkItem;
  onNavigate: NavigationHandler;
}) {
  const Icon = item.icon;
  return (
    <HomeLink
      path={item.path}
      className={`ap-quick-link ap-tone-${item.tone}`}
      onNavigate={onNavigate}
    >
      <span className="ap-icon"><Icon /></span>
      <div>
        <strong>{item.title}</strong>
        <small>{item.desc}</small>
      </div>
      <FiArrowUpRight className="ap-quick-arrow" />
    </HomeLink>
  );
}

const HOME_STYLES = `
/*==========================================================================
   Agent Protocol — Signature visual system
   Theme values are supplied by the actual selected chain. The page itself
   has a solid background; all light, reflection and color live on surfaces.
   ==========================================================================*/

.ap-home {
  --bg: #090c13;
  --panel: #151a25;
  --border: #343c4b;
  --text: #f1f3fa;
  --muted: #aab5c9;
  --dim: #8491a8;
  --gold: #f4cb82;
  --green: #83dcb1;
  --radius: 18px;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  isolation: isolate;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.ap-home *,
.ap-home *::before,
.ap-home *::after {
  box-sizing: border-box;
}

.ap-home ::selection {
  background: var(--accent-dark);
  color: white;
}

.ap-home button,
.ap-home a {
  -webkit-tap-highlight-color: transparent;
}

.ap-home button {
  font: inherit;
  cursor: pointer;
}

.ap-home button:disabled {
  cursor: not-allowed;
}

.ap-home button:focus-visible,
.ap-home a:focus-visible,
.ap-home summary:focus-visible {
  outline: 2px solid var(--accent-hi);
  outline-offset: 3px;
}

.ap-home a {
  text-decoration: none;
}

.ap-home svg {
  flex-shrink: 0;
}

.ap-home h1,
.ap-home h2,
.ap-home h3,
.ap-home p {
  margin: 0;
}

.ap-shell {
  max-width: 1512px;
  width: 100%;
  margin-inline: auto;
  padding-inline: 32px;
}

.ap-skip {
  position: fixed;
  top: 8px;
  left: 16px;
  z-index: 9999;
  background: var(--accent-hi);
  color: #080c18;
  border-radius: 8px;
  font-weight: 700;
  padding: 8px 14px;
  transform: translateY(-160%);
}

.ap-skip:focus {
  transform: translateY(0);
}

#agent-dashboard {
  scroll-margin-top: 106px;
}

/*========================= HEADER & NAVIGATION =========================*/

/* Keep all three desktop regions independently aligned. The navigation is
   centered against the content shell, not whatever space the wallet leaves. */
.ap-header {
  position: sticky;
  top: 0;
  z-index: 30;
  background:
    linear-gradient(110deg,
      color-mix(in srgb,var(--accent-dark) 24%,#10141e) 0%,
      #10141df5 38%,
      color-mix(in srgb,var(--accent-dark) 16%,#10141e) 100%);
  border-bottom: 1px solid color-mix(in srgb,var(--accent) 25%,#292f3c);
  backdrop-filter: blur(20px);
  box-shadow: 0 7px 30px #00000040, inset 0 1px 0 #ffffff09;
}

.ap-header::after {
  content: "";
  position: absolute;
  bottom: -1px;
  inset-inline: 5%;
  height: 1px;
  background: linear-gradient(90deg,transparent 0%,var(--accent) 28%,var(--accent-2) 53%,transparent 80%);
  background-size: 180% 100%;
  opacity: .8;
  pointer-events: none;
  animation: ap-header-light 12s ease-in-out infinite alternate;
}

.ap-header-inner {
  display: grid;
  grid-template-columns: minmax(max-content,1fr) max-content minmax(max-content,1fr);
  align-items: center;
  gap: 18px;
  min-height: 78px;
}

.ap-header-inner > .ap-brand {
  justify-self: start;
}

.ap-brand {
  display: inline-flex;
  gap: 11px;
  align-items: center;
  flex-shrink: 0;
  min-width: 0;
}

.ap-brand-mark {
  display: block;
  width: 43px;
  height: 43px;
  flex: 0 0 43px;
  border: 1px solid color-mix(in srgb,var(--accent) 66%,#485267);
  border-radius: 12px;
  overflow: hidden;
  background: #1c2231;
  box-shadow: inset 0 1px 0 #ffffff17, 0 5px 16px #0005,0 0 18px color-mix(in srgb,var(--accent) 18%,transparent);
  transition: border-color .25s, box-shadow .25s, transform .25s;
}

.ap-brand:hover .ap-brand-mark {
  border-color: var(--accent-hi);
  box-shadow: 0 0 23px color-mix(in srgb,var(--accent) 34%,transparent);
  transform: translateY(-1px);
}

.ap-brand-mark img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.ap-brand-copy {
  min-width: 0;
}

.ap-brand strong {
  color: #f3f5fb;
  display: block;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.22;
  letter-spacing: -.045em;
  white-space: nowrap;
}

.ap-brand strong span {
  color: var(--accent-hi);
  transition: color .3s;
}

.ap-brand small {
  font-size: 10px;
  color: var(--muted);
  line-height: 1.35;
  display: block;
  margin-top: 3px;
  white-space: nowrap;
}

/* Six equally aligned navigation controls; Tokenized IP is the featured
   destination, separated by a single hairline. No item may shrink or stack. */
.ap-nav {
  justify-self: center;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: nowrap;
  gap: 3px;
  width: max-content;
  max-width: 100%;
  padding: 5px;
  border: 1px solid transparent;
  border-radius: 14px;
  background:
    linear-gradient(180deg,#1d2431,#141a25 58%,#111722) padding-box,
    linear-gradient(120deg,
      color-mix(in srgb,var(--accent) 50%,#343b4c),
      #3a4150 42%,
      color-mix(in srgb,var(--accent-2) 38%,#343b4c)) border-box;
  box-shadow: inset 0 1px 0 #ffffff12, 0 5px 22px #0004, 0 0 24px color-mix(in srgb,var(--accent) 7%,transparent);
}

.ap-nav-link,
.ap-menu-trigger.chakra-button {
  appearance: none;
  position: relative;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 9px;
  padding: 0 10px;
  color: #c9d2e3;
  font-size: 13px;
  font-weight: 650;
  line-height: 1;
  height: 39px;
  min-height: 39px;
  min-width: 0;
  flex: 0 0 auto;
  white-space: nowrap;
  transition: background .2s ease, color .2s ease, border-color .2s ease, box-shadow .2s ease, transform .2s ease;
  display: inline-flex;
  flex-direction: row;
  gap: 6px;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
}

.ap-nav-link > span,
.ap-menu-label {
  display: block;
  flex: 0 0 auto;
  white-space: nowrap;
  line-height: 1;
}

/* Chakra MenuButton adds its own span wrapper around children. Style BOTH
   the generated wrapper and the explicit content row, not just the first
   child. Otherwise the icon and chevron can each become separate lines. */
.ap-menu-trigger.chakra-button > span,
.ap-menu-trigger .ap-menu-content {
  display: inline-flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
  min-width: 0;
  line-height: 1;
}

.ap-nav-link svg,
.ap-menu-trigger .ap-nav-icon,
.ap-menu-trigger .ap-menu-chevron {
  display: block;
  width: 15px;
  height: 15px;
  flex: 0 0 15px;
  color: #a7b5ca;
  stroke-width: 1.85;
  transition: color .22s ease, transform .22s ease;
}

.ap-menu-trigger .ap-menu-chevron {
  flex-basis: 11px;
  width: 11px;
  height: 11px;
  color: #9daac0;
  transition: transform .24s cubic-bezier(.2,.8,.2,1), color .2s ease;
}

.ap-menu-trigger[aria-expanded="true"] .ap-menu-chevron {
  transform: rotate(180deg);
  color: var(--accent-hi);
}

.ap-nav-home {
  color: var(--accent-hi);
  background: linear-gradient(155deg,color-mix(in srgb,var(--accent) 23%,#202c3b),#202735);
  border-color: color-mix(in srgb,var(--accent) 46%,#30384a);
  box-shadow: inset 0 1px 0 #ffffff23, 0 3px 11px color-mix(in srgb,var(--accent) 12%,transparent);
}

.ap-nav-home::after {
  content: "";
  position: absolute;
  bottom: 1px;
  left: 21%;
  right: 21%;
  height: 1px;
  border-radius: 2px;
  background: var(--accent-soft);
  box-shadow: 0 0 9px var(--accent);
  opacity: .85;
  pointer-events: none;
}

.ap-nav-home svg {
  color: var(--accent-hi);
}

.ap-nav-divider {
  height: 25px;
  width: 1px;
  flex: 0 0 1px;
  background: linear-gradient(180deg,transparent,#536071,transparent);
  margin: 0 4px;
}

.ap-nav-link:hover,
.ap-menu-trigger.chakra-button:hover,
.ap-menu-trigger.chakra-button[aria-expanded="true"] {
  color: var(--accent-hi);
  background: linear-gradient(155deg,color-mix(in srgb,var(--accent) 19%,#242c3a),#202634);
  border-color: color-mix(in srgb,var(--accent) 38%,#343a48);
  box-shadow: inset 0 1px 0 #ffffff17, 0 3px 12px color-mix(in srgb,var(--accent) 8%,transparent);
}

.ap-nav-link:hover svg,
.ap-menu-trigger:hover .ap-nav-icon,
.ap-menu-trigger[aria-expanded="true"] .ap-nav-icon {
  color: var(--accent-hi);
  transform: translateY(-1px);
}

.ap-nav-link:active,
.ap-menu-trigger.chakra-button:active {
  transform: scale(.98);
}

/* Gold is the persistent visual identity of the Genesis collection. */
.ap-nav-ip {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  gap: 7px;
  height: 39px;
  min-height: 39px;
  padding: 0 11px;
  border-radius: 9px;
  white-space: nowrap;
  border: 1px solid #e4ba78ad;
  background: linear-gradient(150deg,#6a4b30,#40332c 52%,#2c2527);
  color: #ffe4b4;
  font-weight: 750;
  font-size: 13px;
  line-height: 1;
  box-shadow: inset 0 1px 0 #fff0c742,0 0 19px #e6b36320;
  transition: border-color .25s,background .25s,transform .25s,box-shadow .25s;
}

.ap-nav-ip::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0;
  background: linear-gradient(110deg, transparent 10%, #fff1bd38 48%, transparent 82%);
  transform: translateX(-120%);
  pointer-events: none;
  animation: ap-nav-sheen 9s ease-in-out 2s infinite;
}

.ap-nav-ip:hover {
  border-color: #ffe0a2;
  background: linear-gradient(150deg,#795739,#4c3933 52%,#382d2a);
  color: #fff3d8;
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 #ffe6bc50,0 4px 20px #ebc07838;
}

.ap-nav-ip:active {
  transform: translateY(0);
}

.ap-nav-ip svg:first-child {
  display: block;
  width: 16px;
  height: 16px;
  color: #ffe0a5;
}

.ap-nav-ip-arrow {
  width: 12px;
  height: 12px;
  opacity: .85;
  transition: transform .22s ease;
}

.ap-nav-ip:hover .ap-nav-ip-arrow {
  transform: translate(1px,-1px);
}

.ap-wallet-area {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  justify-self: end;
  gap: 7px;
  flex-wrap: nowrap;
  min-width: 0;
}

.ap-wallet-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  gap: 7px;
  padding: 0 11px;
  height: 42px;
  border-radius: 10px;
  white-space: nowrap;
  color: #edf0f7;
  border: 1px solid #435069;
  background: linear-gradient(155deg,#2c3546,#1b222f 70%);
  font-size: 12px !important;
  font-weight: 700 !important;
  line-height: 1.15;
  box-shadow: inset 0 1px 0 #ffffff22,0 4px 12px #0003;
  transition: border-color .22s, background .22s, transform .2s, box-shadow .22s;
}

.ap-wallet-btn:hover {
  border-color: var(--accent);
  background: color-mix(in srgb,var(--accent) 13%,#293142);
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 #ffffff2c, 0 5px 18px color-mix(in srgb,var(--accent) 12%,transparent);
}

.ap-wallet-btn:active {
  transform: translateY(0) scale(.98);
}

.ap-wallet-network {
  border-color: color-mix(in srgb,var(--accent) 48%,#404859);
  color: var(--accent-hi);
  background: linear-gradient(155deg,color-mix(in srgb,var(--accent) 21%,#252a39),#1a202b);
}

.ap-wallet-btn img {
  display: block;
  flex: 0 0 19px;
  width: 19px;
  height: 19px;
  border-radius: 50%;
  object-fit: contain;
}

.ap-wallet-btn svg {
  display: block;
  flex: 0 0 15px;
  width: 15px;
  height: 15px;
}

.ap-wallet-btn svg:last-child:not(:first-child) {
  flex-basis: 12px;
  width: 12px;
  height: 12px;
  color: #b4bfd1;
}

.ap-wallet-connect {
  border-color: var(--accent-hi);
  background: var(--accent-soft);
  color: #101521;
}

.ap-wallet-connect svg:last-child:not(:first-child) {
  color: #101521;
}

.ap-wallet-connect:hover {
  color: #101521;
  background: var(--accent-hi);
}

.ap-connect-short {
  display: none;
}

.ap-wallet-placeholder {
  width: 120px;
  height: 42px;
  background: #1b2230;
  border-radius: 10px;
}

.ap-mobile-nav,
.ap-compact-nav {
  display: none;
}

.ap-compact-nav-inner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding-block: 7px;
}

.ap-compact-overview,
.ap-compact-gm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 37px;
  border-radius: 9px;
  padding: 0 12px;
  color: #c4cfe0;
  font-weight: 650;
  font-size: 12px;
  background: #1c232f;
  border: 1px solid #30394b;
  white-space: nowrap;
}

.ap-compact-overview {
  color: var(--accent-hi);
  background: linear-gradient(150deg,color-mix(in srgb,var(--accent) 17%,#242d3a),#1b2431);
  border-color: color-mix(in srgb,var(--accent) 44%,#343c4a);
}

.ap-compact-overview:hover,
.ap-compact-gm:hover {
  color: var(--accent-hi);
  border-color: var(--accent);
}

/* Chakra menu contents are portalled; these rules intentionally apply
   outside the home root. Theme colors are passed through its own props. */
.ap-menu-list {
  backdrop-filter: blur(18px);
}

.ap-menu-item-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.ap-menu-item-copy strong {
  font-size: 13px;
  font-weight: 670;
}

.ap-menu-item-copy small {
  font-size: 11px;
  color: #acb7ca;
  line-height: 1.4;
}

@keyframes ap-header-light {
  from { background-position: 0% 50%; }
  to { background-position: 100% 50%; }
}

@keyframes ap-nav-sheen {
  0%, 74% { transform: translateX(-120%); }
  88%, 100% { transform: translateX(120%); }
}

/*======================== MAIN INTRO / NETWORK ========================*/

.ap-main {
  padding-top: 37px;
  padding-bottom: 23px;
}

.ap-alert {
  display: flex;
  gap: 13px;
  align-items: center;
  padding: 14px 17px;
  border-radius: 13px;
  border: 1px solid #88673580;
  background: linear-gradient(125deg,#2e251d,#231e1a);
  margin-bottom: 23px;
  color: #f4cb8a;
}

.ap-alert-icon {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border-radius: 9px;
  background: #493523;
  color: #f3c381;
  flex-shrink: 0;
  font-size: 19px;
  border: 1px solid #9a744e66;
}

.ap-alert strong {
  display: block;
  color: #f8d7a4;
  font-size: 13px;
}

.ap-alert p {
  margin: 3px 0 0;
  font-size: 12px;
  color: #cfbca1;
}

.ap-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-left: auto;
  border: 1px solid #b8945e;
  background: #332b21;
  border-radius: 8px;
  min-height: 38px;
  padding: 7px 12px;
  color: #f2d3a2;
  font-weight: 650 !important;
  font-size: 12px !important;
  white-space: nowrap;
}

.ap-secondary:hover {
  background: #433322;
}

.ap-secondary:disabled {
  opacity: .6;
}

.ap-intro {
  display: grid;
  grid-template-columns: minmax(0,1.42fr) minmax(320px,.78fr);
  align-items: center;
  gap: 42px;
  margin-bottom: 33px;
  animation: ap-reveal .55s ease both;
}

.ap-intro-copy {
  min-width: 0;
}

.ap-eyebrow {
  font-size: 12px;
  font-weight: 660;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: #c4cee1;
}

.ap-eyebrow-mark {
  width: 25px;
  height: 25px;
  display: grid;
  place-items: center;
  color: var(--accent-hi);
  background: color-mix(in srgb,var(--accent) 13%,#171d2a);
  border: 1px solid color-mix(in srgb,var(--accent) 30%,#343e52);
  border-radius: 7px;
}

.ap-eyebrow-mark svg {
  width: 14px;
  height: 14px;
}

.ap-sep {
  width: 1px;
  height: 14px;
  background: #495363;
}

.ap-eyebrow-network {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--accent-hi);
}

.ap-eyebrow-network img {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  object-fit: contain;
}

.ap-intro h1 {
  font-size: clamp(34px,4.0vw,63px);
  margin: 13px 0 12px;
  line-height: 1.07;
  letter-spacing: -.055em;
  font-weight: 810;
  color: #f3f5fb;
}

.ap-intro h1 span {
  color: var(--accent-hi);
  background: var(--accent-soft);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

.ap-intro-copy > p {
  line-height: 1.7;
  color: var(--muted);
  max-width: 675px;
  font-size: 15px;
}

.ap-hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 19px;
}

.ap-hero-cta,
.ap-hero-secondary {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 43px;
  border-radius: 10px;
  padding: 0 15px;
  font-size: 12px;
  font-weight: 750;
  transition: transform .23s, box-shadow .23s, border-color .23s, background .23s;
}

.ap-hero-cta {
  color: #0c1523;
  background: var(--accent-soft);
  border: 1px solid var(--accent-hi);
  box-shadow: inset 0 1px 0 #fff9,0 6px 21px color-mix(in srgb,var(--accent) 23%,transparent);
}

.ap-hero-cta:hover {
  transform: translateY(-2px);
  box-shadow: inset 0 1px 0 #fff9,0 9px 27px color-mix(in srgb,var(--accent) 35%,transparent);
}

.ap-hero-secondary {
  color: #ecd8b9;
  background: linear-gradient(155deg,#30292b,#191c26);
  border: 1px solid #6f5c48;
  box-shadow: inset 0 1px 0 #fff1,0 4px 10px #0002;
}

.ap-hero-secondary:hover {
  color: #fff0d6;
  border-color: #c9a46c;
  transform: translateY(-2px);
}

.ap-hero-cta:active,
.ap-hero-secondary:active {
  transform: translateY(0);
}

.ap-hero-actions svg {
  font-size: 14px;
}

.ap-network-panel {
  min-width: 0;
  position: relative;
  overflow: hidden;
  padding: 17px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb,var(--accent) 39%,#3b4050);
  background: linear-gradient(145deg,color-mix(in srgb,var(--accent) 14%,#1e2534),#151b27 48%,#101620);
  box-shadow: inset 0 1px 0 #ffffff19,0 13px 34px #0004,0 0 32px color-mix(in srgb,var(--accent) 9%,transparent);
  transition: border-color .3s, box-shadow .3s;
}

.ap-network-panel::before {
  content: "";
  position: absolute;
  top: 0;
  left: 16%;
  right: 16%;
  height: 1px;
  background: linear-gradient(90deg,transparent,var(--accent-hi),transparent);
  opacity: .92;
  pointer-events: none;
}

.ap-network-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 9px;
  font-size: 12px;
  font-weight: 650;
  color: #d3dded;
  margin-bottom: 13px;
}

.ap-network-title > span:first-child {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.ap-network-title svg {
  font-size: 15px;
  color: var(--accent-hi);
}

.ap-network-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--accent-hi);
  font-size: 10px;
  font-weight: 700;
}

.ap-network-state i {
  background: var(--accent);
  width: 6px;
  height: 6px;
  border-radius: 50%;
  box-shadow: 0 0 8px var(--accent);
}

.ap-network-warning {
  color: #f2cb8e;
}

.ap-network-warning i {
  background: #e8ba79;
  box-shadow: 0 0 8px #e8ba7955;
}

.ap-network-current {
  display: flex;
  align-items: center;
  gap: 13px;
  border: 1px solid color-mix(in srgb,var(--accent) 24%,#353e50);
  border-radius: 12px;
  margin-bottom: 12px;
  padding: 11px;
  background: linear-gradient(130deg,color-mix(in srgb,var(--accent) 9%,#111925),#111720);
  box-shadow: inset 0 1px 0 #ffffff0e;
}

.ap-network-logo {
  width: 60px;
  height: 60px;
  flex: 0 0 60px;
  position: relative;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb,var(--accent) 46%,#596078);
  border-radius: 16px;
  background: #0f141f;
  box-shadow: 0 0 22px color-mix(in srgb,var(--accent) 19%,transparent), inset 0 1px 0 #ffffff22;
  animation: ap-icon-arrive .45s ease both;
}

.ap-network-logo img {
  width: 42px;
  height: 42px;
  position: relative;
  z-index: 1;
  border-radius: 50%;
  object-fit: contain;
}

.ap-network-orbit {
  position: absolute;
  inset: 3px;
  border-radius: 13px;
  background: conic-gradient(from 25deg,transparent 4%,var(--accent) 26%,transparent 42%,transparent 65%,var(--accent-2) 85%,transparent 100%);
  opacity: .45;
  animation: ap-orbit 12s linear infinite;
  mask: radial-gradient(transparent 62%,black 64%,black 69%,transparent 71%);
}

.ap-network-current-copy {
  flex: 1;
  min-width: 0;
}

.ap-network-current-copy .ap-kicker {
  color: #aeb9cd;
}

.ap-network-current-copy strong {
  display: block;
  font-size: 26px;
  line-height: 1.15;
  letter-spacing: -.045em;
  color: var(--accent-hi);
  font-weight: 800;
  overflow-wrap: anywhere;
}

.ap-network-current-copy small {
  display: block;
  font-size: 10px;
  color: #9aabc5;
  margin-top: 3px;
}

.ap-network-eth {
  font-size: 10px;
  color: #b2c1dc;
  border: 1px solid #3b465b;
  border-radius: 6px;
  padding: 4px 7px;
  background: #1b2331;
  align-self: flex-start;
}

.ap-network-list {
  display: grid;
  grid-template-columns: repeat(5,minmax(0,1fr));
  gap: 6px;
}

.ap-chain {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 6px;
  align-items: center;
  justify-content: center;
  border: 1px solid #3a4252;
  border-radius: 9px;
  background: linear-gradient(155deg,#222936,#191f2b);
  padding: 10px 3px 9px;
  transition: border-color .2s, background .2s, transform .2s, box-shadow .2s;
  color: #c4cede;
}

.ap-chain img {
  width: 25px;
  height: 25px;
  border-radius: 50%;
  object-fit: contain;
}

.ap-chain span {
  font-size: 10px;
  font-weight: 650;
  line-height: 1.2;
  text-align: center;
  overflow-wrap: anywhere;
}

.ap-chain:not(:disabled):hover {
  border-color: var(--chain-color);
  transform: translateY(-2px);
  background: color-mix(in srgb,var(--chain-color) 20%,#202633);
  box-shadow: 0 5px 14px color-mix(in srgb,var(--chain-color) 13%,transparent);
}

.ap-chain-active {
  border-color: var(--chain-color);
  color: var(--chain-highlight);
  background: linear-gradient(145deg,color-mix(in srgb,var(--chain-color) 24%,#262d3d),#1b2432);
  box-shadow: inset 0 1px 0 #ffffff19,0 0 15px color-mix(in srgb,var(--chain-color) 15%,transparent);
}

.ap-chain-active i {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--chain-color);
  box-shadow: 0 0 7px var(--chain-color);
}

.ap-chain:disabled {
  opacity: .67;
}

.ap-network-hint {
  color: var(--dim);
  font-size: 11px;
  margin: 11px 1px 0 !important;
  line-height: 1.4;
}

/*============================ DASHBOARD ================================*/

.ap-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 0 13px;
}

.ap-section-title h2 {
  font-size: 22px;
  font-weight: 770;
  line-height: 1.25;
  color: #f2f4fb;
  letter-spacing: -.035em;
}

.ap-section-title p {
  color: var(--muted);
  font-size: 12px;
  margin: 3px 0 0;
}

.ap-section-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--accent-hi);
  font-size: 12px;
  font-weight: 650;
  white-space: nowrap;
}

.ap-section-link:hover {
  color: white;
}

.ap-dashboard-controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ap-verified-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #aab9cf;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.ap-verified-label svg {
  color: var(--accent);
  font-size: 15px;
}

.ap-refresh {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  justify-content: center;
  min-height: 33px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb,var(--accent) 27%,#414a5d);
  background: linear-gradient(155deg,#2d3443,#1b212e 72%);
  color: #dce5f4;
  font-size: 11px !important;
  font-weight: 700 !important;
  padding: 0 10px;
  box-shadow: inset 0 1px 0 #ffffff15;
  transition: border-color .2s, color .2s;
}

.ap-refresh:hover:not(:disabled) {
  color: var(--accent-hi);
  border-color: var(--accent);
}

.ap-refresh:disabled {
  opacity: .55;
}

.ap-dashboard {
  display: grid;
  grid-template-columns: minmax(0,1.13fr) minmax(0,.87fr);
  gap: 17px;
  align-items: stretch;
}

.ap-panel {
  min-width: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius);
  padding: 22px;
  border: 1px solid color-mix(in srgb,var(--accent) 36%,#394253);
  background: linear-gradient(145deg,color-mix(in srgb,var(--accent) 11%,#222937) 0%,#1a202d 43%,#121823 100%);
  box-shadow: inset 0 1px 0 #ffffff14,0 15px 32px #0004;
  overflow: hidden;
  transition: border-color .27s, box-shadow .27s;
  animation: ap-reveal .6s .04s ease both;
}

.ap-panel::before {
  content: "";
  position: absolute;
  top: 0;
  height: 2px;
  left: 12px;
  right: 12px;
  background: var(--accent-soft);
  opacity: .85;
  border-radius: 0 0 100% 100%;
  pointer-events: none;
}

.ap-panel:hover {
  border-color: color-mix(in srgb,var(--accent) 64%,#4a5368);
  box-shadow: inset 0 1px 0 #ffffff17,0 16px 38px #0005,0 0 24px color-mix(in srgb,var(--accent) 7%,transparent);
}

.ap-checkin {
  animation-delay: .09s;
}

.ap-checkin[data-tone="success"] {
  border-color: color-mix(in srgb,#78d6b1 37%,#3c4754);
  background: linear-gradient(145deg,#203b38,#1a2931 47%,#151c25);
}

.ap-checkin[data-tone="success"]::before {
  background: linear-gradient(90deg,transparent,#80ebbd 33%,#83dfcb 71%,transparent);
}

.ap-checkin[data-tone="success"]:hover {
  border-color: #73ccaaa0;
  box-shadow: inset 0 1px 0 #fff1,0 15px 35px #0004,0 0 22px #75dab119;
}

.ap-checkin[data-tone="warning"]::before {
  background: linear-gradient(90deg,transparent,#e0af65,transparent);
}

.ap-checkin[data-tone="warning"] {
  border-color: #7a634b;
}

.ap-panel-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 11px;
  margin-bottom: 19px;
}

.ap-panel-label {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 11px;
}

.ap-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb,var(--tone,var(--accent)) 35%,#3d4558);
  background: linear-gradient(155deg,color-mix(in srgb,var(--tone,var(--accent)) 23%,#232b3c),color-mix(in srgb,var(--tone,var(--accent)) 8%,#131923));
  color: var(--tone,var(--accent-hi));
  box-shadow: inset 0 1px 0 #ffffff19,0 5px 11px #0002;
  transition: transform .25s,box-shadow .25s;
}

.ap-icon svg {
  width: 18px;
  height: 18px;
}

.ap-icon img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  border-radius: 50%;
}

.ap-checkin[data-tone="success"] .ap-panel-label .ap-icon {
  --tone: #91e5be;
}

.ap-panel-label h3 {
  font-weight: 750;
  font-size: 16px;
  letter-spacing: -.025em;
  line-height: 1.3;
}

.ap-panel-label > div > span {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 11px;
}

.ap-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #67728165;
  background: #2a3244;
  color: #c9d2e8;
  padding: 5px 9px;
  font-size: 10px;
  font-weight: 740;
  border-radius: 7px;
  line-height: 1.3;
  white-space: nowrap;
}

.ap-status i {
  border-radius: 50%;
  width: 6px;
  height: 6px;
  background: currentColor;
  flex-shrink: 0;
}

.ap-success {
  color: #a5eacb;
  border-color: #507f6e;
  background: #223b33;
  box-shadow: inset 0 1px 0 #ffffff0d;
}

.ap-success i {
  box-shadow: 0 0 9px #8ce7bb70;
  animation: ap-status-pulse 3s ease-in-out infinite;
}

.ap-warning {
  color: #f2c78a;
  border-color: #82683e;
  background: #372d23;
}

.ap-identity-main {
  display: grid;
  grid-template-columns: minmax(140px,190px) minmax(0,1fr);
  align-items: center;
  gap: 22px;
  flex: 1;
}

.ap-art {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border-radius: 13px;
  background: #0e131d;
  border: 1px solid color-mix(in srgb,var(--accent) 38%,#566079);
  box-shadow: inset 0 1px 0 #ffffff19,0 10px 20px #0005,0 0 18px color-mix(in srgb,var(--accent) 10%,transparent);
}

.ap-art::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  box-shadow: inset 0 0 0 3px #ffffff06, inset 0 -18px 22px #0003;
}

.ap-art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform .65s cubic-bezier(.2,.8,.2,1),filter .3s;
}

.ap-art:hover img {
  transform: scale(1.055);
  filter: brightness(1.08);
}

.ap-agent-art {
  aspect-ratio: 1;
}

.ap-art-corner {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 24px;
  height: 24px;
  border: 1px solid #afbdd36c;
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: var(--accent-hi);
  background: #10141de8;
}

.ap-art-corner svg {
  width: 13px;
  height: 13px;
}

.ap-art-tag {
  position: absolute;
  z-index: 1;
  bottom: 8px;
  left: 8px;
  display: inline-flex;
  gap: 4px;
  align-items: center;
  border: 1px solid #8293ac53;
  padding: 4px 7px;
  border-radius: 6px;
  background: #10141de8;
  font-size: 9px;
  color: #e0e8f4;
  font-weight: 700;
}

.ap-art-tag svg {
  width: 11px;
}

.ap-identity-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ap-kicker {
  color: var(--muted);
  font-size: 11px;
  font-weight: 620;
}

.ap-verified-mini {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10px;
  color: #a1e5c4;
}

.ap-verified-mini svg {
  width: 12px;
}

.ap-identity-info h3,
.ap-check-info h3 {
  font-size: clamp(24px,2.4vw,36px);
  line-height: 1.12;
  color: #f1f3fa;
  font-weight: 790;
  margin: 7px 0 10px;
  letter-spacing: -.047em;
  overflow-wrap: anywhere;
}

.ap-inline-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.ap-inline-tags > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid color-mix(in srgb,var(--accent) 21%,#444b5e);
  color: #d5deef;
  font-size: 10px;
  padding: 4px 7px;
  line-height: 1.35;
  border-radius: 6px;
  background: #181e2a;
}

.ap-inline-tags svg {
  width: 12px;
  height: 12px;
  color: var(--accent-hi);
}

.ap-inline-tags img {
  width: 14px;
  height: 14px;
  object-fit: contain;
  border-radius: 50%;
}

.ap-identity-info p,
.ap-check-info p {
  font-size: 13px;
  color: #b7c1d4;
  line-height: 1.6;
  margin: 10px 0 0;
}

.ap-copy-field {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 9px;
  max-width: 100%;
  min-width: 0;
  min-height: 41px;
  border: 1px solid #3c465b;
  border-radius: 8px;
  background: linear-gradient(150deg,#1b2130,#111620);
  padding: 6px 9px;
  color: #c5d0e4;
  font-size: 11px !important;
  text-align: left;
  box-shadow: inset 0 1px 0 #ffffff0b;
  transition: border-color .2s,background .2s;
}

.ap-copy-field:hover {
  border-color: var(--accent);
  color: var(--accent-hi);
}

.ap-copy-field > svg {
  font-size: 16px;
  color: var(--accent-hi);
}

.ap-wallet-id {
  margin-top: 12px;
}

.ap-copy-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.ap-copy-content small {
  font-size: 9px;
  color: #9eacc4;
  line-height: 1.1;
}

.ap-copy-content code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
}

.ap-copy-result {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: 10px;
  color: #a7bad1;
  white-space: nowrap;
}

.ap-copy-result svg {
  width: 13px;
  height: 13px;
}

.ap-facts {
  margin-top: 18px;
  border-top: 1px solid #3a4353;
  padding-top: 14px;
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 8px;
}

.ap-fact {
  display: flex;
  align-items: center;
  gap: 9px;
  border: 1px solid #343e4f;
  padding: 10px;
  border-radius: 9px;
  background: linear-gradient(145deg,color-mix(in srgb,var(--accent) 5%,#1b2230),#121923);
  min-width: 0;
  transition: border-color .2s,background .2s;
}

.ap-fact:hover {
  border-color: color-mix(in srgb,var(--accent) 46%,#303b4f);
}

.ap-fact-icon {
  color: var(--accent-hi);
  font-size: 17px;
  display: grid;
  place-items: center;
}

.ap-fact-copy {
  font-size: 10px;
  color: #a7b3c6;
  min-width: 0;
}

.ap-fact-copy strong {
  display: block;
  font-size: 12px;
  font-weight: 720;
  color: #e8ebf3;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.ap-contract-details {
  border-top: 1px solid #333d4e;
  margin-top: 13px;
  padding-top: 10px;
}

.ap-contract-details summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: #aebbd2;
  font-weight: 630;
  font-size: 11px;
  border-radius: 5px;
  gap: 9px;
  min-height: 22px;
}

.ap-contract-details summary::-webkit-details-marker {
  display: none;
}

.ap-contract-details summary > span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.ap-contract-details summary:hover {
  color: var(--accent-hi);
}

.ap-details-chevron {
  transition: transform .22s;
}

.ap-contract-details[open] .ap-details-chevron {
  transform: rotate(180deg);
}

.ap-contract-list {
  display: grid;
  grid-template-columns: minmax(0,1fr) minmax(0,1fr);
  gap: 8px;
  margin-top: 11px;
}

.ap-contract-list .ap-copy-field {
  width: 100%;
}

.ap-checkin-main {
  display: grid;
  grid-template-columns: minmax(108px,142px) minmax(0,1fr);
  gap: 19px;
  align-items: center;
  margin-bottom: 16px;
  flex: 1;
}

.ap-gm-art {
  aspect-ratio: 1;
}

.ap-checkin[data-tone="success"] .ap-gm-art {
  border-color: #6bb398;
  box-shadow: 0 7px 20px #0005,0 0 18px #8de5c21a;
}

.ap-gm-ready {
  color: #abefd0;
  border-color: #81c5a966;
  background: #14271fef;
}

.ap-check-info h3 {
  font-size: clamp(23px,2.1vw,30px);
  margin: 6px 0;
}

.ap-check-info p {
  margin-top: 7px;
}

.ap-check-reputation {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #a1e5c4;
  font-size: 11px;
  font-weight: 650;
  margin-top: 10px;
}

.ap-check-reputation svg {
  width: 14px;
}

.ap-cooldown {
  background: linear-gradient(150deg,#151e2b,#101620);
  border: 1px solid #3b4859;
  padding: 12px;
  border-radius: 10px;
  box-shadow: inset 0 1px 0 #fff1;
}

.ap-cooldown-ready {
  background: linear-gradient(150deg,#1a302c,#111e20);
  border-color: #466c60;
}

.ap-cooldown-top,
.ap-fee {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  color: #b2bfd2;
  font-size: 11px;
}

.ap-cooldown-top > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.ap-cooldown-top > span svg {
  color: var(--accent-hi);
  width: 13px;
}

.ap-cooldown-ready .ap-cooldown-top > span svg {
  color: #bdf0d6;
}

.ap-cooldown strong {
  color: #c4f1df;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 750;
}

.ap-meter {
  margin: 9px 0 6px;
  background: #080e17;
  border: 1px solid #3b4658;
  height: 9px;
  border-radius: 999px;
  overflow: hidden;
}

.ap-meter > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent-soft);
  box-shadow: inset 0 1px 0 #fff6;
  transition: width .45s ease;
}

.ap-cooldown-ready .ap-meter {
  border-color: #3a6b60;
}

.ap-cooldown-ready .ap-meter > span {
  background: linear-gradient(90deg,#4aa78a,#8be0b8 72%,#b5eed7);
}

.ap-meter-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ap-meter-meta small {
  font-size: 10px;
  color: #a6b7cd;
}

.ap-meter-meta svg {
  color: #9de0c2;
  width: 14px;
  height: 14px;
}

.ap-action-note {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 13px;
  background: #111823;
  border: 1px solid #374255;
  border-radius: 10px;
  font-size: 11px;
  color: #b5c3d6;
  min-height: 68px;
}

.ap-action-note svg {
  color: var(--accent-hi);
  font-size: 18px;
}

.ap-fee {
  margin: 12px 0 10px;
}

.ap-fee strong {
  color: #edf0f7;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ap-primary,
.ap-ip-cta {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  font-weight: 780 !important;
  font-size: 13px !important;
  min-height: 46px;
  border-radius: 10px;
  background: var(--accent-soft);
  border: 1px solid var(--accent-hi);
  color: #101522;
  box-shadow: inset 0 1px 0 #ffffff90,0 6px 18px color-mix(in srgb,var(--accent) 20%,transparent);
  transition: transform .22s,box-shadow .22s,filter .22s;
}

.ap-primary {
  width: 100%;
}

.ap-primary svg {
  font-size: 16px;
}

.ap-primary-arrow {
  position: absolute;
  right: 13px;
  font-size: 14px !important;
  opacity: .85;
  transition: transform .2s;
}

.ap-primary span {
  padding-inline: 8px 14px;
}

.ap-primary::before,
.ap-ip-cta::before {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg,transparent 10%,#ffffff50 45%,transparent 80%);
  transform: translateX(-140%);
  transition: transform .7s ease;
}

.ap-primary:not(:disabled):hover::before,
.ap-ip-cta:hover::before {
  transform: translateX(140%);
}

.ap-primary:not(:disabled):hover,
.ap-ip-cta:hover {
  transform: translateY(-2px);
  filter: brightness(1.06);
  box-shadow: inset 0 1px 0 #fff8,0 9px 23px color-mix(in srgb,var(--accent) 35%,transparent);
}

.ap-primary:hover .ap-primary-arrow {
  transform: translateX(2px);
}

.ap-primary:not(:disabled):active,
.ap-ip-cta:active {
  transform: translateY(0);
}

.ap-primary-green {
  color: #10291e;
  background: linear-gradient(165deg,#c0f1d7,#80d9ac 53%,#5fb98f);
  border-color: #a5e6ca;
  box-shadow: inset 0 1px 0 #fff9,0 5px 20px #6acb9e25;
}

.ap-primary-green:not(:disabled):hover {
  box-shadow: inset 0 1px 0 #fff8,0 9px 23px #6acb9e44;
}

.ap-primary:disabled {
  background: #292f3e;
  border-color: #454c5c;
  color: #a4afc2;
  box-shadow: inset 0 1px 0 #ffffff08;
}

.ap-gas-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  color: #a4b0c3;
  font-size: 10px;
  text-align: center;
  line-height: 1.45;
  margin: 9px 0 0 !important;
}

.ap-gas-note svg {
  width: 12px;
  height: 12px;
}

/*====================== LIVE STATS / GENESIS IP =======================*/

.ap-stats {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 13px;
  margin-top: 16px;
  animation: ap-reveal .55s .14s ease both;
}

.ap-tone-chain {
  --tone: var(--accent);
}

.ap-tone-cyan {
  --tone: #78d9e8;
}

.ap-tone-violet {
  --tone: #b59cfc;
}

.ap-tone-gold {
  --tone: #efc47b;
}

.ap-tone-green {
  --tone: #89dcb3;
}

.ap-tone-rose {
  --tone: #f38eaa;
}

.ap-tone-blue {
  --tone: #83adff;
}

.ap-stat,
.ap-guide-item {
  min-width: 0;
  position: relative;
  overflow: hidden;
  border: 1px solid color-mix(in srgb,var(--tone) 29%,#343e50);
  border-radius: 13px;
  padding: 15px;
  background: linear-gradient(145deg,color-mix(in srgb,var(--tone) 12%,#202735),#151b26 70%);
  box-shadow: inset 0 1px 0 #ffffff10,0 8px 17px #0002;
  transition: border-color .23s,transform .23s,box-shadow .23s;
}

.ap-stat::after,
.ap-guide-item::after {
  content: "";
  position: absolute;
  top: 0;
  left: 16px;
  right: 16px;
  height: 1px;
  background: linear-gradient(90deg,transparent,var(--tone),transparent);
  opacity: .7;
  pointer-events: none;
}

.ap-stat:hover,
.ap-guide-item:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb,var(--tone) 60%,#343e50);
  box-shadow: inset 0 1px 0 #ffffff15,0 12px 25px #0003;
}

.ap-stat-title {
  display: flex;
  gap: 9px;
  align-items: center;
  font-size: 12px;
  color: #c4cede;
  font-weight: 620;
}

.ap-stat .ap-icon {
  width: 33px;
  height: 33px;
  flex-basis: 33px;
  border-radius: 8px;
}

.ap-stat .ap-icon svg {
  width: 16px;
  height: 16px;
}

.ap-stat .ap-icon img {
  width: 20px;
  height: 20px;
}

.ap-stat > strong {
  display: block;
  font-size: clamp(22px,2.15vw,31px);
  line-height: 1.18;
  letter-spacing: -.045em;
  margin: 10px 0 4px;
  color: #f3f5fc;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.ap-stat > small {
  font-size: 11px;
  color: #a9b5c9;
}

/*Genesis keeps its own gold identity rather than inheriting the chain tint.*/

.ap-ip-banner {
  position: relative;
  display: grid;
  grid-template-columns: 128px minmax(0,1fr) auto;
  gap: 22px;
  align-items: center;
  margin-top: 24px;
  padding: 17px 22px 17px 17px;
  border: 1px solid #977b576e;
  border-radius: 16px;
  background: linear-gradient(115deg,#35312e 0%,#262731 37%,#1b202a 72%,#2c261f 100%);
  box-shadow: inset 0 1px 0 #f6d29a21,0 13px 28px #0003;
  animation: ap-reveal .55s .18s ease both;
  overflow: hidden;
}

.ap-ip-banner::before {
  content: "";
  position: absolute;
  top: 0;
  left: 15px;
  right: 15px;
  height: 1px;
  background: linear-gradient(90deg,transparent,#f3d09a 36%,#b0a2da 69%,transparent);
  pointer-events: none;
  opacity: .8;
}

.ap-ip-image {
  position: relative;
  width: 128px;
  height: 128px;
  border-radius: 11px;
  overflow: hidden;
  border: 1px solid #a68b67;
  box-shadow: 0 5px 17px #0006;
}

.ap-ip-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform .6s;
}

.ap-ip-image:hover img {
  transform: scale(1.06);
}

.ap-ip-art-label {
  position: absolute;
  bottom: 6px;
  left: 6px;
  right: 6px;
  font-size: 9px;
  line-height: 1.2;
  color: #fff0d2;
  text-shadow: 0 1px 4px #000;
  font-weight: 650;
}

.ap-ip-copy {
  min-width: 0;
}

.ap-ip-copy h2 {
  font-size: clamp(26px,3vw,37px);
  font-weight: 790;
  letter-spacing: -.045em;
  color: #fff0d6;
  margin: 8px 0 6px;
  line-height: 1.12;
}

.ap-ip-copy p {
  color: #c3c4ce;
  font-size: 13px;
  line-height: 1.6;
  max-width: 730px;
}

.ap-ip-copy .ap-ip-network {
  border-color: #706586;
  color: #e0d9fa;
}

.ap-ip-copy .ap-ip-token {
  border-color: #9a7f596e;
  color: #f3cf96;
  background: #342b25;
}

.ap-ip-token svg {
  color: #edc783;
}

.ap-ip-features {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  margin-top: 11px;
}

.ap-ip-features > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #dbc9ac;
  font-size: 10px;
  font-weight: 630;
}

.ap-ip-features svg {
  width: 13px;
  height: 13px;
  color: #e8c38b;
}

.ap-ip-action {
  display: flex;
  gap: 7px;
  flex-direction: column;
  align-items: flex-end;
}

.ap-ip-action > span {
  font-size: 10px;
  color: #a9a7b5;
  white-space: nowrap;
}

.ap-ip-cta {
  min-height: 46px;
  padding: 0 17px;
  color: #241a12;
  background: linear-gradient(155deg,#fff1ce,#ecc487 58%,#d7a45e);
  border-color: #ecd4a7;
  box-shadow: inset 0 1px 0 #fff9,0 5px 18px #ebc07828;
  white-space: nowrap;
}

.ap-ip-cta:hover {
  box-shadow: inset 0 1px 0 #fff9,0 9px 25px #edba6d3e;
}

/*======================== GUIDE & QUICK LINKS =========================*/

.ap-guide,
.ap-tools {
  margin-top: 28px;
}

.ap-guide-grid,
.ap-tools-grid {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 12px;
}

.ap-guide-item {
  padding: 16px;
}

.ap-guide-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.ap-guide-arrow {
  color: color-mix(in srgb,var(--tone) 66%,#394453);
  font-size: 16px;
}

.ap-guide-item h3 {
  margin: 12px 0 5px;
  font-weight: 720;
  font-size: 14px;
  color: #eff3fb;
  letter-spacing: -.02em;
}

.ap-guide-item p {
  color: #b0bcd0;
  font-size: 12px;
  line-height: 1.55;
}

.ap-guide-item:hover .ap-icon {
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 #ffffff22,0 6px 17px color-mix(in srgb,var(--tone) 16%,transparent);
}

.ap-quick-link {
  min-width: 0;
  display: grid;
  grid-template-columns: 36px minmax(0,1fr) 15px;
  align-items: center;
  gap: 10px;
  border: 1px solid color-mix(in srgb,var(--tone) 29%,#343e50);
  border-radius: 12px;
  padding: 12px;
  background: linear-gradient(145deg,color-mix(in srgb,var(--tone) 9%,#202735),#151b25);
  box-shadow: inset 0 1px 0 #ffffff10;
  transition: border-color .22s,transform .22s,box-shadow .22s;
}

.ap-quick-link .ap-icon {
  width: 36px;
  height: 36px;
  flex-basis: 36px;
}

.ap-quick-link strong {
  display: block;
  color: #edf1fa;
  font-size: 12px;
  line-height: 1.3;
  font-weight: 700;
}

.ap-quick-link small {
  display: block;
  margin-top: 4px;
  color: #aab7ca;
  font-size: 10px;
  line-height: 1.4;
}

.ap-quick-arrow {
  color: var(--tone);
  width: 15px;
  height: 15px;
  transition: transform .2s;
}

.ap-quick-link:hover {
  border-color: var(--tone);
  transform: translateY(-2px);
  box-shadow: inset 0 1px 0 #ffffff10,0 7px 18px color-mix(in srgb,var(--tone) 10%,transparent);
}

.ap-quick-link:hover .ap-quick-arrow {
  transform: translate(2px,-2px);
}

/*============================= FOOTER ================================*/

.ap-footer {
  display: flex;
  gap: 14px;
  justify-content: space-between;
  align-items: center;
  border: 1px solid #374152;
  border-radius: 13px;
  background: linear-gradient(150deg,#202634,#141923);
  box-shadow: inset 0 1px 0 #fff1;
  margin-top: 28px;
  padding: 12px 16px;
}

.ap-footer-brand .ap-brand-mark {
  width: 33px;
  height: 33px;
  flex-basis: 33px;
  border-radius: 8px;
  box-shadow: none;
}

.ap-footer-brand strong {
  font-size: 13px;
  letter-spacing: -.025em;
}

.ap-footer-brand small {
  font-size: 10px;
}

.ap-footer-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 17px;
}

.ap-footer-links a {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #b9c5d7;
  font-size: 12px;
  font-weight: 600;
}

.ap-footer-links a:hover {
  color: var(--accent-hi);
}

.ap-socials {
  display: flex;
  gap: 7px;
}

.ap-socials a {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: #bdc9de;
  border: 1px solid #3a4558;
  background: #171d28;
  transition: color .2s,border-color .2s,transform .2s;
}

.ap-socials a:hover {
  color: var(--accent-hi);
  border-color: var(--accent);
  transform: translateY(-2px);
}

.ap-socials svg {
  width: 15px;
  height: 15px;
}

/*======================== REFINED SURFACE MOTION =======================*/

/* The effect lives within the existing controls, never over the text or
   the background. It is activated by interaction rather than perpetual
   movement across the entire page. */
.ap-hero-cta::after,
.ap-hero-secondary::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(105deg,transparent 16%,#ffffff35 48%,transparent 81%);
  transform: translateX(-125%);
  transition: transform .62s cubic-bezier(.2,.8,.2,1);
}

.ap-hero-cta:hover::after,
.ap-hero-secondary:hover::after {
  transform: translateX(125%);
}

.ap-hero-actions a svg {
  transition: transform .22s ease;
}

.ap-hero-actions a:hover svg:last-child {
  transform: translate(2px,-1px);
}

.ap-network-panel {
  background:
    radial-gradient(ellipse at 18% 0%,color-mix(in srgb,var(--accent) 18%,transparent),transparent 63%),
    linear-gradient(145deg,#242b3b,#151b27 48%,#101620);
}

.ap-network-panel:hover {
  border-color: color-mix(in srgb,var(--accent) 68%,#3b4050);
  box-shadow: inset 0 1px 0 #ffffff20,0 13px 34px #0004,0 0 26px color-mix(in srgb,var(--accent) 16%,transparent);
}

.ap-network-state:not(.ap-network-warning) i,
.ap-chain-active i {
  animation: ap-network-beacon 3.8s ease-in-out infinite;
}

.ap-chain img {
  transition: transform .25s ease,filter .25s ease;
}

.ap-chain:not(:disabled):hover img {
  transform: translateY(-1px) scale(1.09);
  filter: drop-shadow(0 0 5px var(--chain-color));
}

.ap-panel::before {
  background-size: 180% 100%;
  background-position: 12% center;
  transition: background-position .85s ease,opacity .28s ease;
}

.ap-panel:hover::before {
  background-position: 100% center;
  opacity: 1;
}

@keyframes ap-network-beacon {
  0%,100% { opacity: .75; }
  50% { opacity: 1; }
}

/*========================== MOTION & ACCESS ===========================*/

.ap-spin {
  animation: ap-spin .9s linear infinite;
}

@keyframes ap-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes ap-orbit {
  to {
    transform: rotate(360deg);
  }
}

@keyframes ap-reveal {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes ap-icon-arrive {
  from {
    opacity: .5;
    transform: scale(.93);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes ap-status-pulse {
  0%,100% {
    box-shadow: 0 0 5px #8ce7bb55;
  }
  50% {
    box-shadow: 0 0 10px #8ce7bbab;
  }
}

/*============================ RESPONSIVE ==============================*/

@media (max-width: 1370px) {
  .ap-shell {
    padding-inline: 24px;
  }
  .ap-intro {
    gap: 28px;
  }
}

/* Tablet/laptop: retain all desktop destinations without compressing
   the labels or colliding with the wallet. */
@media (max-width: 1399px) {
  .ap-header-inner {
    grid-template-columns: minmax(0,1fr) max-content;
    min-height: 0;
    gap: 9px 16px;
    padding-top: 11px;
    padding-bottom: 11px;
  }
  .ap-header-inner > .ap-brand {
    grid-column: 1;
    grid-row: 1;
  }
  .ap-wallet-area {
    grid-column: 2;
    grid-row: 1;
  }
  .ap-nav {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: center;
  }
  #agent-dashboard {
    scroll-margin-top: 148px;
  }
}

@media (max-width: 900px) {
  .ap-nav {
    display: none;
  }
  .ap-mobile-nav,.ap-compact-nav {
    display: block;
  }
  .ap-compact-nav {
    border-top: 1px solid #2b3342;
    background: #111620;
  }
  .ap-menu-trigger.ap-menu-mobile {
    border: 1px solid #465368;
    border-radius: 10px;
    padding: 0 11px;
    height: 42px;
    min-height: 42px;
    background: linear-gradient(150deg,#303a4d,#1a202e);
    color: #dce5f4;
  }
  .ap-header-inner {
    min-height: 65px;
    padding-block: 10px;
  }
  #agent-dashboard {
    scroll-margin-top: 138px;
  }
}

@media (max-width: 1190px) {
  .ap-dashboard {
    grid-template-columns: minmax(0,1.06fr) minmax(0,.94fr);
  }
  .ap-panel {
    padding: 18px;
  }
  .ap-identity-main {
    gap: 15px;
    grid-template-columns: minmax(116px,155px) minmax(0,1fr);
  }
  .ap-checkin-main {
    grid-template-columns: minmax(94px,116px) minmax(0,1fr);
    gap: 13px;
  }
  .ap-ip-banner {
    grid-template-columns: 112px minmax(0,1fr) auto;
    gap: 16px;
  }
  .ap-ip-image {
    width: 112px;
    height: 112px;
  }
  .ap-quick-link {
    grid-template-columns: 30px minmax(0,1fr) 12px;
    gap: 8px;
    padding: 10px;
  }
  .ap-quick-link .ap-icon {
    width: 30px;
    height: 30px;
    flex-basis: 30px;
  }
}

@media (max-width: 900px) {
  .ap-intro {
    grid-template-columns: minmax(0,1fr);
    align-items: start;
    gap: 22px;
    margin-bottom: 25px;
  }
  .ap-intro h1 {
    font-size: clamp(34px,6.1vw,54px);
  }
  .ap-intro-copy > p {
    max-width: 690px;
  }
  .ap-network-panel {
    max-width: none;
  }
  .ap-network-list {
    gap: 8px;
  }
  .ap-chain {
    flex-direction: row;
    min-height: 43px;
    gap: 7px;
  }
  .ap-chain img {
    width: 21px;
    height: 21px;
  }
  .ap-dashboard {
    grid-template-columns: 1fr;
  }
  .ap-identity-main {
    grid-template-columns: minmax(130px,190px) minmax(0,1fr);
    gap: 20px;
  }
  .ap-checkin-main {
    grid-template-columns: minmax(108px,142px) minmax(0,1fr);
    gap: 20px;
  }
  .ap-stats,.ap-guide-grid,.ap-tools-grid {
    grid-template-columns: repeat(2,minmax(0,1fr));
  }
  .ap-main {
    padding-top: 28px;
  }
  .ap-ip-banner {
    grid-template-columns: 100px minmax(0,1fr);
  }
  .ap-ip-image {
    width: 100px;
    height: 100px;
  }
  .ap-ip-action {
    grid-column: 2;
    align-items: flex-start;
  }
  .ap-quick-link {
    padding: 13px;
    grid-template-columns: 36px minmax(0,1fr) 15px;
  }
}

@media (max-width: 600px) {
  .ap-shell {
    padding-inline: 15px;
  }
  .ap-header-inner {
    min-height: 59px;
    gap: 8px;
    padding-block: 9px;
  }
  .ap-brand-mark {
    width: 35px;
    height: 35px;
    flex-basis: 35px;
    border-radius: 9px;
  }
  .ap-brand {
    gap: 8px;
  }
  .ap-brand strong {
    font-size: 14px;
  }
  .ap-brand small {
    font-size: 9px;
  }
  .ap-wallet-area {
    gap: 5px;
  }
  .ap-wallet-btn {
    height: 37px;
    padding-inline: 8px;
    font-size: 11px !important;
  }
  .ap-wallet-btn img {
    width: 17px;
    height: 17px;
    flex-basis: 17px;
  }
  .ap-wallet-network,
  .ap-wallet-account {
    max-width: 112px;
  }
  .ap-wallet-network span,
  .ap-wallet-account span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ap-menu-trigger.ap-menu-mobile {
    height: 37px;
    min-height: 37px;
    padding-inline: 9px;
  }
  .ap-menu-trigger.ap-menu-mobile .ap-menu-label,
  .ap-menu-trigger.ap-menu-mobile .ap-menu-chevron {
    display: none;
  }
  .ap-menu-trigger.ap-menu-mobile .ap-nav-icon {
    width: 17px;
    height: 17px;
    flex-basis: 17px;
  }
  .ap-compact-nav-inner {
    gap: 6px;
    padding-block: 6px;
  }
  .ap-compact-nav-inner a {
    font-size: 11px;
    height: 34px;
    min-height: 34px;
    padding: 0 9px;
  }
  .ap-compact-nav-inner svg {
    width: 13px;
    height: 13px;
  }
  .ap-main {
    padding-top: 23px;
  }
  .ap-intro {
    gap: 18px;
    margin-bottom: 24px;
  }
  .ap-intro h1 {
    font-size: clamp(30px,8.35vw,46px);
    margin: 12px 0;
  }
  .ap-intro-copy > p {
    font-size: 13px;
  }
  .ap-eyebrow {
    font-size: 10px;
    gap: 6px;
  }
  .ap-eyebrow-mark {
    width: 22px;
    height: 22px;
  }
  .ap-eyebrow-mark svg {
    width: 12px;
  }
  .ap-hero-actions {
    gap: 7px;
    margin-top: 15px;
  }
  .ap-hero-cta,.ap-hero-secondary {
    min-height: 40px;
    padding: 0 11px;
    font-size: 11px;
    gap: 6px;
  }
  .ap-hero-actions svg {
    font-size: 12px;
  }
  .ap-network-panel {
    padding: 13px;
    border-radius: 13px;
  }
  .ap-network-logo {
    width: 52px;
    height: 52px;
    flex-basis: 52px;
    border-radius: 13px;
  }
  .ap-network-logo img {
    width: 35px;
    height: 35px;
  }
  .ap-network-current {
    padding: 9px;
    gap: 10px;
  }
  .ap-network-current-copy strong {
    font-size: 23px;
  }
  .ap-network-list {
    gap: 4px;
  }
  .ap-chain {
    flex-direction: column;
    padding: 8px 2px;
  }
  .ap-chain img {
    width: 22px;
    height: 22px;
  }
  .ap-chain span {
    font-size: 9px;
  }
  .ap-section-title {
    gap: 8px;
  }
  .ap-section-title h2 {
    font-size: 19px;
  }
  .ap-section-title p {
    font-size: 11px;
    line-height: 1.45;
  }
  .ap-verified-label {
    display: none;
  }
  .ap-dashboard-controls {
    flex-shrink: 0;
    gap: 4px;
  }
  .ap-refresh {
    font-size: 10px !important;
    padding-inline: 8px;
    min-height: 32px;
  }
  .ap-panel {
    padding: 15px;
    border-radius: 14px;
  }
  .ap-panel-top {
    margin-bottom: 14px;
    gap: 7px;
  }
  .ap-panel-label {
    gap: 8px;
  }
  .ap-panel-label .ap-icon {
    width: 33px;
    height: 33px;
    flex-basis: 33px;
  }
  .ap-panel-label .ap-icon svg {
    width: 16px;
  }
  .ap-panel-label h3 {
    font-size: 14px;
  }
  .ap-panel-label > div > span {
    font-size: 10px;
  }
  .ap-status {
    font-size: 9px;
    padding: 4px 6px;
    gap: 4px;
  }
  .ap-identity-main {
    grid-template-columns: minmax(96px,125px) minmax(0,1fr);
    gap: 12px;
  }
  .ap-identity-info h3 {
    font-size: 24px;
  }
  .ap-identity-info p,.ap-check-info p {
    font-size: 11px;
    line-height: 1.55;
  }
  .ap-art-tag {
    font-size: 8px;
    bottom: 5px;
    left: 5px;
  }
  .ap-art-corner {
    width: 19px;
    height: 19px;
    top: 5px;
    right: 5px;
  }
  .ap-art-corner svg {
    width: 11px;
    height: 11px;
  }
  .ap-inline-tags {
    gap: 4px;
  }
  .ap-inline-tags > span {
    padding: 3px 5px;
    font-size: 9px;
  }
  .ap-copy-field {
    gap: 6px;
    padding: 5px 7px;
    min-height: 36px;
  }
  .ap-copy-content code {
    font-size: 10px;
  }
  .ap-copy-field > svg {
    font-size: 13px;
  }
  .ap-copy-result svg {
    width: 12px;
  }
  .ap-wallet-id {
    margin-top: 8px;
  }
  .ap-facts {
    margin-top: 14px;
    padding-top: 12px;
    gap: 6px;
  }
  .ap-fact {
    padding: 8px;
    gap: 7px;
  }
  .ap-contract-list {
    grid-template-columns: 1fr;
  }
  .ap-checkin-main {
    grid-template-columns: 103px minmax(0,1fr);
    gap: 13px;
  }
  .ap-check-info h3 {
    font-size: 22px;
  }
  .ap-check-reputation {
    font-size: 10px;
  }
  .ap-primary {
    min-height: 44px;
  }
  .ap-gas-note {
    font-size: 10px;
  }
  .ap-stats {
    gap: 8px;
    margin-top: 12px;
  }
  .ap-stat {
    padding: 11px;
  }
  .ap-stat-title {
    font-size: 10px;
    gap: 7px;
  }
  .ap-stat .ap-icon {
    width: 27px;
    height: 27px;
    flex-basis: 27px;
  }
  .ap-stat .ap-icon img {
    width: 17px;
    height: 17px;
  }
  .ap-stat > strong {
    font-size: 23px;
  }
  .ap-stat > small {
    font-size: 10px;
  }
  .ap-ip-banner {
    grid-template-columns: 80px minmax(0,1fr);
    gap: 12px;
    padding: 13px;
  }
  .ap-ip-image {
    width: 80px;
    height: 80px;
  }
  .ap-ip-art-label {
    font-size: 8px;
  }
  .ap-ip-copy h2 {
    font-size: 25px;
  }
  .ap-ip-copy p {
    font-size: 11px;
  }
  .ap-ip-features {
    gap: 5px 8px;
    margin-top: 7px;
  }
  .ap-ip-features > span {
    font-size: 9px;
  }
  .ap-ip-features > span svg {
    width: 11px;
  }
  .ap-ip-action {
    grid-column: 1/-1;
    align-items: center;
  }
  .ap-ip-cta {
    width: 100%;
    min-height: 42px;
  }
  .ap-guide,.ap-tools {
    margin-top: 23px;
  }
  .ap-guide-grid,.ap-tools-grid {
    gap: 8px;
  }
  .ap-guide-item {
    padding: 12px;
  }
  .ap-guide-item h3 {
    font-size: 13px;
  }
  .ap-guide-item p {
    font-size: 11px;
  }
  .ap-guide-item .ap-icon {
    width: 33px;
    height: 33px;
    flex-basis: 33px;
  }
  .ap-quick-link {
    grid-template-columns: 28px minmax(0,1fr);
    padding: 9px;
    gap: 8px;
  }
  .ap-quick-link .ap-icon {
    width: 28px;
    height: 28px;
    flex-basis: 28px;
  }
  .ap-quick-link .ap-icon svg {
    width: 15px;
  }
  .ap-quick-arrow {
    display: none;
  }
  .ap-quick-link strong {
    font-size: 11px;
  }
  .ap-quick-link small {
    font-size: 10px;
  }
  .ap-section-link {
    font-size: 11px;
  }
  .ap-alert {
    flex-wrap: wrap;
    padding: 12px;
  }
  .ap-alert > div {
    flex: 1;
    min-width: 0;
  }
  .ap-alert .ap-secondary {
    width: 100%;
    margin-left: 0;
  }
  .ap-footer {
    flex-wrap: wrap;
    padding: 12px;
    gap: 10px;
  }
  .ap-footer-links {
    order: 3;
    width: 100%;
    gap: 14px;
  }
  .ap-socials {
    gap: 4px;
  }
  .ap-socials a {
    width: 28px;
    height: 28px;
  }
  #agent-dashboard {
    scroll-margin-top: 128px;
  }
}

/* Keep the brand and controls on one line on narrow phones. The accessible
   button names still expose the wallet and current network. */
@media (max-width: 540px) {
  .ap-wallet-network,.ap-wallet-account {
    width: 37px;
    min-width: 37px;
    max-width: 37px;
    padding: 0;
  }
  .ap-wallet-network > span,.ap-wallet-account > span,
  .ap-wallet-network > svg:last-child:not(:first-child),
  .ap-wallet-account > svg:last-child:not(:first-child) {
    display: none;
  }
  .ap-wallet-network > img,
  .ap-wallet-network > svg:first-child,
  .ap-wallet-account > svg:first-child {
    width: 17px;
    height: 17px;
    flex-basis: 17px;
  }
  .ap-menu-trigger.ap-menu-mobile {
    width: 37px;
    padding: 0;
  }
  .ap-connect-full {
    display: none;
  }
  .ap-connect-short {
    display: inline;
  }
  .ap-wallet-connect svg:last-child:not(:first-child) {
    display: none;
  }
  #agent-dashboard {
    scroll-margin-top: 126px;
  }
}

@media (max-width: 380px) {
  .ap-header-inner {
    gap: 5px;
  }
  .ap-brand strong {
    font-size: 13px;
  }
  .ap-brand small {
    font-size: 9px;
  }
  .ap-brand-mark {
    width: 32px;
    height: 32px;
    flex-basis: 32px;
  }
  .ap-brand {
    gap: 6px;
  }
  .ap-wallet-area {
    gap: 4px;
  }
}

@media (max-width: 350px) {
  .ap-shell {
    padding-inline: 11px;
  }
  .ap-compact-gm {
    display: none;
  }
  .ap-identity-main {
    grid-template-columns: 1fr;
  }
  .ap-agent-art {
    max-width: 160px;
  }
  .ap-hero-actions {
    flex-direction: column;
    align-items: stretch;
  }
  .ap-ip-banner {
    grid-template-columns: 1fr;
  }
  .ap-ip-action {
    grid-column: 1;
  }
}

/* ================= Agent Protocol / Refined Edition =================
   Keep the two transactional cards, flatten supporting sections and
   retain the established chain theme and permanent Genesis gold.
   All additions are scoped to this page.
   ================================================================== */
.ap-main {
  padding-top: 25px;
  padding-bottom: 20px;
}
.ap-header-inner {
  gap: 12px;
}
.ap-nav {
  gap: 3px;
  border-radius: 12px;
}
.ap-nav .ap-nav-link,
.ap-nav .ap-menu-trigger.chakra-button {
  min-height: 37px;
  height: 37px;
  padding-inline: 9px;
  font-size: 12px;
}
.ap-nav .ap-nav-ip { height: 37px; min-height: 37px; }
.ap-wallet-btn > span {
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 116px;
}
.ap-wallet-btn:disabled {
  transform: none;
  opacity: .7;
}
@media (min-width: 1360px) and (max-width: 1399px) {
  .ap-header-inner {
    grid-template-columns: minmax(0,1fr) max-content minmax(0,1fr);
    min-height: 72px;
    padding-block: 0;
  }
  .ap-header-inner > .ap-brand { grid-column:1; grid-row:1; }
  .ap-nav { grid-column:2; grid-row:1; }
  .ap-wallet-area { grid-column:3; grid-row:1; }
  #agent-dashboard { scroll-margin-top: 94px; }
}
.ap-intro {
  grid-template-columns: minmax(0,1.48fr) minmax(330px,.82fr);
  gap: 36px;
  margin-bottom: 24px;
}
.ap-intro h1 {
  font-size: clamp(32px,3.55vw,55px);
  line-height: 1.09;
  letter-spacing: -.055em;
  margin-block: 10px 9px;
}
.ap-intro-copy > p {
  max-width: 660px;
  font-size: 14px;
  line-height: 1.58;
  text-wrap: pretty;
}
.ap-hero-actions { margin-top: 15px; }
.ap-hero-cta,.ap-hero-secondary { min-height: 42px; }
.ap-network-panel {
  padding: 14px 16px 13px;
  border-radius: 14px;
  background:
    radial-gradient(ellipse at 9% 0%,color-mix(in srgb,var(--accent) 15%,transparent),transparent 65%),
    linear-gradient(145deg,#202735,#131923);
  box-shadow: inset 0 1px 0 #ffffff13,0 8px 26px #0003;
}
.ap-network-title { margin-bottom: 8px; }
.ap-network-current {
  margin-bottom: 10px;
  padding: 4px 0 10px;
  background: transparent;
  border: 0;
  box-shadow: none;
  border-radius: 0;
  border-bottom: 1px solid #ffffff13;
  gap: 11px;
}
.ap-network-logo {
  width: 44px;
  height: 44px;
  flex-basis: 44px;
  border-radius: 12px;
}
.ap-network-logo img { width: 31px; height: 31px; }
.ap-network-orbit { opacity: .36; border-radius: 10px; }
.ap-network-current-copy strong { font-size: 23px; }
.ap-network-eth { align-self: center; }
.ap-network-list {
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid #3b4658;
  background: #101621;
}
.ap-chain {
  border-radius: 7px;
  min-height: 48px;
  padding: 6px 3px;
  gap: 4px;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
.ap-chain img { width: 21px; height: 21px; }
.ap-chain-active {
  border-color: color-mix(in srgb,var(--chain-color) 66%,#303b4e);
  background: linear-gradient(145deg,color-mix(in srgb,var(--chain-color) 22%,#252f40),#18202e);
}
.ap-network-hint { margin-top: 8px !important; }
.ap-dashboard { gap: 14px; }
.ap-panel { padding: 19px; }
.ap-panel-top { margin-bottom: 14px; }
.ap-identity-main {
  grid-template-columns: minmax(120px,163px) minmax(0,1fr);
  gap: 18px;
}
.ap-checkin-main {
  grid-template-columns: minmax(96px,125px) minmax(0,1fr);
  margin-bottom: 13px;
  gap: 16px;
}
.ap-facts {
  margin-top: 14px;
  padding-top: 10px;
  gap: 5px 16px;
}
.ap-fact {
  padding: 6px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  gap: 9px;
}
.ap-fact-copy { font-size: 11px; }
.ap-fact-icon { color: color-mix(in srgb,var(--accent-hi) 86%,white); }
.ap-contract-details { margin-top: 9px; padding-top: 9px; }
.ap-cooldown { padding: 10px 12px; }
.ap-fee { margin: 10px 0 8px; }
.ap-panel:hover::before {
  animation: ap-refined-edge 1.4s ease both;
}
@keyframes ap-refined-edge {
  from { opacity: .65; }
  45% { opacity: 1; }
  to { opacity: .85; }
}

/* Share the selected network without altering or exposing unrelated query parameters. */
.ap-network-share {
  display:inline-flex;
  align-items:center;
  gap:5px;
  min-height:30px;
  padding:0 8px;
  border:1px solid #435063;
  border-radius:7px;
  background:#161e2a;
  color:#c1cede;
  font-size:11px !important;
  font-weight:650 !important;
  transition:border-color .2s, color .2s, background .2s;
}
.ap-network-share svg { width:13px; height:13px; color:var(--accent-hi); }
.ap-network-share:hover { border-color:var(--accent); color:white; background:#243043; }

/* One compact network statistics band, instead of four standalone cards. */
.ap-stats {
  display: grid;
  grid-template-columns: minmax(154px,.91fr) repeat(3,minmax(0,1fr));
  align-items: stretch;
  gap: 0;
  padding: 10px 6px;
  border-block: 1px solid #354052;
  margin-top: 14px;
  background: linear-gradient(90deg,color-mix(in srgb,var(--accent) 6%,#151b25),#13192488);
  border-radius: 0;
}
.ap-stat-context {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 15px;
  min-width: 0;
}
.ap-stat-context > img {
  width: 29px;
  height: 29px;
  object-fit: contain;
  flex: 0 0 29px;
  border-radius: 50%;
}
.ap-stat-context div { min-width: 0; }
.ap-stat-context small {
  display: block;
  color: #a4b2c7;
  font-size: 11px;
}
.ap-stat-context strong {
  display: block;
  color: var(--accent-hi);
  font-size: 16px;
  font-weight: 730;
  line-height: 1.35;
}
.ap-stat {
  border: 0;
  border-left: 1px solid #394252;
  border-radius: 0;
  background: none;
  box-shadow: none;
  overflow: visible;
  display: grid;
  grid-template-columns: minmax(0,1fr);
  padding: 3px 17px;
  align-content: center;
  transition: none;
}
.ap-stat::after { display: none; }
.ap-stat:hover { transform:none; box-shadow:none; border-color:#394252; }
.ap-stat-title { font-size: 11px; gap: 6px; }
.ap-stat .ap-icon {
  width: 16px;
  height: 16px;
  flex-basis: 16px;
  border: 0;
  background: transparent;
  box-shadow: none;
}
.ap-stat .ap-icon svg { width: 13px; height: 13px; }
.ap-stat > strong {
  margin: 3px 0 1px;
  line-height: 1.2;
  font-size: clamp(19px,1.9vw,26px);
  font-weight: 760;
}
.ap-stat > small { font-size: 10px; }

/* Genesis — a focused collection showcase, not a second dashboard. */
.ap-ip-banner {
  grid-template-columns: minmax(112px,144px) minmax(0,1fr) minmax(294px,.75fr);
  align-items: center;
  gap: 21px;
  margin-top: 19px;
  padding: 17px 19px;
  background:
    radial-gradient(ellipse at 0% 0%,#8d643624,transparent 58%),
    linear-gradient(122deg,#302b2c,#1c202b 48%,#201d21);
  border-color: #b28b585e;
  box-shadow: inset 0 1px 0 #f4d29315,0 8px 22px #0003;
}
.ap-ip-banner::before {
  left: 8%; right: 8%;
  opacity: .75;
  background: linear-gradient(90deg,transparent,#e0af69 31%,#f8e0b5 49%,#b49bb5 70%,transparent);
}
.ap-ip-image { width: 100%; height: auto; aspect-ratio: 1; }
.ap-ip-copy { align-self:center; min-width:0; }
.ap-ip-eyebrow {
  display:flex;
  align-items:center;
  gap:6px;
  color:#e7c68e;
  font-size:11px;
  font-weight:680;
}
.ap-ip-eyebrow img { width:17px; height:17px; object-fit:contain; border-radius:50%; }
.ap-ip-eyebrow span { width:3px; height:3px; border-radius:50%; background:#d8b576; }
.ap-ip-copy h2 {
  font-size: clamp(21px,2.1vw,30px);
  line-height: 1.16;
  margin-block: 7px;
  letter-spacing: -.043em;
}
.ap-ip-copy h2 span { color: #e8c38b; }
.ap-ip-copy p {
  max-width: 640px;
  font-size: 12px;
  line-height: 1.55;
  text-wrap: pretty;
  color: #c9c8d2;
}
.ap-ip-roadmap {
  display:block;
  margin-top:7px;
  color:#aeb3c0;
  font-size:10px;
  line-height:1.4;
}
.ap-ip-detail {
  align-self: stretch;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-left: 18px;
  border-left: 1px solid #ad8e6433;
}
.ap-ip-metrics {
  display: grid;
  grid-template-columns: 1fr 1.05fr .75fr;
  gap: 8px;
  align-items: end;
}
.ap-ip-metrics > div { min-width: 0; }
.ap-ip-metrics > div + div {
  padding-left: 9px;
  border-left: 1px solid #af946c30;
}
.ap-ip-metrics small {
  display: block;
  color: #bdb9be;
  font-size: 10px;
  line-height:1.25;
}
.ap-ip-metrics strong {
  display: block;
  margin-top: 3px;
  color: #f5d69f;
  font-size:clamp(17px,1.5vw,24px);
  font-weight:760;
  line-height:1.2;
  letter-spacing:-.03em;
  font-variant-numeric:tabular-nums;
  overflow-wrap:anywhere;
}
.ap-ip-metrics strong > span { font-size: 10px; color: #cbc0b3; letter-spacing:0; }
.ap-ip-metrics strong.ap-ip-standard { color: #e5e3e7; font-size: 15px; letter-spacing:-.02em; }
.ap-ip-supply { margin-top: 9px; }
.ap-ip-supply-row {
  display: flex; justify-content: space-between; gap: 8px;
  align-items: center; font-size: 11px; color: #c9c5cd;
}
.ap-ip-supply-row strong { color: #f5d69f; font-variant-numeric: tabular-nums; }
.ap-ip-meter {
  height: 6px;
  margin: 5px 0 2px;
  background: #100f17;
  border: 1px solid #c7b09132;
  border-radius: 6px;
  overflow: hidden;
}
.ap-ip-meter > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg,#bd9255,#f3d298);
  transition: width .45s ease;
}
.ap-ip-verify {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:6px;
  color:#edc58d;
  font-size:10px;
}
.ap-ip-verify[data-verified="true"] { color:#91dbbd; }
.ap-ip-verify > span { display:inline-flex; align-items:center; gap:5px; }
.ap-ip-verify svg { width:12px; height:12px; }
.ap-ip-refresh {
  background:transparent;
  border:0;
  color:#aeb8c9;
  width:26px;
  height:26px;
  display:grid;
  place-items:center;
  border-radius:5px;
  padding:0;
}
.ap-ip-refresh:hover:not(:disabled) { background:#f0d7b013; color:#f8dfaf; }
.ap-ip-refresh:disabled { opacity:.5; }
.ap-ip-detail .ap-ip-cta {
  min-height: 35px;
  margin-top: 5px;
  justify-content: center;
  font-size: 12px;
  border-radius:8px;
  width:100%;
  transition: box-shadow .22s, transform .22s;
}
.ap-ip-detail .ap-ip-cta:hover { transform:translateY(-1px); }
.ap-ip-detail .ap-ip-cta svg { width:14px; height:14px; }

/* Transparent four-step guide, with connecting arrows rather than boxes. */
.ap-guide,.ap-tools { margin-top: 22px; }
.ap-guide .ap-section-title,.ap-tools .ap-section-title { margin-bottom: 9px; }
.ap-guide .ap-section-title h2,.ap-tools .ap-section-title h2 { font-size: 18px; }
.ap-guide-grid {
  gap: 0;
  border-block: 1px solid #333c4b;
  padding: 12px 0;
}
.ap-guide-item {
  overflow: visible;
  padding: 5px 20px 5px 10px;
  border:0;
  border-radius:0;
  background:transparent;
  box-shadow:none;
  transition:none;
}
.ap-guide-item::after { display:none; }
.ap-guide-item:hover { transform:none; box-shadow:none; }
.ap-guide-top { justify-content:space-between; gap:12px; }
.ap-guide-item .ap-icon {
  width:30px; height:30px; flex-basis:30px;
  border-radius:8px;
  box-shadow:none;
}
.ap-guide-item .ap-icon svg { width:15px; height:15px; }
.ap-guide-arrow { color:#68788e; margin-right:4px; }
.ap-guide-item h3 { margin:7px 0 3px; font-size:13px; }
.ap-guide-item p { font-size:11px; line-height:1.4; max-width:240px; }

/* One link row, no extra cards or decorative labels. */
.ap-tools-grid {
  grid-template-columns:repeat(5,minmax(0,1fr));
  gap:0;
  padding: 2px 0 10px;
  border-bottom:1px solid #343e4e;
}
.ap-quick-link {
  display:grid;
  grid-template-columns:27px minmax(0,1fr) 12px;
  padding:10px 9px;
  gap:8px;
  border:0;
  border-radius:7px;
  background:none;
  box-shadow:none;
  transition:background .22s, color .22s;
}
.ap-quick-link .ap-icon {
  width:27px; height:27px; flex-basis:27px;
  border:0; border-radius:7px;
  background:color-mix(in srgb,var(--tone) 11%,transparent);
  box-shadow:none;
}
.ap-quick-link .ap-icon svg { width:15px; height:15px; }
.ap-quick-link strong { font-size:12px; }
.ap-quick-link small { margin-top:2px; font-size:10px; }
.ap-quick-link:hover {
  transform:none;
  box-shadow:none;
  background:color-mix(in srgb,var(--tone) 7%,#171c27);
}
.ap-quick-arrow { width:12px; height:12px; }
.ap-footer {
  margin-top:18px;
  padding:10px 0 5px;
  border:0;
  border-radius:0;
  box-shadow:none;
  background:transparent;
}
.ap-socials a {
  background:transparent;
  border-color:transparent;
}
.ap-footer-credit {
  margin-top:6px !important;
  color:#8996aa;
  text-align:center;
  font-size:10px;
}

/* Mid-width layouts retain two cards where they can remain readable.
   Genesis uses a compact two-row layout on tablets, then a single
   column of metrics/CTA on smaller devices. */
@media (max-width: 1190px) {
  .ap-intro { gap:22px; grid-template-columns:minmax(0,1.28fr) minmax(310px,.82fr); }
  .ap-intro h1 { font-size:clamp(32px,3.8vw,48px); }
  .ap-identity-main { grid-template-columns:minmax(107px,132px) minmax(0,1fr); gap:13px; }
  .ap-checkin-main { grid-template-columns:minmax(94px,110px) minmax(0,1fr); gap:12px; }
  .ap-ip-banner { grid-template-columns:minmax(97px,122px) minmax(0,1fr) minmax(260px,.78fr); gap:15px; }
  .ap-ip-detail { padding-left:13px; }
  .ap-ip-copy h2 { font-size:24px; }
  .ap-stat { padding-inline:13px; }
  .ap-quick-link { grid-template-columns:25px minmax(0,1fr); padding:8px; gap:6px; }
  .ap-quick-arrow { display:none; }
}
@media (max-width: 900px) {
  .ap-main { padding-top:21px; }
  .ap-intro { grid-template-columns:1fr; gap:17px; margin-bottom:20px; }
  .ap-intro h1 { font-size:clamp(32px,6.1vw,50px); }
  .ap-network-panel { padding:12px 14px; }
  .ap-network-list { gap:3px; }
  .ap-chain { flex-direction:row; min-height:40px; }
  .ap-dashboard { grid-template-columns:1fr; gap:12px; }
  .ap-identity-main { grid-template-columns:minmax(115px,160px) minmax(0,1fr); gap:16px; }
  .ap-checkin-main { grid-template-columns:minmax(100px,125px) minmax(0,1fr); gap:14px; }
  .ap-stats { grid-template-columns:repeat(2,minmax(0,1fr)); padding:4px; }
  .ap-stat-context,.ap-stat { padding:10px 13px; }
  .ap-stats > :nth-child(3) { border-left:0; }
  .ap-stats > :nth-child(n+3) { border-top:1px solid #394252; }
  .ap-ip-banner { grid-template-columns:minmax(100px,124px) minmax(0,1fr); gap:13px; }
  .ap-ip-detail { grid-column:1/-1; border-left:0; border-top:1px solid #ad8e6433; padding:11px 0 0; }
  .ap-ip-metrics { grid-template-columns:repeat(3,minmax(0,1fr)); }
  .ap-ip-detail .ap-ip-cta { min-height:40px; }
  .ap-guide-grid { grid-template-columns:repeat(2,minmax(0,1fr)); row-gap:10px; }
  .ap-guide-item { padding:4px 13px 6px; }
  .ap-guide-item:nth-child(even) .ap-guide-arrow { display:none; }
  .ap-tools-grid { grid-template-columns:repeat(3,minmax(0,1fr)); }
}
@media (max-width: 600px) {
  .ap-header-inner { gap:7px; }
  .ap-main { padding-top:19px; }
  .ap-intro h1 { font-size:clamp(29px,7.45vw,40px); margin-block:10px 7px; }
  .ap-intro-copy > p { font-size:13px; }
  .ap-hero-actions { margin-top:12px; }
  .ap-network-panel { padding:11px 12px; }
  .ap-network-logo { width:39px; height:39px; flex-basis:39px; border-radius:10px; }
  .ap-network-logo img { width:27px; height:27px; }
  .ap-network-current-copy strong { font-size:21px; }
  .ap-network-list { gap:1px; }
  .ap-chain { flex-direction:column; gap:3px; min-height:46px; padding:5px 2px; }
  .ap-chain img { width:21px; height:21px; }
  .ap-panel { padding:13px; }
  .ap-panel-top { margin-bottom:12px; gap:8px; }
  .ap-identity-main { grid-template-columns:minmax(86px,116px) minmax(0,1fr); gap:12px; }
  .ap-checkin-main { grid-template-columns:minmax(84px,103px) minmax(0,1fr); gap:10px; }
  .ap-facts { margin-top:10px; gap:4px 8px; }
  .ap-fact { padding:4px 0; gap:6px; }
  .ap-fact-copy { font-size:10px; }
  .ap-stat-context,.ap-stat { padding:9px 10px; }
  .ap-stat-title { font-size:10px; }
  .ap-stat > strong { font-size:22px; }
  .ap-ip-banner { grid-template-columns:78px minmax(0,1fr); gap:10px; padding:13px; }
  .ap-ip-copy h2 { font-size:21px; margin-block:5px; }
  .ap-ip-copy p { font-size:11px; }
  .ap-ip-roadmap { font-size:10px; }
  .ap-ip-art-label { font-size:8px; }
  .ap-ip-detail { padding-top:10px; }
  .ap-ip-metrics strong { font-size:21px; }
  .ap-ip-metrics strong.ap-ip-standard { font-size:15px; }
  .ap-guide,.ap-tools { margin-top:19px; }
  .ap-guide-grid { padding:9px 0; }
  .ap-guide-item { padding:4px 8px; }
  .ap-guide-item h3 { font-size:12px; }
  .ap-guide-item p { font-size:11px; }
  .ap-tools-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .ap-quick-link { padding:9px 5px; }
  .ap-footer-links { gap:10px; }
}
@media (max-width: 350px) {
  .ap-ip-banner { grid-template-columns:1fr; }
  .ap-ip-image { width:106px; }
  .ap-identity-main { grid-template-columns:1fr; }
  .ap-agent-art { max-width:125px; }
  .ap-ip-metrics { gap:5px; }
  .ap-ip-metrics > div + div { padding-left:5px; }
}

@media (prefers-reduced-motion: reduce) {
  .ap-home *, .ap-home *::before, .ap-home *::after,
  .ap-header::after, .ap-menu-list, .ap-menu-list * {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;
