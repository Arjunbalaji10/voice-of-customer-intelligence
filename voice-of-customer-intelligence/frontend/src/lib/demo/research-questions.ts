// Exact inventory from engine/discovery/customer_research.py and the original Ask AI UI.
export const researchQuestions=[
 {key:"expectations",group:"Customer expectations",question:"What do customers expect once a booking is complete?"},
 {key:"needs",group:"Customer understanding",question:"What unmet needs emerge consistently across conversations?"},
 {key:"triggers",group:"Customer journey",question:"How do customers decide that a home service is needed, and when?"},
 {key:"destinations",group:"Customer behaviour",question:"Who or what do customers turn to when they need the same kind of service again, or a different one?"},
 {key:"repeat_reasons",group:"Customer behaviour",question:"How do customers describe why they did or did not book again, in their own words?"},
 {key:"cohorts",group:"Return behaviour",question:"What separates customers who explicitly report returning from those who explicitly report not returning?"},
 {key:"alternatives",group:"Product research",question:"What do customers do outside the app, including local providers, neighbours, family and WhatsApp groups?"},
 {key:"segments",group:"Customer understanding",question:"How do these patterns differ by service category, city, household type and acquisition channel?"},
] as const;
export function existingResearchQuestion(query:string){const normalized=query.trim().toLowerCase().replace(/[?.]+$/,"");return researchQuestions.find(q=>q.question.toLowerCase().replace(/[?.]+$/,"")===normalized)??researchQuestions.find(q=>q.key===(/^(unmet (customer )?needs|customer needs)$/.test(normalized)?"needs":/^(customer expectations|what do customers expect)$/.test(normalized)?"expectations":""));}
