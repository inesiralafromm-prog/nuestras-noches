// Tipos del contenido educativo. El contenido vive en el código (versionado),
// los avances de cada familia viven en la base de datos.

export type Source = { label: string; url: string };

export type Evidence = 'guia' | 'evidencia' | 'consenso' | 'opinion';

export type ProgramDay = {
  day: number; // 1..21
  stage: 1 | 2 | 3;
  title: string;
  goal: string;
  explanation: string; // explicación educativa (2-4 párrafos separados por \n\n)
  rationale: string; // fundamento
  evidence: Evidence;
  steps: string[]; // instrucciones paso a paso
  example: string; // ejemplo práctico
  mama: string[]; // qué puede hacer mamá
  papa: string[]; // qué puede hacer papá
  observe: string[]; // qué observar
  avoid: string[]; // qué evitar
  checklist: string[]; // casillas interactivas (3-5)
  advance: string; // criterios para avanzar / repetir / pausar
  articles?: string[]; // slugs de artículos relacionados
};

export type Stage = { n: 1 | 2 | 3; title: string; days: string; summary: string; goals: string[] };

export type Article = {
  slug: string;
  category: string;
  title: string;
  summary: string;
  minutes: number;
  evidence: Evidence;
  body: string[]; // párrafos; un párrafo que empieza con "## " es subtítulo
  examples: string[];
  tips: string[]; // recomendaciones aplicables
  sources: Source[];
};

export type AssistantNode = {
  id: string;
  label: string; // opción que se ve en la pregunta inicial
  title: string;
  urgent?: boolean;
  steps: string[];
  note?: string;
  log?: 'waking' | 'feed' | 'cry' | 'settle' | 'note';
};
