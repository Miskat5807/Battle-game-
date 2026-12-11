import {login,api,configured} from "./firebase.js";import "./style.css";
const $=s=>document.querySelector(s);let room="",timer=null,user=null;
function home(){clearInterval(timer);room="";$("#app").innerHTML=`<header>🎯 <b>NUMBER BATTLE</b><small>ONLINE 1 VS 1</small></header><main><p class="eyebrow">GUESS SMART. WIN THE BATTLE.</p><h1>Ready to<br><span>challenge?</span></h1><section><label>PLAYER NAME</label><input id="name" maxlength="18" placeholder="Your name"><button id="create">＋ Create private room</button><button class="alt" id="random">⚡ Find random player</button><label>ROOM CODE</label><input id="code" inputmode="numeric" maxlength="6" placeholder="6-digit code"><button class="outline" id="join">Join room →</button><p class="muted">Create a room and share its code with a friend. Both players need this same website link.</p></section><p class="muted center">Private numbers · Live turns · Higher / Lower hints</p><div id="msg"></div></main>`;
const name=()=>($("#name").value.trim()||"Player").slice(0,18);
async function act(fn){$("#msg").textContent="Please wait…";try{user=await login();await fn();}catch(e){$("#msg").textContent=e.message;}}
$("#create").onclick=()=>act(async()=>{const x=await api("createRoom",{name:name(),mode:"classic"});enter(x.roomId);});
$("#join").onclick=()=>act(async()=>{const x=await api("joinRoom",{roomId:$("#code").value.trim(),name:name()});enter(x.roomId);});
$("#random").onclick=()=>act(async()=>{const x=await api("findMatch",{name:name(),mode:"classic"});enter(x.roomId);});
const q=new URLSearchParams(location.search).get("room");if(q)$("#code").value=q;
}
async function enter(id){room=id;$("#app").innerHTML=`<header>🎯 <b>NUMBER BATTLE</b><button id="leave" class="mini">Leave</button></header><main><section><small>SHARE THIS ROOM CODE</small><h1 class="roomcode">${id}</h1><button id="share" class="outline">Share invite</button><div id="players" class="players"></div><p id="status" class="muted">Loading match…</p><div id="play"></div><h3>Match activity</h3><div id="history"></div></section><div id="msg"></div></main>`;
$("#leave").onclick=home;$("#share").onclick=async()=>{const url=location.origin+location.pathname+"?room="+id;try{await navigator.share({title:"Number Battle",text:"Join my room "+id,url});}catch{try{await navigator.clipboard.writeText("Join my Number Battle room "+id+": "+url);$("#msg").textContent="Invite copied";}catch{}}};
async function refresh(){try{const d=await api("getRoom",{roomId:id});const p=d.players||[];$("#players").innerHTML=p.map((x,i)=>`<div class="player">PLAYER ${i+1}<b>${x.name}</b><small>${x.ready?"READY":"WAITING"}</small></div>`).join("");$("#status").textContent=d.state==="waiting"?"Waiting for player 2…":d.state==="choosing"?"Both players lock a secret number.":d.state==="playing"?(d.myTurn?"Your turn to guess!":"Opponent's turn…"):"Match finished: "+(d.winnerName||"");let html="";
if(d.state==="choosing"&&!p.find(x=>x.uid===user.uid)?.ready)html=`<h3>Choose secret number (1–100)</h3><input id="secret" type="number" min="1" max="100"><button id="lock">Lock secret</button>`;
if(d.state==="playing"&&d.myTurn)html=`<h3>Guess opponent's number</h3><input id="guess" type="number" min="1" max="100"><button id="submit">Submit guess</button>`;
if(d.state==="playing"&&!d.myTurn)html="<p>Wait for opponent to guess.</p>";
if(d.state==="finished")html=`<h2>${d.winner===user.uid?"🏆 YOU WON!":"Match complete"}</h2><button id="again">Back to home</button>`;
$("#play").innerHTML=html;$("#history").innerHTML=(d.history||[]).slice().reverse().map(x=>`<p>${x.playerName}: ${x.number} · ${x.hint}</p>`).join("");
if($("#lock"))$("#lock").onclick=async()=>{try{await api("lockSecret",{roomId:id,number:Number($("#secret").value)});refresh();}catch(e){$("#msg").textContent=e.message;}};
if($("#submit"))$("#submit").onclick=async()=>{try{await api("submitGuess",{roomId:id,number:Number($("#guess").value)});refresh();}catch(e){$("#msg").textContent=e.message;}};
if($("#again"))$("#again").onclick=home;
}catch(e){$("#msg").textContent=e.message;}}
await refresh();timer=setInterval(refresh,1800);
}
home();if(!configured)$("#msg").textContent="Frontend ready. Firebase credentials setup required (see README).";
