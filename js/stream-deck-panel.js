// Stream Deck links on the Setup page. When you sign in, the page makes a
// private key (once) and saves it at smjOverlay/whatnot/streamDeck, which the
// database rules let only the owner read or change. The helper (worker/)
// checks each button press against that key. Nothing private sits in this
// public site's files.
(function(){
  const HELPER="https://smj-whatnot.smjsportscards.workers.dev";
  const LINKS=[
    ["Spin 2 Choose 1","spin-2-choose-1"],
    ["Stash or Pass","stash-or-pass"],
    ["Fire (big hit)","fire"],
    ["Auto-mark on/off","automark-toggle"],
    ["Undo last sale","undo-last"]
  ];
  const list=document.getElementById("deckList"),newBtn=document.getElementById("deckNewKey");
  if(!list)return;
  if(!(window.SMJFIREBASE_READY&&window.smjDB&&window.firebase&&firebase.auth)){note("Firebase not connected.");return}

  const ref=window.smjDB.ref("smjOverlay/whatnot/streamDeck");
  function note(t){list.innerHTML="";const p=document.createElement("p");p.className="deck-empty";p.textContent=t;list.appendChild(p)}
  function makeKey(){const b=new Uint8Array(18);crypto.getRandomValues(b);return btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
  function saveNewKey(){return ref.update({key:makeKey(),at:Date.now()})}

  let off=null;
  firebase.auth().onAuthStateChanged(user=>{
    if(off){off();off=null}
    if(newBtn)newBtn.hidden=!user;
    if(!user){note("Sign in above to see your Stream Deck links.");return}
    note("Loading your links…");
    const cb=ref.on("value",s=>{
      const d=s.val()||{};
      if(!d.key){note("Making your links…");saveNewKey().catch(fail);return}
      render(d);
    },fail);
    off=()=>ref.off("value",cb);
  });

  function fail(err){
    note(String(err&&err.code||err&&err.message||"").toLowerCase().includes("permission")
      ?"This account can't see the Stream Deck links. Sign in with the owner account."
      :"Couldn't load the links: "+(err&&err.message||err));
  }

  function render(d){
    list.innerHTML="";
    LINKS.forEach(([label,action])=>{
      const url=`${HELPER}/go/${action}?key=${d.key}`;
      const row=document.createElement("div");
      row.className="source-row";
      row.innerHTML='<div class="src-info"><strong></strong><code></code></div><button type="button" class="ghost">Copy</button>';
      row.querySelector("strong").textContent=label;
      // Key hidden on screen in case this page is visible during a show; Copy copies the full link.
      row.querySelector("code").textContent=`${HELPER}/go/${action}?key=••••••••`;
      row.querySelector("button").addEventListener("click",e=>{
        const b=e.currentTarget;
        (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject())
          .then(()=>{b.textContent="Copied!";setTimeout(()=>b.textContent="Copy",1500)})
          .catch(()=>{row.querySelector("code").textContent=url});
      });
      list.appendChild(row);
    });
  }

  // Two taps so a stray click doesn't break every button on the Stream Deck.
  if(newBtn){
    let armed=null;
    newBtn.addEventListener("click",()=>{
      if(!armed){
        newBtn.textContent="Tap again: old links stop working";
        armed=setTimeout(()=>{armed=null;newBtn.textContent="Make new links"},4000);
        return;
      }
      clearTimeout(armed);armed=null;newBtn.textContent="Make new links";
      saveNewKey().then(()=>setCmd("New Stream Deck links made. Paste them into your buttons again.","ok")).catch(fail);
    });
  }
})();
