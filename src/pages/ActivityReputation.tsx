// src/pages/ActivityReputation.tsx
// Activity dashboard — all styling is scoped to this page.
import {
  useToast, useDisclosure, Modal, ModalOverlay, ModalContent, ModalBody, ModalCloseButton,
} from "@chakra-ui/react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  useAccount,
  useChainId,
  useSwitchChain,
  useReadContract,
  useWriteContract,
  usePublicClient,
} from "wagmi";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { genesisQueryKey, useGenesisReputation } from "../hooks/useGenesisReputation";
import { GenesisRewardCard } from "../components/GenesisRewardCard";
import { LeaderboardModal } from "../components/LeaderboardModal";
import confetti from "canvas-confetti";
import { formatEther as formatFee } from "viem";
import { FaTwitter } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

import { useFixScroll } from "../hooks/useFixScroll";
import { useScrollRestore } from "../hooks/useScrollRestore";
import { useCampaign } from "../hooks/useCampaign";
import { usePartnerCooldowns } from "../hooks/usePartnerCooldowns";
import { usePartnerActions } from "../hooks/usePartnerActions";
import { useTransactionModal } from "../hooks/useTransactionModal";


// Constants
import {
  GM_CONTRACT,
  DEPLOY_CONTRACT,
  VOTE_CONTRACT,
  CHECKIN_CONTRACT,
  AGENT_CONTRACT,
  AGENT_GM_CONTRACT,
  AGENT_GATEWAY_CONTRACT,
  GENESIS_IP_THRESHOLD,
  GENESIS_IP_OPENSEA,
  SONEIUM_CHAIN_ID,
} from "../constants/contracts";
import { PARTNER_ACTIONS } from "../constants/partnerActions";
import { agentABI, agentGMABI } from "../constants/abis";

// ABIs
import { gmABI } from "../abi/gmABI";
import { VoteABI } from "../abi/VoteABI";
import { checkInABI } from "../abi/checkInABI";
import { DeployABI } from "../abi/DeployABI";
import { agentGatewayABI } from "../abi/agentGatewayABI";

// Utils
import {
  truncateAddress,
  formatNumber,
  formatTimeRemaining,
  toHexAddress,
  getUserBadge,
  getNextTierTarget,
} from "../utils/helpers";
import { getPartnerABI, getPartnerArgs, getPartnerFee, getPartnerFunctionName } from "../utils/actions";

// Types
interface SuccessModalData {
  actionName: string;
  actionHandle?: string;
  points: number;
  txHash: string;
  totalCount?: number;
}

import type { ReactNode, CSSProperties } from "react";
import { FiArrowLeft, FiArrowRight, FiArrowUpRight, FiAward, FiAlertTriangle, FiBarChart2, FiCheckCircle,
  FiCheckSquare, FiChevronDown, FiCode, FiCopy, FiCpu, FiCreditCard, FiInfo,
  FiLayers, FiRefreshCw, FiSearch, FiSun, FiActivity, FiStar, FiClock, FiLock, FiShield } from "react-icons/fi";

const pageStyles = `
/* Agent Protocol / Soneium: dashboard design system.
   CSS is deliberately scoped to this route and its portal dialogs. */
.ar-page,
.ar-dialog {
  --ar-bg: #080910;
  --ar-card: rgba(15, 17, 29, .89);
  --ar-inset: rgba(7, 9, 17, .72);
  --ar-line: rgba(177, 188, 219, .16);
  --ar-text: #f7f7ff;
  --ar-muted: #b6bed1;
  --ar-dim: #939cb3;
  --ar-accent: #b6acff;
  --ar-violet: #ba9bff;
  --ar-cyan: #7de6e3;
  --ar-green: #78ebad;
  --ar-gold: #f5ce85;
  --ar-pink: #f2a4d8;
  --ar-radius: 22px;
  --ar-ease: cubic-bezier(.22, 1, .36, 1);
  --ar-spectrum: linear-gradient(112deg, #7de6e3, #a5b4fc 32%, #d2a6f5 62%, #f6d29a);
  color: var(--ar-text);
  font-family: Inter, 'Segoe UI', sans-serif;
  font-size: 15px;
  line-height: 1.55;
  font-variant-numeric: tabular-nums;
  color-scheme: dark;
}
.ar-page *,
.ar-page *::before,
.ar-page *::after,
.ar-dialog *,
.ar-dialog *::before,
.ar-dialog *::after {
  box-sizing: border-box;
}
.ar-page h1,
.ar-page h2,
.ar-page h3,
.ar-page h4,
.ar-page p,
.ar-page figure,
.ar-page dl,
.ar-page dd,
.ar-dialog h2,
.ar-dialog p {
  margin: 0;
}
.ar-page button,
.ar-page select,
.ar-page input,
.ar-dialog button,
.ar-dialog input {
  font: inherit;
  color: inherit;
}
.ar-page button,
.ar-dialog button {
  cursor: pointer;
}
.ar-page button:disabled,
.ar-dialog button:disabled {
  cursor: not-allowed;
}
.ar-page button:focus-visible,
.ar-page a:focus-visible,
.ar-page input:focus-visible,
.ar-page select:focus-visible,
.ar-page summary:focus-visible,
.ar-dialog button:focus-visible,
.ar-dialog a:focus-visible,
.ar-dialog input:focus-visible {
  outline: 2px solid #b5e8ff;
  outline-offset: 4px;
}
.ar-page a,
.ar-dialog a {
  text-decoration: none;
}
.ar-page img,
.ar-dialog img {
  display: block;
  max-width: 100%;
}
.ar-page {
  position: relative;
  min-height: 100vh;
  isolation: isolate;
  background: var(--ar-bg);
}
/* The art is a single fixed viewport layer. No scroll transform. */
.ar-wallpaper {
  position: fixed;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  background-color: #080910;
  background-image: url('/activity-reputation-bg.webp');
  background-repeat: no-repeat;
  background-position: center center;
  background-size: cover;
  background-attachment: fixed;
}
.ar-wallpaper::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(7,8,15,.58), rgba(7,8,15,.09) 62%, rgba(7,8,15,.04)),
    linear-gradient(180deg, rgba(7,8,15,.09) 0%, rgba(7,8,15,.03) 42%, rgba(7,8,15,.48) 100%);
}
.ar-shell {
  width: min(100%, 1512px);
  margin-inline: auto;
  padding-inline: clamp(20px, 3.2vw, 52px);
}
.ar-main {
  display: flex;
  flex-direction: column;
  gap: 38px;
  padding-bottom: 32px;
}
.ar-main section[id],
.ar-main div[id] {
  scroll-margin-top: 104px;
}
.ar-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.ar-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--ar-muted);
  font-size: 12px;
  font-weight: 600;
}
.ar-green { color: var(--ar-green); }
.ar-gold { color: var(--ar-gold); }
.ar-purple { color: var(--ar-violet); }
.ar-icon-box.ar-green { --tone: #78ebad; }
.ar-icon-box.ar-gold { --tone: #f5ce85; }
.ar-icon-box.ar-purple { --tone: #ba9bff; }
.ar-dot {
  height: 7px;
  width: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 12px currentColor;
}
.ar-green .ar-dot {
  animation: ar-breathe 3s ease-in-out infinite;
}
.ar-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 1px solid rgba(192, 196, 226, .12);
  background: rgba(9,10,19,.83);
  backdrop-filter: blur(24px) saturate(145%);
}
.ar-topbar-inner {
  min-height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 23px;
}
.ar-brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  color: var(--ar-text);
  text-align: left;
  background: transparent;
  border: 0;
  padding: 0;
}
.ar-brand img {
  width: 42px;
  height: 42px;
  object-fit: cover;
  border-radius: 12px;
  border: 1px solid #aeb8e633;
}
.ar-brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.ar-brand-text strong {
  font-size: 15px;
  font-weight: 750;
  letter-spacing: -.025em;
}
.ar-brand-text span {
  color: var(--ar-dim);
  margin-top: 4px;
  font-size: 11px;
}
.ar-nav {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 4px;
  border: 1px solid #c9caff15;
  border-radius: 12px;
  background: #07081061;
}
.ar-nav a,
.ar-nav button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  padding: 9px 13px;
  color: var(--ar-muted);
  border: 0;
  border-radius: 8px;
  background: transparent;
  transition: background .2s, color .2s;
}
.ar-nav a:hover,
.ar-nav button:hover,
.ar-nav a[aria-current='location'] {
  color: white;
  background: #c4b8ff19;
}
.ar-toolbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.ar-chain-img {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  object-fit: contain;
}
.ar-btn {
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
  transition: transform .24s var(--ar-ease), background .24s, border-color .24s, box-shadow .24s;
}
.ar-btn:hover:not(:disabled) {
  background: #30354b;
  border-color: #d3ccff80;
  box-shadow: 0 7px 25px #0005;
  transform: translateY(-2px);
}
.ar-btn:active:not(:disabled) {
  transform: translateY(0) scale(.98);
}
.ar-btn:disabled {
  color: #b0b4c7;
  background: #292b3c9c;
  border-color: #b9bfe41c;
  box-shadow: none;
  opacity: .84;
}
.ar-btn-small {
  min-height: 36px;
  padding: 7px 11px;
  font-size: 12px !important;
}
.ar-btn-purple {
  color: #141221 !important;
  border-color: #d7caff8c;
  background: linear-gradient(115deg,#c1dfff,#c8afff 74%,#f0c4e7);
  box-shadow: 0 4px 23px #b4a2ff20;
}
.ar-btn-purple:hover:not(:disabled) {
  background: linear-gradient(115deg,#e1f4ff,#e1ccff 74%,#ffdaf2);
  box-shadow: 0 7px 28px #bcabff3b;
  color: #11101b;
}
.ar-btn-purple:disabled,
.ar-btn-gold:disabled {
  color: #b9b5c3 !important;
  background: linear-gradient(125deg,#302e3a,#272630);
}
.ar-btn-gold {
  background: linear-gradient(120deg,#ffe4a9,#edb766 82%,#f8deb4);
  color: #271a10 !important;
  font-weight: 750 !important;
  border-color: #ffdfa9a3;
  box-shadow: 0 4px 28px #efb85c20,inset 0 1px 0 #fff8;
}
.ar-btn-gold:hover:not(:disabled) {
  background: linear-gradient(120deg,#fff1ce,#ffd28e);
  box-shadow: 0 9px 32px #efb85c43;
}
.ar-link {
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
.ar-link:hover {
  color: #fff !important;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.ar-chip {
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
.ar-chip-green {
  background: #6ee7a515;
  border-color: #72e8a53b;
  color: var(--ar-green);
}
.ar-chip-gold {
  background: #f8c67715;
  border-color: #f8c67741;
  color: var(--ar-gold);
}
.ar-chip-purple {
  background: #c49bff18;
  border-color: #c49bff38;
  color: #dac2ff;
}
.ar-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--ar-line);
  border-radius: var(--ar-radius);
  background: linear-gradient(145deg, rgba(24,25,42,.88), rgba(10,12,22,.89));
  box-shadow: 0 12px 35px #02030a40,inset 0 1px 0 #ffffff09;
  overflow: hidden;
}
.ar-card::before {
  content: '';
  pointer-events: none;
  position: absolute;
  top: 0;
  left: 18px;
  right: 18px;
  height: 1px;
  background: linear-gradient(90deg,transparent,#adc7ff55,#c6a9ff75,transparent);
}
.ar-inset {
  min-width: 0;
  border: 1px solid var(--ar-line);
  border-radius: 13px;
  background: var(--ar-inset);
}
.ar-icon-box {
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
.ar-icon-box svg {
  width: 23px;
  height: 23px;
  stroke-width: 1.65;
}
/* Hero copy and fixed wallpaper form one unified composition. */
.ar-intro {
  position: relative;
  min-height: 380px;
  display: flex;
  align-items: center;
  gap: 20px;
  padding-block: 42px 25px;
}
.ar-intro-copy {
  width: min(100%,720px);
  position: relative;
}
.ar-intro-network {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: #e4dff5;
  font-size: 13px;
  font-weight: 650;
  margin-bottom: 22px;
}
.ar-intro-network img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.ar-intro-network .ar-separator {
  height: 14px;
  width: 1px;
  background: #d4dafa45;
  margin-inline: 5px;
}
.ar-intro h1 {
  max-width: 760px;
  font-size: clamp(40px,5.25vw,80px);
  line-height: 1.02;
  letter-spacing: -.065em;
  font-weight: 730;
  text-shadow: 0 8px 48px #02030d80;
}
.ar-intro h1 span {
  display: inline-block;
  color: #c7c7ff;
  background: var(--ar-spectrum);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  text-shadow: none;
}
.ar-intro-copy > p {
  max-width: 510px;
  color: #d5d9ea;
  font-size: clamp(15px,1.3vw,18px);
  line-height: 1.65;
  margin-top: 24px;
  text-shadow: 0 2px 12px #000;
}
.ar-intro-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 11px;
  margin-top: 26px;
}
.ar-intro-actions .ar-btn {
  min-height: 49px;
  padding-inline: 22px;
  border-radius: 12px;
}
.ar-intro-actions .ar-btn-gold {
  color: #1b1420;
}
.ar-intro-actions .ar-btn:not(.ar-btn-gold) {
  background: #151929ad;
  backdrop-filter: blur(12px);
}
.ar-section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
}
.ar-section-head h2 {
  font-size: clamp(22px,2.2vw,30px);
  letter-spacing: -.037em;
  font-weight: 690;
  line-height: 1.2;
  color: #f4f4ff;
}
.ar-section-head p {
  color: var(--ar-muted);
  font-size: 13px;
  margin-top: 6px;
  max-width: 680px;
  line-height: 1.55;
}
.ar-section-head > div {
  min-width: 0;
}
.ar-notice {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px 20px;
  border-radius: 15px;
  color: #d9c9ff;
  background: #18172bd9;
  border: 1px solid #b8a8ee32;
}
.ar-notice > svg {
  flex-shrink: 0;
  color: #bdafff;
}
.ar-notice > div {
  flex: 1;
}
.ar-notice strong {
  font-size: 14px;
  color: #f4f2ff;
}
.ar-notice p {
  margin-top: 3px;
  font-size: 13px;
  color: var(--ar-muted);
}
.ar-notice-warning {
  border-color: #ffcb6e45;
  background: #241e19ed;
}
.ar-notice-warning > svg {
  color: var(--ar-gold);
}
.ar-campaign {
  width: fit-content;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
  font-size: 12px;
  color: var(--ar-muted);
}
/* Each lifetime metric remains an individual card. Color is contextual. */
.ar-stat-grid,
.ar-action-grid,
.ar-network-grid {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 16px;
  align-items: stretch;
}
.ar-stat-card,
.ar-action,
.ar-network-card,
.ar-partner-card {
  --tone: #b7adff;
  --tone-light: color-mix(in srgb,var(--tone) 66%,#ffffff);
  --tone-border: color-mix(in srgb,var(--tone) 32%,#a7a5bc20);
  position: relative;
  min-width: 0;
  isolation: isolate;
  border: 1px solid var(--tone-border);
  border-radius: 19px;
  background: linear-gradient(150deg,color-mix(in srgb,var(--tone) 12%,#151725) 0%,rgba(12,14,25,.94) 56%,rgba(13,15,28,.91));
  box-shadow: inset 0 1px 0 #ffffff0f,0 8px 28px #00000029;
  overflow: hidden;
  transition: transform .3s var(--ar-ease),border-color .3s,box-shadow .3s;
}
.ar-stat-card::before,
.ar-action::before,
.ar-network-card::before,
.ar-partner-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 14%;
  right: 14%;
  height: 1px;
  background: linear-gradient(90deg,transparent,var(--tone),transparent);
  opacity: .86;
}
.ar-stat-card::after,
.ar-action::after,
.ar-network-card::after,
.ar-partner-card::after {
  content: '';
  position: absolute;
  z-index: -1;
  top: -50px;
  right: -40px;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  background: radial-gradient(circle,color-mix(in srgb,var(--tone) 18%,transparent),transparent 67%);
  opacity: .75;
  transition: opacity .3s,transform .4s var(--ar-ease);
  pointer-events: none;
}
.ar-stat-card:hover,
.ar-action:hover,
.ar-network-card:hover,
.ar-partner-card:hover {
  border-color: color-mix(in srgb,var(--tone) 62%,#d1d6ee40);
  box-shadow: 0 14px 40px color-mix(in srgb,var(--tone) 14%,#0007),inset 0 1px 0 #ffffff16;
  transform: translateY(-4px);
}
.ar-stat-card:hover::after,
.ar-action:hover::after,
.ar-network-card:hover::after,
.ar-partner-card:hover::after {
  opacity: 1;
  transform: scale(1.3);
}
.ar-stat-card {
  min-height: 155px;
  padding: 19px;
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.ar-stat-top,
.ar-network-top {
  display: flex;
  align-items: center;
  gap: 11px;
  justify-content: space-between;
}
.ar-stat-label,
.ar-metric-label {
  color: var(--ar-muted);
  font-size: 12px;
  font-weight: 620;
  line-height: 1.35;
}
.ar-stat-top .ar-stat-label {
  flex: 1;
}
.ar-stat-top .ar-icon-box {
  width: 35px;
  height: 35px;
  border-radius: 10px;
}
.ar-stat-top .ar-icon-box svg {
  width: 19px;
  height: 19px;
}
.ar-stat-value {
  color: #fff;
  font-size: clamp(24px,2.55vw,37px);
  letter-spacing: -.055em;
  line-height: 1.1;
  font-weight: 730;
  overflow-wrap: anywhere;
}
.ar-stat-value span {
  color: var(--tone-light);
  font-size: 20px;
  letter-spacing: -.025em;
  margin-left: 3px;
}
.ar-stat-card p,
.ar-mini-note {
  font-size: 12px;
  color: var(--ar-dim);
  line-height: 1.45;
}
.ar-metric-value {
  color: var(--ar-text);
  font-size: 23px;
  letter-spacing: -.04em;
  font-weight: 700;
  line-height: 1.22;
}
.ar-track {
  height: 7px;
  width: 100%;
  border-radius: 99px;
  background: #c4c5e719;
  overflow: hidden;
}
.ar-track > span {
  display: block;
  height: 100%;
  min-width: 0;
  border-radius: inherit;
  background: linear-gradient(90deg,#7ce8e7,#b49eff,#eec4f1);
  box-shadow: 0 0 12px #bba8ff45;
  transition: width .8s var(--ar-ease);
}
/* Genesis: showcase, claim and licensing information. */
.ar-genesis {
  border-color: #f5ce8545;
  background: linear-gradient(125deg,rgba(42,31,34,.91),rgba(17,17,29,.92) 43%,rgba(13,15,25,.93));
}
.ar-genesis::before {
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg,#7be8e2,#bba4ff,#edabd8,#f1c474);
}
.ar-genesis-layout {
  display: grid;
  grid-template-columns: minmax(210px,.92fr) minmax(0,1.15fr) minmax(275px,.96fr);
  grid-template-areas: 'art copy claim';
  align-items: center;
  gap: clamp(19px,2.2vw,32px);
  padding: clamp(20px,2.4vw,36px);
}
.ar-genesis-art {
  grid-area: art;
  position: relative;
  overflow: hidden;
  border-radius: 17px;
  border: 1px solid #e8ca8863;
  background: #191420;
  box-shadow: 0 14px 42px #0007;
}
.ar-genesis-art img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  transition: transform .7s var(--ar-ease);
}
.ar-genesis-art:hover img {
  transform: scale(1.04);
}
.ar-genesis-art figcaption {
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
.ar-genesis-copy {
  grid-area: copy;
  min-width: 0;
}
.ar-genesis-copy .ar-intro-network {
  margin-bottom: 12px;
  color: #f2c97f;
  font-size: 12px;
}
.ar-genesis-copy h2 {
  font-size: clamp(29px,3.2vw,48px);
  line-height: 1.05;
  letter-spacing: -.048em;
  font-weight: 730;
  color: #fff6eb;
}
.ar-genesis-copy h3 {
  color: #f5ce85;
  font-size: 16px;
  font-weight: 650;
  margin-top: 11px;
}
.ar-genesis-copy > p {
  color: #d7d4e5;
  line-height: 1.65;
  font-size: 14px;
  margin-top: 14px;
}
.ar-hero-tags,
.ar-hero-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 16px;
}
.ar-hero-links { gap: 16px; }
.ar-hero-links a { color: #f1d49a !important; }
.ar-claim {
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
.ar-claim-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 6px;
}
.ar-claim-heading h3 {
  color: #dfdbea;
  font-size: 13px;
  font-weight: 640;
}
.ar-score-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.ar-score {
  font-size: 42px;
  font-weight: 750;
  line-height: 1.06;
  color: #ffe2aa;
  letter-spacing: -.06em;
}
.ar-score span {
  font-size: 19px;
  color: #a9a7bc;
  font-weight: 530;
  letter-spacing: -.025em;
}
.ar-claim-progress p {
  color: #bfc2d5;
  font-size: 12px;
  line-height: 1.55;
  margin-top: 9px;
  min-height: 32px;
}
.ar-claim-facts {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 8px;
}
.ar-claim-facts > div {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid #d6c6e21a;
  background: #d2c8e609;
}
.ar-claim-facts span,
.ar-claim-facts strong {
  display: block;
  line-height: 1.35;
}
.ar-claim-facts span {
  font-size: 10px;
  color: var(--ar-dim);
  margin-bottom: 5px;
}
.ar-claim-facts strong {
  font-size: 12px;
  font-weight: 650;
  color: #f2edfc;
}
.ar-claim .ar-btn-gold {
  width: 100%;
  white-space: normal;
  min-height: 46px;
}
.ar-verified {
  color: var(--ar-dim);
  text-align: center;
  font-size: 11px;
  line-height: 1.45;
}
.ar-genesis-bottom {
  border-top: 1px solid #ebc78a25;
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  gap: 24px;
  padding: 24px clamp(20px,2.4vw,36px) 25px;
  background: #080a1466;
}
.ar-genesis-steps {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 11px;
  align-items: start;
}
.ar-genesis-step {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ar-genesis-step .ar-icon-box {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  --tone: #e9c384;
  margin-bottom: 4px;
}
.ar-genesis-step .ar-icon-box svg {
  height: 16px;
  width: 16px;
}
.ar-genesis-step h3 {
  font-size: 13px;
  font-weight: 680;
  color: #f5e7cc;
}
.ar-genesis-step p,
.ar-ip-note p,
.ar-detail-content p {
  color: #b9bed1;
  font-size: 12px;
  line-height: 1.65;
}
.ar-ip-note {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-left: 24px;
  border-left: 1px solid #e9ca8d2a;
}
.ar-ip-note h3 {
  font-size: 14px;
  font-weight: 700;
  color: #ebdcff;
}
.ar-ip-note details {
  margin-top: 3px;
}
.ar-ip-note summary {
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
.ar-ip-note summary::-webkit-details-marker { display:none; }
.ar-ip-note details[open] summary > svg { transform:rotate(180deg); }
.ar-detail-content {
  display: grid;
  gap: 12px;
  padding-top: 12px;
}
.ar-detail-title {
  font-size: 12px;
  color: #f1ecff;
  font-weight: 700;
  margin-bottom: 4px;
}
/* Core action cards use the original GM/vote/check-in/deploy palette. */
.ar-action {
  padding: 23px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 17px;
  min-height: 254px;
}
.ar-action-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.ar-action-top .ar-icon-box {
  width: 57px;
  height: 57px;
  border-radius: 15px;
  background: linear-gradient(150deg,color-mix(in srgb,var(--tone) 25%,#101521),color-mix(in srgb,var(--tone) 9%,#101521));
  box-shadow: 0 6px 23px color-mix(in srgb,var(--tone) 12%,transparent), inset 0 1px 0 #fff1;
}
.ar-action-top .ar-icon-box svg {
  width: 29px;
  height: 29px;
  color: var(--tone-light);
  transition: transform .4s var(--ar-ease);
}
.ar-action:hover .ar-icon-box svg {
  transform: translateY(-3px) rotate(-5deg);
}
.ar-point-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid color-mix(in srgb,var(--tone) 34%,transparent);
  background: color-mix(in srgb,var(--tone) 12%,#10121c);
  color: var(--tone-light);
  padding: 5px 9px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 720;
  white-space: nowrap;
  line-height: 1.2;
}
.ar-point-pill svg {
  width: 13px;
  height: 13px;
}
.ar-action-title {
  flex-grow: 1;
}
.ar-action-title h3 {
  font-size: 19px;
  line-height: 1.2;
  font-weight: 710;
  letter-spacing: -.025em;
}
.ar-action-title p {
  color: #bbc0d4;
  font-size: 13px;
  margin-top: 7px;
}
.ar-action-fee {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 5px;
  border-top: 1px solid #c1c6f01a;
  padding-top: 13px;
  color: var(--ar-dim);
  font-size: 12px;
}
.ar-action-fee strong {
  color: #e7e9f4;
  font-size: 12px;
  font-weight: 640;
}
.ar-tone-button {
  position: relative;
  isolation: isolate;
  width: 100%;
  min-height: 43px;
  background: linear-gradient(110deg,var(--button-from,var(--tone)),var(--button-to,var(--tone)));
  color: var(--button-ink,#101019) !important;
  border: 1px solid color-mix(in srgb,var(--tone) 65%,#fff 35%);
  box-shadow: inset 0 1px 0 #ffffff32,0 5px 17px color-mix(in srgb,var(--tone) 16%,transparent);
  overflow: hidden;
  font-weight: 750 !important;
}
.ar-tone-button::after {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  background: linear-gradient(105deg,transparent 25%,#ffffff17 48%,transparent 73%);
  transform: translateX(-115%);
  pointer-events: none;
}
.ar-tone-button:hover:not(:disabled) {
  color: var(--button-ink,#101019) !important;
  background: linear-gradient(110deg,var(--button-from,var(--tone)),var(--button-to,var(--tone)));
  border-color: var(--tone-light);
  box-shadow: 0 7px 25px color-mix(in srgb,var(--tone) 28%,transparent);
}
.ar-tone-button:hover:not(:disabled)::after {
  animation: ar-sheen .8s var(--ar-ease) both;
}
.ar-tone-button:disabled {
  background: color-mix(in srgb,var(--tone) 10%,#1d2030);
  color: #b5b7c8 !important;
  border-color: color-mix(in srgb,var(--tone) 22%,#c2c5e824);
}
/* Profile and activity share the same vertical rhythm, not forced heights. */
.ar-profile-grid {
  display: grid;
  grid-template-columns: minmax(0,.82fr) minmax(0,1.18fr);
  align-items: stretch;
  gap: 18px;
}
.ar-identity-panel,
.ar-activity-panel {
  padding: 23px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.ar-profile-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
}
.ar-identity {
  display: flex;
  align-items: center;
  gap: 13px;
  min-width: 0;
}
.ar-avatar {
  width: 68px;
  height: 68px;
  object-fit: cover;
  border-radius: 18px;
  border: 1px solid #b5aafa6b;
  box-shadow: 0 0 22px #b3a5ff19;
  background: #1b1b2c;
  flex: 0 0 68px;
}
.ar-profile-label {
  color: var(--ar-dim);
  font-size: 12px;
  margin-bottom: 2px;
}
.ar-wallet-value {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -.025em;
  overflow-wrap: anywhere;
}
.ar-identity .ar-status {
  margin-top: 4px;
}
.ar-lifetime {
  display: grid;
  grid-template-columns: 100px minmax(0,1fr);
  gap: 17px;
  align-items: center;
  padding: 17px;
  border: 1px solid #c2b9f231;
  background: linear-gradient(120deg,#24243dbd,#101321d9);
  border-radius: 15px;
}
.ar-ring {
  display: grid;
  place-items: center;
  width: 100px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: conic-gradient(from 220deg,#7edbdc 0deg,#bb9bff calc(var(--progress) * 2.8deg),#35384f calc(var(--progress) * 2.8deg) 280deg,transparent 280deg 360deg);
  padding: 7px;
  transform: rotate(0);
}
.ar-ring-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: #111424;
  box-shadow: inset 0 0 13px #0005;
  color: white;
  font-size: 23px;
  font-weight: 720;
  letter-spacing: -.04em;
}
.ar-ring-inner small {
  color: var(--ar-dim);
  font-size: 10px;
  letter-spacing: normal;
  font-weight: 550;
}
.ar-lifetime-description {
  min-width: 0;
}
.ar-lifetime-description h3 {
  font-size: 15px;
  font-weight: 680;
  margin-bottom: 7px;
}
.ar-lifetime-description p {
  color: var(--ar-muted);
  font-size: 12px;
  line-height: 1.55;
}
.ar-lifetime-description .ar-track {
  margin-top: 10px;
  height: 6px;
}
.ar-identity-metrics {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 12px;
}
.ar-metric {
  border: 1px solid #b2b9de1d;
  border-radius: 12px;
  padding: 13px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  background: #b6c4f309;
  min-width: 0;
}
.ar-metric .ar-mini-note {
  margin-top: 2px;
}
.ar-identity-panel > .ar-mini-note {
  font-size: 12px;
  color: #b1b8cf;
}
.ar-activity-panel .ar-section-head {
  margin-bottom: 0;
  align-items: center;
}
.ar-activity-panel .ar-section-head h2 {
  font-size: 20px;
}
.ar-breakdown {
  display: flex;
  flex-direction: column;
  gap: 13px;
  flex: 1;
}
.ar-activity-row {
  display: grid;
  grid-template-columns: minmax(115px,1fr) minmax(70px,.87fr) minmax(58px,auto);
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.ar-row-title {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}
.ar-row-title .ar-icon-box {
  width: 35px;
  height: 35px;
  border-radius: 10px;
}
.ar-row-title .ar-icon-box svg {
  width: 17px;
  height: 17px;
}
.ar-row-title strong {
  display: block;
  font-size: 13px;
  font-weight: 650;
  color: #edeef7;
  line-height: 1.25;
}
.ar-row-title small {
  display: block;
  font-size: 10px;
  color: var(--ar-dim);
  margin-top: 3px;
  line-height: 1.3;
}
.ar-row-progress {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.ar-row-progress > span {
  color: var(--ar-dim);
  font-size: 10px;
}
.ar-row-count {
  text-align: right;
  white-space: nowrap;
  color: var(--ar-dim);
  font-size: 11px;
}
.ar-row-count strong {
  color: var(--tone,#c7c3ff);
  font-size: 19px;
  font-weight: 720;
  letter-spacing: -.02em;
}
.ar-breakdown-total {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--ar-line);
  color: var(--ar-muted);
  font-size: 12px;
}
.ar-breakdown-total strong {
  display: inline-block;
  margin-left: 5px;
  color: #d6cbff;
  font-size: 15px;
}
.ar-network-card {
  padding: 16px 19px;
  display: flex;
  align-items: center;
  gap: 14px;
}
.ar-network-card .ar-icon-box {
  width: 43px;
  height: 43px;
  border-radius: 12px;
}
.ar-network-card strong {
  display: block;
  color: #fff;
  font-size: 23px;
  font-weight: 710;
  letter-spacing: -.04em;
  line-height: 1.2;
  margin-top: 5px;
}
.ar-network-card .ar-metric-label {
  font-size: 12px;
}
/* Protocol directory: individual, equal-height branded cards. */
.ar-partner-section {
  min-width: 0;
}
.ar-partner-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 18px;
}
.ar-partner-top .ar-section-head {
  margin-bottom: 0;
}
.ar-partner-counts {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 10px;
  color: var(--ar-muted);
  font-size: 12px;
}
.ar-partner-counts strong {
  margin-right: 3px;
  color: #fff;
  font-size: 16px;
  font-weight: 700;
}
.ar-partner-counts .ar-status {
  border-left: 1px solid var(--ar-line);
  padding-left: 10px;
}
.ar-partner-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px;
  margin-bottom: 18px;
  background: #121523d9;
  border: 1px solid #aeb6dc28;
  border-radius: 15px;
}
.ar-partner-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.ar-search {
  display: flex;
  align-items: center;
  gap: 9px;
  flex: 1;
  min-width: 170px;
  max-width: 360px;
  border-radius: 10px;
  border: 1px solid #a9b0da32;
  background: #090c17de;
  padding: 10px 12px;
  color: #9cabc7;
}
.ar-search:focus-within {
  border-color: #c7b9ff9d;
  box-shadow: 0 0 0 2px #c7b9ff20;
}
.ar-search > svg {
  flex-shrink: 0;
}
.ar-search input {
  background: transparent;
  border: 0;
  outline: none;
  color: #f3f4ff;
  font-size: 13px;
  width: 100%;
  min-width: 0;
}
.ar-search input::placeholder {
  color: #929cb3;
}
.ar-search input:focus-visible {
  outline: none;
}
.ar-search button {
  background: transparent;
  padding: 0 3px;
  border: none;
  color: var(--ar-muted);
  font-size: 14px;
}
.ar-filter {
  display: flex;
  align-items: center;
  gap: 3px;
  border: 1px solid #aeb6dc22;
  border-radius: 10px;
  background: #090c17b0;
  padding: 3px;
}
.ar-filter button {
  padding: 8px 13px;
  border: 0;
  border-radius: 7px;
  color: #a6afc6;
  font-size: 12px;
  font-weight: 650;
  white-space: nowrap;
  background: transparent;
  transition: background .2s,color .2s;
}
.ar-filter button[aria-pressed='true'] {
  color: #f3eaff;
  background: #a99be631;
  box-shadow: inset 0 1px 0 #cfc2ff25;
}
.ar-filter button:hover:not(:disabled) {
  color: #fff;
}
.ar-filter button:disabled {
  opacity: .45;
}
.ar-sort {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 8px;
  color: var(--ar-muted);
  font-size: 12px;
}
.ar-sort select {
  min-height: 40px;
  padding: 8px 12px;
  border-radius: 9px;
  color: #e9e9f6;
  border: 1px solid #b3bce333;
  background: #111624;
  font-size: 12px;
}
.ar-sort select option {
  background: #141725;
}
.ar-partner-result {
  color: #bfc6da;
  font-size: 12px;
  margin-bottom: 13px;
}
.ar-partner-grid {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  align-items: stretch;
  gap: 15px;
}
.ar-partner-card {
  display: flex;
  flex-direction: column;
  min-height: 284px;
  padding: 17px;
  gap: 13px;
  background: linear-gradient(145deg,color-mix(in srgb,var(--tone) 14%,#161927) 0%,rgba(13,15,26,.95) 57%,rgba(16,18,31,.94));
}
.ar-partner-card::before {
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg,transparent,var(--tone),var(--tone-light),transparent);
  opacity: .8;
}
.ar-partner-card[data-paid='true'] {
  border-color: #7ae9b66d;
  box-shadow: 0 0 0 1px #7ae9b620;
}
.ar-partner-card[data-paid='true']::before {
  background: linear-gradient(90deg,transparent,#7ae9b6,transparent);
}
.ar-partner-card[data-cooldown='true']::before {
  opacity: .5;
}
.ar-partner-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 50px;
}
.ar-partner-logo {
  flex: 0 0 48px;
  width: 48px;
  height: 48px;
  object-fit: contain;
  padding: 6px;
  border-radius: 12px;
  background: color-mix(in srgb,var(--tone) 15%,#131724);
  border: 1px solid color-mix(in srgb,var(--tone) 40%,#abb0d418);
  transition: transform .4s var(--ar-ease),box-shadow .3s;
}
.ar-partner-card:hover .ar-partner-logo {
  transform: scale(1.05);
  box-shadow: 0 4px 19px color-mix(in srgb,var(--tone) 24%,transparent);
}
.ar-partner-name {
  min-width: 0;
  flex-grow: 1;
}
.ar-partner-name h3 {
  color: #f4f5ff;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.23;
  letter-spacing: -.012em;
  overflow-wrap: anywhere;
}
.ar-partner-name a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  color: #adb4cb;
  margin-top: 3px;
  max-width: 100%;
  overflow-wrap: anywhere;
  line-height: 1.3;
}
.ar-partner-name a:hover {
  color: var(--tone-light);
}
.ar-partner-status-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 7px;
  min-height: 28px;
}
.ar-partner-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border: 1px solid #b2b6ce27;
  background: #b2b6ce0a;
  border-radius: 7px;
  color: var(--ar-muted);
  font-size: 10px;
  font-weight: 650;
  line-height: 1.2;
  white-space: nowrap;
}
.ar-partner-status[data-state='ready'],
.ar-partner-status[data-state='paid'] {
  color: #8defb9;
  background: #79e1a715;
  border-color: #79e1a72d;
}
.ar-partner-status[data-state='cooldown'] {
  color: #f6cf83;
  background: #efb45712;
  border-color: #efb45730;
}
.ar-partner-status svg {
  width: 13px;
  height: 13px;
}
.ar-partner-history {
  color: #aeb6cb;
  font-size: 11px;
  flex-shrink: 0;
  white-space: nowrap;
}
.ar-partner-history strong {
  color: #efeffb;
  font-size: 13px;
  font-weight: 690;
}
.ar-partner-details {
  display: grid;
  gap: 7px;
  padding: 12px 0;
  margin: 0;
  border-block: 1px solid #bdc3e21b;
}
.ar-partner-details > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
}
.ar-partner-details dt {
  flex-shrink: 0;
  color: #a7aec4;
}
.ar-partner-details dd {
  color: #e5e9f8;
  text-align: right;
  font-weight: 615;
  overflow-wrap: anywhere;
}
.ar-partner-details dd.ar-free {
  color: #86e9b1;
}
.ar-partner-card-foot {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.ar-partner-card-foot .ar-btn {
  justify-content: space-between;
  padding-inline: 11px;
  white-space: normal;
  text-align: left;
  font-size: 12px !important;
}
.ar-partner-card-foot .ar-btn svg {
  flex-shrink: 0;
}
.ar-partner-card-foot p {
  color: #a2abc2;
  font-size: 10.5px;
  text-align: center;
  line-height: 1.45;
  min-height: 15px;
}
.ar-partner-hint {
  color: #b0b7cb;
  font-size: 12px;
  line-height: 1.6;
  margin-top: 14px;
}
.ar-empty {
  text-align: center;
  padding: 36px 20px;
  color: var(--ar-muted);
  font-size: 14px;
}
.ar-empty > svg {
  margin: 0 auto 12px;
}
.ar-empty strong {
  display: block;
  color: #f4f5ff;
  font-size: 17px;
  font-weight: 680;
  margin-bottom: 6px;
}
.ar-empty .ar-btn {
  margin-top: 14px;
}
.ar-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  border-top: 1px solid #c6c6e328;
  padding: 20px 0 0;
  color: #b5bdd1;
  font-size: 12px;
}
.ar-footer .ar-inline {
  flex-wrap: wrap;
  gap: 9px;
}
.ar-footer img {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
/* Portal dialogs: same solid palette, readable during wallet interactions. */
.ar-dialog {
  padding: 27px;
  display: grid;
  gap: 17px;
}
.ar-dialog h2 {
  font-size: 25px;
  font-weight: 720;
  letter-spacing: -.035em;
  line-height: 1.2;
}
.ar-dialog p {
  color: var(--ar-muted);
  font-size: 14px;
  margin-top: 5px;
  line-height: 1.55;
}
.ar-dialog .ar-receipt {
  padding: 15px;
  display: grid;
  gap: 11px;
}
.ar-receipt-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  color: var(--ar-muted);
  font-size: 13px;
}
.ar-receipt-row strong {
  color: var(--ar-text);
  text-align: right;
  overflow-wrap: anywhere;
}
.ar-receipt-row + .ar-receipt-row {
  padding-top: 10px;
  border-top: 1px solid var(--ar-line);
}
.ar-dialog-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ar-dialog-buttons > * { flex: 1; }
.ar-leader-summary {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  align-items: start;
  gap: 13px;
  padding: 15px;
}
.ar-leader-summary strong {
  display: block;
  color: #fbf8ff;
  margin-top: 4px;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.ar-leader-summary .ar-btn {
  grid-column: 1 / -1;
  justify-self: start;
}
.ar-leader-summary .ar-leader-warning {
  grid-column: 1 / -1;
  color: var(--ar-gold);
  font-size: 12px;
}
.ar-leader-search {
  width: 100%;
  max-width: none;
}
.ar-table-wrap {
  border: 1px solid var(--ar-line);
  border-radius: 11px;
  overflow-x: auto;
}
.ar-ranking {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
}
.ar-ranking th {
  background: #202337;
  color: var(--ar-muted);
  font-size: 12px;
  font-weight: 640;
}
.ar-ranking th,
.ar-ranking td {
  padding: 11px 10px;
}
.ar-ranking td {
  border-top: 1px solid var(--ar-line);
}
.ar-ranking td strong { color: var(--ar-gold); }
.ar-current-wallet { background: #9a8bef1d; }
.ar-spin { animation: ar-spin 1.1s linear infinite; }
/* Entrance uses a short stagger; wallpaper never participates. */
.ar-reveal {
  animation: ar-reveal .68s var(--ar-ease) both;
  animation-delay: var(--delay,0ms);
}
@keyframes ar-reveal {
  from { opacity: 0; transform: translateY(15px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes ar-spin { to { transform: rotate(360deg); } }
@keyframes ar-breathe {
  0%,100% { opacity: .85; }
  50% { opacity: .48; }
}
@keyframes ar-sheen {
  from { transform: translateX(-115%); }
  to { transform: translateX(115%); }
}
@media (min-width: 1600px) {
  .ar-main { gap: 43px; }
  .ar-intro { min-height: 430px; }
}
@media (max-width: 1220px) {
  .ar-topbar-inner { gap: 12px; }
  .ar-nav a,.ar-nav button { padding-inline: 9px; }
  .ar-brand-text span { display: none; }
  .ar-partner-grid { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .ar-genesis-layout {
    grid-template-columns: minmax(180px,.85fr) minmax(0,1fr) minmax(255px,.93fr);
    gap: 16px;
  }
  .ar-claim { padding: 15px; }
  .ar-genesis-copy > p { font-size: 13px; }
}
@media (max-width: 990px) {
  .ar-shell { padding-inline: 24px; }
  .ar-topbar-inner { flex-wrap: wrap; padding-block: 10px; }
  .ar-nav { order: 3; width: 100%; justify-content: space-between; }
  .ar-nav a,.ar-nav button { justify-content: center; flex: 1; }
  .ar-main section[id],.ar-main div[id] { scroll-margin-top: 136px; }
  .ar-intro { min-height: 340px; }
  .ar-intro h1 { font-size: clamp(46px,6.6vw,65px); }
  .ar-wallpaper { background-position: 63% center; }
  .ar-genesis-layout {
    grid-template-columns: minmax(160px,.82fr) minmax(0,1.18fr);
    grid-template-areas: 'art copy' 'claim claim';
    align-items: center;
    gap: 20px;
  }
  .ar-genesis-art { max-width: 310px; }
  .ar-genesis-copy h2 { font-size: 37px; }
  .ar-genesis-copy > p { font-size: 14px; }
  .ar-claim {
    display: grid;
    grid-template-columns: minmax(0,1fr) minmax(0,1fr);
    gap: 12px 18px;
  }
  .ar-claim-heading { grid-column: 1 / -1; }
  .ar-claim-progress { grid-row: 3; }
  .ar-claim-facts { grid-row: 2; grid-column: 2; }
  .ar-claim .ar-btn-gold { grid-column: 2; }
  .ar-verified { grid-column: 1 / -1; }
  .ar-genesis-bottom { grid-template-columns: 1fr; gap: 19px; }
  .ar-ip-note { padding-left: 0; padding-top: 16px; border-left: 0; border-top: 1px solid #e9ca8d2a; }
  .ar-stat-grid,.ar-action-grid,.ar-network-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .ar-profile-grid { grid-template-columns: 1fr; }
  .ar-profile-grid .ar-identity-panel { gap: 16px; }
  .ar-row-title small { font-size: 11px; }
  .ar-partner-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .ar-partner-filters { flex-wrap: wrap; }
}
@media (max-width: 650px) {
  .ar-shell { padding-inline: 16px; }
  .ar-main { gap: 28px; }
  .ar-topbar-inner { gap: 10px; min-height: 0; }
  .ar-brand { gap: 7px; }
  .ar-brand img { width: 34px; height: 34px; border-radius: 9px; }
  .ar-brand-text strong { font-size: 13px; }
  .ar-toolbar { gap: 4px; }
  .ar-toolbar .ar-btn { min-height: 35px; padding: 8px 9px; font-size: 11px !important; gap: 4px; }
  .ar-toolbar .ar-btn svg { width: 13px; }
  .ar-toolbar .ar-chain-img { width: 16px; height: 16px; }
  .ar-nav a,.ar-nav button { padding: 8px 4px; font-size: 11px; gap: 4px; }
  .ar-nav button svg { width: 12px; }
  .ar-main section[id],.ar-main div[id] { scroll-margin-top: 115px; }
  .ar-intro { padding-top: 28px; padding-bottom: 15px; min-height: 330px; }
  .ar-intro h1 { font-size: clamp(39px,10vw,59px); }
  .ar-intro-copy > p { font-size: 15px; margin-top: 17px; }
  .ar-intro-network { margin-bottom: 14px; font-size: 12px; }
  .ar-intro-actions { margin-top: 20px; gap: 8px; }
  .ar-intro-actions .ar-btn { min-height: 43px; padding-inline: 14px; font-size: 12px !important; }
  .ar-wallpaper { background-position: 67% center; }
  .ar-wallpaper::after { background:linear-gradient(90deg,#080910a3,#08091030),linear-gradient(180deg,#08091036,#08091080); }
  .ar-stat-grid,.ar-action-grid,.ar-network-grid { gap: 10px; }
  .ar-stat-card { padding: 13px; min-height: 139px; gap: 11px; border-radius: 15px; }
  .ar-stat-top { gap: 5px; }
  .ar-stat-top .ar-icon-box { width: 31px; height: 31px; border-radius: 8px; }
  .ar-stat-label { font-size: 11px; }
  .ar-stat-value { font-size: clamp(21px,5.8vw,29px); }
  .ar-stat-value span { font-size: 15px; }
  .ar-stat-card p { font-size: 11px; }
  .ar-genesis-layout { grid-template-columns: 1fr; grid-template-areas:'art' 'copy' 'claim'; padding: 17px; gap: 17px; }
  .ar-genesis-art { max-width: none; }
  .ar-genesis-art img { aspect-ratio: 1.17; object-fit: cover; object-position: center 57%; }
  .ar-genesis-copy h2 { font-size: 36px; }
  .ar-claim { display: flex; padding: 16px; }
  .ar-genesis-bottom { padding: 17px; }
  .ar-genesis-steps { grid-template-columns: 1fr; gap: 13px; }
  .ar-genesis-step { display: grid; grid-template-columns: 32px 1fr; gap: 4px 11px; align-items: center; }
  .ar-genesis-step .ar-icon-box { grid-row: span 2; margin-bottom: 0; align-self: start; }
  .ar-genesis-step p { grid-column: 2; }
  .ar-action { padding: 15px; min-height: 220px; gap: 13px; border-radius: 16px; }
  .ar-action-top .ar-icon-box { width: 46px; height: 46px; border-radius: 12px; }
  .ar-action-top .ar-icon-box svg { width: 24px; height: 24px; }
  .ar-action-title h3 { font-size: 17px; }
  .ar-action-title p { font-size: 12px; }
  .ar-action-fee { flex-direction: column; align-items: flex-start; gap: 3px; }
  .ar-action .ar-btn { padding-inline: 8px; font-size: 12px !important; white-space: normal; }
  .ar-network-card { padding: 12px; gap: 9px; border-radius: 15px; }
  .ar-network-card .ar-icon-box { width: 34px; height: 34px; }
  .ar-network-card .ar-icon-box svg { width: 18px; height: 18px; }
  .ar-network-card strong { font-size: 20px; }
  .ar-network-card .ar-metric-label { font-size: 11px; }
  .ar-identity-panel,.ar-activity-panel { padding: 17px; gap: 17px; }
  .ar-profile-top { gap: 9px; }
  .ar-avatar { width: 55px; height: 55px; flex-basis: 55px; }
  .ar-wallet-value { font-size: 15px; }
  .ar-lifetime { grid-template-columns: 81px minmax(0,1fr); padding: 13px; gap: 12px; }
  .ar-ring { width: 81px; padding: 6px; }
  .ar-ring-inner { font-size: 19px; }
  .ar-activity-row { grid-template-columns: minmax(104px,1fr) minmax(55px,.66fr) auto; gap: 8px; }
  .ar-row-title { gap: 7px; }
  .ar-row-title .ar-icon-box { width: 29px; height: 29px; }
  .ar-row-title strong { font-size: 12px; }
  .ar-row-title small { display: none; }
  .ar-row-count strong { font-size: 16px; }
  .ar-breakdown-total { font-size: 11px; gap: 5px; }
  .ar-partner-top { align-items: flex-start; flex-direction: column; gap: 10px; }
  .ar-partner-toolbar { padding: 10px; gap: 9px; }
  .ar-partner-filters { width: 100%; flex-basis: 100%; gap: 8px; }
  .ar-search { flex-basis: 100%; max-width: none; }
  .ar-filter { width: 100%; }
  .ar-filter button { flex: 1; padding-inline: 6px; }
  .ar-sort { width: 100%; justify-content: space-between; }
  .ar-sort select { flex: 1; max-width: 220px; }
  .ar-partner-grid { gap: 11px; }
  .ar-partner-card { padding: 13px; }
  .ar-notice { flex-wrap: wrap; padding: 12px; }
  .ar-notice .ar-btn { width: 100%; }
  .ar-dialog { padding: 20px; }
  .ar-leader-summary { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 530px) {
  .ar-partner-grid { grid-template-columns: 1fr; }
  .ar-partner-card { padding: 17px; min-height: 273px; }
  .ar-partner-name h3 { font-size: 16px; }
  .ar-partner-name a { font-size: 12px; }
}
@media (max-width: 370px) {
  .ar-shell { padding-inline: 12px; }
  .ar-action-grid { grid-template-columns: 1fr; }
  .ar-stat-grid { grid-template-columns: 1fr 1fr; }
  .ar-stat-card { padding: 11px; }
  .ar-brand-text strong { font-size: 11px; }
  .ar-brand img { width: 30px; height: 30px; }
  .ar-toolbar .ar-btn { padding-inline: 6px; font-size: 10px !important; }
  .ar-intro h1 { font-size: 38px; }
  .ar-identity-metrics { grid-template-columns: 1fr; }
}
@media (hover: none) {
  .ar-stat-card:hover,.ar-action:hover,.ar-network-card:hover,.ar-partner-card:hover { transform:none; }
}
@media (prefers-reduced-motion: reduce) {
  .ar-page *, .ar-dialog * {
    animation-duration: .01ms !important;
    animation-iteration-count: 1 !important;
    animation-delay: 0ms !important;
    transition-duration: .01ms !important;
    scroll-behavior: auto !important;
  }
}
/* Header Back, fixed artwork renderer and compact footer. */
.ar-brand-group {
  display:flex;
  align-items:center;
  gap:13px;
  min-width:0;
  flex-shrink:0;
}
.ar-back {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:7px;
  color:#d5d9ec;
  background:#151927a8;
  border:1px solid #b5c3e32e;
  border-radius:10px;
  padding:9px 12px;
  min-height:38px;
  font-size:12px!important;
  font-weight:650!important;
  white-space:nowrap;
  transition:background .22s,border-color .22s,color .22s,transform .25s var(--ar-ease);
}
.ar-back svg {flex-shrink:0;transition:transform .25s var(--ar-ease);}
.ar-back:hover {background:#292c41;border-color:#c5b5ff69;color:#fff;}
.ar-back:hover svg {transform:translateX(-2px);}
.ar-back:active {transform:scale(.97);}
.ar-brand-group .ar-brand {position:relative;}
.ar-brand-group .ar-brand::before {
  content:"";
  width:1px;height:30px;
  background:linear-gradient(transparent,#bcc7ea35,transparent);
  margin-right:1px;
}

.ar-wallpaper::after {z-index:1;pointer-events:none;}
/* Keep the artwork visible beside the hero copy without a second object. */
@media (min-width:801px) {
  .ar-intro {min-height:clamp(430px,28.5vw,548px);}
}
.ar-footer {
  display:flex;
  align-items:center;
  justify-content:space-between;
  flex-wrap:wrap;
  gap:12px 22px;
  position:relative;
  border:1px solid #bec5e322;
  border-radius:14px;
  background:linear-gradient(110deg,#141624e8,#10121de8);
  padding:13px 18px;
  color:#b5bdd1;
  font-size:12px;
}
.ar-footer::before {
  content:"";
  position:absolute;
  top:0;
  left:18px;
  right:18px;
  height:1px;
  background:linear-gradient(90deg,transparent,#82ded74a,#c9a5ff63,#f3cb8b45,transparent);
  pointer-events:none;
}
.ar-footer-brand {
  display:inline-flex;
  align-items:center;
  gap:10px;
  text-align:left;
  min-width:0;
  color:#f0f1fa;
  background:transparent;
  border:0;
  padding:0;
}
.ar-footer .ar-footer-brand img {
  width:32px;
  height:32px;
  border-radius:8px;
  object-fit:cover;
  border:1px solid #c8b7ff29;
}
.ar-footer-brand strong {display:block;font-size:13px;line-height:1.35;font-weight:690;}
.ar-footer-brand small {display:block;color:#a6aec4;font-size:11px;line-height:1.5;margin-top:2px;}
.ar-footer-brand:hover strong {color:#dacbff;}
.ar-footer-links,.ar-footer-network {
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:9px 15px;
}
.ar-footer-link {
  display:inline-flex;
  align-items:center;
  gap:4px;
  border:0;
  padding:3px 0;
  background:transparent;
  color:#bfc7da!important;
  font-size:12px!important;
  font-weight:550!important;
  white-space:nowrap;
  transition:color .2s;
}
.ar-footer-link:hover {color:#f3e7ff!important;}
.ar-footer-network .ar-inline {gap:6px;color:#d4d9e8;white-space:nowrap;font-size:11px;}
.ar-footer-network img {width:17px;height:17px;}
@media (max-width:1120px) {
  .ar-topbar-inner {flex-wrap:wrap;padding-block:10px;}
  .ar-nav {order:3;width:100%;justify-content:space-between;}
  .ar-nav a,.ar-nav button {justify-content:center;flex:1;}
  .ar-main section[id],.ar-main div[id] {scroll-margin-top:136px;}
}
@media (max-width:650px) {
  .ar-brand-group {gap:8px;}
  .ar-brand-group .ar-brand::before {height:23px;margin-right:0;}
  .ar-back {min-height:34px;padding:7px 9px;gap:5px;font-size:11px!important;}
  .ar-back svg {width:13px;height:13px;}
  .ar-main section[id],.ar-main div[id] {scroll-margin-top:115px;}
  .ar-footer {padding:12px 14px;gap:10px 12px;}
  .ar-footer-brand {width:100%;}
  .ar-footer-links,.ar-footer-network {gap:6px 12px;}
  .ar-footer-link {font-size:11px!important;}
}
@media (max-width:380px) {
  .ar-brand-group {gap:5px;}
  .ar-back {padding:6px 7px;}
}
@media (prefers-reduced-motion:reduce) {
  .ar-back,.ar-back svg,.ar-footer-link {transition:none!important;}
}

/* V10 — Prism / premium interface finish.
   No changes to contracts, queries, wallet controls or campaign states.
   The viewport contains exactly one STILL wallpaper. All motion below belongs
   to interface elements; it does not transform or duplicate the artwork. */
.ar-page, .ar-dialog {
  --ar-text: #f5f6fc;
  --ar-muted: #c1c8db;
  --ar-dim: #a4aec5;
  --ar-line: #b7c3e628;
  --ar-radius: 22px;
  --ar-ease: cubic-bezier(.2,.8,.2,1);
  --ar-spectrum: linear-gradient(106deg,#b3f2ee 2%,#c2caff 36%,#dcbbf4 67%,#f8dbab 98%);
  --ar-glass: linear-gradient(152deg,#242837ee,#10131fed 58%,#0b0e18f5);
  --ar-fine-shadow: inset 0 1px 0 #f4f6ff14,inset 0 -1px 0 #0009,0 12px 30px #03050d42;
}
.ar-page {
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
.ar-page ::selection { background: #d3baff; color: #141221; }
/* Replace activity-reputation-bg.webp in public with Prism or Horizon. */
.ar-page .ar-wallpaper {
  position: fixed;
  inset: 0;
  background-attachment: fixed;
  transform: none;
  filter: none;
  animation: none;
  transition: none;
}
.ar-page .ar-wallpaper::after {
  background:
    linear-gradient(90deg,#05081170 0%,#05081125 46%,transparent 73%),
    linear-gradient(180deg,#05081115 0%,transparent 48%,#05081160 88%,#0508119c);
}
.ar-main { gap: clamp(32px,3vw,48px); padding-bottom: 30px; }
.ar-topbar {
  background: linear-gradient(180deg,#161a28ed,#0b0e19e0);
  border-bottom: 1px solid #d7ddff23;
  box-shadow: inset 0 1px 0 #ffffff0a,0 8px 32px #00000029;
  backdrop-filter: blur(26px) saturate(135%);
}
.ar-topbar-inner { gap: clamp(12px,1.4vw,23px); }
.ar-brand img {
  box-shadow: 0 4px 16px #b2b7ff23,inset 0 1px 0 #fff2;
  transition: box-shadow .22s,transform .28s var(--ar-ease);
}
.ar-brand:hover img { transform: translateY(-1px); box-shadow: 0 6px 21px #a6a7ef41; }
.ar-brand-text strong { letter-spacing: -.025em; color: #fbfbff; }
.ar-brand-text span { color: #acb6cd; }
.ar-nav {
  border-radius: 13px;
  border-color: #b8c5ed25;
  background: linear-gradient(180deg,#080a14e8,#111522bb);
  box-shadow: inset 0 2px 6px #0005,inset 0 -1px 0 #ffffff09;
}
.ar-nav a,.ar-nav button {
  position: relative;
  transition: background .22s,color .22s,box-shadow .22s;
}
.ar-nav a[aria-current='location'] {
  background: linear-gradient(180deg,#56587276,#2e354766);
  box-shadow: inset 0 1px 0 #e4e6ff30,inset 0 -1px 0 #0005,0 2px 6px #0005;
  color: #fafaff;
}
.ar-nav a[aria-current='location']::after {
  content: '';
  position: absolute;
  bottom: 1px;
  left: 22%;
  right: 22%;
  height: 1px;
  background: linear-gradient(90deg,transparent,#a4e9e9,#d4bdff,transparent);
}
.ar-back {
  background: linear-gradient(180deg,#333949a3,#151a27e6);
  border-color: #cbd6f33b;
  box-shadow: inset 0 1px 0 #e2e8ff19,0 3px 8px #0004;
}
.ar-back:hover { background: linear-gradient(180deg,#444b61,#232839); }
.ar-intro-copy { max-width: 700px; }
.ar-intro h1 {
  font-size: clamp(43px,5.25vw,82px);
  line-height: 1.015;
  letter-spacing: -.061em;
  font-weight: 730;
  text-shadow: 0 6px 36px #0008;
}
.ar-intro h1 span { padding-bottom: .07em; margin-bottom: -.07em; }
.ar-intro-network {
  color: #e8ebf8;
  font-size: 13px;
  font-weight: 630;
  letter-spacing: .005em;
}
.ar-intro-network img { filter: drop-shadow(0 1px 8px #a8c9f052); }
.ar-intro-copy > p { max-width: 545px; line-height: 1.72; color: #d2d9e8; }
.ar-intro-actions { gap: 12px; margin-top: 29px; }
.ar-intro-actions .ar-btn { min-height: 52px; border-radius: 12px; padding-inline: 23px; }
.ar-campaign {
  padding: 5px 10px;
  margin-left: -10px;
  border-radius: 8px;
  background: #10191c5c;
}
.ar-campaign .ar-status { font-weight: 640; }
.ar-section-head { margin-bottom: 20px; }
.ar-section-head h2 { font-size: clamp(24px,2.25vw,32px); line-height: 1.2; letter-spacing: -.038em; }
.ar-section-head p { color: #c0c8db; font-size: 14px; line-height: 1.6; }

/* Bevelled, light-catching buttons. The brand palette remains the source of
   every protocol's button color and the original computed text contrast. */
.ar-page .ar-btn,
.ar-page .gr-btn,
.ar-dialog .ar-btn,
.gl-root .gl-button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 11px;
  background: linear-gradient(180deg,#3b4156d4 0%,#252a3bdb 49%,#1a1e2ce8 100%);
  border-color: #c8d2f43b;
  box-shadow: inset 0 1px 0 #f0f3ff26,inset 0 -2px 0 #06091163,0 4px 12px #02040b55;
  transition: transform .24s var(--ar-ease,ease),border-color .22s,box-shadow .25s,filter .22s;
}
.ar-page .ar-btn::before,
.ar-page .gr-btn::before,
.ar-dialog .ar-btn::before,
.gl-root .gl-button::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(110deg,transparent 15%,#ffffff0d 34%,#ffffff50 49%,#ffffff0a 59%,transparent 80%);
  transform: translateX(-120%);
  pointer-events: none;
}
.ar-page .ar-tone-button::after { display: none; }
.ar-page .ar-btn:not(:disabled):hover,
.ar-page .gr-btn:not(:disabled):hover,
.ar-dialog .ar-btn:not(:disabled):hover,
.gl-root .gl-button:not(:disabled):hover {
  border-color: #d4d7ff70;
  filter: brightness(1.09);
  box-shadow: inset 0 1px 0 #fff5,inset 0 -2px 0 #080a1550,0 8px 22px #0006;
  transform: translateY(-2px);
}
.ar-page .ar-btn:not(:disabled):is(:hover,:focus-visible)::before,
.ar-page .gr-btn:not(:disabled):is(:hover,:focus-visible)::before,
.ar-dialog .ar-btn:not(:disabled):is(:hover,:focus-visible)::before,
.gl-root .gl-button:not(:disabled):is(:hover,:focus-visible)::before {
  animation: ar-polished-sweep .86s cubic-bezier(.2,.65,.25,1) both;
}
@keyframes ar-polished-sweep {
  from { transform: translateX(-120%); }
  to { transform: translateX(120%); }
}
.ar-page .ar-btn svg,.ar-page .gr-btn svg,.ar-dialog .ar-btn svg {
  flex-shrink: 0;
  transition: translate .25s var(--ar-ease,ease);
}
.ar-page .ar-btn:not(:disabled):hover > svg:last-child,
.ar-page .gr-btn:not(:disabled):hover > svg:last-child { translate: 2px 0; }
.ar-page .ar-btn:not(:disabled):active,
.ar-page .gr-btn:not(:disabled):active,
.ar-dialog .ar-btn:not(:disabled):active,
.gl-root .gl-button:not(:disabled):active {
  transform: translateY(1px) scale(.985);
  box-shadow: inset 0 2px 5px #05061040;
}
.ar-page .ar-btn-gold:not(:disabled),
.ar-page .gr-btn-gold:not(:disabled),
.ar-dialog .ar-btn-gold:not(:disabled) {
  background: linear-gradient(180deg,#fff1ce50,transparent 46%,#86501325),
              linear-gradient(108deg,#ffebb9,#f2c477 47%,#dca354 82%,#f8d8a1);
  color: #271a10 !important;
  border-color: #ffe0aaeb;
  box-shadow: inset 0 1px 0 #fff9,inset 0 -2px 0 #92590d45,0 5px 22px #f4ba6030;
}
.ar-page .ar-btn-purple:not(:disabled),.ar-dialog .ar-btn-purple:not(:disabled),
.ar-page .gr-btn-purple:not(:disabled) {
  background: linear-gradient(180deg,#fff4,transparent 53%,#50397920),
              linear-gradient(110deg,#c8eff8,#c5bfff 55%,#dbb8f5);
  color: #171425 !important;
  border-color: #e4d5ffd9;
  box-shadow: inset 0 1px 0 #fff9,inset 0 -2px 0 #5c39844a,0 5px 20px #c2b9ff24;
}
.ar-page .ar-tone-button:not(:disabled) {
  background: linear-gradient(180deg,#fff3 0%,#fff0 50%,#080b161e 100%),
              linear-gradient(112deg,var(--button-from,var(--tone)),var(--button-to,var(--tone)));
  color: var(--button-ink,#101019) !important;
  border-color: color-mix(in srgb,var(--tone) 65%,#ffffff 35%);
  box-shadow: inset 0 1px 0 #ffffff65,inset 0 -2px 0 #0003,
              0 5px 16px color-mix(in srgb,var(--tone) 20%,transparent);
}
.ar-page .ar-tone-button:not(:disabled):hover {
  box-shadow: inset 0 1px 0 #fff8,0 7px 22px color-mix(in srgb,var(--tone) 25%,#0004);
}
.ar-page .ar-btn:disabled,.ar-dialog .ar-btn:disabled,.ar-page .gr-btn:disabled,
.gl-root .gl-button:disabled {
  filter: none;
  transform: none;
  background: linear-gradient(180deg,#2c303e,#222635);
  color: #b7bfce;
  border-color: #b8c5e727;
  box-shadow: inset 0 1px 0 #ffffff08;
  opacity: .8;
}
.ar-page .ar-tone-button:disabled {
  color: #c4c7d7 !important;
  background: color-mix(in srgb,var(--tone) 8%,#242837);
  border-color: color-mix(in srgb,var(--tone) 22%,#b5c3ee2a);
}
.ar-page .ar-btn-gold:disabled,.ar-page .gr-btn-gold:disabled,.ar-dialog .ar-btn-gold:disabled {
  color: #bdbcc9 !important; background: linear-gradient(180deg,#3a3740,#27252e);
  border-color: #d9c2a52c;
}
.ar-page .gr-claim[data-state=claimed] .gr-btn-gold:disabled {
  color: #b4edc9 !important; background: #143728; border-color: #78ebad35;
}

/* Smoked crystal surfaces, optical light on the upper edge and a subtle
   cursor-responsive reflection. No expensive background blur per card. */
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card) {
  background:
    linear-gradient(138deg,#ffffff0b 0%,transparent 34%,transparent 82%,#ffffff04),
    radial-gradient(ellipse at 92% 0%,color-mix(in srgb,var(--tone) 15%,transparent),transparent 65%),
    linear-gradient(154deg,color-mix(in srgb,var(--tone) 10%,#1a1e2c),#10131fed 57%,#0d101bf5);
  border-color: color-mix(in srgb,var(--tone) 36%,#b9c9ed20);
  box-shadow: var(--ar-fine-shadow);
  border-radius: 19px;
  transition: transform .32s var(--ar-ease),border-color .25s,box-shadow .3s;
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card)::before {
  height: 1px;
  left: 6%;
  right: 6%;
  background: linear-gradient(90deg,transparent,color-mix(in srgb,var(--tone) 70%,#fff),transparent);
  opacity: .8;
  pointer-events: none;
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card)::after {
  z-index: -1;
  inset: 0;
  width: auto;
  height: auto;
  border-radius: inherit;
  background:
    radial-gradient(280px circle at var(--ar-light-x,85%) var(--ar-light-y,0%),
    color-mix(in srgb,var(--tone) 23%,transparent),transparent 72%),
    linear-gradient(125deg,#ffffff06,transparent 38%);
  opacity: .42;
  transform: none;
  transition: opacity .32s;
  pointer-events: none;
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover::after,
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):focus-within::after {
  opacity: 1; transform: none;
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):focus-within {
  border-color: color-mix(in srgb,var(--tone) 67%,#d4e4ff35);
}
.ar-page .ar-partner-card[data-paid='true'] {
  border-color: #78e7ae65;
  box-shadow: var(--ar-fine-shadow),0 0 0 1px #78e7ae13;
}
.ar-page .ar-partner-card[data-paid='true']::before {
  background: linear-gradient(90deg,transparent,#a8ffd2,transparent);
}
.ar-page .ar-card {
  background: var(--ar-glass);
  border-color: #c4cfe42d;
  box-shadow: var(--ar-fine-shadow);
}
.ar-page .ar-card::before {
  left: 7%; right: 7%;
  background: linear-gradient(90deg,transparent,#d9e3ff70,#b3b3fd66,transparent);
}
.ar-page .ar-inset,.ar-dialog .ar-inset {
  background: linear-gradient(155deg,#090c16db,#151a29ad);
  box-shadow: inset 0 1px 5px #0003;
}
.ar-page .ar-icon-box,.ar-page .ar-partner-logo,.ar-page .gr-icon-box {
  background: linear-gradient(145deg,color-mix(in srgb,var(--tone,#b7b0ff) 24%,#222737),
                    color-mix(in srgb,var(--tone,#b7b0ff) 8%,#111520));
  box-shadow: inset 0 1px 0 #fff2,inset 0 -1px 0 #0005,0 5px 13px #0003;
  transition: transform .36s var(--ar-ease),box-shadow .3s;
}
.ar-page .ar-stat-card { gap: 13px; }
.ar-stat-value,.ar-network-card strong,.ar-metric-value {
  font-weight: 740; text-shadow: 0 2px 12px #01020a50;
}
.ar-stat-card p { margin-top: auto; }
.ar-track,.ar-page .gr-track,.gl-root .gl-track {
  background: #05091280;
  box-shadow: inset 0 1px 3px #0008,inset 0 -1px 0 #e3e5ff0a;
  border: 1px solid #c9d0f318;
  height: 8px;
}
.ar-track > span,.ar-page .gr-track > span,.gl-root .gl-track > span {
  position: relative;
  box-shadow: inset 0 1px 0 #fff6,0 0 9px #c5b2ff40;
  transform-origin: left center;
}
.ar-chip,.ar-point-pill,.ar-partner-status,
.ar-page .gr-chip {
  box-shadow: inset 0 1px 0 #e3e8ff0b;
  font-variant-numeric: tabular-nums;
}

/* Genesis remains the original reward component, not a second mint flow. */
.ar-page .gr-genesis {
  background:
    radial-gradient(ellipse at 1% 0%,#c5a26322,transparent 40%),
    radial-gradient(ellipse at 95% 0%,#a7a5ed16,transparent 50%),
    linear-gradient(132deg,#24252feb,#11141ff5 56%,#10141fe8);
  border: 1px solid #e2c9956b;
  border-radius: 23px;
  box-shadow: inset 0 1px 0 #ffe8ad21,0 15px 40px #0008;
}
.ar-page .gr-genesis::before {
  height: 1px;
  background: linear-gradient(90deg,transparent 2%,#8fe9e8,#cfb8fa,#f3d09a,transparent 98%);
}
.ar-page .gr-genesis-art {
  border: 1px solid #ebd6b38c;
  box-shadow: 0 0 0 4px #d6bc8b0d,0 12px 36px #0009,inset 0 1px 0 #fff4;
  border-radius: 16px;
}
.ar-page .gr-genesis-art::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(136deg,#fff1 0%,transparent 29%);
  box-shadow: inset 0 0 0 1px #fff1;
}
.ar-page .gr-genesis-copy h2 {
  color: #fff3e0;
  text-shadow: 0 3px 22px #ddaf6e25;
  letter-spacing: -.045em;
}
.ar-page .gr-genesis-copy h3 { color: #f6d79d; }
.ar-page .gr-genesis-copy > p { color: #d5d9e8; line-height: 1.7; }
.ar-page .gr-claim {
  background: linear-gradient(153deg,#2c2b38b3,#0d101cf5 61%);
  border-color: #e1c59247;
  box-shadow: inset 0 1px 0 #ffedc11a,inset 0 -1px 0 #0009, 0 8px 27px #0004;
}
.ar-page .gr-claim[data-state=eligible] { border-color: #f7cb80a0; box-shadow: 0 0 30px #e6b45d24,inset 0 1px 0 #fff2; }
.ar-page .gr-claim[data-state=claimed] { border-color: #78ebad65; }
.ar-page .gr-claim-facts > div {
  border-color: #d7dcff22;
  background: linear-gradient(150deg,#d2c8e60e,#080d171e);
  box-shadow: inset 0 1px 0 #ffffff08;
}
.ar-page .gr-genesis-bottom {
  border-color: #e8c48332;
  background: linear-gradient(105deg,#090b14b8,#1718247f);
}
.ar-page .gr-ip-note summary > svg { transition: transform .3s var(--ar-ease); }
.ar-page .gr-ip-note details[open] .gr-detail-content { animation: ar-disclose .34s var(--ar-ease) both; }
@keyframes ar-disclose {
  from { opacity: .5; transform: translateY(-4px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Identity, metrics and progress rows: a consistent rhythm and legibility. */
.ar-profile-grid { gap: 18px; }
.ar-identity-panel,.ar-activity-panel { gap: 17px; }
.ar-activity-panel .ar-section-head h2 { font-size: 21px; }
.ar-lifetime {
  background: radial-gradient(ellipse at 4% 0%,#b69cf827,transparent 72%),
              linear-gradient(125deg,#1d2232,#101420de);
  border-color: #c2b9f23e;
  box-shadow: inset 0 1px 0 #f3edff12,0 6px 15px #0003;
}
.ar-ring { filter: drop-shadow(0 2px 7px #b4a1f42c); }
.ar-ring-inner { background: radial-gradient(ellipse at 30% 10%,#262c42,#10131e 72%); }
.ar-metric {
  background: linear-gradient(150deg,#8c9cc811,#070a126b);
  border-color: #c4cce521;
  box-shadow: inset 0 1px 0 #ffffff08;
}
.ar-breakdown { gap: 0; justify-content: space-between; }
.ar-activity-row {
  padding-block: 9px;
  border-bottom: 1px solid #b0bcda13;
  border-radius: 5px;
  transition: background .2s;
}
.ar-activity-row:last-child { border-bottom-color: transparent; }
.ar-activity-row:hover { background: #c7d0f509; }
.ar-row-title strong { font-size: 13px; }
.ar-breakdown-total { padding-top: 15px; }
.ar-notice { box-shadow: inset 0 1px 0 #fff1,0 5px 16px #0003; }

/* Directory — consistent card baselines, per-protocol colors and clear filters. */
.ar-partner-toolbar {
  background: linear-gradient(148deg,#252c3bc9,#101522ed 68%);
  border-color: #c2cde43b;
  box-shadow: var(--ar-fine-shadow);
  border-radius: 15px;
}
.ar-search,.ar-sort select,.ar-filter {
  background: linear-gradient(175deg,#0b0f1b,#151a28);
  border-color: #bbc8ef32;
  box-shadow: inset 0 2px 4px #0004;
}
.ar-filter button[aria-pressed='true'] {
  background: linear-gradient(180deg,#595a7988,#393d596e);
  color: #fff;
  box-shadow: inset 0 1px 0 #e9e5ff31,0 2px 6px #0004;
}
.ar-partner-name h3 { font-weight: 720; font-size: 15px; }
.ar-partner-name a { color: #bec7dc; }
.ar-partner-details { border-color: #c4cde320; }
.ar-partner-details dd { font-weight: 650; }
.ar-partner-card-foot p { color: #aeb9d0; }
.ar-partner-status-row { flex-wrap: wrap; }
.ar-page .ar-partner-card {
  min-height: 290px;
  gap: 13px;
}
.ar-partner-status[data-state='ready'],.ar-partner-status[data-state='paid'] { color: #9af4c5; }

/* Compact footer. No new links or Back to top control. */
.ar-footer {
  padding: 13px 18px;
  border-radius: 13px;
  background: linear-gradient(145deg,#222737e6,#11151fe8 73%);
  border-color: #bfcbec2c;
  box-shadow: inset 0 1px 0 #ffffff0c,0 8px 22px #0003;
}
.ar-footer-link:hover { text-decoration: underline; text-underline-offset: 4px; }

/* Leaderboard and transaction dialogs retain their own content and state. */
.gl-root .gl-overview,.gl-root .gl-table-shell {
  border-color: #bcc9e63c;
  box-shadow: inset 0 1px 0 #ffffff12,0 6px 20px #0003;
}
.gl-root .gl-header {
  background: radial-gradient(ellipse at 95% 0%,#b7b2e92b,transparent 65%),
              linear-gradient(140deg,#252d40,#101421);
}
.gl-root .gl-search { border-color: #bfc9ea43; box-shadow: inset 0 1px 4px #0005; }
.gl-root .gl-table thead th { background: #232a3d; letter-spacing: .025em; }
.gl-root .gl-table tbody tr td { transition: background .18s; }
.ar-dialog .ar-table-wrap { box-shadow: inset 0 1px 0 #fff1; }

/* Entrance is initiated only on intersection. No layout is pre-hidden and no
   ongoing scene animation runs. Each visible row gets a brief one-time sweep. */
.ar-page .ar-reveal,.ar-page .gr-reveal { animation: none; }
.ar-page .ar-motion-entry {
  animation: ar-v10-enter .54s var(--ar-ease) var(--ar-entry-delay,0ms) backwards;
}
.ar-page .ar-motion-entry :is(.ar-track,.gr-track) > span {
  animation: ar-v10-meter .54s var(--ar-ease) var(--ar-entry-delay,0ms) backwards;
}
@keyframes ar-v10-enter {
  from { opacity: .48; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes ar-v10-meter { from { transform: scaleX(.04); } to { transform: scaleX(1); } }
@media (hover:hover) and (pointer:fine) {
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover {
    transform: translateY(-3px);
    border-color: color-mix(in srgb,var(--tone) 64%,#d1d6ee40);
    box-shadow: inset 0 1px 0 #fff3,0 14px 34px #0009,
      0 0 20px color-mix(in srgb,var(--tone) 11%,transparent);
  }
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover :is(.ar-icon-box,.ar-partner-logo) {
    transform: translateY(-2px) scale(1.035);
    box-shadow: inset 0 1px 0 #fff3,0 6px 17px color-mix(in srgb,var(--tone) 22%,#0003);
  }
}
@media (max-width:1120px) {
  .ar-topbar-inner { gap: 10px 15px; }
}
@media (max-width:990px) {
  .ar-intro h1 { font-size: clamp(44px,6.6vw,65px); }
  .ar-main { gap: 34px; }
  .ar-page .ar-wallpaper::after {
    background: linear-gradient(90deg,#060914a6,#06091438 70%),linear-gradient(180deg,#06091420,transparent 45%,#060914a8);
  }
}
@media (max-width:650px) {
  .ar-main { gap: 28px; }
  .ar-intro h1 { font-size: clamp(38px,9.3vw,59px); }
  .ar-intro-copy > p { font-size: 15px; line-height: 1.6; }
  .ar-intro-actions { margin-top: 22px; gap: 8px; }
  .ar-intro-actions .ar-btn { min-height: 44px; padding-inline: 13px; font-size: 12px !important; }
  .ar-section-head { margin-bottom: 15px; }
  .ar-section-head p { font-size: 13px; }
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card) { border-radius: 15px; }
  .ar-page .ar-partner-card { min-height: 278px; }
  .ar-partner-toolbar { padding: 10px; }
  .ar-partner-status-row { gap: 6px; }
  .ar-activity-row { padding-block: 8px; }
  .ar-identity-panel,.ar-activity-panel { gap: 15px; }
  .ar-footer { padding: 12px 14px; }
  .ar-page .ar-wallpaper::after { background: linear-gradient(90deg,#050811b3,#05081158),linear-gradient(180deg,#05081133,transparent 55%,#050811b0); }
}
@media (max-width:370px) {
  .ar-intro-actions .ar-btn { padding-inline: 10px; }
  .ar-intro h1 { font-size: clamp(32px,10.3vw,38px); }
}
@media (hover:none) {
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover { transform: none; }
  .ar-page :is(.ar-btn,.gr-btn):hover { transform: none; }
}
@media (prefers-reduced-motion:reduce) {
  .ar-page *, .ar-page *::before, .ar-page *::after,
  .ar-dialog *, .ar-dialog *::before, .ar-dialog *::after,
  .gl-root *, .gl-root *::before, .gl-root *::after {
    animation-duration: .01ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
    scroll-behavior: auto !important;
  }
  .ar-page .ar-motion-entry { animation: none !important; }
}

/* V11 — Signature Edition.
 * Refines the V10 design without changing its information architecture,
 * protocol palettes, transaction callbacks, or on-chain data.
 * The wallpaper is still a single fixed, unanimated viewport layer.
 */
.ar-page,.ar-dialog {
  --ar-text: #f7f8fc;
  --ar-muted: #c5cddd;
  --ar-dim: #aab4ca;
  --ar-line: #b7c3e62c;
  --ar-signature-glass: linear-gradient(150deg,#242a3af7 0%,#141925f5 49%,#10141ff8 100%);
  --ar-signature-edge: #d3ddff3b;
  --ar-signature-shadow: 0 16px 38px #02040b55,0 2px 6px #0005,inset 0 1px 0 #f4f6ff19,inset 0 -1px 0 #0508128c;
  --ar-ease: cubic-bezier(.22,.74,.24,1);
}
.ar-page .ar-wallpaper {
  position: fixed;
  inset: 0;
  background-attachment: fixed;
  background-size: cover;
  background-position: center center;
  animation: none;
  transition: none;
  filter: none;
  transform: none;
}
.ar-page .ar-wallpaper::after {
  /* Protect the content on the left; don't darken the actual hero subject. */
  background:
    linear-gradient(90deg,#03060d63 0%,#03060d35 38%,#03060d05 62%,transparent 84%),
    linear-gradient(180deg,#0508111a 0%,transparent 43%,#0508112e 67%,#050811b3 100%);
}
.ar-main { gap: clamp(32px,3vw,48px); padding-bottom: 30px; }
/* A precise, readable header at comfortable pointer target sizes. */
.ar-topbar {
  background: linear-gradient(180deg,#1b2030f2,#0e121ddd);
  border-bottom-color: #c9d5fa31;
  box-shadow: inset 0 1px 0 #ffffff0f,0 7px 25px #00000035;
}
.ar-topbar-inner { min-height: 78px; gap: clamp(12px,1.3vw,22px); }
.ar-brand-text strong { font-size: 15px; font-weight: 720; letter-spacing: -.025em; }
.ar-brand-text span { font-size: 11.5px; color: #b8c2d7; }
.ar-back { min-height: 40px; padding: 9px 13px; font-size: 12.5px !important; }
.ar-nav {
  padding: 4px;
  border-radius: 14px;
  border-color: #cfdbfc2d;
  background: linear-gradient(175deg,#0b0f19ef,#141a29db);
  box-shadow: inset 0 1px 5px #0007,inset 0 -1px 0 #f0f3ff0b;
}
.ar-nav a,.ar-nav button {
  min-height: 37px;
  padding: 9px 13px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 630;
  letter-spacing: -.015em;
  color: #bdc5d9;
}
.ar-nav a:hover,.ar-nav button:hover { color: #fff; background: #e4e6ff10; }
.ar-nav a[aria-current='location'] {
  color: #fff;
  background: linear-gradient(174deg,#777c994a,#383f575e);
  box-shadow: inset 0 1px 0 #dce5ff3b,inset 0 -1px 0 #0b0d1a70,0 3px 8px #0007;
}
.ar-nav a[aria-current='location']::after {
  height: 2px; left: 18%; right: 18%; bottom: 1px; border-radius: 99px;
  background: linear-gradient(90deg,transparent,#99e8e7 36%,#cab7ff 62%,transparent);
  box-shadow: 0 0 7px #c5bfff55;
  animation: ar-signature-nav .24s var(--ar-ease) both;
}
@keyframes ar-signature-nav { from { transform: scaleX(.35); opacity: .35; } to { transform: scaleX(1); opacity: 1; } }
.ar-toolbar .ar-btn { min-height: 43px; padding-inline: 14px; }
.ar-brand img { border-color: #bac9ee59; box-shadow: 0 3px 10px #0008,0 0 18px #b3a5ff20; }

/* Keep the existing headline, but align the copy and give the artwork room. */
.ar-intro-copy { max-width: 700px; }
.ar-intro-network { margin-bottom: 22px; color: #eef0fb; }
.ar-intro-network .ar-separator { background: #abb9d84a; }
.ar-intro h1 { line-height: 1.012; letter-spacing: -.061em; }
.ar-intro-copy > p {
  max-width: 557px;
  font-size: clamp(15px,1.25vw,18px);
  line-height: 1.71;
  color: #dbe0ef;
  text-shadow: 0 2px 14px #0009;
}
.ar-intro-actions { gap: 12px; align-items: stretch; }
.ar-intro-actions .ar-btn {
  min-height: 52px;
  padding: 13px 22px;
  border-radius: 12px;
  font-size: 13.5px !important;
}
.ar-intro-actions .ar-btn-gold { min-width: 190px; }
.ar-intro-actions .ar-btn:not(.ar-btn-gold) {
  min-width: 159px;
  background: linear-gradient(165deg,#343b507e,#161b29bf);
}
.ar-campaign { margin-top: 15px; background: #0c151b68; }
.ar-campaign .ar-status { font-size: 12px; }
@media (min-width: 1121px) {
  .ar-intro { min-height: clamp(440px,29.3vw,566px); padding-block: 35px 25px; }
}
/* Subtle sequential entry for hero details, without any artwork animation. */
.ar-intro-copy.ar-motion-entry > :is(.ar-intro-network,h1,p,.ar-intro-actions,.ar-campaign) {
  animation: ar-signature-copy .34s var(--ar-ease) backwards;
}
.ar-intro-copy.ar-motion-entry > h1 { animation-delay: 30ms; }
.ar-intro-copy.ar-motion-entry > p { animation-delay: 66ms; }
.ar-intro-copy.ar-motion-entry > .ar-intro-actions { animation-delay: 98ms; }
.ar-intro-copy.ar-motion-entry > .ar-campaign { animation-delay: 128ms; }
@keyframes ar-signature-copy { from { opacity: .62; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

/* Polished titanium button rims. Avoid recoloring partner actions. */
.ar-page :is(.ar-btn,.gr-btn),.ar-dialog .ar-btn,.gl-root .gl-button {
  border-radius: 12px;
  box-shadow: inset 0 1px 0 #f0f3ff32,inset 0 -2px 0 #0609117a,0 4px 11px #02040b65;
  transition: transform .23s var(--ar-ease,ease),border-color .22s,box-shadow .25s,filter .22s;
}
.ar-page .ar-btn-gold:not(:disabled),.ar-page .gr-btn-gold:not(:disabled),.ar-dialog .ar-btn-gold:not(:disabled) {
  background:
    linear-gradient(180deg,#fff5da71 0%,#fff5d329 21%,transparent 52%,#66401332 100%),
    linear-gradient(104deg,#fff1ce,#f3cc86 42%,#dba04e 78%,#f8dba9);
  border-color: #ffe8bde6;
  color: #291a0c !important;
  box-shadow: inset 0 1px 0 #fff9,inset 0 -2px 0 #92590d45,0 5px 16px #f4ba6030;
}
.ar-page .ar-tone-button:not(:disabled) {
  background:
    linear-gradient(180deg,#ffffff43 0%,#fff0 44%,#080b1620 100%),
    linear-gradient(112deg,var(--button-from,var(--tone)),var(--button-to,var(--tone)));
  color: var(--button-ink,#101019) !important;
  box-shadow: inset 0 1px 0 #ffffff7a,inset 0 -2px 0 #0003,
    0 5px 16px color-mix(in srgb,var(--tone) 23%,transparent);
}
.ar-page .ar-btn:not(:disabled):hover,.ar-page .gr-btn:not(:disabled):hover,.ar-dialog .ar-btn:not(:disabled):hover,.gl-root .gl-button:not(:disabled):hover {
  transform: translateY(-2px);
  box-shadow: inset 0 1px 0 #fff6,inset 0 -2px 0 #080a1550,0 8px 20px #0007;
}
.ar-page .ar-tone-button:not(:disabled):hover {
  box-shadow: inset 0 1px 0 #fff9,0 7px 22px color-mix(in srgb,var(--tone) 26%,#0005);
}
.ar-page :is(.ar-btn,.gr-btn):not(:disabled):hover > svg:last-child,
.ar-dialog .ar-btn:not(:disabled):hover > svg:last-child {
  translate: 3px 0;
}
.ar-page :is(.ar-btn,.gr-btn):not(:disabled):active,.ar-dialog .ar-btn:not(:disabled):active {
  transform: translateY(1px) scale(.985);
  box-shadow: inset 0 2px 5px #05061050;
}
.ar-page :is(.ar-btn,.gr-btn):disabled,.ar-dialog .ar-btn:disabled,.gl-root .gl-button:disabled {
  transform: none;
  box-shadow: inset 0 1px 0 #ffffff09;
}
/* Strong focus indicator (not only color) for keyboard controls. */
.ar-page :is(a,button,input,select,summary):focus-visible,.ar-dialog :is(a,button,input,select):focus-visible,.gl-root :is(a,button,input):focus-visible {
  outline: 2px solid #c9eeff;
  outline-offset: 3px;
}

/* Metric tiles: aligned baselines, clear labels and polished optical bevel.
   Every card still uses its existing protocol-specific --tone palette. */
.ar-stat-grid,.ar-action-grid,.ar-network-grid { gap: 16px; }
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card) {
  background:
    linear-gradient(143deg,#f3f5ff0e 0%,#e7eaff03 31%,transparent 49%,#ffffff04 100%),
    radial-gradient(ellipse at 86% 0%,color-mix(in srgb,var(--tone) 15%,transparent),transparent 72%),
    linear-gradient(151deg,color-mix(in srgb,var(--tone) 11%,#1d2434) 0%,#121723f7 59%,#0d111bf7 100%);
  border-color: color-mix(in srgb,var(--tone) 33%,#c9d8f52e);
  box-shadow: var(--ar-signature-shadow);
  border-radius: 20px;
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card)::before {
  left: 7%; right: 7%; height: 1px; opacity: .92;
  background: linear-gradient(90deg,transparent,color-mix(in srgb,var(--tone) 65%,#f7f7ff),transparent);
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card)::after {
  background:
    radial-gradient(260px circle at var(--ar-light-x,85%) var(--ar-light-y,0%),
    color-mix(in srgb,var(--tone) 22%,transparent),transparent 72%),
    linear-gradient(127deg,#f6f7ff0b 0%,transparent 38%);
  opacity: .38;
  transform: none;
}
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover::after,
.ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):focus-within::after { opacity: 1; }
.ar-page .ar-stat-card {
  min-height: 164px;
  padding: 20px;
  gap: 12px;
}
.ar-stat-top { gap: 10px; }
.ar-stat-label { font-size: 13px; font-weight: 630; color: #d1d8e8; }
.ar-stat-value {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px;
  font-size: clamp(24px,2.4vw,36px);
  letter-spacing: -.048em;
  color: #fff;
  line-height: 1.12;
  min-width: 0;
}
.ar-stat-value > .ar-stat-primary {
  display: inline-block;
  max-width: 100%;
  margin: 0;
  font: inherit;
  color: inherit;
  letter-spacing: inherit;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
  animation: ar-signature-value .38s var(--ar-ease) both;
}
.ar-stat-value > .ar-stat-suffix { margin: 0; font-size: .54em; color: var(--tone-light); }
@keyframes ar-signature-value {
  from { opacity: .62; transform: translateY(5px); }
  to { opacity: 1; transform: translateY(0); }
}
.ar-page .ar-stat-card p {
  margin-top: auto;
  font-size: 12.5px;
  line-height: 1.5;
  color: #bec8db;
  min-height: 18px;
}
.ar-stat-card[data-metric-state='loading'] .ar-stat-description,
.ar-stat-card[data-metric-state='unavailable'] .ar-stat-description,
.ar-stat-card[data-metric-state='network'] .ar-stat-description {
  display: flex;
  gap: 7px;
  align-items: center;
}
.ar-stat-card[data-metric-state='loading'] .ar-stat-description { color: #c5bdf9; }
.ar-stat-card[data-metric-state='unavailable'] .ar-stat-description,
.ar-stat-card[data-metric-state='network'] .ar-stat-description { color: #f1ce96; }
.ar-stat-card:is([data-metric-state='loading'],[data-metric-state='unavailable'],[data-metric-state='network']) .ar-stat-description::before {
  content: '';
  display: block;
  width: 7px; height: 7px; flex: 0 0 7px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 8px currentColor;
}
.ar-stat-card[data-metric-state='loading'] .ar-stat-description::before {
  animation: ar-signature-status 1.85s ease-in-out infinite;
}
@keyframes ar-signature-status { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
.ar-page .ar-partner-card[data-paid='true'] {
  border-color: #78e7ae65;
  box-shadow: var(--ar-signature-shadow),0 0 0 1px #78e7ae13;
}
.ar-page .ar-partner-card[data-paid='true']::before { background: linear-gradient(90deg,transparent,#a8ffd2,transparent); }
.ar-page .ar-icon-box,.ar-page .ar-partner-logo,.ar-page .gr-icon-box {
  box-shadow: inset 0 1px 0 #fff3,inset 0 -1px 0 #080b165e,0 4px 12px #0005;
  transition: transform .3s var(--ar-ease),box-shadow .3s;
}
.ar-section-head { margin-bottom: 21px; }
.ar-section-head h2 { font-size: clamp(24px,2.15vw,32px); line-height: 1.2; letter-spacing: -.038em; }
.ar-section-head p { font-size: 14px; color: #c6cede; line-height: 1.63; }
.ar-action-title h3 { font-weight: 720; letter-spacing: -.026em; }
.ar-action-title p,.ar-action-fee { color: #bcc7d9; }
.ar-action-fee strong { color: #eef1fa; }

/* Genesis, lifetime and network panels keep the same contents and grid. */
.ar-page .ar-card {
  background: var(--ar-signature-glass);
  border-color: var(--ar-signature-edge);
  box-shadow: var(--ar-signature-shadow);
}
.ar-page .gr-genesis {
  background:
    radial-gradient(ellipse at 0% 0%,#d1ab6b23,transparent 42%),
    radial-gradient(ellipse at 100% 0%,#aaa8ed18,transparent 61%),
    linear-gradient(145deg,#272b38f7,#121722f8 60%,#0d111cf7);
  border-color: #e9c99063;
  box-shadow: 0 16px 38px #03040c6b,inset 0 1px 0 #ffe2aa24;
}
.ar-page .gr-genesis::before {
  background: linear-gradient(90deg,transparent 1%,#86e7e6,#bfb7ff,#f7d8a6,transparent 99%);
}
.ar-page .gr-genesis-art {
  box-shadow: 0 0 0 4px #ddc69b10,0 14px 36px #0009,inset 0 1px 0 #fff3;
}
.ar-page .gr-claim {
  background: linear-gradient(150deg,#282c3a,#10151fed 61%);
  border-color: #e9d1a34b;
  box-shadow: inset 0 1px 0 #ffedc119,0 8px 22px #0005;
}
.ar-page .gr-claim[data-state='eligible'] { border-color: #f7cb80a0; box-shadow: 0 0 26px #e6b45d24,inset 0 1px 0 #fff2; }
.ar-page .gr-claim[data-state='claimed'] { border-color: #78ebad65; }
.ar-page .gr-genesis-bottom { background: linear-gradient(103deg,#080b14bb,#1d22317f); }
.ar-page .gr-genesis-copy > p,.ar-page .gr-ip-note p { color: #c7d0e0; }
.ar-page .gr-track,.ar-track,.gl-root .gl-track {
  box-shadow: inset 0 1px 4px #000b,inset 0 -1px 0 #dde6ff12;
  border-color: #c7d2ef24;
}
.ar-track > span,.ar-page .gr-track > span,.gl-root .gl-track > span {
  box-shadow: inset 0 1px 0 #fff7,0 0 10px #c5b2ff37;
}
.ar-activity-row { padding-block: 10px; border-color: #b0bcda14; }
.ar-row-title strong { color: #eef2fa; }
.ar-row-title small,.ar-row-progress > span { color: #b1bed5; }
.ar-lifetime { border-color: #c7c7f943; box-shadow: inset 0 1px 0 #ffffff17,0 8px 19px #0004; }
.ar-metric-label,.ar-network-card .ar-metric-label { color: #c2cede; }
.ar-metric { box-shadow: inset 0 1px 0 #ffffff0f; }
.ar-partner-toolbar {
  background: linear-gradient(151deg,#293142f5,#131a28ee 65%);
  box-shadow: var(--ar-signature-shadow);
}
.ar-partner-card-foot .ar-btn { min-height: 45px; }
.ar-partner-name h3 { font-size: 15.5px; line-height: 1.3; }
.ar-partner-name a { color: #c0cadf; }
.ar-partner-details dt { color: #b9c3d6; }
.ar-partner-card-foot p { color: #b2bfd5; }
.ar-filter button[aria-pressed='true'] {
  box-shadow: inset 0 1px 0 #edef9d29,0 3px 7px #0005;
  background: linear-gradient(170deg,#636c8c88,#343c547a);
}
.ar-filter button { min-height: 35px; }
.ar-sort select { min-height: 44px; }
.ar-search { min-height: 44px; }
.ar-footer {
  border-radius: 13px; border-color: #c4cfec35;
  padding: 12px 17px;
  background: linear-gradient(145deg,#232a3bf0,#111622ef 74%);
}
.ar-footer::before { opacity: .85; }
.gl-root .gl-header { background: radial-gradient(ellipse at 94% 0%,#bcc7f92b,transparent 63%),linear-gradient(140deg,#293146,#111522); }
.gl-root .gl-overview,.gl-root .gl-table-shell { border-color: #b9cbe63e; }

/* Scale only interactive surfaces, never the fixed background. */
@media (hover:hover) and (pointer:fine) {
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover {
    transform: translateY(-3px);
    border-color: color-mix(in srgb,var(--tone) 61%,#dbe5ff3c);
    box-shadow: 0 16px 38px #0009,inset 0 1px 0 #ffffff2a,
      0 0 17px color-mix(in srgb,var(--tone) 11%,transparent);
  }
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover :is(.ar-icon-box,.ar-partner-logo) {
    transform: translateY(-2px) scale(1.035);
  }
}
/* Responsive proportions, with no horizontal scrolling in the navigation. */
@media (max-width: 1240px) {
  .ar-topbar-inner { flex-wrap: wrap; padding-block: 10px; gap: 10px 15px; }
  .ar-nav { order: 3; width: 100%; justify-content: space-between; }
  .ar-nav a,.ar-nav button { flex: 1; justify-content: center; padding-inline: 9px; }
  .ar-main section[id],.ar-main div[id] { scroll-margin-top: 146px; }
}
@media (max-width: 990px) {
  .ar-main { gap: 34px; }
  .ar-page .ar-wallpaper { background-position: 63% center; }
  .ar-page .ar-wallpaper::after {
    background: linear-gradient(90deg,#050811ae,#05081132 70%),linear-gradient(180deg,#05081115,transparent 45%,#050811bd);
  }
  .ar-stat-grid,.ar-action-grid,.ar-network-grid { gap: 13px; }
  .ar-page .ar-stat-card { padding: 18px; min-height: 155px; }
  .ar-intro-actions .ar-btn { padding-inline: 17px; }
  .ar-intro-actions .ar-btn-gold,.ar-intro-actions .ar-btn:not(.ar-btn-gold) { min-width: 0; }
}
@media (max-width:650px) {
  .ar-main { gap: 28px; }
  .ar-topbar-inner { min-height: 0; gap: 9px; }
  .ar-brand-text strong { font-size: 13px; }
  .ar-brand-text span { font-size: 10px; }
  .ar-back { min-height: 34px; padding: 7px 9px; font-size: 11px !important; }
  .ar-toolbar .ar-btn { min-height: 36px; padding-inline: 7px; font-size: 11px !important; }
  .ar-nav a,.ar-nav button { font-size: 11px; min-width: 0; min-height: 34px; padding: 7px 3px; gap: 4px; }
  .ar-main section[id],.ar-main div[id] { scroll-margin-top: 122px; }
  .ar-intro { padding-top: 28px; }
  .ar-intro-network { margin-bottom: 16px; }
  .ar-intro-copy > p { font-size: 15px; line-height: 1.6; }
  .ar-intro-actions .ar-btn { min-height: 44px; padding-inline: 13px; font-size: 12px !important; }
  .ar-intro-actions { gap: 8px; }
  .ar-page .ar-wallpaper { background-position: 70% center; }
  .ar-page .ar-wallpaper::after { background: linear-gradient(90deg,#050811d0,#05081165),linear-gradient(180deg,#05081126,transparent 50%,#050811b9); }
  .ar-stat-grid,.ar-action-grid,.ar-network-grid { gap: 10px; }
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card) { border-radius: 15px; }
  .ar-page .ar-stat-card { padding: 13px; min-height: 142px; gap: 10px; }
  .ar-stat-top { gap: 6px; }
  .ar-stat-label { font-size: 11.5px; }
  .ar-stat-value { font-size: clamp(21px,5.6vw,29px); }
  .ar-page .ar-stat-card p { font-size: 11.5px; }
  .ar-stat-card[data-metric-state='unavailable'] .ar-stat-description { gap: 5px; }
  .ar-section-head { margin-bottom: 15px; }
  .ar-section-head p { font-size: 13px; }
  .ar-partner-name h3 { font-size: 15px; }
  .ar-footer { padding: 11px 14px; }
}
@media (max-width:370px) {
  .ar-brand-text strong { font-size: 11px; }
  .ar-back { min-height: 33px; padding-inline: 6px; }
  .ar-toolbar .ar-btn { padding-inline: 6px; font-size: 10px !important; }
  .ar-page .ar-stat-card { padding: 11px; }
  .ar-stat-value { font-size: clamp(19px,5.4vw,25px); }
  .ar-intro-actions .ar-btn { padding-inline: 10px; }
}
@media (hover:none) {
  .ar-page :is(.ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card):hover,
  .ar-page :is(.ar-btn,.gr-btn):hover { transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .ar-page *, .ar-page *::before,.ar-page *::after,
  .ar-dialog *, .ar-dialog *::before,.ar-dialog *::after,
  .gl-root *, .gl-root *::before,.gl-root *::after {
    animation-duration: .01ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
    scroll-behavior: auto !important;
  }
  .ar-page .ar-stat-primary,.ar-page .ar-motion-entry { animation: none !important; }
}


/* V12 — targeted Signature Edition refinements. Wallpaper and existing cards unchanged. */
.ar-page .ar-network-warning {
  position: relative;
  margin-top: 14px;
  margin-bottom: calc(-1 * clamp(16px,2.1vw,32px));
  min-height: 65px;
  padding: 12px 16px;
  gap: 12px;
  border: 1px solid #e8bc7259;
  border-radius: 14px;
  background: linear-gradient(110deg,#352b22f5 0%,#201c23f5 56%,#191b29f5 100%);
  box-shadow: inset 0 1px 0 #f7d99a22,0 8px 26px #0005;
  animation: ar-network-notice-in .34s cubic-bezier(.22,.74,.24,1) both;
}
.ar-page .ar-network-warning-icon,
.ar-page .ar-fee-icon {
  flex: 0 0 38px;
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: 11px;
}
.ar-page .ar-network-warning-icon {
  color: #ffda95;
  background: #e8bc7215;
  border: 1px solid #e8bc7240;
  box-shadow: inset 0 1px 0 #fff1;
}
.ar-page .ar-network-warning > div { min-width: 0; }
.ar-page .ar-network-warning strong { display: block; color: #ffe7b9; font-size: 13px; }
.ar-page .ar-network-warning p { font-size: 12px; line-height: 1.5; }
.ar-page .ar-network-warning .ar-btn { flex-shrink: 0; min-height: 38px; }
@keyframes ar-network-notice-in {
  from { opacity: 0; transform: translateY(-5px); }
  to { opacity: 1; transform: translateY(0); }
}
.ar-page .ar-fee-disclosure {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 12px 16px;
  border: 1px solid #b9c9ee27;
  border-radius: 13px;
  background: linear-gradient(110deg,#24283ac9,#151925eb 70%,#111722e8);
  box-shadow: inset 0 1px 0 #e3eaff10,0 5px 16px #02040b38;
}
.ar-page .ar-fee-icon {
  color: #c7b9f4;
  background: linear-gradient(145deg,#b4a0f41a,#888eb310);
  border: 1px solid #bbabf33a;
}
.ar-page .ar-fee-copy { min-width: 0; }
.ar-page .ar-fee-copy strong {
  display: block;
  color: #e6e9f4;
  font-size: 12px;
  font-weight: 690;
  line-height: 1.4;
  margin-bottom: 3px;
}
.ar-page .ar-fee-copy p { margin: 0; color: #b7c1d5; font-size: 11.5px; line-height: 1.55; }
@media (max-width: 600px) {
  .ar-page .ar-network-warning { margin-top: 10px; margin-bottom: -14px; padding: 12px; }
  .ar-page .ar-network-warning > div { flex: 1 1 0; }
  .ar-page .ar-network-warning .ar-btn { flex-basis: 100%; }
  .ar-page .ar-fee-disclosure { align-items: flex-start; padding: 12px; gap: 10px; }
  .ar-page .ar-fee-icon { flex-basis: 34px; width: 34px; height: 34px; }
}
@media (prefers-reduced-motion: reduce) { .ar-page .ar-network-warning { animation: none !important; } }

`;

// One delegated pointer listener and viewport observer, with no render loop.
// The wallpaper is deliberately excluded. UI remains visible without JS.
function mountDashboardMotion(root: HTMLElement): () => void {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return () => {};
  }

  const reflectionSelector = ".ar-stat-card,.ar-action,.ar-network-card,.ar-partner-card";
  const entrySelector = [
    ".ar-intro-copy",
    reflectionSelector,
    ".gr-genesis",
    ".ar-identity-panel",
    ".ar-activity-panel",
    ".ar-partner-toolbar",
    ".ar-main > section > .ar-section-head",
    ".ar-footer",
  ].join(",");
  const seen = new WeakSet<Element>();
  const animated = new Set<HTMLElement>();
  let observer: IntersectionObserver | undefined;
  let mutationObserver: MutationObserver | undefined;
  let frame = 0;
  let hovered: HTMLElement | null = null;
  let point: { x: number; y: number } | null = null;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  function clearReflection() {
    hovered?.style.removeProperty("--ar-light-x");
    hovered?.style.removeProperty("--ar-light-y");
    hovered = null;
    point = null;
  }

  function paintReflection() {
    frame = 0;
    if (!hovered?.isConnected || !point || !finePointer.matches) {
      clearReflection();
      return;
    }
    const rect = hovered.getBoundingClientRect();
    hovered.style.setProperty("--ar-light-x", Math.round(point.x - rect.left) + "px");
    hovered.style.setProperty("--ar-light-y", Math.round(point.y - rect.top) + "px");
  }

  function onPointerMove(event: PointerEvent) {
    if (!finePointer.matches || event.pointerType !== "mouse") return;
    const target = event.target instanceof Element
      ? event.target.closest<HTMLElement>(reflectionSelector)
      : null;
    if (!target || !root.contains(target)) {
      clearReflection();
      return;
    }
    if (hovered !== target) {
      clearReflection();
      hovered = target;
    }
    point = { x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(paintReflection);
  }

  function onPointerLeave() {
    clearReflection();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function onAnimationEnd(event: AnimationEvent) {
    const target = event.target;
    if (event.animationName !== "ar-v10-enter" || !(target instanceof HTMLElement)) return;
    target.classList.remove("ar-motion-entry");
    target.style.removeProperty("--ar-entry-delay");
    animated.delete(target);
  }

  function observeNewEntries(host: Element) {
    if (!observer) return;
    const candidates = [
      ...(host.matches(entrySelector) ? [host] : []),
      ...Array.from(host.querySelectorAll(entrySelector)),
    ];
    for (const candidate of candidates) {
      if (!seen.has(candidate)) observer.observe(candidate);
    }
  }

  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(entries => {
      // Stagger only items entering together, never the entire directory.
      let stagger = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting || seen.has(entry.target)) continue;
        seen.add(entry.target);
        observer?.unobserve(entry.target);
        if (!(entry.target instanceof HTMLElement)) continue;
        entry.target.style.setProperty("--ar-entry-delay", Math.min(stagger * 38, 190) + "ms");
        entry.target.classList.add("ar-motion-entry");
        animated.add(entry.target);
        stagger++;
      }
    }, { threshold: 0.06, rootMargin: "0px 0px -14px 0px" });
    observeNewEntries(root);
    // Filter/search can mount new protocol cards. Re-observe only added nodes.
    if ("MutationObserver" in window) {
      mutationObserver = new MutationObserver(records => {
        for (const record of records) {
          record.addedNodes.forEach(node => {
            if (node instanceof Element) observeNewEntries(node);
          });
        }
        // Removed cards should not be retained by the motion bookkeeping.
        for (const node of animated) {
          if (!node.isConnected) animated.delete(node);
        }
      });
      mutationObserver.observe(root, { childList: true, subtree: true });
    }
  }

  root.addEventListener("pointermove", onPointerMove, { passive: true });
  root.addEventListener("pointerleave", onPointerLeave, { passive: true });
  root.addEventListener("animationend", onAnimationEnd);

  return () => {
    observer?.disconnect();
    mutationObserver?.disconnect();
    onPointerLeave();
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("pointerleave", onPointerLeave);
    root.removeEventListener("animationend", onAnimationEnd);
    for (const node of animated) {
      node.classList.remove("ar-motion-entry");
      node.style.removeProperty("--ar-entry-delay");
    }
    animated.clear();
  };
}

function Meter({ value, label, tone }: { value: number; label: string; tone?: string }) {
  const progress = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return <div className="ar-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
    <span style={{ width: progress + "%", ...(tone ? { background: tone } : {}) }} />
  </div>;
}

function WalletControls() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        if (!mounted) return <button type="button" className="ar-btn" disabled>Loading wallet…</button>;
        if (!account || !chain) return (
          <button type="button" className="ar-btn ar-btn-purple" onClick={openConnectModal}><FiCreditCard size={16}/> Connect wallet</button>
        );
        if (chain.unsupported || chain.id !== SONEIUM_CHAIN_ID) return (
          <button type="button" className="ar-btn ar-btn-purple" onClick={openChainModal}><FiAlertTriangle size={16}/> Switch network</button>
        );
        return <>
          <button type="button" className="ar-btn" onClick={openChainModal} title="Change network">
            <img className="ar-chain-img" src="/soneium.png" alt="" /> Soneium <FiChevronDown size={14}/>
          </button>
          <button type="button" className="ar-btn" onClick={openAccountModal} title="Wallet account">
            <FiCreditCard size={16}/> {account.displayName} <FiChevronDown size={14}/>
          </button>
        </>;
      }}
    </ConnectButton.Custom>
  );
}

function SectionHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="ar-section-head"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{children}</div>;
}

// ============================================================
// Visual components — colors are derived from the existing protocol catalog.
// This layer receives on-chain data but never authorizes or submits transactions.
// ============================================================
type IconComponent = typeof FiSun;
type PartnerAction = (typeof PARTNER_ACTIONS)[number];
type PartnerState = {
  action: PartnerAction;
  total: number;
  remaining: number;
  hasPaid: boolean;
};
type PartnerFilter = "all" | "ready" | "cooldown";
type PartnerSort = "original" | "name" | "ready" | "fee";

// Calculate foreground contrast on the tinted protocol CTA rather than assuming
// that all logo colors are bright enough to use with a white foreground.
function protocolButtonPalette(hex: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  const raw = match?.[1] ?? "a59bff";
  const rgb = [0, 2, 4].map(index => Number.parseInt(raw.slice(index, index + 2), 16));
  const mix = (amount: number, target: number) => rgb.map(value => Math.round(value * (1 - amount) + target * amount));
  const luminance = (channels: number[]) => {
    const linear = channels.map(value => {
      const c = value / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  };
  const css = (channels: number[]) => `rgb(${channels.join(", ")})`;
  const bright = luminance(mix(.17, 255)) >= .19;
  // Keep the original hue; lighten or deepen the two stops until their
  // contrast with the text remains at least 4.5:1 throughout the gradient.
  const ink = bright ? "#0b0c13" : "#ffffff";
  const inkLum = bright ? luminance([11, 12, 19]) : 1;
  const contrast = (channels: number[]) => {
    const lum = luminance(channels);
    return (Math.max(inkLum, lum) + .05) / (Math.min(inkLum, lum) + .05);
  };
  const adjust = (initial: number) => {
    let amount = initial;
    let channels = mix(amount, bright ? 255 : 0);
    while (contrast(channels) < 4.6 && amount < .95) {
      amount += .025;
      channels = mix(amount, bright ? 255 : 0);
    }
    return css(channels);
  };
  return { ink, from: adjust(bright ? .26 : 0), to: adjust(bright ? .13 : .09) };
}

function toneStyle(tone: string, index = 0): CSSProperties {
  const palette = protocolButtonPalette(tone);
  return {
    "--tone": tone,
    "--button-ink": palette.ink,
    "--button-from": palette.from,
    "--button-to": palette.to,
    "--delay": `${Math.min(index, 9) * 55}ms`,
  } as CSSProperties;
}

type DashboardMetricState = "ready" | "loading" | "unavailable" | "connect" | "network";

function DashboardMetric({
  label, value, suffix, description, tone, Icon, index, state,
}: {
  label: string;
  value: string;
  suffix?: string;
  description: string;
  tone: string;
  Icon: IconComponent;
  index: number;
  state?: DashboardMetricState;
}) {
  return (
    <article
      className="ar-stat-card ar-reveal"
      style={toneStyle(tone, index)}
      data-metric-state={state}
      aria-busy={state === "loading" || undefined}
    >
      <div className="ar-stat-top">
        <span className="ar-icon-box"><Icon aria-hidden="true" /></span>
        <span className="ar-stat-label">{label}</span>
      </div>
      <strong className="ar-stat-value">
        {/* Animate only the actual value arriving or changing; never fabricate a count. */}
        <span className="ar-stat-primary" key={value}>{value}</span>
        {suffix && <span className="ar-stat-suffix">{suffix}</span>}
      </strong>
      <p className="ar-stat-description" role={state ? "status" : undefined}>{description}</p>
    </article>
  );
}

function QuickActionCard({
  label, description, fee, tone, Icon, index, disabled, execute,
}: {
  label: string;
  description: string;
  fee: bigint;
  tone: string;
  Icon: IconComponent;
  index: number;
  disabled: boolean;
  execute: () => void;
}) {
  return (
    <article className="ar-action ar-reveal" style={toneStyle(tone, index)}>
      <div className="ar-action-top">
        <span className="ar-icon-box"><Icon aria-hidden="true" /></span>
        <span className="ar-point-pill"><FiStar aria-hidden="true"/> +1 point</span>
      </div>
      <div className="ar-action-title">
        <h3>{label}</h3>
        <p>{description}</p>
      </div>
      <div className="ar-action-fee">
        <span>Protocol fee</span>
        <strong>{fee > 0n ? `${formatFee(fee)} ETH` : "—"}</strong>
      </div>
      <button type="button" className="ar-btn ar-tone-button" disabled={disabled} onClick={execute}>
        {label} <FiArrowRight size={16} aria-hidden="true"/>
      </button>
    </article>
  );
}

function NetworkMetric({ label, value, tone, Icon }: {
  label: string;
  value: string;
  tone: string;
  Icon: IconComponent;
}) {
  return (
    <article className="ar-network-card" style={toneStyle(tone)}>
      <span className="ar-icon-box"><Icon aria-hidden="true"/></span>
      <div>
        <span className="ar-metric-label">{label}</span>
        <strong>{value}</strong>
      </div>
    </article>
  );
}

function PartnerCard({ partner, walletReady, protocolFee, pending, index, execute }: {
  partner: PartnerState;
  walletReady: boolean;
  protocolFee: bigint;
  pending: boolean;
  index: number;
  execute: () => void;
}) {
  const { action, total, remaining, hasPaid } = partner;
  const paid = walletReady && hasPaid;
  const cooling = walletReady && !paid && remaining > 0;
  const state = !walletReady ? "locked" : paid ? "paid" : cooling ? "cooldown" : "ready";
  const statusLabel = !walletReady ? "Wallet required" : paid ? "Payment confirmed" : cooling ? "Cooldown" : "Ready";
  const StatusIcon = !walletReady ? FiLock : cooling ? FiClock : FiCheckCircle;
  const buttonTitle = !walletReady
    ? "Connect wallet to interact"
    : paid
      ? `Execute ${action.name}`
      : cooling
        ? formatTimeRemaining(remaining)
        : "Pay & interact";
  const hint = !walletReady
    ? "Connect on Soneium to unlock"
    : paid
      ? "Confirm the partner transaction"
      : cooling
        ? "Available when cooldown ends"
        : total > 0
          ? "Complete again to earn reputation"
          : "Earn your first point with this protocol";

  return (
    <article
      className="ar-partner-card ar-reveal"
      style={toneStyle(action.color, index)}
      data-protocol-id={action.id}
      data-paid={paid}
      data-cooldown={cooling}
      data-status={state}
      aria-label={action.name}
    >
      <div className="ar-partner-card-head">
        <img
          src={action.logo}
          alt=""
          className="ar-partner-logo"
          loading={index > 7 ? "lazy" : "eager"}
          decoding="async"
        />
        <div className="ar-partner-name">
          <h3>{action.name}</h3>
          {action.twitterUrl && action.twitterHandle && (
            <a href={action.twitterUrl} target="_blank" rel="noopener noreferrer" title={`Visit ${action.twitterHandle}`}>
              {action.twitterHandle}
              <FiArrowUpRight size={11} aria-hidden="true"/>
            </a>
          )}
        </div>
        <span className="ar-point-pill" title={`${action.points} reputation point per eligible action`}>
          <FiStar aria-hidden="true"/> +{action.points}
        </span>
      </div>

      <div className="ar-partner-status-row">
        <span className="ar-partner-status" data-state={state}>
          <StatusIcon aria-hidden="true"/> {statusLabel}
        </span>
        <span className="ar-partner-history">
          Completed <strong>{walletReady ? `${total.toLocaleString()}×` : "—"}</strong>
        </span>
      </div>

      <dl className="ar-partner-details">
        <div>
          <dt>Protocol fee</dt>
          <dd>{walletReady && protocolFee > 0n ? `${formatFee(protocolFee)} ETH` : "—"}</dd>
        </div>
        <div>
          <dt>External fee</dt>
          <dd className={action.externalFee === 0 ? "ar-free" : undefined}>
            {action.externalFee > 0 ? `${formatFee(BigInt(action.externalFee))} ETH` : "Free"}
          </dd>
        </div>
      </dl>

      <div className="ar-partner-card-foot">
        <button
          className="ar-btn ar-tone-button"
          type="button"
          disabled={!walletReady || pending || cooling}
          onClick={execute}
          aria-label={`${buttonTitle} — ${action.name}`}
        >
          <span>{buttonTitle}</span>
          {!walletReady ? <FiLock size={15}/> : cooling ? <FiClock size={15}/> : <FiArrowRight size={15}/>}
        </button>
        <p>{hint}</p>
      </div>
    </article>
  );
}

function ReputationRing({ value, score, caption }: {
  value: number;
  score: string;
  caption: string;
}) {
  const progress = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return (
    <div
      className="ar-ring"
      style={{ "--progress": progress } as CSSProperties}
      role="progressbar"
      aria-label="Lifetime reputation milestone"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
    >
      <div className="ar-ring-inner">
        {score}
        <small>{caption}</small>
      </div>
    </div>
  );
}

const ACTIVITY_TYPES = [
  { label: "GM Sent", description: "Daily greetings", target: 100, Icon: FiSun, tone: "#22c55e" },
  { label: "Votes Cast", description: "Governance votes", target: 50, Icon: FiBarChart2, tone: "#9b7aff" },
  { label: "Check-Ins", description: "Daily participation", target: 100, Icon: FiCheckSquare, tone: "#60a5fa" },
  { label: "Deployments", description: "Contracts deployed", target: 25, Icon: FiCode, tone: "#f472b6" },
  { label: "Agent GM", description: "Agent interactions", target: 200, Icon: FiCpu, tone: "#c084fc" },
  { label: "Partner Actions", description: "Ecosystem activity", target: 500, Icon: FiLayers, tone: "#fbbf24" },
] as const;

function DashboardTransaction({ isOpen, status, title, description, onClose }: {
  isOpen: boolean; status: "idle" | "wallet" | "pending" | "success" | "rejected" | "failed"; title: string; description: string; onClose: () => void;
}) {
  const waiting = status === "wallet" || status === "pending" || status === "idle";
  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered closeOnOverlayClick={!waiting} closeOnEsc={!waiting}>
      <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(6px)"/>
      <ModalContent bg="#161728" border="1px solid #76679466" borderRadius="20px" mx={3} color="#f0f3f8">
        <ModalBody p={0}>
          <div className="ar-dialog">
            <span className={`ar-icon-box ${status === "success" ? "ar-green" : waiting ? "ar-purple" : "ar-gold"}`}>
              {waiting ? <FiRefreshCw size={23} className="ar-spin"/> : status === "success" ? <FiCheckCircle size={23}/> : <FiAlertTriangle size={23}/>}
            </span>
            <div><h2>{title || "Transaction"}</h2><p style={{overflowWrap:"anywhere"}}>{description}</p></div>
            {waiting && <div className="ar-mini-note">Closing this window does not cancel a transaction already submitted to the network.</div>}
            <button type="button" className={`ar-btn ${status === "success" ? "ar-btn-purple" : ""}`} onClick={onClose}>{waiting ? "Hide window" : status === "success" ? "Continue" : "Close"}</button>
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

// ============= Main Page =============
export default function ActivityReputation() {
  const dashboardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = dashboardRef.current;
    return root ? mountDashboardMotion(root) : undefined;
  }, []);
  const navigate = useNavigate();
  useFixScroll();

  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { saveScrollPosition, restoreScrollPosition } = useScrollRestore();
  const { isOpen: isLeaderboardOpen, onOpen: onLeaderboardOpen, onClose: onLeaderboardClose } = useDisclosure();

  // Transaction Modal
  const {
    txOpen, setTxOpen,
    txStatus, setTxStatus,
    txTitle, setTxTitle,
    txDesc, setTxDesc,
    closeTx,
  } = useTransactionModal();

  // State
  const [isTxPending, setIsTxPending] = useState(false);
  const [actionPendingPayment, setActionPendingPayment] = useState<{ [key: number]: boolean }>({});
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentData, setPaymentData] = useState<{ action: typeof PARTNER_ACTIONS[0]; txHash: string } | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successData, setSuccessData] = useState<SuccessModalData | null>(null);

  const isCorrectChain = chainId === SONEIUM_CHAIN_ID;
  const genesisStatus = useGenesisReputation(address, isConnected && isCorrectChain);

  // Hooks
  const { campaignActive, campaignScheduled, timeRemaining, campaignStartTimeData } = useCampaign();
  const { getRemainingCooldown } = usePartnerCooldowns(address, isCorrectChain);
  const {
    defaultFee,
    userActionCounts,
    userPartnerTotal,
    refetchAll,
  } = usePartnerActions(address, isConnected, isCorrectChain);

  // ================= READ CONTRACT DATA =================
  const { data: gmFee = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(GM_CONTRACT),
    abi: gmABI,
    functionName: "gmFee",
    query: { enabled: true },
  });

  const { data: nextTokenId = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(GM_CONTRACT),
    abi: gmABI,
    functionName: "nextTokenId",
    query: { enabled: true },
  });
  const totalGMCount = Number(nextTokenId) - 1;

  const { data: userGmCount = 0n, refetch: refetchUserGmCount } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(GM_CONTRACT),
    abi: gmABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address && isConnected && isCorrectChain },
  });

  const { data: voteFee = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(VOTE_CONTRACT),
    abi: VoteABI,
    functionName: "voteFee",
    query: { enabled: true },
  });

  const { data: totalVotes = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(VOTE_CONTRACT),
    abi: VoteABI,
    functionName: "totalVotes",
    query: { enabled: true },
  });

  const { data: userVoteCount = 0n, refetch: refetchUserVoteCount } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(VOTE_CONTRACT),
    abi: VoteABI,
    functionName: "getUserVotes",
    args: address ? [address] : undefined,
    query: { enabled: !!address && isConnected && isCorrectChain },
  });

  const { data: checkInFee = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(CHECKIN_CONTRACT),
    abi: checkInABI,
    functionName: "checkInFee",
    query: { enabled: true },
  });

  const { data: totalCheckIns = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(CHECKIN_CONTRACT),
    abi: checkInABI,
    functionName: "totalCheckIns",
    query: { enabled: true },
  });

  const { data: userCheckInCount = 0n, refetch: refetchUserCheckInCount } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(CHECKIN_CONTRACT),
    abi: checkInABI,
    functionName: "getUserCheckIns",
    args: address ? [address] : undefined,
    query: { enabled: !!address && isConnected && isCorrectChain },
  });

  const { data: deployFee = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(DEPLOY_CONTRACT),
    abi: DeployABI,
    functionName: "gmFee",
    query: { enabled: true },
  });

  const { data: totalDeployments = 0n } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(DEPLOY_CONTRACT),
    abi: DeployABI,
    functionName: "totalDeployments",
    query: { enabled: true },
  });

  const { data: userDeployCount = 0n, refetch: refetchUserDeployCount } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(DEPLOY_CONTRACT),
    abi: DeployABI,
    functionName: "getUserDeploymentCount",
    args: address ? [address] : undefined,
    query: { enabled: !!address && isConnected && isCorrectChain },
  });

  const { data: userIsAgent = false } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(AGENT_CONTRACT),
    abi: agentABI,
    functionName: "isAgent",
    args: address ? [address] : undefined,
    query: { enabled: !!address && isConnected && isCorrectChain },
  });

  const { data: userAgentGmCount = 0n, refetch: refetchAgentGmCount } = useReadContract({
    chainId: SONEIUM_CHAIN_ID,
    address: toHexAddress(AGENT_GM_CONTRACT),
    abi: agentGMABI,
    functionName: "totalUserGM",
    args: address ? [address] : undefined,
    query: { enabled: !!address && isConnected && isCorrectChain },
  });

  const userTotalScore = Number(userGmCount) + Number(userVoteCount) + Number(userCheckInCount) + Number(userDeployCount) + Number(userAgentGmCount) + userPartnerTotal;
  const userBadge = getUserBadge(userTotalScore);
  const nextTierTarget = getNextTierTarget(userTotalScore);
  const reputationProgress = Math.min(100, (userTotalScore / nextTierTarget) * 100);
  // Refetch functions
  const refetchAllData = async () => {
    await Promise.all([
      refetchUserGmCount(),
      refetchUserVoteCount(),
      refetchUserCheckInCount(),
      refetchUserDeployCount(),
      refetchAgentGmCount(),
      refetchAll(),
    ]);
  };

  // Update leaderboard score
const updateLeaderboardScore = async () => {
  if (!address) return;
  try {
    await fetch("/.netlify/functions/update-score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address }),
    });
  } catch (err) {
    console.error("Failed to update leaderboard:", err);
  } finally {
    void queryClient.invalidateQueries({queryKey: genesisQueryKey(address)});
    void queryClient.invalidateQueries({queryKey: ["genesis-leaderboard"]});
  }
};

  // Share on X
  const shareOnX = (actionName: string, actionHandle: string | undefined, points: number) => {
    const handleTag = actionHandle ? ` ${actionHandle}` : "";
    const text = encodeURIComponent(
      `🌅 💬✨ Just completed ${actionName} on Soneium! ✨💬🌅\n\n` +
        `👤 +${points} Reputation Point\n` +
        `📈 Keeping the Web3 streak alive! 🔥\n\n` +
        `🎯 Join the community and start building your on-chain legacy!\n\n` +
        `@Soneium • @gm_agent_xyz${handleTag}\n\n` +
        `✨ gm-agent.xyz ✨`
    );
    window.open(`https://twitter.com/intent/tweet?text=${text}`, "_blank");
  };

  // ================= PARTNER ACTION HANDLERS =================
  const handlePayAndApprove = async (action: typeof PARTNER_ACTIONS[0]) => {
    if (isTxPending || !isConnected || !address || !publicClient) return;
    if (!isCorrectChain) {
      switchChain?.({ chainId: SONEIUM_CHAIN_ID });
      return;
    }

    const remaining = getRemainingCooldown(action.id);
    if (remaining > 0) {
      toast({
        title: "Cooldown Active",
        description: `You must wait ${formatTimeRemaining(remaining)} before using ${action.name} again.`,
        status: "warning",
        duration: 4000,
        position: "top-right",
      });
      return;
    }

    saveScrollPosition();
    setIsTxPending(true);
    setTxOpen(true);
    setTxStatus("wallet");
    setTxTitle(`⚡ Pay & Interact: ${action.name}`);
    setTxDesc(`Confirm payment of ${formatFee(defaultFee)} ETH for ${action.name}...`);

    try {
      const hash = await writeContractAsync({
        address: toHexAddress(AGENT_GATEWAY_CONTRACT),
        abi: agentGatewayABI,
        functionName: "payAndApprove",
        args: [BigInt(action.id)],
        value: defaultFee,
      });

      setTxStatus("pending");
      setTxTitle("Payment Sent");
      setTxDesc("Waiting for confirmation...");

      const receipt = await publicClient!.waitForTransactionReceipt({ hash });

      if (receipt.status === "success") {
        setTxStatus("success");
        setTxTitle(`✅ Payment Confirmed!`);
        setTxDesc(`You can now execute the ${action.name} action.`);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) confetti({ particleCount: 200, spread: 80, origin: { y: 0.6 } });

        await refetchAllData();
        await updateLeaderboardScore();
        setTxOpen(false);
        setPaymentData({ action, txHash: hash });
        setShowPaymentModal(true);
        restoreScrollPosition();
      } else throw new Error("Transaction reverted on chain");
    } catch (err: any) {
      const rejected = err?.message?.includes("rejected") || err?.code === 4001;
      setTxStatus(rejected ? "rejected" : "failed");
      setTxTitle(rejected ? "Transaction Cancelled" : "Transaction Failed");
      setTxDesc(rejected ? "You cancelled the transaction." : err?.message || "Something went wrong.");
      restoreScrollPosition();
    } finally {
      setIsTxPending(false);
    }
  };

  const handleExecutePartnerAction = async (action: typeof PARTNER_ACTIONS[0]) => {
    if (isTxPending || !isConnected || !address || !publicClient) return;
    if (!isCorrectChain) {
      switchChain?.({ chainId: SONEIUM_CHAIN_ID });
      return;
    }

    saveScrollPosition();
    setIsTxPending(true);
    setTxOpen(true);
    setTxStatus("wallet");
    setTxTitle(`⚡ Execute ${action.name}`);
    setTxDesc(`Confirm ${action.name} transaction on Soneium...`);

    try {
      const abi = getPartnerABI(action.id);
      const functionName = getPartnerFunctionName(action.id);
      const args = getPartnerArgs(action.id, address as `0x${string}`);
      const fee = getPartnerFee(action.id);

      const hash = await writeContractAsync({
        address: toHexAddress(action.target),
        abi: abi as any,
        functionName: functionName as any,
        args: args.length > 0 ? (args as any) : undefined,
        value: fee > 0n ? fee : undefined,
      } as any);

      setTxStatus("pending");
      setTxTitle("Transaction Sent");
      setTxDesc("Waiting for confirmation...");

      const receipt = await publicClient!.waitForTransactionReceipt({ hash });

      if (receipt.status === "success") {
        setTxStatus("success");
        setTxTitle(`✅ ${action.name} Completed!`);
        setTxDesc(`You earned +${action.points} reputation point!`);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) confetti({ particleCount: 200, spread: 80, origin: { y: 0.6 } });

        await refetchAllData();
        await updateLeaderboardScore();

        setActionPendingPayment((prev) => ({ ...prev, [action.id]: false }));
        setTxOpen(false);
        setShowPaymentModal(false);
        setPaymentData(null);

        const newTotalCount = Number(userActionCounts[PARTNER_ACTIONS.findIndex(item => item.id === action.id)]?.data || 0n) + 1;

        setSuccessData({
          actionName: action.fullName,
          actionHandle: action.twitterHandle,
          points: action.points,
          txHash: hash,
          totalCount: newTotalCount,
        });
        setShowSuccessModal(true);
        restoreScrollPosition();
      } else throw new Error("Transaction reverted on chain");
    } catch (err: any) {
      const rejected = err?.message?.includes("rejected") || err?.code === 4001;
      setTxStatus(rejected ? "rejected" : "failed");
      setTxTitle(rejected ? "Transaction Cancelled" : "Transaction Failed");
      setTxDesc(rejected ? "You cancelled the transaction." : err?.message || "Something went wrong.");
      restoreScrollPosition();
    } finally {
      setIsTxPending(false);
    }
  };

  // ================= QUICK ACTIONS HANDLER =================
  const handleAction = async (type: "gm" | "vote" | "checkIn" | "deploy") => {
    if (isTxPending || !isConnected || !address || !publicClient) return;
    if (!isCorrectChain) {
      switchChain?.({ chainId: SONEIUM_CHAIN_ID });
      return;
    }

    saveScrollPosition();

    let contractAddress: `0x${string}`;
    let abi: any;
    let functionName: string;
    let fee: bigint;
    let successTitle: string;
    let successDesc: string;
    let actionTitle: string;

    switch (type) {
      case "gm":
        contractAddress = toHexAddress(GM_CONTRACT);
        abi = gmABI;
        functionName = "gm";
        fee = gmFee;
        actionTitle = "GM";
        successTitle = "🎉 GM Sent!";
        successDesc = "Your daily good morning has been recorded on-chain!";
        break;
      case "vote":
        contractAddress = toHexAddress(VOTE_CONTRACT);
        abi = VoteABI;
        functionName = "vote";
        fee = voteFee;
        actionTitle = "Vote";
        successTitle = "🗳️ Vote Cast!";
        successDesc = "Your vote has been recorded on the blockchain!";
        break;
      case "checkIn":
        contractAddress = toHexAddress(CHECKIN_CONTRACT);
        abi = checkInABI;
        functionName = "checkIn";
        fee = checkInFee;
        actionTitle = "Check-In";
        successTitle = "✅ Checked In!";
        successDesc = "Your daily check-in has been recorded!";
        break;
      case "deploy":
        contractAddress = toHexAddress(DEPLOY_CONTRACT);
        abi = DeployABI;
        functionName = "deploy";
        fee = deployFee;
        actionTitle = "Deploy";
        successTitle = "🚀 Deployment Initiated!";
        successDesc = "Your contract deployment has been submitted!";
        break;
    }

    const value = fee > 0 ? fee : undefined;
    setIsTxPending(true);
    setTxOpen(true);
    setTxStatus("wallet");
    setTxTitle(`⚡ Confirm ${actionTitle}`);
    setTxDesc(`Confirm ${actionTitle} transaction on Soneium...`);

    try {
      const hash = await writeContractAsync({ address: contractAddress, abi, functionName, value });
      setTxStatus("pending");
      setTxTitle("Transaction Sent");
      setTxDesc("Waiting for confirmation...");
      const receipt = await publicClient!.waitForTransactionReceipt({ hash });

      if (receipt.status === "success") {
        setTxStatus("success");
        setTxTitle(successTitle);
        setTxDesc(successDesc);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) confetti({
          particleCount: 200,
          spread: 80,
          origin: { y: 0.6 },
          startVelocity: 30,
          colors: ["#8b5cf6", "#ec4899", "#3b82f6", "#22c55e", "#fbbf24"],
        });
        await refetchAllData();
        await updateLeaderboardScore();

        if (type === "gm") {
          setTxOpen(false);
          setSuccessData({
            actionName: "GM",
            actionHandle: undefined,
            points: 1,
            txHash: hash,
            totalCount: Number(userGmCount) + 1,
          });
          setShowSuccessModal(true);
        } else {
          toast({
            title: successTitle,
            description: successDesc,
            status: "success",
            duration: 5000,
            isClosable: true,
            position: "top-right",
          });
        }
        restoreScrollPosition();
      } else throw new Error("Transaction reverted on chain");
    } catch (err: any) {
      const rejected = err?.message?.includes("rejected") || err?.shortMessage?.includes("rejected") || err?.code === 4001;
      if (rejected) {
        setTxStatus("rejected");
        setTxTitle("Transaction Cancelled");
        setTxDesc("You cancelled the transaction in your wallet.");
      } else {
        setTxStatus("failed");
        setTxTitle("Transaction Failed");
        setTxDesc(err?.message || "Something went wrong. Please try again.");
      }
      restoreScrollPosition();
    } finally {
      setIsTxPending(false);
    }
  };

  // Presentation state only. The transaction functions and contract queries above
  // are intentionally kept separate from filtering and card layout.
  const [partnerSearch, setPartnerSearch] = useState("");
  const [partnerFilter, setPartnerFilter] = useState<PartnerFilter>("all");
  const [partnerSort, setPartnerSort] = useState<PartnerSort>("original");
  const [activeSection, setActiveSection] = useState("overview");
  const walletReady = isConnected && isCorrectChain;

  // Navigation reflects the actual visible section without a scroll animation
  // on the art itself. IntersectionObserver avoids per-card scroll handlers.
  useEffect(() => {
    const sections = ["overview", "genesis", "activity", "partners"];
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter(entry => entry.isIntersecting);
      if (visible.length) {
        visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        setActiveSection(visible[0].target.id);
      }
    }, { rootMargin: "-18% 0px -64% 0px", threshold: 0 });
    sections.forEach(id => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, []);

  // A new/disconnected wallet must not be shown stale ready/cooldown filters.
  useEffect(() => {
    if (!walletReady) {
      setPartnerFilter("all");
      setPartnerSort(value => value === "ready" ? "original" : value);
    }
  }, [walletReady]);

  const formatScore = (value: number) => walletReady ? value.toLocaleString() : "—";
  const score = walletReady && !genesisStatus.isError ? genesisStatus.data?.score : undefined;
  const seasonValue = score === undefined ? "—" : score.toLocaleString();
  // Explain the missing score without confusing unavailable data with a zero score.
  const seasonMetricState: DashboardMetricState = !isConnected
    ? "connect"
    : !isCorrectChain
      ? "network"
      : genesisStatus.isError
        ? "unavailable"
        : score !== undefined
          ? "ready"
          : genesisStatus.isLoading || genesisStatus.isFetching
            ? "loading"
            : "unavailable";
  const seasonDescription = seasonMetricState === "connect"
    ? "Connect wallet to view score"
    : seasonMetricState === "network"
      ? "Switch to Soneium"
      : seasonMetricState === "loading"
        ? "Checking on-chain score…"
        : seasonMetricState === "unavailable"
          ? "Score unavailable · retry below"
          : genesisStatus.data?.claimed
            ? "Community claim recorded"
            : "Confirmed season reputation";
  const tierLabel = userBadge.label.charAt(0) + userBadge.label.slice(1).toLowerCase();
  const actions = [
    {
      type: "gm" as const,
      label: "Send GM",
      description: "Spread positive vibes on-chain.",
      fee: gmFee,
      Icon: FiSun,
      tone: "#22c55e",
    },
    {
      type: "vote" as const,
      label: "Cast Vote",
      description: "Shape the ecosystem through governance.",
      fee: voteFee,
      Icon: FiBarChart2,
      tone: "#8b5cf6",
    },
    {
      type: "checkIn" as const,
      label: "Check-In",
      description: "Record your daily proof of participation.",
      fee: checkInFee,
      Icon: FiCheckSquare,
      tone: "#3b82f6",
    },
    {
      type: "deploy" as const,
      label: "Deploy",
      description: "Launch a smart contract on Soneium.",
      fee: deployFee,
      Icon: FiCode,
      tone: "#ec4899",
    },
  ];
  const lifetimeValues = [
    Number(userGmCount),
    Number(userVoteCount),
    Number(userCheckInCount),
    Number(userDeployCount),
    Number(userAgentGmCount),
    userPartnerTotal,
  ];
  const stats = ACTIVITY_TYPES.map((type, index) => ({
    ...type,
    value: lifetimeValues[index],
  }));
  const globalStats = [
    { label: "Total GM", value: formatNumber(Math.max(0, totalGMCount)), Icon: FiSun, tone: "#22c55e" },
    { label: "Total votes", value: formatNumber(Number(totalVotes)), Icon: FiBarChart2, tone: "#8b5cf6" },
    { label: "Total check-ins", value: formatNumber(Number(totalCheckIns)), Icon: FiCheckSquare, tone: "#3b82f6" },
    { label: "Total deployments", value: formatNumber(Number(totalDeployments)), Icon: FiCode, tone: "#ec4899" },
  ];
  const partners: PartnerState[] = PARTNER_ACTIONS.map((action, index) => ({
    action,
    total: Number(userActionCounts[index]?.data || 0n),
    remaining: walletReady ? getRemainingCooldown(action.id) : 0,
    hasPaid: walletReady && actionPendingPayment[action.id] === true,
  }));
  const readyPartners = walletReady ? partners.filter(({ remaining, hasPaid }) => hasPaid || remaining <= 0).length : 0;
  const coolingPartners = walletReady ? partners.length - readyPartners : 0;
  const query = partnerSearch.trim().toLowerCase();
  const visiblePartners = partners.filter(({ action, remaining, hasPaid }) => {
    const matchesText = !query || [action.name, action.fullName, action.twitterHandle]
      .some(value => value.toLowerCase().includes(query));
    const filter = walletReady ? partnerFilter : "all";
    const matchesFilter = filter === "all" || (filter === "ready"
      ? hasPaid || remaining <= 0
      : !hasPaid && remaining > 0);
    return matchesText && matchesFilter;
  });
  if (partnerSort === "name") {
    visiblePartners.sort((a, b) => a.action.name.localeCompare(b.action.name));
  } else if (partnerSort === "fee") {
    visiblePartners.sort((a, b) => a.action.externalFee - b.action.externalFee || a.action.id - b.action.id);
  } else if (partnerSort === "ready" && walletReady) {
    const order = (value: PartnerState) => value.hasPaid ? 0 : value.remaining <= 0 ? 1 : 2;
    visiblePartners.sort((a, b) => order(a) - order(b) || a.remaining - b.remaining || a.action.id - b.action.id);
  }
  const connectHint = !isConnected ? "Connect your wallet" : "Switch to Soneium";

  return (
    <>
      <style>{pageStyles}</style>
      <div className="ar-page" ref={dashboardRef}>
        <div className="ar-wallpaper" aria-hidden="true" />
        <header className="ar-topbar">
          <div className="ar-shell ar-topbar-inner">
            <div className="ar-brand-group">
              <button type="button" className="ar-back" onClick={() => navigate("/")} aria-label="Back to Agent Protocol home">
                <FiArrowLeft size={16}/> Back
              </button>
            <button
              className="ar-brand"
              type="button"
              onClick={() => navigate("/")}
              aria-label="Back to Agent Protocol home"
            >
              <img src="/agent.png" alt=""/>
              <span className="ar-brand-text">
                <strong>Agent Protocol</strong>
                <span>Activity &amp; Reputation</span>
              </span>
            </button>
            </div>
            <nav className="ar-nav" aria-label="Dashboard navigation">
              {[
                { id: "overview", label: "Overview" },
                { id: "genesis", label: "Genesis IP" },
                { id: "activity", label: "Activity" },
                { id: "partners", label: "Partners" },
              ].map(item => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={activeSection === item.id ? "location" : undefined}
                  onClick={() => setActiveSection(item.id)}
                >{item.label}</a>
              ))}
              <button type="button" onClick={onLeaderboardOpen}><FiAward size={15}/>Leaderboard</button>
            </nav>
            <div className="ar-toolbar"><WalletControls/></div>
          </div>
        </header>

        <main className="ar-shell ar-main">
          {isConnected && !isCorrectChain && (
            <div className="ar-notice ar-notice-warning ar-network-warning" role="alert">
              <span className="ar-network-warning-icon" aria-hidden="true"><FiAlertTriangle size={18}/></span>
              <div>
                <strong>Switch to Soneium</strong>
                <p>Your reputation and Genesis IP are on Soneium. Switch networks to continue.</p>
              </div>
              <button type="button" className="ar-btn ar-btn-purple" onClick={() => switchChain?.({ chainId: SONEIUM_CHAIN_ID })}>Switch network</button>
            </div>
          )}
          <section id="overview" className="ar-intro" aria-label="Activity and Reputation overview">
            <div className="ar-intro-copy ar-reveal">
              <div className="ar-intro-network">
                <img src="/soneium.png" alt=""/>
                Built on Soneium
                <span className="ar-separator" aria-hidden="true"/>
                <span>ERC-8004</span>
              </div>
              <h1>Your reputation.<br/><span>Your Genesis.</span></h1>
              <p>Build your on-chain identity. Interact with Soneium protocols, grow your reputation and unlock Genesis IP through verified community participation.</p>
              <div className="ar-intro-actions">
                <a href="#genesis" className="ar-btn ar-btn-gold">Explore Genesis IP <FiArrowRight size={17}/></a>
                <a href="#activity" className="ar-btn">Explore actions <FiArrowUpRight size={16}/></a>
              </div>
              {walletReady && campaignStartTimeData !== undefined && (
                <div className="ar-campaign">
                  <span className={`ar-status ${campaignActive ? "ar-green" : campaignScheduled ? "ar-gold" : ""}`}>
                    <span className="ar-dot"/>
                    {campaignActive ? "Protocol campaign active" : campaignScheduled ? "Protocol campaign scheduled" : "Protocol campaign stopped"}
                  </span>
                  {campaignScheduled && timeRemaining && (timeRemaining.days + timeRemaining.hours + timeRemaining.minutes + timeRemaining.seconds > 0) && (
                    <span>Starts in {timeRemaining.days > 0 ? `${timeRemaining.days}d ` : ""}{timeRemaining.hours}h {timeRemaining.minutes}m</span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* All four personal statistics remain individual cards. */}
          <section aria-label="Your account statistics" className="ar-stat-grid">
            <DashboardMetric
              label="Total actions"
              value={formatScore(userTotalScore)}
              description="Recorded on-chain activity"
              tone="#a855f7"
              Icon={FiActivity}
              index={0}
            />
            <DashboardMetric
              label="Lifetime reputation"
              value={formatScore(userTotalScore)}
              description={walletReady ? `${tierLabel} tier` : "Wallet reputation score"}
              tone="#fbbf24"
              Icon={FiAward}
              index={1}
            />
            <DashboardMetric
              label="Genesis season"
              value={seasonValue}
              suffix={`/ ${GENESIS_IP_THRESHOLD}`}
              description={seasonDescription}
              state={seasonMetricState}
              tone="#deabff"
              Icon={FiLayers}
              index={2}
            />
            <DashboardMetric
              label="Agent identity"
              value={!walletReady ? "—" : userIsAgent ? "Registered" : "Not registered"}
              description="ERC-8004 agent status"
              tone="#2dd4bf"
              Icon={FiCpu}
              index={3}
            />
          </section>

          {!isConnected && (
            <div className="ar-notice" role="status">
              <FiInfo size={20}/>
              <div>
                <strong>Connect your wallet to personalize your dashboard</strong>
                <p>You can explore all protocols and Genesis IP now. Personal scores, cooldowns and transactions require a connected wallet.</p>
              </div>
            </div>
          )}

          <GenesisRewardCard status={genesisStatus} variant="showcase"/>

          <section id="activity" aria-label="Quick actions">
            <SectionHeading
              title="Quick actions"
              description="Record an eligible action on Soneium to build your reputation."
            />
            <div className="ar-action-grid">
              {actions.map((action, index) => (
                <QuickActionCard
                  key={action.type}
                  label={action.label}
                  description={action.description}
                  fee={action.fee}
                  tone={action.tone}
                  Icon={action.Icon}
                  index={index}
                  disabled={!walletReady || isTxPending}
                  execute={() => void handleAction(action.type)}
                />
              ))}
            </div>
          </section>

          <section aria-label="Your lifetime reputation">
            <SectionHeading
              title="Your activity"
              description="Track your lifetime milestones separately from the Genesis season."
            />
            <div className="ar-profile-grid">
              <article className="ar-card ar-identity-panel">
                <div className="ar-profile-top">
                  <div className="ar-identity">
                    <img className="ar-avatar" src="/agent.png" alt="Agent Protocol avatar" />
                    <div>
                      <div className="ar-profile-label">Your wallet</div>
                      <div className="ar-wallet-value">{isConnected && address ? truncateAddress(address) : "Not connected"}</div>
                      <div className={`ar-status ${walletReady ? "ar-green" : ""}`}>
                        <span className="ar-dot"/>{walletReady ? "Connected on Soneium" : connectHint}
                      </div>
                    </div>
                  </div>
                  {walletReady && (
                    <span className="ar-chip" style={{color:userBadge.color,borderColor:`${userBadge.color}55`,background:`${userBadge.color}12`}}>
                      {userBadge.icon} {tierLabel}
                    </span>
                  )}
                </div>
                <div className="ar-lifetime">
                  <ReputationRing
                    value={walletReady ? reputationProgress : 0}
                    score={formatScore(userTotalScore)}
                    caption="points"
                  />
                  <div className="ar-lifetime-description">
                    <h3>Lifetime reputation</h3>
                    <p>{walletReady
                      ? userTotalScore >= nextTierTarget
                        ? "Highest lifetime tier reached"
                        : `${Math.max(0,nextTierTarget - userTotalScore)} points to a new tier · ${nextTierTarget.toLocaleString()} target`
                      : "Connect on Soneium to see your lifetime score."}
                    </p>
                    <Meter value={walletReady ? reputationProgress : 0} label="Progress to next lifetime tier"/>
                  </div>
                </div>
                <div className="ar-identity-metrics">
                  <div className="ar-metric">
                    <span className="ar-metric-label">Partner actions</span>
                    <strong className="ar-metric-value" style={{color:"#f5ce85"}}>{formatScore(userPartnerTotal)}</strong>
                    <span className="ar-mini-note">Lifetime total</span>
                  </div>
                  <div className="ar-metric">
                    <span className="ar-metric-label">Agent identity</span>
                    <strong className="ar-metric-value" style={{fontSize:"17px",color:walletReady && userIsAgent ? "#78ebad" : "#f3f5fa"}}>
                      {!walletReady ? "—" : userIsAgent ? "Registered" : "Not registered"}
                    </strong>
                    {walletReady && !userIsAgent ? (
                      <button type="button" className="ar-link" onClick={() => navigate("/")}>Register agent <FiArrowRight size={13}/></button>
                    ) : <span className="ar-mini-note">ERC-8004 identity</span>}
                  </div>
                </div>
                <p className="ar-mini-note">Lifetime points reflect your historical participation. The Genesis season uses a separate confirmed score.</p>
              </article>
              <article className="ar-card ar-activity-panel">
                <SectionHeading title="Activity breakdown"><span className="ar-chip ar-chip-purple">Lifetime</span></SectionHeading>
                <div className="ar-breakdown">
                  {stats.map(stat => {
                    const value = Math.min(100, stat.value / stat.target * 100);
                    return (
                      <div className="ar-activity-row" key={stat.label} style={toneStyle(stat.tone)}>
                        <div className="ar-row-title">
                          <span className="ar-icon-box"><stat.Icon/></span>
                          <div>
                            <strong>{stat.label}</strong>
                            <small>{stat.description}</small>
                          </div>
                        </div>
                        <div className="ar-row-progress">
                          <Meter value={walletReady ? value : 0} label={`${stat.label} progress`} tone={stat.tone}/>
                          <span>{walletReady ? stat.value >= stat.target ? "Milestone reached" : `${stat.target - stat.value} to milestone` : "—"}</span>
                        </div>
                        <div className="ar-row-count">
                          <strong>{formatScore(stat.value)}</strong> / {stat.target}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="ar-breakdown-total">
                  <span>Total actions <strong>{formatScore(userTotalScore)}</strong></span>
                  <span>Activity types <strong>{walletReady ? `${stats.filter(stat => stat.value > 0).length}/6` : "—"}</strong></span>
                </div>
              </article>
            </div>
          </section>

          <section aria-label="Ecosystem statistics">
            <SectionHeading title="Ecosystem activity" description="Protocol-wide activity recorded on Soneium."/>
            <div className="ar-network-grid">
              {globalStats.map(stat => (
                <NetworkMetric key={stat.label} label={stat.label} value={stat.value} tone={stat.tone} Icon={stat.Icon}/>
              ))}
            </div>
          </section>

          <section id="partners" className="ar-partner-section" aria-labelledby="partner-title">
            <div className="ar-partner-top">
              <div className="ar-section-head">
                <div>
                  <h2 id="partner-title">Partner actions</h2>
                  <p>Discover Soneium protocols. Complete eligible interactions to earn reputation.</p>
                </div>
              </div>
              <div className="ar-partner-counts" aria-label="Partner action summary">
                <span><strong>{partners.length}</strong> protocols</span>
                {walletReady && <span className="ar-status ar-green"><span className="ar-dot"/>{readyPartners} ready</span>}
              </div>
            </div>
            <div className="ar-partner-toolbar">
              <div className="ar-partner-filters">
                <label className="ar-search">
                  <FiSearch size={16}/>
                  <input
                    placeholder="Search a protocol…"
                    aria-label="Search partner protocols"
                    value={partnerSearch}
                    onChange={event => setPartnerSearch(event.target.value)}
                  />
                  {partnerSearch && <button type="button" aria-label="Clear search" onClick={() => setPartnerSearch("")}>×</button>}
                </label>
                <div className="ar-filter" aria-label="Filter partner protocols">
                  {([
                    { value: "all", label: "All" },
                    { value: "ready", label: walletReady ? `Ready · ${readyPartners}` : "Ready" },
                    { value: "cooldown", label: walletReady ? `Cooldown · ${coolingPartners}` : "Cooldown" },
                  ] as const).map(item => (
                    <button
                      type="button"
                      key={item.value}
                      aria-pressed={partnerFilter === item.value}
                      disabled={!walletReady && item.value !== "all"}
                      onClick={() => setPartnerFilter(item.value)}
                    >{item.label}</button>
                  ))}
                </div>
              </div>
              <label className="ar-sort">
                Sort by
                <select value={partnerSort} onChange={event => setPartnerSort(event.target.value as PartnerSort)} aria-label="Sort partner protocols">
                  <option value="original">Default order</option>
                  <option value="name">Name A–Z</option>
                  <option value="ready" disabled={!walletReady}>Ready first</option>
                  <option value="fee">External fee</option>
                </select>
              </label>
            </div>
            <p className="ar-partner-result" role="status">
              Showing {visiblePartners.length} of {partners.length} protocols{!walletReady ? " · Connect on Soneium to see personal status" : ""}
            </p>
            {visiblePartners.length === 0 ? (
              <div className="ar-card ar-empty">
                <FiSearch size={25}/>
                <strong>No matching protocols</strong>
                Try a different search or reset your filters.
                <div><button type="button" className="ar-btn" onClick={() => {setPartnerSearch("");setPartnerFilter("all");setPartnerSort("original");}}>Reset filters</button></div>
              </div>
            ) : (
              <div className="ar-partner-grid">
                {visiblePartners.map((partner, index) => (
                  <PartnerCard
                    key={partner.action.id}
                    partner={partner}
                    walletReady={walletReady}
                    protocolFee={defaultFee}
                    pending={isTxPending}
                    index={index}
                    execute={() => void (partner.hasPaid ? handleExecutePartnerAction(partner.action) : handlePayAndApprove(partner.action))}
                  />
                ))}
              </div>
            )}
            <aside className="ar-partner-hint ar-fee-disclosure" aria-label="Transaction fee information">
              <span className="ar-fee-icon" aria-hidden="true"><FiShield size={18}/></span>
              <div className="ar-fee-copy">
                <strong>Transparent transaction fees</strong>
                <p>Protocol and partner fees are disclosed separately. Network gas is additional. Review the total transaction cost in your wallet before confirming.</p>
              </div>
            </aside>
          </section>

          <footer className="ar-footer" aria-label="Agent Protocol footer">
            <button type="button" className="ar-footer-brand" onClick={() => navigate("/")} aria-label="Agent Protocol home">
              <img src="/agent.png" alt=""/>
              <span>
                <strong>Agent Protocol</strong>
                <small>© {new Date().getFullYear()} · Powered by SilviuASY</small>
              </span>
            </button>
            <nav className="ar-footer-links" aria-label="Footer dashboard navigation">
              <a className="ar-footer-link" href="#genesis" onClick={() => setActiveSection("genesis")}>Genesis IP</a>
              <a className="ar-footer-link" href="#activity" onClick={() => setActiveSection("activity")}>Activity</a>
              <a className="ar-footer-link" href="#partners" onClick={() => setActiveSection("partners")}>Partners</a>
              <button type="button" className="ar-footer-link" onClick={onLeaderboardOpen}>Leaderboard</button>
            </nav>
            <div className="ar-footer-network">
              <span className="ar-inline"><img src="/soneium.png" alt=""/>Built on Soneium</span>
              <a className="ar-footer-link" href={GENESIS_IP_OPENSEA} target="_blank" rel="noopener noreferrer">OpenSea <FiArrowUpRight size={12}/></a>
              <a className="ar-footer-link" href="https://soneium.blockscout.com/" target="_blank" rel="noopener noreferrer">Explorer <FiArrowUpRight size={12}/></a>
            </div>
          </footer>
        </main>
      </div>

      <Modal isOpen={showPaymentModal} onClose={() => { setShowPaymentModal(false); setPaymentData(null); }} isCentered size="md">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(6px)" />
        <ModalContent bg="#161728" border="1px solid #76679466" borderRadius="20px" mx={3} color="#f0f3f8">
          <ModalCloseButton color="#a4afc0"/>
          <ModalBody p={0}>
            <div className="ar-dialog">
              <span className="ar-icon-box ar-green"><FiCheckCircle size={23}/></span>
              <div><h2>Payment confirmed</h2><p>Confirm the second transaction to finish your partner action.</p></div>
              <div className="ar-inset ar-receipt">
                <div className="ar-receipt-row"><span>Action</span><strong>{paymentData?.action.fullName}</strong></div>
                <div className="ar-receipt-row"><span>Fee paid</span><strong>{formatFee(defaultFee)} ETH</strong></div>
                <div className="ar-receipt-row"><span>Transaction</span><a className="ar-link" href={`https://soneium.blockscout.com/tx/${paymentData?.txHash}`} target="_blank" rel="noopener noreferrer">{truncateAddress(paymentData?.txHash || "")} <FiArrowUpRight size={14}/></a></div>
              </div>
              <button type="button" className="ar-btn ar-btn-purple" disabled={isTxPending || !paymentData || !walletReady} onClick={() => { if (paymentData) { setShowPaymentModal(false); void handleExecutePartnerAction(paymentData.action); } }}>Execute {paymentData?.action.name} <FiArrowRight size={16}/></button>
            </div>
          </ModalBody>
        </ModalContent>
      </Modal>

      <Modal isOpen={showSuccessModal} onClose={() => { setShowSuccessModal(false); restoreScrollPosition(); }} isCentered size="md">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(6px)"/>
        <ModalContent bg="#161728" border="1px solid #76679466" borderRadius="20px" mx={3} color="#f0f3f8">
          <ModalCloseButton color="#a4afc0"/>
          <ModalBody p={0}>
            <div className="ar-dialog">
              <span className="ar-icon-box ar-green"><FiCheckCircle size={23}/></span>
              <div><h2>Action completed</h2><p>Your transaction has been confirmed on Soneium.</p></div>
              <div className="ar-inset ar-receipt">
                <div className="ar-receipt-row"><span>Action</span><strong>{successData?.actionName}</strong></div>
                <div className="ar-receipt-row"><span>Reputation</span><strong style={{color:"#f2ce90"}}>+{successData?.points} point</strong></div>
                <div className="ar-receipt-row"><span>Total completed</span><strong>{successData?.totalCount}×</strong></div>
                <div className="ar-receipt-row"><span>Transaction</span><a className="ar-link" target="_blank" rel="noopener noreferrer" href={`https://soneium.blockscout.com/tx/${successData?.txHash}`}>{truncateAddress(successData?.txHash || "")} <FiArrowUpRight size={14}/></a></div>
              </div>
              <div className="ar-dialog-buttons">
                <button className="ar-btn ar-btn-purple" type="button" onClick={() => shareOnX(successData?.actionName || "", successData?.actionHandle, successData?.points || 0)}><FaTwitter size={15}/> Share</button>
                <button className="ar-btn" type="button" onClick={async () => {try {await navigator.clipboard.writeText(successData?.txHash || "");toast({title:"Transaction hash copied",status:"success",duration:2000});} catch {toast({title:"Could not copy transaction hash",status:"error",duration:3000});}}}><FiCopy size={15}/> Copy</button>
                <a className="ar-btn" href={`https://soneium.blockscout.com/tx/${successData?.txHash}`} target="_blank" rel="noopener noreferrer">Explorer <FiArrowUpRight size={15}/></a>
              </div>
            </div>
          </ModalBody>
        </ModalContent>
      </Modal>

      <LeaderboardModal isOpen={isLeaderboardOpen} onClose={onLeaderboardClose}/>
      <DashboardTransaction isOpen={txOpen} status={txStatus} title={txTitle} description={txDesc} onClose={closeTx}/>
    </>
  );
}
