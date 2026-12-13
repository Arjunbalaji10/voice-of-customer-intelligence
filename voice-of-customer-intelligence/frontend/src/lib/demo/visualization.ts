import type {Comparison} from "./descriptive.ts";

export const sentimentOrder = ["negative", "mixed", "positive", "neutral", "unknown"] as const;
export const sourceNames:Record<string,string>={google_play:"Google Play",kaggle:"Kaggle",reddit:"Reddit",quora:"Quora",youtube:"YouTube"};
export const number = (value:number) => value.toLocaleString("en-IN");
export const percent = (value:number,denominator:number) => denominator>0?`${(value/denominator*100).toFixed(1)}%`:"Unavailable";
export type CalendarMonth = {label:string;row:Comparison|null};
export function calendarMonths(rows:Comparison[],range:"12"|"24"|"all"|"custom",start="",end=""):CalendarMonth[]{
 const valid=rows.filter(r=>/^\d{4}-(0[1-9]|1[0-2])$/.test(r.label)).sort((a,b)=>a.label.localeCompare(b.label));
 if(!valid.length)return [];
 const ordinal=(label:string)=>Number(label.slice(0,4))*12+Number(label.slice(5))-1;
 const label=(value:number)=>`${Math.floor(value/12)}-${String(value%12+1).padStart(2,"0")}`;
 const first=ordinal(valid[0].label),last=ordinal(valid.at(-1)!.label);
 const from=range==="all"?first:range==="custom"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(start)?Math.max(first,ordinal(start)):Math.max(first,last-Number(range==="24"?24:12)+1);
 const to=range==="custom"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(end)?Math.min(last,ordinal(end)):last;
 if(from>to)return [];
 const byMonth=new Map(valid.map(r=>[r.label,r]));
 return Array.from({length:to-from+1},(_,i)=>({label:label(from+i),row:byMonth.get(label(from+i))??null}));
}
export function lineSegments(months:CalendarMonth[],value:(row:Comparison)=>number|null,x:(i:number)=>number,y:(n:number)=>number):string[]{
 const paths:string[]=[];let current="";
 months.forEach((month,i)=>{const n=month.row?value(month.row):null;if(n===null){if(current)paths.push(current);current="";}else current+=`${current?" L":"M"}${x(i)},${y(n)}`;});
 if(current)paths.push(current);return paths;
}
