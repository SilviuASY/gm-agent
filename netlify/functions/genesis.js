import { createClient } from '@libsql/client';
import { JsonRpcProvider, Wallet } from 'ethers';
import { createReputationReader, normalizeWallet, makeMintAuthorization, GENESIS_THRESHOLD, GenesisError } from './lib/genesis-reputation.js';

let db, provider, reader, schema;
function init() {
  db ||= createClient({url:process.env.TURSO_DB_URL,authToken:process.env.TURSO_DB_TOKEN});
  provider ||= new JsonRpcProvider(
  process.env.GENESIS_RPC_URL || process.env.SONEIUM_RPC_URL
);
  reader ||= createReputationReader(provider);
  schema ||= db.execute(`CREATE TABLE IF NOT EXISTS genesis_season_scores (
    season_start INTEGER NOT NULL, address TEXT NOT NULL, score INTEGER NOT NULL,
    confirmed_block INTEGER NOT NULL, block_hash TEXT NOT NULL, gm_count INTEGER NOT NULL,
    updated_at INTEGER NOT NULL, PRIMARY KEY (season_start,address)
  )`).then(()=>db.execute(`CREATE INDEX IF NOT EXISTS genesis_season_rank ON genesis_season_scores(season_start,score DESC,address ASC)`)).catch(e=>{schema=undefined;throw e;});
  return schema;
}
const headers = {'Content-Type':'application/json','Cache-Control':'no-store'};
const json = (statusCode, body)=>({statusCode,headers,body:JSON.stringify(body)});
const signingEnabled = ()=>process.env.GENESIS_MINT_SIGNING_ENABLED === 'true';
async function walletScore(wallet,start) {
  const result = await db.execute({sql:'SELECT confirmed_block,block_hash,gm_count FROM genesis_season_scores WHERE season_start=? AND address=?',args:[start,wallet]});
  const row = result.rows[0];
  const cached = row ? {block:Number(row.confirmed_block),hash:row.block_hash,count:Number(row.gm_count)} : undefined;
  const fresh = await reader.score(wallet,start,cached);
  // Never let an older concurrent request overwrite a newer confirmed score.
  await db.execute({sql:`INSERT INTO genesis_season_scores(season_start,address,score,confirmed_block,block_hash,gm_count,updated_at)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(season_start,address) DO UPDATE SET
    score=excluded.score,confirmed_block=excluded.confirmed_block,block_hash=excluded.block_hash,
    gm_count=excluded.gm_count,updated_at=excluded.updated_at
    WHERE excluded.confirmed_block>=genesis_season_scores.confirmed_block`,args:[start,wallet,fresh.score,fresh.block,fresh.hash,fresh.gmCount,Date.now()]});
  return fresh;
}
async function leaderboard(start,params) {
  if (params.userAddress) {
    const wallet=normalizeWallet(params.userAddress);
    const result=await db.execute({sql:`SELECT score FROM genesis_season_scores WHERE season_start=? AND address=?`,args:[start,wallet]});
    const score=Number(result.rows[0]?.score||0);
    const rank=await db.execute({sql:`SELECT COUNT(*) AS n FROM genesis_season_scores WHERE season_start=? AND (score>? OR (score=? AND address<?)) AND score>0`,args:[start,score,score,wallet]});
    const total=await db.execute({sql:`SELECT COUNT(*) AS n FROM genesis_season_scores WHERE season_start=? AND score>0`,args:[start]});
    return {score,rank:score?Number(rank.rows[0].n)+1:null,total_users:Number(total.rows[0].n),seasonStartBlock:start};
  }
  const search=typeof params.search==='string' ? params.search.trim().toLowerCase() : '';
  if(search && !/^(?:0x)?[0-9a-f]{1,40}$/.test(search)) throw new GenesisError('Invalid address search');
  const result=await db.execute({sql:`WITH ranked AS (SELECT address,score,ROW_NUMBER() OVER (ORDER BY score DESC,address ASC) AS rank FROM genesis_season_scores WHERE season_start=? AND score>0)
    SELECT address,score,rank FROM ranked ${search?'WHERE address LIKE ?':''} ORDER BY rank LIMIT ${search?10:50}`,args:search?[start,`%${search}%`]:[start]});
  const rows=result.rows.map(row=>({address:row.address,score:Number(row.score),rank:Number(row.rank)}));
  return {...(search?{users:rows}:{leaderboard:rows}),total:rows.length,seasonStartBlock:start};
}
export const handler=async event=>{
  if (!['GET','POST'].includes(event.httpMethod)) return json(405,{error:'Method not allowed'});
  try {
    await init();
    const start=await reader.season();
    if(event.httpMethod==='GET') return json(200,await leaderboard(start,event.queryStringParameters||{}));
    let body;try{body=JSON.parse(event.body||'{}');}catch{throw new GenesisError('Invalid JSON');}
    if(!body || !['status','authorize'].includes(body.action)) throw new GenesisError('Invalid action');
    const wallet=normalizeWallet(body.wallet);
    if(body.action==='authorize' && !signingEnabled()) throw new GenesisError('Community mint is not open yet',409);
    const state=await reader.state(wallet);
    if(body.action==='authorize' && (!state.enabled || state.claimed)) throw new GenesisError(state.claimed?'Wallet already claimed its Genesis IP':'Community mint is not open yet',409);
    const fresh=await walletScore(wallet,start);
    if(body.action==='status') return json(200,{wallet,score:fresh.score,breakdown:fresh.breakdown,confirmedBlock:fresh.block,seasonStartBlock:start,threshold:GENESIS_THRESHOLD,claimed:state.claimed,mintEnabled:state.enabled&&signingEnabled(),eligible:fresh.score>=GENESIS_THRESHOLD&&!state.claimed});
    // No client-provided score, deadline, epoch or chain are accepted.
    const timestamp=(await provider.getBlock('latest')).timestamp;
    const signer=process.env.SIGNER_PRIVATE_KEY ? new Wallet(process.env.SIGNER_PRIVATE_KEY) : null;
    const auth=await makeMintAuthorization({wallet,score:fresh.score,state,signer,timestamp,signingEnabled:signingEnabled()});
    return json(200,auth);
  } catch(error) {
    if(error instanceof GenesisError) return json(error.status,{error:error.message});
    // Do not log raw RPC URLs, private keys, or upstream error bodies.
    console.error('Genesis reputation operation failed',error?.code||error?.name||'Error');
    return json(503,{error:'Genesis reputation temporarily unavailable. Please try again later.'});
  }
};
