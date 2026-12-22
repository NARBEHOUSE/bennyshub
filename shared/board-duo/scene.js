// Local, offline-only. The fixed orthographic projection maps one unit to a
// square. Height comes toward the camera, never changing the player's targets.
import * as T from '/bennyshub/shared/offline-vendor/three-0.150.1.module.js';

export async function createScene(quality) {
    await quality.ready;
    const device = new T.WebGLRenderer(quality.rendererOptions({antialias:true,alpha:true}));
    const scene = new T.Scene(), group = new T.Group();
    const aspect = .81;
    const camera = new T.OrthographicCamera(-4,4,4*aspect,-4*aspect,.1,80);
    camera.position.set(0,20*aspect,20*Math.sqrt(1-aspect*aspect));
    camera.lookAt(0,0,0);
    const light = new T.DirectionalLight(0xfff4df,.66);
    light.position.set(-4,8,2);
    const rim = new T.DirectionalLight(0xd3ecff,.44);
    rim.position.set(2,2,-6);
    scene.add(group,light,rim,new T.HemisphereLight(0xfff7e7,0x998283,.36));
    const objects = new Map();
    const surface = color => new T.MeshPhongMaterial({color,shininess:30,specular:0x383838});
    const gold = surface(0xf4b34e), pearl = surface(0xffecbc), ink = surface(0x0d1f32);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 96;
    const brush = shadowCanvas.getContext('2d');
    const fade = brush.createRadialGradient(48,48,1,48,48,48);
    fade.addColorStop(0,'#000b'); fade.addColorStop(.61,'#0008'); fade.addColorStop(1,'#0000');
    brush.fillStyle=fade;brush.fillRect(0,0,96,96);
    const texture = new T.CanvasTexture(shadowCanvas);
    const soft = new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
    function model(kind,side,color) {
        const key = kind+side+color;
        if (objects.has(key)) return objects.get(key);
        const object = new T.Group();
        const base = surface(color), accent = side > 0 ? ink : pearl;
        function mesh(geometry,material, x = 0,y = 0,z = 0) {
            const part = new T.Mesh(geometry,material);
            part.position.set(x,y,z);
            object.add(part);
            return part;
        }
        function lathe(profile,material=base) {
            const points = profile.map(([r,h]) => new T.Vector2(r,h));
            return mesh(new T.LatheGeometry(points,40),material);
        }
        function box(w,h,d,x,y,z,material=base) { return mesh(new T.BoxGeometry(w,h,d),material,x,y,z); }
        function ball(r,x,y,z,material=base) { return mesh(new T.SphereGeometry(r,20,14),material,x,y,z); }
        function band(r,y,material=gold,thickness=.012) {
            mesh(new T.TorusGeometry(r,thickness,10,36),material,0,y).rotation.x = Math.PI/2;
        }
        const checker = kind === 'disc' || kind === 'crown';
        const shadow = mesh(new T.PlaneGeometry(.99,.87),soft,.03,.001,0);
        shadow.rotation.x = -Math.PI/2;
        if (checker) {
            const height = kind === 'disc' ? .16 : .25;
            lathe([[.36,0],[.4,.02],[.41,.04],[.41,height-.035],[.39,height],[.35,height],[.33,height-.02],[.27,height-.02],[.25,height-.04],[0,height-.04]]);
            band(.405,.04,ink);
            band(.375,height,pearl);
            band(.286,height-.016,ink);
            if (kind === 'crown') {
                band(.41,.12,gold,.02);
                for (let i=0;i<6;i++) ball(.042,.18*Math.sin(i*Math.PI/3),height,.18*Math.cos(i*Math.PI/3),gold);
                lathe([[.14,height-.04],[.185,height+.012],[.11,height+.012],[0,height]],gold);
            } else if (side === 1) {
                lathe([[.115,height-.04],[.115,height-.028],[0,height-.028]],pearl);
            } else box(.18,.015,.18,0,height-.03,0,pearl).rotation.y = Math.PI/4;
        } else {
            lathe([[.29,0],[.34,.03],[.35,.074],[.31,.1],[.29,.13],[.29,.155],[.23,.168],[.2,.19],[.135,.28],[.133,.35],[.17,.376],[.22,.39],[.218,.42],[0,.42]]);
            band(.315,.105,gold,.017);
            band(.217,.401,accent,.014);
            if (kind === 'p') ball(.187,0,.53,0);
            if (kind === 'r') {
                lathe([[.222,.4],[.235,.51],[.308,.53],[.308,.605],[0,.605]]);
                for (let i=0;i<6;i++) {
                    const a = i*Math.PI/3;
                    box(.167,.107,.135,.237*Math.sin(a),.649,.237*Math.cos(a)).rotation.y = a;
                }
                band(.16,.601,accent,.018);
            }
            if (kind === 'k' || kind === 'q') {
                lathe([[.135,.42],[.184,.47],[.27,.59],[.235,.625],[0,.625]]);
                band(.232,.622,gold,.02);
                if (kind === 'k') {
                    box(.09,.285,.08,0,.74,0,accent);
                    box(.295,.083,.083,0,.78,0,accent);
                } else {
                    for (let i=0;i<8;i++) {
                        const a = i*Math.PI/4;
                        ball(.048,.223*Math.sin(a),.681,.223*Math.cos(a),gold);
                    }
                    ball(.1,0,.655,0,base);
                }
            }
            if (kind === 'b') {
                lathe([[.126,.41],[.205,.5],[.187,.59],[.04,.74],[0,.75]]);
                ball(.056,0,.758,0,gold);
                const stripe = box(.039,.022,.186,.057,.657,.085,accent);
                stripe.rotation.set(.57,.55,0);
            }
            if (kind === 'n') {
                const shape = new T.Shape();
                shape.moveTo(-.216,.28);
                shape.bezierCurveTo(-.22,.45,-.06,.47,-.066,.55);
                for (const [x,y] of [[-.275,.482],[-.36,.56],[-.17,.766],[-.165,.84],[-.04,.783],[.04,.834],[.074,.758]]) shape.lineTo(x,y);
                shape.bezierCurveTo(.318,.668,.243,.41,.27,.28);
                shape.closePath();
                mesh(new T.ExtrudeGeometry(shape,{depth:.181,bevelSize:.022,bevelThickness:.027,bevelSegments:3}),base,0,0,-.09);
                ball(.035,-.124,.675,.119,accent);
                band(.226,.282,gold);
            }
        }
        objects.set(key,object);
        return object;
    }
    let current, animation = 0;
    function refresh() {
        if (!current?.isConnected) return;
        const w=current.clientWidth, h=current.clientHeight;
        if (!w || !h) return;
        device.setPixelRatio(quality.pixelRatio(Math.min(window.devicePixelRatio,1.5),w,h));
        device.setSize(w,h,false);
        device.render(scene,camera);
    }
    const resize = new ResizeObserver(refresh), stop = quality.subscribe(refresh);
    device.domElement.setAttribute('aria-hidden','true');
    device.domElement.addEventListener('webglcontextlost',event => {
        event.preventDefault();
        current?.classList.remove('solid');
        cancelAnimationFrame(animation);
    });
    device.domElement.addEventListener('webglcontextrestored',() => { refresh(); current?.classList.add('solid'); });
    function draw(board,pieces,move) {
        cancelAnimationFrame(animation);
        resize.disconnect();
        current = board;
        group.clear();
        const style = getComputedStyle(document.documentElement);
        let moving;
        for (const {kind,x,y,side} of pieces) {
            const checker = kind === 'disc' || kind === 'crown';
            const color = checker ? style.getPropertyValue(side === 1 ? '--p1' : '--p2').trim() : side === 1 ? '#ffebc9':'#314460';
            const p = model(kind,side,color).clone();
            // Offset the base down-screen to keep each silhouette in its own cell.
            if (!checker) p.scale.setScalar(.918);
            p.position.set(x-3.5,0,y-3.5+(checker ? .04:.171));
            if (move && x === move.toX && y === move.toY) moving = p;
            group.add(p);
        }
        board.append(device.domElement);
        refresh();
        if (device.getContext().isContextLost()) return;
        board.classList.add('solid');
        resize.observe(board);
        if (!moving) return;
        const start = performance.now(), end = moving.position.clone();
        function tick(now) {
            if (!board.isConnected) return;
            const u = Math.min(1,Math.max(0,(now-start)/265));
            const t = u*u*(3-2*u);
            moving.position.set(end.x+(move.x-move.toX)*(1-t),Math.sin(Math.PI*t)*.38,end.z+(move.y-move.toY)*(1-t));
            device.render(scene,camera);
            if (u<1) animation = requestAnimationFrame(tick);
        }
        tick(start);
    }
    function dispose() {
        cancelAnimationFrame(animation);resize.disconnect();stop();
        const assets = new Set([gold,pearl,ink,soft,texture]);
        for (const object of objects.values()) object.traverse(child => {
            if (child.isMesh) { assets.add(child.geometry); assets.add(child.material); }
        });
        for (const asset of assets) asset.dispose();
        device.dispose();
    }
    return {draw,dispose};
}
