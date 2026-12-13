export function sourceReferenceLabel(value:string){
 try{const url=new URL(value),host=url.hostname.replace(/^www\./,"");
  if(url.pathname==="/")return "Platform homepage; original content URL unavailable";
  if(host==="play.google.com"&&url.pathname.includes("/store/apps/details"))return "App listing, not an individual review";
  if(host==="kaggle.com"&&url.pathname.startsWith("/datasets/"))return "Dataset collection page, not an original review";
  if((host==="reddit.com"&&/\/comments\/[^/]+\/[^/]+\/[^/]+/.test(url.pathname))||(host==="youtube.com"&&url.searchParams.has("lc")))return "Individual comment link by URL structure; not independently verified";
  if(host==="quora.com"&&url.pathname.includes("/answer/"))return "Individual answer link; customer identity unverified";
  return "Content, listing or thread reference; exact-review specificity not independently verified";
 }catch{return "Source reference could not be interpreted";}
}
