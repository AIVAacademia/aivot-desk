'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const INVOKE = new Set([
  'state', 'command',
  'timer:start', 'timer:pause', 'timer:resume', 'timer:stop',
  'task:add', 'task:toggle', 'task:delete', 'task:clearDone',
  'reminder:delete',
  'habit:inc', 'habit:add', 'habit:delete',
  'org:choose', 'org:preview', 'org:apply', 'org:undo', 'org:open', 'org:setDir',
  'music:state', 'music:pick', 'music:add', 'music:remove', 'music:clear',
  'list:create', 'list:select', 'list:rename', 'list:delete', 'list:add', 'list:move', 'list:moveList', 'list:sort',
  'mail:add', 'mail:setPass', 'mail:remove', 'mail:update', 'mail:move', 'mail:check', 'mail:open', 'mail:guide', 'mail:show', 'mail:colors',
  'settings:set',
  'panel:toggle', 'panel:hide',
  'mascot:drag', 'mascot:dragEnd', 'mascot:ignore', 'mascot:menu', 'mascot:toggle',
  'onboard:done', 'open:web', 'icons:apply', 'icons:remove',
  'note:add', 'note:update', 'note:delete', 'note:pin', 'note:toTask', 'note:open', 'note:close', 'note:size',
  'tip:act', 'tip:later', 'tip:show', 'player:ready', 'media:drop', 'mascot:nope',
  'voice:status', 'voice:download', 'voice:start', 'voice:stop', 'voice:end', 'voice:show',
  'app:quit',
]);
const EVENTS = new Set(['tick', 'cursor', 'state', 'goto', 'player', 'voice', 'note', 'mail', 'reply']);

contextBridge.exposeInMainWorld('aivot', {
  invoke: (channel, ...args) => {
    if (!INVOKE.has(channel)) throw new Error('Canal no permitido: ' + channel);
    return ipcRenderer.invoke(channel, ...args);
  },
  on: (channel, cb) => {
    if (!EVENTS.has(channel)) throw new Error('Evento no permitido: ' + channel);
    ipcRenderer.on(channel, (_e, data) => cb(data));
  },
  platform: process.platform,
  /** Ruta real de un archivo o carpeta soltado sobre la ventana. */
  pathForFile: (file) => webUtils.getPathForFile(file),
});
