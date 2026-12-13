"use client";
import {useState} from "react";
import type {Review} from "../../lib/demo/research-client";
import ReviewCard from "./review-card";
export default function ReviewGrid({reviews}:{reviews:Review[]}){
 const [layout,setLayout]=useState("auto");
 if(!reviews.length)return null;
 return <section className="review-results" aria-label="Original review cards"><div className="review-view-controls" role="group" aria-label="Review layout">{[{id:"list",label:"List"},{id:"two",label:"Two columns"},{id:"three",label:"Three columns"}].map(view=><button type="button" key={view.id} aria-pressed={layout===view.id} onClick={()=>setLayout(view.id)}>{view.label}</button>)}<span>Columns adapt to the available width.</span></div><div className="review-grid" data-layout={layout}>{reviews.map(review=><ReviewCard key={review.id} review={review}/>)}</div></section>;
}
