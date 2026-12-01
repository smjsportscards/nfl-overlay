// Stream Deck links on the Setup page. The helper (worker/) saves them under
// smjOverlay/whatnot/streamDeck, which the database rules let only the signed-in
// owner read, so the private key never sits in this public site.
(function(){
  const list=document.getElementById("deckList");
  if(!list)return;
  if(!(window.SMJFIREBASE_READY&&window.smjDB&&window.firebase&&firebase.auth)){note("Firebase not connected.");return}

  function note(t){list.innerHTML="";const p=document.createElement("p");p.className="deck-empty";p.textContent=t;list.appendChild(p)}
  // Show the address without the key, in case this page is on screen during a show.
  function masked(url){return url.replace(/([?&]key=)[^&]+/,"$1••••••••")}

  let off=null;
  firebase.auth().onAuthStateChanged(user=>{
    if(off){off();off=null}
    if(!user){note("Sign in above to see your Stream Deck links.");return}
    note("Loading your links…");
    const ref=window.smjDB.ref("smjOverlay/whatnot/streamDeck");
    const cb=ref.on("value",s=>render(s.val()),err=>{
      note(String(err&&err.code||"").includes("permission")
        ?"This account can't see the Stream Deck links. Sign in with the owner account."
        :"Couldn't load the links: "+(err&&err.message||err));
    });
    off=()=>ref.off("value",cb);
  });

  function render(data){
    const links=(data&&data.links)||[];
    if(!links.length){
      note("No links yet. On your Mac, in the worker folder, run  npm run stream-deck -- --keep  (keeps your current buttons) or  npm run stream-deck  (makes a new key). They show up here right after.");
      return;
    }
    list.innerHTML="";
    links.forEach(l=>{
      const row=document.createElement("div");
      row.className="source-row";
      row.innerHTML='<div class="src-info"><strong></strong><code></code></div><button type="button" class="ghost">Copy</button>';
      row.querySelector("strong").textContent=l.label;
      row.querySelector("code").textContent=masked(l.url);
      row.querySelector("button").addEventListener("click",e=>{
        const b=e.currentTarget;
        (navigator.clipboard?navigator.clipboard.writeText(l.url):Promise.reject())
          .then(()=>{b.textContent="Copied!";setTimeout(()=>b.textContent="Copy",1500)})
          .catch(()=>window.prompt("Copy this link:",l.url));
      });
      list.appendChild(row);
    });
    if(data.at){
      const p=document.createElement("p");p.className="hint small";
      p.textContent="Saved "+new Date(data.at).toLocaleDateString()+". To change the key, run npm run stream-deck again; the old links stop working.";
      list.appendChild(p);
    }
  }
})();
