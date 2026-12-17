// Fixture local explicitamente fictícia. Não entra na build de distribuição.
import type {Catalog} from './catalog'
export const demoCatalog:Catalog={collections:[
  {id:'demo1',name:'Farmacologia II',notebooks:[{id:'n1',title:'Antimicrobianos',sources:[{id:'s1',title:'Material de demonstração.pdf',status:'ready'}],generations:[{id:'g1',outputs:{quiz:{questions:12},report:{words:235}},scientific_validation:'pending',created_at:new Date().toISOString()}]}]},
  {id:'demo2',name:'Zoonoses',notebooks:[{id:'n2',title:'Toxoplasmose',sources:[],generations:[{id:'g2',outputs:{flashcards:{cards:18}},scientific_validation:'pending',created_at:new Date().toISOString()}]}]},
  {id:'demo3',name:'Patologia',notebooks:[{id:'n3',title:'Inflamação',sources:[],generations:[]}]}]
}


// Only used by the explicit local DEV fixture; no personal data.
export const demoContent={
 quiz:{questions:[
 {type:'multiple_choice',question:'Qual destes é um número par?',answerOptions:[{text:'Dois',isCorrect:true,rationale:'Dois é divisível por dois.'},{text:'Três',isCorrect:false,rationale:'Três é ímpar.'}]},
 {type:'multiple_choice',question:'Qual objeto é usado para escrever?',answerOptions:[{text:'Lápis',isCorrect:true,rationale:'Um lápis é um instrumento de escrita.'},{text:'Prato',isCorrect:false,rationale:'Um prato é usado para servir alimentos.'}]}
 ]},
 flashcards:{cards:[{front:'Quanto é 2 + 2?',back:'4'},{front:'Qual é a primeira letra do alfabeto?',back:'A'}]},
 report:'Resumo fictício utilizado exclusivamente na demonstração local.'
}