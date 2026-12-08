/* Offline parts workflow regression; no production connections. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'../public'),ctx=vm.createContext({console,assert,document:{addEventListener(){}},window:{},crypto:require('crypto').webcrypto,globalThis:null,setTimeout(){},setInterval(){},clearInterval(){},clearTimeout(){}});
ctx.globalThis=ctx;vm.runInContext(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
vm.runInContext(fs.readFileSync(path.join(root,'bank.js'),'utf8'),ctx);vm.runInContext(fs.readFileSync(path.join(root,'beta2.js'),'utf8'),ctx);vm.runInContext(fs.readFileSync(path.join(root,'parts.js'),'utf8'),ctx);
vm.runInContext(`
state=freshWorkspace();normalizeState();
const w={id:'watch',model:'1974 Timex Viscount',caliber:'M032',stage:'Bench',buyCost:8,partsCost:0,partsNeeded:'Damaged balance',tasks:Array(8).fill('Done'),checklist:Array(8).fill(true),timingApproved:true};
state.watches.push(w);
const d={...freshPart(),type:'Movement',caliber:'32',movementType:'Automatic',condition:'Serviced',qty:1,cost:'3'};
const [p]=stockRows(d,300);state.parts.push(p);
assert.equal(p.unitCost,3);assert.equal(p.caliber,'M32');assert.equal(matchingWatches(p).length,1);
for(const c of ['M31','M33','M24','Unidentified'])assert(!replacementMatches(w,{...p,caliber:c}));
for(const c of ['Damaged','Untested','Recovered · inspect'])assert(!replacementMatches(w,{...p,condition:c}));
assert(!replacementMatches(w,{...p,brand:'Other'}));assert(!replacementMatches(w,{...p,quantity:0}));
assert(!replacementMatches({...w,model:'Other watch'},p));
const value=inventoryValue();const repair=replaceMovement(w,p);
assert.equal(p.quantity,0);assert.equal(w.partsCost,3);assert.equal(inventoryValue(),value);assert(!watchNeedsMovement(w));assert(!w.timingApproved);assert.equal(w.tasks[6],'Pending');
assert(canUndoRepair(w,repair));undoRepair(w,repair);assert.equal(p.quantity,1);assert.equal(w.partsCost,0);assert.equal(w.partsNeeded,'Damaged balance');
const r2=replaceMovement(w,p);const rows=donorChecklist('M32','Automatic');
rows.forEach(r=>r.keep=true);const recovered=stockRows({...d,harvest:true,bad:true,rows},0,'',w.id);assert(recovered.length>5);assert(recovered.every(r=>!plateOrBalance(r.name)));assert(recovered.some(r=>r.partNumber==='705'));assert.equal(sum(recovered,r=>r.unitCost*r.quantity),0);
state.parts.push(...recovered);r2.harvested=true;assert(!canUndoRepair(w,r2));assert.equal(inventoryValue(),value);
const lot=makeLot('100 parts',180,100);state.parts.push(lot);
const d2={...d,qty:37,caliber:'M31'};
const cost=allocateLot(lot,37);assert.equal(cost,6660);const stock=stockRows(d2,cost,lot.id);stock.forEach(r=>r.receivedUnits=37);state.parts.push(...stock);
assert.equal(lot.unitCost,113.4);assert.equal(lot.receivedCount,37);
assert.equal(sum(stock,r=>r.unitCost*r.quantity)+lot.unitCost,180);
assert(canUndoStock(stock[0]));undoStock(stock[0]);assert.equal(lot.unitCost,180);assert.equal(lot.receivedCount,0);
const uneven=makeLot('Uneven',10,3);const a=allocateLot(uneven,2),b=allocateLot(uneven,1);assert.equal(a+b,1000);assert.equal(uneven.unitCost,0);assert.equal(allocateLot(uneven,2),0);
const split=stockRows({...d,qty:3},1000);assert.equal(Math.round(sum(split,r=>r.unitCost*r.quantity)*100),1000);
const tiers=Array.from({length:5},()=>({low:70,high:120,ask:95,quick:80}));const raw={provider:'google_lens',tiers,comparables:[{price:45}]};
const adj=effectiveMarketResearch(raw);assert.equal(adj.tiers[3].ask,85);assert.equal(adj.tiers[3].quick,70);assert.equal(adj.tiers[3].low,65);assert.equal(adj.tiers[3].high,110);assert.equal(raw.tiers[3].ask,95);assert.equal(effectiveMarketResearch(raw).tiers[3].ask,85);assert.equal(adj.comparables[0].price,45);assert.equal(effectiveMarketResearch({...raw,confidence:'Manual'}).tiers[3].ask,95);
console.log('PASS: exact M32 matches, cost movement/reversal, mandatory discard, lot allocation/reversal, original comparables and one-time valuation adjustment');
`,ctx);
vm.runInContext(`
(async()=>{
 state=freshWorkspace();normalizeState();cloud.ready=true;cloud.user={id:'mock'};
 drainRemote=()=>{};saveParts=async()=>true;switchTab=()=>{};renderPartWizard=()=>{};
 const el={remove(){},querySelector(){return {value:''}}};
 openPartWizard('lot');partDraft.lotName='Vintage lot';partDraft.lotCost='180';partDraft.lotShipping='10';partDraft.expected='100';
 await partWizardAction('createlot','',el);assert.equal(partPage,'category');const lot=partLots()[0];assert.equal(lot.unitCost,190);
 await partWizardAction('category','Movement',el);assert.equal(partPage,'type');await partWizardAction('type','Automatic',el);assert.equal(partPage,'caliber');
 await partWizardAction('caliber','M32',el);await partWizardAction('condition','Serviced',el);assert.equal(partPage,'details');
 partDraft.qty=2;await partWizardAction('review','',el);await partWizardAction('save','',el);assert.equal(partPage,'saved');
 assert.equal(lot.receivedCount,2);assert.equal(lot.unitCost,186.2);assert.equal(partStock()[0].unitCost,1.9);
 await partWizardAction('next','',el);assert.equal(partDraft.lotId,lot.id);assert.equal(partPage,'category');
 await partWizardAction('category','Movement',el);await partWizardAction('type','Automatic',el);await partWizardAction('caliber','M32',el);await partWizardAction('condition','Damaged',el);await partWizardAction('damage','balance',el);assert.equal(partPage,'harvest');
 assert.equal(partDraft.harvestGroup,'wheels');
 assert(partDraft.rows.filter(r=>r.group==='calendar').every(r=>!r.keep));
 await partWizardAction('harvestnext','',el);assert.equal(partDraft.harvestGroup,'barrel');
 await partWizardAction('barrelmode','intact',el);
 for(const g of ['winding','plates','calendar','automatic','other']){assert.equal(partDraft.harvestGroup,g);await partWizardAction('harvestnext','',el)}
 assert.equal(partPage,'details');await partWizardAction('review','',el);await partWizardAction('save','',el);
 assert.equal(lot.receivedCount,3);assert.equal(lot.unitCost,184.3);assert(partStock().filter(r=>r.donorDamage).every(r=>!plateOrBalance(r.name)));assert.equal(Math.round(inventoryValue()*100),19000);
 console.log('PASS: wizard lot creation, continuous intake, donor harvest, saved stock and exact total cost');
 // Whole diver in regular inventory: unusable dial + hands, keep working complete movement, no duplicate internal parts.
 const diver={id:'diver',model:'Timex diver',code:'1234503224',modelRef:'12345',caliber:'M32',stage:'Bench',category:'Home run',buyCost:25,partsCost:4,photos:{}};state.watches.push(diver);
 const prior=inventoryValue();openPartWizard('harvest','',diver.id);assert.equal(partPage,'identity');assert.equal(partDraft.dialCode,diver.code);
 await partWizardAction('identitynext','',el);assert.equal(partDraft.harvestGroup,'external');
 for(const name of ['Dial','Hour hand','Minute hand'])await partWizardAction('recover',String(partDraft.rows.findIndex(r=>r.name===name)),el);
 await partWizardAction('harvestnext','',el);await partWizardAction('movementmode','intact',el);
 await partWizardAction('harvestcondition','Serviced',el);assert.equal(partPage,'details');
 await partWizardAction('review','',el);await partWizardAction('save','',el);
 const diverParts=partStock().filter(p=>p.donorId===diver.id);
 assert(diver.disassembled);assert.equal(inventoryValue(),prior);assert(diverParts.some(p=>p.type==='Movement'&&p.condition==='Serviced'));
 assert(diverParts.some(p=>p.type==='Case'));assert(diverParts.some(p=>p.type==='Crown / stem'));assert(diverParts.some(p=>p.type==='Crystal'));
 assert(!diverParts.some(p=>p.type==='Dial'||p.type==='Hands'||p.compatibilityGroup||p.componentName==='Date wheel'));
 assert(diverParts.every(p=>p.donorDialCode===diver.code&&p.donorModelRef==='12345'));
 assert(partCompatibility(diverParts.find(p=>p.type==='Case'),{model:'Timex',code:diver.code,caliber:'M31'}).includes('Exact donor'));
 assert(!partCompatibility(diverParts.find(p=>p.type==='Case'),{model:'Timex',code:'9999903224',modelRef:'99999',caliber:'M32'}));
 const ext=diverParts.find(p=>p.type==='Case');
 assert.equal(partDisplayName(ext),'1234503224 · Case');
 assert.equal(partDisplayName({...ext,name:'M32 Case',donorDialCode:''}),'1234503224 · Case');
 assert.equal(partDisplayName({...ext,name:'M32 Case',donorDialCode:'',donorId:'missing'}),'Dial code unknown · Case');
 assert(!partCompatibility(ext,{model:'Timex',code:'1234503225',modelRef:'12345',caliber:'M32'}));
 assert(!partCompatibility(ext,{model:'Timex',caliber:'M32',modelRef:'12345'}));
 assert(diverParts.filter(p=>['Case','Crown / stem','Caseback','Crystal'].includes(p.type)).every(p=>partDisplayName(p).startsWith(diver.code)));
 const movement=diverParts.find(p=>p.type==='Movement');
 assert(partCompatibility(movement,{model:'Timex',code:'9999903224',caliber:'M32'}));
 assert(!partCompatibility(movement,{model:'Timex',code:diver.code,caliber:'M33'}));
 const loose=stockRows({...freshPart(),type:'Case',dialCode:'1234503224',condition:'Untested'},0)[0];
 assert.equal(partDisplayName(loose),'1234503224 · Case');

 assert(canUndoStock(diverParts[0]));undoStock(diverParts[0]);assert.equal(diver.stage,'Bench');assert.equal(inventoryValue(),prior);
 // Disassembled M33: select date wheel only; individual barrel components never duplicated by complete barrel.
 openPartWizard('harvest');await partWizardAction('source','movement',el);partDraft.caliber='M33';partDraft.movementType='Automatic';partDraft.dialCode='5432103324';
 await partWizardAction('identitynext','',el);await partWizardAction('movementmode','balance',el);
 assert.equal(partDraft.harvestGroup,'wheels');assert.equal(partDraft.rows.filter(r=>r.group==='wheels').length,5);
 await partWizardAction('harvestnext','',el);await partWizardAction('barrelmode','split',el);
 await partWizardAction('recover',String(partDraft.rows.findIndex(r=>r.name==='Mainspring')),el);
 await partWizardAction('harvestnext','',el);await partWizardAction('harvestnext','',el);await partWizardAction('harvestnext','',el);
 assert.equal(partDraft.harvestGroup,'calendar');assert(partDraft.rows.filter(r=>r.group==='calendar').every(r=>!r.keep));
 await partWizardAction('recover',String(partDraft.rows.findIndex(r=>r.name==='Date wheel')),el);
 for(const g of ['calendar','automatic','other']){assert.equal(partDraft.harvestGroup,g);await partWizardAction('harvestnext','',el)}
 partDraft.cost='7.89';await partWizardAction('review','',el);await partWizardAction('save','',el);
 const individual=partStock().filter(p=>p.donorDialCode==='5432103324');assert.equal(individual.filter(p=>p.compatibilityGroup).length,4);
 assert(individual.some(p=>p.componentName==='Pallet fork / lever'&&!p.compatibilityGroup));assert(individual.some(p=>p.componentName==='Mainspring'));
 assert(individual.some(p=>p.componentName==='Date wheel'));assert(!individual.some(p=>p.componentName==='Day wheel'||p.componentName==='Complete barrel assembly'||p.componentName==='Complete movement'||plateOrBalance(p.componentName)));
 assert.equal(Math.round(sum(individual,p=>p.unitCost*p.quantity)*100),789);
 const shared=individual.find(p=>p.compatibilityGroup);
 assert(partCompatibility(shared,{model:'Timex Marlin',caliber:'M24'}).includes('Workshop wheel'));assert(!partCompatibility(shared,{model:'Timex Quartz',caliber:'Q1',movementType:'Quartz'}));
 console.log('PASS: whole diver recovery, inherited dial code, optional calendar, discrete wheels and pallet, barrel split, shared-wheel leads, no duplicate assemblies');
})()
`,ctx).catch(e=>{console.error(e);process.exitCode=1});
