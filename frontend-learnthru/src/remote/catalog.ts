export type Kind = 'quiz' | 'flashcards' | 'report'
export type GenerationKind = Kind
export type Output = { artifact_id?: string; title?: string; questions?: number; cards?: number; words?: number }
export type Generation = {id: string; outputs: Partial<Record<Kind,Output>>; scientific_validation?: string; created_at: string}
export type Source = {id: string; title: string; status?: string}
export type Notebook = {id: string; title: string; sources: Source[]; generations: Generation[]}
export type Collection = {id: string; name: string; notebooks: Notebook[]}
export type Catalog = {collections: Collection[]}
export type Material = {id: string; collection: Collection; notebook: Notebook; generation: Generation; kind: Kind; output: Output}
export const kindLabel: Record<Kind,string> = {quiz:'Quiz',flashcards:'Flashcards',report:'Resumo'}
export function materialsOf(collections: Collection[]): Material[] {
  return collections.flatMap(collection => collection.notebooks.flatMap(notebook => notebook.generations.flatMap(generation =>
    (['quiz','flashcards','report'] as const).flatMap(kind => {
      const output = generation.outputs[kind]
      return output ? [{id: `${collection.id}-${notebook.id}-${generation.id}-${kind}`, collection,notebook,generation,kind,output}] : []
    })
  )))
}
export function normalize(s: string) {return s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim()}
export function matches(q:string,...values:string[]) {return !normalize(q) || values.some(v=>normalize(v).includes(normalize(q)))}
export function isCatalog(value: unknown): value is Catalog {
  if (!value || typeof value !== 'object') return false
  const x = value as Catalog
  return Array.isArray(x.collections) && x.collections.every(c=> c && typeof c.id==='string' && typeof c.name==='string' &&
    Array.isArray(c.notebooks) && c.notebooks.every(n=>n && typeof n.id==='string' && typeof n.title==='string' &&
      Array.isArray(n.sources) && n.sources.every(s=>s && typeof s.id==='string' && typeof s.title==='string') &&
      Array.isArray(n.generations) && n.generations.every(g=>g && typeof g.id==='string' && g.outputs && typeof g.outputs==='object')))
}
