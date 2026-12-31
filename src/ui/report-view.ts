import { type ConceptReport, type GameReport, GOOD_SCORE } from "../game/progress";
import { element } from "./dom";

function meter(kind: "learning" | "reviewing", value: number | null, emptyLabel: string): HTMLElement {
  const cell = element("td", `meter is-${kind}`);
  if (value === null) {
    cell.append(element("span", "meter-empty", emptyLabel));
    return cell;
  }
  const fill = element("span", "meter-fill");
  fill.style.width = `${value}%`;
  cell.append(element("span", "meter-track", fill), element("span", "meter-value", String(value)));
  return cell;
}

function describeTrend({ learning, reviewing }: ConceptReport): string {
  if (learning === null || reviewing === null) return "";
  if (reviewing >= learning + 5) return " Você melhorou da primeira vez para as seguintes.";
  if (reviewing <= learning - 5) return " Foi melhor quando aprendeu do que quando voltou a usar: vale treinar de novo.";
  return "";
}

function fact(value: string, label: string): HTMLElement {
  return element("li", "", element("strong", "", value), element("span", "", label));
}

/** The same report appears in the notebook during the game and on the last screen. */
export function renderReport(report: GameReport): HTMLElement {
  const root = element("div", "report");
  if (report.completed === 0) {
    root.append(element("p", "", "Seus números aparecem aqui depois da primeira missão concluída."));
    return root;
  }
  root.append(
    element(
      "ul",
      "report-facts",
      fact(String(report.score), "nota geral, de 0 a 100"),
      fact(`${report.completed} de ${report.total}`, "missões concluídas"),
      fact(String(report.firstTry), "de primeira, sem erro nem dica"),
      fact(String(report.queries), "consultas até acertar"),
      fact(String(report.hints), "dicas usadas"),
      fact(`${report.minutes} min`, "de investigação"),
    ),
  );
  if (report.toReview.length > 0) {
    const list = element("ol", "report-review");
    for (const concept of report.toReview) {
      list.append(
        element(
          "li",
          "",
          element("strong", "", `${concept.label} (${concept.overall})`),
          `.${describeTrend(concept)} Treino: ${concept.tip} No jogo: ${concept.floor}.`,
        ),
      );
    }
    root.append(element("h4", "", "O que melhorar primeiro"), list);
  } else {
    root.append(element("h4", "", "O que melhorar primeiro"), element("p", "", `Nada abaixo de ${GOOD_SCORE} até aqui. Refaça um andar sem abrir o caderno para testar a memória.`));
  }
  if (report.strengths.length > 0) {
    root.append(
      element("h4", "", "Onde você está mais firme"),
      element("p", "", report.strengths.map((concept) => `${concept.label} (${concept.overall})`).join(", ")),
    );
  }
  if (report.spokenTotal > 0) {
    root.append(
      element("h4", "", "Explicando em voz alta"),
      element("p", "", `Você achou que explicou bem ${report.spokenWell} de ${report.spokenTotal} perguntas.`),
    );
  }
  const emptyLabel = report.completed === report.total ? "só apareceu uma vez" : "ainda não";
  const body = element("tbody");
  for (const concept of report.concepts) {
    body.append(
      element("tr", "", element("th", "", concept.label), meter("learning", concept.learning, emptyLabel), meter("reviewing", concept.reviewing, emptyLabel)),
    );
  }
  const head = element("tr", "", element("th", "", "Assunto"), element("th", "", "Aprendendo"), element("th", "", "Usando de novo"));
  root.append(
    element("h4", "", "Assunto por assunto"),
    element("table", "report-table", element("thead", "", head), body),
    element("p", "report-note", "Cada missão começa em 100. Dica tira 12, resposta incompleta tira 8 e erro de escrita tira 4. Testes pesam o dobro."),
  );
  return root;
}
