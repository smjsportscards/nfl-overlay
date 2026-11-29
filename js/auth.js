// Sign-in for the control pages (control.html and setup.html).
// Once the Firebase rules are locked down (see database.rules.json and
// "Locking down the database" in README.txt), only the signed-in owner can
// change the overlay. The OBS sources only read, so they never sign in.
// Load after firebase.js and before control.js.
(function(){
  window.SMJAUTH_USER=null;
  if(!(window.SMJFIREBASE_READY&&window.firebase&&firebase.auth))return;
  const auth=firebase.auth();
  const bar=document.querySelector(".topbar-actions");
  if(!bar)return;

  const box=document.createElement("form");
  box.className="auth-box";
  box.autocomplete="on";
  box.innerHTML=
    '<span class="auth-out"><input name="email" type="email" placeholder="Email" autocomplete="username" required/>'+
    '<input name="password" type="password" placeholder="Password" autocomplete="current-password" required/>'+
    '<button type="submit">Sign in</button></span>'+
    '<span class="auth-in"><span class="pill ok auth-who"></span>'+
    '<button type="button" class="ghost auth-uid" title="Copy your user ID for the database rules">Copy user ID</button>'+
    '<button type="button" class="ghost auth-signout">Sign out</button></span>'+
    '<span class="auth-msg"></span>';
  bar.prepend(box);

  const msg=box.querySelector(".auth-msg"),
  who=box.querySelector(".auth-who");
  function say(t,bad){msg.textContent=t||"";msg.classList.toggle("bad",!!bad)}

  box.addEventListener("submit",e=>{
    e.preventDefault();
    say("Signing in…");
    auth.signInWithEmailAndPassword(box.email.value.trim(),box.password.value)
      .then(()=>{box.password.value="";say("")})
      .catch(err=>say(friendly(err),true));
  });
  box.querySelector(".auth-signout").addEventListener("click",()=>auth.signOut());
  box.querySelector(".auth-uid").addEventListener("click",()=>{
    const uid=auth.currentUser&&auth.currentUser.uid;
    if(!uid)return;
    (navigator.clipboard?navigator.clipboard.writeText(uid):Promise.reject())
      .then(()=>say("User ID copied."))
      .catch(()=>say("User ID: "+uid));
  });

  let first=true;
  auth.onAuthStateChanged(user=>{
    window.SMJAUTH_USER=user;
    box.classList.toggle("signed-in",!!user);
    who.textContent=user?("Signed in: "+(user.email||user.uid)):"";
    const cmd=document.getElementById("commandStatus");
    if(!user&&cmd){cmd.textContent="Sign in to make changes.";cmd.className="command-status warning"}
    // Listeners that were refused before sign-in don't retry by themselves,
    // so reload once after signing in (or out) to pick up the new access.
    if(!first)location.reload();
    first=false;
  });

  function friendly(err){
    const c=(err&&err.code)||"";
    if(c.includes("invalid-credential")||c.includes("wrong-password")||c.includes("user-not-found"))return "Wrong email or password.";
    if(c.includes("too-many-requests"))return "Too many tries. Wait a minute and try again.";
    if(c.includes("operation-not-allowed"))return "Email/Password sign-in isn't turned on in Firebase yet.";
    if(c.includes("network"))return "No connection to Firebase.";
    return (err&&err.message)||"Couldn't sign in.";
  }
})();
