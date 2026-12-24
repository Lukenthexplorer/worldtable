// Who hears a roll, and whether a changed page can fake one. Usage: test-dice-server.js PORT, on an empty local copy; run from beside cloud/node_modules
const WS=require(require.resolve('ws',{paths:[process.cwd(),__dirname]})),a=require('assert');const B='ws://localhost:'+process.argv[2]+'/api/live',M='masterlinkmasterlinkmasterlink00',wait=ms=>new Promise(r=>setTimeout(r,ms));
const join=tok=>new Promise((ok,no)=>{const w=new WS(B,{headers:{cookie:'seat='+tok}}),c={rolls:[],n:0,p:new Map()};w.on('message',b=>{const m=JSON.parse(b);if(m.t=='hello'){c.me=m.me;c.old=m.rolls;ok(c)}if(m.t=='roll')c.rolls.push(m.r);if(m.n){c.p.get(m.n)?.(m);c.p.delete(m.n)}});c.ask=o=>new Promise(r=>{o.n=++c.n;c.p.set(o.n,r);w.send(JSON.stringify(o))});w.on('error',no);w.on('unexpected-response',(q,r)=>no(Error(r.statusCode)))});
(async()=>{const g=await join(M);await g.ask({op:'set',k:'world/main',d:{name:'T'}});for(const x of['one','two'])await g.ask({op:'set',k:'groups/'+x,d:{name:x,members:[]}});await g.ask({op:'set',k:'chars/nix',d:{name:'Nix',kind:'pc'}});
const mk=async(name,group,chars=[])=>{const id=(await g.ask({op:'person',name,group,chars})).r,t=(await g.ask({op:'link',id})).r;return[await join(t),t]};const[an,at]=await mk('Ana','one',['nix']),[bo]=await mk('Bo','one'),[cy,ct]=await mk('Cy','two');
const heard=async()=>{await wait(80);const r=[g,an,bo,cy].map(x=>x.rolls.length);for(const x of[g,an,bo,cy])x.last=x.rolls.at(-1),x.rolls=[];return r.join('')};
// a made-up result is ignored
let r=(await an.ask({op:'roll',label:'Stealth',expr:'1d20 + 3',total:99,nat:20,by:'Master',dice:[[20,20]],who:'x',char:'zz',quiet:true,skin:4})).r;a.equal(r.total,r.dice[0][1]+3);a.equal(r.by,'Ana');a.equal(r.char,'nix');a.equal(r.skin,4);a.equal(r.mod,3);a.equal(r.expr,'1d20 + 3');a.ok(!r.quiet&&!('g' in r));a.equal(await heard(),'1010');a.deepEqual(g.last,r);a.deepEqual(bo.last,r);
await cy.ask({op:'roll',label:'x',expr:'2d6'});a.equal(await heard(),'1000');
await g.ask({op:'roll',label:'open',expr:'2d6-1'});a.equal(await heard(),'0111');await g.ask({op:'roll',label:'HUSH',expr:'1d20',quiet:true});a.equal(await heard(),'0000');
await g.ask({op:'update',k:'world/main',d:{play:{g:'one',n:1,on:true}}});await g.ask({op:'roll',label:'table one',expr:'1d8'});a.equal(await heard(),'0110');
// the same after reloading
const a2=await join(at),c2=await join(ct);a.deepEqual(a2.old.map(r=>r.label),['table one','open','Stealth']);a.deepEqual(c2.old.map(r=>r.label),['open','x']);a.ok([...a2.old,...c2.old].every(r=>!('g' in r)));
for(const e of['','abc','1d0','999d6','1d99999','1d20+99999','__proto__',null,{},'1d20;x'])a.equal((await g.ask({op:'roll',expr:e})).code,'invalid_argument',String(e));
// fair, and advantage keeps the right one
const N=2400,c=Array(21).fill(0),all=await Promise.all(Array.from({length:N},()=>g.ask({op:'roll',expr:'1d20',quiet:true})));for(const x of all)c[x.r.total]++;const chi=c.slice(1).reduce((s,n)=>s+(n-N/20)**2/(N/20),0);a.equal(c[0],0);a.ok(chi<50,'uneven '+chi);
for(const x of await Promise.all(Array.from({length:200},(_,i)=>g.ask({op:'roll',expr:'1d20+2',adv:i%2?1:-1,quiet:true})))){const[k,d]=x.r.dice;a.equal(x.r.dice.length,2);a.equal(d[2],1);a.ok(x.r.adv>0?k[1]>=d[1]:k[1]<=d[1]);a.equal(x.r.total,k[1]+2)}
for(const x of await Promise.all(Array.from({length:200},()=>g.ask({op:'roll',expr:'3d6 + 1d4 - 1d8 + 5 - 2',quiet:true}))))a.equal(x.r.total,x.r.mod+x.r.dice.reduce((s,d)=>s+(d[3]?-1:1)*d[1],0));
console.log('dice server ok, spread',chi.toFixed(1),'(under 50 is fine)');process.exit(0)})().catch(e=>{console.log(e);process.exit(1)});
