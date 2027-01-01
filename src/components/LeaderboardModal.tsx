// src/components/LeaderboardModal.tsx
// Genesis Season — verified reputation ranking. Existing API contract unchanged.
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody,
  ModalFooter, ModalCloseButton, useToast,
} from "@chakra-ui/react";
import { useAccount, useChainId } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  FiArrowUpRight, FiAward, FiCheck, FiCopy, FiCreditCard, FiInfo,
  FiRefreshCw, FiSearch, FiShield, FiTrendingUp, FiUsers, FiX, FiAlertCircle,
} from "react-icons/fi";
import {
  GENESIS_API_URL, GENESIS_IP_THRESHOLD, SONEIUM_CHAIN_ID,
} from "../constants/contracts";
import { useGenesisReputation } from "../hooks/useGenesisReputation";

type Row = { address: string; score: number; rank: number };
type Rank = { rank: number | null; score: number; total_users: number };
type LeaderboardResult = { leaderboard?: Row[]; users?: Row[]; total?: number };

type LeaderboardModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

const TOP_LIMIT = 50;
const SEARCH_LIMIT = 10;
const POLL_INTERVAL = 30_000;
const explorer = "https://soneium.blockscout.com/address/";
const fmt = (n: number) => n.toLocaleString("en-US");
const isCount = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

async function read<T>(params: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${GENESIS_API_URL}${params}`, { signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error || "Leaderboard unavailable");
  return result as T;
}

function readRows(data: LeaderboardResult, searching: boolean): Row[] {
  const rows = searching ? data?.users : data?.leaderboard;
  if (!Array.isArray(rows) || rows.some(row =>
    !row || !/^0x[0-9a-f]{40}$/i.test(row.address) ||
    !isCount(row.rank) || row.rank < 1 || !isCount(row.score)
  )) throw new Error("Invalid leaderboard response");

  // Always keep the authoritative server rank rather than recalculating it.
  return rows;
}

function readRank(data: Rank): Rank {
  if (!data || !isCount(data.score) || !isCount(data.total_users) ||
    (data.rank !== null && (!isCount(data.rank) || data.rank < 1))) {
    throw new Error("Invalid wallet ranking response");
  }
  return data;
}

const styles = `
.gl-root {
  --gl-text:#f2f3ff;
  --gl-muted:#b2b9d1;
  --gl-dim:#929cb4;
  --gl-line:#b5bbdf26;
  --gl-purple:#c6b5ff;
  --gl-cyan:#7de6e3;
  --gl-gold:#ffda98;
  --gl-green:#83e9b0;
  --gl-ease:cubic-bezier(.22,1,.36,1);
  font-family:Inter,"Segoe UI",sans-serif;
  color:var(--gl-text);
  color-scheme:dark;
  font-variant-numeric:tabular-nums;
  line-height:1.55;
  font-size:14px;
}
.gl-root *, .gl-root *::before,.gl-root *::after {box-sizing:border-box;}
.gl-root :is(h2,h3,p,dl,dd){margin:0;}
.gl-root :is(button,input){font:inherit;}
.gl-root button{cursor:pointer;}
.gl-root button:disabled{cursor:not-allowed;}
.gl-root a{text-decoration:none;}
.gl-root :is(button,input,a):focus-visible {
  outline:2px solid #b5e8ff;
  outline-offset:3px;
}
.gl-header {
  position:relative;
  isolation:isolate;
  overflow:hidden;
  padding:28px 68px 24px 28px;
  border-bottom:1px solid var(--gl-line);
  background:linear-gradient(120deg,#1d2034,#272033 67%,#2c252c);
}
.gl-header::before {
  content:"";
  pointer-events:none;
  position:absolute;
  inset:0 0 auto;
  height:2px;
  background:linear-gradient(90deg,#7de6e3,#b3b0ff 35%,#d4a9f4 65%,#f6d29a);
}
.gl-header::after {
  content:"";
  pointer-events:none;
  position:absolute;
  z-index:-1;
  width:300px;height:300px;
  right:-42px;top:-150px;
  background:radial-gradient(circle,#e8ba7540,transparent 70%);
}
.gl-network {
  display:flex;
  align-items:center;
  gap:7px;
  margin-bottom:13px;
  color:#d5c9f3;
  font-size:12px;
  font-weight:650;
}
.gl-network img {width:20px;height:20px;object-fit:contain;display:block;}
.gl-heading {
  display:flex;
  align-items:center;
  gap:14px;
}
.gl-emblem {
  width:51px;height:51px;
  border-radius:15px;
  flex-shrink:0;
  display:grid;
  place-items:center;
  color:var(--gl-gold);
  background:linear-gradient(140deg,#d9ac6736,#d9ac670b);
  border:1px solid #f5ce854a;
  box-shadow:inset 0 1px 0 #fff1,0 8px 26px #e6bb6915;
}
.gl-emblem svg {width:27px;height:27px;stroke-width:1.6;}
.gl-header h2 {
  font-size:clamp(23px,3vw,32px);
  line-height:1.12;
  letter-spacing:-.043em;
  font-weight:750;
  color:#fcf9ff;
}
.gl-header p {color:#bfc3d8;font-size:13px;margin-top:7px;font-weight:450;}
.gl-content {
  display:flex;
  flex-direction:column;
  gap:20px;
  padding:24px 28px;
  min-width:0;
}
.gl-overview {
  border:1px solid var(--gl-line);
  border-radius:18px;
  background:linear-gradient(135deg,#232438a3,#161827a3);
  overflow:hidden;
}
.gl-overview-head {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:12px;
  padding:13px 15px;
  border-bottom:1px solid var(--gl-line);
}
.gl-wallet {
  display:flex;
  align-items:center;
  min-width:0;
  gap:9px;
}
.gl-wallet-icon {
  display:grid;place-items:center;
  width:32px;height:32px;
  flex-shrink:0;
  border-radius:9px;
  background:#b6a7ff12;
  border:1px solid #b6a7ff25;
  color:var(--gl-purple);
}
.gl-wallet strong{display:block;font-size:13px;font-weight:650;line-height:1.25;color:var(--gl-text);}
.gl-wallet small{display:block;color:var(--gl-muted);font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;}
.gl-button {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:7px;
  flex-shrink:0;
  min-height:36px;
  padding:8px 12px;
  border:1px solid #bfc9ea30;
  border-radius:10px;
  background:#24273a;
  color:var(--gl-text);
  font-size:12px!important;
  font-weight:650!important;
  line-height:1.3;
  transition:background .2s,border-color .2s,transform .25s var(--gl-ease);
}
.gl-button:not(:disabled):hover{background:#36394e;border-color:#c8baff75;transform:translateY(-1px);}
.gl-button:not(:disabled):active{transform:translateY(0);}
.gl-button:disabled{opacity:.55;}
.gl-button svg{flex-shrink:0;}
.gl-metrics {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  padding:16px 0;
}
.gl-metric {
  min-width:0;
  padding:0 18px;
  display:flex;
  flex-direction:column;
  gap:6px;
  --metric-color:var(--gl-purple);
}
.gl-metric + .gl-metric {border-left:1px solid var(--gl-line);}
.gl-metric-label {
  display:flex;
  align-items:center;
  gap:6px;
  color:var(--gl-muted);
  font-size:12px;
  font-weight:550;
}
.gl-metric-label svg {color:var(--metric-color);flex-shrink:0;}
.gl-value {
  color:var(--metric-color);
  font-size:clamp(22px,3.8vw,32px);
  font-weight:730;
  line-height:1.15;
  letter-spacing:-.045em;
  overflow-wrap:anywhere;
}
.gl-value span {color:var(--gl-dim);font-size:15px;font-weight:550;letter-spacing:0;}
.gl-value.gl-word {font-size:19px;letter-spacing:-.025em;}
.gl-metric small{color:var(--gl-dim);font-size:11px;}
.gl-track {
  overflow:hidden;
  height:5px;width:100%;
  border-radius:20px;
  background:#b4bded1b;
}
.gl-track > span {
  display:block;
  height:100%;
  border-radius:20px;
  background:linear-gradient(90deg,#b7a0f4,#dfb4fa);
  transition:width .6s var(--gl-ease);
}
.gl-metric .gl-track > span {background:linear-gradient(90deg,#cd9a54,#ffe3a9);}
.gl-notice {
  display:flex;
  align-items:flex-start;
  gap:9px;
  padding:11px 15px;
  background:#dbb46b0b;
  color:#e7ce9e;
  border-top:1px solid #e8c38226;
  font-size:12px;
  line-height:1.5;
}
.gl-notice svg{flex-shrink:0;margin-top:2px;}
.gl-public-notice {
  display:flex;
  align-items:center;
  gap:10px;
  border:1px solid var(--gl-line);
  border-radius:13px;
  background:#c5bfff08;
  padding:14px;
  color:var(--gl-muted);
  font-size:13px;
}
.gl-public-notice svg{color:var(--gl-purple);flex-shrink:0;}
.gl-toolbar {
  display:flex;
  flex-direction:column;
  gap:11px;
}
.gl-toolbar-title {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:10px;
}
.gl-toolbar-title h3 {
  color:#f3f1ff;
  font-size:16px;
  font-weight:700;
  letter-spacing:-.015em;
}
.gl-subtext {font-size:12px;color:var(--gl-dim);}
.gl-controls {
  display:flex;
  align-items:stretch;
  gap:9px;
}
.gl-search {
  min-width:0;
  flex:1;
  display:flex;
  align-items:center;
  gap:11px;
  padding:0 13px;
  min-height:43px;
  border-radius:11px;
  border:1px solid var(--gl-line);
  background:#0c0f1b;
  color:var(--gl-dim);
  transition:border-color .2s,box-shadow .2s;
}
.gl-search:focus-within {border-color:#b7aaff90;box-shadow:0 0 0 3px #b7aaff15;}
.gl-search > svg {flex-shrink:0;}
.gl-search input {
  min-width:0;width:100%;height:100%;
  border:0;background:transparent;
  font-size:13px;color:var(--gl-text);
  outline:none!important;
}
.gl-search input::-webkit-search-cancel-button {display:none;}
.gl-search input::placeholder {color:#949db6;}
.gl-search input[aria-invalid=true]{color:#ffe0ac;}
.gl-icon-button {
  background:transparent;
  border:1px solid transparent;
  border-radius:8px;
  display:grid;
  place-items:center;
  width:28px;height:28px;
  flex-shrink:0;
  color:var(--gl-dim);
  transition:background .2s,color .2s;
}
.gl-icon-button:hover {background:#c9c4ff15;color:#fff;}
.gl-table-shell {
  border:1px solid var(--gl-line);
  border-radius:15px;
  overflow:hidden;
  background:#101321;
}
.gl-table {
  width:100%;
  border-collapse:separate;
  border-spacing:0;
  table-layout:auto;
  text-align:left;
}
.gl-table thead th {
  font-size:10px;
  line-height:1.35;
  letter-spacing:.075em;
  text-transform:uppercase;
  font-weight:700;
  color:#b0b7ce;
  background:#1c2030;
  padding:12px 15px;
  border-bottom:1px solid var(--gl-line);
  white-space:nowrap;
}
.gl-table th:first-child {width:86px;}
.gl-table th:nth-child(3){width:28%;}
.gl-table th:last-child {width:21%;}
.gl-table td {
  padding:13px 15px;
  border-bottom:1px solid #b5bbdf12;
  vertical-align:middle;
  transition:background .2s;
}
.gl-table tbody tr:last-child td {border-bottom:0;}
.gl-table tbody tr:hover td {background:#c4c6ff08;}
.gl-table tr.gl-me td {background:#b49eff10;}
.gl-table tr.gl-me td:first-child {box-shadow:inset 3px 0 0 #bdacff;}
.gl-rank {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:4px;
  min-width:43px;
  min-height:29px;
  padding:4px 7px;
  border:1px solid #b7c3df25;
  border-radius:8px;
  color:#c1c8de;
  background:#b5c3e40a;
  font-weight:730;
  font-size:12px;
  white-space:nowrap;
}
.gl-rank[data-rank="1"]{color:#ffe3a9;background:#f1ba6d17;border-color:#edc27a5c;}
.gl-rank[data-rank="2"]{color:#e4eaff;background:#c4d2ec16;border-color:#c4d2ec45;}
.gl-rank[data-rank="3"]{color:#e5b29b;background:#d39c7b14;border-color:#d39c7b49;}
.gl-table tr[data-rank="1"] td {background-image:linear-gradient(90deg,#f3c87906,transparent);}
.gl-address-cell {
  display:flex;
  align-items:center;
  gap:10px;
  min-width:0;
}
.gl-avatar {
  position:relative;
  display:grid;place-items:center;
  width:32px;height:32px;
  flex-shrink:0;
  border-radius:10px;
  color:#fff;
  border:1px solid #ffffff27;
  background:linear-gradient(140deg,hsl(var(--wallet-hue) 52% 45%),hsl(var(--wallet-hue-alt) 42% 23%));
}
.gl-avatar::after{content:"";position:absolute;inset:5px;border:1px solid #ffffff35;border-radius:6px;transform:rotate(12deg);pointer-events:none;}
.gl-avatar svg{z-index:1;stroke-width:1.6;}
.gl-address-main {min-width:0;}
.gl-address {
  display:flex;
  align-items:center;
  gap:6px;
  width:fit-content;
  white-space:nowrap;
  font:600 12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;
  color:#e6e5f7;
  transition:color .2s;
}
.gl-address svg{color:#9ea7c3;flex-shrink:0;}
.gl-address:hover,.gl-address:hover svg {color:#d8bfff;}
.gl-address-meta {font-size:10px;color:var(--gl-purple);margin-top:3px;}
.gl-copy{opacity:.65;}
.gl-copy:hover,.gl-copy:focus-visible{opacity:1;}
.gl-score-cell {min-width:87px;}
.gl-score {
  display:flex;
  align-items:baseline;
  gap:4px;
  font-size:16px;
  font-weight:730;
  letter-spacing:-.02em;
  color:#eadbff;
  line-height:1.3;
  margin-bottom:6px;
}
.gl-score small{font-size:11px;color:var(--gl-dim);font-weight:550;letter-spacing:0;}
.gl-score-cell.gl-met .gl-score{color:var(--gl-gold);}
.gl-score-cell.gl-met .gl-track > span{background:linear-gradient(90deg,#c99452,#ffe2a1);}
.gl-tag {
  display:inline-flex;
  align-items:center;
  gap:5px;
  border:1px solid #b4a3ee2a;
  border-radius:8px;
  padding:5px 8px;
  color:#d1c5ee;
  background:#b5a2e90d;
  font-weight:620;
  font-size:11px;
  line-height:1.25;
  white-space:nowrap;
}
.gl-tag svg{flex-shrink:0;}
.gl-tag.gl-met {
  color:var(--gl-green);
  background:#78ebad0e;
  border-color:#78ebad35;
}
.gl-empty {
  min-height:170px;
  display:flex;
  flex-direction:column;
  gap:8px;
  align-items:center;
  justify-content:center;
  text-align:center;
  padding:28px 18px;
  border:1px solid var(--gl-line);
  border-radius:15px;
  background:#101321;
  color:var(--gl-muted);
}
.gl-empty-icon {
  display:grid;place-items:center;
  width:44px;height:44px;
  border:1px solid #c0b9f82b;
  border-radius:12px;
  background:#c0b9f80d;
  color:var(--gl-purple);
}
.gl-empty h3 {font-size:15px;color:var(--gl-text);font-weight:680;}
.gl-empty p {max-width:340px;font-size:13px;}
.gl-empty .gl-button{margin-top:4px;}
.gl-inline-alert {color:#ebcfa3;font-size:12px;display:flex;align-items:center;gap:8px;}
.gl-inline-alert svg{flex-shrink:0;}
.gl-footer {
  display:flex;
  justify-content:space-between;
  align-items:flex-start;
  gap:13px;
  padding:15px 28px;
  background:#11131f;
  border-top:1px solid var(--gl-line);
  font-size:11px;color:var(--gl-dim);
}
.gl-footer > span:first-child{display:flex;align-items:flex-start;gap:7px;}
.gl-footer svg{flex-shrink:0;margin-top:2px;color:var(--gl-cyan);}
.gl-footer > span:last-child{text-align:right;}
.gl-spin{animation:gl-spin 1.1s linear infinite;}
@keyframes gl-spin {to{transform:rotate(360deg);}}
@keyframes gl-appear{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:translateY(0);}}
.gl-overview,.gl-toolbar,.gl-table-shell,.gl-empty,.gl-public-notice{animation:gl-appear .4s var(--gl-ease) both;}
.gl-toolbar{animation-delay:40ms;}
.gl-table-shell,.gl-empty{animation-delay:70ms;}
@media(max-width:680px){
  .gl-header{padding:21px 50px 20px 19px;}
  .gl-emblem{width:43px;height:43px;border-radius:12px;}
  .gl-emblem svg{width:23px;height:23px;}
  .gl-heading{gap:10px;}
  .gl-content{padding:18px;gap:16px;}
  .gl-metric{padding-inline:13px;}
  .gl-table td,.gl-table thead th{padding:12px 9px;}
  .gl-table th:first-child{width:56px;}
  .gl-table th:last-child{width:auto;}
  .gl-address-cell{gap:6px;}
  .gl-avatar{width:27px;height:27px;border-radius:8px;}
  .gl-copy{width:24px;}
  .gl-footer{padding:13px 18px;}
}
@media(max-width:480px){
  .gl-header h2{font-size:23px;}
  .gl-header p{font-size:12px;}
  .gl-content{padding:13px;gap:14px;}
  .gl-overview-head{padding:11px;}
  .gl-wallet strong{font-size:12px;}
  .gl-button{padding:7px 9px;font-size:11px!important;}
  .gl-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 0;}
  .gl-metric{padding-inline:12px;}
  .gl-metric:nth-child(3){grid-column:1/-1;border-left:0;border-top:1px solid var(--gl-line);padding-top:12px;flex-direction:row;align-items:center;justify-content:space-between;}
  .gl-metric:nth-child(3) small{display:none;}
  .gl-metric:nth-child(3) .gl-value{font-size:19px;}
  .gl-metric-label{font-size:11px;}
  .gl-table td,.gl-table thead th{padding:11px 7px;}
  .gl-table thead th{font-size:9px;letter-spacing:.025em;}
  .gl-table th:first-child{width:41px;}
  .gl-table th:nth-child(3){width:auto;}
  .gl-table{table-layout:fixed;}
  .gl-table th:nth-child(2){width:34%;}
  .gl-table th:last-child{width:26%;}
  .gl-tag{max-width:100%;}
  .gl-rank{min-width:32px;font-size:11px;padding:4px;}
  .gl-rank svg,.gl-avatar,.gl-copy,.gl-address svg{display:none;}
  .gl-address{font-size:11px;}
  .gl-score{font-size:14px;}
  .gl-score small{font-size:10px;}
  .gl-score-cell{min-width:55px;}
  .gl-tag{white-space:normal;font-size:10px;padding:5px 6px;}
  .gl-tag svg{display:none;}
  .gl-footer{padding:12px 13px;flex-direction:column;gap:5px;}
  .gl-footer > span:last-child{text-align:left;padding-left:20px;}
}
@media(max-width:350px){
  .gl-content{padding:9px;}
  .gl-header{padding-left:12px;}
  .gl-heading{gap:8px;}
  .gl-emblem{display:none;}
  .gl-table td,.gl-table thead th{padding:8px 5px;}
  .gl-address{font-size:10px;}
  .gl-tag{font-size:9px;}
}
@media(prefers-reduced-motion:reduce){
  .gl-root *,.gl-root *::before,.gl-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;}
}
`;

function shortAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function ProgressBar({ score, label }: { score: number; label: string }) {
  const progress = Math.max(0, Math.min(100, score / GENESIS_IP_THRESHOLD * 100));
  return (
    <div className="gl-track" role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}
      aria-valuetext={`${score} of ${GENESIS_IP_THRESHOLD} points`}>
      <span style={{ width: progress + "%" }}/>
    </div>
  );
}

function WalletAvatar({ address }: { address: string }) {
  // Deterministic decorative color from the public address; not a profile or identity claim.
  const hue = parseInt(address.slice(2, 8), 16) % 360;
  return (
    <span className="gl-avatar" aria-hidden="true"
      style={{ "--wallet-hue": hue, "--wallet-hue-alt": (hue + 66) % 360 } as React.CSSProperties}>
      <FiCreditCard size={14}/>
    </span>
  );
}

function RankingRow({ row, current, onCopy }: { row: Row; current: boolean; onCopy: (address: string) => void }) {
  const met = row.score >= GENESIS_IP_THRESHOLD;
  return (
    <tr className={current ? "gl-me" : undefined} data-rank={row.rank} data-wallet={row.address}>
      <td>
        <span className="gl-rank" data-rank={row.rank} aria-label={`Rank ${row.rank}`}>
          {row.rank <= 3 && <FiAward size={12} aria-hidden="true"/>} #{fmt(row.rank)}
        </span>
      </td>
      <td>
        <div className="gl-address-cell">
          <WalletAvatar address={row.address}/>
          <div className="gl-address-main">
            <a className="gl-address" href={explorer + row.address} title={row.address}
              aria-label={`View wallet ${row.address} on Soneium Blockscout`}
              target="_blank" rel="noopener noreferrer">
              {shortAddress(row.address)} <FiArrowUpRight size={12}/>
            </a>
            {current && <div className="gl-address-meta">Your wallet</div>}
          </div>
          <button type="button" className="gl-icon-button gl-copy" title="Copy wallet address"
            aria-label={`Copy wallet ${row.address}`} onClick={() => onCopy(row.address)}>
            <FiCopy size={13}/>
          </button>
        </div>
      </td>
      <td>
        <div className={`gl-score-cell ${met ? "gl-met" : ""}`}>
          <div className="gl-score">{fmt(row.score)} <small>/ {GENESIS_IP_THRESHOLD}</small></div>
          <ProgressBar score={row.score} label={`Reputation progress for ${shortAddress(row.address)}`}/>
        </div>
      </td>
      <td>
        <span className={`gl-tag ${met ? "gl-met" : ""}`}>
          {met ? <><FiCheck size={12}/> Threshold met</> : "In progress"}
        </span>
      </td>
    </tr>
  );
}

export function LeaderboardModal({ isOpen, onClose }: LeaderboardModalProps) {
  const { address, isConnected } = useAccount();
  const chain = useChainId();
  const connected = !!address && isConnected;
  const active = connected && chain === SONEIUM_CHAIN_ID;
  const toast = useToast();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const valid = !search.trim() || /^(?:0x)?[0-9a-f]{1,40}$/i.test(search.trim());
  const termValid = !term || /^(?:0x)?[0-9a-f]{1,40}$/i.test(term);
  const settling = search.trim() !== term;
  const status = useGenesisReputation(address, isOpen && active);
  const confirmedBlock = active ? status.data?.confirmedBlock : undefined;
  const users = useQuery({
    queryKey: ["genesis-leaderboard", term, confirmedBlock],
    enabled: isOpen && valid && termValid && !settling,
    queryFn: async ({ signal }) => {
      const result = await read<LeaderboardResult>(term ? `?search=${encodeURIComponent(term)}` : "", signal);
      readRows(result, !!term);
      return result;
    },
    refetchInterval: POLL_INTERVAL,
    retry: 1,
  });

  // Indexed wallet ranking is public, even if the wallet is connected on another chain.
  // Fresh score verification still requires Soneium.
  const rank = useQuery({
    queryKey: ["genesis-leaderboard", "rank", address?.toLowerCase(), confirmedBlock],
    enabled: isOpen && connected,
    queryFn: async ({ signal }) => readRank(await read<Rank>(`?userAddress=${address}`, signal)),
    refetchInterval: POLL_INTERVAL,
    retry: 1,
  });

  const rows = (term ? users.data?.users : users.data?.leaderboard) ?? [];
  const score = active && !status.isError &&
    status.data?.wallet?.toLowerCase() === address?.toLowerCase()
    ? status.data?.score : undefined;
  const rankLabel = !rank.data || rank.isError ? "—" :
    rank.data.rank === null ? "Unranked" : "#" + fmt(rank.data.rank);
  const totalWallets = rank.isError ? undefined : rank.data?.total_users;
  const rankingBusy = users.isFetching || (connected && rank.isFetching);
  const thresholdMet = score !== undefined && score >= GENESIS_IP_THRESHOLD;

  async function refreshRanking() {
    if (!valid || !termValid || settling) return;
    await Promise.all([
      users.refetch(),
      ...(connected ? [rank.refetch()] : []),
    ]);
  }

  async function refreshScore() {
    if (!active || status.isFetching) return;
    const updated = await status.refetch();
    if (!updated.isError) {
      // The confirmed block is in the query key, so a newer block also refreshes the ranking.
      void rank.refetch();
      if (valid && termValid && !settling) void users.refetch();
    }
  }

  async function copyAddress(wallet: string) {
    try {
      await navigator.clipboard.writeText(wallet);
      toast({ title: "Wallet address copied", status: "success", duration: 2000, isClosable: true });
    } catch {
      toast({ title: "Could not copy address", description: wallet, status: "warning", duration: 4500, isClosable: true });
    }
  }

  function clearSearch() {
    setSearch("");
    setTerm("");
    searchRef.current?.focus();
  }

  const waiting = settling || users.isLoading;
  const displayState = !valid ? "invalid" : waiting ? "loading" :
    users.isError && rows.length === 0 ? "error" : rows.length === 0 ? "empty" : "ready";

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered scrollBehavior="inside"
      size="xl">
      <ModalOverlay bg="rgba(5,6,14,.82)" backdropFilter="blur(9px)"/>
      <ModalContent className="gl-root" bg="#121522" color="#f2f3ff"
        border="1px solid rgba(176,164,232,.33)" borderRadius="22px"
        mx={{ base: 2, md: 5 }} maxW="880px" maxH="min(88vh, 880px)"
        boxShadow="0 28px 110px #0009, inset 0 1px 0 #fff1" overflow="hidden">
        <style>{styles}</style>

        <ModalHeader p={0}>
          <div className="gl-header">
            <div className="gl-network"><img src="/soneium.png" alt=""/> Soneium · Genesis Season</div>
            <div className="gl-heading">
              <span className="gl-emblem"><FiAward aria-hidden="true"/></span>
              <div>
                <h2>Genesis Leaderboard</h2>
                <p>Ranked by confirmed new-season reputation, independent of lifetime activity.</p>
              </div>
            </div>
          </div>
        </ModalHeader>
        <ModalCloseButton color="#c0c5d8" top="16px" right="16px" borderRadius="10px"
          _hover={{ bg: "whiteAlpha.100", color: "white" }}/>

        <ModalBody p={0} minH={0} sx={{
          scrollbarWidth: "thin",
          scrollbarColor: "#4b4967 #121522",
          "&::-webkit-scrollbar": { width: "7px" },
          "&::-webkit-scrollbar-thumb": { background: "#4b4967", borderRadius: "10px" },
        }}>
          <div className="gl-content">
            {connected && address ? (
              <section className="gl-overview" aria-label="Your Genesis reputation">
                <div className="gl-overview-head">
                  <div className="gl-wallet">
                    <span className="gl-wallet-icon"><FiCreditCard size={16}/></span>
                    <div><strong>Your ranking</strong><small>{shortAddress(address)}</small></div>
                  </div>
                  <button type="button" className="gl-button"
                    disabled={!active || status.isFetching}
                    onClick={() => void refreshScore()}>
                    <FiRefreshCw size={13} className={active && status.isFetching ? "gl-spin" : ""}/>
                    {status.isFetching && active ? "Verifying" : "Refresh my score"}
                  </button>
                </div>

                <div className="gl-metrics">
                  <div className="gl-metric">
                    <div className="gl-metric-label"><FiAward size={14}/> Season rank</div>
                    <div className={`gl-value ${rankLabel === "Unranked" ? "gl-word" : ""}`}>{rankLabel}</div>
                    <small>{rank.isError ? "Ranking unavailable" : "Indexed ranking"}</small>
                  </div>
                  <div className="gl-metric" style={{ "--metric-color": "#ffda98" } as React.CSSProperties}>
                    <div className="gl-metric-label"><FiTrendingUp size={14}/> Season reputation</div>
                    <div className="gl-value">{score === undefined ? "—" : fmt(score)} <span>/ {GENESIS_IP_THRESHOLD}</span></div>
                    {score !== undefined && <ProgressBar score={score} label="Your season threshold"/>}
                    <small>{score === undefined ? "Not verified" : thresholdMet ? "Threshold reached" : `${GENESIS_IP_THRESHOLD - score} points to unlock`}</small>
                  </div>
                  <div className="gl-metric" style={{ "--metric-color": "#7de6e3" } as React.CSSProperties}>
                    <div className="gl-metric-label"><FiUsers size={14}/> Ranked wallets</div>
                    <div className="gl-value">{totalWallets === undefined ? "—" : fmt(totalWallets)}</div>
                    <small>Across the current season</small>
                  </div>
                </div>

                {(!active || status.isError || rank.isError) && (
                  <div className="gl-notice" role="status">
                    <FiInfo size={15}/>
                    <span>{!active
                      ? "Switch to Soneium to verify your personal score. The indexed public ranking remains available."
                      : status.isError
                        ? "Score verification is temporarily unavailable. The indexed ranking may not reflect your latest activity."
                        : "Your indexed ranking could not be refreshed. Please retry."}</span>
                  </div>
                )}
              </section>
            ) : (
              <div className="gl-public-notice"><FiCreditCard size={19}/> Connect your wallet on Soneium to view your rank and verified season score.</div>
            )}

            <section className="gl-toolbar" aria-label="Ranking filters">
              <div className="gl-toolbar-title">
                <h3>{search.trim() ? "Wallet search" : "Top 50 wallets"}</h3>
                <span className="gl-subtext" aria-live="polite">
                  {displayState === "ready" ? `${fmt(rows.length)} ${term ? "matches" : "wallets"}` : "Season ranking"}
                </span>
              </div>
              <div className="gl-controls">
                <div className="gl-search">
                  <FiSearch size={17} aria-hidden="true"/>
                  <input ref={searchRef} type="search" aria-label="Search wallet address"
                    placeholder="Search wallet address…" value={search}
                    autoComplete="off" autoCorrect="off" spellCheck={false}
                    aria-invalid={!valid}
                    onChange={event => setSearch(event.target.value)}/>
                  {search && <button className="gl-icon-button" type="button" onClick={clearSearch} aria-label="Clear search"><FiX size={15}/></button>}
                </div>
                <button type="button" className="gl-button"
                  disabled={rankingBusy || settling || !valid}
                  aria-label="Refresh ranking"
                  onClick={() => void refreshRanking()}>
                  <FiRefreshCw size={14} className={rankingBusy ? "gl-spin" : ""}/>
                  Refresh
                </button>
              </div>
              <p className="gl-subtext">
                {search.trim() ? `Search returns up to ${SEARCH_LIMIT} matching wallets.` : `Showing up to ${TOP_LIMIT} wallets, ordered by recorded rank.`}
              </p>
            </section>

            {displayState === "invalid" ? (
              <div className="gl-empty" role="status">
                <span className="gl-empty-icon"><FiAlertCircle size={22}/></span>
                <h3>Invalid wallet address</h3>
                <p>Enter up to 40 hexadecimal characters, optionally starting with 0x.</p>
                <button className="gl-button" type="button" onClick={clearSearch}>Clear search</button>
              </div>
            ) : displayState === "loading" ? (
              <div className="gl-empty" role="status">
                <span className="gl-empty-icon"><FiRefreshCw className="gl-spin" size={22}/></span>
                <h3>{settling ? "Preparing search…" : "Loading ranking…"}</h3>
                <p>Retrieving confirmed season activity.</p>
              </div>
            ) : displayState === "error" ? (
              <div className="gl-empty" role="alert">
                <span className="gl-empty-icon"><FiAlertCircle size={22}/></span>
                <h3>Leaderboard unavailable</h3>
                <p>The ranking service could not be reached. Please try again.</p>
                <button type="button" className="gl-button" onClick={() => void refreshRanking()} disabled={rankingBusy}>
                  <FiRefreshCw size={14}/> Retry
                </button>
              </div>
            ) : displayState === "empty" ? (
              <div className="gl-empty">
                <span className="gl-empty-icon">{term ? <FiSearch size={22}/> : <FiUsers size={22}/>}</span>
                <h3>{term ? "No matching wallets" : "No ranked wallets yet"}</h3>
                <p>{term ? "Try a different address or return to the full ranking." : "Complete an eligible new-season action to appear in the ranking."}</p>
                {term && <button className="gl-button" type="button" onClick={clearSearch}>Back to ranking</button>}
              </div>
            ) : (
              <>
                {users.isError && <p className="gl-inline-alert" role="status"><FiAlertCircle size={14}/> Showing cached ranking. The latest refresh failed.</p>}
                <div className="gl-table-shell">
                  <table className="gl-table" aria-label="Genesis season wallet ranking" aria-busy={users.isFetching}>
                    <thead>
                      <tr><th scope="col">Rank</th><th scope="col">Wallet</th><th scope="col">Reputation</th><th scope="col">Genesis</th></tr>
                    </thead>
                    <tbody>
                      {rows.map(row => (
                        <RankingRow key={row.address} row={row}
                          current={connected && address?.toLowerCase() === row.address.toLowerCase()}
                          onCopy={wallet => void copyAddress(wallet)}/>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="gl-subtext">Threshold met indicates {GENESIS_IP_THRESHOLD}+ points only. It does not confirm mint availability or a completed claim.</p>
              </>
            )}
          </div>
        </ModalBody>
        <ModalFooter p={0} display="block">
          <div className="gl-footer">
            <span><FiShield size={13}/> Confirmed activity · ranking refreshes every 30 seconds while active.</span>
            <span>{confirmedBlock !== undefined && !status.isError
              ? `Personal score verified at block ${fmt(confirmedBlock)}`
              : "Scores update as wallets visit or complete activities."}</span>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
