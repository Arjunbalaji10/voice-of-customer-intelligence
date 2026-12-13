import {hostedMode,allowedDemoHost} from "../../../lib/demo/hosted";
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
  if ((!hostedMode()&&process.env.VOC_LOCAL_DEMO !== "true") || !allowedDemoHost(host)) notFound();
  return <EvaluationDashboard />;
}
