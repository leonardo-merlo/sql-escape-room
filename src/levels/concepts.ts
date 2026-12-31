export const CONCEPTS = {
  select: { label: "SELECT e FROM", tip: "Escolha uma tabela sua e peça só duas colunas, sem usar o asterisco." },
  where: { label: "WHERE", tip: "Filtre a mesma tabela por texto, por número e por duas condições com AND." },
  order: { label: "ORDER BY", tip: "Ordene por duas colunas ao mesmo tempo, uma crescente e outra com DESC." },
  limit: { label: "LIMIT", tip: "Responda “os 3 maiores” e “os 3 menores” da mesma tabela." },
  aggregate: { label: "COUNT, SUM e AVG", tip: "Conte linhas com COUNT(*) e com COUNT(coluna) e compare quando há NULL." },
  group: { label: "GROUP BY", tip: "Some valores por categoria e confira à mão um dos grupos." },
  having: { label: "HAVING", tip: "Escreva uma consulta com WHERE e HAVING juntos e diga o que cada um cortou." },
  null: { label: "NULL", tip: "Liste os registros sem data de entrega usando IS NULL." },
  join: { label: "JOIN", tip: "Junte pedidos e clientes e mostre o nome no lugar do número do cliente." },
  leftJoin: { label: "LEFT JOIN", tip: "Liste todos os clientes com a contagem de pedidos, inclusive quem tem zero." },
  subquery: { label: "Subconsultas", tip: "Ache os produtos acima do preço médio e, depois, os que nunca venderam." },
  case: { label: "CASE", tip: "Crie uma coluna que classifica pedidos em pequeno, médio e grande." },
  cte: { label: "WITH", tip: "Pegue uma consulta com subconsulta dentro do FROM e reescreva com WITH." },
  window: { label: "Funções de janela", tip: "Ache o último pedido de cada cliente com ROW_NUMBER e PARTITION BY." },
  write: { label: "UPDATE e INSERT", tip: "Antes de cada UPDATE, rode um SELECT com o mesmo WHERE para ver o que vai mudar." },
  transaction: { label: "Transações", tip: "Faça uma transferência entre duas contas e troque o COMMIT por ROLLBACK para ver a diferença." },
  unique: { label: "Chave única e ON CONFLICT", tip: "Insira a mesma linha duas vezes, sem e com ON CONFLICT." },
  index: { label: "Índices", tip: "Rode EXPLAIN numa consulta antes e depois de criar o índice." },
} as const;

export type ConceptId = keyof typeof CONCEPTS;
