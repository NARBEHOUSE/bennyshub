/* Large buttons in the letterbox around a portrait field. The existing Phaser
   zones still own every selection, highlight, speech callback and action. No
   additional scanner. A charge, route or aim phase has no stationary choices. */
(() => {
    'use strict';
    const baseball = document.documentElement.dataset.sport === 'baseball';
    const portrait = matchMedia('(orientation: portrait)');
    let game, panel, card, title, detail, tray, list, buttons, lastIndex, lastBrake, lastLabel;
    const node = (type, parent, text) => {
        const el = document.createElement(type);
        if (text) el.textContent = text;
        parent.append(el);
        return el;
    };

    function currentList() {
        if (!game.scene.isActive('GameScene')) return null;
        const scene = game.scene.getScene('GameScene');
        const current = NarbeSportsCanvas.current(scene);
        if (!current?.zones?.length || current.zones.length !== current.options.length) return null;
        // Exclude the live receivers, charge meter, and native aiming controls.
        if (!baseball && !scene.paused && !['playcall','defcall'].includes(scene.phase)) return null;
        return current;
    }

    function remove() {
        panel?.remove();
        panel = list = buttons = card = title = detail = tray = null;
    }

    function layout() {
        if (!panel) return;
        const rect = game.canvas.getBoundingClientRect();
        card.style.height = Math.max(0, Math.floor(rect.top)) + 'px';
        tray.style.top = Math.ceil(rect.bottom) + 'px';
        if (lastIndex >= 0) buttons[lastIndex]?.scrollIntoView({block:'nearest'});
    }

    function mount(menu) {
        remove();
        list = menu;
        lastIndex = -2;
        panel = node('div', document.body);
        panel.className = 'sports-portrait';
        // This is a visual enlargement. Let the existing scanner voice the options once.
        card = node('header', panel);
        card.setAttribute('aria-hidden','true');
        const caption = menu.title || menu.titleTxt?.text || menu.scene.playLabel?.text || 'Pick a play';
        node('h2', card, caption.replace(/\n/g,' · '));
        title = node('strong', card);
        detail = node('p', card);
        tray = node('div', panel);
        tray.className = 'sports-touch-choices';
        tray.setAttribute('role','group');
        tray.setAttribute('aria-label',caption);
        buttons = menu.options.map((opt,i) => {
            const key = String(opt.value);
            const button = node('button', tray);
            button.type = 'button';
            button.dataset.playChoice = key;
            node('span',button,opt.label);
            const pitch = menu.grid?.[i];
            if (pitch) {
                node('small',button,pitch.zone+' · '+pitch.badge);
                button.classList.toggle('risky',!!pitch.risk);
            }
            const send = event => {
                if (portrait.matches && menu === list && currentList() === menu) {
                    menu.zones[i].emit(event);
                }
            };
            button.addEventListener('click', () => send('pointerdown'));
            button.addEventListener('focus', () => {
                if (button.matches(':focus-visible')) send('pointerover');
            });
            button.addEventListener('pointermove', e => {
                if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) send('pointerover');
            });
            return button;
        });
        layout();
    }

    function refresh() {
        const next = currentList();
        if (!next) {
            if (panel) remove();
            return;
        }
        if (list !== next) mount(next);
        const index = list.index, brake = !!list._choice?.state?.braked;
        const choice = list.options[index], pitch = list.grid?.[index];
        if (index === lastIndex && brake === lastBrake && choice?.label === lastLabel) return;
        lastIndex = index;
        lastBrake = brake;
        lastLabel = choice?.label;
        if (choice) buttons[index].firstElementChild.textContent = choice.label;
        const label = choice?.label || (baseball ? "Benny’s Baseball" : "Benny’s Football");
        title.textContent = label;
        title.classList.toggle('long',label.length > 20);
        detail.textContent = pitch ? pitch.zone+' · '+pitch.badge+' — '+pitch.description
            : choice?.hint ? choice.hint[0].toUpperCase()+choice.hint.slice(1) : 'Tap a choice or use Space and Enter.';
        panel.classList.toggle('contrast', baseball && bb2HighContrast());
        buttons.forEach((button,i) => {
            const active = index === i;
            button.classList.toggle('current',active);
            button.classList.toggle('braked',active && brake);
            if (active) button.setAttribute('aria-current','true');
            else button.removeAttribute('aria-current');
        });
        if (choice) buttons[index].scrollIntoView({block:'nearest'});
    }

    function orient() {
        game.events.off('poststep',refresh);
        game.scale.off('resize',layout);
        if (!portrait.matches) { remove(); return; }
        game.events.on('poststep',refresh);
        game.scale.on('resize',layout);
        refresh();
        layout();
    }

    // Baseball waits for local graphics preferences at startup. Subscribe when
    // Phaser mounts the field, without changing either game's boot sequence.
    function connect() {
        game = baseball ? window.__baseball2Game : window.__footballGame;
        if (!game?.canvas || !game.scale) return;
        boot.disconnect();
        portrait.addEventListener('change',orient);
        window.addEventListener('resize',layout);
        game.events.once('destroy', () => {
            portrait.removeEventListener('change',orient);
            window.removeEventListener('resize',layout);
            remove();
        });
        orient();
    }
    const boot = new MutationObserver(connect);
    boot.observe(document.getElementById('game'), {childList:true});
    connect();
})();
