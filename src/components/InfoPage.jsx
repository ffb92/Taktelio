import {useEffect} from 'react';
import InfoLayout from './InfoLayout.jsx';
import SupportPage from './SupportPage.jsx';
import PrivacyPage from './PrivacyPage.jsx';

const TITLES={
 support:'Hilfe und Support · Taktelio',
 datenschutz:'Datenschutz · Taktelio',
};

// Öffentliche Informationsseiten: ohne Anmeldung lesbar, damit Hilfe und
// Datenschutz auch vor der Registrierung erreichbar sind.
export default function InfoPage({page}){
 const privacy=page==='datenschutz';
 useEffect(()=>{
  const previous=document.title;
  document.title=TITLES[privacy?'datenschutz':'support'];
  return()=>{document.title=previous};
 },[privacy]);
 return <InfoLayout page={privacy?'datenschutz':'support'}>
  {privacy?<PrivacyPage/>:<SupportPage/>}
 </InfoLayout>;
}
