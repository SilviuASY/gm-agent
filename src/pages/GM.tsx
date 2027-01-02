// src/pages/GM.tsx — Agent Protocol / GMorning Refined Edition
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalBody,
  ModalCloseButton,
  useDisclosure,
  useToast,
  Tabs,
  TabList,
  Tab,
  TabPanels,
  TabPanel,
} from "@chakra-ui/react";
import { ConnectButton, useConnectModal } from "@rainbow-me/rainbowkit";
import {
  useAccount,
  useSwitchChain,
  useReadContract,
  useReadContracts,
  useBalance,
  useWriteContract,
} from "wagmi";
import { waitForTransactionReceipt, getAccount } from "wagmi/actions";
import { useState, useMemo, useEffect, useRef } from "react";
import type { CSSProperties, ReactNode, MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiArrowDown,
  FiArrowLeft,
  FiArrowRight,
  FiArrowUpRight,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiChevronDown,
  FiClock,
  FiCode,
  FiCreditCard,
  FiGlobe,
  FiHome,
  FiInfo,
  FiLayers,
  FiLink,
  FiRefreshCw,
  FiRepeat,
  FiSearch,
  FiShield,
  FiSun,
  FiX,
  FiZap,
} from "react-icons/fi";
import { FaXTwitter } from "react-icons/fa6";
import { formatUnits } from "viem";
import confetti from "canvas-confetti";
import { useFixScroll } from "../hooks/useFixScroll";
import { 
  soneiumChain,
  inkChain,
  optimismChain,
  baseChain,
  unichainChain,
  robinhoodChain,
  kiiChain,
  monadChain,
  megaethChain,
  bscChain,
  lineaChain, 
  plumeChain,
  arbitrumChain,
  somniaChain, 
  katanaChain,
  modeChain,
  worldChain,
  liteforgeChain,
  ecochainChain,
  abstractChain,
  arcTestnetChain,
  giwaChain,
  config as wagmiConfig,
} from "../wagmi";
// ============= ABIs =============
const DailyGMABI = [
  { type: 'function', name: 'gm', stateMutability: 'payable', inputs: [], outputs: [] },
  { type: 'function', name: 'gmFee', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'nextTokenId', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
] as const;
const DeployABI = [
  { inputs: [], stateMutability: "nonpayable", type: "constructor" },
  { inputs: [{ internalType: "address", name: "owner", type: "address" }], name: "OwnableInvalidOwner", type: "error" },
  { inputs: [{ internalType: "address", name: "account", type: "address" }], name: "OwnableUnauthorizedAccount", type: "error" },
  { anonymous: false, inputs: [{ indexed: false, internalType: "address", name: "contractAddress", type: "address" }, { indexed: false, internalType: "address", name: "owner", type: "address" }], name: "ContractDeployed", type: "event" },
  { anonymous: false, inputs: [{ indexed: true, internalType: "address", name: "previousOwner", type: "address" }, { indexed: true, internalType: "address", name: "newOwner", type: "address" }], name: "OwnershipTransferred", type: "event" },
  { inputs: [], name: "deploy", outputs: [], stateMutability: "payable", type: "function" },
  { inputs: [], name: "gmFee", outputs: [{ internalType: "uint256", name: "", type: "uint256" }], stateMutability: "view", type: "function" },
  { inputs: [{ internalType: "address", name: "user", type: "address" }], name: "getUserDeploymentCount", outputs: [{ internalType: "uint256", name: "", type: "uint256" }], stateMutability: "view", type: "function" },
  { inputs: [], name: "totalDeployments", outputs: [{ internalType: "uint256", name: "", type: "uint256" }], stateMutability: "view", type: "function" },
] as const;
const SBT_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }] },
] as const;
// ============= Constants =============
const SONEIUM_CHAIN_ID = 1868;
const SBT_CONTRACT_ADDRESS = '0x13DBC40aB0695a7c392BB6447f972995A71527f9';
// List of testnet chain IDs
const TESTNET_CHAIN_IDS: number[] = [
  liteforgeChain.id,
  ecochainChain.id,
  arcTestnetChain.id,
  giwaChain.id
];
// Function to check if a chain is testnet
const isTestnetChain = (chainId: number): boolean => {
  return TESTNET_CHAIN_IDS.includes(chainId);
};
const chains = [soneiumChain, 
  inkChain, 
  optimismChain, 
  baseChain, 
  unichainChain, 
  robinhoodChain,
  kiiChain, 
  monadChain, 
  megaethChain,
  bscChain,
  abstractChain,
  lineaChain,
  plumeChain,
  arbitrumChain,
  somniaChain, 
  katanaChain,
  modeChain,
  worldChain,
  liteforgeChain,
  ecochainChain,
  arcTestnetChain,
  giwaChain,
];
const EXPLORER_URLS: Record<number, string> = {
  [soneiumChain.id]: 'https://soneium.blockscout.com/tx/',
  [inkChain.id]: 'https://explorer.inkonchain.com/tx/',
  [optimismChain.id]: 'https://optimistic.etherscan.io/tx/',
  [baseChain.id]: 'https://basescan.org/tx/',
  [unichainChain.id]: 'https://uniscan.xyz/tx/',
  [robinhoodChain.id]: 'https://robinhoodchain.blockscout.com/tx/',
  [monadChain.id]: 'https://monadscan.com/tx/',
  [megaethChain.id]: 'https://megaeth.blockscout.com/tx/',
  [bscChain.id]: 'https://bscscan.com/tx/',
  [abstractChain.id]: 'https://abscan.org/tx/',
  [lineaChain.id]: 'https://lineascan.build/tx/',
  [plumeChain.id]: 'https://explorer.plume.org/tx/',
  [arbitrumChain.id]: 'https://arbiscan.io/tx/',
  [somniaChain.id]: 'https://explorer.somnia.network/tx/',
  [katanaChain.id]: 'https://explorer.katanarpc.com/tx/',
  [liteforgeChain.id]: 'https://liteforge.explorer.caldera.xyz/tx/',
  [ecochainChain.id]: 'https://maculatus-scan.x1eco.com/tx/',
  [arcTestnetChain.id]: 'https://testnet.arcscan.app/tx/',
  [giwaChain.id]: 'https://sepolia-explorer.giwa.io/',
  [worldChain.id]: 'https://worldchain-mainnet.explorer.alchemy.com/',
  [modeChain.id]: 'https://explorer.mode.network/',
  [kiiChain.id]: 'https://explorer.kiichain.io/tx/eth/',
  
};
const GM_CONTRACTS: Record<number, `0x${string}`> = {
  [soneiumChain.id]: '0x2aa8F86C5905f94e8B4d16B6Cd6A0a5e79131821',
  [inkChain.id]: '0x4aBAc309b992B5863d70A2EF4E81B52F05f26B4C',
  [optimismChain.id]: '0x489D39fF70e8ED45261D5353C0e999c2Da2FE132',
  [baseChain.id]: '0xbDf4dce745F5D945DF7Ed88681Df31bb17631692',
  [unichainChain.id]: '0xea36D3Ce511F3f91cfef12497DB3bd9611072314',
  [robinhoodChain.id]: '0x4A14077d1fa77dE42217EE48DED2099b83D714E1',
  [monadChain.id]: '0x992f77E78052Bc35a9209F5f153d1DA921A75Cd8',
  [megaethChain.id]: '0x01E5caF3235B8128C13c93c8F170d6fdF6F86a70',
  [bscChain.id]: '0xd326Cb7938454499aa7F0a3f66F657BdaFa9071c',
  [abstractChain.id]: '0xCF3Be362F59B8E67d487Ecb78F39107A5bC52122',
  [lineaChain.id]: '0xa0866b3D535985ea7d8e925a7A03cDDD37aB1a94',
  [plumeChain.id]: '0x10A1106a1597421ec0DF1709C13826611797C9b3',
  [arbitrumChain.id]: '0xB071EebE62589EF72F46Fc0563546fF60e31c96F',
  [somniaChain.id]: '0x8C4486b0Aa5AB4Fe1a1E7dCdacD45098D224899A',
  [katanaChain.id]: '0xc09349baBedf46CcbA46cB1F4C14d0b8f2fd5726',
  [liteforgeChain.id]: '0x53d3cFEf87fBC62b7f91e2577E8409a545814587',
  [ecochainChain.id]: '0x8f5F899667E301645491116ea2B79Be299c60cE4',
  [arcTestnetChain.id]: '0x5A7B96bFefE14E216E41D5E2FEF40E8dD47db0Ea',
  [giwaChain.id]: '0xc8Fa6657886B97b0D09De4A946c35A5aE10AdD48',
  [worldChain.id]: '0xEbb225CB1139497581870b15CF759EA79F0356CA',
  [modeChain.id]: '0x162f26083cA2B5405124fC532109b8b8B512951f',
  [kiiChain.id]: '0x16ba558fF1590bD36A7ba1D324f8d771544bF8Ac',
};

const DEPLOY_CONTRACTS: Record<number, `0x${string}`> = {
  [soneiumChain.id]: '0xc1966b48008B7153E9B7441F06b21Ef2E52014C4',
  [inkChain.id]: '0x45bE5f350D14faC218158Fd380283C18e8df6F2B',
  [optimismChain.id]: '0x56C4615c640773D6832CF27b6Dd37825Db267a70',
  [baseChain.id]: '0xd7DE83f3Be7e75dfF4e3cBA4cB64a6394a0E6299',
  [unichainChain.id]: '0x1e1322Deed86cC53031843f323F16415Ba0e9152',
  [robinhoodChain.id]: '0x6573bc9090BbCae309d2A3D95fDAC05617914000',
  [monadChain.id]: '0x6B126c96E5187d71EbB6EaA4d6cd225f382752cf',
  [megaethChain.id]: '0xabd30e8C2298F390e08Fe49E24917C6eC4542DD3',
  [bscChain.id]: '0x763B7E815C5d645a40df2A329FAd6516FC7cdEcA',
  [abstractChain.id]: '0x23dDe3aC6d9F6d47e2b781Db947cc9Be64Cf32cd',
  [lineaChain.id]: '0xada9f6A0AD0c4605b6F59C2AE99d395DA0198A23',
  [plumeChain.id]: '0xCafaD4695AAa566e23464afd7F9602249B0aB02C',
  [arbitrumChain.id]: '0x5e01A9b2BCc4F78A4A247CA2cAC94B0Fa4F21cA0',
  [somniaChain.id]: '0x323A89Ce7Af62299F586419938FB4a84c4C30f67',
  [katanaChain.id]: '0x64B41a111645a85eDD7cC8587BA5261053aE58A2',
  [liteforgeChain.id]: '0xC8538F3b792D58d8D829fAfFC3AfFf3D8F410047',
  [ecochainChain.id]: '0x55231Bc7686c280f9EA6d7ddf963B2606E3D93aF',
  [arcTestnetChain.id]: '0x428066D90a5e59a9025DCFEA5edF81b02Ce6040D',
  [giwaChain.id]: '0x6573bc9090BbCae309d2A3D95fDAC05617914000',
  [worldChain.id]: '0xd7109d454872D72e80138B65676AA67613EdE1A6',
  [modeChain.id]: '0xd4501d4246aCE784698939a9220F203c3A2c6695',
  [kiiChain.id]: '0x44c786a84204954cC0255649492492C5620160E2',
};

const TWITTER_LINKS: Record<number, string> = {
  [soneiumChain.id]: 'https://twitter.com/soneium',
  [inkChain.id]: 'https://twitter.com/inkonchain',
  [optimismChain.id]: 'https://twitter.com/optimism',
  [baseChain.id]: 'https://twitter.com/base',
  [unichainChain.id]: 'https://twitter.com/unichain',
  [robinhoodChain.id]: 'https://twitter.com/RobinhoodApp',
  [monadChain.id]: 'https://twitter.com/monad_xyz',
  [megaethChain.id]: 'https://x.com/megaeth',
  [bscChain.id]: 'https://twitter.com/BNBCHAIN',
  [abstractChain.id]: 'https://twitter.com/AbstractChain',
  [lineaChain.id]: 'https://twitter.com/LineaBuild',
  [plumeChain.id]: 'https://twitter.com/plumenetwork',
  [arbitrumChain.id]: 'https://twitter.com/arbitrum',
  [somniaChain.id]: 'https://twitter.com/Somnia_Network',
  [katanaChain.id]: 'https://twitter.com/katana',
  [liteforgeChain.id]: 'https://x.com/LitecoinVM',
  [ecochainChain.id]: 'https://x.com/X1_EcoChain',
  [arcTestnetChain.id]: 'https://twitter.com/arc',
  [giwaChain.id]: 'https://x.com/GIWA_by_Upbit',
  [worldChain.id]: 'https://x.com/world_chain_',
  [modeChain.id]: 'https://x.com/modenetwork',
  [kiiChain.id]: 'https://x.com/KiiChainio',
};

const DEFAULT_TWITTER_LINK = 'https://x.com/gm_agent_xyz';
// Bridge — same site, different page. Shown on every card regardless of balance.
// Internal route (React Router), not an external URL — navigated to with useNavigate
// instead of a full page reload via <a href>.
const BRIDGE_PATH = '/bridge';
// Faucet links — only shown on testnet cards. Replace with your preferred faucet
// if you'd rather point users somewhere else.
const FAUCET_LINKS: Record<number, string> = {
  [liteforgeChain.id]: 'https://liteforge.hub.caldera.xyz',
  [ecochainChain.id]: 'https://testnet.x1ecochain.com',
  [arcTestnetChain.id]: 'https://faucet.circle.com',
  [giwaChain.id]: 'https://faucet.giwa.io',
};
// Cards Colour
const chainMetadata: Record<number, { color: string; gradient: string; glowColor: string }> = {
  [soneiumChain.id]: {
    color: '#0997e9',
    gradient: 'linear(135deg, #035381, #067abd, #0babf5)',
    glowColor: 'rgba(8, 156, 241, 0.35)',
  },
  [inkChain.id]: {
    color: '#c026d3',
    gradient: 'linear(135deg, #7c3aed, #c026d3, #e879f9)',
    glowColor: 'rgba(192,38,211,0.35)',
  },
  [optimismChain.id]: {
    color: '#ff0420',
    gradient: 'linear(135deg, #cc0000, #ff0420, #ff6b6b)',
    glowColor: 'rgba(255,4,32,0.35)',
  },
  [baseChain.id]: {
    color: '#2563eb',
    gradient: 'linear(135deg, #1d4ed8, #2563eb, #60a5fa)',
    glowColor: 'rgba(37,99,235,0.35)',
  },
  [unichainChain.id]: {
    color: '#f72585',
    gradient: 'linear(135deg, #c2185b, #f72585, #ff6eb4)',
    glowColor: 'rgba(247,37,133,0.35)',
  },
  [robinhoodChain.id]: {
    color: '#7ef014',
    gradient: 'linear(135deg, #6cd814, #78eb0c, #96ec0c)',
    glowColor: 'rgba(32, 233, 42, 0.35)',
  },
  [monadChain.id]: {
    color: '#640fec',
    gradient: 'linear(135deg, #5f0fe0, #6b1fe4, #6607d3)',
    glowColor: 'rgba(106, 29, 194, 0.35)',
  },
  [megaethChain.id]: {
    color: '#737a7e',
    gradient: 'linear(135deg, #899297, #818586, #b8c0c2)',
    glowColor: 'rgba(110, 112, 114, 0.35)',
  },
  [bscChain.id]: {
    color: '#d8b908',
    gradient: 'linear(135deg, #9c6806, #e48d0a, #e0d208)',
    glowColor: 'rgba(219, 146, 9, 0.35)',
  },
  [abstractChain.id]: {
    color: '#49d608',
    gradient: 'linear(135deg, #078039, #07c521, #65ee09)',
    glowColor: 'rgba(27, 211, 10, 0.35)',
  },
  [lineaChain.id]: {
    color: '#0fc4e4',
    gradient: 'linear(135deg, #0bb8b8, #0dcfe9, #09e7e7)',
    glowColor: 'rgba(7, 193, 240, 0.35)',
  },
  [plumeChain.id]: {
    color: '#e26b0a',
    gradient: 'linear(135deg, #d4660b, #ce800c, #e29609)',
    glowColor: 'rgba(211, 117, 11, 0.35)',
  },
  [arbitrumChain.id]: {
    color: '#67aaf9',
    gradient: 'linear(135deg, #1d5eaa, #3990ed, #86c3ff)',
    glowColor: 'rgba(57,144,237,0.28)',
  },
  [somniaChain.id]: {
    color: '#620aee',
    gradient: 'linear(135deg, #440ae4, #6a07db, #9d09e2)',
    glowColor: 'rgba(78, 13, 231, 0.35)',
  },
  [katanaChain.id]: {
    color: '#06a362',
    gradient: 'linear(135deg, #0d81e0, #0bda84, #36e40b)',
    glowColor: 'rgba(8, 231, 175, 0.35)',
  },
  [liteforgeChain.id]: {
    color: '#8e9097',
    gradient: 'linear(135deg, #24244d, #504497, #d1cfec)',
    glowColor: 'rgba(78, 70, 126, 0.35)',
  },
  [ecochainChain.id]: {
    color: '#099b21',
    gradient: 'linear(135deg, #057c05, #06c43f, #51e70c)',
    glowColor: 'rgba(27, 187, 12, 0.35)',
  },
  [arcTestnetChain.id]: {
    color: '#053c70',
    gradient: 'linear(135deg, #033658, #37a8e9, #82c5da)',
    glowColor: 'rgba(6, 151, 161, 0.35)',
  },
  [giwaChain.id]: {
    color: '#b5f3f3',
    gradient: 'linear(135deg, #202122, #92989b, #e7eef0)',
    glowColor: 'rgba(217, 232, 233, 0.35)',
  },
  [worldChain.id]: {
    color: '#c2dfdf',
    gradient: 'linear(135deg, #5e6063, #aab1b4, #f0f4f5)',
    glowColor: 'rgba(218, 240, 241, 0.35)',
  },
  [modeChain.id]: {
    color: '#b0ec09',
    gradient: 'linear(135deg, #84a707, #a5c908, #d3f705)',
    glowColor: 'rgba(168, 235, 11, 0.35)',
  },
  [kiiChain.id]: {
    color: '#503d69',
    gradient: 'linear(135deg, #2f233d, #654c81, #8c7ba8)',
    glowColor: 'rgba(80, 59, 95, 0.35)',
  },
};
// ============= Multicall layout =============
// Every chain contributes a fixed number of entries to the batched
// `useReadContracts` call below. These offsets describe where each value
// lives inside the flat results array so we can look it up by index instead
// of running a separate RPC read per card.
//
// IMPORTANT: this page reads ONLY the fee for GM and Deploy per chain — no
// on-chain counting of GMs/deploys/users anymore, to keep the page fast.
const GLOBAL_FIELDS_PER_CHAIN = 2; // [gmFee, deployFee]
// ============= Types =============
interface TxSuccess {
  hash: string;
  chainName: string;
  chainId: number;
  type: 'gm' | 'deploy';
  isExempt: boolean;
  status: 'pending' | 'confirmed' | 'unverified' | 'reverted';
}
type LoadingPhase = 'switching' | 'sending' | 'confirming';
// ============= Small helpers =============
// Creates/updates a <meta> tag in <head> — used for the Open Graph tags below.
// Kept dependency-free (no react-helmet) so it works regardless of what's
// already set up in the project.
const upsertMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};
// ============= Chain-switch reliability helpers =============
// Root cause of the "current chain of the wallet does not match the target chain"
// error even though the switch actually goes through: the wallet/provider reports its
// new chainId a little *after* `switchChain` resolves, so the very next `writeContract`
// call still sees the old chain for a brief moment. Two things fix this:
//  1) After asking the wallet to switch, poll the *actual* connector state (not a React
//     hook, which can lag a render behind) until it reports the target chain.
//  2) If the write still throws a chain-mismatch error, resync once and retry
//     automatically — the user never sees it or has to click again.
const isChainMismatchError = (error: any): boolean => {
  const msg = `${error?.shortMessage || error?.message || ''}`.toLowerCase();
  return (
    msg.includes('does not match the target chain') ||
    msg.includes('does not match') ||
    msg.includes('chain mismatch') ||
    msg.includes('chainmismatch')
  );
};
const ensureWalletOnChain = async (targetChainId: number, timeoutMs = 10000): Promise<boolean> => {
  if (getAccount(wagmiConfig).chainId === targetChainId) return true;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (getAccount(wagmiConfig).chainId === targetChainId) return true;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return getAccount(wagmiConfig).chainId === targetChainId;
};
// ============= Specific error messages =============
// Instead of dumping the raw contract/wallet error at the user, this maps the most
// common failure patterns to a clear title + actionable description. Returns null for
// user-initiated cancellations, which stay silent (same as before).
const isUserRejection = (error: any): boolean => {
  const msg = `${error?.shortMessage || error?.message || ''}`.toLowerCase();
  return (
    msg.includes('user rejected') ||
    msg.includes('user denied') ||
    msg.includes('rejected the request') ||
    msg.includes('request rejected')
  );
};
const getErrorDetails = (error: any, type: 'gm' | 'deploy'): { title: string; description: string } | null => {
  if (isUserRejection(error)) return null;
  const raw = `${error?.shortMessage || error?.message || ''}`;
  const msg = raw.toLowerCase();
  const actionWord = type === 'gm' ? 'GM' : 'deploy';
  if (msg.includes('insufficient funds') || msg.includes('exceeds balance') || msg.includes("doesn't have enough")) {
    return {
      title: 'Insufficient Funds',
      description: `You don't have enough balance to cover the fee and gas for this ${actionWord}. Top up your wallet on this network and try again.`,
    };
  }
  if (isChainMismatchError(error)) {
    return {
      title: 'Network Switch Issue',
      description: 'Your wallet didn\'t fully switch networks in time. Please wait a moment and try again.',
    };
  }
  if (msg.includes('nonce too low') || msg.includes('already known') || msg.includes('replacement transaction underpriced')) {
    return {
      title: 'Transaction Already Pending',
      description: 'You already have a pending transaction on this network. Wait for it to confirm, then try again.',
    };
  }
  if (msg.includes('execution reverted') || msg.includes('reverted')) {
    return {
      title: 'Transaction Reverted',
      description: `The contract rejected this ${actionWord}. Double-check the fee amount shown on the card and try again.`,
    };
  }
  if (
    msg.includes('timeout') ||
    msg.includes('failed to fetch') ||
    msg.includes('internal json-rpc error') ||
    msg.includes('network error') ||
    msg.includes('too many requests') ||
    msg.includes('429') ||
    msg.includes('503')
  ) {
    return {
      title: 'Network Congested',
      description: 'The RPC endpoint seems busy right now. Please wait a few seconds and try again.',
    };
  }
  return {
    title: type === 'gm' ? 'GM Failed' : 'Deploy Failed',
    description: raw.split('\n')[0] || 'Something went wrong. Please try again.',
  };
};
// ============= Local streak tracker =============
// Tracks, purely on this device (localStorage), which calendar days the connected
// wallet has done a GM or a Deploy on each chain. No server, no RPC — it just marks
// today's date under the chain whenever an action confirms successfully.
const STREAK_STORAGE_KEY = 'gm_deploy_streak_v1';
type StreakData = Record<string, string[]>; // chainId (as string) -> ["YYYY-MM-DD", ...]
const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const getTodayKey = () => toDateKey(new Date());
const loadStreakData = (): StreakData => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};
const recordStreakActivity = (chainId: number) => {
  if (typeof window === 'undefined') return;
  try {
    const data = loadStreakData();
    const key = String(chainId);
    const today = getTodayKey();
    const existing = data[key] || [];
    if (!existing.includes(today)) {
      data[key] = [...existing, today];
      window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    /* best-effort only — never block a transaction over this */
  }
};
// Builds a proper calendar-month grid: `null` for the leading/trailing blanks needed to
// align day 1 under its actual weekday, and the day number (1..daysInMonth) otherwise.
// Weeks start on Monday. Automatically produces 28/29/30/31 day cells depending on month.
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const getMonthGrid = (year: number, monthIndex: number): (number | null)[] => {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekdayIndex = (firstOfMonth.getDay() + 6) % 7; // 0 = Monday
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekdayIndex; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};
// Consecutive days counting back from today with at least one activity date in `dates`.
const computeCurrentStreak = (dates: string[]): number => {
  const set = new Set(dates);
  let streak = 0;
  const cursor = new Date();
  // Allow "today not done yet" to not zero out yesterday's streak.
  if (!set.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (set.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
};


// ==========================================================================
// Refined Edition — presentation components
// ==========================================================================
type GMChain = (typeof chains)[number];
type NetworkFilter = 'all' | 'mainnet' | 'testnet';
const getChainMeta = (chainId: number) =>
  chainMetadata[chainId] || chainMetadata[SONEIUM_CHAIN_ID];

const getNativeSymbol = (chainId: number) =>
  chains.find((chain) => chain.id === chainId)?.nativeCurrency.symbol || 'ETH';

const getNativeDecimals = (chainId: number) =>
  chains.find((chain) => chain.id === chainId)?.nativeCurrency.decimals || 18;

const formatNative = (value: bigint, chainId: number) =>
  formatUnits(value, getNativeDecimals(chainId));

function formatCompactNative(value: bigint, chainId: number, precision = 8) {
  const full = formatNative(value, chainId);
  const [whole, fraction = ''] = full.split('.');
  if (fraction.length <= precision) return full;
  const visible = fraction.slice(0, precision).replace(/0+$/, '');
  if (whole === '0' && !visible && value > 0n) {
    return '< 0.' + '0'.repeat(precision - 1) + '1';
  }
  return (visible ? whole + '.' + visible : whole) + '…';
}

function getAllRecordedDates(data: StreakData) {
  return Array.from(new Set(Object.values(data).flat()));
}

function ChainLogo({
  chain,
  className = '',
}: {
  chain?: GMChain;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [chain?.id]);
  return chain && chain.iconUrl && !failed ? (
    <img
      className={className}
      src={chain.iconUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  ) : (
    <FiGlobe className={className} aria-hidden="true" />
  );
}

// URL fragments are the source of truth for the selected action. Previously shared
// action query parameters still work, but an explicit action fragment takes priority.
function getGMTabIndex(hash: string, searchParams: URLSearchParams): number {
  const action = hash.slice(1).toLowerCase();
  if (action === 'gm') return 0;
  if (action === 'deploy') return 1;
  return searchParams.get('action')?.trim().toLowerCase() === 'deploy' ? 1 : 0;
}

function getGMTabLocation(pathname: string, search: string, index: number) {
  const params = new URLSearchParams(search);
  params.delete('action');
  const query = params.toString();
  return {
    pathname,
    search: query ? '?' + query : '',
    hash: index === 1 ? '#deploy' : '#gm',
  };
}

function resolveGMChainName(chainParam: string | null): string {
  if (!chainParam) return '';
  const normalized = chainParam.trim().toLowerCase().replace(/\s+/g, '');
  return chains.find(
    (chain) => chain.name.toLowerCase().replace(/\s+/g, '') === normalized ||
      String(chain.id) === normalized
  )?.name ?? '';
}

// The workspace shortcuts should not overwrite the action fragment.
function scrollToGMWorkspace(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.button !== 0 || event.ctrlKey || event.metaKey ||
    event.shiftKey || event.altKey || event.defaultPrevented
  ) return;
  const workspace = document.getElementById('gm-workspace');
  if (!workspace) return;
  event.preventDefault();
  workspace.focus({ preventScroll: true });
  workspace.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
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

function WalletControls() {
  return (
    <ConnectButton.Custom>
      {({
        account,
        chain,
        mounted,
        openAccountModal,
        openChainModal,
        openConnectModal,
      }) => {
        if (!mounted) {
          return <div className="gm-wallet-placeholder" aria-hidden="true" />;
        }
        if (!account || !chain) {
          return (
            <button
              type="button"
              className="gm-wallet-button gm-wallet-connect"
              onClick={openConnectModal}
              aria-label="Connect wallet"
            >
              <FiCreditCard />
              <span className="gm-wallet-connect-full">Connect wallet</span>
              <span className="gm-wallet-connect-short">Connect</span>
              <FiArrowRight className="gm-wallet-chevron" />
            </button>
          );
        }
        return (
          <>
            <button
              type="button"
              className="gm-wallet-button gm-wallet-network"
              onClick={openChainModal}
              title={chain.name}
              aria-label={chain.unsupported ? 'Switch network' : 'Change network: ' + chain.name}
            >
              {chain.unsupported ? <FiAlertTriangle /> : (
                chain.iconUrl ? <img src={chain.iconUrl} alt="" /> : <FiGlobe />
              )}
              <span>{chain.unsupported ? 'Switch network' : chain.name}</span>
              <FiChevronDown className="gm-wallet-chevron" />
            </button>
            <button
              type="button"
              className="gm-wallet-button gm-wallet-account"
              onClick={openAccountModal}
              aria-label={'Open wallet account: ' + account.displayName}
            >
              <FiCreditCard />
              <span>{account.displayName}</span>
              <FiChevronDown className="gm-wallet-chevron" />
            </button>
          </>
        );
      }}
    </ConnectButton.Custom>
  );
}

function PageHeader({ navigate }: { navigate: (path: string) => void }) {
  return (
    <header className="gm-header">
      <div className="gm-shell gm-header-inner">
        <div className="gm-header-identity">
          <RouteLink to="/" navigate={navigate} className="gm-back">
            <FiArrowLeft />
            <span>Back</span>
          </RouteLink>
          <RouteLink to="/" navigate={navigate} className="gm-brand">
            <img src="/agent.png" alt="" />
            <div className="gm-brand-copy">
              <strong>Agent <span>Protocol</span></strong>
              <small>GM &amp; Deploy</small>
            </div>
          </RouteLink>
        </div>

        <nav className="gm-nav" aria-label="Primary navigation">
          <RouteLink to="/" navigate={navigate} className="gm-nav-link">
            <FiHome />
            <span>Overview</span>
          </RouteLink>
          <RouteLink to="/gmorning" navigate={navigate} current className="gm-nav-link gm-nav-current">
            <FiSun />
            <span>GMorning</span>
          </RouteLink>
          <RouteLink to="/bridge" navigate={navigate} className="gm-nav-link">
            <FiRepeat />
            <span>Bridge</span>
          </RouteLink>
          <i className="gm-nav-divider" aria-hidden="true" />
          <RouteLink to="/tokenized-ip" navigate={navigate} className="gm-nav-link gm-nav-ip">
            <FiLayers />
            <span>Tokenized IP</span>
            <FiArrowUpRight className="gm-nav-arrow" />
          </RouteLink>
        </nav>

        <div className="gm-wallet">
          <WalletControls />
        </div>
      </div>
    </header>
  );
}

function StreakOverview({
  data,
  onOpen,
}: {
  data: StreakData;
  onOpen: () => void;
}) {
  const allDates = useMemo(() => getAllRecordedDates(data), [data]);
  const allDaySet = useMemo(() => new Set(allDates), [allDates]);
  const streak = computeCurrentStreak(allDates);
  const todayKey = getTodayKey();
  const recentDates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - index));
    return {
      key: toDateKey(day),
      label: day.toLocaleDateString('en-US', { weekday: 'short' }),
      date: day.getDate(),
    };
  });

  return (
    <aside className="gm-streak-preview" aria-label="Local activity streak">
      <div className="gm-streak-top">
        <FiCalendar className="gm-streak-heading-icon" />
        <div>
          <h2>Your activity streak</h2>
          <p>Tracked locally on this device</p>
        </div>
        <button type="button" className="gm-streak-link" onClick={onOpen} aria-label="Open streak calendar">
          <span>Calendar</span><FiArrowUpRight />
        </button>
      </div>
      <div className="gm-streak-value">
        <div>
          <strong>{streak}</strong>
          <span> {streak === 1 ? 'day' : 'days'}</span>
        </div>
        <span className={allDaySet.has(todayKey) ? 'gm-today gm-today-complete' : 'gm-today'}>
          {allDaySet.has(todayKey) ? <FiCheckCircle /> : <FiClock />}
          {allDaySet.has(todayKey) ? 'Today completed' : 'No activity today'}
        </span>
      </div>
      <div className="gm-mini-calendar">
        {recentDates.map((day) => {
          const done = allDaySet.has(day.key);
          const isToday = day.key === todayKey;
          return (
            <div
              key={day.key}
              className={'gm-mini-day' + (done ? ' gm-mini-done' : '') + (isToday ? ' gm-mini-today' : '')}
              aria-label={day.key + (done ? ' activity recorded' : ' no recorded activity')}
              aria-current={isToday ? 'date' : undefined}
            >
              <span>{day.label}</span>
              <i>{done ? <FiCheck /> : day.date}</i>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function Hero({
  count,
  isConnected,
  activeChain,
  localStreak,
  onStreak,
}: {
  count: number;
  isConnected: boolean;
  activeChain?: GMChain;
  localStreak: StreakData;
  onStreak: () => void;
}) {
  return (
    <section className="gm-hero" aria-labelledby="gm-title">
      <div className="gm-hero-content">
        <div className="gm-eyebrow">
          <FiGlobe className="gm-eyebrow-icon" />
          <span>Multi-chain activity</span>
          <span className="gm-eyebrow-line" />
          <span className="gm-eyebrow-network">
            {isConnected && activeChain ? (
              <><ChainLogo chain={activeChain} /><span>{activeChain.name}</span></>
            ) : (
              <><FiLayers /><span>{count} networks</span></>
            )}
          </span>
        </div>
        <h1 id="gm-title">
          Say GM. <span>Build on-chain.</span>
        </h1>
        <p>Record daily GM activity and deploy smart contracts on supported networks, directly from your wallet.</p>
        <a href="#gm-workspace" onClick={scrollToGMWorkspace} className="gm-hero-link">
          Explore networks <FiArrowDown />
        </a>
      </div>
      <StreakOverview data={localStreak} onOpen={onStreak} />
    </section>
  );
}

function NetworkSummary({
  total,
  testnets,
  connected,
  onConnect,
}: {
  total: number;
  testnets: number;
  connected: boolean;
  onConnect?: () => void;
}) {
  return (
    <section className="gm-overview-line" aria-label="Supported networks">
      <div className="gm-overview-counts">
        <span className="gm-overview-total"><FiGlobe /><strong>{total}</strong> supported networks</span>
        <span className="gm-overview-metric"><i className="gm-mainnet-dot" /><strong>{total - testnets}</strong> Mainnets</span>
        <span className="gm-overview-metric"><i className="gm-testnet-dot" /><strong>{testnets}</strong> Testnets</span>
      </div>
      {!connected && (
        <button type="button" className="gm-overview-connect" onClick={onConnect}><FiCreditCard /> Connect wallet <FiArrowRight /></button>
      )}
    </section>
  );
}

function FeeDisplay({
  fee,
  isExempt,
  chainId,
  isLoading,
  hasError,
  onRetry,
}: {
  fee: bigint;
  isExempt: boolean;
  chainId: number;
  isLoading?: boolean;
  hasError?: boolean;
  onRetry: () => void;
}) {
  const symbol = getNativeSymbol(chainId);
  if (isExempt) {
    return (
      <div className="gm-fee-value gm-fee-exempt">
        {!isLoading && !hasError && fee > 0n && (
          <del title={formatNative(fee, chainId) + ' ' + symbol}>
            {formatCompactNative(fee, chainId)} {symbol}
          </del>
        )}
        <strong><FiCheckCircle /> Free</strong>
      </div>
    );
  }
  if (hasError) {
    return (
      <button type="button" className="gm-fee-retry" onClick={onRetry} title="Retry fee verification">
        <FiRefreshCw /> Retry fee
      </button>
    );
  }
  if (isLoading) {
    return <span className="gm-fee-loading" role="status" aria-label="Loading protocol fee" />;
  }
  return (
    <div className="gm-fee-value" title={formatNative(fee, chainId) + ' ' + symbol}>
      <strong>{formatCompactNative(fee, chainId)}</strong>
      <span>{symbol}</span>
    </div>
  );
}

function NetworkCard({
  chain,
  index,
  type,
  isLoading,
  isGlobalLoading,
  loadingPhase,
  onAction,
  onRetry,
  fee,
  twitterUrl,
  hasSBT,
  isCheckingSBT,
  isConnected,
  isCurrentNetwork,
  isFeeLoading,
  hasFeeError,
  balance,
  isBalanceLoading,
}: {
  chain: GMChain;
  index: number;
  type: 'gm' | 'deploy';
  isLoading: boolean;
  isGlobalLoading: boolean;
  loadingPhase?: LoadingPhase | null;
  onAction: () => void;
  onRetry: () => void;
  fee: bigint;
  twitterUrl: string;
  hasSBT: boolean;
  isCheckingSBT: boolean;
  isConnected: boolean;
  isCurrentNetwork: boolean;
  isFeeLoading?: boolean;
  hasFeeError?: boolean;
  balance?: bigint;
  isBalanceLoading?: boolean;
}) {
  const meta = getChainMeta(chain.id);
  const isSoneium = chain.id === SONEIUM_CHAIN_ID;
  const isExempt = isSoneium && hasSBT;
  const isTestnet = isTestnetChain(chain.id);
  const isGM = type === 'gm';
  const Symbol = isGM ? FiSun : FiCode;
  const symbol = getNativeSymbol(chain.id);
  const { openConnectModal } = useConnectModal();
  const navigate = useNavigate();
  const toast = useToast();

  const hasInsufficientBalance =
    isConnected &&
    !isExempt &&
    !isFeeLoading &&
    !hasFeeError &&
    !isBalanceLoading &&
    balance !== undefined &&
    balance < fee;

  const awaitingFee = !isExempt && !!(isFeeLoading || hasFeeError);
  const checkingSBT = isSoneium && isCheckingSBT;
  const disabled = isLoading || isGlobalLoading ||
    (isConnected && (hasInsufficientBalance || awaitingFee || checkingSBT));

  const phaseLabel: Record<LoadingPhase, string> = {
    switching: 'Switching network…',
    sending: 'Confirm in wallet…',
    confirming: 'Confirming on-chain…',
  };

  let buttonLabel = isGM ? 'Send GM' : 'Deploy contract';
  if (!isConnected) buttonLabel = 'Connect wallet';
  else if (isLoading) buttonLabel = phaseLabel[loadingPhase || 'sending'];
  else if (hasInsufficientBalance) buttonLabel = 'Insufficient balance';
  else if (hasFeeError && !isExempt) buttonLabel = 'Fee unavailable';
  else if (isFeeLoading && !isExempt) buttonLabel = 'Checking fee…';
  else if (checkingSBT) buttonLabel = 'Checking benefits…';
  else if (isGlobalLoading) buttonLabel = 'Transaction in progress';

  async function handleShare() {
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set('chainId', String(chain.id));
    url.hash = type;
    try {
      await navigator.clipboard.writeText(url.toString());
      toast({
        title: 'Link copied',
        description: `Shareable link for ${chain.name} copied to clipboard.`,
        status: 'success',
        duration: 3000,
        isClosable: true,
        position: 'top-right',
      });
    } catch {
      toast({
        title: 'Could not copy link',
        status: 'error',
        duration: 3000,
        isClosable: true,
        position: 'top-right',
      });
    }
  }

  return (
    <article
      className={'gm-network-card' + (isCurrentNetwork ? ' gm-network-current' : '')}
      data-chain-id={chain.id}
      data-network-type={isTestnet ? 'testnet' : 'mainnet'}
      data-action={type}
      style={{
        '--chain': meta.color,
        '--chain-glow': meta.glowColor,
        '--enter-delay': Math.min(index, 9) * 30 + 'ms',
      } as CSSProperties}
    >
      <div className="gm-card-header">
        <span className="gm-chain-emblem">
          <ChainLogo chain={chain} />
        </span>
        <div className="gm-card-name">
          <h3 title={chain.name}>{chain.name}</h3>
          <span>Chain ID {chain.id}</span>
        </div>
        <button
          type="button"
          className="gm-icon-button gm-share"
          title={'Copy link to ' + chain.name}
          aria-label={'Copy link to ' + chain.name}
          onClick={() => void handleShare()}
        >
          <FiLink />
        </button>
      </div>

      <div className="gm-card-statuses">
        <span className={'gm-network-badge' + (isTestnet ? ' gm-testnet' : '')}>
          <i />
          {isTestnet ? 'Testnet' : 'Mainnet'}
        </span>
        {isCurrentNetwork && (
          <span className="gm-current-badge"><FiCheck /> Connected</span>
        )}
        {isExempt && (
          <span className="gm-exempt-badge" title="Soneium SBT protocol fee exemption"><FiShield /> SBT</span>
        )}
      </div>

      <div className="gm-card-finance">
        <div className="gm-finance-row">
          <span>Protocol fee</span>
          <FeeDisplay
            fee={fee}
            chainId={chain.id}
            isExempt={isExempt}
            isLoading={isFeeLoading}
            hasError={hasFeeError}
            onRetry={onRetry}
          />
        </div>
        <div className="gm-finance-row gm-balance-row">
          <span>Wallet balance</span>
          {!isConnected ? (
            <span className="gm-balance-muted">—</span>
          ) : isBalanceLoading ? (
            <span className="gm-fee-loading gm-balance-loading" role="status" aria-label="Loading balance" />
          ) : balance === undefined ? (
            <span className="gm-balance-muted">Unavailable</span>
          ) : (
            <strong
              className={hasInsufficientBalance ? 'gm-balance-warning' : ''}
              title={formatNative(balance, chain.id) + ' ' + symbol}
            >
              {formatCompactNative(balance, chain.id, 6)} <small>{symbol}</small>
            </strong>
          )}
        </div>
      </div>

      <div className="gm-card-actions">
        <button
          type="button"
          className="gm-action-button"
          data-state={!isConnected ? 'connect' : isLoading ? 'pending' : disabled ? 'disabled' : 'ready'}
          disabled={disabled}
          aria-busy={isLoading}
          aria-label={buttonLabel + ' · ' + chain.name}
          onClick={() => {
            if (!isConnected) {
              openConnectModal?.();
              return;
            }
            onAction();
          }}
        >
          {isLoading ? <FiRefreshCw className="gm-spin" /> : <Symbol />}
          <span>{buttonLabel}</span>
          {!isLoading && <FiArrowRight className="gm-action-arrow" />}
        </button>

        <div className="gm-card-utilities">
          {isTestnet ? (
            <a href={FAUCET_LINKS[chain.id]} target="_blank" rel="noopener noreferrer" className="gm-utility" title={'Faucet for ' + chain.name}>
              <FiZap /><span>Faucet</span><FiArrowUpRight />
            </a>
          ) : (
            <RouteLink to={BRIDGE_PATH} navigate={navigate} className="gm-utility">
              <FiRepeat /><span>Bridge</span><FiArrowUpRight />
            </RouteLink>
          )}
          <a href={twitterUrl} target="_blank" rel="noopener noreferrer" className="gm-utility" title={'Follow ' + chain.name + ' on X'}>
            <FaXTwitter /><span>Community</span><FiArrowUpRight />
          </a>
        </div>
      </div>
    </article>
  );
}

function NetworkToolbar({
  query,
  onSearch,
  onClear,
  filter,
  onFilter,
  shown,
  total,
  busy,
}: {
  query: string;
  onSearch: (value: string) => void;
  onClear: () => void;
  filter: NetworkFilter;
  onFilter: (filter: NetworkFilter) => void;
  shown: number;
  total: number;
  busy: boolean;
}) {
  const filters: { value: NetworkFilter; label: string }[] = [
    { value: 'all', label: 'All networks' },
    { value: 'mainnet', label: 'Mainnet' },
    { value: 'testnet', label: 'Testnet' },
  ];
  return (
    <div className="gm-toolbar">
      <div className="gm-toolbar-heading">
        <h2>Choose a network</h2>
        <span role="status" aria-live="polite">
          {shown} of {total} networks
          {busy && <span className="gm-toolbar-pending"><FiRefreshCw className="gm-spin" /> Transaction in progress</span>}
        </span>
      </div>

      <div className="gm-toolbar-controls">
        <div className="gm-filter" role="group" aria-label="Network type">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => onFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="gm-search">
          <FiSearch />
          <input
            type="search"
            placeholder="Search network or chain ID…"
            aria-label="Search network or chain ID"
            value={query}
            onChange={(event) => onSearch(event.target.value)}
          />
          {query && (
            <button type="button" onClick={onClear} aria-label="Clear search">
              <FiX />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyNetworks({ query, onReset }: { query: string; onReset: () => void }) {
  return (
    <div className="gm-empty">
      <span className="gm-empty-icon"><FiSearch /></span>
      <h3>No matching networks</h3>
      <p>{query ? `No network matches “${query}”.` : 'No networks match your filters.'}</p>
      <button type="button" className="gm-quiet-button" onClick={onReset}>
        <FiRefreshCw /> Reset filters
      </button>
    </div>
  );
}

function SBTIndicator() {
  return (
    <span className="gm-sbt-inline">
      <FiShield />
      <strong>Soneium SBT</strong>
      <span className="gm-sbt-separator" aria-hidden="true">·</span>
      <span>Protocol fee exempt <span className="gm-sbt-gas">(gas applies)</span></span>
    </span>
  );
}

function InfoSection() {
  return (
    <section className="gm-guide" aria-labelledby="gm-guide-title">
      <h2 id="gm-guide-title">About GM &amp; Deploy</h2>
      <div className="gm-guide-grid">
        <article className="gm-guide-item gm-guide-gm">
          <FiSun className="gm-guide-item-icon" />
          <div>
            <h3>Say GM</h3>
            <p>Send an on-chain greeting. Confirmed transactions contribute to your local activity streak.</p>
          </div>
        </article>
        <article className="gm-guide-item gm-guide-deploy">
          <FiCode className="gm-guide-item-icon" />
          <div>
            <h3>Deploy a contract</h3>
            <p>Submit a deployment through the selected network's deployment contract, without manual configuration.</p>
          </div>
        </article>
        <article className="gm-guide-item gm-guide-wallet">
          <FiShield className="gm-guide-item-icon" />
          <div>
            <h3>Soneium SBT benefits</h3>
            <p>SBT holders are exempt from the GM and Deploy protocol fees on Soneium. Network gas still applies.</p>
          </div>
        </article>
      </div>
    </section>
  );
}

function Footer({ navigate }: { navigate: (path: string) => void }) {
  return (
    <footer className="gm-footer">
      <RouteLink to="/" navigate={navigate} className="gm-brand gm-footer-brand">
        <img src="/agent.png" alt="" />
        <div className="gm-brand-copy">
          <strong>Agent <span>Protocol</span></strong>
          <small>© {new Date().getFullYear()} · Powered by SilviuASY</small>
        </div>
      </RouteLink>
      <div className="gm-footer-links">
        <RouteLink to="/" navigate={navigate}>Overview</RouteLink>
        <RouteLink to="/tokenized-ip" navigate={navigate}>Tokenized IP</RouteLink>
        <RouteLink to="/bridge" navigate={navigate}>Bridge</RouteLink>
        <a href="https://docs.gm-agent.xyz" target="_blank" rel="noopener noreferrer">Docs <FiArrowUpRight /></a>
      </div>
      <span className="gm-footer-network"><img src="/soneium.png" alt="" /> Built on Soneium</span>
    </footer>
  );
}

// ==========================================================================
// Transaction status dialog — no success claim before a verified receipt.
// ==========================================================================
function TxSuccessModal({
  isOpen,
  onClose,
  tx,
}: {
  isOpen: boolean;
  onClose: () => void;
  tx: TxSuccess | null;
}) {
  if (!tx) return null;
  const chain = chains.find((item) => item.id === tx.chainId);
  const meta = getChainMeta(tx.chainId);
  const isConfirmed = tx.status === 'confirmed';
  const isReverted = tx.status === 'reverted';
  const isPending = tx.status === 'pending';
  const explorer = EXPLORER_URLS[tx.chainId];
  const title = isConfirmed
    ? (tx.type === 'gm' ? 'GM confirmed' : 'Deployment confirmed')
    : isPending ? 'Transaction submitted'
    : isReverted ? 'Transaction reverted' : 'Confirmation unavailable';
  const description = isConfirmed
    ? (tx.type === 'gm'
      ? `Your GM was confirmed on ${tx.chainName}.`
      : `Your deployment transaction was confirmed on ${tx.chainName}.`)
    : isPending ? 'The transaction was broadcast. Waiting for its on-chain receipt.'
    : isReverted ? 'The transaction did not complete successfully. Check the explorer for details.'
    : 'The RPC did not return a confirmed receipt. Check the explorer for the current transaction status.';

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered size="md" scrollBehavior="inside">
      <ModalOverlay bg="rgba(5,8,15,.78)" backdropFilter="blur(12px)" />
      <ModalContent
        className="gm-dialog"
        style={{ '--dialog-tone': meta.color } as CSSProperties}
        color="#f0f3fa"
        bg="#151b28"
        borderColor={meta.color + '55'}
        borderWidth="1px"
        borderRadius="20px"
        boxShadow="0 24px 80px #0009"
        mx={3}
      >
        <ModalCloseButton color="#b4bed0" top={4} right={4} />
        <ModalBody p={0}>
          <div className="gm-dialog-top">
            <div className="gm-dialog-chain"><ChainLogo chain={chain} /> <span>{tx.chainName}</span></div>
            <div className={'gm-dialog-status gm-dialog-status-' + tx.status}>
              {isConfirmed ? <FiCheckCircle /> : isPending ? <FiRefreshCw className="gm-spin" /> : <FiAlertCircle />}
              <span>{isConfirmed ? 'Confirmed' : isPending ? 'Pending' : isReverted ? 'Reverted' : 'Not verified'}</span>
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          <div className="gm-dialog-body">
            <div className="gm-tx-details">
              <div><span>Action</span><strong>{tx.type === 'gm' ? 'Send GM' : 'Deploy contract'}</strong></div>
              <div><span>Network</span><strong>{tx.chainName}</strong></div>
              <div><span>Protocol fee</span><strong>{tx.isExempt ? 'SBT exempt' : 'Network-specific'}</strong></div>
            </div>
            <div className="gm-hash">
              <span>Transaction hash</span>
              <code title={tx.hash}>{tx.hash.slice(0, 15)}…{tx.hash.slice(-12)}</code>
            </div>
            {explorer && (
              <a className="gm-dialog-primary" href={explorer + tx.hash} target="_blank" rel="noopener noreferrer">
                <FiGlobe /><span>View transaction on explorer</span><FiArrowUpRight />
              </a>
            )}
            <button type="button" className="gm-dialog-close" onClick={onClose}>Close</button>
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

// ==========================================================================
// Local streak tracker — same localStorage schema, calendar and chain selector.
// ==========================================================================
function StreakTrackerModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [streakData, setStreakData] = useState<StreakData>({});
  const [selectedChainId, setSelectedChainId] = useState<number>(SONEIUM_CHAIN_ID);

  useEffect(() => {
    if (isOpen) {
      setStreakData(loadStreakData());
      setSelectedChainId(SONEIUM_CHAIN_ID);
    }
  }, [isOpen]);

  const today = useMemo(() => new Date(), [isOpen]);
  const todayKey = toDateKey(today);
  const monthLabel = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthGrid = useMemo(
    () => getMonthGrid(today.getFullYear(), today.getMonth()),
    [today]
  );
  const overallDates = useMemo(() => getAllRecordedDates(streakData), [streakData]);
  const overallStreak = computeCurrentStreak(overallDates);
  const selectedChain = chains.find((chain) => chain.id === selectedChainId) || soneiumChain;
  const selectedMeta = getChainMeta(selectedChainId);
  const selectedDates = streakData[String(selectedChainId)] || [];
  const selectedDateSet = new Set(selectedDates);
  const selectedChainStreak = computeCurrentStreak(selectedDates);

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered size="lg" scrollBehavior="inside">
      <ModalOverlay bg="rgba(5,8,15,.78)" backdropFilter="blur(12px)" />
      <ModalContent
        className="gm-dialog gm-streak-dialog"
        style={{ '--dialog-tone': selectedMeta.color } as CSSProperties}
        bg="#151b28"
        color="#f0f3fa"
        borderColor={selectedMeta.color + '60'}
        borderWidth="1px"
        borderRadius="20px"
        boxShadow="0 24px 80px #0009"
        mx={3}
      >
        <ModalCloseButton color="#b4bed0" top={4} right={4} />
        <ModalBody p={0}>
          <div className="gm-dialog-top">
            <div className="gm-dialog-calendar-icon"><FiCalendar /></div>
            <h2>Streak tracker</h2>
            <p>Local GM and deployment activity on this device.</p>
          </div>
          <div className="gm-dialog-body">
            <div className="gm-streak-dialog-stats">
              <div>
                <span>Current streak · all chains</span>
                <strong>{overallStreak}<small> {overallStreak === 1 ? 'day' : 'days'}</small></strong>
              </div>
              <div>
                <span>{selectedChain.name} streak</span>
                <strong>{selectedChainStreak}<small> {selectedChainStreak === 1 ? 'day' : 'days'}</small></strong>
              </div>
            </div>
            <div className="gm-calendar-controls">
              <h3>{monthLabel}</h3>
              <label className="gm-calendar-select">
                <ChainLogo chain={selectedChain} />
                <select
                  aria-label="Select calendar network"
                  value={selectedChainId}
                  onChange={(event) => setSelectedChainId(Number(event.target.value))}
                >
                  {chains.map((chain) => <option key={chain.id} value={chain.id}>{chain.name}</option>)}
                </select>
                <FiChevronDown />
              </label>
            </div>
            <div className="gm-calendar">
              {WEEKDAY_LABELS.map((day) => <span className="gm-weekday" key={day}>{day}</span>)}
              {monthGrid.map((day, index) => {
                if (day === null) return <div key={'blank-' + index} className="gm-calendar-blank" />;
                const key = toDateKey(new Date(today.getFullYear(), today.getMonth(), day));
                const active = selectedDateSet.has(key);
                const isToday = key === todayKey;
                const isFuture = day > today.getDate();
                return (
                  <div
                    key={key}
                    className={'gm-calendar-day' + (active ? ' gm-calendar-done' : '') + (isToday ? ' gm-calendar-today' : '') + (isFuture ? ' gm-calendar-future' : '')}
                    title={key + (active ? ' · Activity recorded' : ' · No recorded activity')}
                    aria-label={key + (active ? ' activity recorded' : ' no recorded activity')}
                  >
                    <span>{day}</span>
                    {active ? <FiCheck /> : <i />}
                  </div>
                );
              })}
            </div>
            <div className="gm-calendar-legend">
              <span><i className="gm-legend-done" /> Activity recorded</span>
              <span><i className="gm-legend-today" /> Today</span>
              <span><i /> No activity</span>
            </div>
            <p className="gm-calendar-note"><FiInfo /> Local history is not a verified on-chain activity index.</p>
            <button type="button" className="gm-dialog-close" onClick={onClose}>Close</button>
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}


export default function GMPage() {
  useFixScroll();
  const { address, isConnected, chainId: walletChainId } = useAccount();
  const { openConnectModal } = useConnectModal();
  const txLock = useRef(false);
  const { switchChain } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const chainParam = searchParams.get('chain') || searchParams.get('chainId');
  const tabIndex = getGMTabIndex(location.hash, searchParams);
  function handleTabChange(index: number) {
    const next = getGMTabLocation(location.pathname, location.search, index);
    if (location.hash === next.hash && location.search === next.search) return;
    navigate(next, { preventScrollReset: true });
  }
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
  const [loadingPhase, setLoadingPhase] = useState<Record<string, LoadingPhase>>({});
  const [isGlobalLoading, setIsGlobalLoading] = useState(false);
  const [lastTx, setLastTx] = useState<TxSuccess | null>(null);
  const { isOpen: isTxModalOpen, onOpen: openTxModal, onClose: closeTxModal } = useDisclosure();
  const { isOpen: isStreakOpen, onOpen: openStreakModal, onClose: closeStreakModal } = useDisclosure();
  const [searchQuery, setSearchQuery] = useState(() => resolveGMChainName(chainParam));
  const [networkFilter, setNetworkFilter] = useState<NetworkFilter>('all');
  const [localStreak, setLocalStreak] = useState<StreakData>(() => loadStreakData());
  // Apply chain deep links on navigation, but preserve manual filters while
  // switching between GM and Deploy within the same linked network.
  useEffect(() => {
    setSearchQuery(resolveGMChainName(chainParam));
    setNetworkFilter('all');
  }, [chainParam]);
  const { data: sbtBalance, isLoading: sbtLoading } = useReadContract({
    address: SBT_CONTRACT_ADDRESS as `0x${string}`,
    abi: SBT_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: SONEIUM_CHAIN_ID,
    query: { enabled: !!address, staleTime: 60000 },
  });
  // Derive the exemption directly from the connected wallet's current read.
  const hasSBT = !!address && sbtBalance !== undefined && Number(sbtBalance) > 0;
  const isCheckingSBT = !!address && sbtLoading;
  // Filter chains based on search query
  const filteredChains = useMemo(() => {
    if (!searchQuery.trim()) {
      return chains;
    }
    const query = searchQuery.toLowerCase().trim();
    return chains.filter(chain => 
      chain.name.toLowerCase().includes(query) || String(chain.id).includes(query)
    );
  }, [searchQuery]);
  const visibleChains = useMemo(() => filteredChains.filter((chain) =>
    networkFilter === 'all' ||
    (networkFilter === 'testnet' ? isTestnetChain(chain.id) : !isTestnetChain(chain.id))
  ), [filteredChains, networkFilter]);
  const activeChain = chains.find((chain) => chain.id === walletChainId);
  const themeChain = activeChain || (filteredChains.length === 1 ? filteredChains[0] : soneiumChain);
  const palette = chainMetadata[themeChain.id] || chainMetadata[SONEIUM_CHAIN_ID];

  // Open Graph / title tags — customized when a deep-link (or manual search) narrows
  // the page down to a single chain, so sharing that link gives a relevant preview.
  useEffect(() => {
    const singleMatch = searchQuery.trim() && filteredChains.length === 1 ? filteredChains[0] : null;
    const title = singleMatch
      ? `GM & Deploy · ${singleMatch.name} — Agent GM Protocol`
      : 'GM & Deploy — Agent GM Protocol';
    const description = singleMatch
      ? `Send a daily GM or deploy a contract on ${singleMatch.name} in one click.`
      : `Send daily GM messages and deploy contracts across ${chains.length} blockchain networks.`;
    document.title = title;
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:url', window.location.href);
    upsertMetaTag('name', 'twitter:card', 'summary');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
  }, [searchQuery, filteredChains, location.hash, location.search]);
  // ============= Chain index lookup =============
  const chainIndexById = useMemo(() => {
    const map = new Map<number, number>();
    chains.forEach((c, i) => map.set(c.id, i));
    return map;
  }, []);
  // ============= MULTICALL — fee-only reads (no wallet needed) =============
  // This is the ONLY on-chain read the page performs on load. Total GM / total deploys /
  // per-user counts used to add extra multicalls on every visit; removed on purpose to
  // keep the page fast and RPC-light.
  const globalContracts = useMemo(() => {
    const list: any[] = [];
    chains.forEach((chain) => {
      list.push({ address: GM_CONTRACTS[chain.id], abi: DailyGMABI, functionName: 'gmFee', chainId: chain.id });
      list.push({ address: DEPLOY_CONTRACTS[chain.id], abi: DeployABI, functionName: 'gmFee', chainId: chain.id });
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { data: globalResults, isError: globalFeeError, refetch: refetchGlobal } = useReadContracts({
    contracts: globalContracts,
    query: { enabled: true, staleTime: 20000 },
  });
  // ============= Auto-retry for chains whose fee read failed (RPC down, etc.) =============
  // Fees are fetched exactly once on page load — never re-fetched after an action (see
  // handleAction). The only reason to fetch again automatically is if some individual
  // chain(s) in the batch came back as an RPC error: those cards show the ⚠️ Retry
  // affordance and, in the background, we quietly retry the whole (still single, still
  // fast) multicall every ~2.5s until every chain has a value. Chains that already
  // loaded successfully just keep showing their fee while this happens — nothing resets
  // to a loading state for them.
  const hasFailedFeeReads = useMemo(() => {
    if (!globalResults) return false;
    return globalResults.some((r) => r.status !== 'success');
  }, [globalResults]);
  useEffect(() => {
    if (!hasFailedFeeReads) return;
    const retryTimer = setTimeout(() => {
      refetchGlobal();
    }, 2500);
    return () => clearTimeout(retryTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFailedFeeReads, globalResults]);
  // ============= Native balances per chain (for the "insufficient balance" check) =============
  // Native balance reads aren't ERC contract calls, so they ride along as a lightweight
  // per-chain loop (chains.length is fixed, so the hook count stays stable across renders).
  const balances = chains.map((chain) => {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { data: balanceData, isLoading: isBalanceLoadingRaw, refetch: refetchBalance } = useBalance({
      address,
      chainId: chain.id,
      query: { enabled: !!address && isConnected, staleTime: 15000 },
    });
    return {
      chainId: chain.id,
      value: balanceData?.value,
      isLoading: !!address && isConnected && isBalanceLoadingRaw,
      refetch: refetchBalance,
    };
  });
  const getBalance = (chainId: number) => balances.find((b) => b.chainId === chainId);
  // Builds every prop ActionCard needs for a given chain + type by reading straight out of
  // the fee-only multicall result above (plus the matching balance entry and the static
  // Twitter link — neither of which touches the RPC).
  const buildCardData = (chain: any, type: 'gm' | 'deploy') => {
    const idx = chainIndexById.get(chain.id) ?? 0;
    const feeOffset = type === 'gm' ? 0 : 1;
    const feeResult = globalResults?.[idx * GLOBAL_FIELDS_PER_CHAIN + feeOffset];
    const globalValuesLoading = !globalResults && !globalFeeError;
    const fee = feeResult?.status === 'success' ? (feeResult.result as bigint) : 0n;
    const hasFeeError = !globalValuesLoading && feeResult?.status !== 'success';
    const balanceEntry = getBalance(chain.id);
    return {
      fee,
      twitterUrl: TWITTER_LINKS[chain.id] || DEFAULT_TWITTER_LINK,
      isFeeLoading: globalValuesLoading,
      hasFeeError,
      balance: balanceEntry?.value,
      isBalanceLoading: balanceEntry?.isLoading ?? false,
    };
  };
  // Helper to get fee for a specific chain and type (used when sending the transaction)
  const getFee = (chainId: number, type: 'gm' | 'deploy'): bigint => {
    const idx = chainIndexById.get(chainId);
    if (idx === undefined || !globalResults) return 0n;
    const offset = type === 'gm' ? 0 : 1;
    const r = globalResults[idx * GLOBAL_FIELDS_PER_CHAIN + offset];
    return r?.status === 'success' ? (r.result as bigint) : 0n;
  };
  // The network totals are derived from the configured GM/Deploy catalog.
  // No estimated activity, community counts, or extra RPC queries.
  const chainsCount = chains.length;
  const testnetCount = chains.filter(chain => isTestnetChain(chain.id)).length;
  // handleAction: robustly switch chain (polling actual wallet state instead of a fixed
  // timeout), then write. If the wallet still throws a chain-mismatch error on the first
  // attempt, resync once and retry automatically — the user never has to click twice.
  const handleAction = async (chain: any, type: 'gm' | 'deploy') => {
    const key = `${chain.id}-${type}`;
    if (loadingStates[key] || isGlobalLoading || txLock.current) return;
    if (!address) {
      toast({ title: 'Wallet Not Connected', description: 'Connect your wallet first.', status: 'warning', duration: 4000, isClosable: true, position: 'top-right' });
      return;
    }
    const feeData = buildCardData(chain, type);
    const exempt = chain.id === SONEIUM_CHAIN_ID && hasSBT;
    if ((chain.id === SONEIUM_CHAIN_ID && isCheckingSBT) || (!exempt && (feeData.isFeeLoading || feeData.hasFeeError))) {
      toast({ title: 'Fee not verified', description: 'Wait for the fee to load or retry verification.', status: 'warning', duration: 4000, isClosable: true, position: 'top-right' });
      return;
    }
    txLock.current = true;
    // Set global loading to true - this will disable all buttons
    setIsGlobalLoading(true);
    setLoadingStates(prev => ({ ...prev, [key]: true }));
    setLoadingPhase(prev => ({ ...prev, [key]: 'switching' }));
    const clearLoading = () => {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
      setLoadingPhase(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setIsGlobalLoading(false);
      txLock.current = false;
    };
    try {
      // Silent chain switch — no toast, happens in background. We poll the real wallet
      // state instead of trusting a fixed delay, which is what used to cause the
      // "current chain of the wallet does not match the target chain" error.
      if (getAccount(wagmiConfig).chainId !== chain.id) {
        try {
          await switchChain?.({ chainId: chain.id });
        } catch {
          toast({ title: 'Network Switch Failed', description: `Please switch to ${chain.name} manually.`, status: 'error', duration: 4000, isClosable: true, position: 'top-right' });
          clearLoading();
          return;
        }
        const switched = await ensureWalletOnChain(chain.id);
        if (!switched) {
          toast({ title: 'Network Switch Failed', description: `Please switch to ${chain.name} manually and try again.`, status: 'error', duration: 4000, isClosable: true, position: 'top-right' });
          clearLoading();
          return;
        }
      }
      const contract = type === 'gm' ? GM_CONTRACTS[chain.id] : DEPLOY_CONTRACTS[chain.id];
      const abi = type === 'gm' ? DailyGMABI : DeployABI;
      const functionName = type === 'gm' ? 'gm' : 'deploy';
      const isSoneium = chain.id === SONEIUM_CHAIN_ID;
      const isExempt = isSoneium && hasSBT;
      
      // Get fee from the batched reads
      const fee = getFee(chain.id, type);
      const value = isExempt ? 0n : fee;
      setLoadingPhase(prev => ({ ...prev, [key]: 'sending' }));
      let txHash: `0x${string}`;
      try {
        txHash = await writeContractAsync({
          address: contract,
          abi,
          functionName,
          value,
          chainId: chain.id,
        });
      } catch (writeError: any) {
        // The wallet occasionally reports a mismatch right after a switch that actually
        // did complete. Resync once against the real connector state and retry silently
        // instead of surfacing this to the user as a failure.
        if (isChainMismatchError(writeError)) {
          const resynced = await ensureWalletOnChain(chain.id, 6000);
          if (!resynced) throw writeError;
          txHash = await writeContractAsync({
            address: contract,
            abi,
            functionName,
            value,
            chainId: chain.id,
          });
        } else {
          throw writeError;
        }
      }
      // Broadcast and confirmation are distinct states. The explorer link is
      // available immediately, but the streak changes only after success.
      const submitted: TxSuccess = {
        hash: txHash, chainName: chain.name, chainId: chain.id,
        type, isExempt, status: 'pending',
      };
      setLastTx(submitted);
      openTxModal();
      setLoadingPhase(prev => ({ ...prev, [key]: 'confirming' }));
      try {
        const receipt = await waitForTransactionReceipt(wagmiConfig, {
          hash: txHash,
          chainId: chain.id,
        });
        if (receipt.status === 'success') {
          setLastTx({ ...submitted, status: 'confirmed' });
          recordStreakActivity(chain.id);
          setLocalStreak(loadStreakData());
          try {
            if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
              confetti({
                particleCount: 90,
                spread: 64,
                origin: { y: 0.55 },
                colors: [chainMetadata[chain.id]?.color || '#55d9e8', '#a49bfa', '#f4cb82', '#f1f5ff'],
                disableForReducedMotion: true,
              });
            }
          } catch {
            // A visual effect must never change a confirmed transaction's status.
          }
        } else {
          setLastTx({ ...submitted, status: 'reverted' });
        }
      } catch (confirmError) {
        console.warn('Could not confirm transaction receipt:', confirmError);
        setLastTx({ ...submitted, status: 'unverified' });
      }
      // NOTE: fees are intentionally NOT refetched here. They're read once on page
      // load (see the multicall + auto-retry effect below) and should stay stable —
      // re-fetching after every action used to briefly flip fee cards back into a
      // loading/skeleton state, which is exactly what caused reverts for users who
      // fired off a GM on another chain/tab right after one confirmed. Only the
      // balance for this chain is refreshed, since that's what actually changed.
      getBalance(chain.id)?.refetch();
    } catch (error: any) {
      const details = getErrorDetails(error, type);
      if (details) {
        toast({
          title: details.title,
          description: details.description,
          status: 'error', duration: 6000, isClosable: true, position: 'top-right',
        });
      }
    } finally {
      clearLoading();
    }
  };
  // Retries the fee multicall — used by the ⚠️ Retry affordance on any card whose
  // fee failed to load from the RPC.
  const handleRetryReads = () => {
    refetchGlobal();
  };
  // Clear search
  const clearSearch = () => {
    setSearchQuery('');
  };

  const pageTheme = {
    '--accent': palette.color,
    '--accent-glow': palette.glowColor,
  } as CSSProperties;
  const resetFilters = () => {
    clearSearch();
    setNetworkFilter('all');
  };

  function renderNetworkCards(type: 'gm' | 'deploy') {
    if (!visibleChains.length) {
      return <EmptyNetworks query={searchQuery} onReset={resetFilters} />;
    }
    return (
      <div className="gm-network-grid">
        {visibleChains.map((chain, index) => {
          const key = `${chain.id}-${type}`;
          return (
            <NetworkCard
              key={key}
              chain={chain}
              index={index}
              type={type}
              isLoading={!!loadingStates[key]}
              isGlobalLoading={isGlobalLoading}
              loadingPhase={loadingPhase[key]}
              onAction={() => void handleAction(chain, type)}
              onRetry={handleRetryReads}
              hasSBT={hasSBT}
              isCheckingSBT={isCheckingSBT}
              isConnected={isConnected}
              isCurrentNetwork={isConnected && chain.id === walletChainId}
              {...buildCardData(chain, type)}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div className="gm-page" data-wallet-chain={walletChainId || 0} style={pageTheme}>
      <style>{GM_STYLES}</style>
      <a className="gm-skip" href="#gm-workspace" onClick={scrollToGMWorkspace}>Skip to network actions</a>
      <PageHeader navigate={navigate} />
      <main className="gm-shell gm-main">
        <Hero
          count={chainsCount}
          isConnected={isConnected}
          activeChain={activeChain}
          localStreak={localStreak}
          onStreak={openStreakModal}
        />

        <NetworkSummary
          total={chainsCount}
          testnets={testnetCount}
          connected={isConnected}
          onConnect={openConnectModal}
        />

        <section className="gm-workspace" id="gm-workspace" tabIndex={-1} aria-label="Network actions">
          <Tabs variant="unstyled" index={tabIndex} onChange={handleTabChange} isLazy lazyBehavior="unmount" className="gm-tabs">
            <div className="gm-workspace-top">
              <TabList className="gm-tab-list" aria-label="Action type">
                <Tab className="gm-tab gm-tab-gm">
                  <span className="gm-tab-icon"><FiSun /></span>
                  <span>Say GM</span>
                </Tab>
                <Tab className="gm-tab gm-tab-deploy">
                  <span className="gm-tab-icon"><FiCode /></span>
                  <span>Deploy contract</span>
                </Tab>
              </TabList>
              <div className="gm-workspace-meta">
                {address && !isCheckingSBT && hasSBT ? (
                  <SBTIndicator />
                ) : (
                  <><FiShield /><span>Confirm every transaction in your wallet</span></>
                )}
              </div>
            </div>

            <NetworkToolbar
              query={searchQuery}
              onSearch={setSearchQuery}
              onClear={clearSearch}
              filter={networkFilter}
              onFilter={setNetworkFilter}
              shown={visibleChains.length}
              total={chainsCount}
              busy={isGlobalLoading}
            />

            <TabPanels>
              <TabPanel className="gm-tab-panel" p={0}>{renderNetworkCards('gm')}</TabPanel>
              <TabPanel className="gm-tab-panel" p={0}>{renderNetworkCards('deploy')}</TabPanel>
            </TabPanels>
          </Tabs>
          <div className="gm-disclosure">
            <FiInfo />
            <p>Protocol fees exclude network gas. Review the final transaction in your wallet before confirming. Testnet actions use testnet assets.</p>
          </div>
        </section>

        <InfoSection />
        <Footer navigate={navigate} />
      </main>
      <TxSuccessModal isOpen={isTxModalOpen} onClose={closeTxModal} tx={lastTx} />
      <StreakTrackerModal isOpen={isStreakOpen} onClose={closeStreakModal} />
    </div>
  );
}


const GM_STYLES = `
/* ==========================================================================
   GMorning — Refined visual system
   Each chain has its own accent. The background stays solid and neutral.
   ========================================================================== */
.gm-page,
.gm-dialog {
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #eef2fa;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.gm-page {
  --bg: #090c13;
  --surface: #151c29;
  --muted: #a9b5c9;
  --dim: #8794ab;
  --text: #eef2fa;
  --accent-hi: color-mix(in srgb,var(--accent) 44%,#ffffff);
  --accent-low: color-mix(in srgb,var(--accent) 19%,#1d2635);
  --accent-gradient: linear-gradient(112deg,var(--accent-hi),color-mix(in srgb,var(--accent) 65%,#c1d9ff) 55%,#c5b7f4);
  --gold: #f2ce91;
  min-height: 100vh;
  background: var(--bg);
  isolation: isolate;
}

.gm-page *,
.gm-page *::before,
.gm-page *::after,
.gm-dialog *,
.gm-dialog *::before,
.gm-dialog *::after {
  box-sizing: border-box;
}

.gm-page h1,
.gm-page h2,
.gm-page h3,
.gm-page p,
.gm-dialog h2,
.gm-dialog h3,
.gm-dialog p {
  margin: 0;
}

.gm-page a,
.gm-dialog a {
  text-decoration: none;
  color: inherit;
}

.gm-page button,
.gm-page input,
.gm-dialog button,
.gm-dialog select {
  font: inherit;
}

.gm-page button,
.gm-dialog button,
.gm-dialog select {
  cursor: pointer;
}

.gm-page button:disabled {
  cursor: not-allowed;
}

.gm-page a:focus-visible,
.gm-page button:focus-visible,
.gm-page input:focus-visible,
.gm-dialog button:focus-visible,
.gm-dialog a:focus-visible,
.gm-dialog select:focus-visible {
  outline: 2px solid #e1e9fa;
  outline-offset: 3px;
}

.gm-page svg,
.gm-dialog svg {
  display: block;
  flex-shrink: 0;
}

.gm-page ::selection {
  color: #fff;
  background: color-mix(in srgb,var(--accent) 35%,#263349);
}

.gm-shell {
  width: 100%;
  max-width: 1512px;
  margin-inline: auto;
  padding-inline: 32px;
}

.gm-skip {
  position: fixed;
  top: 8px;
  left: 16px;
  z-index: 9999;
  transform: translateY(-180%);
  padding: 9px 14px;
  border-radius: 9px;
  background: var(--accent-hi);
  color: #101520 !important;
  font-weight: 700;
}

.gm-skip:focus {
  transform: translateY(0);
}

#gm-workspace {
  scroll-margin-top: 94px;
}

/* ==========================================================================
   Header — aligned with Agent Protocol Signature Edition.
   ========================================================================== */
.gm-header {
  position: sticky;
  top: 0;
  z-index: 25;
  border-bottom: 1px solid color-mix(in srgb,var(--accent) 26%,#323b4b);
  background: linear-gradient(108deg,var(--accent-low),#111622 35%,#101722 75%,var(--accent-low));
  backdrop-filter: blur(20px);
  box-shadow: 0 7px 30px #0005, inset 0 1px 0 #ffffff0f;
}

.gm-header::after {
  content: "";
  position: absolute;
  height: 1px;
  bottom: -1px;
  left: 6%;
  right: 6%;
  pointer-events: none;
  background: linear-gradient(90deg,transparent 5%,var(--accent) 35%,#b1b2f3 60%,transparent 90%);
  background-size: 170% 100%;
  opacity: .73;
  animation: gm-header-light 13s ease-in-out infinite alternate;
}

.gm-header-inner {
  min-height: 77px;
  display: grid;
  grid-template-columns: minmax(max-content,1fr) max-content minmax(max-content,1fr);
  align-items: center;
  gap: 20px;
}

.gm-header-identity {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.gm-back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 39px;
  padding-inline: 11px;
  border: 1px solid #435069;
  border-radius: 10px;
  background: linear-gradient(155deg,#2c3545,#1c2330);
  font-size: 12px;
  font-weight: 700;
  box-shadow: inset 0 1px 0 #ffffff1b,0 4px 12px #0003;
  transition: background .22s,border-color .22s,transform .22s;
}

.gm-back:hover {
  border-color: var(--accent-hi);
  background: var(--accent-low);
  transform: translateX(-1px);
}

.gm-back svg {
  width: 15px;
  height: 15px;
}

.gm-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  min-width: 0;
}

.gm-brand > img {
  width: 43px;
  height: 43px;
  flex: 0 0 43px;
  object-fit: cover;
  border: 1px solid color-mix(in srgb,var(--accent) 60%,#475264);
  border-radius: 11px;
  box-shadow: 0 0 18px color-mix(in srgb,var(--accent) 18%,transparent);
  transition: box-shadow .22s,border-color .22s,transform .22s;
}

.gm-brand:hover > img {
  transform: translateY(-1px);
  border-color: var(--accent-hi);
  box-shadow: 0 0 20px color-mix(in srgb,var(--accent) 32%,transparent);
}

.gm-brand-copy {
  min-width: 0;
}

.gm-brand-copy strong {
  display: block;
  font-size: 17px;
  letter-spacing: -.045em;
  font-weight: 800;
  line-height: 1.2;
  color: #f3f5fa;
  white-space: nowrap;
}

.gm-brand-copy strong span {
  color: var(--accent-hi);
}

.gm-brand-copy small {
  display: block;
  font-size: 10px;
  margin-top: 4px;
  color: #aab7ca;
  line-height: 1.25;
  white-space: nowrap;
}

.gm-nav {
  justify-self: center;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px;
  border: 1px solid transparent;
  border-radius: 14px;
  background:
    linear-gradient(180deg,#1d2431,#141a25 58%,#111722) padding-box,
    linear-gradient(115deg,color-mix(in srgb,var(--accent) 48%,#343b4c),#3b4558 50%,#66617b) border-box;
  box-shadow: inset 0 1px 0 #ffffff12,0 5px 22px #0004,0 0 18px color-mix(in srgb,var(--accent) 8%,transparent);
  white-space: nowrap;
  width: max-content;
}

.gm-nav-link {
  position: relative;
  height: 39px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  gap: 7px;
  padding-inline: 11px;
  line-height: 1;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 650;
  color: #c7d2e3 !important;
  transition: color .22s,border-color .22s,background .22s,transform .22s,box-shadow .22s;
}

.gm-nav-link > svg {
  width: 15px;
  height: 15px;
  color: #acb9ce;
}

.gm-nav-current,
.gm-nav-link:hover {
  color: var(--accent-hi) !important;
  border-color: color-mix(in srgb,var(--accent) 40%,#3b4559);
  background: linear-gradient(155deg,var(--accent-low),#222b39);
  box-shadow: inset 0 1px 0 #ffffff1e,0 4px 16px color-mix(in srgb,var(--accent) 10%,transparent);
}

.gm-nav-current > svg,
.gm-nav-link:hover > svg {
  color: var(--accent-hi);
}

.gm-nav-current::after {
  content: "";
  position: absolute;
  height: 1px;
  bottom: 1px;
  left: 20%;
  right: 20%;
  background: var(--accent-hi);
  box-shadow: 0 0 7px var(--accent);
  border-radius: 2px;
}

.gm-nav-divider {
  height: 24px;
  width: 1px;
  margin-inline: 2px;
  flex: 0 0 1px;
  background: linear-gradient(transparent,#68738b,transparent);
}

.gm-nav-ip {
  overflow: hidden;
  isolation: isolate;
  border-color: #e4ba788f;
  background: linear-gradient(155deg,#62472f,#382d2c 65%);
  color: #ffe4b4 !important;
  box-shadow: inset 0 1px 0 #fff0c72c,0 0 17px #e6b3631b;
}

.gm-nav-ip::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(110deg,transparent,#fff0c83b,transparent);
  transform: translateX(-125%);
  pointer-events: none;
  animation: gm-sheen 10s ease-in-out 2s infinite;
}

.gm-nav-ip > svg,
.gm-nav-ip:hover > svg {
  color: #ffe4b4;
}

.gm-nav-ip:hover {
  border-color: #f7cf8e;
  color: #fff1d2 !important;
  background: linear-gradient(155deg,#765437,#42312c);
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 #fff0c74a,0 4px 20px #e6b36332;
}

.gm-nav-ip > .gm-nav-arrow {
  width: 12px;
  height: 12px;
}

.gm-wallet {
  justify-self: end;
  display: flex;
  gap: 7px;
  align-items: center;
  justify-content: flex-end;
  white-space: nowrap;
  min-width: 0;
}

.gm-wallet-button {
  flex: 0 0 auto;
  display: inline-flex;
  gap: 7px;
  align-items: center;
  justify-content: center;
  height: 42px;
  padding-inline: 11px;
  border: 1px solid #435069;
  background: linear-gradient(155deg,#2c3546,#1a222f);
  border-radius: 10px;
  color: #eef2fa;
  font-size: 12px !important;
  font-weight: 700 !important;
  line-height: 1.1;
  transition: background .22s,border-color .22s,transform .22s,box-shadow .22s;
  box-shadow: inset 0 1px 0 #ffffff20,0 4px 12px #0003;
}

.gm-wallet-button:hover {
  border-color: var(--accent-hi);
  background: var(--accent-low);
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 #ffffff2d,0 5px 18px color-mix(in srgb,var(--accent) 12%,transparent);
}

.gm-wallet-network {
  background: linear-gradient(150deg,var(--accent-low),#1a222f);
  border-color: color-mix(in srgb,var(--accent) 43%,#435069);
  color: var(--accent-hi);
}

.gm-wallet-button > img {
  display: block;
  width: 19px;
  height: 19px;
  object-fit: contain;
  border-radius: 50%;
}

.gm-wallet-button > svg {
  width: 15px;
  height: 15px;
}

.gm-wallet-button .gm-wallet-chevron {
  width: 11px;
  height: 11px;
}

.gm-wallet-connect {
  background: var(--accent-gradient);
  color: #121926;
  border-color: var(--accent-hi);
}

.gm-wallet-connect:hover {
  background: var(--accent-hi);
  color: #121926;
}

.gm-wallet-connect-short {
  display: none;
}

.gm-wallet-placeholder {
  width: 120px;
  height: 42px;
  border-radius: 10px;
  background: #222b3a;
}

/* ==========================================================================
   Hero and local activity.
   ========================================================================== */
/* Refined Edition — open layout, with emphasis reserved for network cards. */
.gm-main {
  padding-top: 30px;
  padding-bottom: 24px;
}

.gm-hero {
  display: grid;
  grid-template-columns: minmax(0,1fr) minmax(300px,410px);
  align-items: center;
  gap: clamp(24px,4vw,70px);
  margin-bottom: 22px;
  animation: gm-enter .48s ease both;
}

.gm-hero-content { min-width: 0; }

.gm-eyebrow {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
  color: #b7c5d8;
  font-size: 12px;
  font-weight: 650;
}

.gm-eyebrow-icon { width: 16px; height: 16px; color: var(--accent-hi); }
.gm-eyebrow-line { height: 13px; width: 1px; background: #394559; }
.gm-eyebrow-network {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--accent-hi);
}
.gm-eyebrow-network img,.gm-eyebrow-network svg {
  width: 16px;
  height: 16px;
  object-fit: contain;
  border-radius: 50%;
}

.gm-hero h1 {
  margin-block: 11px 9px;
  color: #f4f6fb;
  font-size: clamp(35px,3.8vw,56px);
  line-height: 1.1;
  font-weight: 820;
  letter-spacing: -.055em;
}

.gm-hero h1 > span {
  color: var(--accent-hi);
  background: var(--accent-gradient);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.gm-hero-content > p {
  max-width: 660px;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.65;
}

.gm-hero-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 13px;
  min-height: 28px;
  color: var(--accent-hi) !important;
  font-size: 12px;
  font-weight: 720;
  transition: color .22s;
}

.gm-hero-link svg { width: 14px; height: 14px; transition: transform .22s; }
.gm-hero-link:hover { color: #f0f8ff !important; }
.gm-hero-link:hover svg { transform: translateY(3px); }

/* Streak stays visible, but is no longer a card inside the hero. */
.gm-streak-preview {
  min-width: 0;
  padding: 3px 0 3px 26px;
  border-left: 1px solid #354050;
}

.gm-streak-top {
  display: flex;
  align-items: center;
  gap: 11px;
}
.gm-streak-heading-icon { width: 21px; height: 21px; color: #e6c591; }
.gm-streak-top > div { min-width: 0; flex: 1; }
.gm-streak-top h2 { font-size: 13px; line-height: 1.25; font-weight: 750; }
.gm-streak-top p { margin-top: 3px; color: #a4b1c5; font-size: 11px; }
.gm-streak-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 2px 0 6px;
  flex-shrink: 0;
  border: 0;
  background: transparent;
  color: #e9c78e;
  font-size: 11px !important;
  font-weight: 690 !important;
  transition: color .2s,transform .2s;
}
.gm-streak-link svg { width: 13px; height: 13px; }
.gm-streak-link:hover { color: #fff0cd; transform: translateY(-1px); }

.gm-quiet-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  flex: 0 0 auto;
  min-height: 34px;
  padding-inline: 9px;
  border: 1px solid #465267;
  border-radius: 8px;
  background: linear-gradient(150deg,#2d3545,#202735);
  color: #dfe6f3;
  font-size: 11px !important;
  font-weight: 680 !important;
  line-height: 1.2;
  transition: background .2s,color .2s,border-color .2s,transform .2s;
}

.gm-quiet-button:hover {
  color: var(--accent-hi);
  border-color: var(--accent-hi);
  transform: translateY(-1px);
}

.gm-quiet-button svg {
  width: 13px;
  height: 13px;
}

.gm-streak-value {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  margin-block: 10px 6px;
}
.gm-streak-value strong {
  color: #f0d09a;
  font-size: 30px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: -.045em;
  font-variant-numeric: tabular-nums;
}
.gm-streak-value > div > span { color: #bbc5d8; font-size: 13px; font-weight: 650; }

.gm-today {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #c9b78e;
  font-size: 10px;
  white-space: nowrap;
}
.gm-today svg { width: 13px; height: 13px; }
.gm-today-complete { color: #91e0b7; }

/* Compact weekday markers, not another row of boxed cards. */
.gm-mini-calendar {
  display: grid;
  grid-template-columns: repeat(7,minmax(0,1fr));
  gap: 5px;
}
.gm-mini-day {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 4px;
  padding-block: 4px 1px;
  line-height: 1.1;
  color: #9eacc2;
}
.gm-mini-day > span { display: block; font-size: 10px; }
.gm-mini-day > i {
  display: grid;
  place-items: center;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  border: 1px solid transparent;
  font-style: normal;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.gm-mini-day svg { width: 14px; height: 14px; }
.gm-mini-done > i { color: #b8f1d9; background: #1e3b32; }
.gm-mini-today > i { border-color: #b8955f; color: #f4d39b; }
.gm-mini-today.gm-mini-done > i { color: #a9edc9; border-color: #67be9a; }
.gm-mini-today > span { color: #e8c999; }

/* Real catalog totals — a single unboxed, responsive line. */
.gm-overview-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 24px;
  padding-block: 12px;
  margin-bottom: 20px;
  border-top: 1px solid #313b4a;
  border-bottom: 1px solid #313b4a;
  color: #b5c3d6;
  font-size: 12px;
}
.gm-overview-counts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px 22px;
  min-width: 0;
}
.gm-overview-total,.gm-overview-metric {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.gm-overview-total { color: #d7e1ef; }
.gm-overview-total > svg { width: 16px; height: 16px; color: var(--accent-hi); margin-right: 1px; }
.gm-overview-line strong { font-weight: 780; color: #f0f5fd; font-variant-numeric: tabular-nums; }
.gm-overview-metric > i { width: 6px; height: 6px; border-radius: 50%; }
.gm-mainnet-dot { background: #7fdab0; }
.gm-testnet-dot { background: #82bde7; }
.gm-overview-connect {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  background: transparent;
  color: var(--accent-hi);
  font-size: 12px !important;
  font-weight: 700 !important;
  padding: 3px 0;
}
.gm-overview-connect svg { width: 15px; height: 15px; }
.gm-overview-connect:hover { color: #f2f7ff; }

/* Quiet wallet-level status; the Soneium card retains its existing fee display. */
.gm-sbt-inline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 7px;
  color: #a5dbbe;
  font-size: 11px;
  line-height: 1.45;
}
.gm-sbt-inline > svg { color: #8ed8ac; width: 15px; height: 15px; }
.gm-sbt-inline strong { color: #c1e9d2; font-weight: 750; }
.gm-sbt-separator { color: #71917f; }
.gm-sbt-gas { color: #9ab0b1; }

/* ==========================================================================
   Workspace controls — mode tabs, search and network filters.
   ========================================================================== */
.gm-workspace {
  min-width: 0;
}

.gm-workspace-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 18px;
}

.gm-tabs .gm-tab-list {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 5px;
  padding: 5px;
  border: 1px solid #3c4659;
  border-radius: 13px;
  background: linear-gradient(180deg,#202735,#121924);
  box-shadow: inset 0 1px 0 #ffffff15,0 6px 16px #0003;
}

.gm-tabs .gm-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  flex: 0 0 auto;
  height: 42px;
  min-width: 145px;
  padding-inline: 15px;
  border: 1px solid transparent;
  border-radius: 9px;
  color: #b8c5d8;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
  transition: color .2s,border-color .2s,background .2s,box-shadow .2s;
}

.gm-tab-icon {
  display: grid;
  place-items: center;
  width: 23px;
  height: 23px;
  border-radius: 6px;
  background: #293344;
  color: #b8c6da;
}

.gm-tab-icon svg {
  width: 14px;
  height: 14px;
}

.gm-tabs .gm-tab:hover {
  color: #f0f3fa;
  background: #252e3d;
}

.gm-tabs .gm-tab[aria-selected="true"] {
  color: #f3f6fb;
  border-color: color-mix(in srgb,var(--tab-tone) 55%,#455066);
  background: linear-gradient(150deg,color-mix(in srgb,var(--tab-tone) 23%,#293141),#222b3b);
  box-shadow: inset 0 1px 0 #ffffff24,0 5px 15px color-mix(in srgb,var(--tab-tone) 12%,transparent);
}

.gm-tab-gm {
  --tab-tone: #7dddc7;
}

.gm-tab-deploy {
  --tab-tone: #bc91f8;
}

.gm-tab[aria-selected="true"] .gm-tab-icon {
  color: color-mix(in srgb,var(--tab-tone) 70%,#fff);
  background: color-mix(in srgb,var(--tab-tone) 24%,#243141);
}

.gm-tab[aria-selected="true"]::after {
  position: absolute;
  content: "";
  bottom: 1px;
  left: 18%;
  right: 18%;
  height: 1px;
  background: var(--tab-tone);
  box-shadow: 0 0 9px var(--tab-tone);
  opacity: .85;
  border-radius: 2px;
}

.gm-workspace-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #adbbce;
  font-size: 11px;
}

.gm-workspace-meta svg {
  color: var(--accent-hi);
  width: 15px;
  height: 15px;
}

.gm-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 13px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.gm-toolbar-heading {
  min-width: 0;
}

.gm-toolbar-heading h2 {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -.035em;
  line-height: 1.2;
}

.gm-toolbar-heading > span {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
  color: #a6b3c8;
  font-size: 11px;
}

.gm-toolbar-pending {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #f4d39b;
}

.gm-toolbar-pending svg {
  width: 12px;
  height: 12px;
}

.gm-toolbar-controls {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.gm-filter {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border: 1px solid #384458;
  border-radius: 10px;
  background: #131a26;
}

.gm-filter button {
  height: 34px;
  padding-inline: 10px;
  border: 1px solid transparent;
  border-radius: 7px;
  color: #aebbd0;
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  transition: color .18s,background .18s,border-color .18s;
}

.gm-filter button[aria-pressed="true"] {
  border-color: color-mix(in srgb,var(--accent) 43%,#485267);
  color: var(--accent-hi);
  background: var(--accent-low);
  box-shadow: inset 0 1px 0 #ffffff16;
}

.gm-filter button:hover {
  color: #fff;
}

.gm-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding-inline: 11px;
  min-width: 220px;
  width: min(290px,100%);
  border: 1px solid #3c4658;
  border-radius: 10px;
  background: #141b27;
  box-shadow: inset 0 1px 0 #ffffff0a;
  transition: border-color .22s,box-shadow .22s;
}

.gm-search:focus-within {
  border-color: var(--accent-hi);
  box-shadow: 0 0 0 3px color-mix(in srgb,var(--accent) 12%,transparent);
}

.gm-search > svg {
  width: 16px;
  height: 16px;
  color: #9bacbf;
}

.gm-search input {
  flex: 1;
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0 !important;
  padding: 0;
  background: transparent;
  color: #f0f3fa;
  font-size: 12px;
}

.gm-search input::placeholder {
  color: #8d9cb1;
}

.gm-search input::-webkit-search-cancel-button {
  display: none;
}

.gm-search button {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  border-radius: 6px;
  color: #9fabbe;
  transition: color .18s,background .18s;
}

.gm-search button:hover {
  color: #fff;
  background: #2b3648;
}

.gm-search button svg {
  width: 15px;
  height: 15px;
}

.gm-tabs .gm-tab-panel {
  padding: 0;
}

/* ==========================================================================
   Compact, chain-specific action cards.
   ========================================================================== */
.gm-network-grid {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 13px;
  align-items: stretch;
}

.gm-network-card {
  --chain-hi: color-mix(in srgb,var(--chain) 50%,#ffffff);
  --chain-surface: color-mix(in srgb,var(--chain) 13%,#222b3a);
  position: relative;
  isolation: isolate;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 15px;
  border-radius: 15px;
  border: 1px solid color-mix(in srgb,var(--chain) 32%,#41495b);
  background:
    radial-gradient(ellipse at 92% 0%,color-mix(in srgb,var(--chain) 17%,transparent),transparent 66%),
    linear-gradient(145deg,#222a37,#19212d 55%,#131a24);
  box-shadow: inset 0 1px 0 #ffffff16, 0 10px 25px #0003;
  animation: gm-enter .38s var(--enter-delay) ease both;
  transition: border-color .22s ease, box-shadow .22s ease, transform .22s ease;
}

.gm-network-card::before {
  content: "";
  position: absolute;
  top: 0;
  height: 1px;
  left: 8%;
  right: 8%;
  border-radius: 2px;
  opacity: .78;
  background: linear-gradient(90deg,transparent,var(--chain-hi),transparent);
  background-size: 160% 100%;
  pointer-events: none;
  transition: background-position .6s ease,opacity .22s ease;
}

.gm-network-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb,var(--chain) 72%,#556077);
  box-shadow: inset 0 1px 0 #ffffff25,0 15px 30px #0005,0 0 22px color-mix(in srgb,var(--chain) 13%,transparent);
}

.gm-network-card:hover::before {
  opacity: 1;
  background-position: 100% 50%;
}

.gm-network-current {
  border-color: color-mix(in srgb,var(--chain) 68%,#5a667c);
  box-shadow: inset 0 1px 0 #ffffff27,0 12px 29px #0004,0 0 19px color-mix(in srgb,var(--chain) 12%,transparent);
}

.gm-card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.gm-chain-emblem {
  display: grid;
  place-items: center;
  position: relative;
  width: 46px;
  height: 46px;
  flex: 0 0 46px;
  border: 1px solid color-mix(in srgb,var(--chain) 42%,#596078);
  border-radius: 12px;
  color: var(--chain-hi);
  background: linear-gradient(150deg,var(--chain-surface),#111925);
  box-shadow: inset 0 1px 0 #ffffff20,0 3px 16px color-mix(in srgb,var(--chain) 13%,transparent);
  transition: border-color .25s,box-shadow .25s;
}

.gm-chain-emblem > img,
.gm-chain-emblem > svg {
  width: 29px;
  height: 29px;
  border-radius: 50%;
  object-fit: contain;
  transition: transform .25s,filter .25s;
}

.gm-network-card:hover .gm-chain-emblem {
  border-color: var(--chain-hi);
}

.gm-network-card:hover .gm-chain-emblem img {
  transform: scale(1.09);
  filter: drop-shadow(0 0 6px color-mix(in srgb,var(--chain) 60%,transparent));
}

.gm-card-name {
  flex: 1;
  min-width: 0;
}

.gm-card-name h3 {
  display: block;
  font-size: 15px;
  font-weight: 780;
  letter-spacing: -.025em;
  line-height: 1.25;
  color: #f1f4fb;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gm-card-name > span {
  display: block;
  color: #a6b3c8;
  font-size: 10px;
  margin-top: 4px;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.gm-icon-button {
  display: grid;
  place-items: center;
  width: 31px;
  height: 31px;
  flex: 0 0 31px;
  border-radius: 8px;
  border: 1px solid #465166;
  background: #232c3a;
  color: #c3cee0;
  transition: background .22s,border-color .22s,color .22s,transform .22s;
}

.gm-icon-button svg {
  width: 15px;
  height: 15px;
}

.gm-icon-button:hover {
  color: var(--chain-hi);
  border-color: var(--chain-hi);
  background: var(--chain-surface);
  transform: translateY(-1px);
}

.gm-card-statuses {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-height: 25px;
  margin-top: 10px;
  margin-bottom: 9px;
}

.gm-network-badge,
.gm-current-badge,
.gm-exempt-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  padding: 4px 6px;
  border-radius: 6px;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  border: 1px solid #4a5668;
  color: #c3cddc;
  background: #222b38;
}

.gm-network-badge i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #acbdcc;
  flex-shrink: 0;
}

.gm-testnet {
  background: #263d50;
  border-color: #6ea3cf6c;
  color: #b1defc;
}

.gm-testnet i {
  background: #9ad9ff;
}

.gm-current-badge {
  color: var(--chain-hi);
  background: var(--chain-surface);
  border-color: color-mix(in srgb,var(--chain) 57%,#3f4b60);
}

.gm-exempt-badge {
  color: #a7e8c5;
  border-color: #70bc9b7a;
  background: #24453c;
}

.gm-current-badge svg,
.gm-exempt-badge svg {
  width: 11px;
  height: 11px;
}

.gm-card-finance {
  margin-bottom: 12px;
  padding: 3px 10px;
  border: 1px solid #46516585;
  border-radius: 9px;
  background: #0e1621a3;
  box-shadow: inset 0 1px 0 #ffffff09;
}

.gm-finance-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 35px;
  min-width: 0;
}

.gm-finance-row > span:first-child {
  color: #acb8cc;
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
}

.gm-finance-row + .gm-finance-row {
  border-top: 1px solid #3a465975;
}

.gm-fee-value {
  display: inline-flex;
  justify-content: flex-end;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.gm-fee-value strong,
.gm-balance-row > strong {
  color: #f1f4fa;
  font-weight: 730;
  font-size: 12px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.gm-fee-value > span,
.gm-balance-row small {
  font-size: 9px;
  color: #a6b3c7;
  font-weight: 600;
}

.gm-fee-exempt {
  align-items: center;
}

.gm-fee-exempt strong {
  color: #9ce8bd;
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.gm-fee-exempt strong svg {
  width: 12px;
  height: 12px;
}

.gm-fee-exempt del {
  font-size: 9px;
  color: #8795ab;
}

.gm-balance-row > strong {
  font-size: 11px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.gm-fee-retry {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px !important;
  font-weight: 730 !important;
  color: #ffd2a1;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.gm-fee-retry svg {
  width: 12px;
  height: 12px;
}

.gm-fee-loading {
  height: 12px;
  width: 69px;
  border-radius: 5px;
  background: linear-gradient(100deg,#384356,#4a5669,#384356);
  background-size: 200% 100%;
  animation: gm-loading 1.5s ease infinite;
}

.gm-balance-loading {
  width: 53px;
}

.gm-balance-muted {
  color: #9baac0;
  font-size: 11px;
}

.gm-balance-row .gm-balance-warning {
  color: #f2c08d;
}

.gm-card-actions {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.gm-action-button {
  display: flex;
  position: relative;
  overflow: hidden;
  isolation: isolate;
  align-items: center;
  gap: 7px;
  width: 100%;
  min-height: 41px;
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb,var(--chain-hi) 70%,#ffffff);
  border-radius: 9px;
  background: linear-gradient(135deg,var(--chain-hi),color-mix(in srgb,var(--chain) 64%,#f0e9fa));
  color: #101723;
  font-size: 12px !important;
  font-weight: 770 !important;
  line-height: 1.2;
  box-shadow: inset 0 1px 0 #ffffff7c,0 4px 15px color-mix(in srgb,var(--chain) 16%,transparent);
  transition: transform .22s,box-shadow .22s,border-color .22s,background .22s;
}

.gm-action-button > span {
  flex: 1;
  text-align: left;
}

.gm-action-button svg {
  width: 15px;
  height: 15px;
}

.gm-action-button .gm-action-arrow {
  width: 13px;
  height: 13px;
  transition: transform .2s;
}

.gm-action-button::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0;
  background: linear-gradient(110deg,transparent 15%,#ffffff55 48%,transparent 82%);
  transform: translateX(-120%);
  transition: transform .62s cubic-bezier(.2,.8,.2,1);
  pointer-events: none;
}

.gm-action-button:not(:disabled):hover {
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 #ffffff90,0 7px 22px color-mix(in srgb,var(--chain) 28%,transparent);
}

.gm-action-button:not(:disabled):hover::before {
  transform: translateX(120%);
}

.gm-action-button:not(:disabled):hover .gm-action-arrow {
  transform: translateX(2px);
}

.gm-action-button:not(:disabled):active {
  transform: scale(.985);
}

.gm-action-button:disabled {
  color: #b9c3d4;
  border-color: #485468;
  background: linear-gradient(145deg,#293343,#202a38);
  box-shadow: inset 0 1px 0 #ffffff10;
}

.gm-action-button[data-state="pending"] {
  color: #f3d9ab;
  border-color: #b68b536b;
  background: linear-gradient(145deg,#48382d,#2b2b32);
}

.gm-action-button[data-state="connect"] {
  color: var(--chain-hi);
  border-color: color-mix(in srgb,var(--chain) 45%,#485468);
  background: linear-gradient(145deg,var(--chain-surface),#26303f);
  box-shadow: inset 0 1px 0 #ffffff15;
}

.gm-card-utilities {
  display: grid;
  grid-template-columns: minmax(0,1fr) minmax(0,1fr);
  gap: 6px;
}

.gm-utility {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  min-width: 0;
  border: 1px solid #455063a0;
  background: linear-gradient(150deg,#252e3c,#1c2330);
  color: #c8d2e2 !important;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 650;
  white-space: nowrap;
  transition: background .22s,color .22s,border-color .22s;
}

.gm-utility:hover {
  border-color: var(--chain-hi);
  color: var(--chain-hi) !important;
  background: var(--chain-surface);
}

.gm-utility svg {
  width: 12px;
  height: 12px;
}

.gm-utility svg:last-child {
  width: 10px;
  height: 10px;
}

.gm-empty {
  min-height: 225px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 9px;
  padding: 25px;
  border: 1px solid #3a4457;
  border-radius: 15px;
  background: #141b27;
}

.gm-empty-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: var(--accent-low);
  color: var(--accent-hi);
  border: 1px solid color-mix(in srgb,var(--accent) 40%,#465267);
}

.gm-empty-icon svg {
  width: 22px;
  height: 22px;
}

.gm-empty h3 {
  font-size: 17px;
  font-weight: 750;
}

.gm-empty p {
  color: var(--muted);
  font-size: 12px;
}

.gm-disclosure {
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 8px;
  margin-top: 15px;
  color: #aebace;
  font-size: 11px;
  line-height: 1.6;
  text-align: left;
}
.gm-disclosure svg { width: 14px; height: 14px; color: var(--accent-hi); margin-top: 2px; }

/* Editorial guide and footer — no outer or inner decorative cards. */
.gm-guide {
  margin-top: 30px;
  padding-block: 19px 0;
  border-top: 1px solid #313b4a;
}
.gm-guide > h2 {
  margin-bottom: 15px;
  font-size: 17px;
  line-height: 1.3;
  font-weight: 780;
  letter-spacing: -.025em;
}
.gm-guide-grid {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 28px;
}
.gm-guide-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.gm-guide-item + .gm-guide-item {
  border-left: 1px solid #313b4a;
  padding-left: 24px;
}
.gm-guide-gm { --guide-tone: #83dcbc; }
.gm-guide-deploy { --guide-tone: #b69bf0; }
.gm-guide-wallet { --guide-tone: #e6c591; }
.gm-guide-item-icon { width: 18px; height: 18px; margin-top: 2px; color: var(--guide-tone); }
.gm-guide-item h3 {
  color: var(--guide-tone);
  font-size: 13px;
  font-weight: 750;
  margin-bottom: 4px;
}
.gm-guide-item p { color: #b3bfd1; font-size: 12px; line-height: 1.65; }

.gm-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 26px;
  padding: 16px 0 7px;
  border-top: 1px solid #313b4a;
}

.gm-footer-brand > img {
  width: 32px;
  height: 32px;
  flex-basis: 32px;
  border-radius: 8px;
  box-shadow: none;
}

.gm-footer-brand strong {
  font-size: 13px;
}

.gm-footer-brand small {
  font-size: 9px;
  margin-top: 2px;
}

.gm-footer-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 15px;
}

.gm-footer-links a {
  color: #c1ccdc;
  font-size: 11px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: color .18s;
}

.gm-footer-links a:hover {
  color: var(--accent-hi);
}

.gm-footer-links svg {
  width: 10px;
  height: 10px;
}

.gm-footer-network {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: #c1ccdc;
  font-size: 11px;
  white-space: nowrap;
}

.gm-footer-network > img {
  width: 16px;
  height: 16px;
  object-fit: contain;
  border-radius: 50%;
}

/* ==========================================================================
   Chakra-portalled dialogs. All surfaces use explicit scoped styles.
   ========================================================================== */
.gm-dialog {
  --dialog-hi: color-mix(in srgb,var(--dialog-tone) 48%,#ffffff);
  --dialog-soft: color-mix(in srgb,var(--dialog-tone) 15%,#263040);
  overflow: hidden;
}

.gm-dialog-top {
  position: relative;
  padding: 23px 23px 19px;
  border-bottom: 1px solid #465064;
  background:
    radial-gradient(ellipse at 10% 0%,color-mix(in srgb,var(--dialog-tone) 22%,transparent),transparent 70%),
    linear-gradient(140deg,#2a3344,#1c2330 66%);
}

.gm-dialog-top::before {
  content: "";
  position: absolute;
  top: 0;
  height: 2px;
  left: 0;
  right: 0;
  background: linear-gradient(90deg,var(--dialog-tone),#ada6ed,#e9c38b);
  pointer-events: none;
}

.gm-dialog-chain {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 650;
  color: var(--dialog-hi);
  margin-bottom: 11px;
}

.gm-dialog-chain img,
.gm-dialog-chain svg {
  width: 21px;
  height: 21px;
  border-radius: 50%;
  object-fit: contain;
}

.gm-dialog-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #e7cc9d;
  background: #44392d;
  border: 1px solid #a68a6175;
  border-radius: 7px;
  padding: 5px 8px;
  font-size: 11px;
  font-weight: 720;
  line-height: 1.1;
  margin-bottom: 11px;
}

.gm-dialog-status svg {
  width: 14px;
  height: 14px;
}

.gm-dialog-status-confirmed {
  color: #abebc7;
  background: #26473c;
  border-color: #7ec5a67a;
}

.gm-dialog-status-reverted {
  color: #ffb1b0;
  background: #553135;
  border-color: #dd7b7c8a;
}

.gm-dialog-top h2 {
  font-size: 26px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: -.04em;
  margin-bottom: 6px;
}

.gm-dialog-top p {
  font-size: 13px;
  color: #bdc9dc;
  line-height: 1.6;
}

.gm-dialog-body {
  padding: 19px 23px 22px;
}

.gm-tx-details {
  display: grid;
  gap: 7px;
  grid-template-columns: repeat(3,minmax(0,1fr));
  margin-bottom: 13px;
}

.gm-tx-details > div {
  min-width: 0;
  border: 1px solid #414c60;
  background: #131b27;
  border-radius: 9px;
  padding: 10px;
}

.gm-tx-details span,
.gm-hash > span {
  display: block;
  font-size: 10px;
  color: #acb8ce;
  margin-bottom: 5px;
}

.gm-tx-details strong {
  display: block;
  font-size: 11px;
  font-weight: 750;
  color: #edf2f8;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.gm-hash {
  border: 1px solid #414d61;
  border-radius: 10px;
  background: #121a26;
  padding: 12px;
  margin-bottom: 15px;
}

.gm-hash code {
  display: block;
  overflow-wrap: anywhere;
  color: var(--dialog-hi);
  font-size: 12px;
  font-family: ui-monospace,SFMono-Regular,Consolas,monospace;
}

.gm-dialog-primary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding-inline: 12px;
  min-height: 42px;
  border: 1px solid var(--dialog-hi);
  border-radius: 10px;
  background: linear-gradient(135deg,var(--dialog-hi),color-mix(in srgb,var(--dialog-tone) 60%,#e0e5f7));
  color: #121926 !important;
  font-size: 12px;
  font-weight: 750;
  box-shadow: inset 0 1px 0 #ffffff70;
  transition: opacity .2s,transform .2s;
}

.gm-dialog-primary:hover {
  transform: translateY(-1px);
  opacity: .94;
}

.gm-dialog-primary svg {
  width: 15px;
  height: 15px;
}

.gm-dialog-close {
  height: 35px;
  width: 100%;
  margin-top: 9px;
  border-radius: 8px;
  color: #b5c1d4;
  background: #202937;
  border: 1px solid #414d60;
  font-size: 12px !important;
  font-weight: 650 !important;
  transition: color .2s,border-color .2s;
}

.gm-dialog-close:hover {
  color: #fff;
  border-color: var(--dialog-hi);
}

.gm-dialog-calendar-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 11px;
  color: var(--dialog-hi);
  background: var(--dialog-soft);
  border: 1px solid color-mix(in srgb,var(--dialog-tone) 40%,#4b576c);
  margin-bottom: 10px;
}

.gm-dialog-calendar-icon svg {
  width: 22px;
  height: 22px;
}

.gm-streak-dialog-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
  margin-bottom: 17px;
}

.gm-streak-dialog-stats > div {
  border: 1px solid #465065;
  border-radius: 10px;
  background: #121a26;
  padding: 12px;
  min-width: 0;
}

.gm-streak-dialog-stats > div > span {
  font-size: 11px;
  color: #adbacf;
  line-height: 1.2;
  display: block;
}

.gm-streak-dialog-stats strong {
  display: block;
  font-size: 29px;
  color: #f2ce91;
  font-weight: 800;
  letter-spacing: -.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  margin-top: 6px;
}

.gm-streak-dialog-stats > div:last-child strong {
  color: var(--dialog-hi);
}

.gm-streak-dialog-stats small {
  font-size: 12px;
  color: #b5c2d5;
  font-weight: 650;
}

.gm-calendar-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}

.gm-calendar-controls h3 {
  font-size: 15px;
  font-weight: 750;
  color: #edf2fa;
}

.gm-calendar-select {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 9px;
  height: 36px;
  border: 1px solid color-mix(in srgb,var(--dialog-tone) 40%,#4e586b);
  border-radius: 9px;
  background: #222c3b;
  min-width: 0;
  max-width: 205px;
}

.gm-calendar-select img {
  height: 17px;
  width: 17px;
  object-fit: contain;
  border-radius: 50%;
}

.gm-calendar-select select {
  appearance: none;
  height: 34px;
  min-width: 0;
  max-width: 100%;
  background: transparent;
  color: #f1f4fb;
  border: 0;
  font-size: 12px;
  font-weight: 650;
}

.gm-calendar-select select option {
  background: #151d2b;
  color: #f1f4fb;
}

.gm-calendar-select svg {
  color: var(--dialog-hi);
  width: 13px;
  height: 13px;
}

.gm-calendar {
  display: grid;
  grid-template-columns: repeat(7,minmax(0,1fr));
  gap: 5px;
  text-align: center;
}

.gm-weekday {
  color: #9daac0;
  font-size: 10px;
  font-weight: 650;
  padding-block: 3px;
}

.gm-calendar-day {
  min-height: 42px;
  aspect-ratio: 1.2;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 4px;
  background: #19212d;
  border: 1px solid #3c475a;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 650;
  color: #a5b1c6;
  font-variant-numeric: tabular-nums;
}

.gm-calendar-day i {
  width: 5px;
  height: 5px;
  display: block;
  border-radius: 50%;
  background: #526075;
}

.gm-calendar-day svg {
  width: 13px;
  height: 13px;
  color: var(--dialog-hi);
}

.gm-calendar-done {
  background: var(--dialog-soft);
  border-color: color-mix(in srgb,var(--dialog-tone) 60%,#4c586c);
  color: #f0f5fb;
}

.gm-calendar-today {
  border-color: var(--dialog-hi);
  box-shadow: inset 0 1px 0 #ffffff20,0 0 10px color-mix(in srgb,var(--dialog-tone) 15%,transparent);
  color: var(--dialog-hi);
}

.gm-calendar-future {
  opacity: .46;
}

.gm-calendar-legend {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 11px;
  margin-top: 14px;
  font-size: 10px;
  color: #afbbce;
}

.gm-calendar-legend > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.gm-calendar-legend i {
  width: 9px;
  height: 9px;
  border-radius: 3px;
  background: #293544;
  border: 1px solid #526075;
}

.gm-calendar-legend .gm-legend-done {
  background: var(--dialog-soft);
  border-color: var(--dialog-tone);
}

.gm-calendar-legend .gm-legend-today {
  background: transparent;
  border-color: var(--dialog-hi);
}

.gm-calendar-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: #9eabc0;
  font-size: 11px;
  margin-block: 11px !important;
}

.gm-calendar-note svg {
  width: 13px;
  height: 13px;
  margin-top: 2px;
}

/* ==========================================================================
   Responsive layout and motion.
   ========================================================================== */
.gm-spin {
  animation: gm-spin .9s linear infinite;
}

@keyframes gm-spin {
  to { transform: rotate(360deg); }
}

@keyframes gm-enter {
  from {
    opacity: 0;
    transform: translateY(7px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes gm-header-light {
  from { background-position: 0% 50%; }
  to { background-position: 100% 50%; }
}

@keyframes gm-sheen {
  0%,76% { transform: translateX(-125%); }
  90%,100% { transform: translateX(125%); }
}

@keyframes gm-loading {
  from { background-position: 100% 0; }
  to { background-position: -100% 0; }
}

@media (min-width: 1500px) {
  .gm-network-grid {
    grid-template-columns: repeat(5,minmax(0,1fr));
  }
}

@media (max-width: 1399px) {
  .gm-shell {
    padding-inline: 24px;
  }
  .gm-header-inner {
    gap: 13px;
  }
  .gm-nav-link {
    padding-inline: 9px;
    font-size: 12px;
  }
  .gm-hero {
    grid-template-columns: minmax(0,1fr) minmax(285px,350px);
    gap: 28px;
  }
}

@media (max-width: 1190px) {
  .gm-header-inner {
    grid-template-columns: minmax(0,1fr) max-content;
    min-height: 0;
    gap: 9px 12px;
    padding-block: 10px;
  }
  .gm-header-identity {
    grid-row: 1;
    grid-column: 1;
  }
  .gm-wallet {
    grid-row: 1;
    grid-column: 2;
  }
  .gm-nav {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  #gm-workspace {
    scroll-margin-top: 148px;
  }
  .gm-network-grid {
    grid-template-columns: repeat(3,minmax(0,1fr));
  }
  .gm-toolbar-controls {
    flex-wrap: wrap;
  }
}

@media (max-width: 880px) {
  .gm-main {
    padding-top: 25px;
  }
  .gm-hero {
    grid-template-columns: minmax(0,1fr) minmax(250px,300px);
    gap: 20px;
    margin-bottom: 18px;
  }
  .gm-hero h1 {
    font-size: clamp(31px,5vw,47px);
  }
  .gm-hero-content > p {
    font-size: 13px;
  }
  .gm-streak-preview {
    padding-left: 17px;
  }
  .gm-overview-counts { gap: 8px 14px; }
  .gm-network-grid {
    grid-template-columns: repeat(2,minmax(0,1fr));
    gap: 11px;
  }
  .gm-toolbar-controls {
    width: 100%;
    justify-content: space-between;
  }
  .gm-search {
    flex: 1;
    width: auto;
    max-width: 100%;
  }
  .gm-guide-grid {
    gap: 14px;
  }
  .gm-guide-item + .gm-guide-item { padding-left: 14px; }
}

@media (max-width: 760px) {
  .gm-hero {
    grid-template-columns: minmax(0,1fr);
    gap: 18px;
  }
  .gm-streak-preview {
    padding: 13px 0 0;
    border-left: 0;
    border-top: 1px solid #313b4a;
  }
  .gm-guide-grid { grid-template-columns: minmax(0,1fr); gap: 16px; }
  .gm-guide-item + .gm-guide-item { border-left: 0; padding-left: 0; }
}

@media (max-width: 650px) {
  .gm-shell {
    padding-inline: 15px;
  }
  .gm-header-inner {
    gap: 8px;
  }
  .gm-header-identity {
    gap: 7px;
  }
  .gm-back {
    width: 35px;
    height: 35px;
    padding: 0;
    flex: 0 0 35px;
  }
  .gm-back span {
    display: none;
  }
  .gm-brand {
    gap: 7px;
  }
  .gm-brand > img {
    width: 35px;
    height: 35px;
    flex-basis: 35px;
    border-radius: 9px;
  }
  .gm-brand-copy strong {
    font-size: 14px;
  }
  .gm-brand-copy small {
    font-size: 9px;
  }
  .gm-wallet {
    gap: 5px;
  }
  .gm-wallet-button {
    height: 36px;
    padding-inline: 8px;
    font-size: 11px !important;
  }
  .gm-wallet-network,
  .gm-wallet-account {
    width: 36px;
    min-width: 36px;
    max-width: 36px;
    padding: 0;
  }
  .gm-wallet-network > span,
  .gm-wallet-account > span,
  .gm-wallet-button .gm-wallet-chevron {
    display: none;
  }
  .gm-wallet-connect-full {
    display: none;
  }
  .gm-wallet-connect-short {
    display: inline;
  }
  .gm-nav {
    width: 100%;
    gap: 3px;
    padding: 4px;
    border-radius: 11px;
  }
  .gm-nav-link {
    height: 33px;
    gap: 4px;
    padding-inline: 7px;
    font-size: 10px;
  }
  .gm-nav-link > svg {
    width: 12px;
    height: 12px;
  }
  .gm-nav-ip > .gm-nav-arrow {
    width: 10px;
    height: 10px;
  }
  .gm-nav-divider {
    margin-inline: 0;
    height: 19px;
  }
  #gm-workspace {
    scroll-margin-top: 120px;
  }
  .gm-main {
    padding-top: 22px;
  }
  .gm-hero {
    grid-template-columns: minmax(0,1fr);
    gap: 17px;
  }
  .gm-hero h1 {
    font-size: clamp(34px,8vw,49px);
    margin-block: 11px;
  }
  .gm-hero-link { margin-top: 10px; }
  .gm-overview-line { margin-bottom: 16px; padding-block: 10px; }
  .gm-overview-counts { gap: 8px 12px; font-size: 11px; }
  .gm-streak-value { margin-top: 8px; }
  .gm-workspace-top {
    gap: 8px;
    margin-bottom: 15px;
  }
  .gm-tabs .gm-tab-list {
    width: 100%;
  }
  .gm-tabs .gm-tab {
    flex: 1;
    min-width: 0;
    gap: 7px;
    height: 39px;
    padding-inline: 10px;
    font-size: 12px;
  }
  .gm-workspace-meta {
    font-size: 10px;
  }
  .gm-toolbar-heading h2 {
    font-size: 20px;
  }
  .gm-toolbar-controls {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 7px;
  }
  .gm-filter {
    justify-content: space-between;
  }
  .gm-filter button {
    flex: 1;
    padding-inline: 7px;
  }
  .gm-search {
    width: 100%;
    flex: 0 0 42px;
  }
  .gm-network-grid {
    gap: 10px;
  }
  .gm-network-card {
    padding: 12px;
  }
  .gm-chain-emblem {
    width: 39px;
    height: 39px;
    flex-basis: 39px;
  }
  .gm-chain-emblem > img,
  .gm-chain-emblem > svg {
    width: 25px;
    height: 25px;
  }
  .gm-card-name h3 {
    font-size: 14px;
  }
  .gm-guide {
    margin-top: 24px;
    padding-top: 15px;
  }
  .gm-footer {
    justify-content: center;
    gap: 13px;
  }
  .gm-footer-brand {
    justify-content: center;
  }
  .gm-footer-links {
    justify-content: center;
  }
}

@media (max-width: 520px) {
  .gm-network-grid {
    grid-template-columns: minmax(0,1fr);
  }
  .gm-network-card {
    padding: 14px;
  }
  .gm-chain-emblem {
    width: 44px;
    height: 44px;
    flex-basis: 44px;
  }
  .gm-chain-emblem > img,
  .gm-chain-emblem > svg {
    width: 28px;
    height: 28px;
  }
  .gm-card-name h3 {
    font-size: 16px;
  }
  .gm-card-finance {
    padding-inline: 12px;
  }
  .gm-finance-row {
    min-height: 36px;
  }
  .gm-action-button {
    min-height: 43px;
  }
  .gm-utility {
    height: 35px;
  }
}

@media (max-width: 380px) {
  .gm-shell {
    padding-inline: 11px;
  }
  .gm-brand > img {
    width: 31px;
    height: 31px;
    flex-basis: 31px;
  }
  .gm-brand-copy strong {
    font-size: 13px;
  }
  .gm-brand-copy small {
    font-size: 8px;
  }
  .gm-header-identity {
    gap: 6px;
  }
  .gm-back {
    width: 30px;
    height: 33px;
    flex-basis: 30px;
  }
  .gm-nav-link {
    padding-inline: 5px;
    gap: 3px;
  }
  .gm-nav-ip > .gm-nav-arrow {
    display: none;
  }
  .gm-overview-counts { gap: 7px 10px; }
  .gm-mini-calendar { gap: 2px; }
  .gm-streak-top { gap: 8px; }
  .gm-dialog-top,
  .gm-dialog-body {
    padding-inline: 14px;
  }
  .gm-tx-details {
    gap: 5px;
  }
  .gm-tx-details > div {
    padding: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .gm-page *,
  .gm-page *::before,
  .gm-page *::after,
  .gm-dialog,
  .gm-dialog *,
  .gm-dialog *::before,
  .gm-dialog *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}

`;
