import { Contract, Interface, getAddress, id, zeroPadValue, ZeroAddress } from 'ethers';

// The proxy address is deliberately fixed and never supplied by a client.
export const GENESIS_IP_CONTRACT = '0x7e8b3fa72882dc5cb4d36a32fc4863e71c639e11';
export const GENESIS_CHAIN_ID = 1868;
export const GENESIS_THRESHOLD = 50;
export const GENESIS_ABI = [
  'function seasonStartBlock() view returns (uint256)',
  'function REPUTATION_THRESHOLD() view returns (uint256)',
  'function authorizedSigner() view returns (address)',
  'function signerEpoch() view returns (uint256)',
  'function communityMintEnabled() view returns (bool)',
  'function hasClaimed(address) view returns (bool)',
];
export const GENESIS_DOMAIN = {name: 'Agent Protocol - Genesis IP', version: '1', chainId: GENESIS_CHAIN_ID, verifyingContract: GENESIS_IP_CONTRACT};
export const GENESIS_TYPES = {MintAuthorization: [
  {name: 'wallet', type: 'address'}, {name: 'score', type: 'uint256'},
  {name: 'deadline', type: 'uint256'}, {name: 'signerEpoch', type: 'uint256'},
]};
const gmContract = '0x92030eb87e27ed80351f346dea4b14ac61a1f57c';
const gmEvent = new Interface(['event GM(address indexed user,uint256 tokenId)']);
const counters = [
  ['votes', '0xd01c919c63856a9732a6a0bafc63eb2494e4a19f', 'getUserVotes'],
  ['checkIns', '0x72c89ba5def57c642582e536d351483b9d85ca8c', 'getUserCheckIns'],
  ['deployments', '0x539040c447a4a0d61c396b74308efe959a2ed86a', 'getUserDeploymentCount'],
  ['agentGM', '0xb19922c27c86cc08dc4f0f3cb4e76c30494c22dc', 'totalUserGM'],
  ['partnerActions', '0x2356e0c4475d8bfE1c9fe004715a2808ab0eb72e'.toLowerCase(), 'getUserTotalActions'],
];
export class GenesisError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function normalizeWallet(value) {
  if (typeof value !== 'string') throw new GenesisError('Invalid wallet address');
  try { const address = getAddress(value); if (address === ZeroAddress) throw new Error(); return address.toLowerCase(); }
  catch { throw new GenesisError('Invalid wallet address'); }
}
function safeNumber(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid chain integer');
  return n;
}
export function counterDelta(before, after) {
  const delta = BigInt(after) - BigInt(before);
  if (delta < 0n) throw new Error('Counter decreased; manual reconciliation required');
  return safeNumber(delta);
}
export function isNewGmLog(log, wallet, start, end) {
  const topic = zeroPadValue(wallet, 32).toLowerCase();
  return !log.removed && log.address.toLowerCase() === gmContract &&
    log.blockNumber >= start && log.blockNumber <= end &&
    log.topics[0]?.toLowerCase() === id('GM(address,uint256)').toLowerCase() &&
    log.topics[1]?.toLowerCase() === topic;
}

// Count GM actions, not transferable ERC-721 balances. Permissionless transfers
// of old GM tokens cannot buy a reputation score. All reads are pinned to a safe block.
async function countGm(provider, wallet, start, end, cached) {
  let count = 0;
  let from = start;
  if (cached && cached.block >= start && cached.block <= end && Number.isSafeInteger(cached.count) && cached.count >= 0) {
    const prior = await provider.getBlock(cached.block);
    if (prior?.hash === cached.hash) { count = cached.count; from = cached.block + 1; }
  }
  // RPC providers differ in their log range limits; split only known range errors.
  const topics = [gmEvent.getEvent('GM').topicHash, zeroPadValue(wallet, 32)];
  async function scan(a, b) {
    try {
      const logs = await provider.getLogs({address: gmContract, topics, fromBlock: a, toBlock: b});
      const seen = new Set();
      for (const log of logs) {
        if (!isNewGmLog(log, wallet, a, b)) throw new Error('Unexpected GM log from RPC');
        gmEvent.parseLog(log); // reject malformed log data
        const key = `${log.transactionHash}:${log.index}`;
        if (seen.has(key)) throw new Error('Duplicate GM log from RPC');
        seen.add(key);
      }
      return seen.size;
    } catch (error) {
      const msg = `${error?.shortMessage || ''} ${error?.message || ''} ${error?.info?.error?.message || ''}`;
      if (a < b && /range|too many|limit exceeded|response size|query returned more/i.test(msg)) {
        const mid = Math.floor((a+b)/2);
        return await scan(a, mid) + await scan(mid+1, b);
      }
      throw error;
    }
  }
  // Persist the safe checkpoint only after the entire scan is successful.
  for (; from <= end; from += 100000) count += await scan(from, Math.min(end, from+99999));
  return safeNumber(count);
}
export function createReputationReader(provider, options = {}) {
  const genesis = options.genesis || new Contract(GENESIS_IP_CONTRACT, GENESIS_ABI, provider);
  const contracts = options.counters || counters.map(([key,address,method]) => ({key, method, contract: new Contract(address,[`function ${method}(address) view returns (uint256)`],provider)}));
  async function season() {
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== GENESIS_CHAIN_ID) throw new Error('RPC is not Soneium mainnet');
    const [start, threshold] = await Promise.all([genesis.seasonStartBlock(), genesis.REPUTATION_THRESHOLD()]);
    if (safeNumber(threshold) !== GENESIS_THRESHOLD || safeNumber(start) === 0) throw new Error('Unexpected Genesis configuration');
    return safeNumber(start);
  }
  async function score(wallet, start, cached) {
    const safe = await provider.getBlock('safe');
    if (!safe?.hash) throw new Error('RPC safe block unavailable');
    const end = safeNumber(safe.number);
    if (end < start) return {score: 0, breakdown: {gm:0,votes:0,checkIns:0,deployments:0,agentGM:0,partnerActions:0}, block:end, hash:safe.hash, gmCount:0};
    const results = await Promise.all(contracts.map(async ({key,method,contract}) => {
      const [before, after] = await Promise.all([contract[method](wallet,{blockTag:start-1}),contract[method](wallet,{blockTag:end})]);
      return [key,counterDelta(before, after)];
    }));
    const gm = await (options.countGm || countGm)(provider,wallet,start,end,cached);
    const same = await provider.getBlock(end);
    if (same?.hash !== safe.hash) throw new Error('Chain changed while calculating reputation');
    const breakdown = {gm,...Object.fromEntries(results)};
    return {score:safeNumber(Object.values(breakdown).reduce((a,b)=>a+b,0)),breakdown,block:end,hash:safe.hash,gmCount:gm};
  }
  async function state(wallet) {
    const [claimed, enabled, signer, epoch] = await Promise.all([genesis.hasClaimed(wallet),genesis.communityMintEnabled(),genesis.authorizedSigner(),genesis.signerEpoch()]);
    return {claimed, enabled, signer, epoch:safeNumber(epoch)};
  }
  return {season,score,state};
}

export async function makeMintAuthorization({wallet, score, state, signer, timestamp, signingEnabled}) {
  if (!signingEnabled) throw new GenesisError('Community mint is not open yet', 409);
  if (!state.enabled) throw new GenesisError('Community mint is not open yet', 409);
  if (state.claimed) throw new GenesisError('Wallet already claimed its Genesis IP', 409);
  if (score < GENESIS_THRESHOLD) throw new GenesisError('At least 50 new reputation points are required', 403);
  if (!signer || state.signer.toLowerCase() !== signer.address.toLowerCase() || state.signer === ZeroAddress) throw new Error('Genesis signer mismatch');
  const deadline = safeNumber(timestamp) + 600;
  const message = {wallet, score, deadline, signerEpoch:state.epoch};
  const signature = await signer.signTypedData(GENESIS_DOMAIN,GENESIS_TYPES,message);
  return {score,deadline,epoch:state.epoch,signature};
}
