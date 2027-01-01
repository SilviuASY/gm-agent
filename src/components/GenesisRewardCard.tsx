// src/components/GenesisRewardCard.tsx
// Standalone Genesis IP experience; V4 supply read is independent of wallet and score API.
import { useToast } from "@chakra-ui/react";
import { useAccount, useChainId, usePublicClient, useWriteContract } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPublicClient, fallback, http } from "viem";
import { soneium } from "viem/chains";
import { useId, useRef, useState } from "react";
import { FiArrowRight, FiArrowUpRight, FiAward, FiCheckCircle, FiChevronDown, FiInfo, FiLayers, FiRefreshCw, FiShield, FiCpu, FiFileText, FiGlobe, FiGitBranch } from "react-icons/fi";
import { GENESIS_IP_CONTRACT, GENESIS_IP_OPENSEA, GENESIS_IP_THRESHOLD, SONEIUM_CHAIN_ID } from "../constants/contracts";
import { agentGenesisIPABI } from "../abi/AgentGenesisIPABI";
import { fetchGenesisAuthorization, genesisQueryKey, useGenesisReputation } from "../hooks/useGenesisReputation";

type GenesisRewardCardProps = {
  /** Compact for a narrow dashboard; showcase for the full-width Genesis section. */
  variant?: "compact" | "showcase";
  /** Reuse the parent query when the page already reads season reputation. */
  status?: ReturnType<typeof useGenesisReputation>;
};

// Read-only dedicated Soneium client. No signer, API key or wallet access.
const supplyClient = createPublicClient({
  chain: soneium,
  transport: fallback([
    http("https://rpc.soneium.org/", { timeout: 8000, retryCount: 0 }),
    http("https://soneium-mainnet.rpc.sentio.xyz", { timeout: 8000, retryCount: 0 }),
  ], { retryCount: 0 }),
});
const supplyQueryKey = ["genesis-collection-supply", SONEIUM_CHAIN_ID, GENESIS_IP_CONTRACT] as const;
const EXPECTED_CAP = 4999n;

async function readCollectionSupply() {
  const blockNumber = await supplyClient.getBlockNumber();
  const common = { address: GENESIS_IP_CONTRACT, abi: agentGenesisIPABI, blockNumber } as const;
  const [version, minted] = await Promise.all([
    supplyClient.readContract({ ...common, functionName: "implementationVersion" }),
    supplyClient.readContract({ ...common, functionName: "totalSupply" }),
  ]);
  // The old implementation does not have a supply cap. Never advertise one early.
  if (version < 4n) return { verified: false as const, minted, blockNumber };
  const [cap, remaining, communityRemaining] = await Promise.all([
    supplyClient.readContract({ ...common, functionName: "MAX_SUPPLY" }),
    supplyClient.readContract({ ...common, functionName: "remainingSupply" }),
    supplyClient.readContract({ ...common, functionName: "communityRemaining" }),
  ]);
  if (cap !== EXPECTED_CAP || minted > cap || remaining !== cap - minted || communityRemaining > remaining) {
    throw new Error("Collection cap or supply differs from the expected contract state.");
  }
  return { verified: true as const, cap, minted, remaining, communityRemaining, blockNumber };
}

const styles = `
.gr-root {
  --gr-card: rgba(15,17,29,.89);
  --gr-line: rgba(177,188,219,.16);
  --gr-text: #f7f7ff;
  --gr-muted: #b6bed1;
  --gr-dim: #939cb3;
  --gr-green: #78ebad;
  --gr-gold: #f5ce85;
  --gr-radius: 22px;
  --gr-ease: cubic-bezier(.22,1,.36,1);
  container: genesis-card / inline-size;
  min-width: 0;
  width: 100%;
  color: var(--gr-text);
  font: 15px/1.55 Inter,'Segoe UI',sans-serif;
  font-variant-numeric: tabular-nums;
  color-scheme: dark;
}
.gr-root *, .gr-root *::before,.gr-root *::after { box-sizing: border-box; }
.gr-root h2,.gr-root h3,.gr-root p,.gr-root figure {margin:0;}
.gr-root button {font:inherit; cursor:pointer;}
.gr-root button:disabled {cursor:not-allowed;}
.gr-root a {text-decoration:none;}
.gr-root button {appearance:none;}
.gr-root img {display:block;max-width:100%;}
.gr-root :is(a,button,summary):focus-visible {outline:2px solid #b5e8ff;outline-offset:3px;}

.gr-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.gr-btn {
  min-height: 42px;
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 10px 15px;
  border: 1px solid #b9bfe42e;
  border-radius: 11px;
  background: #202335cc;
  color: #f5f5ff;
  font-size: 13px !important;
  font-weight: 680 !important;
  line-height: 1.3;
  white-space: nowrap;
  transition: transform .24s var(--gr-ease), background .24s, border-color .24s, box-shadow .24s;
}
.gr-btn:hover:not(:disabled) {
  background: #30354b;
  border-color: #d3ccff80;
  box-shadow: 0 7px 25px #0005;
  transform: translateY(-2px);
}
.gr-btn:active:not(:disabled) {
  transform: translateY(0) scale(.98);
}
.gr-btn:disabled {
  color: #b0b4c7;
  background: #292b3c9c;
  border-color: #b9bfe41c;
  box-shadow: none;
  opacity: .84;
}
.gr-btn-small {
  min-height: 36px;
  padding: 7px 11px;
  font-size: 12px !important;
}
.gr-btn-purple {
  color: #141221 !important;
  border-color: #d7caff8c;
  background: linear-gradient(115deg,#c1dfff,#c8afff 74%,#f0c4e7);
  box-shadow: 0 4px 23px #b4a2ff20;
}
.gr-btn-purple:hover:not(:disabled) {
  background: linear-gradient(115deg,#e1f4ff,#e1ccff 74%,#ffdaf2);
  box-shadow: 0 7px 28px #bcabff3b;
  color: #11101b;
}
.gr-btn-purple:disabled,
.gr-btn-gold:disabled {
  color: #b9b5c3 !important;
  background: linear-gradient(125deg,#302e3a,#272630);
}
.gr-btn-gold {
  background: linear-gradient(120deg,#ffe4a9,#edb766 82%,#f8deb4);
  color: #271a10 !important;
  font-weight: 750 !important;
  border-color: #ffdfa9a3;
  box-shadow: 0 4px 28px #efb85c20,inset 0 1px 0 #fff8;
}
.gr-btn-gold:hover:not(:disabled) {
  background: linear-gradient(120deg,#fff1ce,#ffd28e);
  box-shadow: 0 9px 32px #efb85c43;
}
.gr-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  padding: 0;
  border: none;
  color: #c7c0ff !important;
  font-size: 12px;
  font-weight: 620;
  text-align: left;
  transition: color .2s;
}
.gr-link:hover {
  color: #fff !important;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.gr-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-shrink: 0;
  max-width: 100%;
  min-height: 26px;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 680;
  border-radius: 8px;
  border: 1px solid #b1b8df29;
  background: #b9c3f20a;
  color: #cbd1e7;
  line-height: 1.25;
}
.gr-chip-green {
  background: #6ee7a515;
  border-color: #72e8a53b;
  color: var(--gr-green);
}
.gr-chip-gold {
  background: #f8c67715;
  border-color: #f8c67741;
  color: var(--gr-gold);
}
.gr-chip-purple {
  background: #c49bff18;
  border-color: #c49bff38;
  color: #dac2ff;
}
.gr-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--gr-line);
  border-radius: var(--gr-radius);
  background: linear-gradient(145deg, rgba(24,25,42,.88), rgba(10,12,22,.89));
  box-shadow: 0 12px 35px #02030a40,inset 0 1px 0 #ffffff09;
  overflow: hidden;
}
.gr-card::before {
  content: '';
  pointer-events: none;
  position: absolute;
  top: 0;
  left: 18px;
  right: 18px;
  height: 1px;
  background: linear-gradient(90deg,transparent,#adc7ff55,#c6a9ff75,transparent);
}
.gr-icon-box {
  width: 46px;
  height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 21px;
  color: var(--tone,#b7b0ff);
  border: 1px solid color-mix(in srgb,var(--tone,#b7b0ff) 30%,transparent);
  background: color-mix(in srgb,var(--tone,#b7b0ff) 12%,#111421);
  box-shadow: inset 0 1px 0 #fff0;
  border-radius: 13px;
}
.gr-icon-box svg {
  width: 23px;
  height: 23px;
  stroke-width: 1.65;
}
.gr-intro-network {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: #e4dff5;
  font-size: 13px;
  font-weight: 650;
  margin-bottom: 22px;
}
.gr-intro-network img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.gr-track {
  height: 7px;
  width: 100%;
  border-radius: 99px;
  background: #c4c5e719;
  overflow: hidden;
}
.gr-track > span {
  display: block;
  height: 100%;
  min-width: 0;
  border-radius: inherit;
  background: linear-gradient(90deg,#7ce8e7,#b49eff,#eec4f1);
  box-shadow: 0 0 12px #bba8ff45;
  transition: width .8s var(--gr-ease);
}
.gr-genesis {
  border-color: #f5ce8545;
  background: linear-gradient(125deg,rgba(42,31,34,.91),rgba(17,17,29,.92) 43%,rgba(13,15,25,.93));
}
.gr-genesis::before {
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg,#7be8e2,#bba4ff,#edabd8,#f1c474);
}
.gr-genesis-layout {
  display: grid;
  grid-template-columns: minmax(210px,.92fr) minmax(0,1.15fr) minmax(275px,.96fr);
  grid-template-areas: 'art copy claim';
  align-items: center;
  gap: clamp(19px,2.2vw,32px);
  padding: clamp(20px,2.4vw,36px);
}
.gr-genesis-art {
  grid-area: art;
  position: relative;
  overflow: hidden;
  border-radius: 17px;
  border: 1px solid #e8ca8863;
  background: #191420;
  box-shadow: 0 14px 42px #0007;
}
.gr-genesis-art img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  transition: transform .7s var(--gr-ease);
}
.gr-genesis-art:hover img {
  transform: scale(1.04);
}
.gr-genesis-art figcaption {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 25px 14px 12px;
  background: linear-gradient(transparent,#070913d9);
  color: #f7e5c4;
  font-size: 11px;
  font-weight: 620;
}
.gr-genesis-copy {
  grid-area: copy;
  min-width: 0;
}
.gr-genesis-copy .gr-intro-network {
  margin-bottom: 12px;
  color: #f2c97f;
  font-size: 12px;
}
.gr-genesis-copy h2 {
  font-size: clamp(29px,3.2vw,48px);
  line-height: 1.05;
  letter-spacing: -.048em;
  font-weight: 730;
  color: #fff6eb;
}
.gr-genesis-copy h3 {
  color: #f5ce85;
  font-size: 16px;
  font-weight: 650;
  margin-top: 11px;
}
.gr-genesis-copy > p {
  color: #d7d4e5;
  line-height: 1.65;
  font-size: 14px;
  margin-top: 14px;
}
.gr-hero-tags,
.gr-hero-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 16px;
}
.gr-hero-links { gap: 16px; }
.gr-hero-links a { color: #f1d49a !important; }
.gr-claim {
  grid-area: claim;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 13px;
  background: linear-gradient(145deg,#171724e8,#0c101bed);
  border: 1px solid #edc77a32;
  border-radius: 16px;
  padding: 19px;
  box-shadow: inset 0 1px 0 #ffffff0c;
}
.gr-claim-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 6px;
}
.gr-claim-heading h3 {
  color: #dfdbea;
  font-size: 13px;
  font-weight: 640;
}
.gr-score-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.gr-score {
  font-size: 42px;
  font-weight: 750;
  line-height: 1.06;
  color: #ffe2aa;
  letter-spacing: -.06em;
}
.gr-score span {
  font-size: 19px;
  color: #a9a7bc;
  font-weight: 530;
  letter-spacing: -.025em;
}
.gr-claim-progress p {
  color: #bfc2d5;
  font-size: 12px;
  line-height: 1.55;
  margin-top: 9px;
  min-height: 32px;
}
.gr-claim-facts {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 8px;
}
.gr-claim-facts > div {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid #d6c6e21a;
  background: #d2c8e609;
}
.gr-claim-facts span,
.gr-claim-facts strong {
  display: block;
  line-height: 1.35;
}
.gr-claim-facts span {
  font-size: 10px;
  color: var(--gr-dim);
  margin-bottom: 5px;
}
.gr-claim-facts strong {
  font-size: 12px;
  font-weight: 650;
  color: #f2edfc;
}
.gr-claim .gr-btn-gold {
  width: 100%;
  white-space: normal;
  min-height: 46px;
}
.gr-verified {
  color: var(--gr-dim);
  text-align: center;
  font-size: 11px;
  line-height: 1.45;
}
.gr-genesis-bottom {
  border-top: 1px solid #ebc78a25;
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  gap: 24px;
  padding: 24px clamp(20px,2.4vw,36px) 25px;
  background: #080a1466;
}
.gr-genesis-steps {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 11px;
  align-items: start;
}
.gr-genesis-step {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.gr-genesis-step .gr-icon-box {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  --tone: #e9c384;
  margin-bottom: 4px;
}
.gr-genesis-step .gr-icon-box svg {
  height: 16px;
  width: 16px;
}
.gr-genesis-step h3 {
  font-size: 13px;
  font-weight: 680;
  color: #f5e7cc;
}
.gr-genesis-step p,
.gr-ip-note p,
.gr-detail-content p {
  color: #b9bed1;
  font-size: 12px;
  line-height: 1.65;
}
.gr-ip-note {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-left: 24px;
  border-left: 1px solid #e9ca8d2a;
}
.gr-ip-note h3 {
  font-size: 14px;
  font-weight: 700;
  color: #ebdcff;
}
.gr-ip-note details {
  margin-top: 3px;
}
.gr-ip-note summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 7px;
  color: #cbbbf8;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  list-style: none;
}
.gr-ip-note summary::-webkit-details-marker { display:none; }
.gr-ip-note details[open] summary > svg { transform:rotate(180deg); }
.gr-detail-content {
  display: grid;
  gap: 12px;
  padding-top: 12px;
}
.gr-detail-title {
  font-size: 12px;
  color: #f1ecff;
  font-weight: 700;
  margin-bottom: 4px;
}
.gr-spin { animation: gr-spin 1.1s linear infinite; }
.gr-reveal {
  animation: gr-reveal .68s var(--gr-ease) both;
  animation-delay: var(--delay,0ms);
}
@keyframes gr-reveal {
  from { opacity: 0; transform: translateY(15px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gr-spin { to { transform: rotate(360deg); } }
/* Adaptive to the card's actual width, not just the viewport. */
.gr-genesis-copy h2 { font-size:clamp(29px,4cqw,48px); }
.gr-claim-progress p {min-height:0;}
.gr-claim .gr-score {font-size:clamp(30px,5cqw,42px);}
.gr-claim .gr-score span {font-size:18px;}
.gr-claim[data-state=eligible] { border-color:#f5ce8575; box-shadow:inset 0 1px 0 #ffffff12,0 8px 26px #e6b45d12; }
.gr-claim[data-state=claimed] { border-color:#78ebad55; }
.gr-claim[data-state=claimed] .gr-score {color:var(--gr-green);}
.gr-claim[data-state=claimed] .gr-btn-gold:disabled {color:#b4edc9!important;background:#143728;border-color:#78ebad35;}
.gr-progress-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;font-size:11px;color:var(--gr-dim);}
.gr-progress-meta strong{color:var(--gr-gold);font-size:12px;}
.gr-compact .gr-genesis-layout {
  grid-template-columns:minmax(105px,.7fr) minmax(0,1.3fr);
  grid-template-areas:'art copy' 'claim claim';
  padding:20px;
  gap:17px;
}
.gr-compact .gr-genesis-art {max-width:230px;}
.gr-compact .gr-genesis-copy h2{font-size:clamp(24px,5.5cqw,33px);}
.gr-compact .gr-genesis-copy h3{font-size:13px;margin-top:6px;}
.gr-compact .gr-genesis-copy > p{font-size:13px;margin-top:8px;}

.gr-compact .gr-intro-network{font-size:11px;margin-bottom:8px;gap:5px;}
.gr-compact .gr-intro-network img{width:18px;height:18px;}
.gr-compact .gr-hero-tags,.gr-compact .gr-hero-links{margin-top:10px;}
.gr-compact .gr-hero-links{gap:10px;}
.gr-compact .gr-genesis-bottom{grid-template-columns:1fr;padding:20px;gap:18px;}
.gr-compact .gr-ip-note{padding:16px 0 0;border-left:0;border-top:1px solid #e9ca8d2a;}
.gr-compact .gr-genesis-art figcaption{font-size:10px;padding:20px 8px 7px;}
@container genesis-card (max-width: 1070px) {
  .gr-showcase .gr-genesis-layout {grid-template-columns:minmax(180px,.85fr) minmax(0,1fr) minmax(255px,.93fr);gap:16px;padding:24px;}
  .gr-showcase .gr-claim{padding:15px;}
}
@container genesis-card (max-width: 870px) {
  .gr-showcase .gr-genesis-layout{grid-template-columns:minmax(160px,.82fr) minmax(0,1.18fr);grid-template-areas:'art copy' 'claim claim';gap:20px;}
  .gr-showcase .gr-genesis-art{max-width:310px;}
  .gr-showcase .gr-claim{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px 18px;}
  .gr-showcase .gr-claim-heading,.gr-showcase .gr-verified{grid-column:1/-1;}
  .gr-showcase .gr-claim-progress{grid-row:3;grid-column:1;}
  .gr-showcase .gr-claim-facts{grid-row:2;grid-column:2;}
  .gr-showcase .gr-claim .gr-btn-gold{grid-column:2;grid-row:3;}
  .gr-showcase .gr-genesis-bottom{grid-template-columns:1fr;gap:19px;}
  .gr-showcase .gr-ip-note{padding:16px 0 0;border-left:0;border-top:1px solid #e9ca8d2a;}
}
@container genesis-card (max-width: 540px) {
  .gr-showcase .gr-genesis-layout{grid-template-columns:1fr;grid-template-areas:'art' 'copy' 'claim';padding:17px;gap:17px;}
  .gr-showcase .gr-genesis-art{max-width:none;}
  .gr-showcase .gr-genesis-art img{aspect-ratio:1.17;object-position:center 57%;}
  .gr-showcase .gr-claim{display:flex;padding:16px;}
  .gr-genesis-bottom,.gr-compact .gr-genesis-bottom{padding:17px;}
  .gr-genesis-steps{grid-template-columns:1fr;gap:13px;}
  .gr-genesis-step{display:grid;grid-template-columns:32px 1fr;gap:4px 11px;align-items:center;}
  .gr-genesis-step .gr-icon-box{grid-row:span 2;margin-bottom:0;align-self:start;}
  .gr-genesis-step p{grid-column:2;}
  .gr-compact .gr-genesis-layout{padding:16px;gap:14px;}
}
@container genesis-card (max-width: 365px) {
  .gr-compact .gr-genesis-layout{grid-template-columns:1fr;grid-template-areas:'art' 'copy' 'claim';}
  .gr-compact .gr-genesis-art{max-width:none;}
  .gr-compact .gr-genesis-art img{aspect-ratio:1.3;object-position:center 60%;}
  .gr-claim{padding:13px;}
  .gr-claim-heading{flex-direction:column;}
  .gr-claim-facts > div{padding:8px;}
}
@media (prefers-reduced-motion:reduce) {
  .gr-root *,.gr-root *::before,.gr-root *::after {animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;}
}

/* V12.1 — integrated collection information and compact Genesis hierarchy.
   No mint, authorization, RPC, supply or eligibility logic is changed. */
.gr-genesis-overview {
  display:flex;
  flex-direction:column;
  align-self:start;
  min-width:0;
  gap:15px;
}
.gr-supply {
  min-width:0;
  display:grid;
  gap:7px;
  padding-top:13px;
  border-top:1px solid #e3c18b36;
}
.gr-supply-main {
  display:grid;
  grid-template-columns:minmax(0,1fr) max-content;
  align-items:center;
  gap:10px 18px;
}
.gr-supply-identity {min-width:0;display:grid;gap:4px;}
.gr-supply-kicker {display:flex;align-items:center;gap:6px;color:#e7c58d;font-size:10px;font-weight:720;letter-spacing:.105em;}
.gr-supply-title {display:block;font-size:clamp(19px,2.1cqw,24px);font-weight:750;line-height:1.15;color:#fff0d6;letter-spacing:-.035em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.gr-root .gr-supply-tagline {color:#bfc7d9;font-size:11.5px;line-height:1.45;}
.gr-supply-meta {display:grid;justify-items:end;align-content:center;gap:3px;font-size:11px;color:#b7c2d6;}
.gr-supply-meta strong {color:#f6dfa9;font-size:clamp(15px,1.6cqw,20px);line-height:1.2;font-weight:720;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gr-supply-track {height:6px;border-radius:30px;background:#0b0d17;border:1px solid #c6d3f522;overflow:hidden;}
.gr-supply-track span {display:block;height:100%;border-radius:30px;background:linear-gradient(90deg,#c59c5b,#f4d18e);transition:width .5s var(--gr-ease);}
.gr-supply-foot {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;font-size:10.5px;color:#aab6cb;line-height:1.45;}
.gr-supply-status {display:inline-flex;gap:5px;align-items:center;color:#f1d49a;font-weight:660;}
.gr-supply-status[data-verified=true] {color:#98e6ca;}
.gr-supply-refresh {appearance:none;padding:4px;border:0;border-radius:5px;background:transparent;color:#aeb9ce;display:inline-grid;place-items:center;min-width:24px;min-height:24px;}
.gr-supply-refresh:hover:not(:disabled) {color:#f8dfaf;background:#eac48b15;}
.gr-supply-refresh:disabled {opacity:.5;}
/* Artwork sets a sensible desktop row height, not the supply text. */
.gr-root.gr-showcase .gr-genesis-layout {padding:clamp(18px,2cqw,26px);gap:clamp(14px,1.8cqw,25px);}
.gr-root.gr-showcase .gr-genesis-copy .gr-intro-network {margin-bottom:9px;}
.gr-root.gr-showcase .gr-genesis-copy h2 {font-size:clamp(30px,3.8cqw,44px);}
.gr-root.gr-showcase .gr-genesis-copy h3 {margin-top:8px;}
.gr-root.gr-showcase .gr-genesis-copy > p {margin-top:10px;line-height:1.57;}
.gr-root.gr-showcase .gr-hero-tags,.gr-root.gr-showcase .gr-hero-links {margin-top:11px;}
.gr-root.gr-showcase .gr-claim {gap:10px;padding:16px;}
.gr-root.gr-showcase .gr-claim-facts > div {padding:9px;}
.gr-root.gr-showcase .gr-claim .gr-btn-gold {min-height:42px;}
.gr-root.gr-showcase .gr-progress-meta {margin-bottom:5px;}
.gr-root.gr-showcase .gr-claim-progress p {margin-top:6px;}
.gr-root.gr-showcase .gr-genesis-bottom {grid-template-columns:minmax(0,1fr) minmax(0,1.16fr);gap:clamp(16px,1.7cqw,24px);padding:18px clamp(18px,2cqw,26px) 20px;}
.gr-root.gr-showcase .gr-genesis-step {gap:4px;}
.gr-root.gr-showcase .gr-genesis-step .gr-icon-box {width:29px;height:29px;margin-bottom:2px;}
.gr-root.gr-showcase .gr-genesis-step p,.gr-root.gr-showcase .gr-ip-note p {line-height:1.52;}
.gr-root.gr-showcase .gr-ip-note {gap:5px;padding-left:clamp(14px,1.7cqw,24px);}
.gr-root.gr-showcase .gr-ip-note details {margin-top:1px;}
.gr-root.gr-showcase .gr-roadmap-topics {gap:5px;margin:2px 0;}
.gr-root.gr-showcase .gr-roadmap-topics span {padding:5px 7px;}
.gr-root.gr-showcase .gr-roadmap-disclaimer {padding-top:6px;}
@container genesis-card (min-width: 871px) {
  .gr-root.gr-showcase .gr-genesis-layout {
    grid-template-columns:minmax(180px, min(25cqw,310px)) minmax(0,1.17fr) minmax(260px,.93fr);
    align-items:stretch;
  }
  .gr-root.gr-showcase .gr-genesis-art {align-self:center;}
  .gr-root.gr-showcase .gr-genesis-copy {align-self:center;}
  .gr-root.gr-showcase .gr-claim {justify-content:center;}
}
@container genesis-card (max-width: 870px) {
  .gr-root.gr-showcase .gr-genesis-bottom {grid-template-columns:1fr;gap:16px;}
  .gr-root.gr-showcase .gr-ip-note {padding:14px 0 0;border-left:0;}
  .gr-root.gr-showcase .gr-claim {gap:10px 16px;}
}
@container genesis-card (max-width: 540px) {
  .gr-root.gr-showcase .gr-genesis-layout {padding:16px;gap:15px;}
  .gr-root.gr-showcase .gr-genesis-bottom {padding:16px;}
  .gr-root.gr-showcase .gr-genesis-step .gr-icon-box {width:32px;height:32px;}
  .gr-genesis-overview {gap:13px;}
  .gr-supply-main {grid-template-columns:minmax(0,1fr);gap:7px;}
  .gr-supply-meta {display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
}
.gr-ip-note .gr-roadmap-title { margin:0; color:#f6e8d0; font-size:15px; line-height:1.35; letter-spacing:-.015em; }
.gr-roadmap-topics { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; margin:4px 0; }
.gr-roadmap-topics span { display:flex; align-items:center; gap:6px; min-width:0; padding:7px 8px; border-radius:8px; background:#a6a8dc0b; border:1px solid #b3b9e31b; color:#d5d9ec; font-size:10.5px; line-height:1.4; }
.gr-roadmap-topics svg { flex-shrink:0; color:#c6b5f3; }
.gr-roadmap-topics span:nth-child(2) svg {color:#ebc58b;}
.gr-roadmap-topics span:nth-child(3) svg {color:#83d8df;}
.gr-ip-note .gr-roadmap-disclaimer { font-size:10.5px; color:#aeb8cc; padding-top:7px; border-top:1px solid #b6bce31c; }
@container genesis-card (max-width: 365px) { .gr-roadmap-topics { grid-template-columns:1fr; } }

`;

function Meter({ value, label, tone, unknown }: { value: number; label: string; tone?: string; unknown?: boolean }) {
  const progress = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return <div className="gr-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={unknown ? undefined : Math.round(progress)} aria-valuetext={unknown ? "Score unavailable" : undefined}>
    <span style={{ width: progress + "%", ...(tone ? { background: tone } : {}) }} />
  </div>;
}

export function GenesisRewardCard({ status: parentStatus, variant = "compact" }: GenesisRewardCardProps = {}) {
  const titleId = useId();
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const active = isConnected && !!address && chainId === SONEIUM_CHAIN_ID;
  const ownStatus = useGenesisReputation(address, active && !parentStatus);
  const status = parentStatus ?? ownStatus;
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient({ chainId: SONEIUM_CHAIN_ID });
  const queryClient = useQueryClient();
  const toast = useToast();
  const supply = useQuery({
    queryKey: supplyQueryKey,
    queryFn: readCollectionSupply,
    staleTime: 15000,
    refetchInterval: 30000,
    retry: 1,
  });
  const verifiedSupply = supply.data?.verified ? supply.data : undefined;
  const soldOut = verifiedSupply?.communityRemaining === 0n;
  const supplyCurrent = !!verifiedSupply && !supply.isError;
  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState("Requesting authorization...");
  const [confirmedWallet, setConfirmedWallet] = useState<string | null>(null);
  const current = useRef({ address, active });
  current.current = { address, active };
  const busy = useRef(false);

  const data = active && status.data?.wallet?.toLowerCase() === address?.toLowerCase() ? status.data : undefined;
  const score = !active || status.isError ? undefined : data?.score;
  const claimed = active && (!!data?.claimed || (!!address && confirmedWallet === address.toLowerCase()));
  const eligible = active && !!data?.eligible && data.mintEnabled && !claimed && !soldOut && !status.isError && !status.isFetching && (score ?? -1) >= GENESIS_IP_THRESHOLD;
  const progress = score === undefined ? 0 : Math.min(100, (score / GENESIS_IP_THRESHOLD) * 100);
  const stateLabel = !isConnected ? "Connect wallet"
    : !active ? "Wrong network"
    : claimed ? "Claimed"
    : soldOut ? "Sold out"
    : status.isError ? "Score unavailable"
    : !data || status.isLoading ? "Verifying"
    : status.isFetching ? "Refreshing"
    : eligible ? "Eligible"
    : data.mintEnabled ? "Mint open"
    : "Coming soon";
  const progressLabel = !isConnected ? "Connect your wallet to check your season reputation." : !active ? "Switch to Soneium to verify your reputation." : status.isError
    ? "Reputation verification is temporarily unavailable. Refresh to retry."
    : soldOut ? "All community Genesis IP collectibles have been claimed."
    : score === undefined
      ? "Checking confirmed season activity..."
      : score >= GENESIS_IP_THRESHOLD
        ? "Reputation threshold reached."
        : `${GENESIS_IP_THRESHOLD - score} new points remaining to unlock your claim.`;

  async function mintGenesis() {
    if (!address || !active || !client || !eligible || busy.current) return;
    busy.current = true;
    setPending(true);
    setPhase("Requesting authorization...");
    const wallet = address;
    try {
      const authorization = await fetchGenesisAuthorization(wallet);
      if (current.current.address?.toLowerCase() !== wallet.toLowerCase() || !current.current.active) {
        throw new Error("Wallet or network changed. Please try again.");
      }
      const args = [BigInt(authorization.score), BigInt(authorization.deadline), BigInt(authorization.epoch), authorization.signature] as const;
      await client.simulateContract({ account: wallet, address: GENESIS_IP_CONTRACT, abi: agentGenesisIPABI, functionName: "mintCommunity", args });
      if (current.current.address?.toLowerCase() !== wallet.toLowerCase() || !current.current.active) {
        throw new Error("Wallet or network changed. Please try again.");
      }
      setPhase("Confirm in your wallet...");
      const hash = await writeContractAsync({ account: wallet, chainId: SONEIUM_CHAIN_ID, address: GENESIS_IP_CONTRACT, abi: agentGenesisIPABI, functionName: "mintCommunity", args });
      setPhase("Waiting for confirmation...");
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The mint transaction reverted.");
      setConfirmedWallet(wallet.toLowerCase());
      toast({ title: "Genesis IP successfully minted", description: "Your community claim is recorded on Soneium.", status: "success", duration: 6000, isClosable: true });
    } catch (error) {
      toast({ title: "Mint not completed", description: (error instanceof Error ? error.message : "Please try again.").slice(0, 240), status: "error", duration: 6000, isClosable: true });
    } finally {
      busy.current = false;
      setPending(false);
      void queryClient.invalidateQueries({ queryKey: genesisQueryKey(wallet) });
      void queryClient.invalidateQueries({ queryKey: ["genesis-leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: supplyQueryKey });
    }
  }

  return (
    <div className={`gr-root gr-${variant}`}>
    <style>{styles}</style>
    <section id={variant === "showcase" ? "genesis" : undefined} className="gr-card gr-genesis gr-reveal" aria-labelledby={titleId}>
      <div className="gr-genesis-layout">
        <figure className="gr-genesis-art">
          <img
            src="/genesis-ip.png"
            alt="Genesis Keeper holding the glowing golden Genesis Core"
            decoding="async"
          />
          <figcaption>Genesis Keeper · Genesis Core</figcaption>
        </figure>
        <div className="gr-genesis-copy">
          <div className="gr-intro-network"><img src="/soneium.png" alt=""/> Agent Protocol on Soneium</div>
          <h2 id={titleId}>Genesis IP</h2>
          <h3>Earn your reputation. Own your Genesis.</h3>
          <p>{variant === "compact"
            ? "Earn a numbered Genesis Keeper collectible through confirmed participation on Soneium."
            : "Genesis Keeper is Agent Protocol’s original digital character. Earn a numbered, transferable collectible through confirmed participation on Soneium."}</p>
          {variant === "showcase" && <p>Genesis Core represents our vision for original characters, AI agents and programmable intellectual property on-chain.</p>}
          <div className="gr-hero-tags">
            <span className="gr-chip gr-chip-gold">ERC-721 · AGIP</span>
            <span className="gr-chip">Transferable</span>
          </div>
          <div className="gr-hero-links">
            <a className="gr-link" href={GENESIS_IP_OPENSEA} target="_blank" rel="noopener noreferrer">
              View collection <FiArrowUpRight size={14}/>
            </a>
            <a className="gr-link" href={`https://soneium.blockscout.com/token/${GENESIS_IP_CONTRACT}`} target="_blank" rel="noopener noreferrer">
              View contract <FiArrowUpRight size={14}/>
            </a>
          </div>
        </div>
        <div className="gr-claim" data-state={claimed ? "claimed" : eligible ? "eligible" : "pending"} aria-busy={pending || (active && status.isFetching)} aria-label="Genesis community mint">
          <div className="gr-claim-heading">
            <h3>Your season reputation</h3>
            <span className={`gr-chip ${claimed || eligible ? "gr-chip-green" : status.isError && active ? "gr-chip-gold" : "gr-chip-purple"}`}>
              {stateLabel}
            </span>
          </div>
          <div className="gr-score-row">
            <div className="gr-score">{score === undefined ? "—" : score}<span> / {GENESIS_IP_THRESHOLD}</span></div>
            <button
              type="button"
              className="gr-btn gr-btn-small"
              disabled={!active || pending || status.isFetching}
              onClick={() => void status.refetch()}
              aria-label="Refresh verified Genesis reputation"
            >
              <FiRefreshCw size={14} className={status.isFetching ? "gr-spin" : ""}/> Refresh
            </button>
          </div>
          <div className="gr-claim-progress">
            <div className="gr-progress-meta"><span>Season threshold</span><strong>{score === undefined ? "—" : Math.floor(progress) + "%"}</strong></div>
            <Meter
              value={progress}
              unknown={score === undefined}
              label="Genesis season reputation progress"
              tone="linear-gradient(90deg,#d9a85d,#ffe1a4)"
            />
            <p role="status">{progressLabel}</p>
          </div>
          <div className="gr-claim-facts">
            <div>
              <span>Community claim</span>
              <strong>1 per wallet</strong>
            </div>
            <div>
              <span>Mint price</span>
              <strong>Free + gas</strong>
            </div>
          </div>
          <button
            type="button"
            className="gr-btn gr-btn-gold"
            disabled={!eligible || pending || status.isFetching || !client}
            aria-busy={pending}
            onClick={() => void mintGenesis()}
          >
            {pending ? <><FiRefreshCw className="gr-spin" size={16}/> {phase}</>
              : claimed ? <><FiCheckCircle size={16}/> Genesis IP claimed</>
              : eligible ? <>Mint Genesis IP <FiArrowRight size={16}/></>
              : !isConnected ? "Connect wallet to mint"
              : !active ? "Switch to Soneium"
              : soldOut ? "Community allocation sold out"
              : status.isError ? "Score verification unavailable"
              : status.isLoading || !data ? "Verifying reputation…"
              : data.mintEnabled && status.isFetching ? "Refreshing reputation…"
              : data.mintEnabled && (score ?? -1) >= GENESIS_IP_THRESHOLD ? "Awaiting mint eligibility"
              : data.mintEnabled ? `Reach ${GENESIS_IP_THRESHOLD} points to unlock`
              : "Community mint coming soon"}
          </button>
          <div className="gr-verified">
            {claimed
              ? "Your one-time claim remains recorded after a transfer."
              : data && !status.isError
                ? `Verified at block ${data.confirmedBlock.toLocaleString()}`
                : "Eligibility will be verified before minting."}
          </div>
        </div>
      </div>
      <div className="gr-genesis-bottom">
        <div className="gr-genesis-overview">
          <div className="gr-genesis-steps" aria-label="How Genesis works">
            <div className="gr-genesis-step">
              <span className="gr-icon-box"><FiLayers/></span>
              <h3>Participate</h3>
              <p>Complete eligible actions on Soneium.</p>
            </div>
            <div className="gr-genesis-step">
              <span className="gr-icon-box"><FiAward/></span>
              <h3>Earn {GENESIS_IP_THRESHOLD} points</h3>
              <p>Only confirmed new-season reputation counts.</p>
            </div>
            <div className="gr-genesis-step">
              <span className="gr-icon-box"><FiCheckCircle/></span>
              <h3>Claim Genesis</h3>
              <p>One community claim per wallet while mint is available.</p>
            </div>
          </div>
          <div className="gr-supply" aria-label="Genesis collection supply">
            <div className="gr-supply-main">
              <div className="gr-supply-identity">
                <div className="gr-supply-kicker"><FiLayers size={13} aria-hidden="true"/> GENESIS COLLECTION</div>
                <strong className="gr-supply-title">{verifiedSupply ? `Limited to ${verifiedSupply.cap.toLocaleString("en-US")}` : supply.isError ? "Supply verification unavailable" : supply.data ? "Supply cap pending" : "Verifying collection supply"}</strong>
                <p className="gr-supply-tagline">Earned through reputation. Built for the ecosystem.</p>
              </div>
              <div className="gr-supply-meta">
                <span>Collection supply</span>
                <strong>{verifiedSupply ? `${verifiedSupply.minted.toLocaleString("en-US")} / ${verifiedSupply.cap.toLocaleString("en-US")}` : supply.data ? `${supply.data.minted.toLocaleString("en-US")} minted` : "—"}</strong>
              </div>
            </div>
            {verifiedSupply && <div className="gr-supply-track" role="progressbar" aria-label="Collection minted" aria-valuemin={0} aria-valuemax={Number(verifiedSupply.cap)} aria-valuenow={Number(verifiedSupply.minted)}><span style={{width: `${Number(verifiedSupply.minted) / Number(verifiedSupply.cap) * 100}%`}}/></div>}
            <div className="gr-supply-foot">
              <span className="gr-supply-status" data-verified={supplyCurrent}>
                {supplyCurrent ? <FiShield size={12}/> : <FiInfo size={12}/>}
                {supplyCurrent ? "On-chain verified" : verifiedSupply ? "Last verified · refresh unavailable" : supply.isError ? "Unable to verify cap" : supply.data ? "Cap upgrade not active" : "Reading Soneium"}
              </span>
              <button type="button" className="gr-supply-refresh" aria-label="Refresh collection supply" title={supply.data ? `Read at block ${supply.data.blockNumber.toLocaleString("en-US")}` : "Refresh collection supply"} disabled={supply.isFetching} onClick={() => void supply.refetch()}><FiRefreshCw size={12} className={supply.isFetching ? "gr-spin" : ""}/></button>
            </div>
            {verifiedSupply && <div className="gr-supply-foot"><span>{verifiedSupply.communityRemaining.toLocaleString("en-US")} community claims remaining</span><span>Block {verifiedSupply.blockNumber.toLocaleString("en-US")}</span></div>}
          </div>
        </div>
        <div className="gr-ip-note">
          <h3>Tokenized IP &amp; licensing roadmap</h3>
          <h4 className="gr-roadmap-title">Beyond collectibles. Towards programmable IP.</h4>
          <p>Genesis IP is our foundation for a new generation of digital intellectual property on Soneium — bringing original characters, autonomous AI agents and on-chain reputation together.</p>
          <p>Through the proposed ERC-8432 standard, we aim to explore programmable licensing, creator-controlled permissions and decentralized experiences for digital characters.</p>
          <div className="gr-roadmap-topics" aria-label="Areas of future exploration">
            <span><FiCpu size={13} aria-hidden="true"/>AI Agent Integration</span>
            <span><FiFileText size={13} aria-hidden="true"/>Programmable Licensing</span>
            <span><FiGitBranch size={13} aria-hidden="true"/>Digital IP Identity</span>
            <span><FiGlobe size={13} aria-hidden="true"/>On-chain Experiences</span>
          </div>
          <p className="gr-roadmap-disclaimer">Licensing is part of the development roadmap and is not currently live. NFT ownership does not automatically grant commercial or copyright rights.</p>
          <details>
            <summary><span className="gr-inline"><FiInfo size={15}/> Ownership, distribution &amp; creator rights</span><FiChevronDown size={16}/></summary>
            <div className="gr-detail-content">
              <div>
                <div className="gr-detail-title">Reputation-based distribution</div>
                <p>Previous activity remains in lifetime reputation and does not count towards this claim. Initial team / treasury allocation: 50 collectibles. The collection specifies a 5% creator royalty under ERC-2981.</p>
              </div>
              <div>
                <div className="gr-detail-title">Digital ownership and IP rights</div>
                <p>Genesis IP is a transferable ERC-721 collectible. Ownership does not automatically grant copyright or commercial rights to the underlying character or artwork. Any future licensing integration will be defined separately.</p>
              </div>
            </div>
          </details>
        </div>
      </div>
    </section>
    </div>
  );
}
