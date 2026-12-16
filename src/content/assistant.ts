import type { AssistantNode } from './types';

// Asistente nocturno: orientación breve y prudente para leer a las 3 de la mañana.
// No diagnostica ni reemplaza al pediatra. Nunca propone dejar llorar sin respuesta
// ni restringir tomas por horario.

export const RED_FLAGS: string[] = [
  'Le cuesta respirar: respira muy rápido, se le hunde la panza o el pecho, hace ruidos al respirar o tiene pausas.',
  'Piel, labios o lengua azulados, grises, muy pálidos o con manchas; o está frío y sudoroso.',
  'Está muy decaído, flojito o cuesta mucho despertarlo.',
  'Llanto débil, muy agudo o que no para y es distinto al de siempre.',
  'Fiebre de 39 °C o más (entre 3 y 6 meses), o temperatura menor a 36 °C.',
  'Manchas en la piel que no desaparecen al apretar un vaso contra ellas.',
  'No moja el pañal hace 12 horas, no quiere tomar o vomita todo.',
  'Tiene una convulsión, o la fontanela (la parte blanda de la cabeza) está abombada.',
];

export const ASSISTANT: AssistantNode[] = [
  {
    id: 'moviendo',
    label: 'Se está moviendo, pero parece dormido',
    title: 'Puede estar pasando de un ciclo de sueño a otro',
    steps: [
      'Quedate quieta o quieto, con la luz apagada.',
      'Observá unos instantes: muchos bebés se mueven, suspiran o hacen ruiditos sin estar despiertos.',
      'Si se calma solo, no hace falta intervenir.',
      'Si se despierta del todo o empieza a llorar, acompañalo con calma.',
    ],
    note: 'Observar un momento no es dejarlo llorar: es darle la oportunidad de seguir durmiendo si todavía está dormido.',
    log: 'note',
  },
  {
    id: 'tranquilo',
    label: 'Se despertó tranquilo',
    title: 'Está despierto pero sereno',
    steps: [
      'Mantené la luz baja y la voz suave, sin estimularlo.',
      'Hacé presencia: una mano apoyada, tu voz o tu cara cerca.',
      'Si vuelve a dormirse con esa ayuda, perfecto: anotá qué funcionó.',
      'Si se inquieta o busca el pecho, ofrecé lo que necesite.',
    ],
    log: 'waking',
  },
  {
    id: 'inquieto',
    label: 'Está inquieto',
    title: 'Se queja o protesta, todavía sin llanto fuerte',
    steps: [
      'Acercate y hacele saber que estás: voz baja, la frase de siempre.',
      'Probá con caricias o una mano firme y tranquila sobre el pecho o la panza.',
      'Revisá lo básico: pañal, temperatura, ropa que moleste.',
      'Si la inquietud sube, alzalo o ofrecé el consuelo que le resulta familiar.',
    ],
    log: 'waking',
  },
  {
    id: 'llorando',
    label: 'Está llorando',
    title: 'Respondé y acompañá',
    steps: [
      'Respirá hondo antes de entrar: tu calma lo ayuda.',
      'Acercate y consolalo. Alzarlo está bien.',
      'Usá la ayuda que necesite hoy, incluido el pecho.',
      'Cuando esté calmo, podés volver a la forma de conciliación que estén practicando, si la tolera.',
    ],
    note: 'El llanto siempre se responde. Lo gradual es cómo lo ayudamos a volver a dormir, no si lo atendemos.',
    log: 'cry',
  },
  {
    id: 'hambre',
    label: 'Parece tener hambre',
    title: 'Ofrecé alimento según su necesidad',
    steps: [
      'Ofrecé el pecho: a los 6 meses las tomas nocturnas siguen siendo normales.',
      'Mantené la luz baja y pocas palabras para que siga siendo de noche.',
      'No hace falta mirar cuánto pasó desde la toma anterior.',
      'Si después se duerme, acostalo boca arriba en su cuna.',
    ],
    note: 'Si quieren cambiar las tomas nocturnas, conviene hablarlo antes con el pediatra.',
    log: 'feed',
  },
  {
    id: 'no-concilia',
    label: 'No logra conciliar el sueño',
    title: 'Volvé a lo que le resulta familiar',
    steps: [
      'Si lleva un rato intentando y se frustra, subí el nivel de ayuda: brazos, movimiento suave o pecho.',
      'Probá un relevo: que el otro adulto tome el turno si está disponible.',
      'Revisá el ambiente: oscuridad, temperatura, ruido.',
      'Esta noche no es un examen: mañana se puede volver a practicar.',
    ],
    log: 'settle',
  },
  {
    id: 'malestar',
    label: 'Parece tener algún malestar',
    title: 'Primero su salud: el programa queda en pausa',
    urgent: true,
    steps: [
      'Llamá al 911 si respira con dificultad, está azulado o gris, muy flojito, no reacciona o tiene una convulsión.',
      'Ante fiebre, vómitos, dolor o algo que no te cierra, llamá a la emergencia móvil o a tu mutualista.',
      'Dale todo el consuelo que necesite, incluido el pecho.',
      'Pausá el programa de sueño hasta que esté bien unos días.',
    ],
    note: 'Si sentís que algo está mal, confiá en tu instinto y consultá. Esta guía no diagnostica ni reemplaza al pediatra.',
    log: 'note',
  },
];
