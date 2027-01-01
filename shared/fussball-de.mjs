export const teamKey=name=>name.toLowerCase().replaceAll('\u200b','').replaceAll('ß','ss').replace(/\s+/g,' ').trim();

export function sameTeam(a,b){return teamKey(a)===teamKey(b)}

export function matchTitle(teamName,opponent,isHome){
 return (isHome?`${teamName} – ${opponent}`:`${opponent} – ${teamName}`).slice(0,120).trim();
}

export function parseFussballDeMatchplan(text){
 const games=[];
 const lines=text.replace(/[\u200b\uE000-\uF8FF]/g,'').replaceAll('\u00a0',' ').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const start=/^(?:Mo|Di|Mi|Do|Fr|Sa|So),\s+(\d{2})\.(\d{2})\.(\d{2})\s+\|(?:\s+(\d{2}:\d{2})(?=\s|$))?/;
 for(let i=0;i<lines.length&&games.length<200;){
  const header=lines[i++];
  const [prefix,day,month,year,time]=start.exec(header)||[];
  if(!time)continue;
  const block=[];
  // Die lange Datumsüberschrift des nächsten Spiels enthält ebenfalls einen Doppelpunkt.
  while(i<lines.length&&!start.test(lines[i])&&!/^\w+, \d{2}\.\d{2}\.\d{4}/.test(lines[i]))block.push(lines[i++]);
  const pairing=block.find(line=>line.includes(':'));
  if(!pairing||(pairing.startsWith(':')&&pairing!==':'))continue;
  const cells=block.flatMap(line=>line.split(/\t|(:|Zum Spiel)/)).map(cell=>cell?.trim()).filter(Boolean);
  const split=cells.indexOf(':');
  if(split<1)continue;
  const home=cells[split-1],away=cells[split+1];
  if(!away||away===':'||away==='Zum Spiel'||/\b\d{5}\b/.test(away)||/\|\s*\d{6,12}$/.test(home))continue;
  const info=[header.slice(prefix.length),...cells.slice(0,split-1)].join(' ').trim();
  const number=/(?:^|\s)\S{1,4}\s+\|\s+(\d{6,12})$/.exec(info);
  const competition=number?info.slice(0,number.index).trim():info;
  const venue=cells.slice(split+2).find(cell=>/\b\d{5}\b/.test(cell))||'';
  games.push({date:`20${year}-${month}-${day}`,time,home,away,competition,matchNumber:number?.[1]||'',venue});
 }
 return games;
}
