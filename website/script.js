// Alte App-Links (?invite=, ?event=, ?flow=, ?code=, #access_token=) aus
// Mails und Lesezeichen landen in der App unter /app. Query und Hash bleiben.
(function(){
 const query=new URLSearchParams(location.search);
 const hash=new URLSearchParams(location.hash.slice(1));
 const appParams=['invite','event','flow','code'];
 if(appParams.some(name=>query.has(name))||hash.has('access_token')){
  location.replace('/app'+location.search+location.hash);
 }
})();
