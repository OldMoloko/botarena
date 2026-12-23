/* BotArena deterministic sealed-bid simulation. No external dependencies. */
(function(root){
  'use strict';
  const ORDER_COUNT=30, CAPACITY=24, UNIT_COST=3, VERSION='1.0.0';
  function hash(text){let h=2166136261; for(const b of new TextEncoder().encode(String(text))){h=Math.imul(h^b,16777619)>>>0;}return h.toString(16).padStart(8,'0');}
  function rng(seed){let s=parseInt(hash(seed),16)>>>0;return ()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
  function createOrders(seed){const next=rng('orders:'+String(seed));return Array.from({length:ORDER_COUNT},(_,i)=>({id:i+1,size:1+Math.floor(next()*5),ceiling:8+Math.floor(next()*21)}));}
  function feasible(s){return s.capacity>=s.size && s.ceiling>s.cost;}
  function bidAt(s,value){return feasible(s)?Math.min(s.ceiling,Math.max(s.cost+1,Math.round(value))):null;}
  const bots={
    sprint:{name:'SPRINT',version:'1.0',description:'Volume first. Low bids, fast capacity deployment.',color:'#ffad58',bid:s=>bidAt(s,s.cost+2)},
    marge:{name:'MARGE',version:'1.0',description:'Margin first. Demands a high share of the available spread.',color:'#a9a0ff',bid:s=>bidAt(s,s.cost+(s.ceiling-s.cost)*.84)},
    taktik:{name:'TAKTIK',version:'1.0',description:'Time-aware. Preserves capacity for high-value orders.',color:'#66e2d0',bid:s=>{if(!feasible(s))return null;const margin=(s.ceiling-s.cost)/s.size;if(s.remaining>9 && margin<3.6 && s.capacity/s.remaining<1.6)return null;return bidAt(s,s.cost+Math.max(2,(s.ceiling-s.cost)*.46));}},
    random:{name:'ZUFALL',version:'1.0',description:'Fixed seed. Reproducible bids across the valid range.',color:'#f3d16b',bid:s=>{if(!feasible(s))return null;const n=rng(s.seed+':random:'+s.order)();return n<.12?null:s.cost+1+Math.floor((s.ceiling-s.cost)*((n-.12)/.88));}},
    taktik2:{name:'TAKTIK',version:'2.0',description:'Selective margin per unit and an end-of-leg capacity release.',color:'#63b3ff',bid:s=>{if(!feasible(s))return null;const ratio=(s.ceiling-s.cost)/s.size;const threshold=s.remaining>15?5.0:s.remaining>7?3.4:1;const spare=s.capacity/Math.max(1,s.remaining);if(ratio<threshold && spare<2)return null;return bidAt(s,s.cost+Math.max(2,(s.ceiling-s.cost)*(spare>1.8?.28:.55)));}}
  };
  function validateBid(bid,state){
    if(bid===null||bid===undefined)return {bid:null,valid:false,reason:'Pass'};
    if(!Number.isInteger(bid))return {bid:null,valid:false,reason:'Non-integer bid'};
    if(state.capacity<state.size)return {bid,valid:false,reason:'Insufficient capacity'};
    if(bid<=state.cost)return {bid,valid:false,reason:'Bid at or below cost'};
    if(bid>state.ceiling)return {bid,valid:false,reason:'Above price ceiling'};
    return {bid,valid:true,reason:'Valid sealed bid'};
  }
  function playLeg(seed,orders,seats,leg,registry=bots){
    let capacity=[CAPACITY,CAPACITY], score=[0,0];const steps=[];
    orders.forEach((order,i)=>{
      const before={capacity:capacity.slice(),score:score.slice()};
      const bids=seats.map((id,k)=>{
        const state=Object.freeze({seed:String(seed),order:order.id,remaining:ORDER_COUNT-i,size:order.size,ceiling:order.ceiling,cost:UNIT_COST*order.size,capacity:capacity[k]});
        let bid=null;try{bid=registry[id].bid(state);}catch{return {bid:null,valid:false,reason:'Strategy error'};}
        return validateBid(bid,state);
      });
      const valid=bids.map(x=>x.valid);let winner=null,reason='No valid bids; order unassigned';
      if(valid[0]&&valid[1]){winner=bids[0].bid<=bids[1].bid?0:1;reason=bids[0].bid===bids[1].bid?'Equal bids: seat 1 has fixed priority':'Lowest valid bid wins';}
      else if(valid[0]||valid[1]){winner=valid[0]?0:1;reason='Only one valid bid';}
      let profit=0;
      if(winner!==null){profit=bids[winner].bid-order.size*UNIT_COST;capacity[winner]-=order.size;score[winner]+=profit;}
      steps.push({leg,order:{...order},seats:seats.slice(),before,bids,winner,reason,profit,after:{capacity:capacity.slice(),score:score.slice()}});
    });
    return {leg,seats:seats.slice(),steps,capacity,score};
  }
  function simulateDuel(seed,a,b,registry=bots){
    if(!registry[a]||!registry[b]||a===b)throw Error('Choose two different registered bots');
    seed=String(seed);if(!seed.length||seed.length>64)throw Error('Enter a seed of 1–64 characters');
    const orders=createOrders(seed),legs=[playLeg(seed,orders,[a,b],1,registry),playLeg(seed,orders,[b,a],2,registry)];
    const total=[legs[0].score[0]+legs[1].score[1],legs[0].score[1]+legs[1].score[0]];
    const data={schema:'botarena/duel-v1',engine:VERSION,seed,bots:[a,b],orders,legs,total,winner:total[0]===total[1]?null:total[0]>total[1]?a:b};
    return Object.freeze({...data,hash:hash(JSON.stringify(data))});
  }
  function exportDuelLog(log){return JSON.stringify(log,null,2);}
  function importDuelLog(text,registry=bots){if(typeof text!=='string'||text.length>2e6)throw Error('Invalid or too large log');let supplied=JSON.parse(text);if(!supplied||supplied.schema!=='botarena/duel-v1'||!Array.isArray(supplied.bots)||supplied.bots.length!==2)throw Error('Unsupported duel log');const regenerated=simulateDuel(supplied.seed,supplied.bots[0],supplied.bots[1],registry);if(JSON.stringify(regenerated)!==JSON.stringify(supplied))throw Error('Log integrity check failed: not an exact replay');return regenerated;}
  function roundRobin(seed,registry=bots){
    const ids=Object.keys(registry),rows=ids.map(id=>({id,w:0,d:0,l:0,points:0,total:0,played:0})),duels=[];
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
      const d=simulateDuel(seed,ids[i],ids[j],registry);duels.push(d);
      [i,j].forEach((index,k)=>{const r=rows[index];r.played++;r.total+=d.total[k];if(d.winner===null){r.d++;r.points++;}else if(d.winner===r.id){r.w++;r.points+=3;}else r.l++;});
    }
    rows.forEach(r=>r.average=r.total/r.played);rows.sort((a,b)=>b.points-a.points||b.average-a.average||a.id.localeCompare(b.id));return {rows,duels};
  }
  function compareVersions(seed,x,y,registry=bots){
    if(x===y)throw Error('Choose two different versions');const opponents=Object.keys(registry).filter(k=>k!==x&&k!==y).slice(0,3);
    if(opponents.length<3)throw Error('At least three opponents are required');
    const results=[],changed=[];let totalX=0,totalY=0;
    const seeds=[String(seed),String(seed)+'-2',String(seed)+'-3'];if(seeds[2].length>64)throw Error('Comparison seed too long');
    for(const opponent of opponents)for(const s of seeds){
      const a=simulateDuel(s,x,opponent,registry),b=simulateDuel(s,y,opponent,registry);
      totalX+=a.total[0];totalY+=b.total[0];let changes=0;
      for(let leg=0;leg<2;leg++)for(let i=0;i<ORDER_COUNT;i++){
        const u=a.legs[leg].steps[i],v=b.legs[leg].steps[i],seat=leg===0?0:1;
        const outcome=(step)=>step.winner===null?'Unassigned':step.winner===seat?'Version':'Opponent';
        const px=u.winner===seat?u.profit:0,py=v.winner===seat?v.profit:0;
        if(outcome(u)!==outcome(v)||px!==py){changes++;changed.push({seed:s,opponent,leg:leg+1,order:i+1,x:outcome(u),y:outcome(v),bidX:u.bids[seat].bid,bidY:v.bids[seat].bid,profitX:px,profitY:py,delta:py-px});}
      }
      results.push({opponent,seed:s,x:a.total[0],y:b.total[0],delta:b.total[0]-a.total[0],changes});
    }
    return {x,y,seeds,opponents,results,changed,totalX,totalY,delta:totalY-totalX};
  }
  const api={ORDER_COUNT,CAPACITY,UNIT_COST,VERSION,bots,hash,rng,createOrders,validateBid,playLeg,simulateDuel,exportDuelLog,importDuelLog,roundRobin,compareVersions};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BotArena=api;
})(typeof globalThis!=='undefined'?globalThis:this);