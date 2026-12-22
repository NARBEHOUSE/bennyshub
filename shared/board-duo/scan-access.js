// One switch controller shared by the two independent board games.
// The Hub owns the input guard, parking, speech waits, braking and scan speed.
function boardScanner(activate, highlight) {
    const held = new Set();
    const manager = NarbeScanManager;
    let brake = false, reverse = 0, repeat = 0, longEnter = 0, ignoreEnter = false;
    let contextKey, lastTarget;
    const adapter = NarbeChoiceScanAdapter.create({
        holdThreshold: 3000,
        stateHost: document.body,
        statusHost: document.getElementById('classic-scan-status'),
        onHighlight(item, snapshot) {
            const el = item?.element;
            if (el !== lastTarget) {
                lastTarget?.classList.remove('scan-highlight');
                lastTarget = el;
                if (el) {
                    el.classList.add('scan-highlight');
                    el.scrollIntoView({block:'nearest',inline:'nearest'});
                    playSound('scan');
                }
            }
            if (snapshot.index < 0 && document.activeElement?.matches('button')) document.activeElement.blur();
            highlight(item);
        },
        onSelect: activate
    });
    function clearHeld() {
        clearTimeout(reverse); clearInterval(repeat); clearTimeout(longEnter);
        reverse = repeat = longEnter = 0;
        held.clear();
        ignoreEnter = brake = false;
        adapter.setInputHeld(false);
    }
    function cancel() { clearHeld(); adapter.cancelInput(); }
    function key(e) { return e.code === 'NumpadEnter' ? 'Enter' : e.code; }
    addEventListener('keydown', e => {
        const k = key(e);
        if (k !== 'Space' && k !== 'Enter') return;
        e.preventDefault();
        if (!adapter.active || held.has(k) || e.repeat) return;
        held.add(k);
        if (k === 'Space' && adapter.brakePress()) { brake = true; return; }
        adapter.setInputHeld(true);
        if (k === 'Space') {
            reverse = setTimeout(() => {
                adapter.step(-1);
                repeat = setInterval(() => adapter.step(-1), manager.getScanInterval());
            }, 3000);
        } else {
            // As in the original, a long Enter still selects a board choice on release.
            longEnter = setTimeout(() => { ignoreEnter = state.mode !== 'game'; }, 5000);
        }
    });
    addEventListener('keyup', e => {
        const k = key(e);
        if (k !== 'Space' && k !== 'Enter') return;
        e.preventDefault();
        if (!held.delete(k)) return;
        adapter.setInputHeld(held.has('Enter') || (!brake && held.has('Space')));
        if (k === 'Enter') {
            clearTimeout(longEnter);
            if (!ignoreEnter) adapter.select();
            ignoreEnter = false;
        } else if (brake) {
            adapter.brakeRelease(); brake = false;
        } else {
            clearTimeout(reverse);
            if (!repeat) adapter.step(1);
            clearInterval(repeat); repeat = 0;
        }
    });
    addEventListener('blur', cancel);
    document.addEventListener('narbe-input-cancelled', cancel);
    manager.subscribe(() => { if (held.size) cancel(); });
    function sync(key, items, restoreId = null) {
        if (contextKey !== key) clearHeld();
        contextKey = key;
        if (!key) {
            lastTarget?.classList.remove('scan-highlight');
            lastTarget = null;
            adapter.sync(null);
        } else adapter.sync({key, items}, {restoreId});
    }
    window.classicChoice = {
        getState: () => adapter.getState(),
        getItems: () => adapter.active ? adapter.context.items.map(({id,label}) => ({id,label})) : []
    };
    return {
        sync,
        speak: text => adapter.active ? adapter.announce(text) : NarbeVoiceManager.speak(text),
        click(id) {
            if (adapter.active && adapter.align(id)) adapter.select();
        }
    };
}
