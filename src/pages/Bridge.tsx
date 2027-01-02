// src/pages/Bridge.tsx — Agent Protocol / Bridge Classic Mainnet Edition — verified wallet switching
import {
  Box, Container, Flex, Heading, Text, VStack, HStack, Badge, Link, SimpleGrid,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { ExternalLinkIcon } from "@chakra-ui/icons";
import { motion } from "framer-motion";
import { ConnectButton, useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, useChainId, type Config } from "wagmi";
import { getConnectorClient, switchChain as switchWagmiChain } from "wagmi/actions";
import { getChainId as getClientChainId } from "viem/actions";
import { EVM } from "@lifi/sdk";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { LiFiWidget, useAvailableChains, useWidgetEvents, WidgetEvent, type WidgetConfig } from "@lifi/widget";
import { convertExtendedChain, isExtendedChain } from "@lifi/wallet-management";
import {
  useMemo, useEffect, useState, useRef, useCallback, Component,
  type ReactNode, type CSSProperties, type MouseEvent,
} from "react";
import {
  FiActivity, FiAlertCircle, FiAlertTriangle, FiHome,
  FiArrowRight, FiArrowUpRight, FiCheckCircle, FiChevronDown,
  FiClock, FiCreditCard, FiGlobe, FiInfo, FiLayers,
  FiRefreshCw, FiRepeat, FiSearch, FiShield, FiX, FiZap,
} from "react-icons/fi";
import { useFixScroll } from "../hooks/useFixScroll";
import { config } from "../wagmi";

const MotionBox = motion(Box);

const LIFI_API_KEY = (import.meta as any).env?.VITE_LIFI_API_KEY as string | undefined;
if (!LIFI_API_KEY) {
  const message =
    "VITE_LIFI_API_KEY is not set. Add it to your .env file (request a key at https://apidocs.li.fi/). " +
    "Without it, the LI.FI widget runs on a shared/rate-limited tier.";
  if ((import.meta as any).env?.PROD) {
    throw new Error(`[Bridge] ${message}`);
  } else {
    console.warn(`[Bridge] ${message}`);
  }
}

// Keep the existing execution configuration and fee (0.1%).
const PLATFORM_FEE = 0.001;
const DEFAULT_FROM_CHAIN = 1868;
// Bridge only: all testnets found in the existing wagmi/GM setup, plus common test IDs.
// The provider's explicit mainnet flag is additionally required for every route chain.
const BRIDGE_TEST_CHAIN_IDS = new Set<number>([
  84532, 421614, 11155420, 5042002, 4441, 10778, 91342,
  11155111, 17000, 560048, 5, 80001, 80002, 43113, 97, 10200, 1946, 763373,
]);
interface BridgeChainMetadata {
  id: number;
  name?: string;
  mainnet?: boolean;
  testnet?: boolean;
  isTestnet?: boolean;
  chainType?: string;
}
function isBridgeMainnet(chain: BridgeChainMetadata): boolean {
  return chain.mainnet === true && !BRIDGE_TEST_CHAIN_IDS.has(chain.id)
    && chain.testnet !== true && chain.isTestnet !== true
    && !/(?:testnet|test net|sepolia|devnet|goerli|holesky|hoodi|liteforge|maculatus)/i.test(chain.name ?? "");
}
// The widget v3.40 SDK uses sdkConfig.providers, not walletManagement.switchChain.
// Never trust Wagmi's cached chain during execution: ask the active connector.
function getActiveBridgeConnection(wagmiConfig: Config) {
  const { current, connections, status } = wagmiConfig.state;
  const connection = current ? connections.get(current) : undefined;
  if (status !== "connected" || !connection?.accounts[0]) {
    throw new Error("Connect your wallet before continuing.");
  }
  return { uid: current!, connector: connection.connector, account: connection.accounts[0] };
}

type ActiveBridgeConnection = ReturnType<typeof getActiveBridgeConnection>;

function assertActiveBridgeConnection(wagmiConfig: Config, expected: ActiveBridgeConnection) {
  const current = getActiveBridgeConnection(wagmiConfig);
  if (current.uid !== expected.uid || current.connector !== expected.connector
    || current.account.toLowerCase() !== expected.account.toLowerCase()) {
    throw new Error("The connected wallet changed. Review your route again.");
  }
}

// Reconcile only the actual, verified network of the same active wallet. No
// connector replacement, reconnect, or speculative updates to global state.
async function readVerifiedBridgeChain(wagmiConfig: Config, expected: ActiveBridgeConnection) {
  assertActiveBridgeConnection(wagmiConfig, expected);
  const accounts = await expected.connector.getAccounts();
  const actual = await expected.connector.getChainId();
  assertActiveBridgeConnection(wagmiConfig, expected);
  if (!accounts[0] || accounts[0].toLowerCase() !== expected.account.toLowerCase()) {
    throw new Error("The wallet account changed. Review your route again.");
  }
  if (!Number.isSafeInteger(actual) || actual <= 0) {
    throw new Error("Could not verify the wallet network.");
  }
  const state = wagmiConfig.state;
  // Some wallets deliver chainChanged late or not at all. Publish the chain
  // only after getChainId returns it; leave every other connection untouched.
  if (state.connections.get(expected.uid)?.chainId !== actual
      || (wagmiConfig.chains.some(chain => chain.id === actual) && state.chainId !== actual)) {
    expected.connector.emitter.emit("change", { chainId: actual });
    assertActiveBridgeConnection(wagmiConfig, expected);
    // If a connector has a missing change listener, repair just its state.
    wagmiConfig.setState(current => {
      const connection = current.connections.get(expected.uid);
      if (current.status !== "connected" || current.current !== expected.uid
          || connection?.connector !== expected.connector
          || connection.accounts[0]?.toLowerCase() !== expected.account.toLowerCase()) return current;
      const configured = wagmiConfig.chains.some(chain => chain.id === actual);
      if (connection.chainId === actual && (!configured || current.chainId === actual)) return current;
      return {
        ...current,
        chainId: configured ? actual : current.chainId,
        connections: new Map(current.connections).set(expected.uid, { ...connection, chainId: actual }),
      };
    });
  }
  return actual;
}

async function verifiedBridgeWalletClient(
  wagmiConfig: Config,
  isAllowed: (chainId: number) => boolean,
  targetChainId?: number,
) {
  // Reject unsupported targets BEFORE requesting any wallet action.
  if (targetChainId !== undefined && !isAllowed(targetChainId)) {
    throw new Error("Select a supported mainnet network for bridging.");
  }
  const active = getActiveBridgeConnection(wagmiConfig);
  let actual = await readVerifiedBridgeChain(wagmiConfig, active);
  if (targetChainId !== undefined && actual !== targetChainId) {
    // Use the real connector switch and its wallet confirmation. Never switch
    // to the destination simply because the user selected it in the form.
    await switchWagmiChain(wagmiConfig, { chainId: targetChainId, connector: active.connector });
    // The connector may resolve before its chainChanged event propagates.
    // Wait for the wallet RPC itself to confirm the requested chain.
    for (let attempt = 0; attempt < 20; attempt++) {
      actual = await readVerifiedBridgeChain(wagmiConfig, active);
      if (actual === targetChainId) break;
      if (attempt < 19) await new Promise(resolve => setTimeout(resolve, 150));
    }
    if (actual !== targetChainId) {
      throw new Error("The requested network has not been confirmed by your wallet.");
    }
  }
  if (!isAllowed(actual) || !wagmiConfig.chains.some(chain => chain.id === actual)) {
    throw new Error("Switch your wallet to a supported mainnet to continue.");
  }
  // An explicit connector, account and confirmed chain avoid constructing
  // a client on Base while the actual connector is already on Unichain.
  const client = await getConnectorClient(wagmiConfig, {
    connector: active.connector,
    account: active.account,
    chainId: actual,
    assertChainId: true,
  });
  assertActiveBridgeConnection(wagmiConfig, active);
  if (client.chain?.id !== actual || await getClientChainId(client) !== actual
      || await readVerifiedBridgeChain(wagmiConfig, active) !== actual
      || client.account?.address.toLowerCase() !== active.account.toLowerCase()) {
    throw new Error("The wallet network or account changed. Review your route again.");
  }
  return client;
}

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const parseChainId = (value: string | null): number | undefined => {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};
const LIFI_API_BASE_URL = "https://li.quest/v1";
const LIFI_INTEGRATOR = "PulseVault";
const FEE_LABEL = `${(PLATFORM_FEE * 100).toFixed(1)}%`;

type TransferState = "completed" | "pending" | "failed" | "refunded" | "partial" | "unknown";

interface BridgeHistoryEntry {
  id: string;
  timestamp: number;
  fromChainId?: number;
  toChainId?: number;
  fromSymbol?: string;
  toSymbol?: string;
  fromAmountUSD?: string;
  toAmountUSD?: string;
  txLink?: string;
  state: TransferState;
}
interface HistoryState {
  wallet: string;
  entries: BridgeHistoryEntry[];
  loading: boolean;
  error: string | null;
}

function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function transferState(status: unknown, substatus: unknown): TransferState {
  if (status === "FAILED") return "failed";
  if (status === "PENDING") return "pending";
  if (status === "DONE") {
    if (substatus === "REFUNDED") return "refunded";
    if (substatus === "PARTIAL") return "partial";
    return "completed";
  }
  return "unknown";
}

const mapTransferToEntry = (t: any): BridgeHistoryEntry => {
  const sending = t?.sending ?? {};
  const receiving = t?.receiving ?? {};
  return {
    id: t?.transactionId || sending?.txHash || `${sending?.timestamp ?? 0}-${sending?.chainId ?? 0}-${receiving?.chainId ?? 0}`,
    timestamp: sending?.timestamp ? Number(sending.timestamp) * 1000 : 0,
    fromChainId: sending?.chainId,
    toChainId: receiving?.chainId,
    fromSymbol: sending?.token?.symbol,
    toSymbol: receiving?.token?.symbol,
    fromAmountUSD: sending?.amountUSD,
    toAmountUSD: receiving?.amountUSD,
    txLink: safeHttpsUrl(t?.lifiExplorerLink) || safeHttpsUrl(sending?.txLink),
    state: transferState(t?.status, t?.substatus),
  };
};

const fetchLifiTransactionHistory = async (
  wallet: string,
  signal: AbortSignal,
): Promise<BridgeHistoryEntry[]> => {
  const tenYearsAgo = new Date();
  tenYearsAgo.setFullYear(tenYearsAgo.getFullYear() - 10);
  const url = new URL(`${LIFI_API_BASE_URL}/analytics/transfers`);
  url.searchParams.set("integrator", LIFI_INTEGRATOR);
  url.searchParams.set("wallet", wallet);
  url.searchParams.set("fromTimestamp", Math.floor(tenYearsAgo.getTime() / 1000).toString());
  url.searchParams.set("toTimestamp", Math.floor(Date.now() / 1000).toString());
  const headers: Record<string, string> = { "x-lifi-integrator": LIFI_INTEGRATOR };
  if (LIFI_API_KEY) headers["x-lifi-api-key"] = LIFI_API_KEY;
  const response = await fetch(url.toString(), { headers, signal });
  if (!response.ok) throw new Error(`LI.FI history request failed (${response.status})`);
  const data = await response.json();
  if (!Array.isArray(data?.transfers)) throw new Error("Invalid LI.FI history response");
  const entries = data.transfers.map(mapTransferToEntry) as BridgeHistoryEntry[];
  // Keep the original cap of 20 recent transfers, deduplicating by transfer identifier.
  const sorted = entries.sort((a, b) => b.timestamp - a.timestamp);
  return [...new Map(sorted.map(entry => [entry.id, entry])).values()]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 20);
};

function formatTimeAgo(timestamp: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return "Date unavailable";
  const diffMin = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h ago`;
  return `${Math.floor(diffH / 24)}d ago`;
}
function formatUsd(value?: string): string | undefined {
  if (value === undefined || value === null || String(value).trim() === "") return;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(amount);
}

// Colors adapt to the wallet's chain, without changing the route or token configuration.
interface ChainPalette {
  accent: string;
  glow: string;
  widget: string;
}
const PALETTES: Record<number, [string, string]> = {
  1868: ["#40c9e6", "#65b9ec"], // Soneium
  57073: ["#9564f5", "#b397fb"], // Ink
  10: ["#ff5269", "#ff8c9b"], // Optimism
  8453: ["#4c83ff", "#8baaff"], // Base
  130: ["#f74eca", "#f89ee7"], // Unichain
  1: ["#91a7ee", "#b3c2f5"], // Ethereum
  42161: ["#4badf3", "#9bd0fb"], // Arbitrum
  137: ["#ad78fc", "#c5a5fa"], // Polygon
  56: ["#f0c855", "#f6d980"], // BNB Chain
  143: ["#a58af8", "#c5adff"], // Monad
  480: ["#7fc5e2", "#a9e3f1"], // World Chain
  2741: ["#53dbad", "#8ee4bf"], // Abstract
  59144: ["#74e0e9", "#b1f0ef"], // Linea
  1329: ["#f9667b", "#f9a0ab"], // Sei
  146: ["#899dff", "#b2c2ff"], // Sonic
  14: ["#f15a99", "#f59bc0"], // Flare
  324: ["#6e93f7", "#a3b8f5"], // zkSync
};
const DEFAULT_PALETTE: ChainPalette = {
  accent: "#40c9e6",
  glow: "rgba(64,201,230,.22)",
  widget: "#65b9ec",
};
function getChainPalette(chainId: number): ChainPalette {
  const colors = PALETTES[chainId];
  return colors ? { accent: colors[0], glow: colors[0] + "36", widget: colors[1] } : DEFAULT_PALETTE;
}
const LOCAL_CHAIN_LOGOS: Record<number, string> = {
  1: "/eth.png",
  1868: "/soneium.png",
  57073: "/ink.png",
  10: "/optimism.png",
  8453: "/base.png",
  130: "/unichain.png",
  42161: "/arbitrum.png",
  56: "/bnb.png",
};

interface NetworkInfo {
  id: number;
  name: string;
  iconUrl?: string;
  logoURI?: string;
}
function ChainLogo({ chain, className }: { chain?: NetworkInfo; className?: string }) {
  const url = chain?.id ? LOCAL_CHAIN_LOGOS[chain.id] || chain.iconUrl || safeHttpsUrl(chain.logoURI) : undefined;
  const [failedUrl, setFailedUrl] = useState<string>();
  if (url && failedUrl !== url) {
    return <img className={className} src={url} alt="" decoding="async" loading="lazy"
      onError={() => setFailedUrl(url)} />;
  }
  return <FiGlobe className={className} aria-hidden="true" />;
}
function prettyAddress(address: string | undefined): string {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Not connected";
}

function RouteLink({
  to,
  navigate,
  className,
  current,
  children,
}: {
  to: string;
  navigate: (path: string) => void;
  className?: string;
  current?: boolean;
  children: ReactNode;
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) return;
    event.preventDefault();
    navigate(to);
  }
  return (
    <a
      href={to}
      className={className}
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
    >
      {children}
    </a>
  );
}

function WalletControls({ onNetwork, allowedIds, catalogReady }: { onNetwork: () => void; allowedIds: readonly number[]; catalogReady: boolean }) {
  return (
    <ConnectButton.Custom>
      {({
        account,
        chain,
        mounted,
        openAccountModal,
        openConnectModal,
      }) => {
        if (!mounted) {
          return <div className="br-wallet-placeholder" aria-hidden="true" />;
        }
        if (!account || !chain) {
          return (
            <button
              type="button"
              className="br-wallet-button br-wallet-connect"
              onClick={openConnectModal}
              aria-label="Connect wallet"
            >
              <FiCreditCard />
              <span className="br-wallet-connect-full">Connect wallet</span>
              <span className="br-wallet-connect-short">Connect</span>
              <FiArrowRight className="br-wallet-chevron" />
            </button>
          );
        }
        const needsNetworkSwitch = !!chain.unsupported || (catalogReady && !allowedIds.includes(chain.id)) || BRIDGE_TEST_CHAIN_IDS.has(chain.id);
        return (
          <>
            <button
              type="button"
              className="br-wallet-button br-wallet-network"
              onClick={onNetwork}
              title={chain.name}
              aria-label={needsNetworkSwitch ? 'Switch network' : 'Change network: ' + chain.name}
            >
              {needsNetworkSwitch ? <FiAlertTriangle /> : (
                chain.iconUrl ? <img src={chain.iconUrl} alt="" /> : <FiGlobe />
              )}
              <span>{needsNetworkSwitch ? 'Switch network' : chain.name}</span>
              <FiChevronDown className="br-wallet-chevron" />
            </button>
            <button
              type="button"
              className="br-wallet-button br-wallet-account"
              onClick={openAccountModal}
              aria-label={'Open wallet account: ' + account.displayName}
            >
              <FiCreditCard />
              <span>{account.displayName}</span>
              <FiChevronDown className="br-wallet-chevron" />
            </button>
          </>
        );
      }}
    </ConnectButton.Custom>
  );
}

function PageHeader({ navigate, onHistory, onDetails, onNetwork, allowedIds, catalogReady }: {
  navigate: (path: string) => void; onHistory: () => void; onDetails: () => void;
  onNetwork: () => void; allowedIds: readonly number[]; catalogReady: boolean;
}) {
  return (
    <header className="br-header">
      <div className="br-header-inner">
        <div className="br-header-identity">
          <RouteLink to="/" navigate={navigate} className="br-brand">
            <img src="/agent.png" alt="" />
            <strong>Agent <span>Protocol</span></strong>
          </RouteLink>
        </div>
        <nav className="br-nav" aria-label="Bridge navigation">
          <RouteLink to="/" navigate={navigate} className="br-nav-link br-nav-overview">
            <FiHome /><span>Overview</span>
          </RouteLink>
          <RouteLink to="/bridge" navigate={navigate} current className="br-nav-link br-nav-current">
            <FiRepeat /><span>Bridge</span>
          </RouteLink>
          <button type="button" className="br-nav-link" onClick={onHistory} aria-haspopup="dialog">
            <FiClock /><span>History</span>
          </button>
          <button type="button" className="br-nav-link" onClick={onDetails} aria-haspopup="dialog">
            <FiInfo /><span>Details</span>
          </button>
        </nav>
        <div className="br-wallet"><WalletControls onNetwork={onNetwork} allowedIds={allowedIds} catalogReady={catalogReady} /></div>
      </div>
    </header>
  );
}

/* --------------------------------------------------------------------------
   Shared controls and status surfaces. No transaction logic is implemented here.
   -------------------------------------------------------------------------- */
type IconComponent = typeof FiActivity;
function PanelHeading({
  icon: Icon, title, description, action,
}: {
  icon: IconComponent; title: string; description?: string; action?: ReactNode;
}) {
  return (
    <div className="br-panel-heading">
      <span className="br-panel-icon"><Icon /></span>
      <div className="br-panel-heading-copy">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="br-panel-heading-action">{action}</div>}
    </div>
  );
}

function QuietButton({
  children, onClick, disabled, className = "", title,
}: {
  children: ReactNode; onClick: () => void; disabled?: boolean; className?: string; title?: string;
}) {
  return <button type="button" className={`br-quiet-button ${className}`} onClick={onClick}
    disabled={disabled} title={title}>{children}</button>;
}



function ConnectAction({ className = "br-primary-button" }: { className?: string }) {
  const { openConnectModal } = useConnectModal();
  return (
    <button type="button" className={className} disabled={!openConnectModal} onClick={openConnectModal}>
      <FiCreditCard /><span>Connect wallet</span><FiArrowRight />
    </button>
  );
}

function EmptyState({
  icon: Icon, title, description, children,
}: {
  icon: IconComponent; title: string; description: string; children?: ReactNode;
}) {
  return (
    <div className="br-empty">
      <span className="br-empty-icon"><Icon /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}

function LoadingRows({ label, count = 2 }: { label: string; count?: number }) {
  return (
    <div className="br-loading-rows" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <div className="br-skeleton-row" key={index} aria-hidden="true">
          <span /><div><i /><i /></div><i />
        </div>
      ))}
    </div>
  );
}



const STATE_LABELS: Record<TransferState, string> = {
  completed: "Completed", pending: "Pending", failed: "Failed",
  refunded: "Refunded", partial: "Partial", unknown: "Unverified",
};
function HistoryStatus({ state }: { state: TransferState }) {
  const Icon = state === "completed" ? FiCheckCircle
    : state === "failed" ? FiAlertCircle : state === "refunded" ? FiRepeat
      : state === "unknown" ? FiInfo : FiClock;
  return <span className="br-history-status" data-status={state}><Icon />{STATE_LABELS[state]}</span>;
}

function getNetwork(
  chains: NetworkInfo[], chainId?: number,
): NetworkInfo | undefined {
  return chainId === undefined ? undefined : chains.find(chain => chain.id === chainId)
    || { id: chainId, name: "Chain " + chainId };
}

function HistoryItem({
  entry, chains, compact = false,
}: { entry: BridgeHistoryEntry; chains: NetworkInfo[]; compact?: boolean }) {
  const from = getNetwork(chains, entry.fromChainId);
  const to = getNetwork(chains, entry.toChainId);
  const fromAmount = formatUsd(entry.fromAmountUSD);
  const toAmount = formatUsd(entry.toAmountUSD);
  const fromName = from?.name || "Unknown network";
  const toName = to?.name || "Unknown network";
  return (
    <article className={`br-transfer${compact ? " br-transfer-compact" : ""}`}>
      <div className="br-transfer-head">
        <span className="br-transfer-avatars" aria-hidden="true">
          <span><ChainLogo chain={from} /></span>
          <span><ChainLogo chain={to} /></span>
        </span>
        <div className="br-transfer-route">
          <div><strong title={fromName}>{fromName}</strong><FiArrowRight /><strong title={toName}>{toName}</strong></div>
          <small>{entry.fromSymbol || "—"} <FiArrowRight /> {entry.toSymbol || "—"}</small>
        </div>
        <HistoryStatus state={entry.state} />
      </div>
      <div className="br-transfer-bottom">
        <span>{formatTimeAgo(entry.timestamp)}</span>
        {fromAmount && <span className="br-transfer-value" title="Source value at indexing">{fromAmount}</span>}
        {entry.txLink && (
          <a href={entry.txLink} target="_blank" rel="noopener noreferrer" aria-label={`View ${fromName} to ${toName} transfer in explorer`}>
            <span>Explorer</span><FiArrowUpRight />
          </a>
        )}
      </div>
      {!compact && toAmount && (
        <div className="br-transfer-received"><span>Destination value at indexing</span><strong>{toAmount}</strong></div>
      )}
    </article>
  );
}

interface HistoryProps {
  connected: boolean;
  entries: BridgeHistoryEntry[];
  chains: NetworkInfo[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function HistoryBody({ connected, entries, chains, loading, error, onRefresh, compact }: HistoryProps & { compact?: boolean }) {
  if (!connected) return (
    <EmptyState icon={FiClock} title="Your transfers" description="Connect your wallet to view your bridge transaction history." />
  );
  if (loading && entries.length === 0) return <LoadingRows label="Loading your transaction history" count={compact ? 2 : 3} />;
  if (error && entries.length === 0) return (
    <EmptyState icon={FiAlertCircle} title="History unavailable" description={error}>
      <QuietButton onClick={onRefresh}><FiRefreshCw /> Retry</QuietButton>
    </EmptyState>
  );
  if (entries.length === 0) return (
    <EmptyState icon={FiActivity} title="No transfers yet" description="Your indexed transfers through this integration will appear here." />
  );
  return (
    <div className="br-transfer-list" aria-busy={loading}>
      {error && <div className="br-notice br-notice-warning"><FiAlertTriangle /><span>Refresh failed. Showing previously loaded history.</span></div>}
      {entries.map(entry => <HistoryItem key={entry.id} entry={entry} chains={chains} compact={compact} />)}
    </div>
  );
}



type HistoryFilter = "all" | TransferState;
function HistoryDrawer({
  open, onClose, address, theme, ...props
}: HistoryProps & {
  open: boolean; onClose: () => void; address?: string; theme: CSSProperties;
}) {
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [query, setQuery] = useState("");
  useEffect(() => { setFilter("all"); setQuery(""); }, [address, open]);

  const filtered = props.entries.filter(entry => {
    const matchesStatus = filter === "all" || entry.state === filter;
    const search = query.trim().toLowerCase();
    const text = [
      getNetwork(props.chains, entry.fromChainId)?.name,
      getNetwork(props.chains, entry.toChainId)?.name,
      entry.fromSymbol, entry.toSymbol, entry.id,
    ].join(" ").toLowerCase();
    return matchesStatus && (!search || text.includes(search));
  });
  return (
    <Drawer isOpen={open} placement="right" onClose={onClose} size="md">
      <DrawerOverlay bg="rgba(5,8,14,.78)" backdropFilter="blur(7px)" />
      <DrawerContent className="br-drawer" style={theme} bg="#111722" borderLeft="1px solid #465269" maxW="520px">
        <div className="br-drawer-accent" aria-hidden="true" />
        <DrawerCloseButton color="#b4c1d4" top={5} right={5} />
        <DrawerHeader className="br-drawer-heading" p={0}>
          <div className="br-drawer-title">
            <span className="br-panel-icon"><FiClock /></span>
            <div><h2>Bridge history</h2><p>{props.connected ? prettyAddress(address) : "Wallet not connected"}</p></div>
          </div>
          <div className="br-drawer-summary">
            <span><strong>{props.connected ? props.entries.length : "—"}</strong> recent transfers</span>
            <QuietButton onClick={props.onRefresh} disabled={!props.connected || props.loading}>
              <FiRefreshCw className={props.loading ? "br-spin" : undefined} /> Refresh
            </QuietButton>
          </div>
        </DrawerHeader>
        <DrawerBody className="br-drawer-content" p={0}>
          {props.connected && props.entries.length > 0 && (
            <div className="br-drawer-filters">
              <div className="br-search">
                <FiSearch />
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search chain, token or transfer…" aria-label="Search transaction history" />
                {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear history search"><FiX /></button>}
              </div>
              <label className="br-filter-select">Status
                <select value={filter} onChange={event => setFilter(event.target.value as HistoryFilter)}>
                  <option value="all">All statuses</option>
                  {Object.entries(STATE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
            </div>
          )}
          {props.entries.length > 0 && filtered.length === 0 ? (
            <EmptyState icon={FiSearch} title="No matching transfers" description="Try a different search or status.">
              <QuietButton onClick={() => { setFilter("all"); setQuery(""); }}>Reset filters</QuietButton>
            </EmptyState>
          ) : <HistoryBody {...props} entries={filtered} />}
          <div className="br-drawer-note"><FiInfo /><span>Showing up to 20 recent transfers reported by LI.FI for this integration. Indexing may lag behind the blockchain; check the explorer for details.</span></div>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

/* --------------------------------------------------------------------------
   Live chain inventory. This lists provider catalog data; it does not promise
   availability of any specific route, nor alter the widget's selected pair.
   -------------------------------------------------------------------------- */
function NetworkDirectory({ chains, loading }: { chains: NetworkInfo[]; loading: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const favorites = [1868, 1, 8453, 10, 42161, 57073, 130, 137];
  const ordered = useMemo(() => [...chains].sort((a, b) => {
    const ai = favorites.indexOf(a.id), bi = favorites.indexOf(b.id);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.name.localeCompare(b.name);
    // The priority list is constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [chains]);
  const filtered = ordered.filter(chain => !query.trim() || chain.name.toLowerCase().includes(query.trim().toLowerCase()) || String(chain.id).includes(query.trim()));
  const visible = expanded ? filtered : ordered.slice(0, 6);
  return (
    <section className="br-panel br-networks-panel" aria-label="Network catalog">
      <PanelHeading icon={FiGlobe} title="Network catalog" description="Networks listed by LI.FI"
        action={chains.length ? <span className="br-count">{chains.length}</span> : undefined} />
      {loading && !chains.length ? <div className="br-directory-content"><LoadingRows label="Loading network catalog" count={2} /></div>
        : !chains.length ? (
          <div className="br-directory-content"><div className="br-notice"><FiInfo /><span>The provider catalog is currently unavailable. Check available networks inside the bridge widget.</span></div></div>
        ) : (
          <div className="br-directory-content">
            {expanded && <div className="br-search">
              <FiSearch /><input type="search" value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Search network or ID…" aria-label="Search network catalog" />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear network search"><FiX /></button>}
            </div>}
            <div className={`br-directory-grid${expanded ? " br-directory-expanded" : ""}`}>
              {visible.map(chain => (
                <div className="br-network" key={chain.id} style={{ "--chain": getChainPalette(chain.id).accent } as CSSProperties}>
                  <span className="br-network-logo"><ChainLogo chain={chain} /></span><span title={chain.name}>{chain.name}</span>
                </div>
              ))}
            </div>
            {expanded && visible.length === 0 && <p className="br-directory-empty">No networks match your search.</p>}
            {chains.length > 6 && (
              <button type="button" className="br-expand-directory" aria-expanded={expanded} onClick={() => {
                setExpanded(value => !value);
                setQuery("");
              }}>
                {expanded ? "Show fewer networks" : `View all ${chains.length} networks`} <FiChevronDown />
              </button>
            )}
          </div>
        )}
      <p className="br-catalog-note">Token and route availability vary by network.</p>
    </section>
  );
}

/* --------------------------------------------------------------------------
   Fee and transaction context.
   -------------------------------------------------------------------------- */
function FeePanel() {
  return (
    <section className="br-panel br-fee-panel" aria-label="Bridge fee details">
      <PanelHeading icon={FiZap} title="Transaction costs" description="Transparent before confirmation" />
      <div className="br-fee-body">
        <div className="br-fee-amount">
          <div><small>Platform fee</small><strong>{FEE_LABEL}</strong></div>
          <span><FiInfo /> Included in quote configuration</span>
        </div>
        <div className="br-fee-rows">
          <div><span>Network gas</span><strong>Varies</strong></div>
          <div><span>Provider / route costs</span><strong>Quoted by LI.FI</strong></div>
          <div><span>Expected receipt & timing</span><strong>Route-dependent</strong></div>
        </div>
        <div className="br-fee-notice"><FiShield /><span>Review the destination network, token, amount and final quoted costs before signing in your wallet.</span></div>
      </div>
    </section>
  );
}

function Guide() {
  const steps = [
    { icon: FiLayers, title: "Choose assets", description: "Select the source and destination networks, then the tokens in the LI.FI widget." },
    { icon: FiRepeat, title: "Review a route", description: "Enter the amount and compare the quoted receipt, fees and estimated time." },
    { icon: FiShield, title: "Confirm & track", description: "Confirm in your wallet. Follow the route status and verify the destination transaction." },
  ];
  return (
    <section className="br-guide br-panel" aria-labelledby="br-guide-title">
      <div className="br-guide-head"><h2 id="br-guide-title">How to bridge</h2><span><FiInfo /> Execution time varies by route.</span></div>
      <div className="br-guide-grid">
        {steps.map(({ icon: Icon, title, description }) => (
          <div className="br-guide-step" key={title}>
            <span><Icon /></span><div><h3>{title}</h3><p>{description}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DetailsDrawer({ open, onClose, theme, chains, loading }: {
  open: boolean; onClose: () => void; theme: CSSProperties;
  chains: NetworkInfo[]; loading: boolean;
}) {
  return (
    <Drawer isOpen={open} placement="right" onClose={onClose} size="md">
      <DrawerOverlay bg="rgba(5,8,14,.68)" backdropFilter="blur(5px)" />
      <DrawerContent className="br-drawer" style={theme} bg="#111722" borderLeft="1px solid #39465b" maxW="520px">
        <div className="br-drawer-accent" aria-hidden="true" />
        <DrawerCloseButton color="#b4c1d4" top={5} right={5} />
        <DrawerHeader className="br-drawer-heading" p={0}>
          <div className="br-drawer-title">
            <span className="br-panel-icon"><FiInfo /></span>
            <div><h2>Bridge details</h2><p>Costs, networks and how to bridge</p></div>
          </div>
        </DrawerHeader>
        <DrawerBody className="br-drawer-content br-details-content" p={0}>
          <FeePanel />
          <NetworkDirectory chains={chains} loading={loading} />
          <Guide />
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function BridgeNetworkDrawer({ open, onClose, theme, chains, loading, switching, activeId, onSelect }: {
  open: boolean; onClose: () => void; theme: CSSProperties;
  chains: NetworkInfo[]; loading: boolean; switching: boolean; activeId: number;
  onSelect: (id: number) => Promise<boolean>;
}) {
  const [query, setQuery] = useState("");
  useEffect(() => { if (!open) setQuery(""); }, [open]);
  const filtered = chains.filter(chain => chain.name.toLowerCase().includes(query.trim().toLowerCase()) || String(chain.id).includes(query.trim()));
  return (
    <Drawer isOpen={open} placement="right" onClose={onClose} size="md">
      <DrawerOverlay bg="rgba(5,8,14,.68)" backdropFilter="blur(5px)" />
      <DrawerContent className="br-drawer" style={theme} bg="#111722" borderLeft="1px solid #39465b" maxW="520px">
        <div className="br-drawer-accent" aria-hidden="true" />
        <DrawerCloseButton color="#b4c1d4" top={5} right={5} />
        <DrawerHeader className="br-drawer-heading" p={0}>
          <div className="br-drawer-title">
            <span className="br-panel-icon"><FiGlobe /></span>
            <div><h2>Switch network</h2><p>Mainnet networks supported by Bridge</p></div>
          </div>
        </DrawerHeader>
        <DrawerBody className="br-drawer-content" p={0}>
          <div className="br-search">
            <FiSearch /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search networks..." aria-label="Search mainnet networks" />
          </div>
          {loading ? <LoadingRows label="Loading mainnet networks" count={3} /> : !filtered.length ?
            <EmptyState icon={FiGlobe} title="No networks available" description="Try another search or reload the page to retry the network catalog." /> :
            <div className="br-network-picker">
              {filtered.map(chain => (
                <button type="button" className="br-network-option" key={chain.id} disabled={switching}
                  aria-current={chain.id === activeId ? "true" : undefined}
                  onClick={() => { void onSelect(chain.id).then(success => { if (success) onClose(); }); }}>
                  <span className="br-network-logo"><ChainLogo chain={chain} /></span>
                  <span>{chain.name}<small>Chain {chain.id}</small></span>
                  {chain.id === activeId ? <FiCheckCircle /> : <FiArrowRight />}
                </button>
              ))}
            </div>}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function ClassicFooter({ count }: { count: number | null }) {
  const currentYear = new Date().getFullYear();

  return (
    <Box pt={10} pb={6} position="relative">
      <Box
        h="1px"
        mb={8}
        bg="linear-gradient(90deg, transparent, rgba(139,92,246,0.2), rgba(236,72,153,0.2), transparent)"
      />

      <VStack spacing={4}>
        <HStack
          spacing={0}
          justify="center"
          flexWrap="wrap"
          bg="rgba(255,255,255,0.02)"
          border="1px solid rgba(255,255,255,0.04)"
          borderRadius="2xl"
          px={6}
          py={3}
          gap={0}
        >
          {[
            { label: "Protocol", value: "ERC-8004" },
            { label: "Bridge", value: "LI.FI ✓" },
            { label: "Chains", value: count === null ? "—" : String(count) },
          ].map(({ label, value }, i, arr) => (
            <HStack key={label} spacing={0}>
              <VStack spacing={0} px={{ base: 4, md: 6 }} py={1}>
                <Text
                  fontSize="10px"
                  color="gray.500"
                  textTransform="uppercase"
                  letterSpacing="0.18em"
                  fontFamily="'Space Mono', monospace"
                >
                  {label}
                </Text>
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  color="gray.300"
                  fontFamily="'Space Mono', monospace"
                >
                  {value}
                </Text>
              </VStack>
              {i < arr.length - 1 && (
                <Box w="1px" h="28px" bg="rgba(255,255,255,0.06)" flexShrink={0} />
              )}
            </HStack>
          ))}
        </HStack>

        <VStack spacing={1}>
          <Text
            fontSize="12px"
            color="gray.500"
            fontFamily="'Space Mono', monospace"
            letterSpacing="0.12em"
            textAlign="center"
          >
            © {currentYear} · Agent Protocol · Cross-Chain Bridge
          </Text>
          <Text
            fontSize="10px"
            color="gray.500"
            fontFamily="'Space Mono', monospace"
            letterSpacing="0.08em"
          >
            Powered by LI.FI · Built on Soneium
          </Text>
        </VStack>
      </VStack>
    </Box>
  );
}


/* --------------------------------------------------------------------------
   Error boundaries. The widget remains responsible for routes and signing.
   -------------------------------------------------------------------------- */
class PageErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: unknown, info: unknown) {
    console.error("Page-level error (Bridge):", error, info);
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="br-page br-fatal" style={{ "--accent": DEFAULT_PALETTE.accent } as CSSProperties}>
        <style>{BRIDGE_STYLES}</style>
        <EmptyState icon={FiAlertCircle} title="Bridge could not load" description="Before reloading, check your wallet or transaction explorer if you submitted a transfer.">
          <button type="button" className="br-primary-button" onClick={() => window.location.reload()}><FiRefreshCw /> Reload page</button>
        </EmptyState>
      </div>
    );
  }
}

class WidgetErrorBoundary extends Component<{ children: ReactNode; onRetry: () => void }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: unknown, info: unknown) { console.error("LiFi widget error:", error, info); }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <EmptyState icon={FiAlertCircle} title="Bridge widget unavailable" description="Please retry. If you already submitted a transaction, verify its status in your wallet before initiating another.">
        <QuietButton onClick={() => { this.setState({ hasError: false }); this.props.onRetry(); }}><FiRefreshCw /> Retry widget</QuietButton>
      </EmptyState>
    );
  }
}

function DisconnectedBridge() {
  return (
    <div className="br-disconnected">
      <span className="br-connect-icon"><FiRepeat /></span>
      <div className="br-disconnected-copy">
        <h2>Connect your wallet</h2>
        <p>Choose your assets and networks to get a bridge quote.</p>
      </div>
      <ConnectAction />
      <span className="br-connect-foot"><FiShield /> Transfers require wallet confirmation.</span>
    </div>
  );
}

function BridgeStatCard({ stat, index }: { stat: { label: string; value: string; icon: string; color: string; description: string; glowColor: string }; index: number }) {
  return (
    <MotionBox
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08 }}
      position="relative"
      h="full"
      _hover={{ transform: "translateY(-5px)" }}
      sx={{ transition: "transform 0.3s cubic-bezier(0.175,0.885,0.32,1.275)" }}
    >
      <Box
        bg="rgba(4,4,14,0.85)"
        backdropFilter="blur(20px)"
        borderRadius="2xl"
        p={{ base: 3.5, md: 5 }}
        border={`1px solid ${stat.color}20`}
        overflow="hidden"
        position="relative"
        h="full"
        _hover={{
          borderColor: `${stat.color}55`,
          boxShadow: `0 0 40px ${stat.glowColor}, inset 0 1px 0 rgba(255,255,255,0.04)`,
        }}
        transition="all 0.35s ease"
      >
        <Box
          position="absolute"
          top={0}
          left={0}
          right={0}
          h="1px"
          bg={`linear-gradient(90deg, transparent, ${stat.color}60, transparent)`}
        />
        <Box
          position="absolute"
          top={0}
          right={0}
          w="80px"
          h="80px"
          bg={`radial-gradient(circle at top right, ${stat.color}15, transparent 70%)`}
        />

        <HStack spacing={3} align="center" position="relative" zIndex={1}>
          <Flex
            align="center"
            justify="center"
            w={{ base: "40px", md: "52px" }}
            h={{ base: "40px", md: "52px" }}
            bg={`${stat.color}10`}
            border={`1px solid ${stat.color}22`}
            borderRadius="xl"
            flexShrink={0}
            fontSize={{ base: "18px", md: "24px" }}
            style={{ animation: "floatCard 5s ease-in-out infinite" }}
          >
            {stat.icon}
          </Flex>
          <Box flex="1" minW="0">
            <Text
              fontSize="9px"
              color="gray.500"
              textTransform="uppercase"
              letterSpacing="0.2em"
              fontFamily="'Space Mono', monospace"
              fontWeight="700"
              mb={0.5}
            >
              {stat.label}
            </Text>
            <Text
              fontSize={{ base: "lg", md: "xl" }}
              fontWeight="800"
              color="white"
              fontFamily="'Space Mono', monospace"
              letterSpacing="-0.02em"
              lineHeight="1.1"
            >
              {stat.value}
            </Text>
            <Text fontSize="9px" color="gray.400" mt={1} fontFamily="'Space Grotesk', sans-serif" fontWeight="500">
              {stat.description}
            </Text>
          </Box>
        </HStack>
      </Box>
    </MotionBox>
  );
}

function BridgeWorkspace() {
  const navigate = useNavigate();
  const { isConnected, address, chainId: accountChainId, connector } = useAccount();
  const configuredChainId = useChainId();
  const chainId = accountChainId ?? configuredChainId;
  const toast = useToast();

  const routeParams = useParams<{ tokens?: string }>();
  const [searchParams] = useSearchParams();

  const [widgetKey, setWidgetKey] = useState(0);
  const [isSwitchingChain, setIsSwitchingChain] = useState(false);
  const [historyState, setHistoryState] = useState<HistoryState>({
    wallet: '', entries: [], loading: false, error: null,
  });
  const historyRequest = useRef<AbortController | null>(null);
  const walletKey = isConnected && address ? address.toLowerCase() : '';
  const history = historyState.wallet === walletKey ? historyState.entries : [];
  const isHistoryLoading = !!walletKey && (historyState.wallet !== walletKey || historyState.loading);
  const historyError = historyState.wallet === walletKey ? historyState.error : null;

  const { isOpen: isHistoryOpen, onOpen: openHistory, onClose: closeHistory } = useDisclosure();
  const { isOpen: isDetailsOpen, onOpen: openDetails, onClose: closeDetails } = useDisclosure();
  const { isOpen: isNetworkOpen, onOpen: openNetwork, onClose: closeNetwork } = useDisclosure();

  const isSwitchingRef = useRef(false);
  const lastAddressRef = useRef<string | undefined>(address);
  const lastPrefillKeyRef = useRef<string | null>(null);

  useFixScroll();

  // =====================================================================
  // Bridge history — fetched from the same LI.FI API the widget's own history page
  // uses (see the BridgeHistoryEntry/fetchLifiTransactionHistory comment above for why).
  // =====================================================================
  const fetchHistory = useCallback(async () => {
    historyRequest.current?.abort();
    if (!walletKey) {
      setHistoryState({ wallet: '', entries: [], loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    historyRequest.current = controller;
    setHistoryState(previous => ({
      wallet: walletKey,
      entries: previous.wallet === walletKey ? previous.entries : [],
      loading: true,
      error: null,
    }));
    try {
      const entries = await fetchLifiTransactionHistory(walletKey, controller.signal);
      if (!controller.signal.aborted) {
        setHistoryState({ wallet: walletKey, entries, loading: false, error: null });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn('Could not fetch bridge transaction history:', error);
      setHistoryState(previous => ({
        wallet: walletKey,
        entries: previous.wallet === walletKey ? previous.entries : [],
        loading: false,
        error: 'Could not load transaction history. Please retry.',
      }));
    }
  }, [walletKey]);

  // A stale request must never populate the transaction history of a new wallet.
  useEffect(() => {
    void fetchHistory();
    return () => historyRequest.current?.abort();
  }, [fetchHistory]);

  const handleOpenHistory = useCallback(() => {
    openHistory();
    void fetchHistory();
  }, [openHistory, fetchHistory]);

  // The API can take a few seconds to index a transaction after it completes, so refresh
  // shortly after (rather than instantly) when the widget reports a route finished.
  const widgetEvents = useWidgetEvents();

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const refreshSoon = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(fetchHistory, 4000);
    };

    widgetEvents.on(WidgetEvent.RouteExecutionCompleted, refreshSoon);
    widgetEvents.on(WidgetEvent.RouteExecutionFailed, refreshSoon);

    return () => {
      clearTimeout(timeoutId);
      widgetEvents.off(WidgetEvent.RouteExecutionCompleted, refreshSoon);
      widgetEvents.off(WidgetEvent.RouteExecutionFailed, refreshSoon);
    };
  }, [widgetEvents, fetchHistory]);

  // The provider exposes a required mainnet boolean. Fail closed if its catalog
  // is unavailable, rather than allowing a route to an unverified network.
  const { chains: availableChainsRaw, isLoading: isChainsLoading } = useAvailableChains();
  const listedChains = useMemo(() => {
    const ids = new Set<number>();
    return (availableChainsRaw ?? []).filter(chain => {
      if (!isBridgeMainnet(chain) || ids.has(chain.id)) return false;
      ids.add(chain.id);
      return true;
    });
  }, [availableChainsRaw]);
  const allowedIds = useMemo(() => listedChains.map(chain => chain.id), [listedChains]);
  const catalogReady = !!availableChainsRaw && listedChains.length > 0;
  const walletMainnet = allowedIds.includes(chainId);

  // Only add missing provider mainnets to the existing shared configuration.
  // Never filter or replace the project's existing testnets here.
  const wagmiChains = useMemo(() => config.chains as any[], []);
  const combinedChains = useMemo(() => {
    const wagmiIds = new Set(wagmiChains.map(chain => chain.id));
    return [...wagmiChains, ...listedChains.filter(chain => !wagmiIds.has(chain.id))];
  }, [wagmiChains, listedChains]);
  // The installed LI.FI sync helper replaces the shared chain AND connector lists.
  // Instead, use its chain converter and append only missing supported EVM mainnets.
  // Existing chains (including testnets) and wallet connectors are never removed.
  useEffect(() => {
    const known = new Set(config.chains.map(chain => Number(chain.id)));
    const additions = listedChains
      .filter(chain => chain.chainType === "EVM" && !known.has(chain.id) && isExtendedChain(chain))
      .map(chain => convertExtendedChain(chain));
    if (additions.length) {
      config._internal.chains.setState(current => {
        const ids = new Set(current.map(chain => chain.id));
        return [...current, ...additions.filter(chain => !ids.has(chain.id))];
      });
    }
  }, [listedChains]);

  const bridgeWalletChains = useMemo(() => listedChains
    .filter(chain => chain.chainType === "EVM")
    .map(chain => ({ ...wagmiChains.find(local => local.id === chain.id), ...chain }))
    .sort((a, b) => a.name.localeCompare(b.name)), [listedChains, wagmiChains]);

  // A testnet or unsupported chain arriving via a deep link must never prefill
  // either side of the widget. Also remove its related token.
  const tokenPrefill = useMemo(() => {
    let fromToken: string | undefined;
    let toToken: string | undefined;
    if (routeParams.tokens) {
      const parts = routeParams.tokens.split(/[-/]/).filter(Boolean);
      if (parts[0] && EVM_ADDRESS_RE.test(parts[0])) fromToken = parts[0];
      if (parts[1] && EVM_ADDRESS_RE.test(parts[1])) toToken = parts[1];
    }
    const qFromToken = searchParams.get("fromToken");
    const qToToken = searchParams.get("toToken");
    if (qFromToken && EVM_ADDRESS_RE.test(qFromToken)) fromToken = qFromToken;
    if (qToToken && EVM_ADDRESS_RE.test(qToToken)) toToken = qToToken;
    const rawFrom = searchParams.get("fromChain");
    const rawTo = searchParams.get("toChain");
    const parsedFrom = parseChainId(rawFrom);
    const parsedTo = parseChainId(rawTo);
    const fromChain = parsedFrom !== undefined && allowedIds.includes(parsedFrom) ? parsedFrom : undefined;
    const toChain = parsedTo !== undefined && allowedIds.includes(parsedTo) ? parsedTo : undefined;
    return {
      fromToken: rawFrom !== null && fromChain === undefined ? undefined : fromToken,
      toToken: rawTo !== null && toChain === undefined ? undefined : toToken,
      fromChain, toChain,
      blocked: (rawFrom !== null && fromChain === undefined) || (rawTo !== null && toChain === undefined),
    };
  }, [routeParams.tokens, searchParams, allowedIds]);

  // =====================================================================
  // Remount widget when the account changes OR when a deep-link brings new
  // prefill values (fromToken/toToken/fromChain/toChain) — e.g. navigating
  // client-side from /bridge/tokenA-tokenB to /bridge/tokenC-tokenD used to
  // leave the widget showing the old pair, since only the address change
  // triggered a remount before.
  // =====================================================================
  const prefillKey = useMemo(
    () =>
      JSON.stringify({
        fromToken: tokenPrefill.fromToken,
        toToken: tokenPrefill.toToken,
        fromChain: tokenPrefill.fromChain,
        toChain: tokenPrefill.toChain,
      }),
    [tokenPrefill]
  );

  useEffect(() => {
    const addressChanged = lastAddressRef.current !== address;
    const prefillChanged = lastPrefillKeyRef.current !== null && lastPrefillKeyRef.current !== prefillKey;
    lastAddressRef.current = address;
    lastPrefillKeyRef.current = prefillKey;

    if (!addressChanged && !prefillChanged) return;

    setWidgetKey((prev) => prev + 1);
  }, [address, prefillKey]);

  // Keep the header in sync after a wallet switch made outside this page.
  // Read only; this never opens a wallet approval popup.
  useEffect(() => {
    if (!isConnected || !connector) return;
    let cancelled = false;
    const sync = () => {
      if (cancelled || isSwitchingRef.current) return;
      try {
        const active = getActiveBridgeConnection(config);
        if (active.connector === connector) {
          void readVerifiedBridgeChain(config, active).catch(() => {
            // Execution will perform its own mandatory network/account checks.
          });
        }
      } catch {
        // Wallet may still be reconnecting.
      }
    };
    sync();
    window.addEventListener("focus", sync);
    const onVisibility = () => { if (!document.hidden) sync(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isConnected, address, connector, accountChainId]);

  const isAllowedEvmChain = useCallback((target: number) =>
    !BRIDGE_TEST_CHAIN_IDS.has(target) && bridgeWalletChains.some(chain => chain.id === target),
  [bridgeWalletChains]);

  // One switch path for both the header and LI.FI itself. The SDK requires a
  // chain-bound client, NOT a boolean, when its automatic switch hook resolves.
  const pendingSwitchRef = useRef<{
    chainId: number;
    promise: ReturnType<typeof verifiedBridgeWalletClient>;
  } | null>(null);
  const switchBridgeClient = useCallback((targetChainId: number) => {
    const pending = pendingSwitchRef.current;
    if (pending) {
      return pending.chainId === targetChainId
        ? pending.promise
        : Promise.reject(new Error("A wallet network switch is already in progress."));
    }
    if (!isAllowedEvmChain(targetChainId)) {
      return Promise.reject(new Error("Select a supported mainnet network for bridging."));
    }
    isSwitchingRef.current = true;
    setIsSwitchingChain(true);
    const promise = verifiedBridgeWalletClient(config, isAllowedEvmChain, targetChainId)
      .finally(() => {
        pendingSwitchRef.current = null;
        isSwitchingRef.current = false;
        setIsSwitchingChain(false);
      });
    pendingSwitchRef.current = { chainId: targetChainId, promise };
    return promise;
  }, [isAllowedEvmChain]);

  const getBridgeWalletClient = useCallback(async () => {
    if (pendingSwitchRef.current) await pendingSwitchRef.current.promise;
    return verifiedBridgeWalletClient(config, isAllowedEvmChain);
  }, [isAllowedEvmChain]);

  const sdkProviders = useMemo(() => [
    EVM({ getWalletClient: getBridgeWalletClient, switchChain: switchBridgeClient }),
  ], [getBridgeWalletClient, switchBridgeClient]);

  const handleBridgeChainSwitch = useCallback(async (targetChainId: number): Promise<boolean> => {
    try {
      await switchBridgeClient(targetChainId);
      const chainName = combinedChains.find(c => c.id === targetChainId)?.name || "selected network";
      toast({
        title: "Network switched",
        description: `Successfully connected to ${chainName}`,
        status: "success",
        duration: 3000,
        isClosable: true,
        position: "top-right",
      });
      return true;
    } catch (err: any) {
      const message = err?.message?.toLowerCase?.() || "";
      const rejected = err?.name === "UserRejectedRequestError" || err?.code === 4001
        || message.includes("user rejected") || message.includes("denied");
      toast({
        title: rejected ? "Network switch cancelled" : "Network switch failed",
        description: rejected ? "Approve the network switch in your wallet to continue."
          : err?.shortMessage || err?.message?.split("\n")[0] || "Please switch the network in your wallet.",
        status: rejected ? "warning" : "error",
        duration: 5000,
        isClosable: true,
        position: "top-right",
      });
      return false;
    }
  }, [switchBridgeClient, combinedChains, toast]);

  // =====================================================================
  // Widget configuration — preserve the real LI.FI experience and theme via its supported API
  // =====================================================================
  const palette = getChainPalette(walletMainnet && isConnected ? chainId : tokenPrefill.fromChain ?? DEFAULT_FROM_CHAIN);
  const lifiConfig = useMemo(() => {
    const cfg: WidgetConfig = {
      integrator: LIFI_INTEGRATOR,
      apiKey: LIFI_API_KEY,
      appearance: "dark",
      fee: PLATFORM_FEE,
      chains: { allow: allowedIds, deny: [...BRIDGE_TEST_CHAIN_IDS] },
      theme: {
        shape: { borderRadius: 16 },
        container: { borderRadius: 24, width: "100%", maxWidth: 480, minWidth: 0 },
        typography: { fontFamily: "'Space Grotesk', sans-serif" },
        palette: {
          mode: "dark",
          primary: { main: "#8b5cf6" },
          secondary: { main: "#ec4899" },
          background: { default: "#0a0a1a", paper: "rgba(4,4,14,0.95)" },
          text: { primary: "#ffffff", secondary: "#9ca3af" },
        },
      },
      sdkConfig: { providers: sdkProviders },
    };
    // Let LI.FI prefill from the wallet itself. Do not overwrite the user's
    // selected source chain while the SDK is executing a network switch.
    if (tokenPrefill.fromChain) cfg.fromChain = tokenPrefill.fromChain;
    if (tokenPrefill.toChain) cfg.toChain = tokenPrefill.toChain;
    if (tokenPrefill.fromToken) cfg.fromToken = tokenPrefill.fromToken;
    if (tokenPrefill.toToken) cfg.toToken = tokenPrefill.toToken;
    return cfg;
  }, [tokenPrefill, sdkProviders, allowedIds]);

  const switching = isSwitchingChain;
  const theme = {
    "--accent": palette.accent,
    "--accent-glow": palette.glow,
  } as CSSProperties;
  // Prefer known local chain logos and enrich with the provider's metadata.
  const displayChains = useMemo(() => {
    const local = new Map<number, NetworkInfo>();
    for (const chain of combinedChains) local.set(chain.id, chain);
    for (const chain of listedChains) {
      local.set(chain.id, { ...local.get(chain.id), ...chain });
    }
    return [...local.values()];
  }, [combinedChains, listedChains]);
  const bridgeStats = [
    {
      label: "Supported Chains",
      value: catalogReady ? String(listedChains.length) : "—",
      icon: "⛓️",
      color: "#8b5cf6",
      description: "Ethereum, Arbitrum, Optimism & more",
      glowColor: "rgba(139,92,246,0.3)",
    },
    {
      label: "Bridge Routes",
      value: "On demand",
      icon: "🔄",
      color: "#ec4899",
      description: "Quotes for the selected assets",
      glowColor: "rgba(236,72,153,0.3)",
    },
    {
      label: "Protocols",
      value: "LI.FI",
      icon: "🔗",
      color: "#22c55e",
      description: "Aggregated bridge protocols",
      glowColor: "rgba(34,197,94,0.3)",
    },
    {
      label: "Status",
      value: switching ? "🟡 Switching" : catalogReady ? "🟢 Ready" : "—",
      icon: "📡",
      color: "#fbbf24",
      description: "Mainnet routes only",
      glowColor: "rgba(251,191,36,0.3)",
    },
  ];

  const historyProps: HistoryProps = {
    connected: !!walletKey,
    entries: history,
    chains: displayChains,
    loading: isHistoryLoading,
    error: historyError,
    onRefresh: () => void fetchHistory(),
  };

  return (
    <div className="br-page br-classic" style={theme} data-wallet-chain={isConnected ? chainId : undefined}>
      <style>{BRIDGE_STYLES}</style>
      <a className="br-skip" href="#br-workspace">Skip to bridge</a>
      <PageHeader navigate={navigate} onHistory={handleOpenHistory} onDetails={openDetails}
        onNetwork={openNetwork} allowedIds={allowedIds} catalogReady={catalogReady} />
      <Box as="main" id="br-workspace" bg="#03030f" position="relative" fontFamily="'Space Grotesk', sans-serif" flex="1">
        {/* Ambient orbs */}
        <Box
          position="fixed"
          top="-10%"
          left="-10%"
          w="650px"
          h="650px"
          borderRadius="full"
          bg="radial-gradient(circle, rgba(139,92,246,0.08) 0%, transparent 65%)"
          filter="blur(90px)"
          style={{ animation: "orbFloat 22s ease-in-out infinite" }}
          zIndex={0}
          pointerEvents="none"
        />
        <Box
          position="fixed"
          bottom="-10%"
          right="-10%"
          w="750px"
          h="750px"
          borderRadius="full"
          bg="radial-gradient(circle, rgba(236,72,153,0.06) 0%, transparent 65%)"
          filter="blur(110px)"
          style={{ animation: "orbFloat 30s ease-in-out infinite 8s" }}
          zIndex={0}
          pointerEvents="none"
        />
        <Box
          position="fixed"
          top="45%"
          left="30%"
          w="450px"
          h="450px"
          borderRadius="full"
          bg="radial-gradient(circle, rgba(59,130,246,0.05) 0%, transparent 65%)"
          filter="blur(70px)"
          style={{ animation: "orbFloat 18s ease-in-out infinite reverse 4s" }}
          zIndex={0}
          pointerEvents="none"
        />

        <Box
          position="fixed"
          top={0}
          left={0}
          right={0}
          bottom={0}
          zIndex={0}
          pointerEvents="none"
          opacity={0.018}
          bgImage="radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)"
          bgSize="32px 32px"
        />

        <Container maxW="1440px" position="relative" zIndex={1} px={{ base: 3, md: 6, lg: 8 }} py={{ base: 4, md: 8 }}>
          <VStack align="start" spacing={1} mb={{ base: 5, md: 8 }} position="relative">
            <Heading fontSize={{ base: "xl", md: "3xl" }} fontWeight="800" letterSpacing="-0.03em"
              bgGradient="linear(135deg, #8b5cf6 0%, #ec4899 50%, #fbbf24 100%)" bgClip="text"
              fontFamily="'Space Grotesk', sans-serif">Cross-Chain Bridge</Heading>
            <Text color="gray.400" fontSize="10px" letterSpacing="0.18em" fontFamily="'Space Mono', monospace" textTransform="uppercase">
              Mainnet only · Supported cross-chain routes
            </Text>
          </VStack>
          {/* Bridge Stats */}
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={{ base: 2.5, md: 5 }} mb={{ base: 6, md: 10 }}>
            {bridgeStats.map((stat, i) => (
              <BridgeStatCard key={stat.label} stat={stat} index={i} />
            ))}
          </SimpleGrid>

          {/* Main Content */}
          <Flex justify="center" align="flex-start" gap={8} direction={{ base: "column", lg: "row" }}>
            {/* LiFi Widget */}
            <Box flex="1" maxW="560px" w="full" mx="auto">
              <MotionBox
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <Box
                  position="relative"
                  borderRadius="2xl"
                  overflow="visible"
                  border="1px solid rgba(139,92,246,0.15)"
                  bg="rgba(4,4,14,0.6)"
                  backdropFilter="blur(20px)"
                  p={{ base: 3, md: 5 }}
                  transition="all 0.3s"
                  _hover={{
                    borderColor: "rgba(139,92,246,0.3)",
                    boxShadow: "0 0 40px rgba(139,92,246,0.05)",
                  }}
                >
                  <VStack spacing={4} align="stretch">
                    <HStack spacing={2} justify="space-between">
                      <HStack spacing={2}>
                        <Text fontSize="sm" fontWeight="600" color="gray.300" fontFamily="'Space Grotesk', sans-serif">
                          🌉 Bridge Assets
                        </Text>
                        <Badge
                          bg={
                            isSwitchingChain
                              ? "rgba(251,191,36,0.12)"
                              : "rgba(34,197,94,0.12)"
                          }
                          color={isSwitchingChain ? "#fbbf24" : "#22c55e"}
                          fontSize="8px"
                          px={2}
                          py={0.5}
                          borderRadius="full"
                          border={
                            isSwitchingChain
                              ? "1px solid rgba(251,191,36,0.2)"
                              : "1px solid rgba(34,197,94,0.2)"
                          }
                          fontFamily="'Space Mono', monospace"
                        >
                          {switching ? "● Switching" : catalogReady ? "● Ready" : "● Waiting"}
                        </Badge>
                      </HStack>
                      <Link
                        href="https://li.fi"
                        isExternal
                        fontSize="xs"
                        color="gray.500"
                        _hover={{ color: "#8b5cf6" }}
                        fontFamily="'Space Grotesk', sans-serif"
                      >
                        Powered by LI.FI <ExternalLinkIcon mx={1} boxSize={3} />
                      </Link>
                    </HStack>

                    {isSwitchingChain ? <div className="br-switch-notice" role="status"><FiRefreshCw className="br-spin" /><span>Approve the requested network switch in your wallet.</span></div> : null}
                    {catalogReady && tokenPrefill.blocked && <div className="br-switch-notice"><FiInfo /><span>Unsupported or testnet chain removed from the link. Select a mainnet route.</span></div>}
                    {!isConnected ? <DisconnectedBridge /> : !catalogReady ? (
                      <EmptyState icon={FiGlobe} title={isChainsLoading ? "Loading mainnet networks" : "Network catalog unavailable"}
                        description={isChainsLoading ? "Checking available mainnet networks." : "Only confirmed mainnet chains can be used. Reload to try again."}>
                        {!isChainsLoading && <QuietButton onClick={() => window.location.reload()}><FiRefreshCw /> Retry</QuietButton>}
                      </EmptyState>
                    ) : !walletMainnet ? (
                      <EmptyState icon={FiAlertTriangle} title="Mainnet network required" description="Switch your wallet to a supported mainnet to continue bridging.">
                        <QuietButton onClick={openNetwork}><FiGlobe /> Switch network</QuietButton>
                      </EmptyState>
                    ) : (
                      <Box className="br-widget-host lifi-widget-container" position="relative">
                        <WidgetErrorBoundary onRetry={() => setWidgetKey(prev => prev + 1)}>
                          <LiFiWidget key={widgetKey} integrator={LIFI_INTEGRATOR} config={lifiConfig} />
                        </WidgetErrorBoundary>
                      </Box>
                    )}
                  </VStack>
                </Box>
              </MotionBox>
            </Box>

            {/* Info Sidebar */}
            <Box w={{ base: "full", lg: "320px" }} flexShrink={0}>
              <MotionBox
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
              >
                <VStack spacing={4} align="stretch">
                  <Box
                    bg="rgba(4,4,14,0.85)"
                    backdropFilter="blur(24px)"
                    borderRadius="2xl"
                    border="1px solid rgba(139,92,246,0.2)"
                    p={5}
                    transition="all 0.3s"
                    _hover={{ borderColor: "rgba(139,92,246,0.4)" }}
                  >
                    <Text fontSize="sm" fontWeight="700" color="white" fontFamily="'Space Grotesk', sans-serif" mb={3}>
                      ✨ Why Bridge with LI.FI?
                    </Text>
                    <VStack spacing={3} align="start">
                      <HStack spacing={3}>
                        <Box w="28px" h="28px" bg="rgba(34,197,94,0.1)" borderRadius="full" display="flex" alignItems="center" justifyContent="center" flexShrink={0}>
                          <Text fontSize="14px">⚡</Text>
                        </Box>
                        <Box>
                          <Text fontSize="xs" fontWeight="600" color="gray.300" fontFamily="'Space Grotesk', sans-serif">
                            Route discovery
                          </Text>
                          <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                            Compare available routes
                          </Text>
                        </Box>
                      </HStack>
                      <HStack spacing={3}>
                        <Box w="28px" h="28px" bg="rgba(139,92,246,0.1)" borderRadius="full" display="flex" alignItems="center" justifyContent="center" flexShrink={0}>
                          <Text fontSize="14px">🛡️</Text>
                        </Box>
                        <Box>
                          <Text fontSize="xs" fontWeight="600" color="gray.300" fontFamily="'Space Grotesk', sans-serif">
                            Wallet confirmation
                          </Text>
                          <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                            Review before signing
                          </Text>
                        </Box>
                      </HStack>
                      <HStack spacing={3}>
                        <Box w="28px" h="28px" bg="rgba(251,191,36,0.1)" borderRadius="full" display="flex" alignItems="center" justifyContent="center" flexShrink={0}>
                          <Text fontSize="14px">💎</Text>
                        </Box>
                        <Box>
                          <Text fontSize="xs" fontWeight="600" color="gray.300" fontFamily="'Space Grotesk', sans-serif">
                            Route estimates
                          </Text>
                          <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                            Compare the quoted receipt
                          </Text>
                        </Box>
                      </HStack>
                      <HStack spacing={3}>
                        <Box w="28px" h="28px" bg="rgba(236,72,153,0.1)" borderRadius="full" display="flex" alignItems="center" justifyContent="center" flexShrink={0}>
                          <Text fontSize="14px">🌐</Text>
                        </Box>
                        <Box>
                          <Text fontSize="xs" fontWeight="600" color="gray.300" fontFamily="'Space Grotesk', sans-serif">
                            {catalogReady ? `${listedChains.length} Mainnet Chains` : "Mainnet Chains"}
                          </Text>
                          <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                            Ethereum, Arbitrum, Optimism & more
                          </Text>
                        </Box>
                      </HStack>
                    </VStack>
                  </Box>

                  <Box
                    bg="rgba(4,4,14,0.85)"
                    backdropFilter="blur(24px)"
                    borderRadius="2xl"
                    border="1px solid rgba(251,191,36,0.15)"
                    p={4}
                    transition="all 0.3s"
                    _hover={{ borderColor: "rgba(251,191,36,0.3)" }}
                  >
                    <Text fontSize="xs" fontWeight="600" color="gray.400" fontFamily="'Space Mono', monospace" mb={2}>
                      💡 Quick Tips
                    </Text>
                    <VStack spacing={2} align="start">
                      <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                        • Bridge between supported mainnets
                      </Text>
                      <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                        • Ensure you have enough gas for fees
                      </Text>
                      <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                        • Bridge times vary by protocol
                      </Text>
                      <Text fontSize="10px" color="gray.500" fontFamily="'Space Grotesk', sans-serif">
                        • Review the final quote before confirming
                      </Text>
                    </VStack>
                  </Box>

                  <Box
                    bg="rgba(4,4,14,0.85)"
                    backdropFilter="blur(24px)"
                    borderRadius="2xl"
                    border="1px solid rgba(139,92,246,0.12)"
                    p={4}
                    transition="all 0.3s"
                    _hover={{ borderColor: "rgba(139,92,246,0.25)" }}
                  >
                    <Text fontSize="xs" fontWeight="600" color="gray.400" fontFamily="'Space Mono', monospace" mb={2}>
                      📊 Bridge Status
                    </Text>
                    <VStack spacing={1.5} align="start">
                      <HStack spacing={2}>
                        <Box
                          w="6px"
                          h="6px"
                          borderRadius="full"
                          bg={isSwitchingChain ? "#fbbf24" : "#22c55e"}
                        />
                        <Text fontSize="10px" color="gray.400" fontFamily="'Space Grotesk', sans-serif">
                          {isSwitchingChain
                            ? "Switching network..."
                            : catalogReady ? "Network catalog loaded" : "Catalog unavailable"}
                        </Text>
                      </HStack>
                      <HStack spacing={2}>
                        <Box w="6px" h="6px" borderRadius="full" bg="#22c55e" />
                        <Text fontSize="10px" color="gray.400" fontFamily="'Space Grotesk', sans-serif">
                          Mainnet routes only
                        </Text>
                      </HStack>
                      <HStack spacing={2}>
                        <Box w="6px" h="6px" borderRadius="full" bg="#fbbf24" />
                        <Text fontSize="10px" color="gray.400" fontFamily="'Space Grotesk', sans-serif">
                          Route timing varies
                        </Text>
                      </HStack>
                    </VStack>
                  </Box>
                </VStack>
              </MotionBox>
            </Box>
          </Flex>

          {/* Footer */}
          <ClassicFooter count={catalogReady ? listedChains.length : null} />
        </Container>
      </Box>
      <HistoryDrawer {...historyProps} open={isHistoryOpen} onClose={closeHistory} address={address} theme={theme} />
      <DetailsDrawer open={isDetailsOpen} onClose={closeDetails} theme={theme} chains={listedChains} loading={isChainsLoading} />
      <BridgeNetworkDrawer open={isNetworkOpen} onClose={closeNetwork} theme={theme} chains={bridgeWalletChains}
        loading={isChainsLoading} switching={switching} activeId={chainId} onSelect={handleBridgeChainSwitch} />
    </div>
  );
}

export default function Bridge() {
  return <PageErrorBoundary><BridgeWorkspace /></PageErrorBoundary>;
}

const BRIDGE_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&family=Space+Mono:ital,wght@0,400;0,700;1,400&display=swap');
/* Agent Protocol — Focus Edition.
   The LI.FI widget owns its own layout, quotes and execution controls. */
.br-page, .br-drawer {
  --bg: #0b1019;
  --surface: #151e2b;
  --muted: #b6c1d2;
  --text: #eef2fa;
  --accent: #40c9e6;
  --accent-hi: color-mix(in srgb,var(--accent) 65%,#fff);
  --accent-low: color-mix(in srgb,var(--accent) 16%,#1b2432);
  --accent-gradient: linear-gradient(115deg,var(--accent-hi),color-mix(in srgb,var(--accent) 65%,#b4b1f5));
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: var(--text);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.br-page {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-height: 100dvh;
  background: var(--bg);
  isolation: isolate;
}
.br-page :is(.br-header,.br-intro,.br-disconnected,.br-empty,.br-footer) *, .br-drawer * { box-sizing: border-box; }
.br-page :is(.br-header,.br-footer) a, .br-drawer a { text-decoration: none; color: inherit; }
.br-page :is(.br-intro,.br-disconnected,.br-empty) :is(h1,h2,h3,p), .br-drawer :is(h1,h2,h3,p) { margin: 0; }
.br-page :is(.br-header,.br-disconnected,.br-empty) button, .br-drawer :is(button,input,select) { font: inherit; cursor: pointer; }
.br-page :is(.br-header,.br-disconnected,.br-empty,.br-footer) :is(a,button):focus-visible, .br-drawer :is(button,input,select,a):focus-visible { outline: 2px solid var(--accent-hi); outline-offset: 3px; }
.br-page :is(.br-header,.br-disconnected,.br-empty) button:disabled, .br-drawer button:disabled { opacity: .48; cursor: not-allowed; }
.br-page :is(.br-header,.br-disconnected,.br-empty,.br-switch-notice) svg, .br-drawer svg { display: block; flex-shrink: 0; }
.br-page ::selection, .br-drawer ::selection { background: var(--accent-low); color: #fff; }
.br-skip { position: fixed; top: 8px; left: 12px; z-index: 9999; transform: translateY(-180%); padding: 10px 14px; background: var(--accent-hi); color: #0c1018; border-radius: 8px; }
.br-skip:focus { transform: none; }
@keyframes br-enter { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: translateY(0); } }
@keyframes br-spin { to { transform: rotate(360deg); } }
@keyframes br-wave { from { background-position: 150% 50%; } to { background-position: -50% 50%; } }
.br-spin { animation: br-spin .85s linear infinite; }

/* Navigation: one row, restrained active indicator, two rows on mobile. */
.br-header {
  position: sticky; top: 0; z-index: 25;
  background: #101722f5; backdrop-filter: blur(18px);
  border-bottom: 1px solid color-mix(in srgb,var(--accent) 16%,#2d3747);
}
.br-header::after {
  content: ""; pointer-events: none; position: absolute; bottom: -1px; left: 18%; right: 18%; height: 1px;
  background: linear-gradient(90deg,transparent,color-mix(in srgb,var(--accent) 70%,transparent),transparent);
  opacity: .8;
}
.br-header-inner {
  max-width: 1560px; margin-inline: auto; padding: 0 30px;
  min-height: 76px; display: grid;
  grid-template-columns: minmax(0,1fr) max-content minmax(0,1fr);
  align-items: center; gap: 24px;
}
.br-header-identity, .br-brand, .br-wallet, .br-wallet-button, .br-nav, .br-nav-link { display: flex; align-items: center; }
.br-header-identity { gap: 14px; min-width: 0; }



.br-brand { gap: 9px; white-space: nowrap; text-decoration: none; }
.br-brand img { width: 39px; height: 39px; border-radius: 10px; object-fit: cover; border: 1px solid color-mix(in srgb,var(--accent) 44%,#384354); box-shadow: 0 2px 12px color-mix(in srgb,var(--accent) 10%,transparent); }
.br-brand strong { font-size: 17px; font-weight: 760; letter-spacing: -.033em; }
.br-brand strong span { color: var(--accent-hi); }
.br-nav { justify-content: center; gap: 5px; padding: 4px; background: #101823; border: 1px solid #303c4d; border-radius: 13px; box-shadow: inset 0 1px 0 #ffffff08,0 5px 16px #0002; }
.br-nav-link {
  position: relative; justify-content: center; gap: 7px; padding: 0 15px; height: 39px;
  white-space: nowrap; border: 1px solid transparent; border-radius: 8px;
  color: #b7c3d6 !important; background: transparent;
  font-size: 13px !important; font-weight: 650 !important;
  transition: color .2s, background .2s, border-color .2s, box-shadow .2s;
}
.br-nav-link svg { width: 15px; height: 15px; }
.br-nav-link:hover { color: var(--accent-hi) !important; background: #202b3b; border-color: #3a485b; }
.br-nav-current { background: linear-gradient(145deg,var(--accent-low),#182435); color: var(--accent-hi) !important; border-color: color-mix(in srgb,var(--accent) 46%,#283647); box-shadow: inset 0 1px 0 #ffffff15,0 3px 12px color-mix(in srgb,var(--accent) 12%,transparent); }
.br-nav-current::after { content: ""; height: 2px; position: absolute; bottom: -1px; left: 30%; right: 30%; background: var(--accent); border-radius: 3px; box-shadow: 0 0 7px var(--accent-glow); }
.br-wallet { justify-content: flex-end; justify-self: end; gap: 8px; min-width: 0; }
.br-wallet-button {
  gap: 7px; justify-content: center; padding: 0 10px; min-height: 40px; white-space: nowrap;
  border: 1px solid #3c485b; border-radius: 10px; background: linear-gradient(160deg,#222c3a,#17202d); box-shadow: inset 0 1px 0 #ffffff0f;
  color: #ebf0fa; font-weight: 650 !important; font-size: 12px !important;
  transition: background .18s,border-color .18s;
}
.br-wallet-button:hover { border-color: var(--accent-hi); background: var(--accent-low); }
.br-wallet-network { color: var(--accent-hi); border-color: color-mix(in srgb,var(--accent) 37%,#3c485b); background: linear-gradient(145deg,var(--accent-low),#17202d); }
.br-wallet-button img { width: 19px; height: 19px; border-radius: 50%; object-fit: contain; }
.br-wallet-button svg { width: 15px; height: 15px; }
.br-wallet-button .br-wallet-chevron { width: 11px; height: 11px; }
.br-wallet-connect { border-color: transparent; background: var(--accent-gradient); color: #101725; }
.br-wallet-connect:hover { background: var(--accent-hi); }
.br-wallet-connect-short { display: none; }
.br-wallet-placeholder { width: 120px; height: 40px; border-radius: 9px; background: #18212e; }

/* Central transaction area. No decorative background images or sidebars. */
.br-main {
  width: 100%; flex: 1 0 auto; display: flex; justify-content: center; align-items: flex-start;
  padding: clamp(50px,9vh,100px) 20px 64px;
}
.br-workspace { width: 100%; max-width: 480px; min-width: 0; scroll-margin-top: 132px; }
.br-intro { margin-bottom: 24px; text-align: center; animation: br-enter .35s ease both; }
.br-intro h1 { font-size: clamp(30px,4.4vw,40px); font-weight: 770; line-height: 1.16; letter-spacing: -.045em; color: #f0f4fc; }
.br-intro h1 span { color: var(--accent-hi); background: linear-gradient(110deg,var(--accent-hi),color-mix(in srgb,var(--accent) 48%,#c2bbf5)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
.br-intro p { margin-top: 8px !important; font-size: 14px; color: var(--muted); letter-spacing: .005em; }
.br-widget-host.lifi-widget-container { width: 100%; max-width: 480px; min-width: 0; position: relative; overflow: visible; color-scheme: dark; }
.br-disconnected { padding: 26px; border: 1px solid color-mix(in srgb,var(--accent) 33%,#354253); border-radius: 18px; background: #151d2a; display: grid; gap: 17px; box-shadow: 0 12px 40px #0003; animation: br-enter .35s ease both; }
.br-connect-icon { width: 46px; height: 46px; display: grid; place-items: center; border-radius: 12px; border: 1px solid color-mix(in srgb,var(--accent) 25%,#394558); color: var(--accent-hi); background: var(--accent-low); }
.br-connect-icon svg { width: 21px; height: 21px; }
.br-disconnected-copy h2 { font-size: 21px; font-weight: 740; letter-spacing: -.025em; }
.br-disconnected-copy p { margin-top: 5px !important; font-size: 13px; color: var(--muted); }
.br-primary-button { min-height: 46px; padding: 10px 15px; display: flex; gap: 9px; justify-content: center; align-items: center; border: 1px solid color-mix(in srgb,var(--accent-hi) 50%,transparent); background: var(--accent-gradient); color: #101725; border-radius: 10px; font-weight: 740 !important; font-size: 14px !important; transition: filter .2s,box-shadow .2s; }
.br-primary-button:hover:not(:disabled) { filter: brightness(1.09); box-shadow: 0 5px 18px color-mix(in srgb,var(--accent) 18%,transparent); }
.br-primary-button svg { width: 16px; height: 16px; }
.br-primary-button span { flex: 1; text-align: center; }
.br-connect-foot { display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: 11px; }
.br-connect-foot svg { width: 15px; height: 15px; color: var(--accent-hi); }
.br-switch-notice { display: flex; align-items: center; gap: 9px; padding: 11px; margin-bottom: 12px; background: #edc57b15; border: 1px solid #edc57b55; border-radius: 9px; color: #f0d7a8; font-size: 12px; }
.br-switch-notice svg { width: 16px; height: 16px; }
.br-quiet-button { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 6px 10px; border: 1px solid #3c485c; border-radius: 8px; background: #202b3a; color: #dce5f3; font-size: 12px !important; font-weight: 650 !important; transition: background .18s,border-color .18s; }
.br-quiet-button:hover:not(:disabled) { background: var(--accent-low); border-color: var(--accent-hi); }
.br-quiet-button svg { width: 14px; height: 14px; }

/* Footer stays out of the way, but keeps links available. */
.br-footer { max-width: 1560px; width: 100%; margin-inline: auto; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px 20px; padding: 18px 30px; border-top: 1px solid #252e3c; color: #a0adc0; font-size: 11px; }
.br-footer-links { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
.br-footer a:hover { color: var(--accent-hi); }
@media (max-width: 1120px) {

  .br-header-inner { gap: 12px; padding-inline: 20px; }
  .br-header-identity { gap: 10px; }

  .br-nav-link { padding-inline: 11px; }
}
@media (max-width: 1000px) {
  .br-header-inner { grid-template-columns: minmax(0,1fr) max-content; gap: 8px 10px; padding: 10px 16px; }
  .br-nav { grid-row: 2; grid-column: 1 / -1; width: max-content; max-width: 100%; justify-self: center; }
  .br-wallet { grid-row: 1; grid-column: 2; }
  .br-main { padding-top: 36px; padding-bottom: 44px; }
  .br-footer { padding-inline: 18px; }
}
@media (max-width: 520px) {
  .br-header-inner { padding: 9px 12px; }
  .br-nav { width: 100%; gap: 3px; }
  .br-nav-link { flex: 1 1 0; min-width: 0; padding: 0 6px; font-size: 12px !important; gap: 5px; }
  .br-nav-link svg { width: 13px; height: 13px; }
  .br-brand strong { font-size: 14px; }
  .br-brand img { width: 32px; height: 32px; }

  .br-wallet { gap: 5px; }
  .br-wallet-button { padding-inline: 7px; min-height: 37px; font-size: 11px !important; }
  .br-wallet-network span { display: none; }
  .br-wallet-account > svg:first-child { display: none; }
  .br-wallet-connect-full { display: none; }
  .br-wallet-connect-short { display: inline; }
  .br-wallet-connect .br-wallet-chevron { display: none; }
  .br-main { padding: 28px 13px 36px; }
  .br-intro { margin-bottom: 16px; }
  .br-disconnected { padding: 21px; }
  .br-footer { justify-content: center; text-align: center; flex-direction: column-reverse; gap: 12px; }
}
@media (max-width: 420px) {
  .br-nav-link svg { display: none; }
}
@media (max-width: 355px) {
  .br-brand strong span { display: none; }
  .br-wallet-account .br-wallet-chevron { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .br-intro, .br-disconnected, .br-spin { animation: none !important; }
}

.br-panel-heading {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 15px 17px;
  border-bottom: 1px solid #ffffff0f;
}

.br-panel-icon {
  display: grid;
  width: 37px;
  height: 37px;
  place-items: center;
  flex: 0 0 37px;
  color: var(--accent-hi);
  background: linear-gradient(155deg,var(--accent-low),#1a2636);
  border: 1px solid color-mix(in srgb,var(--accent) 37%,#40506a);
  border-radius: 10px;
  box-shadow: inset 0 1px 0 #ffffff15;
}
.br-panel-icon svg { width: 18px; height: 18px; }
.br-panel-heading-copy { flex: 1; min-width: 0; }
.br-panel-heading-copy h2 {
  font-size: 16px;
  color: #f0f3f9;
  font-weight: 790;
  line-height: 1.25;
  letter-spacing: -.026em;
}
.br-panel-heading-copy p { margin-top: 3px !important; font-size: 11px; color: #a9b5ca; line-height: 1.4; }
.br-panel-heading-action { display: flex; align-items: center; flex-shrink: 0; }
.br-panel-heading-action .br-quiet-button { min-height: 32px; padding: 5px 8px; font-size: 11px !important; }


.br-fee-panel { border-color: #b3945c68; }
.br-fee-panel::before { background: linear-gradient(90deg,transparent,#ddbb80,#a18fc7,transparent); }
.br-fee-panel .br-panel-icon {
  background: linear-gradient(145deg,#51422c,#292a30);
  border-color: #b3945c75;
  color: #f6d69c;
}
.br-fee-body { padding: 13px 17px 15px; }
.br-fee-amount {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid #e1bf8450;
  background: linear-gradient(135deg,#d9ba8020,#ffffff03);
}
.br-fee-amount > div { min-width: 0; display: flex; flex-direction: column; }
.br-fee-amount small { color: #e1cba5; font-size: 11px; font-weight: 650; }
.br-fee-amount strong { font-size: 30px; color: #ffe4b2; letter-spacing: -.047em; line-height: 1.15; font-weight: 820; font-variant-numeric: tabular-nums; }
.br-fee-amount > span { display: inline-flex; gap: 5px; align-items: center; text-align: right; color: #d3c3a9; font-size: 10px; line-height: 1.4; }
.br-fee-amount svg { width: 13px; height: 13px; }
.br-fee-rows { margin-top: 9px; display: grid; }
.br-fee-rows > div {
  min-width: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 1px;
  border-bottom: 1px solid #ffffff0b;
  color: #b2bed1;
  font-size: 11px;
}
.br-fee-rows > div:last-child { border-bottom: 0; }
.br-fee-rows strong { color: #edf0f7; font-weight: 650; text-align: right; }
.br-fee-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding-top: 10px;
  color: #aab8cd;
  font-size: 11px;
  line-height: 1.5;
}
.br-fee-notice svg { color: #e4c990; width: 14px; height: 14px; margin-top: 1px; }

/* ==========================================================================
   Provider network directory.
   ========================================================================== */
.br-count {
  min-width: 33px;
  padding: 4px 8px;
  border-radius: 8px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  font-weight: 750;
  color: var(--accent-hi);
  text-align: center;
  border: 1px solid color-mix(in srgb,var(--accent) 37%,#465268);
  background: var(--accent-low);
}
.br-directory-content { padding: 12px 17px 8px; }
.br-directory-grid {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 7px;
  min-width: 0;
}
.br-directory-expanded { max-height: 270px; overflow-y: auto; scrollbar-color: #4a5870 #121b28; padding-right: 3px; }
.br-network {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 7px;
  min-height: 40px;
  border: 1px solid color-mix(in srgb,var(--chain) 20%,#3d495b);
  border-radius: 9px;
  background: linear-gradient(145deg,color-mix(in srgb,var(--chain) 9%,#212b3b),#18202e);
  transition: border-color .2s,background .2s;
}
.br-network:hover { border-color: color-mix(in srgb,var(--chain) 57%,#49566b); }
.br-network-logo {
  display: grid;
  place-items: center;
  width: 25px; height: 25px; flex: 0 0 25px;
  border-radius: 8px;
  color: var(--chain);
}
.br-network-logo img,
.br-network-logo svg { width: 23px; height: 23px; object-fit: contain; border-radius: 50%; }
.br-network > span:last-child {
  min-width: 0;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  font-size: 11px;
  font-weight: 650;
  color: #d8e1ee;
}
.br-expand-directory {
  color: var(--accent-hi);
  margin-top: 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb,var(--accent) 25%,#3c4658);
  background: #1c2736;
  border-radius: 8px;
  font-size: 11px !important;
  font-weight: 680 !important;
  transition: background .2s,border-color .2s;
}
.br-expand-directory:hover { background: var(--accent-low); border-color: var(--accent-hi); }
.br-expand-directory svg { width: 14px; height: 14px; transition: transform .2s; }
.br-expand-directory[aria-expanded="true"] svg { transform: rotate(180deg); }
.br-catalog-note { padding: 0 17px 13px; color: #a4b1c6; font-size: 10px; line-height: 1.5; }
.br-directory-empty { font-size: 12px; color: #aebbd0; text-align: center; padding: 13px 4px; }

/* ==========================================================================
   Recent transfers and full history drawer.
   ========================================================================== */
.br-history-content { padding: 12px 17px; }
.br-transfer-list { display: grid; gap: 9px; min-width: 0; }
.br-transfer {
  min-width: 0;
  padding: 12px;
  border: 1px solid #42506a;
  border-radius: 12px;
  background: linear-gradient(145deg,#222d3e,#192230);
  box-shadow: inset 0 1px 0 #ffffff0d;
  transition: border-color .2s,box-shadow .2s;
}
.br-transfer:hover {
  border-color: color-mix(in srgb,var(--accent) 45%,#435069);
  box-shadow: inset 0 1px 0 #ffffff1c,0 6px 19px #0003;
}
.br-transfer-compact { padding: 9px 10px; }
.br-transfer-head {
  min-width: 0;
  display: flex;
  align-items: start;
  gap: 9px;
}
.br-transfer-avatars {
  display: flex;
  align-items: center;
  flex: 0 0 46px;
  padding-top: 2px;
}
.br-transfer-avatars > span {
  display: grid;
  place-items: center;
  width: 27px; height: 27px; flex: 0 0 27px;
  border-radius: 50%;
  background: #111a28;
  border: 1px solid #4b5a72;
}
.br-transfer-avatars > span + span { margin-left: -8px; margin-top: 8px; }
.br-transfer-avatars img,
.br-transfer-avatars svg { width: 19px; height: 19px; object-fit: contain; border-radius: 50%; color: #b0bfda; }
.br-transfer-route { min-width: 0; flex: 1; }
.br-transfer-route > div {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 5px;
  color: #e8eef9;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
}
.br-transfer-route strong { max-width: 100%; overflow-wrap: anywhere; }
.br-transfer-route > div svg { width: 13px; height: 13px; color: #9db0c9; }
.br-transfer-route > small {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
  font-size: 10px;
  color: #aebbd0;
}
.br-transfer-route > small svg { width: 10px; height: 10px; }
.br-history-status {
  min-height: 23px;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  line-height: 1.15;
  font-weight: 750;
  border: 1px solid #aebbd040;
  background: #aebbd012;
  color: #bdaec9;
  border-radius: 6px;
  padding: 4px 6px;
}
.br-history-status svg { width: 12px; height: 12px; }
.br-history-status[data-status="completed"] { border-color: #74d9b052; background: #74d9b013; color: #95e9bf; }
.br-history-status[data-status="pending"],
.br-history-status[data-status="partial"] { border-color: #edc57b52; background: #edc57b16; color: #f4d5a2; }
.br-history-status[data-status="failed"] { border-color: #f8899252; background: #f8899214; color: #ffa9af; }
.br-history-status[data-status="refunded"] { border-color: #94a9ef52; background: #94a9ef14; color: #bdcbf8; }

.br-transfer-bottom {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: center;
  margin-top: 9px;
  color: #9daec4;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.br-transfer-value { color: #e5ecf7; font-weight: 700; }
.br-transfer-bottom > a {
  margin-left: auto;
  color: var(--accent-hi) !important;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 650;
}
.br-transfer-bottom > a svg { width: 12px; height: 12px; }
.br-transfer-bottom > a:hover { color: white !important; }
.br-transfer-received {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #9eafc5;
  font-size: 10px;
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px solid #ffffff0f;
}
.br-transfer-received > strong { color: #e5ecf7; }


.br-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 7px;
  min-height: 112px;
  padding: 15px 12px;
  text-align: center;
  border: 1px dashed #465268;
  border-radius: 11px;
  background: #10182584;
}
.br-empty-icon {
  color: var(--accent-hi);
  width: 33px; height: 33px;
  display: grid; place-items: center;
  border: 1px solid color-mix(in srgb,var(--accent) 35%,#465268);
  border-radius: 9px;
  background: var(--accent-low);
}
.br-empty-icon svg { width: 17px; height: 17px; }
.br-empty h3 { color: #e7edf7; font-size: 13px; font-weight: 720; }
.br-empty > p { color: #aebbd0; font-size: 11px; max-width: 290px; line-height: 1.55; }
.br-empty > .br-quiet-button { margin-top: 3px; }
.br-fatal { display: grid; place-items: center; padding: 20px; }
.br-fatal > .br-empty { max-width: 460px; padding: 35px 24px; width: 100%; }
.br-fatal .br-empty h3 { font-size: 21px; }

.br-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 11px;
  background: #9fafd90d;
  border: 1px solid #889ab232;
  border-radius: 9px;
  color: #b6c4d9;
  font-size: 11px;
  line-height: 1.5;
}
.br-notice svg { width: 15px; height: 15px; margin-top: 1px; }
.br-notice-warning { border-color: #edc57b4b; background: #edc57b14; color: #efcf9e; }

.br-loading-rows { display: grid; gap: 8px; }
.br-skeleton-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px;
  min-height: 47px;
  border: 1px solid #3a485e;
  border-radius: 10px;
  background: #1a2331;
}
.br-skeleton-row > div { display: grid; gap: 6px; flex: 1; }
.br-skeleton-row > span,
.br-skeleton-row i {
  display: block;
  background: linear-gradient(105deg,#293448 25%,#414e62 46%,#293448 65%);
  background-size: 220% 100%;
  animation: br-wave 1.65s ease infinite;
  border-radius: 5px;
}
.br-skeleton-row > span { width: 28px; height: 28px; }
.br-skeleton-row > div > i:first-child { width: 62%; height: 10px; }
.br-skeleton-row > div > i:last-child { width: 40%; height: 7px; }
.br-skeleton-row > i { width: 35px; height: 17px; }

.br-search {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid #48566c;
  border-radius: 9px;
  padding: 7px 9px;
  min-height: 37px;
  background: #121b29;
  color: #a7b6ce;
}
.br-search:focus-within { border-color: var(--accent-hi); box-shadow: 0 0 0 2px var(--accent-glow); }
.br-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0 !important;
  color: #edf1fa;
  background: transparent;
  font-size: 12px;
}
.br-search input::placeholder { color: #9cabc0; }
.br-search input::-webkit-search-cancel-button { display: none; }
.br-search svg { width: 15px; height: 15px; }
.br-search button { color: #c6d1e4; border: 0; background: transparent; padding: 3px; }
.br-directory-content .br-search { margin-bottom: 9px; }

.br-drawer { color-scheme: dark; }
.br-drawer-accent {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg,var(--accent),#c7a6eb,#edc57b);
}
.br-drawer-heading {
  background: linear-gradient(145deg,var(--accent-low),#182130 65%);
  border-bottom: 1px solid #465269;
  padding: 23px 20px 15px !important;
}
.br-drawer-title { display: flex; align-items: center; gap: 11px; padding-right: 35px; }
.br-drawer-title h2 { font-size: 23px; font-weight: 800; letter-spacing: -.04em; color: #f1f5fb; }
.br-drawer-title p { font-size: 11px; color: #b1bed3; font-weight: 500; margin-top: 3px; }
.br-drawer-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 15px;
  padding: 11px 12px;
  border: 1px solid #46546b;
  border-radius: 11px;
  background: #171f2e;
  color: #bac6d8;
  font-size: 12px;
  font-weight: 550;
}
.br-drawer-summary strong { color: var(--accent-hi); font-size: 19px; margin-right: 4px; line-height: 1; font-variant-numeric: tabular-nums; }
.br-drawer-content {
  padding: 16px 20px 26px !important;
  scrollbar-color: #4a5870 #121b28;
}
.br-drawer-filters { display: grid; gap: 9px; margin-bottom: 13px; }
.br-filter-select {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
  color: #b4c1d5;
  font-size: 12px;
}
.br-filter-select select {
  color: #e9f0fa;
  background: #1e293a;
  border: 1px solid #46546d;
  border-radius: 9px;
  min-height: 35px;
  min-width: 130px;
  padding: 5px 9px;
  font-size: 12px;
}
.br-drawer-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: #a4b2c8;
  font-size: 11px;
  line-height: 1.65;
  margin-top: 15px;
  padding: 12px 0;
  border-top: 1px solid #ffffff16;
}
.br-drawer-note svg { flex: 0 0 14px; width: 14px; height: 14px; margin-top: 2px; color: var(--accent-hi); }

/* ==========================================================================
   Compact instruction strip and footer.
   ========================================================================== */
.br-guide { padding: 15px 17px 17px; margin-bottom: 22px; }
.br-guide-head { display: flex; justify-content: space-between; gap: 8px 15px; align-items: center; margin-bottom: 12px; }
.br-guide-head > h2 { color: #f0f3fa; font-size: 17px; font-weight: 780; letter-spacing: -.026em; }
.br-guide-head > span { color: #aab8cc; font-size: 11px; display: flex; gap: 5px; align-items: center; }
.br-guide-head svg { width: 13px; height: 13px; color: var(--accent-hi); }
.br-guide-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; }
.br-guide-step {
  display: flex;
  align-items: start;
  gap: 10px;
  min-width: 0;
  padding: 12px;
  background: linear-gradient(155deg,#253044,#192230);
  border: 1px solid #3e4c62;
  border-radius: 11px;
  transition: border-color .2s,transform .2s;
}
.br-guide-step:hover { border-color: var(--accent-hi); transform: translateY(-2px); }
.br-guide-step > span {
  display: grid; place-items: center;
  width: 33px; height: 33px; flex: 0 0 33px;
  border-radius: 9px;
  color: var(--accent-hi);
  border: 1px solid color-mix(in srgb,var(--accent) 30%,#42506a);
  background: var(--accent-low);
}
.br-guide-step > span svg { width: 17px; height: 17px; }
.br-guide-step h3 { color: #e8eef8; font-size: 13px; line-height: 1.3; font-weight: 730; }
.br-guide-step p { color: #aebbd0; font-size: 11px; line-height: 1.55; margin-top: 4px !important; }



.br-panel { border: 1px solid #303b4b; border-radius: 14px; background: #171f2c; min-width: 0; }
.br-details-content { display: flex; flex-direction: column; gap: 12px; }
.br-details-content .br-guide { margin: 0; }
.br-guide-head { flex-wrap: wrap; }
.br-guide-grid { grid-template-columns: minmax(0,1fr); gap: 7px; }
.br-guide-step { background: #1b2533; padding: 10px; }
.br-drawer-heading { background: #151d2a; }
.br-drawer-accent { background: linear-gradient(90deg,var(--accent),#ae9aeb,transparent); }
@media (max-width: 450px) {
  .br-drawer-content { padding: 13px !important; }
  .br-drawer-heading { padding: 19px 13px 13px !important; }
  .br-directory-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .br-transfer-head { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
  .br-header, .br-header *, .br-intro, .br-disconnected, .br-drawer * { animation: none !important; transition: none !important; }
}

@keyframes floatCard {
    0%, 100% { transform: translateY(0px); }
    50%       { transform: translateY(-7px); }
  }
  @keyframes shimmerBorder {
    0%   { background-position: -200% 0; }
    100% { background-position:  200% 0; }
  }
  @keyframes pulseGlow {
    0%, 100% { opacity: 0.55; }
    50%      { opacity: 1; }
  }
  @keyframes orbFloat {
    0%, 100% { transform: scale(1)   translateY(0px);   opacity: 0.45; }
    50%      { transform: scale(1.1) translateY(-20px);  opacity: 0.7; }
  }
  @keyframes shimmerBtn {
    0%   { background-position: -200% center; }
    100% { background-position:  200% center; }
  }
  @keyframes spinFade {
    0%   { opacity: 0.4; }
    50%  { opacity: 1; }
    100% { opacity: 0.4; }
  }

  .br-classic .lifi-widget-container {
    width: 100% !important;
    max-width: 480px !important;
    margin: 0 auto !important;
    min-height: 500px !important;
    position: relative !important;
  }

  .br-classic .lifi-widget-container > div {
    border-radius: 24px !important;
    border: 1px solid rgba(139,92,246,0.2) !important;
    background: rgba(4,4,14,0.85) !important;
    backdrop-filter: blur(24px) !important;
    box-shadow: 0 8px 40px rgba(0,0,0,0.3) !important;
    overflow: visible !important;
    transition: all 0.3s ease !important;
    min-height: 500px !important;
  }

  .br-classic .lifi-widget-container > div:hover {
    border-color: rgba(139,92,246,0.4) !important;
    box-shadow: 0 8px 60px rgba(139,92,246,0.1) !important;
  }

  /* Force dark theme for LiFi widget */
  .br-classic .lifi-widget-container * {
    color-scheme: dark !important;
  }

  .br-classic .lifi-widget-container .MuiPaper-root {
    background-color: rgba(4,4,14,0.95) !important;
    color: #ffffff !important;
  }

  .br-classic .lifi-widget-container .MuiInputBase-root {
    background-color: rgba(255,255,255,0.05) !important;
    color: #ffffff !important;
  }

  .br-classic .lifi-widget-container .MuiOutlinedInput-notchedOutline {
    border-color: rgba(139,92,246,0.3) !important;
  }





  .br-classic .lifi-widget-container .MuiButton-containedPrimary:not(.Mui-disabled):not(:disabled) {
    background: linear-gradient(135deg, #8b5cf6, #ec4899) !important;
    color: #ffffff !important;
  }

.br-classic { background: #03030f; }
.br-classic .br-disconnected { background: rgba(4,4,14,.8); border-color: #8b5cf64d; }
.br-classic .br-primary-button { background: linear-gradient(135deg,#8b5cf6,#ec4899); color: white; border-color: #a78bfa70; }
.br-classic .br-connect-icon { color: #c4b5fd; background: #8b5cf61a; border-color: #8b5cf64d; }
.br-classic .br-empty { padding: 28px 18px; border-color: #8b5cf64d; background: #080817; }
.br-classic .br-widget-host { max-width: 480px; }
.br-classic .br-header { z-index: 25; }
.br-network-picker { display: grid; gap: 8px; margin-top: 12px; }
.br-network-option { width: 100%; display: flex; align-items: center; gap: 10px; text-align: left; background: #1b2533; border: 1px solid #3b485b; border-radius: 10px; padding: 10px; color: #e7eefb; }
.br-network-option > span:nth-child(2) { flex: 1; min-width: 0; font-size: 13px; font-weight: 650; }
.br-network-option small { display: block; color: #9daec4; font-weight: 500; font-size: 11px; }
.br-network-option > svg { width: 16px; height: 16px; color: var(--accent-hi); }
.br-network-option:hover:not(:disabled), .br-network-option[aria-current="true"] { border-color: var(--accent-hi); background: var(--accent-low); }
@media (prefers-reduced-motion: reduce) {
  .br-classic [style*="animation"] { animation: none !important; }
}
`;
