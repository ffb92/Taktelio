import test from 'node:test';
import assert from 'node:assert/strict';
import {sameTeam,teamKey} from '../shared/fussball-de.mjs';
import {
 SOCIAL_BUCKET,SOCIAL_LOGO_MAX_BYTES,SOCIAL_CUTOUT_MAX_BYTES,SOCIAL_MOODS,SOCIAL_TEMPLATES,
 SOCIAL_PROMPT_GUARD,MATCHDAY_FORMATS,SOCIAL_TEXT_LIMITS,opponentKey,monogram,matchdayFilename,
 feedCrop,socialImageUrl,validSocialOverlay,
} from '../shared/social.mjs';

const overlay={team:'SC 27 Bergisch Gladbach',opponent:'DJK Sand',competition:'Kreisliga A',location:'Kunstrasenplatz',clubName:'SC 27',isHome:true,date:'2027-01-24',time:'15:15'};

test('social: Konstanten, Stimmungen und Vorlagen',()=>{
 assert.equal(SOCIAL_BUCKET,'social');
 assert.equal(SOCIAL_LOGO_MAX_BYTES,2000000);
 assert.equal(SOCIAL_CUTOUT_MAX_BYTES,3000000);
 assert.equal(SOCIAL_PROMPT_GUARD,'no text, no letters, no numbers, no logos, no crests, no badges, no watermarks, no people, no faces');
 assert.equal(SOCIAL_MOODS.length,3);
 assert.deepEqual(SOCIAL_MOODS.map(mood=>mood.id),['flutlicht','spieltag','grafik']);
 for(const mood of SOCIAL_MOODS){
  assert.ok(mood.label);
  assert.ok(mood.prompt.includes(SOCIAL_PROMPT_GUARD));
  assert.ok(mood.prompt.includes('vertical 9:16'));
  assert.ok(mood.prompt.trimEnd().endsWith(SOCIAL_PROMPT_GUARD));
 }
 assert.deepEqual(SOCIAL_TEMPLATES.map(template=>template.id),['poster','zeit','grafik']);
 assert.deepEqual(MATCHDAY_FORMATS,{feed:{id:'feed',width:1080,height:1350},story:{id:'story',width:1080,height:1920}});
 assert.deepEqual(SOCIAL_TEXT_LIMITS,{team:80,opponent:80,competition:120,location:120,clubName:100});
});

test('social: opponentKey nutzt teamKey und stimmt mit sameTeam überein',()=>{
 assert.equal(opponentKey(' DJK  SSV\u200b Ommerborn '),'djk ssv ommerborn');
 assert.equal(opponentKey('Straße'),'strasse');
 assert.equal(teamKey(' DJK  SSV\u200b Ommerborn '),'djk ssv ommerborn');
 const names=['SV Blau-Weiß Hand e.V.','sv blau-weiss hand  e.v.','SC 27 Bergisch Gladbach'];
 for(const a of names)for(const b of names)assert.equal(sameTeam(a,b),opponentKey(a)===opponentKey(b));
});

test('social: monogram überspringt Zahlen und e.V.',()=>{
 assert.equal(monogram('SC 27 Bergisch Gladbach'),'SBG');
 assert.equal(monogram('DJK SSV Ommerborn Sand e.V.'),'DSO');
 assert.equal(monogram('1. FC Köln'),'FK');
 assert.equal(monogram('  '),'');
 assert.equal(monogram('e. V.'),'');
 assert.equal(monogram('27'),'');
});

test('social: matchdayFilename erzeugt ASCII-Slug und bleibt bei 60 Zeichen',()=>{
 assert.equal(matchdayFilename({team:'U15',opponent:'DJK Sand',date:'2027-01-24',format:'story'}),'matchday-u15-djk-sand-2027-01-24-story.png');
 assert.equal(matchdayFilename({team:'SV Blau-Weiß',opponent:'DJK Sand',date:'2027-01-24',format:'feed'}),'matchday-sv-blau-weiss-djk-sand-2027-01-24-feed.png');
 const long=matchdayFilename({team:'A'.repeat(80),opponent:'B'.repeat(80),date:'2027-01-24',format:'story'});
 assert.ok(long.length<=60,long);
 assert.ok(long.startsWith('matchday-'));
 assert.ok(long.endsWith('-story.png'));
 assert.ok(/^[a-z0-9-]+$/.test(long.slice('matchday-'.length,-'-story.png'.length)));
});

test('social: feedCrop schneidet den mittleren 4:5-Streifen',()=>{
 assert.deepEqual(feedCrop(1080,1920),{x:0,y:285,width:1080,height:1350});
 assert.deepEqual(feedCrop(720,1280),{x:0,y:190,width:720,height:900});
 assert.deepEqual(feedCrop(1080,1350),{x:0,y:0,width:1080,height:1350});
});

test('social: socialImageUrl baut öffentliche Bucket-Adresse mit Version',()=>{
 assert.equal(socialImageUrl('https://x.supabase.co','ws/logo/a.webp',1700000000000),'https://x.supabase.co/storage/v1/object/public/social/ws/logo/a.webp?v=1700000000000');
 assert.equal(socialImageUrl('https://x.supabase.co/','ws/logo/a.webp',1700000000000),'https://x.supabase.co/storage/v1/object/public/social/ws/logo/a.webp?v=1700000000000');
 assert.equal(socialImageUrl('https://x.supabase.co','ws/logo/a.webp'),'https://x.supabase.co/storage/v1/object/public/social/ws/logo/a.webp');
});

test('social: validSocialOverlay normalisiert und lehnt ungültige Eingaben ab',()=>{
 assert.deepEqual(validSocialOverlay(overlay),overlay);
 assert.deepEqual(validSocialOverlay({...overlay,clubName:undefined}),{...overlay,clubName:''});
 assert.deepEqual(validSocialOverlay({...overlay,isHome:false}),{...overlay,isHome:false});
 assert.deepEqual(validSocialOverlay({...overlay,isHome:null}),{...overlay,isHome:null});
 assert.deepEqual(validSocialOverlay({...overlay,isHome:undefined}),{...overlay,isHome:null});
 assert.deepEqual(validSocialOverlay({...overlay,competition:'',location:'',clubName:''}),{...overlay,competition:'',location:'',clubName:''});
 assert.equal(validSocialOverlay({...overlay,team:' U15 '}).team,'U15');
 for(const patch of [
  {opponent:''},{opponent:' '},{opponent:'   '},{team:'A'},{team:' A '},{opponent:'B'.repeat(81)},
  {team:'A'.repeat(81)},{competition:'C'.repeat(121)},{location:'L'.repeat(121)},{clubName:'V'.repeat(101)},
  {isHome:'ja'},{date:'2027-02-30'},{date:'24.01.2027'},{date:''},{time:'24:00'},{time:'15:60'},{time:'15'},{time:''},
 ])assert.equal(validSocialOverlay({...overlay,...patch}),null,JSON.stringify(patch));
 assert.equal(validSocialOverlay(null),null);
 assert.equal(validSocialOverlay({...overlay,opponent:'B'.repeat(80),team:'A'.repeat(80),competition:'C'.repeat(120),location:'L'.repeat(120),clubName:'V'.repeat(101)}),null);
 assert.ok(validSocialOverlay({...overlay,opponent:'B'.repeat(80),team:'A'.repeat(80),competition:'C'.repeat(120),location:'L'.repeat(120),clubName:'V'.repeat(100)}));
 assert.equal(validSocialOverlay({...overlay,time:'00:00'}).time,'00:00');
 assert.equal(validSocialOverlay({...overlay,time:'23:59'}).time,'23:59');
 assert.equal(validSocialOverlay({...overlay,date:'2028-02-29'}).date,'2028-02-29');
});
