import { StudyAppState, StudyPreferences } from '../types/study';

export const DEFAULT_PROFILE_AVATAR = '';
export const DEMO_DATA_LABEL = 'Dados demonstrativos fictícios';

export const DEFAULT_PREFERENCES: StudyPreferences = {
  language: 'pt-BR',
  timezone: 'America/Sao_Paulo',
  notificationsEnabled: true,
  upcomingExamsAlerts: true,
  defaultReminderMinutes: 30,
  studyTextSize: 'md',
  defaultAgendaView: 'month',
};

export const INITIAL_STUDY_STATE: StudyAppState = {
  isDemoData: true,
  profile: {
    name: 'Júlia',
    role: 'Estudante',
    course: 'Medicina',
    semester: '',
    institution: '',
    email: '',
    avatar: DEFAULT_PROFILE_AVATAR,
    studyPeriod: 'Manhã',
    notificationsEnabled: true,
  },
  preferences: DEFAULT_PREFERENCES,
  subjects: [
    {
      id: 'sub-anat',
      code: 'ANAT',
      name: 'Anatomia Humana',
      unit: 'Módulo III',
      subtitle: 'Sistema Cardiovascular e Torácico',
      variant: 'strong',
      studiedHours: 5.5,
      archived: false,
      notebookCollectionId: 'nlm-col-anat',
      topics: [
        {
          id: 'top-anat-1',
          title: 'Vascularização coronariana e câmaras cardíacas',
          completed: true,
          notes: 'Ramos principais da artéria coronária esquerda e direita.',
          archived: false,
          notebookId: 'nlm-nb-anat-1',
          sources: [
            {
              id: 'src-anat-1a',
              topicId: 'top-anat-1',
              title: 'Atlas de Irrigação Coronariana (Cap. 4)',
              fileName: 'atlas-irrigacao-coronariana-cap4.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '2.4 MB',
              pageCount: 18,
              uploadedAt: '2026-12-14',
              driveFileId: 'drive-demo-anat-1a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: A artéria coronária esquerda nasce no seio aórtico esquerdo e divide-se em ramo interventricular anterior (descendente anterior) e ramo circunflexo, irrigando a maior parte do ventrículo esquerdo e os dois terços anteriores do septo interventricular.',
            },
            {
              id: 'src-anat-1b',
              topicId: 'top-anat-1',
              title: 'Roteiro Prático — Câmaras e Valvas Cardíacas',
              fileName: 'roteiro-camaras-valvas-cardiacas.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '1.1 MB',
              pageCount: 9,
              uploadedAt: '2026-12-15',
              driveFileId: 'drive-demo-anat-1b',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Identificação macroscópica do átrio direito (crista terminal, músculos pectíneos, óstio do seio coronário), ventrículo direito (trabécula septomarginal) e aparelho valvar mitral e tricúspide.',
            },
          ],
          generatedMaterials: [
            {
              id: 'tmat-anat-1-res',
              topicId: 'top-anat-1',
              kind: 'Resumo',
              title: 'Resumo: Territórios de Irrigação Coronariana',
              createdAt: '2026-12-15',
              sourceIds: ['src-anat-1a', 'src-anat-1b'],
              sourceTitles: [
                'Atlas de Irrigação Coronariana (Cap. 4)',
                'Roteiro Prático — Câmaras e Valvas Cardíacas',
              ],
              summaryBody: `# Territórios de Irrigação Coronariana

A vascularização do miocárdio origina-se diretamente dos seios aórticos direito e esquerdo, logo acima das válvulas semilunares da valva aórtica.

## Ramos arteriais principais

- **Artéria coronária esquerda (ACE):** divide-se em ramo interventricular anterior (descendente anterior) e ramo circunflexo.
- **Artéria descendente anterior (DA):** irriga a parede anterior do ventrículo esquerdo, o ápice e os **2/3 anteriores do septo interventricular**.
- **Artéria coronária direita (CD):** nutre o átrio direito, a maior parte do ventrículo direito e o nó sinoatrial na maioria dos indivíduos.
- **Seio coronário:** principal via de drenagem venosa do coração, desembocando no átrio direito.

## Correlação anatômica por território

| Vaso principal | Território predominante | Relação clínica |
| --- | --- | --- |
| Descendente anterior (DA) | Parede anterior do VE e septo anterior | Comprometimento extenso da função sistólica do VE |
| Circunflexa (CX) | Parede lateral do VE | Irrigação adicional por ramos marginais esquerdos |
| Coronária direita (CD) | Parede inferior e VD | Associação frequente com alterações de condução AV |`,
              summaryPoints: [
                'Artéria descendente anterior (DA): parede anterior do VE, ápice e 2/3 anteriores do septo interventricular.',
                'Artéria coronária direita (CD): átrio direito, maior parte do VD e nó sinoatrial em cerca de 60% dos casos.',
                'Seio coronário: principal via de drenagem venosa, desembocando diretamente no átrio direito.',
              ],
              notebookArtifactId: 'nlm-art-demo-1',
              isDemo: true,
            },
            {
              id: 'tmat-anat-1-q',
              topicId: 'top-anat-1',
              kind: 'Questões',
              title: 'Questões: Anatomia Coronariana e Valvar',
              createdAt: '2026-12-16',
              sourceIds: ['src-anat-1a'],
              sourceTitles: ['Atlas de Irrigação Coronariana (Cap. 4)'],
              questions: [
                {
                  id: 'q-anat-1',
                  prompt:
                    '(Demonstrativo fictício) Qual vaso drena a maior parte do sangue venoso do miocárdio diretamente para o átrio direito?',
                  options: [
                    'Veia ázigo',
                    'Seio coronário',
                    'Veia cava inferior',
                  ],
                  correctIndex: 1,
                  explanation:
                    'O seio coronário situa-se no sulco atrioventricular posterior e desemboca no átrio direito entre o óstio da veia cava inferior e o óstio atrioventricular direito.',
                },
                {
                  id: 'q-anat-2',
                  prompt:
                    '(Demonstrativo fictício) Qual estrutura anatômica conduz parte do ramo direito do fascículo atrioventricular no ventrículo direito?',
                  options: [
                    'Trabécula septomarginal (banda moderadora)',
                    'Crista terminal',
                    'Fossa oval',
                  ],
                  correctIndex: 0,
                  explanation:
                    'A trabécula septomarginal estende-se do septo interventricular até a base do músculo papilar anterior do ventrículo direito.',
                },
                {
                  id: 'q-anat-3',
                  prompt:
                    '(Demonstrativo fictício) Qual artéria irriga habitualmente os dois terços anteriores do septo interventricular?',
                  options: [
                    'Ramo circunflexo',
                    'Artéria interventricular anterior (descendente anterior)',
                    'Artéria marginal direita',
                  ],
                  correctIndex: 1,
                  explanation:
                    'O ramo interventricular anterior origina-se da artéria coronária esquerda e emite ramos perfurantes septais para os dois terços anteriores do septo.',
                },
              ],
              notebookArtifactId: 'nlm-art-demo-2',
              isDemo: true,
            },
            {
              id: 'tmat-anat-1-fc',
              topicId: 'top-anat-1',
              kind: 'Flashcards',
              title: 'Flashcards: Ramos Coronarianos',
              createdAt: '2026-12-16',
              sourceIds: ['src-anat-1a', 'src-anat-1b'],
              sourceTitles: [
                'Atlas de Irrigação Coronariana (Cap. 4)',
                'Roteiro Prático — Câmaras e Valvas Cardíacas',
              ],
              flashcards: [
                {
                  id: 'fc-anat-1',
                  front: 'O que define a dominância coronariana direita ou esquerda?',
                  back: 'A origem da artéria interventricular posterior (descendente posterior): na maioria dos indivíduos origina-se da coronária direita.',
                },
                {
                  id: 'fc-anat-2',
                  front: 'Quantas cúspides possui a valva atrioventricular esquerda (mitral)?',
                  back: 'Duas cúspides (anterior e posterior), ancoradas por cordas tendíneas aos músculos papilares anterior e posterior.',
                },
                {
                  id: 'fc-anat-3',
                  front: 'Onde se localizam os músculos pectíneos no coração?',
                  back: 'Na parede anterior e aurícula do átrio direito (anteriormente à crista terminal) e nas aurículas.',
                },
              ],
              notebookArtifactId: 'nlm-art-demo-3',
              isDemo: true,
            },
          ],
        },
        {
          id: 'top-anat-2',
          title: 'Mediastino e grandes vasos da base',
          completed: true,
          notes: 'Relações anatômicas do arco aórtico e veia cava superior.',
          archived: false,
          notebookId: 'nlm-nb-anat-2',
          sources: [
            {
              id: 'src-anat-2a',
              topicId: 'top-anat-2',
              title: 'Divisões do Mediastino e Trajeto do Nervo Frênico',
              fileName: 'mediastino-nervo-frenico.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '1.6 MB',
              pageCount: 14,
              uploadedAt: '2026-12-13',
              driveFileId: 'drive-demo-anat-2a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Limites entre mediastino superior e inferior pelo plano transverso do tórax (ângulo esternal ao disco intervertebral T4-T5).',
            },
          ],
          generatedMaterials: [
            {
              id: 'tmat-anat-2-res',
              topicId: 'top-anat-2',
              kind: 'Resumo',
              title: 'Resumo: Relações do Mediastino Superior',
              createdAt: '2026-12-14',
              sourceIds: ['src-anat-2a'],
              sourceTitles: ['Divisões do Mediastino e Trajeto do Nervo Frênico'],
              summaryBody: `# Divisões e Relações do Mediastino

O mediastino é o compartimento central da cavidade torácica situado entre os dois sacos pleurais.

## Limites anatômicos

- **Plano transverso do tórax:** liga o ângulo esternal (ângulo de Louis) ao disco intervertebral entre **T4 e T5**.
- **Mediastino superior:** abriga arco da aorta, tronco braquiocefálico, veia cava superior, traqueia e esôfago.
- **Mediastino inferior:** subdivide-se em anterior, médio (pericárdio e coração) e posterior.

## Trajeto nervoso comparativo

| Estrutura nervosa | Relação com o hilo pulmonar | Origem principal |
| --- | --- | --- |
| Nervo frênico | Passa **anteriormente** ao pedículo pulmonar | Plexo cervical (C3–C5) |
| Nervo vago | Passa **posteriormente** ao pedículo pulmonar | X par craniano |`,
              summaryPoints: [
                'Plano transverso do tórax: ângulo de Louis (T4-T5) separa mediastino superior do inferior.',
                'Nervo frênico passa anteriormente ao pedículo pulmonar; nervo vago passa posteriormente.',
              ],
              notebookArtifactId: 'nlm-art-demo-4',
              isDemo: true,
            },
          ],
        },
        {
          id: 'top-anat-3',
          title: 'Segmentação broncopulmonar e pleura',
          completed: false,
          notes: 'Comparar lobos pulmonares direito e esquerdo.',
          archived: false,
          notebookId: 'nlm-nb-anat-3',
          sources: [
            {
              id: 'src-anat-3a',
              topicId: 'top-anat-3',
              title: 'Segmentos Broncopulmonares e Recessos Pleurais',
              fileName: 'segmentacao-broncopulmonar-pleura.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '1.9 MB',
              pageCount: 16,
              uploadedAt: '2026-12-16',
              driveFileId: 'drive-demo-anat-3a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Pulmão direito com 3 lobos e 10 segmentos broncopulmonares; pulmão esquerdo com 2 lobos e incisura cardíaca.',
            },
          ],
          generatedMaterials: [],
        },
      ],
    },
    {
      id: 'sub-fisio',
      code: 'FISIO',
      name: 'Fisiologia Médica',
      unit: 'Módulo II',
      subtitle: 'Hemodinâmica e Regulação Renal',
      variant: 'medium',
      studiedHours: 4.2,
      archived: false,
      notebookCollectionId: 'nlm-col-fisio',
      topics: [
        {
          id: 'top-fisio-1',
          title: 'Ciclo cardíaco e curva pressão-volume',
          completed: true,
          notes: 'Fases da sístole ventricular e fechamento das valvas.',
          archived: false,
          notebookId: 'nlm-nb-fisio-1',
          sources: [
            {
              id: 'src-fisio-1a',
              topicId: 'top-fisio-1',
              title: 'Diagrama de Wiggers e Mecânica Ventricular',
              fileName: 'diagrama-wiggers-mecanica-ventricular.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '2.1 MB',
              pageCount: 12,
              uploadedAt: '2026-12-14',
              driveFileId: 'drive-demo-fisio-1a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Relação entre volume diastólico final (pré-carga), contratilidade e resistência vascular sistêmica (pós-carga) na alça pressão-volume.',
            },
          ],
          generatedMaterials: [
            {
              id: 'tmat-fisio-1-q',
              topicId: 'top-fisio-1',
              kind: 'Questões',
              title: 'Questões: Mecânica e Ciclo Cardíaco',
              createdAt: '2026-12-15',
              sourceIds: ['src-fisio-1a'],
              sourceTitles: ['Diagrama de Wiggers e Mecânica Ventricular'],
              questions: [
                {
                  id: 'q-fisio-1',
                  prompt:
                    '(Demonstrativo fictício) Durante a contração isovolumétrica ventricular, qual é o estado das valvas cardíacas?',
                  options: [
                    'Valvas atrioventriculares abertas e semilunares fechadas',
                    'Todas as valvas (atrioventriculares e semilunares) estão fechadas',
                    'Valvas atrioventriculares fechadas e semilunares abertas',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Na contração isovolumétrica a pressão ventricular sobe rapidamente entre o fechamento das valvas AV (B1) e a abertura das valvas semilunares, mantendo o volume constante.',
                },
                {
                  id: 'q-fisio-2',
                  prompt:
                    '(Demonstrativo fictício) Na alça pressão-volume do ventrículo esquerdo, um aumento isolado da pós-carga tende a provocar:',
                  options: [
                    'Aumento do volume sistólico final e redução do volume de ejeção',
                    'Redução da pressão ventricular sistólica máxima',
                    'Aumento imediato do volume de ejeção sem variação pressórica',
                  ],
                  correctIndex: 0,
                  explanation:
                    'Maior pós-carga exige maior pressão para abrir a valva aórtica, reduzindo a fração ejetada no mesmo estado contrátil e elevando o volume sistólico final.',
                },
              ],
              notebookArtifactId: 'nlm-art-demo-5b',
              isDemo: true,
            },
            {
              id: 'tmat-fisio-1-fc',
              topicId: 'top-fisio-1',
              kind: 'Flashcards',
              title: 'Flashcards: Fases do Ciclo Cardíaco',
              createdAt: '2026-12-15',
              sourceIds: ['src-fisio-1a'],
              sourceTitles: ['Diagrama de Wiggers e Mecânica Ventricular'],
              flashcards: [
                {
                  id: 'fc-fisio-1',
                  front: 'O que gera a primeira bulha cardíaca (B1)?',
                  back: 'O fechamento das valvas atrioventriculares (mitral e tricúspide) no início da contração isovolumétrica.',
                },
                {
                  id: 'fc-fisio-2',
                  front: 'O que representa a onda "v" no pulso venoso jugular?',
                  back: 'O enchimento atrial direito passivo durante a sístole ventricular enquanto a valva tricúspide permanece fechada.',
                },
              ],
              notebookArtifactId: 'nlm-art-demo-5',
              isDemo: true,
            },
          ],
        },
        {
          id: 'top-fisio-2',
          title: 'Filtração glomerular e depuração renal',
          completed: false,
          notes: 'Equação de Starling aplicada aos capilares glomerulares.',
          archived: false,
          notebookId: 'nlm-nb-fisio-2',
          sources: [
            {
              id: 'src-fisio-2a',
              topicId: 'top-fisio-2',
              title: 'Hemodinâmica Glomerular e Autorregulação',
              fileName: 'hemodinamica-glomerular.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '1.3 MB',
              pageCount: 11,
              uploadedAt: '2026-12-15',
              driveFileId: 'drive-demo-fisio-2a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Efeitos da constrição da arteríola aferente versus eferente sobre o fluxo plasmático renal e a taxa de filtração glomerular.',
            },
          ],
          generatedMaterials: [],
        },
        {
          id: 'top-fisio-3',
          title: 'Sistema renina-angiotensina-aldosterona',
          completed: false,
          notes: 'Controle da pressão arterial a médio e longo prazo.',
          archived: false,
          notebookId: 'nlm-nb-fisio-3',
          sources: [],
          generatedMaterials: [],
        },
      ],
    },
    {
      id: 'sub-farm',
      code: 'FARM',
      name: 'Farmacologia Clínica',
      unit: 'Módulo I',
      subtitle: 'Farmacocinética e Antimicrobianos',
      variant: 'soft',
      studiedHours: 3.8,
      archived: false,
      notebookCollectionId: 'nlm-col-farm',
      topics: [
        {
          id: 'top-farm-1',
          title: 'Biodisponibilidade, meia-vida e volume de distribuição',
          completed: true,
          notes: 'Diferença entre cinética de primeira ordem e ordem zero.',
          archived: false,
          notebookId: 'nlm-nb-farm-1',
          sources: [
            {
              id: 'src-farm-1a',
              topicId: 'top-farm-1',
              title: 'Parâmetros Farmacocinéticos Clínicos',
              fileName: 'parametros-farmacocineticos.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '1.5 MB',
              pageCount: 15,
              uploadedAt: '2026-12-12',
              driveFileId: 'drive-demo-farm-1a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Cálculo da dose de ataque a partir do volume de distribuição e manutenção baseada na depuração plasmática.',
            },
          ],
          generatedMaterials: [
            {
              id: 'tmat-farm-1-res',
              topicId: 'top-farm-1',
              kind: 'Resumo',
              title: 'Resumo: Meia-vida e Estado de Equilíbrio',
              createdAt: '2026-12-13',
              sourceIds: ['src-farm-1a'],
              sourceTitles: ['Parâmetros Farmacocinéticos Clínicos'],
              summaryBody: `# Meia-vida e Estado de Equilíbrio

Na farmacocinética clínica, compreender a relação entre volume de distribuição, depuração e meia-vida orienta o ajuste de doses de ataque e manutenção.

## Conceitos essenciais

- **Meia-vida (t1/2):** tempo necessário para que a concentração plasmática caia pela metade na cinética de primeira ordem.
- **Estado de equilíbrio (Steady State):** alcançado após cerca de **4 a 5 meias-vidas** de administração contínua.
- **Cinética de ordem zero:** ocorre saturação das vias enzimáticas de eliminação, com remoção em taxa constante por hora.

## Comparação prática

| Ordem cinética | Taxa de eliminação | Exemplos clássicos |
| --- | --- | --- |
| Primeira ordem | Proporcional à concentração plasmática | Maioria dos fármacos em dose terapêutica |
| Ordem zero | Constante, independente da concentração | Etanol, fenitoína em altas concentrações |`,
              summaryPoints: [
                'Meia-vida (t1/2) é diretamente proporcional ao Vd e inversamente proporcional ao clearance.',
                'Fármacos de ordem zero saturam enzimas de eliminação (ex.: etanol, fenitoína em doses altas).',
              ],
              notebookArtifactId: 'nlm-art-demo-6',
              isDemo: true,
            },
          ],
        },
        {
          id: 'top-farm-2',
          title: 'Betalactâmicos: mecanismos e espectro de ação',
          completed: true,
          notes: 'Inibição da síntese de peptideoglicano na parede celular.',
          archived: false,
          notebookId: 'nlm-nb-farm-2',
          sources: [],
          generatedMaterials: [],
        },
        {
          id: 'top-farm-3',
          title: 'Interações medicamentosas no citocromo P450',
          completed: false,
          notes: 'Principais indutores e inibidores enzimáticos hepáticos.',
          archived: false,
          notebookId: 'nlm-nb-farm-3',
          sources: [],
          generatedMaterials: [],
        },
      ],
    },
    {
      id: 'sub-patol',
      code: 'PATOL',
      name: 'Patologia Geral',
      unit: 'Módulo IV',
      subtitle: 'Inflamação Aguda e Adaptação Celular',
      variant: 'strong',
      studiedHours: 2.5,
      archived: false,
      notebookCollectionId: 'nlm-col-patol',
      topics: [
        {
          id: 'top-patol-1',
          title: 'Lesão celular reversível e mecanismos de necrose',
          completed: true,
          notes: 'Diferenças morfológicas entre apoptose e necrose de coagulação.',
          archived: false,
          notebookId: 'nlm-nb-patol-1',
          sources: [
            {
              id: 'src-patol-1a',
              topicId: 'top-patol-1',
              title: 'Adaptação Celular, Degenerações e Morte Celular',
              fileName: 'lesao-morte-celular.pdf',
              mimeType: 'application/pdf',
              sizeLabel: '2.0 MB',
              pageCount: 20,
              uploadedAt: '2026-12-12',
              driveFileId: 'drive-demo-patol-1a',
              isDemo: true,
              previewText:
                'Conteúdo demonstrativo fictício: Comparação entre tumefação celular reversível, picnose, cariorrexe e cariólise na necrose isquêmica.',
            },
          ],
          generatedMaterials: [],
        },
        {
          id: 'top-patol-2',
          title: 'Mediadores químicos da inflamação aguda',
          completed: false,
          notes: 'Papel da histamina, prostaglandinas e citocinas.',
          archived: false,
          notebookId: 'nlm-nb-patol-2',
          sources: [],
          generatedMaterials: [],
        },
      ],
    },
  ],
  materials: [
    {
      id: 'mat-2',
      subjectId: 'sub-anat',
      topicId: 'top-anat-3',
      title: 'Roteiro Prático — Peças do Sistema Respiratório',
      type: 'Lista',
      durationOrSize: '18 pontos',
      updatedAt: '2026-12-16',
      favorite: true,
      completed: false,
      description: 'Lista opcional de identificação para estudo em laboratório de anatomia.',
      contentSnippet:
        'Observe no hilo pulmonar direito a posição superior do brônquio principal e compare com a disposição arterial no pulmão esquerdo.',
      isDemo: true,
    },
    {
      id: 'mat-4',
      subjectId: 'sub-fisio',
      topicId: 'top-fisio-2',
      title: 'Referência de Videoaula: Fisiologia Tubular do Néfron',
      type: 'Vídeo',
      durationOrSize: '38 min',
      updatedAt: '2026-12-13',
      favorite: false,
      completed: false,
      description: 'Referência de aula sobre reabsorção proximal, alça de Henle e mecanismo de contracorrente.',
      contentSnippet:
        'Anotação pessoal: revisar transporte ativo de Na+, K+ e 2Cl- no segmento ascendente espesso.',
      isDemo: true,
    },
    {
      id: 'mat-5',
      subjectId: 'sub-farm',
      topicId: 'top-farm-2',
      title: 'Mapa Mental: Classes de Antimicrobianos',
      type: 'Mapa Mental',
      durationOrSize: '1 prancha',
      updatedAt: '2026-12-16',
      favorite: true,
      completed: true,
      description: 'Referência comparativa por sítio de ação: parede celular, ribossomos e DNA.',
      contentSnippet:
        'Penicilinas, cefalosporinas e carbapenêmicos atuam na parede celular; macrolídeos e aminoglicosídeos inibem a síntese proteica ribossomal.',
      isDemo: true,
    },
  ],
  tasks: [
    {
      id: 'tsk-1',
      subjectId: 'sub-anat',
      subjectCode: 'ANAT',
      title: 'Prática em laboratório — Peças do mediastino',
      description: 'Identificação de grandes vasos e relações anatômicas do tórax.',
      dateISO: '2026-12-17',
      endDateISO: '2026-12-17',
      time: '09:00',
      endTime: '10:30',
      allDay: false,
      durationMinutes: 90,
      materialLabel: 'Abrir fonte',
      status: 'done',
      category: 'Aula',
      type: 'Prática',
      timezone: 'America/Sao_Paulo',
      reminders: [
        { id: 'rem-cfg-1', minutesBefore: 30, method: 'notification' },
      ],
    },
    {
      id: 'tsk-2',
      subjectId: 'sub-fisio',
      subjectCode: 'FISIO',
      title: 'Sessão de estudo — Filtração glomerular',
      description: 'Leitura dirigida e resolução de casos sobre depuração renal.',
      dateISO: '2026-12-17',
      endDateISO: '2026-12-17',
      time: '14:30',
      endTime: '15:30',
      allDay: false,
      durationMinutes: 60,
      materialLabel: 'Estudar',
      status: 'pending',
      category: 'Sessão de estudo',
      type: 'Leitura',
      timezone: 'America/Sao_Paulo',
      reminders: [
        { id: 'rem-cfg-2', minutesBefore: 15, method: 'notification' },
      ],
    },
    {
      id: 'tsk-3',
      subjectId: 'sub-farm',
      subjectCode: 'FARM',
      title: 'Entrega de trabalho — Seminário de antimicrobianos',
      description: 'Apresentação comparativa dos mecanismos de resistência bacteriana.',
      dateISO: '2026-12-19',
      endDateISO: '2026-12-19',
      time: '10:00',
      endTime: '11:30',
      allDay: false,
      durationMinutes: 90,
      materialLabel: 'Estudar',
      status: 'pending',
      category: 'Trabalho',
      type: 'Questões',
      timezone: 'America/Sao_Paulo',
      reminders: [
        { id: 'rem-cfg-3', minutesBefore: 60, method: 'notification' },
        { id: 'rem-cfg-3b', minutesBefore: 1440, method: 'notification' },
      ],
    },
    {
      id: 'tsk-4',
      subjectId: '',
      subjectCode: 'Pessoal',
      title: 'Organização semanal e descanso',
      description: 'Compromisso pessoal fora da carga acadêmica.',
      dateISO: '2026-12-20',
      endDateISO: '2026-12-20',
      time: '00:00',
      endTime: '23:59',
      allDay: true,
      durationMinutes: 60,
      materialLabel: 'Agenda',
      status: 'pending',
      category: 'Compromisso pessoal',
      type: 'Aula',
      timezone: 'America/Sao_Paulo',
      reminders: [],
    },
    {
      id: 'tsk-5',
      subjectId: 'sub-patol',
      subjectCode: 'PATOL',
      title: 'Prova modular — Inflamação aguda e crônica',
      description: 'Avaliação teórica presencial do Módulo IV.',
      dateISO: '2026-12-29',
      endDateISO: '2026-12-29',
      time: '09:00',
      endTime: '11:00',
      allDay: false,
      durationMinutes: 120,
      materialLabel: 'Estudar',
      status: 'pending',
      category: 'Prova',
      type: 'Questões',
      timezone: 'America/Sao_Paulo',
      reminders: [
        { id: 'rem-cfg-5a', minutesBefore: 1440, method: 'notification' },
        { id: 'rem-cfg-5b', minutesBefore: 60, method: 'notification' },
      ],
    },
  ],
  reminders: [],
  sessions: [
    {
      id: 'ses-demo-1',
      subjectId: 'sub-anat',
      topicId: 'top-anat-1',
      materialIds: ['tmat-anat-1-q'],
      quizTitle: 'Simulado demonstrativo — Vascularização coronariana',
      modality: 'Questões',
      dateISO: '2026-12-06',
      minutes: 18,
      totalQuestions: 5,
      correctAnswers: 4,
      wrongAnswers: 1,
      firstAttemptQuestions: 5,
      firstAttemptCorrect: 4,
      repeatedQuestions: 0,
      repeatedCorrect: 0,
      accuracy: 80,
      isDemo: true,
    },
    {
      id: 'ses-demo-2',
      subjectId: 'sub-fisio',
      topicId: 'top-fisio-1',
      materialIds: ['tmat-fisio-1-q'],
      quizTitle: 'Simulado demonstrativo — Mecânica e ciclo cardíaco',
      modality: 'Questões',
      dateISO: '2026-12-09',
      minutes: 22,
      totalQuestions: 6,
      correctAnswers: 4,
      wrongAnswers: 2,
      firstAttemptQuestions: 6,
      firstAttemptCorrect: 4,
      repeatedQuestions: 0,
      repeatedCorrect: 0,
      accuracy: 67,
      isDemo: true,
    },
    {
      id: 'ses-demo-3',
      subjectId: 'sub-farm',
      topicId: 'top-farm-1',
      quizTitle: 'Simulado demonstrativo — Farmacocinética clínica',
      modality: 'Questões',
      dateISO: '2026-12-12',
      minutes: 20,
      totalQuestions: 5,
      correctAnswers: 4,
      wrongAnswers: 1,
      firstAttemptQuestions: 5,
      firstAttemptCorrect: 4,
      repeatedQuestions: 0,
      repeatedCorrect: 0,
      accuracy: 80,
      isDemo: true,
    },
    {
      id: 'ses-demo-4',
      subjectId: 'sub-patol',
      topicId: 'top-patol-1',
      quizTitle: 'Simulado demonstrativo — Lesão celular e necrose',
      modality: 'Questões',
      dateISO: '2026-12-14',
      minutes: 16,
      totalQuestions: 4,
      correctAnswers: 3,
      wrongAnswers: 1,
      firstAttemptQuestions: 4,
      firstAttemptCorrect: 3,
      repeatedQuestions: 0,
      repeatedCorrect: 0,
      accuracy: 75,
      isDemo: true,
    },
    {
      id: 'ses-demo-5',
      subjectId: 'sub-anat',
      topicId: 'top-anat-1',
      materialIds: ['tmat-anat-1-q'],
      quizTitle: 'Simulado demonstrativo — Retomada coronariana',
      modality: 'Questões',
      dateISO: '2026-12-16',
      minutes: 15,
      totalQuestions: 4,
      correctAnswers: 4,
      wrongAnswers: 0,
      firstAttemptQuestions: 2,
      firstAttemptCorrect: 2,
      repeatedQuestions: 2,
      repeatedCorrect: 2,
      accuracy: 100,
      isDemo: true,
    },
    {
      id: 'ses-demo-6',
      subjectId: 'sub-fisio',
      topicId: 'top-fisio-2',
      quizTitle: 'Simulado demonstrativo — Filtração glomerular',
      modality: 'Questões',
      dateISO: '2026-12-17',
      minutes: 19,
      totalQuestions: 5,
      correctAnswers: 4,
      wrongAnswers: 1,
      firstAttemptQuestions: 3,
      firstAttemptCorrect: 2,
      repeatedQuestions: 2,
      repeatedCorrect: 2,
      accuracy: 80,
      isDemo: true,
    },
    {
      id: 'ses-demo-fc-1',
      subjectId: 'sub-anat',
      topicId: 'top-anat-1',
      materialIds: ['tmat-anat-1-fc'],
      modality: 'Flashcards',
      dateISO: '2026-12-15',
      minutes: 12,
      cardsReviewed: 9,
      selfAssessedKnown: 7,
      selfAssessedReview: 2,
      isDemo: true,
    },
    {
      id: 'ses-demo-fc-2',
      subjectId: 'sub-fisio',
      topicId: 'top-fisio-1',
      materialIds: ['tmat-fisio-1-fc'],
      modality: 'Flashcards',
      dateISO: '2026-12-16',
      minutes: 14,
      cardsReviewed: 8,
      selfAssessedKnown: 5,
      selfAssessedReview: 3,
      isDemo: true,
    },
  ],
  questionAttempts: [
    // ses-demo-1 (ANAT - top-anat-1, 2026-12-06, 4/5)
    { id: 'qa-d1', sessionId: 'ses-demo-1', questionId: 'q-anat-1', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-06', answeredAtISO: '2026-12-06T10:02:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d2', sessionId: 'ses-demo-1', questionId: 'q-anat-2', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-06', answeredAtISO: '2026-12-06T10:05:00Z', isCorrect: false, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d3', sessionId: 'ses-demo-1', questionId: 'q-anat-3', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-06', answeredAtISO: '2026-12-06T10:08:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d4', sessionId: 'ses-demo-1', questionId: 'q-anat-d4', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-06', answeredAtISO: '2026-12-06T10:12:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d5', sessionId: 'ses-demo-1', questionId: 'q-anat-d5', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-06', answeredAtISO: '2026-12-06T10:15:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },

    // ses-demo-2 (FISIO - top-fisio-1, 2026-12-09, 4/6)
    { id: 'qa-d6', sessionId: 'ses-demo-2', questionId: 'q-fisio-1', subjectId: 'sub-fisio', topicId: 'top-fisio-1', materialId: 'tmat-fisio-1-q', dateISO: '2026-12-09', answeredAtISO: '2026-12-09T14:03:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d7', sessionId: 'ses-demo-2', questionId: 'q-fisio-2', subjectId: 'sub-fisio', topicId: 'top-fisio-1', materialId: 'tmat-fisio-1-q', dateISO: '2026-12-09', answeredAtISO: '2026-12-09T14:07:00Z', isCorrect: false, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d8', sessionId: 'ses-demo-2', questionId: 'q-fisio-d3', subjectId: 'sub-fisio', topicId: 'top-fisio-1', materialId: 'tmat-fisio-1-q', dateISO: '2026-12-09', answeredAtISO: '2026-12-09T14:11:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d9', sessionId: 'ses-demo-2', questionId: 'q-fisio-d4', subjectId: 'sub-fisio', topicId: 'top-fisio-1', materialId: 'tmat-fisio-1-q', dateISO: '2026-12-09', answeredAtISO: '2026-12-09T14:15:00Z', isCorrect: false, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d10', sessionId: 'ses-demo-2', questionId: 'q-fisio-d5', subjectId: 'sub-fisio', topicId: 'top-fisio-1', materialId: 'tmat-fisio-1-q', dateISO: '2026-12-09', answeredAtISO: '2026-12-09T14:18:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d11', sessionId: 'ses-demo-2', questionId: 'q-fisio-d6', subjectId: 'sub-fisio', topicId: 'top-fisio-1', materialId: 'tmat-fisio-1-q', dateISO: '2026-12-09', answeredAtISO: '2026-12-09T14:21:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },

    // ses-demo-3 (FARM - top-farm-1, 2026-12-12, 4/5)
    { id: 'qa-d12', sessionId: 'ses-demo-3', questionId: 'q-farm-d1', subjectId: 'sub-farm', topicId: 'top-farm-1', dateISO: '2026-12-12', answeredAtISO: '2026-12-12T16:04:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d13', sessionId: 'ses-demo-3', questionId: 'q-farm-d2', subjectId: 'sub-farm', topicId: 'top-farm-1', dateISO: '2026-12-12', answeredAtISO: '2026-12-12T16:08:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d14', sessionId: 'ses-demo-3', questionId: 'q-farm-d3', subjectId: 'sub-farm', topicId: 'top-farm-1', dateISO: '2026-12-12', answeredAtISO: '2026-12-12T16:12:00Z', isCorrect: false, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d15', sessionId: 'ses-demo-3', questionId: 'q-farm-d4', subjectId: 'sub-farm', topicId: 'top-farm-1', dateISO: '2026-12-12', answeredAtISO: '2026-12-12T16:16:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d16', sessionId: 'ses-demo-3', questionId: 'q-farm-d5', subjectId: 'sub-farm', topicId: 'top-farm-1', dateISO: '2026-12-12', answeredAtISO: '2026-12-12T16:19:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },

    // ses-demo-4 (PATOL - top-patol-1, 2026-12-14, 3/4)
    { id: 'qa-d17', sessionId: 'ses-demo-4', questionId: 'q-patol-d1', subjectId: 'sub-patol', topicId: 'top-patol-1', dateISO: '2026-12-14', answeredAtISO: '2026-12-14T11:03:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d18', sessionId: 'ses-demo-4', questionId: 'q-patol-d2', subjectId: 'sub-patol', topicId: 'top-patol-1', dateISO: '2026-12-14', answeredAtISO: '2026-12-14T11:07:00Z', isCorrect: false, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d19', sessionId: 'ses-demo-4', questionId: 'q-patol-d3', subjectId: 'sub-patol', topicId: 'top-patol-1', dateISO: '2026-12-14', answeredAtISO: '2026-12-14T11:11:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d20', sessionId: 'ses-demo-4', questionId: 'q-patol-d4', subjectId: 'sub-patol', topicId: 'top-patol-1', dateISO: '2026-12-14', answeredAtISO: '2026-12-14T11:15:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },

    // ses-demo-5 (ANAT - top-anat-1, 2026-12-16, 4/4: 2 novas + 2 repetidas)
    { id: 'qa-d21', sessionId: 'ses-demo-5', questionId: 'q-anat-d6', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-16', answeredAtISO: '2026-12-16T09:04:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d22', sessionId: 'ses-demo-5', questionId: 'q-anat-d7', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-16', answeredAtISO: '2026-12-16T09:08:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d23', sessionId: 'ses-demo-5', questionId: 'q-anat-2', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-16', answeredAtISO: '2026-12-16T09:11:00Z', isCorrect: true, isFirstAttempt: false, attemptNumber: 2, isDemo: true },
    { id: 'qa-d24', sessionId: 'ses-demo-5', questionId: 'q-anat-3', subjectId: 'sub-anat', topicId: 'top-anat-1', materialId: 'tmat-anat-1-q', dateISO: '2026-12-16', answeredAtISO: '2026-12-16T09:14:00Z', isCorrect: true, isFirstAttempt: false, attemptNumber: 2, isDemo: true },

    // ses-demo-6 (FISIO - top-fisio-2, 2026-12-17, 4/5: 3 novas + 2 repetidas de top-fisio-1/2)
    { id: 'qa-d25', sessionId: 'ses-demo-6', questionId: 'q-fisio-r1', subjectId: 'sub-fisio', topicId: 'top-fisio-2', dateISO: '2026-12-17', answeredAtISO: '2026-12-17T08:33:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d26', sessionId: 'ses-demo-6', questionId: 'q-fisio-r2', subjectId: 'sub-fisio', topicId: 'top-fisio-2', dateISO: '2026-12-17', answeredAtISO: '2026-12-17T08:37:00Z', isCorrect: false, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d27', sessionId: 'ses-demo-6', questionId: 'q-fisio-r3', subjectId: 'sub-fisio', topicId: 'top-fisio-2', dateISO: '2026-12-17', answeredAtISO: '2026-12-17T08:41:00Z', isCorrect: true, isFirstAttempt: true, attemptNumber: 1, isDemo: true },
    { id: 'qa-d28', sessionId: 'ses-demo-6', questionId: 'q-fisio-2', subjectId: 'sub-fisio', topicId: 'top-fisio-2', dateISO: '2026-12-17', answeredAtISO: '2026-12-17T08:45:00Z', isCorrect: true, isFirstAttempt: false, attemptNumber: 2, isDemo: true },
    { id: 'qa-d29', sessionId: 'ses-demo-6', questionId: 'q-fisio-d4', subjectId: 'sub-fisio', topicId: 'top-fisio-2', dateISO: '2026-12-17', answeredAtISO: '2026-12-17T08:48:00Z', isCorrect: true, isFirstAttempt: false, attemptNumber: 2, isDemo: true },
  ],
};
