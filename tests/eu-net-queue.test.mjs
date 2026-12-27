import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadScripts} from './browser-scripts.mjs';

test('room creation queued during socket startup remains a protocol create message', () => {
    let socket;
    class WS {
        constructor(){socket=this;this.readyState=0;this.events={};this.sent=[];}
        addEventListener(name,fn){this.events[name]=fn;}
        send(data){this.sent.push(JSON.parse(data));}
        close(){this.readyState=3;}
    }
    const e=loadScripts(['js/eu/EUNet.js'],{WebSocket:WS,location:{protocol:'http:',host:'example.test'}});
    const net=e.get('EUNet'); net.create('Анна','S2-01');
    assert.equal(net.queue.length,1); assert.equal(socket.sent.length,0);
    socket.readyState=1; socket.events.open();
    assert.deepEqual(JSON.parse(JSON.stringify(socket.sent)),[{t:'create',name:'Анна',scenario:'S2-01'}]);
    assert.equal(net.queue.length,0);
});

test('closing the network connection discards unsent room creation', () => {
    class WS { constructor(){this.readyState=0;} addEventListener(){} close(){this.readyState=3;} }
    const e=loadScripts(['js/eu/EUNet.js'],{WebSocket:WS,location:{protocol:'http:',host:'example.test'}});
    const net=e.get('EUNet'); net.create('Анна','S2-01'); net.close(); assert.equal(net.queue.length,0);
});
