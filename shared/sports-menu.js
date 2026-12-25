/* Responsive presentation of the existing Phaser scan lists. The list stays in
   charge of switches, auto-scan, speech, selections, settings and scene changes.
   Never attach this layer to a live play, charge, aiming or pause scene. */
window.SportsMenu = (() => {
    'use strict';
    const baseball=document.documentElement.dataset.sport==='baseball';
    const icons={
        exhibition:'M7 4L20 12 7 20Z',
        season:'M6 3H18V9A6 6 0 0 1 6 9ZM6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 15V20M8 21H16',
        instructions:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
        settings:'M3 5H6M10 5H21M3 12H14M18 12H21M3 19H8M12 19H21M6 3H10V7H6ZM14 10H18V14H14ZM8 17H12V21H8Z',
        exit:'M10 3H4V21H10M9 12H21M16 7L21 12 16 17',
        back:'M10 5L3 12 10 19M3 12H21', next:'M9 4L17 12 9 20',
        previous:'M15 4L7 12 15 20',read:'M3 9H7L12 4V20L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19'
    };
    function el(tag,cls,parent,text) {
        const node=document.createElement(tag);
        node.className=cls;
        if(text!=null)node.textContent=text;
        parent.append(node);
        return node;
    }
    function icon(parent,key) {
        if(!icons[key])return;
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const p=document.createElementNS(svg.namespaceURI,'path');
        svg.setAttribute('aria-hidden','true');
        svg.setAttribute('viewBox','0 0 24 24');
        p.setAttribute('d',icons[key]);
        if(key==='exhibition')p.setAttribute('fill','currentColor');
        svg.append(p);parent.append(svg);
    }
    function action(parent,id,text,listener) {
        const node=el('button','sport-action',parent);
        node.type='button';
        node.dataset.choice=id;
        node.setAttribute('aria-label',text);
        const key=({start:'exhibition',play:'exhibition',resume:'exhibition',new_season:'season',menu:'back'})[id]||id;
        icon(node,key);
        if(!['previous','next'].includes(id))el('span','',node,text);
        node.addEventListener('click',listener);
        return node;
    }
    function canvas(parent,cls,w,h) {
        const c=el('canvas',cls,parent);
        c.width=w;c.height=h;
        c.setAttribute('aria-hidden','true');
        return c;
    }
    function mount(scene,view,content) {
        // Phaser listens for pointer events on window, including touches on top
        // of the canvas. Disable its hit testing here to prevent a second action
        // at the old canvas position. Zone callbacks and the switch remain live.
        const pointerEnabled=scene.input.enabled;
        scene.input.enabled=false;
        const root=el('main','sport-menu sport-'+view,document.body);
        root.classList.toggle('contrast',baseball&&bb2HighContrast());
        const title=view==='home';
        const team=view==='team';
        const settings=view==='settings';
        const background=canvas(root,'sport-arena',1600,900);
        SportsArt.stadium(background,baseball);
        const panel=el('section','sport-panel',root);
        const heading=el('h1','',panel,title?'':({
            settings:'Settings',team:'Choose your team',rules:'How to play',
            season:'Season mode',record:'Season record'
        })[view]);
        if(title) {
            heading.setAttribute('aria-label',document.title);
            SportsArt.crest(canvas(heading,'sport-crest',1400,1040),baseball);
        }
        let caption=null,gear,swatch,name,choices;
        const teamName=baseball?bb2TeamName:footballTeamName;
        const colors=baseball?COLOR_OPTIONS:TEAM_COLORS;
        if(view==='season')el('p','sport-note',panel,'Start a new season to track your record.');
        if(view==='rules') {
            const rules=el('div','sport-guide',panel);
            for(const [topic,detail] of content){
                const block=el('section','',rules);
                el('h2','',block,topic);
                el('p','',block,detail);
            }
        }
        if(view==='record') {
            el('p','sport-note',panel,content.summary);
            const resume=scene.menu.options.find(option=>option.value==='resume');
            if(resume?.hint)el('p','sport-caption',panel,resume.hint);
            const table=el('div','sport-table',panel);
            for(const row of content.rows){
                const line=el('div','sport-row '+row.kind,table);
                const r=row.result;
                const opp=r?r.opp:row.oppName;
                el('span','',line,row.label);
                const other=el('span','',line,teamName(opp));
                const color=colors.find(c=>c.name===opp);
                if(color)other.style.setProperty('--team','#'+color.hex.toString(16).padStart(6,'0'));
                el('b','',line,r?(r.win?'Win':'Loss'):row.kind==='next'?'Next':'');
                el('span','',line,r?r.us+' – '+r.them:'');
            }
            const current=table.querySelector('.next')||table.lastElementChild;
            if(current)table.scrollTop=current.offsetTop-table.clientHeight/2;
        }
        if(team) {
            el('p','sport-note',panel,scene.mode==='season'?
                (baseball?'16 games · Best-of-3 playoffs · Best-of-5 championship':'16-game season'):'Quick game');
            const picker=el('div','sport-picker',panel);
            // Arrows change the shown team immediately, even when switch
            // scanning starts on its blank. Keep Space's blank and brake intact.
            const change=dir=>{
                if(scene._starting)return;
                const next=colors[(scene.colorIndex+dir+colors.length)%colors.length];
                if(scene.colorChoice.align(next.name))scene.colorChoice.announce();
            };
            action(picker,'previous','Previous team',()=>change(-1));
            swatch=el('div','sport-kit',picker);
            gear=canvas(swatch,'sport-gear',320,240);
            name=el('strong','',swatch);
            name.setAttribute('aria-live','polite');
            action(picker,'next','Next team',()=>change(1));
            action(panel,'start','Start game',()=>scene.start(true));
            action(root,'back','Back',()=>{if(!scene._starting)scene.scene.start('TitleScene');});
        }else choices=el('div','sport-choices',panel);
        if(settings&&baseball)caption=el('p','sport-caption',panel);
        if(title||team||view==='season'){
            const help=el('footer','sport-help',root);
            const {scan,select,auto,reverse}=window.NarbeSwitchInput?.hints?.() ||
                {scan:'Space',select:'Enter',auto:false,reverse:true};
            const hints=[[auto?'Auto Scan':scan,team?'Change team':'Next']];
            if(reverse) hints.push(['Hold '+scan,'Back']);
            hints.push([select,team?'Start':'Select']);
            for(const [key,verb] of hints){
                const guide=el('span','',help);
                el('kbd','',guide,key);guide.append(' '+verb);
            }
        }

        // Use the real zone handlers. A single click also covers touch and
        // assistive activation. Only intentional mouse movement changes focus.
        let buttons=[],signature='';
        function sync(list) {
            if(team)return;
            const ids=list.options.map(opt=>opt.value).join('|');
            if(signature!==ids) {
                signature=ids;
                choices.replaceChildren();
                buttons=list.options.map(({value,label},i)=>{
                    const b=action(choices,value,label,()=>scene.menu.zones[i].emit('pointerdown'));
                    const align=()=>scene.menu.zones[i].emit('pointerover');
                    b.addEventListener('pointermove',e=>{
                        if(e.pointerType==='mouse'&&(e.movementX||e.movementY))align();
                    });
                    b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))align();});
                    return b;
                });
            }
            if(settings) {
                heading.textContent=list.title||'Settings';
                choices.classList.toggle('confirm',!!list.title);
                root.classList.toggle('contrast',baseball&&bb2HighContrast());
                if(caption)caption.textContent=list.title?'':bb2Graphics.label();
            }
            const paused=list._choice?.state?.braked;
            buttons.forEach((b,i)=>{
                const label=list.options[i].label;
                if(b.getAttribute('aria-label')!==label){
                    b.setAttribute('aria-label',label);
                    b.querySelector('span').textContent=label;
                }
                const selected=list.index===i;
                b.classList.toggle('current',selected);
                b.classList.toggle('braked',selected&&!!paused);
                if(selected&&choices.scrollHeight>choices.clientHeight)b.scrollIntoView({block:'nearest'});
            });
        }
        function showTeam() {
            const c=colors[scene.colorIndex];
            swatch.style.setProperty('--team','#'+c.hex.toString(16).padStart(6,'0'));
            if(name.textContent!==teamName(c.name)){
                name.replaceChildren(c.name+' ',document.createElement('br'),teamName(c.name).slice(c.name.length+1));
            }
            const sprite=baseball?scene.capImg:scene.helmetImg;
            const source=sprite?.texture?.getSourceImage();
            const g=gear.getContext('2d');
            g.clearRect(0,0,gear.width,gear.height);
            if(source) {
                const scale=Math.min(gear.width/source.width,gear.height/source.height);
                const w=source.width*scale,h=source.height*scale;
                g.drawImage(source,(gear.width-w)/2,(gear.height-h)/2,w,h);
            }
            const state=scene.colorChoice?.getState();
            swatch.classList.toggle('current',!!state?.id);
            swatch.classList.toggle('braked',!!state?.braked);
        }
        if(team)showTeam();else sync(scene.menu);
        scene.sportsView={sync,showTeam};
        if(baseball&&title)root.addEventListener('pointerdown',()=>audioSys().startMusic(),{once:true});
        scene.events.once('shutdown',()=>{
            scene.input.enabled=pointerEnabled;
            root.remove();
            scene.sportsView=null;
        });
    }
    return {mount};
})();
