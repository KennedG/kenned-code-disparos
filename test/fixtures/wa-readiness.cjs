'use strict';
// Controlled protocol support, not a real authenticated WhatsApp session.
// Legacy transport fixtures now explicitly model the authenticated query and
// pending-notification completion required by the production readiness gate.
const wrapped=new WeakMap();
module.exports=function controlledReadiness(library){if(wrapped.has(library))return wrapped.get(library);const make=library.default||library.makeWASocket;if(typeof make!=='function')return library;const copy=Object.create(library);copy.default=function(...args){const socket=make.apply(library,args);if(!Object.hasOwn(socket,'fetchBlocklist'))socket.fetchBlocklist=async()=>[];const emit=socket.ev.emit;socket.ev.emit=function(event,...values){if(event==='connection.update'&&values[0]?.connection==='open'&&!Object.hasOwn(values[0],'receivedPendingNotifications'))values[0]={...values[0],receivedPendingNotifications:true};return emit.call(this,event,...values);};return socket;};wrapped.set(library,copy);wrapped.set(copy,copy);return copy;};
