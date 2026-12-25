// Optional second level for the Hub's Games and Tools grids. The normal
// choice scanner still owns timing, speech, parking, braking and input.
window.NarbeHubRows = (function () {
  'use strict';
  function group(buttons) {
    const top = [], controls = [], lines = new Map();
    for (const button of buttons) {
      if (button.disabled) continue;
      if (button.id.endsWith('-next')) top.push(button);
      else if (!button.classList.contains('app-btn')) controls.push(button);
      else {
        // Actual grid rows follow the responsive layout, including partial
        // pages. offsetTop is unaffected by hover transforms or scrolling.
        if (!lines.has(button.offsetTop)) lines.set(button.offsetTop, []);
        lines.get(button.offsetTop).push(button);
      }
    }
    if (controls.length) top.push({id:'row:controls',label:'Page controls',members:controls});
    let number = 0;
    for (const members of lines.values()) {
      const label = members.map(el=>el.dataset.title || el.querySelector('.btn-title').textContent.trim()).join('. ');
      top.push({id:'row:' + (++number),label,members,number});
    }
    return top;
  }
  function create(buttons, idOf) {
    let top = group(buttons), marked = [], revision = 0;
    const parent = button => top.find(item=>item.members?.includes(button));
    const back = row => ({id:'narbe:row-back',label:'Back to rows',members:row.members,back:true});
    function enter(scanner, row, restoreId) {
      scanner.enterGroup([...row.members,back(row)],{wrap:true,restoreId});
    }
    function clear() {
      for (const button of marked) {
        delete button.dataset.hubRow;
        delete button.dataset.rowPrompt;
        delete button.dataset.rowBrake;
      }
      marked = [];
    }
    function draw(row,state) {
      clear();
      if (!row?.members || state.suspended) return;
      marked = row.members;
      for (const button of marked) {
        button.dataset.hubRow = row.back ? 'back' : 'active';
        if (state.braked) button.dataset.rowBrake = '';
      }
      marked[0].dataset.rowPrompt = row.back ? row.label : row.number ? 'Row ' + row.number : row.label;
    }
    function select(scanner, item) {
      if (item.back) scanner.back();
      else if (item.members) enter(scanner,item);
      else item.click();
    }
    // A pointer or Tab can go straight to a cell, including one in a
    // different row. The next switch then continues in that same row.
    function align(scanner,button) {
      const row = parent(button);
      scanner.open(top,{restoreId:row ? row.id : idOf(button),startParked:false});
      if (row) enter(scanner,row,idOf(button));
    }
    function refresh(scanner,buttons) {
      const next = group(buttons);
      if (next.length===top.length && next.every((item,i)=>item===top[i] ||
        (item.members && top[i].members && item.members.length===top[i].members.length &&
          item.members.every((button,n)=>button===top[i].members[n])))) return false;
      const state = scanner.getState();
      const anchor = marked[0];
      top = next;
      revision++;
      if (!state.depth) {
        scanner.setItems(top);
        // A row can keep its number while the titles under it change.
        const row = top.find(item=>item.id===state.id);
        if (row?.number && !state.suspended) scanner.announceCurrent();
      }
      else {
        // Rebuild the parent list too. Keeping a previous page's group
        // would return to detached cards after a filter, sort or resize.
        const button = buttons.find(el=>idOf(el)===state.id);
        const row = parent(button || anchor);
        if (row && (button || state.id==='narbe:row-back')) {
          scanner.setItems([...row.members,back(row)],{parent:{items:top,id:row.id}});
        } else scanner.open(top,{restoreId:'row:controls',startParked:false});
      }
      return true;
    }
    return {get items(){return top;},get revision(){return revision;},
      get firstMarked(){return marked[0];}, clear, draw, select, align, refresh};
  }
  return {group,create};
})();
