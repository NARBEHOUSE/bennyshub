/* Original title illustrations. Static, fully local, independent of the simulation,
   and deliberately seeded without consuming a pitch or play's random numbers. */
window.SportsArt = (() => {
    'use strict';
    const tau = 2 * Math.PI;
    function palette(g) {
        const ramp = (line,colors) => {
            colors.forEach((c,i) => line.addColorStop(i/(colors.length-1),c));
            return line;
        };
        const gradient = (y,b,...colors) => ramp(g.createLinearGradient(0,y,0,b),colors);
        const shine = (x,y,r,...colors) => ramp(g.createRadialGradient(x,y,0,x,y,r),colors);
        function path(d,fill,stroke,w=1) {
            const shape = typeof d==='string' ? new Path2D(d) : d;
            if(fill){g.fillStyle=fill;g.fill(shape);}
            if(stroke){g.lineWidth=w;g.strokeStyle=stroke;g.stroke(shape);}
        }
        const rect = (x,y,w,h,fill) => {g.fillStyle=fill;g.fillRect(x,y,w,h);};
        function oval(x,y,rx,ry,fill,stroke,w) {
            const p = new Path2D();
            p.ellipse(x,y,rx,ry,0,0,tau);
            path(p,fill,stroke,w);
        }
        function star(x,y,r,fill) {
            const p=new Path2D();
            for(let i=0;i<10;i++) {
                const a=i*tau/10, arm=i%2?r*.46:r;
                p.lineTo(x+Math.sin(a)*arm,y-Math.cos(a)*arm);
            }
            p.closePath();path(p,fill);
        }
        return {gradient,shine,path,rect,oval,star};
    }

    function stadium(canvas,baseball) {
        const g=canvas.getContext('2d');
        const {gradient,shine,path,rect,oval,star}=palette(g);
        let seed=8362;
        const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
        const glow=baseball?'#ffb95a':'#37dbff';
        g.lineJoin='round';
        rect(0,0,1600,900,baseball
            ?gradient(0,455,'#143364','#6e558b','#f18273','#ffc473')
            :gradient(0,455,'#050e2f','#0b2861','#1359a2','#62d5e7'));
        rect(0,0,1600,550,shine(590,395,530,baseball?'#fff49a':'#93bcff99','#fff0'));
        for(let i=0;i<115;i++) {
            const x=random()*1600,y=random()*340;
            if(i%12===0)star(x,y,3,'#fff8');
            else rect(x,y,1+random()*1.5,1.6,'#fff9');
        }
        for(let i=0;i<36;i++){
            const x=random()*1600,y=130+random()*280,w=40+random()*350;
            oval(x,y,w,2+random()*14,baseball?'#ffcdc52a':'#a9daff10');
        }
        // Distant city with rooftop signs, antennas and windows.
        for(let i=0;i<55;i++){
            const x=i*31,y=303+random()*100,w=random()*49+18;
            rect(x,y,w,450-y,'#2436649c');
            rect(x+4,y-7,w*.5,7,'#26345c8c');
            if(i%3===1)rect(x+9,y-36,2,36,'#202e52');
            for(let j=0;j<60;j++)if(random()<.2)rect(x+4+j%5*7,y+7+Math.floor(j/5)*10,4,3,'#ffeab981');
        }
        // Three sweeping decks. Each row follows the curve of the grandstand.
        const rim=x=>430-171*Math.pow((x-800)/800,2);
        for(let x=0;x<1600;x+=64) {
            const y=rim(x)-7;
            rect(x,y-44,2,55,'#141f3e');
            path('M'+x+' '+(y-44)+' l32 7 -32 10Z',x%128?glow:'#f8f6f1');
        }
        for(let i=0;i<3;i++) {
            const rimY=x=>rim(x)+(550-rim(x))*i/3;
            for(let x=0;x<1600;x+=2){
                const y=rimY(x);
                rect(x,y,2.2,564-y,'#0e1c38');
                rect(x,y-5,2.2,3,i===1?glow:'#c6edff');
                rect(x,y+3,2.2,9,'#253876');
                rect(x,y+6,2.2,1,'#87affa');
            }
            const seats=['#e8f0f7','#ffc874','#779fe9','#3b5693','#ff897d','#9ec5fd','#406bb8'];
            for(let j=0;j<5600;j++){
                const x=random()*1600,y=rimY(x)+13+random()*((550-rim(x))/3-13);
                if(x%91<7)continue;
                g.globalAlpha=.28+random()*.65;
                rect(x,y,1+random()*3,2+random()*3,seats[Math.floor(random()*seats.length)]);
            }
            g.globalAlpha=1;
        }
        rect(0,543,1600,24,'#081d37');rect(0,547,1600,3,glow);
        for(let x=0;x<1600;x+=36)rect(x,556,28,4,'#7396b8');
        // Mown turf and perspective field markings.
        rect(0,566,1600,334,gradient(566,900,'#57b661','#127b57','#033244'));
        for(let i=-14;i<16;i+=2){
            const dx=i*58;
            path('M'+(800+dx)+' 566 h58 L'+(800+(dx+58)*3.4)+' 900 h-197Z','#0639352e');
        }
        if(baseball){
            g.save();g.translate(800,0);
            path('M0 813 L-500 566 H-455 L0 786 L455 566 H500Z','#c4804b');
            const dirt='M0 802 L-319 643 Q0 518 319 643Z';
            path(dirt,gradient(583,813,'#edb16a','#b9613a'));
            path('M0 761 L-222 656 L0 600 L222 656Z','#299355');
            oval(0,672,53,13,'#c98354');rect(-10,668,20,3,'#fff');
            oval(0,799,90,32,'#c87c49');
            path('M-468 566 L0 797 L468 566',null,'#fff9db',4);
            for(const x of [-272,272])path('M'+x+' 651 l-20 7 20 8 20 -8Z','#fffbe9');
            path('M0 588 l-16 5 16 6 16 -6Z M-20 790h40v8l-20 9 -20 -9Z','#fff');
            path('M-67 778 h32 v37 h-32 Z M67 778 h-32 v37 h32 Z',null,'#fffded',2);
            g.restore();
        } else {
            for(let y=575,i=0;y<901;i++,y+=10*Math.pow(1.22,i)){
                rect(0,y,1600,1+i*.25,'#e1fff1b8');
                for(const x of [310,660,940,1290])for(let j=1;j<5;j++){
                    const yy=y+2*j*Math.pow(1.22,i);
                    rect(800+(x-800)*(1+(yy-570)/305),yy,5+i,1+i*.12,'#eeffdcc9');
                }
            }
            for(const s of [-1,1]){
                path('M'+(800+s*520)+' 565 L'+(800+s*997)+' 900',null,'#fff',10);
                // Digits straddle midfield. Turn toward each sideline without reflecting the type.
                g.save();g.translate(800+s*645,802);g.scale(1.1,.82);g.rotate(-s*Math.PI/2);
                g.fillStyle='#f8fff9cd';g.font='900 62px Arial';g.textAlign='center';g.textBaseline='middle';
                g.fillText('5',-31,0);g.fillText('0',31,0);g.restore();
            }
            path('M800 566V478 M709 354V478H891V354',null,'#fad346',8);
            rect(790,517,20,51,'#0d356e');
        }
        // Banks of lights and the light they cast over the stands.
        for(const [x,y,k] of [[94,153,1],[1506,153,1],[502,266,.52],[1098,266,.52]]) {
            g.save();g.translate(x,y);g.scale(k,k);
            rect(-8,0,16,230,'#0b2041');
            g.rotate(x<800?.15:-.15);
            path('M-65 9 L-236 417 H373 L65 9Z',gradient(0,390,'#eefeff33','#efffff00'));
            rect(-79,-35,158,70,'#0b1f3b');
            for(let j=-1;j<=1;j++)for(let i=-3;i<=3;i++)oval(i*22,j*21,8,8,'white');
            g.globalCompositeOperation='lighter';
            rect(-260,-260,520,520,shine(0,0,238,'#fff','#86c9ff65','#c1eaff00'));
            oval(0,0,314,2,'#e9ffff6b');
            g.restore();
        }
        rect(0,0,1600,900,gradient(555,900,'#0000','#06223d21','#021126c9'));
    }

    function crest(canvas,baseball){
        const g=canvas.getContext('2d');
        const {gradient,shine,path,rect,oval,star}=palette(g);
        const ink='#061738', gold='#ffca37', red=baseball?'#da314b':'#007dd2';
        g.scale(2,2);g.translate(350,0);g.lineJoin=g.lineCap='round';
        // A diamond backed by ash bats, or a shield flanked by speed stripes.
        const shield=baseball?'M0 49L233 275L0 492L-233 275Z':'M0 46 Q90 91 215 85 C211 306 177 416 0 492 C-177 416 -211 306 -215 85 Q-90 91 0 46Z';
        path(shield,'#0c2a58',ink,28);
        path(shield,null,'#f0f6ff',14);
        path(shield,null,red,8);
        for(const side of [1,-1]){
            g.save();g.scale(side,1);
            if(baseball){
                g.translate(0,264);g.rotate(-.84);
                const bat='M-23 -294 Q-24 -315 0 -315 Q24 -315 23 -294 L22 -158 Q9 -20 8 232 H15 Q20 247 11 249H-11 Q-20 247 -15 232H-8 Q-9 -20 -22 -158Z';
                const wood=g.createLinearGradient(-22,0,22,0);
                ['#ba6230','#ffdb96','#ffedb8','#cc7c39','#97522d'].forEach((c,i)=>wood.addColorStop(i/4,c));
                path(bat,wood,ink,8);
                rect(-10,146,20,85,ink);
                for(let i=148;i<222;i+=10)path('M-9 '+i+'l18 7',null,red,6);
                path('M-12 -279V-178',null,'#fff7d7',3);
            }else{
                for(let i=0;i<3;i++) {
                    g.save();g.translate(192,135+42*i);
                    path('M-72 9 L128 -36 L108 0 L-70 32Z',i===1?gold:'#f1f8ff',ink,7);
                    g.restore();
                }
            }
            g.restore();
        }
        g.save();g.translate(0,148);
        if(baseball) {
            g.rotate(-.32);
            oval(0,0,126,126,shine(-42,-50,177,'#fffefa','#fdf5df','#e1e5eb','#7692bb'),ink,10);
            for(const side of [-1,1]){
                g.save();g.scale(side,1);
                path('M71 -102 Q-5 0 71 102',null,'#af4650',3);
                for(let i=-9;i<=9;i++){
                    const t=i/10;
                    g.save();g.translate(33+38*t*t,102*t);g.rotate(-.66*t);
                    path('M-8 -3L0 2L9 -3',null,'#b72139',4.5);g.restore();
                }
                g.restore();
            }
        } else {
            g.rotate(-.49);
            const ball='M-168 0C-132 -115 96 -158 168 0C114 137 -113 132 -168 0Z';
            path(ball,shine(-40,-70,162,'#ffaf5f','#cc5828','#852f1f','#451524'),ink,10);
            g.save();g.clip(new Path2D(ball));
            for(let j=-100;j<99;j+=6) for(let x=-161;x<162;x+=6)
                oval(x+(j%12?3:0),j,1.4,1.3,'#5b130835');
            path('M-97 -76 Q-134 0 -99 69 M90 -89 Q132 -10 105 68',null,'#fef3dc',17);
            path('M-168 0 Q0 -70 168 0',null,'#54202c',7);
            path('M-62 -30 Q0 -42 62 -30',null,'#f9dac0',9);
            for(let j=-3;j<=3;j++){
                const y=-35+j*j*.5;
                path('M'+(j*18)+' '+(y-15)+'v30',null,'#5c2825',12);
                path('M'+(j*18)+' '+(y-16)+'v29',null,'white',8);
            }
            g.restore();
        }
        g.restore();
        // The wordmark is drawn at a fixed aspect so it fits offline system fonts.
        path('M-298 258 Q0 193 298 258 L305 385 Q0 327 -305 385Z',ink,ink,11);
        path('M-219 200Q0 153 219 200L196 262Q0 217 -196 262Z',red,ink,8);
        const lettering=(label,size,y,width,fill,outline)=>{
            g.save();g.translate(0,y);g.transform(1,0,-.09,1,0,0);
            g.font='900 '+size+'px "Arial Black", Impact, Arial, sans-serif';
            g.textAlign='center';g.textBaseline='alphabetic';
            g.scale(width/g.measureText(label).width,1);
            g.strokeStyle=ink;g.lineWidth=outline;g.strokeText(label,0,0);
            g.fillStyle=fill;g.fillText(label,0,0);
            g.restore();
        };
        star(-165,222,15,gold);star(165,222,15,gold);
        lettering('BENNY’S',55,237,251,'#fff8e4',5);
        const name=baseball?'BASEBALL':'FOOTBALL';
        lettering(name,132,355,622,red,18);
        lettering(name,132,344,622,gradient(-105,-2,'#fff','#fff','#a3d8ff'),9);
        for(const s of [-1,1]){
            g.save();g.scale(s,1);
            path('M48 383 H259 L229 405 H62Z',red,ink,6);
            star(76,391,16,'white');g.restore();
        }
        star(0,399,35,gold);
    }
    return {stadium,crest};
})();
