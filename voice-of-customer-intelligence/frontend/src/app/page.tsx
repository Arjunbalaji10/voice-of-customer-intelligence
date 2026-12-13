import {redirect} from "next/navigation";
import Link from "next/link";

export default function Home() {
  if(process.env.VOC_HOSTED_APP==="true")redirect("/demo");
  return <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
    <div className="mx-auto max-w-6xl px-6 py-12 sm:py-24">
      <p className="text-sm font-semibold tracking-widest text-teal-800 dark:text-teal-300">VOICE OF CUSTOMER INTELLIGENCE</p>
      <h1 className="mt-8 max-w-3xl text-5xl font-semibold leading-tight tracking-tight sm:text-7xl">Feedback into focus.<br />Evidence into action.</h1>
      <p className="mt-8 max-w-2xl text-lg leading-8 text-slate-700 dark:text-slate-300">An AI and product management portfolio exploring how customer feedback becomes service priorities, discoverable evidence and practical recommendations.</p>
      <div className="mt-10 flex flex-wrap gap-4">
        <Link href="/demo" className="rounded-xl bg-teal-300 px-6 py-4 font-semibold text-slate-950">Explore the interactive demo ?</Link>
        <Link href="/demo/evaluation" className="rounded-xl border border-slate-400 dark:border-slate-600 px-6 py-4">View AI evaluation</Link>
      </div>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">Local demonstration · No account required · One-click discovery of prepared feedback</p>
      <div className="mt-20 grid gap-6 sm:grid-cols-3">
        {[["Understand feedback", "Sentiment and complaint classification reveal what customers experience."], ["Discover patterns", "Semantic search and clustering connect recurring and emerging issues."], ["Prioritize with evidence", "Trace recommendations to feedback and export the findings."]].map(([title, text]) => <article key={title} className="rounded-2xl border border-slate-300 dark:border-slate-700 p-6"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{text}</p></article>)}
      </div>
      <footer className="mt-20 border-t border-slate-300 dark:border-slate-800 pt-6 text-sm text-slate-600 dark:text-slate-400">Independent portfolio project inspired by Urban Company. Not affiliated with or endorsed by Urban Company. Findings describe the prepared feedback only.</footer>
    </div>
  </main>;
}
