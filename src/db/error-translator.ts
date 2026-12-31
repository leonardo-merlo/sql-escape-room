import type { Level } from "../levels/types";

const KEYWORDS = [
  "SELECT", "FROM", "WHERE", "ORDER", "GROUP", "HAVING", "LIMIT", "JOIN", "LEFT", "DESC", "WITH", "CASE", "WHEN",
  "THEN", "ELSE", "OVER", "PARTITION", "UPDATE", "INSERT", "INTO", "VALUES", "BEGIN", "COMMIT", "CONFLICT", "NOTHING",
  "CREATE", "INDEX", "DISTINCT",
];
const FUNCTIONS = ["COUNT", "SUM", "AVG", "MIN", "MAX", "COALESCE", "ROW_NUMBER", "RANK", "DENSE_RANK", "LAG", "LEAD", "ROUND"];
const CLAUSE_ORDER = ["SELECT", "FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY", "LIMIT"];
const CURLY_QUOTES = /[‘’“”]/;
const CURLY_QUOTES_MESSAGE = "Essas aspas são curvas. Use a aspa simples reta: '";

/** Counts the typing mistakes between two words; two swapped neighbours count as one. */
function editDistance(first: string, second: string): number {
  const table = Array.from({ length: first.length + 1 }, (_, row) =>
    Array.from({ length: second.length + 1 }, (_, column) => (row === 0 ? column : column === 0 ? row : 0)),
  );
  const at = (row: number, column: number): number => table[row]?.[column] ?? 0;
  for (let row = 1; row <= first.length; row++) {
    for (let column = 1; column <= second.length; column++) {
      const cost = first[row - 1] === second[column - 1] ? 0 : 1;
      let best = Math.min(at(row - 1, column) + 1, at(row, column - 1) + 1, at(row - 1, column - 1) + cost);
      if (row > 1 && column > 1 && first[row - 1] === second[column - 2] && first[row - 2] === second[column - 1]) {
        best = Math.min(best, at(row - 2, column - 2) + 1);
      }
      const line = table[row];
      if (line) line[column] = best;
    }
  }
  return at(first.length, second.length);
}

function closest(word: string, options: readonly string[]): string | null {
  const allowed = word.length <= 5 ? 1 : 2;
  const ranked = options
    .map((option) => ({ option, distance: editDistance(word.toLowerCase(), option.toLowerCase()) }))
    .sort((left, right) => left.distance - right.distance);
  const best = ranked[0];
  return best && best.distance <= allowed ? best.option : null;
}

export function withoutStrings(sql: string): string {
  return sql.replace(/--.*$/gm, " ").replace(/'[^']*'/g, " ");
}

function columnNames(level: Level): string[] {
  return [...new Set(level.tables.flatMap((table) => table.columns.map((column) => column.name)))];
}

function findMistypedKeyword(sql: string, level: Level): string | null {
  const known = [...level.tables.map((table) => table.name), ...columnNames(level)];
  // Names the player invented with AS are not typing mistakes.
  const words = withoutStrings(sql).replace(/\bAS\s+[\p{L}_]+/giu, " ").match(/[\p{L}_]+/gu) ?? [];
  for (const word of words) {
    const upper = word.toUpperCase();
    if (word.length < 4 || KEYWORDS.includes(upper) || FUNCTIONS.includes(upper)) continue;
    if (known.includes(word.toLowerCase())) continue;
    const keyword = closest(word, KEYWORDS);
    if (keyword) return `Você escreveu ${word}. Não seria ${keyword}?`;
  }
  return null;
}

function findWrongClauseOrder(sql: string): string | null {
  const text = withoutStrings(sql).toUpperCase().replace(/\s+/g, " ").replace(/OVER ?\([^)]*\)/g, " ");
  // With parentheses there may be a query inside another, and the order of the whole text says nothing.
  if (/\(\s*SELECT/.test(text)) return null;
  const found = CLAUSE_ORDER.map((clause) => ({ clause, at: text.search(new RegExp(`\\b${clause}\\b`)) })).filter(
    (entry) => entry.at >= 0,
  );
  for (let index = 1; index < found.length; index++) {
    const before = found[index - 1];
    const after = found[index];
    if (before && after && after.at < before.at) {
      return `As partes estão fora de ordem: ${before.clause} vem antes de ${after.clause}. A sequência é ${CLAUSE_ORDER.join(", ")}.`;
    }
  }
  return null;
}

function findEarlySemicolon(sql: string): string | null {
  const rest = /;\s*([\p{L}]+)/u.exec(withoutStrings(sql))?.[1]?.toUpperCase();
  if (!rest || !/^(WHERE|ORDER|GROUP|HAVING|LIMIT|FROM|JOIN|LEFT|INNER|ON|AND|OR|SET|VALUES)$/.test(rest)) return null;
  return `O ponto e vírgula (;) encerrou a consulta antes do ${rest}. Ele funciona como ponto final: tire esse do meio e deixe só um, no fim de tudo.`;
}

function explainSyntax(message: string, sql: string, level: Level): string {
  const text = withoutStrings(sql);
  if (CURLY_QUOTES.test(sql)) return CURLY_QUOTES_MESSAGE;
  const semicolon = findEarlySemicolon(sql);
  if (semicolon) return semicolon;
  if (message.includes("multiple commands")) {
    return "Rode uma consulta por vez. Deixe só um comando na tela, com no máximo um ponto e vírgula no fim.";
  }
  if (message.includes("unterminated quoted")) {
    return "Uma aspa foi aberta e não foi fechada. Todo texto precisa de uma aspa no começo e outra no fim: 'assim'.";
  }
  if (message.includes("must have an alias")) return "A consulta entre parênteses no FROM precisa de um apelido. Escreva um nome logo depois do parêntese.";
  if (message.includes("subquery has too many columns")) return "A consulta de dentro devolveu colunas demais. Para comparar, ela precisa devolver uma coluna só.";
  const near = /at or near "([^"]*)"/.exec(message)?.[1];
  if (near && /^(UPDATE|INSERT|DELETE|CREATE|BEGIN|COMMIT|ROLLBACK)$/i.test(near) && !withoutStrings(sql).trim().startsWith(near)) {
    return `Falta um ponto e vírgula antes do ${near.toUpperCase()}. Quando há vários comandos, cada um termina com o seu.`;
  }
  const mistyped = findMistypedKeyword(sql, level);
  if (mistyped) return `Erro de escrita. ${mistyped}`;
  const wrongOrder = findWrongClauseOrder(sql);
  if (wrongOrder) return wrongOrder;
  if (/\bORDER\b(?!\s+BY\b)/i.test(text)) return "Depois de ORDER vem BY: são duas palavras, ORDER BY.";
  if (/\bGROUP\b(?!\s+BY\b)/i.test(text)) return "Depois de GROUP vem BY: são duas palavras, GROUP BY.";
  if (/\bCASE\b/i.test(text) && !/\bEND\b/i.test(text)) return "Todo CASE termina com END. Falta fechar o seu.";
  if (/\bJOIN\b/i.test(text) && !/\b(ON|USING)\b/i.test(text)) return "O JOIN precisa do ON, que diz quais colunas ligam uma tabela à outra.";
  const opened = (text.match(/\(/g) ?? []).length;
  const closed = (text.match(/\)/g) ?? []).length;
  if (opened !== closed) return opened > closed ? "Falta fechar um parêntese." : "Tem um parêntese fechado a mais.";
  if (message.includes("no tables specified")) return "Faltou dizer de qual tabela. Depois das colunas vem FROM e o nome da tabela.";
  if (message.includes("end of input")) return "A consulta acabou antes da hora. Falta alguma coisa no final.";
  if (near === ";") return "A consulta acabou antes da hora. Falta alguma coisa antes do ponto e vírgula.";
  return near
    ? `Erro de escrita perto de “${near}”. Olhe essa palavra e a que vem antes dela: pode faltar uma palavra, uma vírgula ou uma aspa.`
    : "Erro de escrita na consulta. Compare com o exemplo do caderno.";
}

function explainMissingColumn(message: string, sql: string, level: Level): string {
  if (CURLY_QUOTES.test(sql)) return CURLY_QUOTES_MESSAGE;
  const full = /column "?([^"]+?)"? (?:of relation "[^"]+" )?does not exist/.exec(message)?.[1] ?? "";
  const name = full.split(".").pop() ?? "";
  const safeName = name.replace(/[^\p{L}\p{N}_ ]/gu, ".");
  const names = columnNames(level);
  const owners = level.tables.filter((table) => table.columns.some((column) => column.name === name));
  const firstOwner = owners[0];
  if (firstOwner) {
    return full.includes(".")
      ? `A tabela “${full.split(".")[0] ?? ""}” não tem a coluna ${name}. Ela existe em: ${owners.map((table) => table.name).join(", ")}.`
      : `A coluna ${name} existe, mas na tabela ${firstOwner.name}, que não está nesta consulta. Traga essa tabela com um JOIN, ou use uma coluna da tabela atual.`;
  }
  if (new RegExp(`\\bAS\\s+"?${safeName}\\b`, "iu").test(sql)) {
    return `“${name}” é um apelido criado no SELECT, e o WHERE e o HAVING rodam antes dele existir. Repita a conta no lugar do apelido, ou use uma consulta dentro da outra.`;
  }
  const texts = level.tables.flatMap((table) => table.rows.flatMap((row) => Object.values(row)));
  const afterOperator = new RegExp(`(=|<|>|\\blike|\\bin\\s*\\(|\\bthen|\\belse)\\s*"?${safeName}"?`, "iu").test(sql);
  if (texts.some((text) => text === name || text === name.toLowerCase()) || (afterOperator && !closest(name, names))) {
    return `O banco achou que ${name} fosse uma coluna. Se é um texto, coloque entre aspas simples: '${name}'.`;
  }
  const suggestion = closest(name, names);
  return suggestion
    ? `A coluna “${name}” não existe. Você quis dizer ${suggestion}?`
    : `A coluna “${name}” não existe. Confira os nomes na lista de tabelas, no alto da tela.`;
}

function explainMissingTable(message: string, level: Level): string {
  const missingFrom = /missing FROM-clause entry for table "([^"]+)"/.exec(message)?.[1];
  if (missingFrom) {
    return `Você usou “${missingFrom}.” antes de uma coluna, mas essa tabela não está no FROM nem em um JOIN. Se deu um apelido a ela, use o apelido.`;
  }
  const name = /relation "([^"]+)"/.exec(message)?.[1] ?? "";
  const names = level.tables.map((table) => table.name);
  const suggestion = closest(name, names);
  return suggestion
    ? `A tabela “${name}” não existe. Você quis dizer ${suggestion}?`
    : `A tabela “${name}” não existe. Confira os nomes na lista de tabelas, no alto da tela.`;
}

export function translateError(error: unknown, sql: string, level: Level): string {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "";
  if (/_{3,}/.test(withoutStrings(sql))) return "Falta completar a lacuna: apague ____ e escreva no lugar o que o objetivo pede.";
  switch (code) {
    case "42809":
      return "Essa função precisa de uma janela. Depois dos parênteses vem OVER, com a ordem dentro: OVER (ORDER BY coluna).";
    case "42601":
      return explainSyntax(message, sql, level);
    case "42703":
      return explainMissingColumn(message, sql, level);
    case "42P01":
      return explainMissingTable(message, level);
    case "42702": {
      const name = /column reference "([^"]+)"/.exec(message)?.[1] ?? "";
      return `Mais de uma tabela tem a coluna ${name}. Diga de qual você quer, assim: tabela.${name}.`;
    }
    case "42803": {
      if (message.includes("not allowed in WHERE")) {
        return "O WHERE filtra linha por linha, antes de contar ou somar. Para filtrar pelo resultado da conta, use HAVING depois do GROUP BY.";
      }
      const name = /column "([^"]+)" must appear/.exec(message)?.[1]?.split(".").pop();
      return name
        ? `A coluna ${name} está no SELECT, mas não está no GROUP BY nem dentro de uma conta como SUM ou COUNT. O banco não sabe qual valor mostrar para o grupo.`
        : "Uma conta como SUM ou COUNT está num lugar em que não pode. Confira o GROUP BY.";
    }
    case "42P20":
      return "Função de janela não pode ficar no WHERE. Calcule primeiro numa consulta de dentro (ou num WITH) e filtre na de fora.";
    case "21000":
      return "A consulta de dentro devolveu mais de uma linha, e o sinal de igual só aceita uma. Use IN, ou faça a de dentro devolver um valor só.";
    case "25006":
      return "Agora este computador só deixa consultar. Nada foi alterado: use uma consulta que comece com SELECT.";
    case "42883": {
      if (sql.includes("==")) return "Em SQL a comparação usa um sinal de igual só: =";
      const name = /function ([a-z_]+)\(/i.exec(message)?.[1];
      if (name) {
        const suggestion = closest(name, FUNCTIONS);
        return suggestion && suggestion !== name.toUpperCase()
          ? `A função ${name} não existe. Você quis dizer ${suggestion}?`
          : `A função ${name} não funciona com esse tipo de valor. Confira a coluna que você colocou entre os parênteses.`;
      }
      return "Você comparou tipos diferentes. Texto vai entre aspas simples ('assim') e número vai sem aspas (10).";
    }
    case "22P02":
    case "22007":
      return "O valor não combina com o tipo da coluna. Número vai sem aspas, e data vai entre aspas no formato 'ano-mês-dia'.";
    case "42804":
      return "Os tipos não combinam. No WHERE, compare assim: coluna = valor. No CASE, todas as respostas precisam ser do mesmo tipo.";
    case "23505":
      return "O banco recusou uma linha repetida: esse código é chave única e já existe na tabela. Diga o que fazer quando houver conflito.";
    case "23502": {
      const name = /column "([^"]+)"/.exec(message)?.[1] ?? "";
      return `Faltou o valor da coluna ${name}, que é obrigatória.`;
    }
    case "42P07":
      return "Já existe um índice ou uma tabela com esse nome. Escolha outro nome.";
    case "42P10":
      return "Se você usou ON CONFLICT, a coluna entre parênteses precisa ser a chave única da tabela. Se usou SELECT DISTINCT, ordene por uma coluna que esteja no SELECT.";
    default: {
      const mistyped = findMistypedKeyword(sql, level);
      return mistyped ?? `O banco não conseguiu rodar isso. Mensagem original, em inglês: ${message}`;
    }
  }
}
