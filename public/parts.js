/* Second Era Parts Workshop: same revision-guarded cloud workspace as watch inventory. */
const PART_CALIBERS={
 'Manual wind':['M21','M22','M23','M24','M25','M27','M72','M75','M78','M79','M80','M81','M87','M100','M101','M102','M104','M105','M106','M114'],
 'Automatic':['M26','M29','M31','M32','M33','M74','M107','M108','M109'],
 'Electric':['M40','M41','M67'],
 'Quartz':[]
};
const PART_TYPES=['Complete dial + movement + hands','Movement','Dial','Hands','Case','Crystal','Crown / stem','Caseback','Strap','Other'];
const PART_CONDITIONS=['Serviced','Working / unserviced','Untested','Damaged','New old stock'];
const calendarKinds={M24:'No date',M25:'Date only',M27:'Day/date',M31:'No date',M32:'Date only',M33:'Day/date',M100:'No date',M101:'Date only',M102:'Day/date',M104:'No date',M105:'Date only',M106:'Day/date',M107:'No date',M108:'Date only',M109:'Day/date'};
const caliberKey=v=>{const s=String(v||'').trim().toUpperCase();const m=s.match(/^M?0*(\d{1,4})$/);return m?'M'+Number(m[1]):s&& !/^(UNKNOWN|UNCONFIRMED|UNIDENTIFIED|N\/A)$/.test(s)?s:''};
const caliberType=c=>Object.keys(PART_CALIBERS).find(t=>PART_CALIBERS[t].includes(caliberKey(c)))||'';
const partStock=()=>state.parts.filter(p=>p.type!=='Lot reserve'&&!p.voided);
const partLots=()=>state.parts.filter(p=>p.type==='Lot reserve'&&!p.voided);
const findPart=id=>state.parts.find(p=>p.id===id&&!p.voided);
const isTimex=w=>/\btimex\b/i.test(w.brand||'')||/\btimex\b/i.test(w.model||'')||!!w.movementNeed?.timex;
const balanceDamage=w=>w.movementNeed?.reason==='Damaged balance'||/\b(?:bad|broken|damaged|bent|failed|missing)\s+balance\b|\bbalance\s+(?:is\s+)?(?:bad|broken|damaged|bent|failed|missing)\b/i.test(w.partsNeeded||'');
function watchNeedsMovement(w){return !!w&&!w.disassembled&&!['Sold','Listed'].includes(w.stage)&&w.category!=='Parts / donor'&&isTimex(w)&&!!caliberKey(w.caliber)&&(w.movementNeed?.required===true||(!w.movementNeed&&balanceDamage(w)));}
function replacementMatches(w,p){return watchNeedsMovement(w)&&!!p&&p.quantity>0&&!p.voided&&p.type==='Movement'&&p.brand==='Timex'&&['Serviced','Working / unserviced','New old stock'].includes(p.condition)&&!!caliberKey(p.caliber)&&caliberKey(w.caliber)===caliberKey(p.caliber)&&(!caliberType(w.caliber)||p.movementType===caliberType(w.caliber));}
const matchingWatches=p=>state.watches.filter(w=>replacementMatches(w,p));
const matchingParts=w=>partStock().filter(p=>replacementMatches(w,p));
const partCents=v=>Math.round(Number(v)*100);
const partAmount=c=>c/100;
function validPartMoney(v){return v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1000000}
function makeLot(name,cost,count,source=''){if(!name.trim()||!validPartMoney(cost)||!Number.isInteger(count)||count<1||count>10000)throw Error('Enter a lot name, total and expected item count.');return {id:uid(),name:name.trim(),type:'Lot reserve',quantity:1,originalQuantity:1,unitCost:partAmount(partCents(cost)),originalCost:partAmount(partCents(cost)),expectedCount:count,receivedCount:0,source,date:localDate(),open:true};}
function allocateLot(lot,quantity){
 if(!lot||!lot.open||!Number.isInteger(quantity)||quantity<1)throw Error('Lot is not open.');
 const remaining=partCents(lot.unitCost),left=Math.max(0,lot.expectedCount-lot.receivedCount),take=Math.min(left,quantity);
 const allocated=take===left?remaining:Math.floor(remaining*take/left);
 lot.unitCost=partAmount(remaining-allocated);lot.receivedCount+=quantity;
 return allocated;
}
// Exact manufacturer part references verified from supplied Timex Model 32, page 32.2.
// No generic checklist entry is asserted compatible with another caliber.
const M32_COMPONENTS=[
 ['Dial plate assembly','100'],['Movement plate assembly','118'],['Barrel assembly',''],['Second wheel assembly',''],['Third wheel assembly',''],['Fourth wheel assembly',''],['Cannon pinion assembly',''],['Minute wheel assembly',''],['Crown and stem assembly',''],['Rocking bar bushing',''],['Click',''],['Rocking bar assembly',''],['Set lever',''],['Intermediate winding pinion','450'],['Winding stem pinion','450/1'],['Wind and set pinion','452'],['Winding bridge','495/2'],['Winding ratchet wheel lock washer','495/3'],['Hour wheel washer',''],['Escape wheel assembly','705'],['Pallet lever assembly','710'],['Balance assembly','721'],['Hairspring wedge pin','740'],['Rotor plate assembly','1130'],['Mounting ring','1142/2'],['Ratchet wheel','1409/1'],['Planet winding pinion',''],['Date ring',''],['Hour wheel','2558'],['Date wheel assembly',''],['Date detent spring',''],['Rotor plate screw','51130'],['Set lever screw','5443'],['Mounting ring screw','51142/3']
];
// These exploded-view tables are individually checked against the model manuals (page x.2).
const VERIFIED_COMPONENTS={
 M24:[['Dial plate assembly','100'],['Movement plate assembly','118'],['Barrel with mainspring','180/1'],['Second wheel assembly','201/1'],['Third wheel assembly','210'],['Seconds wheel assembly','227'],['Cannon pinion assembly','242'],['Hour wheel','255'],['Minute wheel assembly','260'],['Winding stem with crown','401/1'],['Ratchet wheel','416'],['Rocking bar bushing','423/1'],['Rocking bar','437'],['Setting lever','443'],['Setting wheel','450'],['Stem wind pinion','450/1'],['Wind and set pinion','452'],['Ratchet wheel washer','495'],['Winding bridge','495/2'],['Hour wheel washer','498/1'],['Escape wheel','705'],['Pallet lever assembly','710'],['Balance assembly','721'],['Hairspring wedge pin','740'],['Balance screw assembly','816'],['Pillar screw','5100'],['Set lever screw','5443']],
 M25:[['Dial plate assembly','100'],['Movement plate assembly','118'],['Barrel assembly','180/1'],['Second wheel assembly','201/1'],['Third wheel assembly','210'],['Fourth wheel assembly','227'],['Cannon pinion assembly','242'],['Minute wheel assembly','260'],['Crown and stem assembly','401/1'],['Ratchet wheel','416'],['Rocking bar bushing','423/1'],['Rocking bar assembly','437'],['Set lever','443'],['Intermediate winding pinion','450'],['Winding stem pinion','450/1'],['Wind and set pinion','452'],['Ratchet wheel washer','495'],['Winding bridge','495/2'],['Hour wheel washer','498/1'],['Escape wheel assembly','705'],['Pallet lever assembly','710'],['Balance assembly','721'],['Hairspring wedge pin','740'],['Date wheel assembly','2556'],['Date ring','2557/1'],['Hour wheel','2558'],['Detent spring','2576'],['Pillar screw','5100'],['Set lever screw','5443']],
 M31:[['Dial plate assembly','100'],['Movement plate assembly','118'],['Barrel with mainspring','180/1'],['Second wheel assembly','201/1'],['Third wheel assembly','210'],['Seconds wheel assembly','227'],['Cannon pinion assembly','242'],['Hour wheel','255'],['Minute wheel assembly','260'],['Winding stem with crown','401/1'],['Rocking bar bushing','423/1'],['Click','425'],['Rocking bar','437'],['Setting lever','443'],['Setting wheel','450'],['Stem wind pinion','450/1'],['Wind and set pinion','452'],['Retaining ring','495/1'],['Winding bridge','495/2'],['Winding ratchet wheel lock washer','495/3'],['Hour wheel washer','498/1'],['Escape wheel assembly','704'],['Pallet lever assembly','713'],['Balance assembly','721'],['Hairspring wedge pin','740'],['Balance screw assembly','816'],['Rotor plate assembly','1130'],['Mounting ring','1142/1'],['Ratchet wheel','1409/1'],['Planet winding pinion','1481/1'],['Planet pinion assembly','1482/2'],['Winding ratchet wheel assembly','1489'],['Pillar screw','5100'],['Set lever screw','5443'],['Rotor plate screw','51130'],['Mounting ring screw','51142/1'],['Mounting ring screw (other)','51142/3']],
 M32:M32_COMPONENTS
};
function donorChecklist(cal,type,whole=false,withDial=false){
 const c=caliberKey(cal);
 const rows=VERIFIED_COMPONENTS[c]?VERIFIED_COMPONENTS[c].map(([name,number])=>({name,number})):['Electric','Quartz'].includes(type)?[{name:'Crown / stem',number:''},{name:'Movement plate assembly',number:''}]:(
 ['Barrel / mainspring assembly','Second wheel','Third wheel','Fourth wheel','Escape wheel','Pallet lever','Cannon pinion','Minute wheel','Hour wheel','Winding pinion','Setting lever','Click','Crown / stem','Dial plate assembly','Movement plate assembly','Balance assembly',...(type==='Automatic'?['Rotor / winding assembly']:[]),...(calendarKinds[c]!=='No date'?['Date ring and calendar components (if fitted)']:[]),...(calendarKinds[c]==='Day/date'?['Day wheel']:[])].map(name=>({name,number:''})));
 if(whole||withDial)rows.push({name:'Dial',number:''},{name:'Hands',number:''});
 if(whole)rows.push({name:'Case',number:''},{name:'Crystal',number:''},{name:'Strap',number:''});
 return rows.map(r=>({...r,keep:false}));
}
// Harvest is a physical inspection, with common candidates preselected, optional parts opt-in.
const donorCode=w=>String(w?.code||w?.dialCode||'').trim();
const codeKey=s=>String(s||'').trim().toUpperCase().replace(/[\s-]+/g,'');
const donorRef=w=>String(w?.modelRef||((/^\d{9,10}$/.test(codeKey(donorCode(w))))?codeKey(donorCode(w)).slice(0,5):'')).trim();
const sharedWheelNames=['Center / second wheel','Third wheel','Fourth / seconds wheel','Escape wheel'];
const mechanicalType=t=>['Manual wind','Automatic'].includes(t);
const harvestExternal=['Dial','Hour hand','Minute hand','Seconds hand','Case','Crystal','Crown','Caseback','Strap'];
const harvestGroupLabels={external:'External components',wheels:'Individual wheels and pallet fork',barrelparts:'Barrel components',winding:'Winding and setting',plates:'Movement structure',calendar:'Optional calendar components',automatic:'Automatic winding',other:'Additional components'};
function harvestRow(name,group,keep,number='',optional=false){return {name,group,keep,number,optional};}
function recoveryRows(d){
 const verified=VERIFIED_COMPONENTS[caliberKey(d.caliber)]||[];
 const number=(re)=>verified.find(([n])=>re.test(n))?.[1]||'';
 const rows=[];
 const add=(n,g,k,re,optional=false)=>rows.push(harvestRow(n,g,k,re?number(re):'',optional));
 if(d.whole||d.type===PART_TYPES[0])for(const n of harvestExternal.filter(n=>d.whole||['Dial','Hour hand','Minute hand','Seconds hand'].includes(n)))add(n,'external',!['Strap','Seconds hand'].includes(n),null,['Strap','Seconds hand'].includes(n));
 if(d.whole)add('Stem','external',false,null,true);
 rows.push({...harvestRow('Complete movement','movement',false),condition:'Untested'});
 if(mechanicalType(d.movementType)){
  for(const [i,n] of sharedWheelNames.entries())add(n,'wheels',true,[/^Second wheel/,/^Third wheel/,/^(Fourth|Seconds) wheel/,/^Escape wheel/][i]);
  add('Pallet fork / lever','wheels',true,/^Pallet lever/);
  add('Complete barrel assembly','barrel',true,/^Barrel/);
  for(const n of ['Mainspring','Barrel and gear','Barrel arbor','Barrel cover'])add(n,'barrelparts',false,null,true);
  const winding=[['Cannon pinion',/^Cannon pinion/],['Minute wheel',/^Minute wheel/],['Hour wheel',/^Hour wheel(?! washer)/],['Setting lever',/^(Set|Setting) lever(?! screw)/],['Click',/^Click$/],['Click spring',/^Click spring/],['Ratchet wheel',/^Ratchet wheel$/],['Winding bridge',/^Winding bridge/],['Rocking bar',/^Rocking bar(?! bushing)/],['Rocking bar bushing',/^Rocking bar bushing/],['Winding stem pinion',/^(Stem wind|Winding stem) pinion/],['Wind and set pinion',/^Wind and set pinion/],['Intermediate winding pinion',/^(Intermediate winding pinion|Setting wheel)/]];
  if(!d.whole)add('Crown and stem assembly','winding',false,/^(Crown and stem|Winding stem with crown)/,true);
  for(const [n,re] of winding)add(n,'winding',!!number(re),re,!number(re));
  add('Balance assembly','plates',true,/^Balance assembly/);add('Main plate / movement plate','plates',true,/^Movement plate/);add('Dial plate assembly','plates',true,/^Dial plate/);
  add('Train bridge','plates',false,/^Train bridge/,true);
  // Calendar wheels are never assumed present, irrespective of model.
  add('Date wheel','calendar',false,/^Date ring$/,true);
  add('Day wheel','calendar',false,/^Day (ring|wheel)/,true);
  add('Date driving wheel','calendar',false,/^Date wheel assembly/,true);
  add('Date detent spring','calendar',false,/^(Date detent|Detent) spring/,true);
  add('Day driving components','calendar',false,null,true);
  if(d.movementType==='Automatic')for(const [n,re] of [['Rotor plate assembly',/^Rotor plate assembly/],['Planet winding pinion',/^Planet winding pinion/],['Planet pinion assembly',/^Planet pinion assembly/],['Automatic winding ratchet wheel',/^Winding ratchet wheel assembly/],['Mounting ring',/^Mounting ring$/]])add(n,'automatic',!!number(re),re,!number(re));
 }
 if(!mechanicalType(d.movementType)){add('Date wheel','calendar',false,null,true);add('Day wheel','calendar',false,null,true);for(const n of ['Movement plate assembly','Coil','Circuit / module','Battery contact','Setting stem','Gear wheel'])add(n,'other',false,null,true);if(!d.whole)add('Crown and stem assembly','other',false,null,true);}
 // All unrepresented factory items are opt-in, avoiding duplicated subassemblies.
 const used=new Set(rows.map(r=>r.number).filter(Boolean));
 for(const [n,num] of verified)if(!used.has(num)&&!rows.some(r=>r.name===n)&&!/^Barrel|^Balance|^Crown and stem|^Winding stem with crown|^Date |^Day |^Second wheel|^Third wheel|^Fourth wheel|^Seconds wheel|^Escape wheel|^Pallet lever|^Dial plate|^Movement plate|^Cannon pinion|^Minute wheel|^Hour wheel$|^Set(?:ting)? lever$|^Click$|^Rotor plate assembly|^Mounting ring$|^Ratchet wheel$|^Planet winding pinion|^Planet pinion assembly|^Winding ratchet wheel assembly|^Rocking bar|^Wind and set pinion|^Winding stem pinion|^Stem wind pinion|^Intermediate winding pinion|^Setting wheel$|^Winding bridge/.test(n))add(n,'other',false,undefined,true),rows[rows.length-1].number=num;
 return applyDamageRule(rows,d.bad);
}
function harvestGroups(d){
 const groups=[];
 if(d.rows.some(r=>r.group==='external'))groups.push('external');
 groups.push('movement');
 if(!d.intact){
  if(mechanicalType(d.movementType)){groups.push('wheels','barrel');if(d.barrelMode==='split')groups.push('barrelparts');groups.push('winding','plates','calendar');if(d.movementType==='Automatic')groups.push('automatic')}
  if(!mechanicalType(d.movementType))groups.push('calendar');groups.push('other');
 }
 return groups;
}
function recoverySelection(d){
 if(!d.rows?.some(r=>r.group))return applyDamageRule(d.rows||[],d.bad).filter(r=>r.keep);
 return applyDamageRule(d.rows,d.bad).filter(r=>r.keep&&(r.group==='external'||(d.intact?r.group==='movement':r.group!=='movement'&&(r.group!=='barrel'||d.barrelMode==='intact')&&(r.group!=='barrelparts'||d.barrelMode==='split'))));
}
function resetRecovery(d){d.intact=false;d.barrelMode='intact';d.rows=recoveryRows(d);d.harvestGroup=d.rows.some(r=>r.group==='external')?'external':'movement';d.harvestPage=0;d.inspected=[];partPage='harvest';}
function harvestEligible(w){return !!w&&!w.disassembled&&!['Sold','Listed'].includes(w.stage)&&!(w.movementRepairs||[]).some(r=>!r.harvested);}
function recoveryType(r){if(r.name==='Complete movement')return 'Movement';if(/^(Hour hand|Minute hand|Seconds hand|Hands)$/.test(r.name))return 'Hands';if(/^(Crown|Stem|Crown and stem assembly)$/.test(r.name))return 'Crown / stem';return ['Dial','Case','Crystal','Strap','Caseback'].includes(r.name)?r.name:'Other'}
// External watch components belong to the donor dial identity, never the caliber.
const dialIdentityPart=p=>['Dial','Case','Crystal','Crown / stem','Hands','Caseback'].includes(p.type)||p.componentName==='Caseback';
function partDialCode(p){
 const donor=p.donorId&&state.watches.find(w=>w.id===p.donorId);
 return String(p.donorDialCode||donorCode(donor)).trim();
}
function partDisplayName(p){
 if(!dialIdentityPart(p))return p.name;
 const component=p.componentName||p.type;
 const code=partDialCode(p);
 const legacy=[caliberKey(p.caliber),component].filter(Boolean).join(' ');
 const name=p.name===legacy||p.name===component||!p.name?'':p.name;
 return [code||'Dial code unknown',name||component].join(' · ');
}
function partIdentityLabel(p){return dialIdentityPart(p)?'Dial code: '+(partDialCode(p)||'Not recorded'):p.caliber||'Caliber unknown';}
function partCompatibility(p,w){
 if(!p||!w||p.quantity<1||p.condition==='Damaged'||p.voided)return '';
 if(p.type==='Movement')return p.brand==='Timex'&&isTimex(w)&&caliberKey(p.caliber)&&caliberKey(p.caliber)===caliberKey(w.caliber)?'Exact caliber · verify physical fit':'';
 if(p.compatibilityGroup&&p.brand==='Timex'&&isTimex(w)&&mechanicalType(caliberType(w.caliber)||w.movementType))return 'Workshop wheel compatibility · verify physical fit';
 if(dialIdentityPart(p)){
  if(p.brand!=='Timex'||!isTimex(w))return '';
  if(codeKey(partDialCode(p))&&codeKey(partDialCode(p))===codeKey(donorCode(w)))return 'Exact donor dial code · verify physical fit';
  // A different or missing dial code is not an exact external-part match.
 }
 return '';
}
const plateOrBalance=name=>/balance|hairspring|(?:main|movement|dial)\s*(?:plate|frame)/i.test(name);
function applyDamageRule(rows,bad){if(bad)for(const r of rows)if(plateOrBalance(r.name))r.keep=false;return rows;}
// For balance damage, both structural plates are conservatively excluded from recovery.
function stockRows(d,total,lotId='',donorId=''){
 const q=Number(d.qty),cal=caliberKey(d.caliber);
 if(!Number.isInteger(q)||q<1||q>10000||!Number.isSafeInteger(total)||total<0)throw Error('Invalid quantity or cost.');
 const harvest=d.harvest===true;
 const rows=harvest?recoverySelection(d):[{name:d.name.trim()||(dialIdentityPart(d)?d.type:[cal,d.type].filter(Boolean).join(' ')),number:d.number||''}];
 if(!rows.length)throw Error('Select at least one physically checked component.');
 if(!harvest&&!d.type)throw Error('Choose a part category.');
 const per=Math.floor(total/(rows.length*q)),rem=total-per*rows.length*q;
 const eventId=uid(),out=[];
 for(let i=0;i<rows.length;i++){
  const r=rows[i],extra=Math.max(0,Math.min(q,rem-i*q)),base={name:harvest?(dialIdentityPart({type:recoveryType(r),componentName:r.name})?r.name:[cal,r.name].filter(Boolean).join(' ')):r.name,type:harvest?recoveryType(r):d.type,brand:'Timex',caliber:cal,movementType:d.movementType||'',condition:harvest?(r.name==='Complete movement'?(r.condition||'Untested'):'Recovered · inspect'):d.condition,fit:d.fit||'',location:d.location||'',photos:harvest?[]:[...(d.photos||[])],partNumber:r.number||'',componentName:harvest?r.name:undefined,donorDialCode:d.dialCode||'',donorModelRef:d.modelRef||donorRef({code:d.dialCode}),compatibilityGroup:harvest&&mechanicalType(d.movementType)&&sharedWheelNames.includes(r.name)?'Timex mechanical / automatic · '+r.name:undefined,eventId,lotId:lotId||undefined,donorId:donorId||undefined,date:localDate(),source:d.source||'',donorDamage:d.bad?'Damaged balance and main plate discarded':undefined};
  for(const [quantity,cost] of [[q-extra,per],[extra,per+1]])if(quantity)out.push({...base,id:uid(),quantity,originalQuantity:quantity,unitCost:partAmount(cost)});
 }
 return out;
}
function replaceMovement(w,p){
 if(!replacementMatches(w,p))throw Error('No longer an eligible exact-caliber replacement.');
 const repair={id:uid(),partId:p.id,cost:p.unitCost,caliber:caliberKey(w.caliber),date:localDate(),balanceDamage:balanceDamage(w),previousNeed:clone(w.movementNeed||null),previousPartsNeeded:w.partsNeeded||'',previousStage:w.stage,previousTiming:!!w.timingApproved,previousFunctional:!!w.functionalApproved,previousAvg:w.avgRate??null,previousTasks:clone(w.tasks||[]),previousChecklist:clone(w.checklist||[])};
 p.quantity--;w.partsCost=roundMoney(Number(w.partsCost||0)+Number(p.unitCost||0));w.components=[...(w.components||[]),{id:p.id,name:p.name,cost:p.unitCost,repairId:repair.id}];w.movementRepairs=[repair,...(w.movementRepairs||[])];w.movementNeed={required:false,resolved:repair.id};w.stage='Bench';
 // Never erase unrelated findings or approve the newly installed movement.
 if(/^\s*(?:(?:bad|broken|damaged|bent|failed|missing)\s+balance|balance\s+(?:is\s+)?(?:bad|broken|damaged|bent|failed|missing))[.!]?\s*$/i.test(w.partsNeeded||''))w.partsNeeded='';
 w.timingApproved=false;w.functionalApproved=false;w.avgRate=null;
 if(w.tasks?.length>6)w.tasks[6]='Pending';if(w.checklist?.length>6)w.checklist[6]=false;
 repair.after=clone(repairWatchState(w));return repair;
}
function repairWatchState(w){return {stage:w.stage,partsCost:w.partsCost,partsNeeded:w.partsNeeded||'',movementNeed:w.movementNeed||null,timingApproved:!!w.timingApproved,functionalApproved:!!w.functionalApproved,avgRate:w.avgRate??null,tasks:w.tasks||[],checklist:w.checklist||[],components:w.components||[]};}
function canUndoRepair(w,r){return r&&!r.harvested&&w.movementRepairs?.[0]?.id===r.id&&findPart(r.partId)&&!findPart(r.partId).voided&&same(repairWatchState(w),r.after);}
function undoRepair(w,r){if(!canUndoRepair(w,r))throw Error('Repair or stock changed; cannot safely reverse.');const p=findPart(r.partId);p.quantity++;w.partsCost=roundMoney(w.partsCost-r.cost);w.components=w.components.filter(c=>c.repairId!==r.id);w.movementRepairs.shift();w.movementNeed=r.previousNeed;w.partsNeeded=r.previousPartsNeeded;w.stage=r.previousStage;w.timingApproved=r.previousTiming;w.functionalApproved=r.previousFunctional;w.avgRate=r.previousAvg;w.tasks=r.previousTasks;w.checklist=r.previousChecklist;}
function canUndoStock(p){
 const rows=partStock().filter(x=>x.eventId&&x.eventId===p.eventId);if(!rows.length||!rows.every(x=>x.quantity===x.originalQuantity&&!x.bankPurchaseId))return false;
 if(!p.donorId)return true;
 const w=state.watches.find(x=>x.id===p.donorId);if(!w||w.stage==='Sold')return false;
 return (w.disassembled&&w.donorHarvest?.eventId===p.eventId&&w.buyCost===0&&w.partsCost===0)||!!w.movementRepairs?.find(r=>r.harvestEventId===p.eventId&&r.harvested);
}
function undoStock(p){
 if(!canUndoStock(p))throw Error('Cannot undo consumed, bank-linked or changed donor stock.');
 const rows=partStock().filter(x=>x.eventId===p.eventId),lot=p.lotId&&findPart(p.lotId);
 if(lot){lot.unitCost=roundMoney(lot.unitCost+sum(rows,x=>x.unitCost*x.quantity));lot.receivedCount=Math.max(0,lot.receivedCount-(p.receivedUnits||p.originalQuantity));}
 if(p.donorId){const w=state.watches.find(x=>x.id===p.donorId),repair=w.movementRepairs?.find(r=>r.harvestEventId===p.eventId);if(repair){repair.harvested=false;delete repair.harvestEventId;}else{const h=w.donorHarvest;w.disassembled=false;w.stage=h.previousStage;w.buyCost=h.buyCost;w.partsCost=h.partsCost;delete w.donorHarvest;delete w.originalDonorCost;}}
 rows.forEach(x=>{x.voided=true;x.quantity=0;});
}
let partsFilter='All',partDraft=null,partOverlay=null,partPage='',partBusy=false;
const partTile=(name,desc,action,value='')=>'<button type="button" class="guide-option part-tile" data-paction="'+esc(action)+'" data-value="'+esc(value)+'"><strong>'+esc(name)+'</strong><small>'+esc(desc)+'</small></button>';
const partButton=(label,action,value='',primary=false)=>'<button type="button" class="se-action '+(primary?'part-primary':'')+'" data-paction="'+esc(action)+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
const partField=(name,label,value='',type='text',extra='')=>'<label>'+esc(label)+'<input class="se-input" name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
function freshPart(lotId=''){return {type:'',movementType:'',caliber:'',name:'',number:'',condition:'',qty:1,cost:'0',location:'',fit:'',source:'',photos:[],lotId,harvest:false,bad:false,rows:[],watchId:'',repairId:'',harvestPage:0,whole:false,dialCode:'',modelRef:'',intact:false,barrelMode:'intact',harvestGroup:'',inspected:[]};}
function renderParts(){
 const query=String($('partsSearch')?.value||'').trim().toLowerCase();
 const categories=['All','Movement','Dial','Hands','Assemblies','Case','Crystal','Crown / stem','Caseback','Strap','Other'];
 const inCategory=(p,v)=>v==='All'||(v==='Assemblies'?p.type===PART_TYPES[0]:v==='Caseback'?p.type==='Caseback'||p.componentName==='Caseback':p.type===v);
 const all=partStock().filter(p=>p.quantity>0),rows=all.filter(p=>inCategory(p,partsFilter)&&(!query||[partDisplayName(p),partIdentityLabel(p),p.condition,p.fit,p.location,p.partNumber,p.donorDialCode,p.donorModelRef,p.compatibilityGroup].join(' ').toLowerCase().includes(query)));
 $('partsCount').textContent=rows.length+' of '+all.length+' stock records';
 if(typeof inventoryView!=='undefined'&&inventoryView==='parts'){const count=$('inventoryCount');if(count)count.textContent=$('partsCount').textContent;}
 $('partsFilters').innerHTML='<label for="partsCategorySelect">Category</label><select id="partsCategorySelect" class="se-input" aria-label="Parts category">'+categories.map(v=>'<option value="'+esc(v)+'"'+(partsFilter===v?' selected':'')+'>'+esc(v)+' ('+all.filter(p=>inCategory(p,v)).length+')</option>').join('')+'</select>';
 $('partsLots').innerHTML=partLots().filter(l=>l.open||l.unitCost>0).map(l=>'<div class="se-card part-lot b2-row"><div><b>'+esc(l.name)+'</b><div class="se-muted text-xs">'+l.receivedCount+' / '+l.expectedCount+' received · '+money(l.unitCost)+' unallocated</div></div><div>'+partButton(l.open?'Resume sorting':'Reopen lot','resume',l.id)+ (l.open?partButton('Finish sorting','finishlot',l.id):'')+'</div></div>').join('');
 $('partList').innerHTML=rows.length?rows.map(p=>{const photo=typeof SecondEraPhoto!=='undefined'?SecondEraPhoto.resolve(p.photos?.[0]||''):p.photos?.[0],match=matchingWatches(p).length;return '<div data-part-id="'+esc(p.id)+'" tabindex="0" role="button" aria-label="Open '+esc(partDisplayName(p))+'" class="inv-card se-card rounded-2xl p-3 flex items-center gap-3 cursor-pointer">'+(photo?'<img src="'+esc(photo)+'" alt="'+esc(partDisplayName(p))+'" loading="lazy" decoding="async" class="inv-photo w-12 h-12 rounded-xl object-cover shrink-0" />':'<div class="inv-photo inv-placeholder w-12 h-12 rounded-xl se-subcard flex items-center justify-center shrink-0"><i data-lucide="cog" class="w-5 h-5 se-muted"></i></div>')+'<div class="inv-info flex-1 min-w-0"><div class="inv-title-row flex justify-between items-center gap-2"><h3 class="text-sm font-bold truncate">'+esc(partDisplayName(p))+'</h3><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 shrink-0">'+esc(p.condition||'Unassessed')+'</span></div><p class="text-[11px] se-muted font-mono">'+esc([partIdentityLabel(p),p.type,p.location].filter(Boolean).join(' · '))+' · '+p.quantity+' available</p>'+(match?'<p class="profit-positive text-xs">'+match+' restoration match'+(match===1?'':'es')+'</p>':'')+'<div class="inv-card-meta"><div><small>Unit cost</small><strong>'+money(p.unitCost)+'</strong></div><div><small>Available</small><strong>'+p.quantity+'</strong></div></div></div></div>'}).join(''):'<div class="se-card inventory-empty rounded-xl p-5 text-center se-muted">'+(all.length?'<h3>No parts match</h3><p>Nothing in stock matches this search or category.</p><button type="button" class="empty-cta" data-empty-parts="clear">Clear filters</button>':'<h3>No parts yet</h3><p>Add a component or receive a parts lot to build stock.</p><button type="button" class="empty-cta" data-empty-parts="add">Add part</button>')+'</div>';
 if(window.lucide)lucide.createIcons();
}
const beforePartsRender=renderAll;renderAll=function(){beforePartsRender();renderParts()};
const beforePartsSwitch=switchTab;switchTab=function(tab){beforePartsSwitch(tab);if(tab==='parts')renderParts()};
partsDialog=function(){switchTab('parts')};
function partReady(){return cloud.ready&&!cloud.saving&&!cloud.conflict&&!cloud.uncertain&&!partBusy;}
function openPartWizard(mode='single',lotId='',watchId='',repairId=''){
 if(!partReady())return;drainRemote();if(!partReady())return;
 partDraft=freshPart(lotId);partDraft.watchId=watchId;partDraft.repairId=repairId;
 if(mode==='lot'){partPage='lot';partDraft.lotName='';partDraft.lotCost='';partDraft.lotShipping='0';partDraft.expected='100'}
 else if(mode==='harvest'){
  const d=partDraft;d.harvest=true;d.type='Movement';d.condition='Damaged';partPage='source';
  const w=state.watches.find(x=>x.id===watchId);
  if(w){const r=repairId&&w.movementRepairs?.find(x=>x.id===repairId);d.caliber=caliberKey(r?.caliber||w.caliber);d.movementType=caliberType(d.caliber)||(w.movementType==='Dynabeat'?'Electric':['Manual wind','Automatic','Electric','Quartz'].includes(w.movementType)?w.movementType:'');d.bad=r?!!r.balanceDamage:balanceDamage(w);d.whole=!repairId;d.dialCode=donorCode(w);d.modelRef=donorRef(w);partPage='identity';}
 }
 else partPage='category';
 renderPartWizard();
}
function partDialog(title,body,handler){
 document.querySelector('.b2-overlay')?.remove();
 const el=document.createElement('div');el.className='b2-overlay';el.innerHTML='<section class="se-card b2-dialog part-dialog" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="b2-row"><h2>'+esc(title)+'</h2>'+partButton('Close','close')+'</div>'+body+'<p class="part-error" role="alert"></p></section>';document.body.append(el);partOverlay=el;
 el.addEventListener('click',async e=>{const b=e.target.closest('[data-paction]');if(!b||partBusy||cloud.saving)return;try{if(b.dataset.paction==='close'){if(partDraft&&partPage!=='saved'&&!confirm('Discard this unsaved step? Saved lot items remain in stock.'))return;partDraft=null;el.remove();drainRemote();return}await handler(b.dataset.paction,b.dataset.value,el)}catch(err){el.querySelector('.part-error').textContent=err.message||'Unable to complete this action.'}});
 return el;
}
const partFooter=(back,next,label='Continue')=>'<div class="part-footer">'+(back?partButton('← Back','goto',back):'<span></span>')+(next?partButton(label,next,'',true):'')+'</div>';
// Explicit Take/Library like watch photos: a lone capture input would
// force camera-only on iOS; the library input carries no capture attr.
function partPhotoFields(d){const src=p=>typeof SecondEraPhoto!=='undefined'?SecondEraPhoto.resolve(p):p;return '<div class="b2-drop part-drop"><span style="font-size:26px">＋</span><span><strong>Reference photos</strong><small>Take a photo or choose from your library · up to 6 · or drop here</small></span><span class="wm-pick-row"><button type="button" class="flow-btn primary" data-part-pick="camera">Take photo</button><button type="button" class="flow-btn secondary" data-part-pick="library">Library</button></span><input hidden type="file" accept="image/*" capture="environment" aria-label="Take reference photo" data-part-photo data-photo-source="camera"><input hidden type="file" accept="image/*" multiple aria-label="Choose reference photos from library" data-part-photo data-photo-source="library"></div><div class="part-thumbs">'+d.photos.map((p,i)=>'<div><img src="'+esc(src(p))+'" alt="Photo '+(i+1)+'">'+partButton(i?'Make primary':'Primary','primary',String(i))+partButton('Remove','removephoto',String(i))+'</div>').join('')+'</div>';}
function partIllustration(name){
 if(name==='Date wheel'||name==='Day wheel'){const labels=name==='Date wheel'?['31','1','2','3','4','5','6','7','8','9','10','11']:['SUN','MON','TUE','WED','THU','FRI','SAT'];return '<svg aria-hidden="true" viewBox="0 0 64 64" class="part-schematic" fill="none" stroke="currentColor"><circle cx="32" cy="32" r="29"/><circle cx="32" cy="32" r="17"/>'+labels.map((x,i)=>'<text x="32" y="9" text-anchor="middle" fill="currentColor" stroke="none" font-size="'+(name==='Date wheel'?5:4)+'" transform="rotate('+i*360/labels.length+' 32 32)">'+x+'</text>').join('')+'</svg>'}
 const wheel=/wheel|barrel|pinion|ring/i.test(name);
 if(wheel){const teeth=Array.from({length:24},(_,i)=>'<path transform="rotate('+i*15+' 32 32)" d="M32 5v5"/>').join('');return '<svg aria-hidden="true" viewBox="0 0 64 64" class="part-schematic" fill="none" stroke="currentColor" stroke-width="2">'+teeth+'<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="17"/><path d="M32 15v34M15 32h34"/><circle cx="32" cy="32" r="4" fill="currentColor"/></svg>'}
 if(/pallet/i.test(name))return '<svg aria-hidden="true" viewBox="0 0 64 64" class="part-schematic" fill="none" stroke="currentColor" stroke-width="3"><path d="M12 11l20 16 20-16M32 27v27"/><circle cx="32" cy="27" r="5"/><path d="M7 8l7 7M50 15l7-7"/></svg>';
 return '<svg aria-hidden="true" viewBox="0 0 64 64" class="part-schematic" fill="none" stroke="currentColor" stroke-width="2"><circle cx="32" cy="32" r="23"/><circle cx="32" cy="32" r="17"/><path d="M32 18v14l10 6"/></svg>';
}
function renderPartWizard(){
 const d=partDraft;if(!d)return;let body='',title='',back='';
 const lot=d.lotId&&findPart(d.lotId),context=lot?'Bulk intake · '+lot.receivedCount+' received':d.harvest?'Donor recovery':'Component intake';
 const header='<p class="se-muted text-xs">'+esc(context)+' · '+esc(({source:'Donor source',identity:'Identify donor',category:'1 · Component',type:'2 · Movement type',caliber:'3 · Caliber',condition:'4 · Condition',damage:'4 · Damage',harvest:harvestGroupLabels[d.harvestGroup]||'Movement / barrel inspection',details:'5 · Details',review:'6 · Review',lot:'Lot setup',saved:'Complete'})[partPage]||'')+'</p>';
 switch(partPage){
 case 'lot':title='Receive a parts lot';body=partField('lotName','Lot name',d.lotName)+partField('lotCost','Purchase price ($)',d.lotCost,'number','min="0" step=".01"')+partField('lotShipping','Shipping and tax ($)',d.lotShipping,'number','min="0" step=".01"')+partField('expected','Expected original items',d.expected,'number','min="1" step="1"')+partField('source','Source / vendor',d.source)+ '<p class="se-muted">Cost is reserved in cloud inventory and allocated as you sort. Unallocated cost remains visible; no duplicate expense.</p>'+partFooter('', 'createlot','Start sorting');break;
 case 'category':title='What is on your bench?';body='<div class="guide-options">'+PART_TYPES.map(v=>partTile(v,v===PART_TYPES[0]?'Keep original assembly together':v==='Movement'?'Complete mechanism':v==='Other'?'Internal part or hardware':'Individual component','category',v)).join('')+'</div>';if(lot)body+=partFooter('', 'end','Pause sorting');break;
 case 'type':title='Movement type';body='<p class="se-muted">Timex movement catalog · custom calibers may be entered.</p>'+'<div class="guide-options">'+Object.keys(PART_CALIBERS).map(v=>partTile(v,v==='Manual wind'?'Hand wound':v==='Automatic'?'Self winding':v==='Electric'?'Electric / unknown':'Quartz','type',v)).join('')+'</div>'+partFooter(d.harvest?'':'category','');break;
 case 'caliber':title='Choose exact caliber';body='<p class="se-muted">Complete movements match exact caliber. '+esc(d.movementType)+'</p><div class="part-calibers">'+(PART_CALIBERS[d.movementType]||[]).map(v=>partButton(v,'caliber',v,d.caliber===v)).join('')+'</div>'+partField('caliber','Other caliber (blank = unidentified)',d.caliber)+partFooter(d.harvest?'identity':'type','customcal');break;
 case 'condition':title='Component condition';body='<div class="guide-options">'+PART_CONDITIONS.map(v=>partTile(v,v==='Serviced'?'Ready for fitment check':v==='Damaged'?'Inspect or harvest':v==='Untested'?'Identify/test later':'Record current condition','condition',v)).join('')+'</div>'+partFooter(['Case','Crystal','Caseback','Crown / stem','Hands','Strap'].includes(d.type)?'category':'caliber','');break;
 case 'source':title='What are you harvesting?';body='<div class="guide-options">'+partTile('Complete watch','Recover its usable external and internal components','source','watch')+partTile('Movement only','Recover an intact movement or individual components','source','movement')+'</div>'+(state.watches.some(harvestEligible)?'<h3>From existing watch inventory</h3><div class="guide-options">'+state.watches.filter(harvestEligible).map(w=>partTile(w.model,[w.caliber,w.code||w.modelRef].filter(Boolean).join(' · '),'sourcewatch',w.id)).join('')+'</div>':'');break;
 case 'identity':title='Donor identity';body=(d.watchId?'<p class="se-muted">Inherited from '+esc(state.watches.find(w=>w.id===d.watchId)?.model||'watch')+'. Correct only when verified.</p>':'')+partField('dialCode','Original dial code (if known)',d.dialCode)+partField('modelRef','Original model reference (if known)',d.modelRef)+partField('caliber','Exact movement caliber',d.caliber)+'<div class="guide-options">'+Object.keys(PART_CALIBERS).map(t=>partTile(t,d.movementType===t?'Selected · continue to inspection':'Select movement type','identitytype',t)).join('')+'</div>'+partFooter(d.watchId?'':'source','identitynext','Continue');break;
 case 'damage':title='What is damaged?';body='<div class="guide-options">'+partTile('Damaged balance','Discard balance and main plate; inspect remaining parts','damage','balance')+partTile('Other damage','Inspect for individually recoverable components','damage','other')+'</div>'+partFooter(d.watchId?'identity':'condition','');break;
 case 'harvest':{
  const g=d.harvestGroup,groups=harvestGroups(d),i=groups.indexOf(g),prev=groups[i-1];
  const back=partButton('← Back','harvestback',prev||'');
  const rule=d.bad?'<div class="part-rule">Damaged balance: balance and both structural plates are excluded. No balance repair.</div>':'';
  if(g==='movement'){title='Can the movement be kept intact?';body=rule+'<div class="guide-options">'+(!d.bad?partTile('Keep complete movement','No individual internal parts added','movementmode','intact'):'')+partTile('Damaged balance','Discard balance and main plate','movementmode','balance')+partTile('Other damage / strip movement','Inspect individual components','movementmode','strip')+'</div><div class="part-footer">'+back+'</div>';break}
  if(g==='barrel'){title='Mainspring barrel';body='<div class="guide-options">'+partTile('Complete barrel assembly','Keep the barrel and mainspring together','barrelmode','intact')+partTile('Individual components','Inspect barrel, arbor, cover and mainspring','barrelmode','split')+partTile('Discard barrel','Nothing usable','barrelmode','discard')+'</div><div class="part-footer">'+back+'</div>';break}
  if(g==='movementcondition'){title='Condition of the complete movement';body='<div class="guide-options">'+['Serviced','Working / unserviced','Untested','New old stock'].map(c=>partTile(c,'Confirm actual condition','harvestcondition',c)).join('')+'</div><div class="part-footer">'+partButton('← Back','harvestback','movement')+'</div>';break}
  title=harvestGroupLabels[g]||'Inspect recovered components';
  const rs=d.rows.map((r,j)=>({...r,j})).filter(r=>r.group===g);
  body=rule+'<p class="se-muted">'+(g==='calendar'?'Both calendar wheels are optional and unselected. Tap only parts actually present and usable.':g==='other'?'Optional or additional components. Select only physically present and usable parts.':'Tap any unusable or missing component to exclude it. Continue confirms all selected parts on this step are present and recoverable.')+'</p><div class="part-recovery-grid">'+rs.map(r=>{const locked=d.bad&&plateOrBalance(r.name);return '<button type="button" class="part-recovery-card '+(r.keep&&!locked?'part-keep':'part-discard')+'" data-paction="recover" data-value="'+r.j+'" aria-pressed="'+(r.keep&&!locked)+'" '+(locked?'disabled':'')+'>'+partIllustration(r.name)+'<strong>'+esc(r.name)+'</strong><small>'+esc(r.number?'#'+r.number+' · ':'')+(locked?'Locked discard':r.keep?'✓ Recover':r.optional?'Not selected':'Discard')+'</small></button>'}).join('')+'</div>'+(g==='other'?partField('customPart','Additional verified component','')+partButton('Add component','addrecover'):'')+'<div class="part-footer">'+back+partButton('Confirm selections →','harvestnext','',true)+'</div>';break;}
 case 'details':title='Stock details';body=(dialIdentityPart(d)&&!d.harvest?'<p class="se-muted">External parts match by original dial code, not movement number.</p>':'')+(d.harvest?'':partField('name','Part name (optional for identified components)',d.name,'text','placeholder="e.g. Silver Marlin dial"')+partField('number','Factory part number (optional)',d.number))+partField('qty',d.harvest?'Identical donor movements':'Quantity',d.qty,'number','min="1" step="1"')+(lot?'<p class="se-muted">Cost will be allocated from '+esc(lot.name)+'.</p>':d.watchId?'<p class="se-muted">'+(d.repairId?'Removed movement: original cost remains with the watch. Recovered parts carry zero added acquisition cost.':'Donor cost transfers to recovered stock.')+'</p>':partField('cost','Unit acquisition cost ($)',d.cost,'number','min="0" step=".01"'))+partField('dialCode','Original dial code (required for exact external-part matching; leave blank if unknown)',d.dialCode)+partField('modelRef','Original model reference (optional)',d.modelRef)+partField('location','Storage location (optional)',d.location)+partField('fit','Fit / measurements / notes (optional)',d.fit)+(!lot&&!d.watchId?partField('source','Source (optional)',d.source):'')+(d.harvest?'<p class="se-muted">Photograph individual recovered components from their own stock cards after saving.</p>':partPhotoFields(d))+partFooter(d.harvest?'harvest':'condition','review');break;
 case 'review':title='Ready to inventory';body=summary([['Component',d.harvest?'Recovered donor components':d.name||(dialIdentityPart(d)?[d.dialCode||'Dial code unknown',d.type].join(' · '):[d.caliber,d.type].join(' '))],['Caliber',d.caliber||'Unidentified'],['Movement type',d.movementType||'—'],['Donor dial code',d.dialCode||'Not recorded'],['Model reference',d.modelRef||'Not recorded'],['Condition',d.condition],['Quantity',d.qty],['Cost',lot?'Allocated from lot':d.watchId?'Transferred / zero additional':money(Number(d.cost)*Number(d.qty))],['Location',d.location||'Not assigned']])+(d.harvest?'<p>'+recoverySelection(d).length+' individually verified components selected.</p><div class="part-review-list">'+recoverySelection(d).map(r=>'<div class="b2-row"><span>'+esc(r.name)+'</span><b>×'+esc(d.qty)+'</b></div>').join('')+'</div>':'<p class="se-muted">Exact movement matches are checked after saving. Physical fit still requires confirmation.</p>')+partFooter('details','save','Save to parts bin');break;
 case 'saved':title='Added to parts inventory';body='<div class="part-rule">Cloud save confirmed. '+esc(d.savedMessage||'')+'</div><div class="guide-options">'+partTile('Add next component','Continue sorting','next')+partTile('View parts inventory','Review stock and matches','end')+'</div>';break;
 }
 const el=partDialog(title,header+body,partWizardAction);
 el.addEventListener('input',e=>{const t=e.target;if(t.dataset.recover!==undefined){const r=d.rows[Number(t.dataset.recover)];if(r&&!(d.bad&&plateOrBalance(r.name)))r.keep=t.checked;return}if(t.name&&t.name!=='customPart')d[t.name]=t.value});
 bindPartUploads(el,d,renderPartWizard);
}
function bindPartUploads(el,d,rerender){
 const zone=el.querySelector('.part-drop');if(!zone)return;
 const load=async files=>{if(partBusy||!partReady())return;const list=[...files].filter(f=>f.type.startsWith('image/'));if(!list.length)return;partBusy=true;zone.classList.add('drag');try{
 const images=[];for(const f of list.slice(0,6-d.photos.length)){const img=await new Promise((ok,no)=>compressImg(f,ok,()=>no(Error('Unable to read that image.'))));images.push(typeof SecondEraPhoto!=='undefined'?await SecondEraPhoto.storePhoto(img,'part'):img)}
 if(!el.isConnected)return;for(const img of images)if(!d.photos.includes(img)&&d.photos.length<6)d.photos.push(img);rerender();
 }catch(e){if(el.isConnected)el.querySelector('.part-error').textContent=e.message}finally{partBusy=false;zone.classList.remove('drag')}};
 zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('drag')});zone.addEventListener('dragleave',()=>zone.classList.remove('drag'));zone.addEventListener('drop',e=>{e.preventDefault();load(e.dataTransfer.files)});zone.addEventListener('change',e=>{const files=[...(e.target.files||[])];e.target.value='';load(files)});zone.addEventListener('click',e=>{const pick=e.target.closest('[data-part-pick]');if(!pick)return;e.preventDefault();const input=zone.querySelector('input[data-photo-source="'+pick.dataset.partPick+'"]');if(input){input.value='';input.click()}});
}
async function saveParts(message,el){partBusy=true;try{return await commit2(message,el)}finally{partBusy=false}}
function validatePartDetails(d){
 const q=Number(d.qty);if(!Number.isInteger(q)||q<1||q>10000||(!d.lotId&&!d.watchId&&!validPartMoney(d.cost)))throw Error('Enter a positive whole quantity and valid cost.');
 if(d.watchId&&!d.caliber)throw Error('Identify the donor caliber before harvesting.');
 if(d.watchId&&q!==1)throw Error('A watch-linked donor must have quantity one.');
 if(!d.harvest&&!d.name.trim()&&!dialIdentityPart(d)&&!(d.caliber&&['Movement',PART_TYPES[0]].includes(d.type)))throw Error('Name this component.');
 if(d.harvest&&d.rows.some(r=>r.group)&&harvestGroups(d).some(g=>!d.inspected.includes(g)))throw Error('Confirm every applicable inspection step before saving.');
 if(d.harvest&&!recoverySelection(d).length)throw Error('Confirm at least one recoverable component.');
 if(d.caliber&&caliberType(d.caliber)&&d.movementType&&caliberType(d.caliber)!==d.movementType)throw Error('Caliber does not match selected movement type.');
}
async function partWizardAction(a,v,el){
 const d=partDraft;if(!d||!partReady())return;
 if(a==='goto'){partPage=v;if(v==='harvest'&&d.intact)d.harvestGroup='movementcondition'}
 else if(a==='category'){d.type=v;d.harvest=false;d.bad=false;d.rows=[];d.caliber='';d.movementType='';partPage=['Case','Crystal','Caseback','Crown / stem','Hands','Strap'].includes(v)?'condition':'type'}
 else if(a==='type'){d.movementType=v;d.caliber='';partPage='caliber'}
 else if(a==='caliber'||a==='customcal'){d.caliber=caliberKey(a==='caliber'?v:d.caliber);if(d.caliber&&caliberType(d.caliber)&&caliberType(d.caliber)!==d.movementType)throw Error('Select the correct movement type.');if(d.harvest){if(!d.caliber)throw Error('Identify the donor caliber.');resetRecovery(d)}else partPage='condition'}
 else if(a==='condition'){d.condition=v;if(v!=='Damaged'){d.harvest=false;d.bad=false;d.rows=[];}partPage=v==='Damaged'&&['Movement',PART_TYPES[0]].includes(d.type)?'damage':'details'}
 else if(a==='source'){d.whole=v==='watch';partPage='identity'}
 else if(a==='sourcewatch'){const w=state.watches.find(x=>x.id===v);if(!harvestEligible(w))throw Error('Watch no longer eligible.');openPartWizard('harvest','',w.id);return}
 else if(a==='identitytype'){d.movementType=v;partPage='caliber'}
 else if(a==='identitynext'){d.caliber=caliberKey(d.caliber);if(!d.caliber||!d.movementType)throw Error('Select movement type and exact caliber.');if(caliberType(d.caliber)&&caliberType(d.caliber)!==d.movementType)throw Error('Caliber does not match selected type.');resetRecovery(d)}
 else if(a==='damage'){d.bad=v==='balance'||d.bad;d.harvest=true;d.condition='Damaged';resetRecovery(d);if(!d.whole&&d.type!==PART_TYPES[0]){d.harvestGroup=mechanicalType(d.movementType)?'wheels':'calendar';d.inspected.push('movement');}}
 else if(a==='harvestback'){if(v){d.harvestGroup=v}else partPage=d.watchId||d.whole?'identity':'damage'}
 else if(a==='movementmode'){
  d.inspected=[...new Set([...d.inspected,'movement'])];d.intact=v==='intact'&&!d.bad;d.bad=d.bad||v==='balance';if(d.bad)applyDamageRule(d.rows,true);
  d.rows.find(r=>r.group==='movement').keep=d.intact;
  if(d.intact){d.harvestGroup='movementcondition'}else{d.harvestGroup=mechanicalType(d.movementType)?'wheels':'calendar';}
 }
 else if(a==='harvestcondition'){d.rows.find(r=>r.group==='movement').condition=v;d.condition=v;d.harvestGroup='movement';partPage='details'}
 else if(a==='barrelmode'){d.inspected=[...new Set([...d.inspected,'barrel'])];d.barrelMode=v;d.harvestGroup=v==='split'?'barrelparts':'winding'}
 else if(a==='recover'){const r=d.rows[Number(v)];if(r&&r.group===d.harvestGroup&&!(d.bad&&plateOrBalance(r.name)))r.keep=!r.keep}
 else if(a==='addrecover'){const name=val(el,'customPart').trim();if(!name)throw Error('Enter the verified component name.');if(d.bad&&plateOrBalance(name))throw Error('Balance and main plate cannot be recovered.');if(d.rows.some(r=>r.name.toLowerCase()===name.toLowerCase())||/complete (?:movement|barrel)|barrel assembly|date wheel|day wheel/i.test(name))throw Error('Use the dedicated component step for this item.');d.rows.push(harvestRow(name,'other',true,'',true))}
 else if(a==='harvestnext'){const groups=harvestGroups(d),g=d.harvestGroup;d.inspected=[...new Set([...d.inspected,g])];const next=groups[groups.indexOf(g)+1];if(next){d.harvestGroup=next}else{if(!recoverySelection(d).length)throw Error('Select at least one usable component.');partPage='details'}}
 else if(a==='primary'){const p=d.photos.splice(Number(v),1)[0];if(p)d.photos.unshift(p)}
 else if(a==='removephoto'){d.photos.splice(Number(v),1)}
 else if(a==='createlot'){if(!validPartMoney(d.lotCost)||!validPartMoney(d.lotShipping))throw Error('Enter valid acquisition costs.');const lot=makeLot(d.lotName,Number(d.lotCost)+Number(d.lotShipping),Number(d.expected),d.source);state.parts.unshift(lot);if(!await saveParts('Lot received',el)){partDraft=null;el.remove();return}partDraft=freshPart(lot.id);partPage='category'}
 else if(a==='review'){validatePartDetails(d);partPage='review'}
 else if(a==='save'){
  validatePartDetails(d);const lot=d.lotId&&findPart(d.lotId),q=Number(d.qty);if(d.lotId&&(!lot||!lot.open))throw Error('Lot closed or changed.');
  const w=d.watchId&&state.watches.find(x=>x.id===d.watchId),repair=d.repairId&&w?.movementRepairs?.find(r=>r.id===d.repairId);
  if(d.watchId&&(!w||w.disassembled||w.stage==='Sold'||(d.repairId?(!repair||repair.harvested):!harvestEligible(w))))throw Error('Donor record is no longer eligible.');
  if(w&&caliberKey(repair?.caliber||w.caliber)&&caliberKey(repair?.caliber||w.caliber)!==caliberKey(d.caliber))throw Error('Donor caliber must match the original recorded movement.');
  const total=lot?allocateLot(lot,q):w?(repair?0:partCents(actualCost(w))):partCents(d.cost)*q;
  const rows=stockRows(d,total,d.lotId,d.watchId);rows.forEach(r=>r.receivedUnits=q);state.parts.unshift(...rows);
  if(repair){repair.harvested=true;repair.harvestEventId=rows[0].eventId;}
  else if(w){if(!w.caliber)w.caliber=d.caliber;w.donorHarvest={eventId:rows[0].eventId,previousStage:w.stage,buyCost:w.buyCost,partsCost:w.partsCost};w.disassembled=true;w.stage='Donor disassembled';w.originalDonorCost=actualCost(w);w.buyCost=0;w.partsCost=0;}
  const matches=rows.reduce((n,p)=>n+matchingWatches(p).length,0);
  if(!await saveParts('Parts added',el)){partDraft=null;el.remove();return}
  d.savedMessage=matches?matches+' exact-caliber restoration match(es) found.':'Stock is available in Parts.';partPage='saved';
 }
 else if(a==='next'){partDraft=freshPart(d.lotId);partPage='category'}
 else if(a==='end'){partDraft=null;el.remove();switchTab('parts');drainRemote();return}
 renderPartWizard();
}
function openPartDetail(id){
 if(!partReady())return;drainRemote();const p=findPart(id);if(!p||p.type==='Lot reserve')return;partDraft=null;
 const d={photos:[...(Array.isArray(p.photos)?p.photos:[])],location:p.location||'',fit:p.fit||'',name:p.name,condition:p.condition||'Untested',partNumber:p.partNumber||'',dialCode:partDialCode(p),modelRef:p.donorModelRef||'',caliber:p.caliber||'',movementType:p.movementType||''};
 const donor=p.donorId&&state.watches.find(w=>w.id===p.donorId);const donorRaw=donor&&(Object.values(donor.photos||{}).find(x=>typeof x==='string'&&x));const donorPhoto=donorRaw&&(typeof SecondEraPhoto!=='undefined'?SecondEraPhoto.resolve(donorRaw):donorRaw);const pics=d.photos.map(x=>typeof SecondEraPhoto!=='undefined'?SecondEraPhoto.resolve(x):x), matches=matchingWatches(p),leads=state.watches.filter(w=>!w.disassembled&&w.stage!=='Sold'&&partCompatibility(p,w));
 const gallery=pics.length?'<div class="watch-hero watch-photo-track part-gallery">'+pics.map((src,i)=>'<button class="watch-slide" data-paction="zoom" data-value="'+i+'" aria-label="Enlarge photograph '+(i+1)+'"><img src="'+esc(src)+'" alt="Part photo '+(i+1)+'"></button>').join('')+'</div><div class="watch-photo-toolbar">'+partButton('←','prev')+'<small class="se-muted part-photo-count">1 / '+pics.length+'</small>'+partButton('→','next')+'</div><div class="watch-thumbs">'+pics.map((src,i)=>'<button class="watch-thumb" data-paction="pic" data-value="'+i+'"><img src="'+esc(src)+'" alt="Photo '+(i+1)+'"></button>').join('')+'</div>':(donorPhoto?'<div class="watch-hero"><img src="'+esc(donorPhoto)+'" alt="Original donor watch photograph" style="width:100%;object-fit:contain;max-height:420px"></div><p class="se-muted text-xs">Original donor photo · not a verified photo of this component.</p>':'<div class="watch-hero"><div class="watch-empty">No reference photograph yet</div></div>');
 const body='<div class="part-detail-layout"><div>'+gallery+'</div><div>'+summary([['Category',p.type],[dialIdentityPart(p)?'Donor movement (provenance only)':'Caliber',p.caliber||'Unidentified'],['Movement type',p.movementType||'Unconfirmed'],['Condition',p.condition||'Unassessed'],['Available',p.quantity],['Unit cost',money(p.unitCost)],['Storage',p.location||'Not assigned'],['Factory part',p.partNumber||'Unverified'],['Original dial code',partDialCode(p)||'Not recorded'],['Model reference',p.donorModelRef||'Not recorded'],['Compatibility',p.compatibilityGroup||'Exact identity / physical fit'],['Source / lot',p.lotId?findPart(p.lotId)?.name||'Lot':p.source||'—'],['Donor',p.donorId?state.watches.find(w=>w.id===p.donorId)?.model||'Donor watch':p.donorDamage||'—'],['Fit / notes',p.fit||'—']])+(matches.length?'<div class="part-rule"><b>Restoration opportunities</b>'+matches.map(w=>'<div class="b2-row"><span>'+esc(w.model)+' · '+esc(w.caliber)+'</span>'+partButton('Install replacement','install',w.id)+'</div>').join('')+'</div>':'')+(leads.length?'<div class="part-rule"><b>Compatibility leads</b>'+leads.map(w=>'<p>'+esc(w.model)+' · '+esc(partCompatibility(p,w))+'</p>').join('')+'</div>':'')+(p.type===PART_TYPES[0]?'<p class="se-muted">Find a case. Verify case, dial and stem dimensions before building.</p>':'')+partButton('Edit details / photos','edit')+(canUndoStock(p)?partButton('Reverse this intake','undo'):'')+'</div></div>';
 const el=partDialog(partDisplayName(p),body,async(a,v,el)=>{
  if(a==='edit'){editPart(id,d);return}
  if(a==='undo'){if(!confirm('Reverse the whole unused intake entry? Confirm recovered parts are returned to their prior physical state, if applicable. Stock and cost allocation will be restored.'))return;undoStock(p);if(await saveParts('Intake reversed',el))drainRemote();return}
  if(a==='install'){const w=state.watches.find(x=>x.id===v);openInstall(w,p);return}
  const track=el.querySelector('.part-gallery');if(!track)return;const i=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));
  if(a==='pic'||a==='next'||a==='prev'){track.scrollLeft=Math.max(0,Math.min(pics.length-1,a==='pic'?Number(v):i+(a==='next'?1:-1)))*track.clientWidth;return}
  if(a==='zoom')openPartZoom(id,pics,Number(v));
 });
 const track=el.querySelector('.part-gallery');track?.addEventListener('scroll',()=>{el.querySelector('.part-photo-count').textContent=(Math.round(track.scrollLeft/Math.max(1,track.clientWidth))+1)+' / '+pics.length},{passive:true});
}
function openPartZoom(id,pics,index){
 const body='<div class="part-zoom watch-photo-track">'+pics.map((raw,i)=>{const src=typeof SecondEraPhoto!=='undefined'?SecondEraPhoto.resolve(raw):raw;return '<div class="watch-slide"><img src="'+esc(src)+'" alt="Part photo '+(i+1)+'"></div>'}).join('')+'</div><div class="watch-photo-toolbar">'+partButton('←','prev')+partButton('Back to part','return')+partButton('→','next')+'</div>';
 const el=partDialog('Reference photos',body,(a,v,el)=>{if(a==='return')return openPartDetail(id);const track=el.querySelector('.part-zoom');track.scrollLeft=Math.max(0,Math.min(pics.length-1,Math.round(track.scrollLeft/Math.max(1,track.clientWidth))+(a==='next'?1:-1)))*track.clientWidth;});
 const track=el.querySelector('.part-zoom');track.scrollLeft=index*track.clientWidth;
}
function editPart(id,d){
 const p=findPart(id);if(!p)return;partDraft=d;
 const body=partField('name','Name',d.name)+partField('caliber','Exact Timex caliber (blank = unknown)',d.caliber)+'<div class="guide-options">'+Object.keys(PART_CALIBERS).map(t=>partTile(t,d.movementType===t?'Selected':'','type',t)).join('')+'</div><p class="se-muted">Movement type: '+esc(d.movementType||'Unconfirmed')+'</p><div class="guide-options">'+[...PART_CONDITIONS,'Recovered · inspect'].map(t=>partTile(t,d.condition===t?'Selected':'','condition',t)).join('')+'</div><p class="se-muted">Condition: '+esc(d.condition)+'</p>'+partField('dialCode','Original dial code',d.dialCode)+partField('modelRef','Original model reference',d.modelRef)+partField('partNumber','Factory part number',d.partNumber)+partField('location','Storage location',d.location)+partField('fit','Fit / notes',d.fit)+partPhotoFields(d)+partButton('Save details','save','',true);
 const el=partDialog('Edit component',body,async(a,v,el)=>{
  if(a==='primary'){const pic=d.photos.splice(Number(v),1)[0];if(pic)d.photos.unshift(pic)}
  else if(a==='removephoto')d.photos.splice(Number(v),1);
  else if(a==='type')d.movementType=v;
  else if(a==='condition')d.condition=v;
  else if(a==='save'){
   if(!partReady()||!d.name.trim())throw Error('Enter a name.');const c=caliberKey(d.caliber);if(c&&caliberType(c)&&caliberType(c)!==d.movementType)throw Error('Movement type does not match known caliber.');
   Object.assign(p,{name:d.name.trim(),caliber:c,brand:p.brand||'Timex',movementType:d.movementType,condition:d.condition,partNumber:d.partNumber,donorDialCode:d.dialCode,donorModelRef:d.modelRef,location:d.location,fit:d.fit,photos:[...d.photos]});partDraft=null;if(await saveParts('Part updated',el))openPartDetail(id);return;
  }
  editPart(id,d);
 });
 el.addEventListener('input',e=>{if(e.target.name)d[e.target.name]=e.target.value});bindPartUploads(el,d,()=>editPart(id,d));
}
function openInstall(w,p){
 if(!replacementMatches(w,p))return;partDraft=null;
 partDialog('Confirm movement installation',summary([['Watch',w.model],['Replacement',p.name],['Exact caliber',p.caliber],['Condition',p.condition],['Cost transferred to watch',money(p.unitCost)]])+'<p class="se-muted">Only confirm after physically checking fit and installing this movement. Existing timing approval will be cleared. The removed movement can be harvested separately; no balance repair is proposed.</p>'+partButton('Confirm installed','confirm','',true),async(a,v,el)=>{
  if(a!=='confirm'||!partReady())return;const current=state.watches.find(x=>x.id===w.id),stock=findPart(p.id);const repair=replaceMovement(current,stock);
  if(await saveParts('Replacement installed; ready for bench checks',el)){
   $('watchModal').classList.add('hidden');switchTab('parts');openPartWizard('harvest','',current.id,repair.id);
  }
 });
}
function openMovementNeed(id){
 const w=state.watches.find(x=>x.id===id);if(!w||w.disassembled||['Listed','Sold'].includes(w.stage))return;partDraft=null;
 partDialog('What does this watch need?', '<p class="se-muted">Confirm the actual movement code and damage. This will enable exact-caliber stock matching.</p>'+partField('caliber','Exact Timex caliber',w.caliber||'')+'<div class="guide-options">'+partTile('Damaged balance','Replacement only · discard balance and main plate','need','Damaged balance')+partTile('Complete movement replacement','Other irreparable movement damage','need','Complete replacement')+partTile('Clear movement requirement','Cancel this matching request','need','None')+'</div>',async(a,v,el)=>{
 if(a!=='need'||!partReady())return;const c=caliberKey(val(el,'caliber'));if(v!=='None'&&!c)throw Error('Confirm an exact caliber first.');
 if(v!=='None'){w.caliber=c;w.movementNeed={required:true,reason:v,timex:true};w.stage='Bench';w.timingApproved=false;w.functionalApproved=false;if(w.tasks?.length>6)w.tasks[6]='Pending';if(w.checklist?.length>6)w.checklist[6]=false;}else w.movementNeed={required:false};
 if(await saveParts('Movement requirement updated',el))openWatchDetail(id);
 });
}
function renderWatchPartMatches(w){
 if(!w||w.disassembled||['Listed','Sold'].includes(w.stage))return;
 const node=$('wmExtra');const matches=matchingParts(w);let html='<div class="se-subcard part-watch-match"><b>Restoration parts</b>';
 if(watchNeedsMovement(w))html+='<p class="se-muted">Exact '+esc(w.caliber)+' replacement required'+(balanceDamage(w)?' · balance and main plate discard rule':'')+'.</p>'+(matches.length?matches.map(p=>'<div class="b2-row"><span>'+esc(p.name)+' · '+esc(p.condition)+' · '+money(p.unitCost)+'</span><button class="se-action" data-part-install="'+esc(p.id)+'">Install</button></div>').join(''):'<p>No eligible replacement in stock.</p>');
 if(harvestEligible(w))html+='<button class="se-action" data-harvest-watch="'+esc(w.id)+'">Harvest for parts</button>';
 html+='<button class="se-action" data-movement-need="'+esc(w.id)+'">Record / update movement need</button>';
 for(const r of w.movementRepairs||[])if(!r.harvested)html+='<div class="b2-row"><span>Removed '+esc(r.caliber)+' · pending donor harvest</span><button class="se-action" data-harvest-repair="'+esc(r.id)+'">Harvest</button></div>';
 const latest=w.movementRepairs?.[0];if(canUndoRepair(w,latest))html+='<button class="se-action" data-undo-repair="'+esc(latest.id)+'">Reverse last installation</button>';node.innerHTML+=html+'</div>';
}
const beforePartsDetail=openWatchDetail;openWatchDetail=function(id){beforePartsDetail(id);renderWatchPartMatches(state.watches.find(w=>w.id===id))};
donorDialog=function(id){const w=state.watches.find(x=>x.id===id);if(harvestEligible(w)){$('watchModal').classList.add('hidden');openPartWizard('harvest','',id)}};
function buildOpportunities(){
 const assemblies=partStock().filter(p=>p.quantity>0&&p.type===PART_TYPES[0]&&p.condition!=='Damaged');
 const dials=partStock().filter(p=>p.quantity>0&&p.type==='Dial'&&p.caliber&&p.condition!=='Damaged');
 partDraft=null;partDialog('Build opportunities','<p class="se-muted">These are sourcing leads only, not confirmed physical compatibility. No family interchangeability is assumed.</p>'+assemblies.map(p=>'<div class="b2-row"><span>'+esc(p.name)+' · '+p.quantity+' available<br><small>Find a suitable case; verify dimensions.</small></span>'+partButton('Open','detail',p.id)+'</div>').join('')+dials.map(p=>{const m=partStock().filter(x=>x.type==='Movement'&&x.quantity>0&&x.condition!=='Damaged'&&x.brand===p.brand&&caliberKey(x.caliber)===caliberKey(p.caliber)&&caliberKey(p.caliber));return m.length?'<div class="b2-row"><span>'+esc(partDisplayName(p))+' · '+esc(p.caliber)+'<br><small>'+m.length+' exact-caliber movement candidate(s); confirm dial feet and fit.</small></span>'+partButton('Open','detail',p.id)+'</div>':''}).join('')+(!assemblies.length&&!dials.length?'<p>No assemblies or identified dials in stock.</p>':''),(a,v)=>{if(a==='detail')openPartDetail(v)});
}
document.addEventListener('DOMContentLoaded',()=>{
 if($('partsOpen'))$('partsOpen').onclick=()=>switchTab('parts');
 $('partsNew').onclick=()=>openPartWizard();
 $('partsBulk').onclick=()=>openPartWizard('lot');
 $('partsHarvest').onclick=()=>openPartWizard('harvest');
 $('partsBuild').onclick=buildOpportunities;
 $('partsSearch').addEventListener('input',renderParts);
 $('partsFilters').addEventListener('change',e=>{if(e.target.id==='partsCategorySelect'){partsFilter=e.target.value;renderParts();}});
 $('partList').addEventListener('keydown',e=>{const card=e.target.closest('[data-part-id]');if(card&&['Enter',' '].includes(e.key)){e.preventDefault();openPartDetail(card.dataset.partId)}});
 $('tab-parts').addEventListener('click',async e=>{
 const emptyParts=e.target.closest('[data-empty-parts]')?.dataset.emptyParts;
 if(emptyParts==='clear'){$('partsSearch').value='';partsFilter='All';renderParts();return}
 if(emptyParts==='add'){openPartWizard();return}
 const card=e.target.closest('[data-part-id]');if(card){openPartDetail(card.dataset.partId);return}
 const b=e.target.closest('[data-paction]');if(!b)return;const a=b.dataset.paction,v=b.dataset.value;
 if(a==='filter'){partsFilter=v;renderParts();return}if(!partReady())return;
 if(a==='resume'){const l=findPart(v);if(!l)return;if(!l.open){l.open=true;if(!await saveParts('Lot reopened'))return}openPartWizard('single',v)}
 if(a==='finishlot'){const l=findPart(v);if(!l||!confirm('Pause this lot as finished? Any unallocated cost remains reserved; reopen to sort additional items.'))return;l.open=false;await saveParts('Lot sorting finished')}
 });
 $('wmExtra').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||!partReady())return;const w=detailRecord();if(b.dataset.harvestWatch){$('watchModal').classList.add('hidden');openPartWizard('harvest','',w.id)}else if(b.dataset.movementNeed)openMovementNeed(b.dataset.movementNeed);else if(b.dataset.partInstall)openInstall(w,findPart(b.dataset.partInstall));else if(b.dataset.undoRepair){const r=w.movementRepairs?.find(x=>x.id===b.dataset.undoRepair);if(canUndoRepair(w,r)&&confirm('Confirm the replacement was physically removed and returned to stock, and the original movement restored. Reverse inventory and cost?')){undoRepair(w,r);if(await saveParts('Installation reversed'))openWatchDetail(w.id)}}else if(b.dataset.harvestRepair){$('watchModal').classList.add('hidden');openPartWizard('harvest','',w.id,b.dataset.harvestRepair)}});
});

const partsLock=lockCloud;lockCloud=function(...args){partDraft=null;partOverlay=null;partBusy=false;return partsLock(...args)};
