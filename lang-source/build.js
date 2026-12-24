// ids.json + pt/*.txt -> lang/pt.js, lang/pt-rules.json
const fs=require('fs'),W=__dirname+'/..',ids=JSON.parse(fs.readFileSync(__dirname+'/ids.json')),exact={},patterns=[];
const put=(en,pt)=>{const plain=pt.replace(/^\[([a-zN,]+)\]/,'');if(/\{\}/.test(en))patterns.push([en,pt]);else exact[en]=plain};
for(const f of fs.readdirSync(__dirname+'/pt').filter(f=>/^\d+.*\.txt$/.test(f)))for(const l of fs.readFileSync(__dirname+'/pt/'+f,'utf8').split('\n')){const m=l.match(/^(\d+)\|(.*)$/);if(m)put(ids[m[1]],m[2])}
for(const l of fs.readFileSync(__dirname+'/pt/extra.txt','utf8').split('\n')){const i=l.indexOf('\t');if(i>0)put(l.slice(0,i),l.slice(i+1))}
// words that stay the same still count as known
for(const s of ['Goblin','Troll','Afro','Dreadlocks','Poncho','Kilt','Katana','Lich','Wyvern','Kraken','Lava','Altar','Arhto-Keim','Drow','Keim','Aboleth','Ankheg','Balor','Behir','Bulette','Chuul','Couatl','Dretch','Drider','Efreeti','Ettercap','Ettin','Ghast','Glabrezu','Grick','Grimlock','Hezrou','Lemure','Magmin','Marilith','Merrow','Nalfeshnee','Otyugh','Quasit','Rakshasa','Remorhaz','Stirge','Vrock','Worg','Xorn','Archelon','Piranha','Pteranodon','Isteros','Valiros'])exact[s]??=s;
// "Start with a ready-made evening. {}": when {} is a button, the sentence before it stands alone on the page
for(const[en,pt]of patterns){const e=en.match(/^([^{}]+[.!?:]) \{\}$/),q=pt.replace(/^\[[a-zN,]+\]/,'').match(/^([^{}]+[.!?:]) \{\}$/);if(e&&q)exact[e[1]]??=q[1]}
const J=f=>JSON.parse(fs.readFileSync(__dirname+'/pt/'+f,'utf8'));
const acts=J('actions.json');for(const n in acts)exact[n]??=acts[n]; // names of what monsters do
const lists=['Barbarian','Bard','Cleric','Druid','Fighter','Monk','Paladin','Ranger','Rogue','Sorcerer','Warlock','Wizard','Human','Dragonborn','Dwarf','Elf','Gnome','Goliath','Halfling','Orc','Tiefling'];
fs.writeFileSync(W+'/site/lang/pt.js','// Portuguese (Brazil). exact: whole texts. patterns: texts with something inside, {} in order; [n] numbers, [t] something that has a translation itself, [N] a name, {1m} feet to metres.\n// ctx: the same English word somewhere else, by selector. Words chosen by people are never looked up here.\nLang.add('+JSON.stringify({exact,patterns,ctx:J('ctx.json'),glossary:J('glossary.json'),canvas:{W:'O',E:'L'},lists},null,1)+');\n');
// long rules texts, by a short sum of the English
const sum=s=>{let a=0x811c9dc5,b=0x1b873593;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x5bd1e995);b^=b>>>13}return(a>>>0).toString(36)+(b>>>0).toString(36)};
const text={};for(const f of fs.readdirSync(__dirname+'/pt').filter(f=>/^rules-.*\.json$/.test(f))){const o=J(f);for(const en in o)text[sum(en.replace(/\s+/g,' ').trim())]=o[en]}
const mons=JSON.parse(fs.readFileSync(W+'/site/srd-monsters.json')).map(x=>x.name);
fs.writeFileSync(W+'/site/lang/pt-rules.json',JSON.stringify({monsters:mons,text}));console.log(Object.keys(exact).length,patterns.length,Object.keys(text).length);
