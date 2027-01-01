export const agentGenesisIPABI = [
  {type:"function",name:"mintCommunity",stateMutability:"nonpayable",inputs:[
    {name:"score",type:"uint256"},{name:"deadline",type:"uint256"},{name:"epoch",type:"uint256"},{name:"signature",type:"bytes"}
  ],outputs:[{name:"tokenId",type:"uint256"}]},
  {type:"function",name:"hasClaimed",stateMutability:"view",inputs:[{name:"wallet",type:"address"}],outputs:[{name:"",type:"bool"}]},
  {type:"function",name:"communityMintEnabled",stateMutability:"view",inputs:[],outputs:[{name:"",type:"bool"}]},
  {type:"function",name:"implementationVersion",stateMutability:"pure",inputs:[],outputs:[{name:"",type:"uint256"}]},
  {type:"function",name:"MAX_SUPPLY",stateMutability:"view",inputs:[],outputs:[{name:"",type:"uint256"}]},
  {type:"function",name:"totalSupply",stateMutability:"view",inputs:[],outputs:[{name:"",type:"uint256"}]},
  {type:"function",name:"remainingSupply",stateMutability:"view",inputs:[],outputs:[{name:"",type:"uint256"}]},
  {type:"function",name:"communityRemaining",stateMutability:"view",inputs:[],outputs:[{name:"",type:"uint256"}]},
  {type:"error",name:"MaxSupplyExceeded",inputs:[]},
  {type:"error",name:"CommunitySupplyExceeded",inputs:[]},
] as const;
