// 选区属于这次对局的输入状态。命令交给模拟层后，换选区不会撤单。
import { inCommand, issue, selectable, splitFleet, toggleControl } from '../sim/player.js';
import { foe } from '../sim/relations.js';

const colors = { capture:'#8fe0a8', attack:'#ff8f7a', return:'#9fc4ff', stop:'#dfe6f5' };
export const orderColor = (type, F) => colors[type] || F.color;
export const destination = (order, F) => order.unit || order.node || (order.type === 'return' ? F.rally : order);

export function createOrders(w) {
  const selected = new Set();
  let prunedTick = -1;
  const ships = () => w.units.filter(u => selectable(w, u));
  function select(list, add = false, toggle = false) {
    if (!add) selected.clear();
    for (const u of list) {
      if (!selectable(w, u)) continue;
      if (toggle && selected.has(u.id)) selected.delete(u.id);
      else selected.add(u.id);
    }
  }
  const chosen = () => w.units.filter(u => selected.has(u.id) && selectable(w,u));
  function send(type, target) {
    if (type === 'split' || type === 'control') {
      if (!selected.size) { api.feedback?.('empty'); return false; }
      if (type === 'split') {
        const part = splitFleet(w, selected);
        if (!part.length) { api.feedback?.('cannotSplit'); return false; }
        select(part);
      } else {
        type = toggleControl(w, selected);
        if (!type) { api.feedback?.('empty'); return false; }
      }
      api.ping = null;
      api.feedback?.(type);
      return true;
    }
    const ok = issue(w, selected, type, target);
    const order = ok && chosen()[0]?.squad.order;
    api.feedback?.(ok ? type : selected.size ? 'invalid' : 'empty', order);
    if (ok) api.ping = { type, target:destination(order,w.player), at:performance.now() };
    return ok;
  }
  const api = {
    selected, box:null, ping:null, hover:null, add:false, drawBox:false,
    chosen, ships, send, select,
    get active() { return inCommand(w); },
    prune() {
      if (!inCommand(w)) {
        selected.clear();
        this.box = this.hover = this.ping = null;
        this.add = this.drawBox = false;
        return;
      }
      if (!selected.size || prunedTick === w.tick) return;
      prunedTick = w.tick;
      const live = new Set(ships().map(u => u.id));
      for (const id of selected) if (!live.has(id)) selected.delete(id);
    },
    all() { select(ships()); },
    rectangle(cam, box, add) {
      const x1 = cam.toWorldX(box.x1), x2 = cam.toWorldX(box.x2);
      const y1 = cam.toWorldY(box.y1), y2 = cam.toWorldY(box.y2);
      select(ships().filter(u => u.x >= Math.min(x1,x2) && u.x <= Math.max(x1,x2) &&
        u.y >= Math.min(y1,y2) && u.y <= Math.max(y1,y2)), add);
    },
    at(x,y,reach) {
      const intent = this.intent(x,y,reach);
      return send(intent.type, intent.target);
    },
    intent(x, y, reach) {
      let enemy = null, node = null, best = reach;
      for (const u of w.units) {
        if (!u.alive || !foe(w, u.f, w.player.idx)) continue;
        const d = Math.hypot(u.x - x, u.y - y) - u.radius;
        if (d < best) { best = d; enemy = u; }
      }
      if (enemy) return { type:'attack', target:enemy.id, object:enemy };
      const h = w.player.home;
      if (Math.hypot(x - h.x, y - h.y) <= h.radius + reach) return { type:'return', object:h };
      let distance = Infinity;
      for (const n of w.nodes) {
        if (n.dead) continue;
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < distance && d <= Math.max(n.type.captureRadius || w.cfg.nodes.radius, reach)) {
          distance = d;
          node = n;
        }
      }
      return node ? { type:'capture', target:node.id, object:node } : { type:'move', target:{ x,y } };
    },
  };
  return api;
}
