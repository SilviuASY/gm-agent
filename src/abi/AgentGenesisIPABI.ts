export const agentGenesisIPABI = [
  {type:"function",name:"mintCommunity",stateMutability:"nonpayable",inputs:[
    {name:"score",type:"uint256"},{name:"deadline",type:"uint256"},{name:"epoch",type:"uint256"},{name:"signature",type:"bytes"}
  ],outputs:[{name:"tokenId",type:"uint256"}]},
  {type:"function",name:"hasClaimed",stateMutability:"view",inputs:[{name:"wallet",type:"address"}],outputs:[{name:"",type:"bool"}]},
  {type:"function",name:"communityMintEnabled",stateMutability:"view",inputs:[],outputs:[{name:"",type:"bool"}]},
] as const;
