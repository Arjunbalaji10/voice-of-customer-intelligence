import { headers } from "next/headers";
import { notFound } from "next/navigation";
import EvaluationDashboard from "./viewer";
import "../dashboard.css";
import "./evaluation.css";
import "../premium.css";
import "../experience.css";
import "../design-system.css";
import "../final-design.css";
import "../interaction-refinement.css";
import "../task16m.css";
import "../task16n.css";
import "../task16o.css";
import "../task16p.css";

export default async function EvaluationPage() {
  const host = (await headers()).get("host");
  if (process.env.VOC_LOCAL_DEMO !== "true" || (host !== "localhost:3000" && host !== new URL(process.env.VOC_APP_ORIGIN||"http://127.0.0.1:3000").host)) notFound();
  return <EvaluationDashboard />;
}
