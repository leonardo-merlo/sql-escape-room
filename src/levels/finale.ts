// CONTÉM O FINAL DA HISTÓRIA. Se você ainda vai jogar, não leia este arquivo.
import type { ConfrontationRound } from "./types";

export const confrontationIntro =
  "Renato, pelo interfone: “Você acabou de chegar aqui. Vai acreditar em quem?” Responda a cada desculpa dele com a prova certa.";

export const confrontation: ConfrontationRound[] = [
  {
    claim: "“Os seis pagamentos saíram com o login da Marta. O login é dela. Acabou.”",
    options: [
      {
        text: "O total pago à Vertice foi de 186 mil reais.",
        correct: false,
        reply: "“Eu sei quanto foi. E daí?” O valor mostra o tamanho do desvio, não quem usou o login.",
      },
      {
        text: "Em três desses dias ela faltou, e os seis saíram da estação E-07, na Auditoria.",
        correct: true,
        reply: "Silêncio. “…Qualquer um pode ter usado a senha dela.” Ele acabou de admitir que não foi ela.",
      },
      {
        text: "A Marta nunca saiu do prédio na noite de 23 de outubro.",
        correct: false,
        reply: "“Então ela estava aí dentro, mexendo no que não devia.” Isso não responde sobre os pagamentos.",
      },
    ],
  },
  {
    claim: "“A sala da Auditoria é de uso comum. O Bruno, o Otavio, a Helena: todos fazem plantão lá.”",
    options: [
      {
        text: "Você pediu a auditoria externa e depois desistiu.",
        correct: false,
        reply: "“Não fui eu quem pediu.” É verdade: quem pediu foi o Otavio. Você perdeu força.",
      },
      {
        text: "O cadastro do Davi veio de um ramal do 3º andar.",
        correct: false,
        reply: "“Tem dez ramais naquele andar.” A prova aponta para o andar, mas ele perguntou da pessoa.",
      },
      {
        text: "Cada um deles estava em alguns dos dias. Só você estava de plantão nos seis.",
        correct: true,
        reply: "“Coincidência”, ele diz. A voz já não está calma.",
      },
    ],
  },
  {
    claim: "“Eu só investiguei. Escrevi o relatório com o que encontrei. E naquela noite fui para casa às 20h55.”",
    options: [
      {
        text: "Você voltou da garagem às 21h30. E o seu relatório é de 2 de setembro: cita pagamentos que ainda não tinham acontecido.",
        correct: true,
        reply: "Nenhuma resposta. Só a respiração dele no interfone.",
      },
      {
        text: "A Gráfica Sol nunca foi paga pelos cartões da Vertice.",
        correct: false,
        reply: "“Então cobre da Vertice.” Isso não desmente nem o relatório nem o horário.",
      },
      {
        text: "O diretor não assinou o gasto do estoque.",
        correct: false,
        reply: "“Fale com o diretor.” Ele falou de um horário e de um relatório. Responda a isso.",
      },
    ],
  },
];

export const endingTitle = "São 5h40, e a porta da garagem está aberta";

export const endingParagraphs = [
  "Dois carros da polícia, sem sirene. O Renato passa por você sem levantar os olhos. No banco de trás de um dos carros, a pasta com o relatório que ele escreveu cedo demais.",
  "O Otavio chega de pijama por baixo do casaco e pede desculpas à Marta três vezes. O Jorge traz café para todo mundo.",
  "“Ele achou que contratar alguém que não sabia SQL era seguro”, diz a Marta. “Que você ia buscar os papéis e entregar para ele sem entender nada.” Ela te devolve o caderno. “Fique com ele. Agora está completo.”",
  "Na última página, uma linha nova: “Quem sabe perguntar não precisa acreditar em ninguém. É só conferir.”",
];
