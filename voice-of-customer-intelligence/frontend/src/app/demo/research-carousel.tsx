"use client";
import {useEffect,useId,useRef,useState} from "react";
import OutlineIcon from "./outline-icon";

export type CarouselItem={id:string;label:string;count:string;share:string;detail:string;relativeWidth:number};
export default function ResearchCarousel({label,caption,items,selected,onSelect}:{label:string;caption:string;items:CarouselItem[];selected:string|undefined;onSelect:(id:string)=>void}){
 const id=useId(),track=useRef<HTMLUListElement|null>(null);
 const [edges,setEdges]=useState({start:true,end:false});
 useEffect(()=>{
  const element=track.current;if(!element)return;
  const update=()=>{const next={start:element.scrollLeft<=2,end:element.scrollLeft+element.clientWidth>=element.scrollWidth-2};setEdges(prior=>prior.start===next.start&&prior.end===next.end?prior:next);};
  update();const observer=new ResizeObserver(update);observer.observe(element);element.addEventListener("scroll",update,{passive:true});
  return()=>{observer.disconnect();element.removeEventListener("scroll",update);};
 },[items.length]);
 function scroll(direction:number){const element=track.current;if(element)element.scrollBy({left:direction*element.clientWidth*.8,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});}
 function moveFocus(event:React.KeyboardEvent<HTMLUListElement>){
  const buttons=Array.from(track.current?.querySelectorAll<HTMLButtonElement>("button")??[]),index=buttons.indexOf(event.target as HTMLButtonElement);
  if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowRight'?1:-1)));
  buttons[next]?.focus({preventScroll:true});buttons[next]?.scrollIntoView({behavior:"instant",block:"nearest",inline:"nearest"});
 }
 return <section className="research-carousel" role="region" aria-roledescription="carousel" aria-label={label}>
  <div className="carousel-heading"><div><h3>{label}</h3><p id={`${id}-help`}>{caption} Bars compare volume with the largest group; the labelled percentage uses analyzed reviews.</p></div><div className="carousel-controls"><button type="button" aria-label={`Previous ${label.toLowerCase()}`} aria-controls={id} disabled={edges.start} onClick={()=>scroll(-1)}><OutlineIcon name="left"/></button><button type="button" aria-label={`Next ${label.toLowerCase()}`} aria-controls={id} disabled={edges.end} onClick={()=>scroll(1)}><OutlineIcon name="right"/></button></div></div>
  <ul id={id} ref={track} className="research-carousel-track" aria-describedby={`${id}-help`} onKeyDown={moveFocus}>{items.map((item,index)=><li key={item.id}><button type="button" className="carousel-card" aria-label={item.label} aria-describedby={`${id}-${index}`} aria-pressed={selected===item.id} onClick={()=>onSelect(item.id)}><span className="carousel-card-heading"><OutlineIcon name={item.id}/><strong className="carousel-card-title">{item.label}</strong></span><span className="carousel-card-metrics"><strong>{item.count}</strong><span>{item.share}</span></span><span className="carousel-count-label">complaint records · share of analyzed reviews</span><span className="selection-bar" aria-hidden="true"><i style={{width:`${Math.max(0,Math.min(100,item.relativeWidth))}%`}}/></span><small>{item.detail}</small><span className="carousel-instructions" id={`${id}-${index}`}>{item.count} complaint records; {item.share} of analyzed reviews. {item.detail}. {index+1} of {items.length}{selected===item.id?", selected":""}. Enter or Space selects. Arrow keys browse.</span></button></li>)}</ul>
 </section>;
}
