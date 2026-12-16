// Fixture local explicitamente fictícia. Não entra na build de distribuição.
import type {Catalog} from './catalog'
export const demoCatalog:Catalog={collections:[
  {id:'demo1',name:'Farmacologia II',notebooks:[{id:'n1',title:'Antimicrobianos',sources:[{id:'s1',title:'Material de demonstração.pdf',status:'ready'}],generations:[{id:'g1',outputs:{quiz:{questions:12},report:{words:235}},scientific_validation:'pending'}]}]},
  {id:'demo2',name:'Zoonoses',notebooks:[{id:'n2',title:'Toxoplasmose',sources:[],generations:[{id:'g2',outputs:{flashcards:{cards:18}},scientific_validation:'pending'}]}]},
  {id:'demo3',name:'Patologia',notebooks:[{id:'n3',title:'Inflamação',sources:[],generations:[]}]}
]}
