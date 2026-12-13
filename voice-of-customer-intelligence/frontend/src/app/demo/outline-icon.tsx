// Local outline SVGs follow the existing static workflow icon convention.
const paths:Record<string,string>={
 "#overview":"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
 "#analytics":"M4 3v17h17M7 14l4-5 4 3 6-8",
 "#research":"M9 4H5v17h14V4h-4M9 3h6v4H9zM8 11h8M8 15h8",
 "#discovery":"M12 5c-3-5-9-1-7 3-5 2-3 8 0 8-1 5 6 6 7 2 1 4 8 3 7-2 3 0 5-6 0-8 2-4-4-8-7-3v13M7 9l3 2M17 9l-3 2M6 15l3-1M18 15l-3-1",
 "#ask-ai":"M3 4h18v13H8l-5 4zM7 8h10M7 12h7",
 "#root-cause":"M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14M15 15l6 6",
 "#recommendations":"M8 16h8M9 20h6M8 12a6 6 0 1 1 8 0l-1 4H9z",
 "#sources":"M3 6c0-5 18-5 18 0s-18 5-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0",
 "#how-it-works":"M3 3h6v6H3zM15 15h6v6h-6zM9 6h9v9M6 9v9h9",
 "#limitations":"M12 2l9 4v6c0 5-9 10-9 10S3 17 3 12V6zM8 11l3 3 5-6",
 "#golden-evals":"M8 3h8v4H8zM8 5H4v16h16V5h-4M8 12l2 2 5-5M8 18h8",
 "#reports":"M4 3h11l5 5v13H4zM14 3v6h6M12 11v7M9 15l3 3 3-3",
 scheduling:"M4 5h16v16H4zM8 2v6M16 2v6M4 10h16M8 14h3M8 17h6",
 conduct:"M9 11a4 4 0 1 0 0-8a4 4 0 1 0 0 8M2 21v-3a7 7 0 0 1 14 0v3M16 4a4 4 0 0 1 0 7M20 21v-3a7 7 0 0 0-3-5",
 quality:"M12 2l9 4v6c0 5-9 10-9 10S3 17 3 12V6zM8 11l3 3 5-6",
 pricing:"M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5",
 booking:"M4 5h16v16H4zM8 2v6M16 2v6M4 10h16M8 16l3 3 5-6",
 support:"M3 14v-3a9 9 0 0 1 18 0v3M3 12h4v7H3zM17 12h4v7h-4zM19 19c0 3-4 3-7 3",
 refund:"M3 6h16v15H3zM3 6V3h13v3M15 11h6v6h-6zM17 14h1",
 records:"M5 3h14v18H5zM8 7h8M8 11h8M8 15h5",
 complaints:"M3 4h18v13H8l-5 4zM12 7v4M12 14h.01",
 recurring:"M5 7a8 8 0 0 1 13-2l3 3M21 3v5h-5M19 17A8 8 0 0 1 6 19l-3-3M3 21v-5h5",
 emerging:"M3 18l6-6 4 3 8-11M15 4h6v6",
 upload:"M12 16V3M7 8l5-5 5 5M3 15v6h18v-6",
 combined:"M3 5h6v6H3zM15 13h6v6h-6zM9 8h5a4 4 0 0 1 4 4v1M15 16h-5a4 4 0 0 1-4-4v-1",
 check:"M5 12l4 4L19 6",
 left:"M15 5l-7 7 7 7",right:"M9 5l7 7-7 7",down:"M5 9l7 7 7-7",up:"M5 15l7-7 7 7"
};
export default function OutlineIcon({name,className=""}:{name:string;className?:string}){
 return <svg className={`outline-icon ${className}`} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]??paths["#research"]}/></svg>;
}
