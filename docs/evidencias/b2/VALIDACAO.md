# Validação da entrega B2 — 30/11/2026

**Resultado: aprovado nos ambientes Docker Compose e Kubernetes.**

- Branch: `feat/b2-docker-kubernetes-observability`.
- Implementação validada: `312c6a97c19043589954bfeeeb3c27acf4504024`.
- [Execução aprovada do GitHub Actions](https://github.com/guimunhoz13/TCCrepository/actions/runs/46404318382).
- [Artifact Compose](https://github.com/guimunhoz13/TCCrepository/actions/runs/46404318382/artifacts/15370059339).
- [Artifact Kubernetes](https://github.com/guimunhoz13/TCCrepository/actions/runs/46404318382/artifacts/15371468799).

## Execução real

| Verificação | Compose | Kubernetes |
| --- | --- | --- |
| Imagens Django e Next.js construídas e executadas | Aprovado | Aprovado |
| PostgreSQL e Redis isolados | Aprovado | Aprovado |
| Migrações e readiness da API | Aprovado | Aprovado |
| Frontend encaminha chamadas à API | Aprovado | Aprovado |
| Targets Prometheus saudáveis | Aprovado | Aprovado |
| Métricas HTTP, CPU e memória reais | Aprovado | Aprovado |
| Dashboard com dez painéis e quatro regras provisionadas | Aprovado | Aprovado |
| Nova notificação de indisponibilidade recebida por SMTP | Aprovado | Aprovado |
| API restaurada depois da falha controlada | Aprovado | Aprovado |

O cluster kind contém dois nós `Ready`, sete Deployments disponíveis (`1/1`),
PostgreSQL em StatefulSet (`1/1`), seis PVCs `Bound` e um Job de migração
concluído. Os prints foram obtidos antes de provocar a falha controlada.

A regra **API indisponível** foi exercitada integralmente: interromper a API,
aguardar o estado de disparo, receber um novo e-mail **FIRING** no Mailpit e
restaurar a coleta da API. As outras três regras foram provisionadas e
inspecionadas; este teste não provoca sobrecarga, consumo excessivo de memória
nem erros 5xx para dispará-las.

O tráfego usado para preencher os gráficos consiste em leituras da documentação
pública da API. Os tempos exibidos descrevem esse laboratório; não são um teste
de capacidade das funcionalidades de negócio. Nenhum banco compartilhado do
TCC foi usado. O envio SMTP foi recebido no Mailpit local.

## Verificações locais

- 12 testes Django aprovados: oito de observabilidade e quatro de deploy.
- 356 testes Jest aprovados, em 63 suítes; cobertura de linhas de 72,17%.
- Build Next.js standalone e lint aprovados.
- `manage.py check --deploy --fail-level WARNING` aprovado.
- Geração e validação do esquema OpenAPI aprovadas.
- Configuração Compose validada; 37 recursos Kubernetes válidos no kubeconform.
- Configurações Prometheus validadas com promtool.
- Inicialização real do Grafana conferida com dez painéis e quatro regras.
- Next.js atualizado para 16.4.6; `npm audit --omit=dev` reportou zero
  vulnerabilidades nessa execução.

Os 12 testes Django são o subconjunto operacional desta atividade; a suíte
histórica completa de backend e os testes E2E do TCC não foram somados a esses
resultados.

## Rastreabilidade

São 11 PNGs: quatro do Compose e sete do Kubernetes. Os arquivos `validacao.json`
identificam o commit e as verificações concluídas. `targets.json` preserva as
coletas saudáveis. Os textos `kubectl-*.txt` são as saídas originais exibidas nas
capturas do cluster e do Deployment. `mailpit-alerta.json` registra as mensagens
recebidas. [Galeria dos prints](README.md).

Os ZIPs originais baixados do Actions tiveram seus SHA-256 conferidos:

| Artifact | SHA-256 |
| --- | --- |
| Compose | `4bc066f01524540af764516a9a72077255109ace9e6b56ea3d2551d0eed171cc` |
| Kubernetes | `e464072760946888163c328aff8026c4a23148ad983ed887d4d4fde7de05a684` |

Os artifacts completos contêm também logs do ambiente efêmero. Esta pasta
versionada preserva os prints e os registros de validação depois que os artifacts
temporários expirarem.
