"use client";
import Link from "next/link";
import Appearance from "./appearance";
import OutlineIcon from "./outline-icon";
import {useCallback,useEffect,useRef,useState} from "react";
export const workspaceGroups = [
 {label:"Workspace",items:[["#overview","Dashboard"],["#analytics","Customer Analytics"],["#research","Customer Research"]]},
 {label:"Intelligence",items:[["#discovery","AI Discovery Engine"],["#ask-ai","Research Assistant"],["#root-cause","Root Cause Investigation"],["#recommendations","Product Opportunities"]]},
 {label:"Research Library",items:[["#sources","Data Sources"],["#how-it-works","How It Works"],["#limitations","Research Quality & Limitations"],["#golden-evals","Golden Evals"],["#reports","Reports & Exports"]]}
];
export const workspaceSections=workspaceGroups.flatMap(g=>g.items);
export default function WorkspaceNav({active,onChange}:{active:string;onChange?:(value:string)=>void}){
 const groupRefs=useRef<Array<HTMLDetailsElement|null>>([]),groupsReady=useRef(false);
 const rememberGroups=useCallback(()=>{if(!groupsReady.current)return;try{sessionStorage.setItem("voc-navigation-groups",JSON.stringify(Object.fromEntries(workspaceGroups.map((g,index)=>[g.label,groupRefs.current[index]?.open??g.label!=="Research Library"]))));}catch{/* Native toggles still work when browser storage is unavailable. */}},[]);
 useEffect(()=>{
  let destination=active;
  if(!groupsReady.current){
   try{const saved=JSON.parse(sessionStorage.getItem("voc-navigation-groups")??"null");if(saved&&typeof saved==="object")workspaceGroups.forEach((g,index)=>{const element=groupRefs.current[index];if(element&&typeof saved[g.label]==="boolean")element.open=saved[g.label];});}catch{/* Keep the fresh-visit defaults. */}
   if(active!=="/demo/evaluation"&&workspaceSections.some(([href])=>href===location.hash))destination=location.hash;
   groupsReady.current=true;
  }
  const index=workspaceGroups.findIndex(g=>g.items.some(([href])=>href===destination||(destination==="/demo/evaluation"&&href==="#golden-evals")));const group=groupRefs.current[index];if(group)group.open=true;rememberGroups();
 },[active,rememberGroups]);
 const [open,setOpen]=useState(false);const drawer=useRef<HTMLElement|null>(null),toggle=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{if(!open)return;drawer.current?.querySelector<HTMLElement>("a,button")?.focus();const close=(event:KeyboardEvent)=>{if(event.key==="Escape"){setOpen(false);toggle.current?.focus();}if(event.key==="Tab"&&window.innerWidth<=800){const nodes=Array.from(drawer.current?.querySelectorAll<HTMLElement>('a[href],button,summary,input')??[]).filter(n=>n.checkVisibility());const first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};const resize=()=>{if(window.innerWidth>800)setOpen(false);};window.addEventListener("resize",resize);document.addEventListener("keydown",close);const prior=document.body.style.overflow;if(window.innerWidth<=800)document.body.style.overflow="hidden";return()=>{window.removeEventListener("resize",resize);document.removeEventListener("keydown",close);document.body.style.overflow=prior;};},[open]);
 return <><button ref={toggle} type="button" className="mobile-drawer-toggle" aria-expanded={open} aria-controls="workspace-sidebar" onClick={()=>setOpen(!open)}>Navigation</button>{open&&<button type="button" className="drawer-backdrop" aria-label="Close navigation" onClick={()=>{setOpen(false);toggle.current?.focus();}}/>}<aside ref={drawer} id="workspace-sidebar" className="uc-sidebar" data-drawer-open={open} role={open?"dialog":undefined} aria-modal={open?true:undefined} aria-label="Workspace navigation"><div className="sidebar-identity"><Link href="/demo" className="uc-brand"><span className="uc-monogram" aria-hidden="true">UC</span><span>Customer Intelligence<small>Urban Company study</small></span></Link><button type="button" className="drawer-close" aria-label="Close navigation drawer" onClick={()=>{setOpen(false);toggle.current?.focus();}}>Close</button></div><nav id="workspace-navigation" aria-label="Workspace sections">{workspaceGroups.map((group,index)=><details ref={element=>{groupRefs.current[index]=element;}} className="workspace-group" onToggle={rememberGroups} key={group.label} open={group.label!=="Research Library"}><summary>{group.label}</summary>{group.items.map(([href,label])=><Link key={href} scroll={false} href={active==="/demo/evaluation"?`/demo${href}`:href} className={active===href||(active==="/demo/evaluation"&&href==="#golden-evals")?"active":""} aria-current={active===href||(active==="/demo/evaluation"&&href==="#golden-evals")?"page":undefined} onClick={event=>{if(onChange&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();if(location.hash!==href)history.pushState(null,"",href);onChange(href);}setOpen(false);requestAnimationFrame(()=>{window.scrollTo(0,0);if(window.innerWidth<=800)toggle.current?.focus();});}}><OutlineIcon name={href}/><span>{label}</span></Link>)}</details>)}</nav><div className="sidebar-bottom"><Appearance/><small className="sidebar-disclaimer">Portfolio Project</small></div></aside></>;
}

