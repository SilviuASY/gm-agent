import { useQuery } from "@tanstack/react-query";
import { GENESIS_API_URL, GENESIS_IP_THRESHOLD } from "../constants/contracts";
import type { Address, Hex } from "viem";

export interface GenesisStatus {
  wallet: Address;
  score: number;
  threshold: number;
  confirmedBlock: number;
  seasonStartBlock: number;
  breakdown: Record<string,number>;
  eligible: boolean;
  claimed: boolean;
  mintEnabled: boolean;
}
export interface GenesisAuthorization {score:number;deadline:number;epoch:number;signature:Hex}
async function request<T>(wallet: Address, action: "status"|"authorize", signal?:AbortSignal):Promise<T>{
  const response=await fetch(GENESIS_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({wallet,action}),signal});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error||"Genesis reputation unavailable");
  return data as T;
}
export const genesisQueryKey=(wallet?:Address)=>["genesis-reputation",wallet?.toLowerCase()] as const;
export function useGenesisReputation(wallet?:Address, enabled=true){
  return useQuery({queryKey:genesisQueryKey(wallet),enabled:!!wallet&&enabled,queryFn:async({signal})=>{
    const status=await request<GenesisStatus>(wallet!,"status",signal);
    if(status.wallet.toLowerCase()!==wallet!.toLowerCase() || status.threshold!==GENESIS_IP_THRESHOLD || !Number.isSafeInteger(status.score)||status.score<0) throw new Error("Invalid Genesis response");
    return status;
  },staleTime:15000,refetchInterval:60000,retry:1});
}
export async function fetchGenesisAuthorization(wallet:Address){
  const auth=await request<GenesisAuthorization>(wallet,"authorize");
  if(!Number.isSafeInteger(auth.score)||auth.score<GENESIS_IP_THRESHOLD||!Number.isSafeInteger(auth.deadline)||!Number.isSafeInteger(auth.epoch)||!/^0x[0-9a-f]{130}$/i.test(auth.signature)) throw new Error("Invalid mint authorization");
  return auth;
}
