'use strict';
const content=document.getElementById('sensitive');
const shield=document.getElementById('shield');
function hide(){content.hidden=true;shield.hidden=false;}
function reveal(){if(document.visibilityState==='visible'&&document.hasFocus()){content.hidden=false;shield.hidden=true;}}
document.getElementById('reveal').addEventListener('click',reveal);
document.getElementById('hide').addEventListener('click',hide);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')hide();});
window.addEventListener('blur',hide);
window.addEventListener('pagehide',hide);
window.addEventListener('beforeprint',hide);
hide();
